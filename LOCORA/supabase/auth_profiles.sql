alter table public.customers
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists role text;

alter table public.vendors
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists address text;

create unique index if not exists customers_user_id_uidx
  on public.customers (user_id);

create unique index if not exists vendors_user_id_uidx
  on public.vendors (user_id);

alter table public.customers enable row level security;
alter table public.vendors enable row level security;

drop policy if exists customers_select_own on public.customers;
create policy customers_select_own
  on public.customers
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists customers_insert_own on public.customers;
create policy customers_insert_own
  on public.customers
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and lower(coalesce(role::text, 'customer')) = 'customer'
  );

drop policy if exists vendors_select_own on public.vendors;
create policy vendors_select_own
  on public.vendors
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists vendors_insert_own_pending on public.vendors;
create policy vendors_insert_own_pending
  on public.vendors
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'PENDING_VERIFICATION'
  );

drop policy if exists vendors_admin_select_all on public.vendors;
create policy vendors_admin_select_all
  on public.vendors
  for select
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN');

drop policy if exists vendors_admin_update on public.vendors;
create policy vendors_admin_update
  on public.vendors
  for update
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN');

create or replace function public.handle_new_marketplace_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  signup_role text := new.raw_user_meta_data ->> 'role';
  signup_latitude double precision :=
    nullif(new.raw_user_meta_data ->> 'latitude', '')::double precision;
  signup_longitude double precision :=
    nullif(new.raw_user_meta_data ->> 'longitude', '')::double precision;
begin
  if signup_role = 'CUSTOMER' then
    insert into public.customers (user_id, name, phone, location, role)
    values (
      new.id,
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''),
      point(signup_longitude, signup_latitude),
      'customer'
    )
    on conflict (user_id) do nothing;
  elsif signup_role = 'VENDOR' then
    insert into public.vendors (
      user_id,
      business_name,
      category,
      address,
      location,
      status
    )
    values (
      new.id,
      nullif(btrim(new.raw_user_meta_data ->> 'business_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'category'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'address'), ''),
      point(signup_longitude, signup_latitude),
      'PENDING_VERIFICATION'
    )
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_marketplace_profile on auth.users;
create trigger on_auth_user_created_marketplace_profile
  after insert on auth.users
  for each row
  execute function public.handle_new_marketplace_user();
