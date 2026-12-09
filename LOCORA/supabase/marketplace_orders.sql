-- Apply auth_profiles.sql first so vendors.user_id and customers.user_id exist.

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  description text not null default '',
  category text not null default '',
  price numeric(10, 2) not null check (price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  image_url text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_vendor_available_idx
  on public.products (vendor_id, is_available, created_at desc);

alter table public.products enable row level security;
grant select, insert, update, delete on public.products to authenticated;
grant select on public.vendors to authenticated;

drop policy if exists products_customer_select_available on public.products;
create policy products_customer_select_available
  on public.products
  for select
  to authenticated
  using (
    is_available
    and exists (
      select 1
      from public.vendors
      where vendors.id = products.vendor_id
        and vendors.status = 'APPROVED'
    )
  );

drop policy if exists products_vendor_manage_own on public.products;
create policy products_vendor_manage_own
  on public.products
  for all
  to authenticated
  using (
    exists (
      select 1 from public.vendors
      where vendors.id = products.vendor_id
        and vendors.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.vendors
      where vendors.id = products.vendor_id
        and vendors.user_id = (select auth.uid())
    )
  );

drop policy if exists vendors_customer_select_approved on public.vendors;
create policy vendors_customer_select_approved
  on public.vendors
  for select
  to authenticated
  using (status = 'APPROVED');

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'PLACED'
    check (status in ('PLACED', 'PROCESSING', 'COMPLETED', 'CANCELLED')),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  shipping_name text not null,
  shipping_phone text not null,
  shipping_address text not null,
  shipping_city text not null,
  shipping_state text not null,
  shipping_postal_code text not null,
  created_at timestamptz not null default now()
);

create index if not exists orders_customer_created_idx
  on public.orders (customer_id, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  vendor_id uuid references public.vendors(id) on delete set null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  created_at timestamptz not null default now()
);

create index if not exists order_items_order_idx
  on public.order_items (order_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
grant select on public.orders, public.order_items to authenticated;

create or replace function public.vendor_can_read_order(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.order_items as oi
    join public.vendors as v on v.id = oi.vendor_id
    where oi.order_id = p_order_id
      and v.user_id = (select auth.uid())
  );
$$;

revoke all on function public.vendor_can_read_order(uuid) from public, anon;
grant execute on function public.vendor_can_read_order(uuid) to authenticated;

drop policy if exists orders_customer_select_own on public.orders;
create policy orders_customer_select_own
  on public.orders
  for select
  to authenticated
  using ((select auth.uid()) = customer_id);

drop policy if exists orders_vendor_select_linked on public.orders;
create policy orders_vendor_select_linked
  on public.orders
  for select
  to authenticated
  using (
    public.vendor_can_read_order(id)
  );

drop policy if exists order_items_customer_select_own on public.order_items;
create policy order_items_customer_select_own
  on public.order_items
  for select
  to authenticated
  using (
    exists (
      select 1 from public.orders
      where orders.id = order_items.order_id
        and orders.customer_id = (select auth.uid())
    )
  );

drop policy if exists order_items_vendor_select_own on public.order_items;
create policy order_items_vendor_select_own
  on public.order_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.vendors
      where vendors.id = order_items.vendor_id
        and vendors.user_id = (select auth.uid())
    )
  );

create or replace function public.place_order(
  p_items jsonb,
  p_shipping_name text,
  p_shipping_phone text,
  p_shipping_address text,
  p_shipping_city text,
  p_shipping_state text,
  p_shipping_postal_code text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer_user_id uuid := auth.uid();
  new_order_id uuid;
  order_total numeric(12, 2) := 0;
  cart_item record;
  selected_product public.products%rowtype;
begin
  if customer_user_id is null then
    raise exception 'You must be signed in to place an order.';
  end if;

  if not exists (
    select 1 from public.customers
    where user_id = customer_user_id
  ) then
    raise exception 'A customer profile is required to place an order.';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Cart items must be provided as a list.';
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty.';
  end if;

  if nullif(btrim(p_shipping_name), '') is null
    or nullif(btrim(p_shipping_phone), '') is null
    or nullif(btrim(p_shipping_address), '') is null
    or nullif(btrim(p_shipping_city), '') is null
    or nullif(btrim(p_shipping_state), '') is null
    or nullif(btrim(p_shipping_postal_code), '') is null then
    raise exception 'Complete all delivery details before placing your order.';
  end if;

  insert into public.orders (
    customer_id,
    total_amount,
    shipping_name,
    shipping_phone,
    shipping_address,
    shipping_city,
    shipping_state,
    shipping_postal_code
  )
  values (
    customer_user_id,
    0,
    btrim(p_shipping_name),
    btrim(p_shipping_phone),
    btrim(p_shipping_address),
    btrim(p_shipping_city),
    btrim(p_shipping_state),
    btrim(p_shipping_postal_code)
  )
  returning id into new_order_id;

  for cart_item in
    select item.product_id, item.quantity
    from pg_catalog.jsonb_to_recordset(p_items)
      as item(product_id uuid, quantity integer)
  loop
    if cart_item.quantity is null or cart_item.quantity < 1 then
      raise exception 'Cart quantities must be positive whole numbers.';
    end if;

    select * into selected_product
    from public.products
    where id = cart_item.product_id
      and is_available
      and exists (
        select 1 from public.vendors
        where vendors.id = products.vendor_id
          and vendors.status = 'APPROVED'
      )
    for update;

    if not found then
      raise exception 'A product in your cart is no longer available.';
    end if;

    if selected_product.stock_quantity < cart_item.quantity then
      raise exception 'Insufficient stock for product "%".', selected_product.name;
    end if;

    insert into public.order_items (
      order_id,
      product_id,
      product_name,
      vendor_id,
      quantity,
      unit_price
    )
    values (
      new_order_id,
      selected_product.id,
      selected_product.name,
      selected_product.vendor_id,
      cart_item.quantity,
      selected_product.price
    );

    update public.products
    set stock_quantity = stock_quantity - cart_item.quantity,
        is_available = (stock_quantity - cart_item.quantity) > 0,
        updated_at = now()
    where id = selected_product.id;

    order_total := order_total + (selected_product.price * cart_item.quantity);
  end loop;

  update public.orders
  set total_amount = order_total
  where id = new_order_id;

  return new_order_id;
end;
$$;

revoke all on function public.place_order(
  jsonb, text, text, text, text, text, text
) from public, anon;
grant execute on function public.place_order(
  jsonb, text, text, text, text, text, text
) to authenticated;
