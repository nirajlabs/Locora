-- Apply after auth_profiles.sql, marketplace_orders.sql, and customer_profile_checkout.sql.

alter table public.vendors
  add column if not exists is_open boolean not null default true;

alter table public.orders
  alter column status set default 'PENDING';

alter table public.orders
  drop constraint if exists orders_status_check;

alter table public.orders
  add constraint orders_status_check
  check (
    status in (
      'PLACED',
      'PENDING',
      'PROCESSING',
      'ACCEPTED',
      'OUT_FOR_DELIVERY',
      'COMPLETED',
      'DELIVERED',
      'CANCELLED'
    )
  );

create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  subject text not null check (length(btrim(subject)) > 0),
  message text not null check (length(btrim(message)) > 0),
  status text not null default 'PENDING'
    check (status in ('PENDING', 'RESOLVED')),
  admin_response text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists complaints_vendor_created_idx
  on public.complaints (vendor_id, created_at desc);

alter table public.complaints enable row level security;
grant select, insert on public.complaints to authenticated;
grant update on public.complaints to authenticated;

drop policy if exists complaints_vendor_select_own on public.complaints;
create policy complaints_vendor_select_own
  on public.complaints
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.vendors
      where vendors.id = complaints.vendor_id
        and vendors.user_id = (select auth.uid())
    )
  );

drop policy if exists complaints_vendor_insert_own on public.complaints;
create policy complaints_vendor_insert_own
  on public.complaints
  for insert
  to authenticated
  with check (
    status = 'PENDING'
    and exists (
      select 1
      from public.vendors
      where vendors.id = complaints.vendor_id
        and vendors.user_id = (select auth.uid())
    )
  );

drop policy if exists complaints_admin_select_all on public.complaints;
create policy complaints_admin_select_all
  on public.complaints
  for select
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN');

drop policy if exists complaints_admin_update on public.complaints;
create policy complaints_admin_update
  on public.complaints
  for update
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN');

create or replace function public.vendor_set_store_status(p_is_open boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_is_open boolean;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to update your store.';
  end if;

  update public.vendors
  set is_open = p_is_open
  where user_id = auth.uid()
    and status = 'APPROVED'
  returning is_open into updated_is_open;

  if not found then
    raise exception 'No approved vendor store is linked to this account.';
  end if;

  return updated_is_open;
end;
$$;

revoke all on function public.vendor_set_store_status(boolean) from public, anon;
grant execute on function public.vendor_set_store_status(boolean) to authenticated;

create or replace function public.vendor_update_order_status(
  p_order_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_status text;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to update orders.';
  end if;

  if p_status not in ('ACCEPTED', 'OUT_FOR_DELIVERY', 'DELIVERED') then
    raise exception 'Unsupported vendor order status.';
  end if;

  select o.status
  into current_status
  from public.orders as o
  where o.id = p_order_id
    and exists (
      select 1
      from public.order_items as oi
      join public.vendors as v on v.id = oi.vendor_id
      where oi.order_id = o.id
        and v.user_id = auth.uid()
        and v.status = 'APPROVED'
    )
  for update;

  if not found then
    raise exception 'Order not found for this vendor.';
  end if;

  if (current_status in ('PLACED', 'PENDING') and p_status = 'ACCEPTED')
    or (current_status in ('PROCESSING', 'ACCEPTED') and p_status = 'OUT_FOR_DELIVERY')
    or (current_status = 'OUT_FOR_DELIVERY' and p_status = 'DELIVERED') then
    update public.orders
    set status = p_status
    where id = p_order_id;
  else
    raise exception 'This order cannot transition from % to %.',
      current_status,
      p_status;
  end if;
end;
$$;

revoke all on function public.vendor_update_order_status(uuid, text) from public, anon;
grant execute on function public.vendor_update_order_status(uuid, text) to authenticated;

create or replace function public.prevent_order_for_closed_vendor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.vendors
    where id = new.vendor_id
      and status = 'APPROVED'
      and is_open
  ) then
    raise exception 'This vendor store is currently closed.';
  end if;

  return new;
end;
$$;

drop trigger if exists order_items_require_open_vendor on public.order_items;
create trigger order_items_require_open_vendor
  before insert on public.order_items
  for each row
  execute function public.prevent_order_for_closed_vendor();

notify pgrst, 'reload schema';
