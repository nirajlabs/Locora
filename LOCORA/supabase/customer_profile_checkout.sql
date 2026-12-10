-- Apply after auth_profiles.sql, marketplace_orders.sql, and get_nearby_vendors.sql.

drop policy if exists products_customer_select_available on public.products;
create policy products_customer_select_available
  on public.products
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.vendors
      where vendors.id = products.vendor_id
        and vendors.status = 'APPROVED'
    )
  );

alter table public.customers
  add column if not exists address text,
  add column if not exists city text,
  add column if not exists state text,
  add column if not exists postal_code text;

drop policy if exists customers_update_own on public.customers;
create policy customers_update_own
  on public.customers
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and lower(coalesce(role::text, 'customer')) = 'customer'
  );

alter table public.orders
  add column if not exists delivery_fee numeric(12, 2) not null default 0
    check (delivery_fee >= 0);

alter table public.orders
  add column if not exists service_charge numeric(12, 2) not null default 0
    check (service_charge >= 0);

drop function if exists public.calculate_delivery_fee(jsonb);

create function public.calculate_delivery_fee(p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer_user_id uuid := auth.uid();
  customer_location pg_catalog.point;
  customer_geog extensions.geography;
  selected_product public.products%rowtype;
  selected_vendor_id uuid;
  selected_vendor_geog extensions.geography;
  cart_item record;
  subtotal numeric(12, 2) := 0;
  distance_total_meters double precision := 0;
  delivery_fee numeric(12, 2);
  service_charge numeric(12, 2);
  visited_vendor_ids uuid[] := array[]::uuid[];
begin
  if customer_user_id is null then
    raise exception 'You must be signed in to calculate delivery.';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Cart items must be provided as a non-empty list.';
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'Cart items must be provided as a non-empty list.';
  end if;

  select c.location
  into customer_location
  from public.customers as c
  where c.user_id = customer_user_id;

  if customer_location is null then
    raise exception 'Save your current location to your customer profile before checkout.';
  end if;

  customer_geog := extensions.st_setsrid(
    extensions.st_makepoint(
      pg_catalog.split_part(
        pg_catalog.btrim(customer_location::text, '()'),
        ',',
        1
      )::double precision,
      pg_catalog.split_part(
        pg_catalog.btrim(customer_location::text, '()'),
        ',',
        2
      )::double precision
    ),
    4326
  )::extensions.geography;

  for cart_item in
    select item.product_id, item.quantity
    from pg_catalog.jsonb_to_recordset(p_items)
      as item(product_id uuid, quantity integer)
  loop
    if cart_item.product_id is null
      or cart_item.quantity is null
      or cart_item.quantity < 1 then
      raise exception 'Cart items must have a product and a positive quantity.';
    end if;

    select p.*
    into selected_product
    from public.products as p
    where p.id = cart_item.product_id
      and p.is_available
      and exists (
        select 1
        from public.vendors as v
        where v.id = p.vendor_id
          and v.status = 'APPROVED'
      );

    if not found then
      raise exception 'A product in your cart is no longer available.';
    end if;

    select v.id, v.location_geog
    into selected_vendor_id, selected_vendor_geog
    from public.vendors as v
    where v.id = selected_product.vendor_id
      and v.status = 'APPROVED';

    if not found then
      raise exception 'A product in your cart is no longer available.';
    end if;

    if selected_product.stock_quantity < cart_item.quantity then
      raise exception 'Insufficient stock for product "%".', selected_product.name;
    end if;

    if selected_vendor_geog is null then
      raise exception 'A vendor in your cart does not have a saved location.';
    end if;

    subtotal := subtotal + (selected_product.price * cart_item.quantity);

    if not (selected_vendor_id = any(visited_vendor_ids)) then
      distance_total_meters := distance_total_meters
        + extensions.st_distance(customer_geog, selected_vendor_geog);
      visited_vendor_ids := pg_catalog.array_append(
        visited_vendor_ids,
        selected_vendor_id
      );
    end if;
  end loop;

  delivery_fee := pg_catalog.round(
    (distance_total_meters::numeric / 1000) * 15,
    2
  );
  service_charge := pg_catalog.round(
    subtotal * 0.03,
    2
  );

  return pg_catalog.jsonb_build_object(
    'subtotal', subtotal,
    'delivery_fee', delivery_fee,
    'service_charge', service_charge,
    'total', subtotal + delivery_fee + service_charge
  );
end;
$$;

revoke all on function public.calculate_delivery_fee(jsonb) from public, anon;
grant execute on function public.calculate_delivery_fee(jsonb) to authenticated;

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
  customer_location pg_catalog.point;
  customer_geog extensions.geography;
  new_order_id uuid;
  order_total numeric(12, 2) := 0;
  computed_delivery_fee numeric(12, 2);
  computed_service_charge numeric(12, 2);
  distance_total_meters double precision := 0;
  selected_vendor_count bigint := 0;
  located_vendor_count bigint := 0;
  vendor_ids uuid[] := array[]::uuid[];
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

  select c.location
  into customer_location
  from public.customers as c
  where c.user_id = customer_user_id;

  if customer_location is null then
    raise exception 'Save your current location to your customer profile before checkout.';
  end if;

  customer_geog := extensions.st_setsrid(
    extensions.st_makepoint(
      pg_catalog.split_part(
        pg_catalog.btrim(customer_location::text, '()'),
        ',',
        1
      )::double precision,
      pg_catalog.split_part(
        pg_catalog.btrim(customer_location::text, '()'),
        ',',
        2
      )::double precision
    ),
    4326
  )::extensions.geography;

  insert into public.orders (
    customer_id,
    total_amount,
    delivery_fee,
    service_charge,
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
    0,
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

    if not (selected_product.vendor_id = any(vendor_ids)) then
      vendor_ids := pg_catalog.array_append(vendor_ids, selected_product.vendor_id);
    end if;

    update public.products
    set stock_quantity = stock_quantity - cart_item.quantity,
        is_available = (stock_quantity - cart_item.quantity) > 0,
        updated_at = now()
    where id = selected_product.id;

    order_total := order_total + (selected_product.price * cart_item.quantity);
  end loop;

  select pg_catalog.count(*),
         pg_catalog.count(v.location_geog),
         coalesce(
           pg_catalog.sum(extensions.st_distance(customer_geog, v.location_geog)),
           0
         )
  into selected_vendor_count, located_vendor_count, distance_total_meters
  from public.vendors as v
  where v.id = any(vendor_ids);

  if selected_vendor_count <> pg_catalog.cardinality(vendor_ids)
    or located_vendor_count <> selected_vendor_count then
    raise exception 'A vendor in your cart does not have a saved location.';
  end if;

  computed_delivery_fee := pg_catalog.round(
    (distance_total_meters::numeric / 1000) * 15,
    2
  );
  computed_service_charge := pg_catalog.round(
    order_total * 0.03,
    2
  );

  update public.orders
  set delivery_fee = computed_delivery_fee,
      service_charge = computed_service_charge,
      total_amount = order_total + computed_delivery_fee + computed_service_charge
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

notify pgrst, 'reload schema';
