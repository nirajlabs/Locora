create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

alter table public.vendors
  add column if not exists location_geog extensions.geography(Point, 4326),
  add column if not exists image_url text;

create or replace function public.sync_vendor_location_geog()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.location is null then
    new.location_geog := null;
  else
    new.location_geog := extensions.st_setsrid(
      extensions.st_makepoint(
        pg_catalog.x(new.location),
        pg_catalog.y(new.location)
      ),
      4326
    )::extensions.geography;
  end if;

  return new;
end;
$$;

drop trigger if exists vendors_sync_location_geog_insert on public.vendors;
create trigger vendors_sync_location_geog_insert
  before insert on public.vendors
  for each row
  execute function public.sync_vendor_location_geog();

drop trigger if exists vendors_sync_location_geog_update on public.vendors;
create trigger vendors_sync_location_geog_update
  before update of location on public.vendors
  for each row
  execute function public.sync_vendor_location_geog();

update public.vendors
set location_geog = extensions.st_setsrid(
  extensions.st_makepoint(
    pg_catalog.x(location),
    pg_catalog.y(location)
  ),
  4326
)::extensions.geography
where location is not null
  and location_geog is null;

create index if not exists vendors_location_geog_gix
  on public.vendors using gist (location_geog);

create or replace function public.get_nearby_vendors(
  customer_lat double precision,
  customer_lon double precision
)
returns table (
  id uuid,
  business_name text,
  category text,
  image_url text,
  distance_meters double precision
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  customer_location extensions.geography;
begin
  if customer_lat is null or customer_lat < -90 or customer_lat > 90
    or customer_lon is null or customer_lon < -180 or customer_lon > 180 then
    raise exception 'Invalid coordinates.'
      using errcode = '22023';
  end if;

  customer_location := extensions.st_setsrid(
    extensions.st_makepoint(customer_lon, customer_lat),
    4326
  )::extensions.geography;

  return query
  select nearby.id,
         nearby.business_name,
         nearby.category,
         nearby.image_url,
         nearby.distance_meters
  from (
    select v.id,
           v.business_name,
           v.category,
           v.image_url,
           extensions.st_distance(v.location_geog, customer_location) as distance_meters
    from public.vendors as v
    where v.status = 'APPROVED'
      and v.location_geog is not null
  ) as nearby
  order by nearby.distance_meters;
end;
$$;

revoke all on function public.get_nearby_vendors(
  double precision,
  double precision
) from public, anon;

grant execute on function public.get_nearby_vendors(
  double precision,
  double precision
) to authenticated;
