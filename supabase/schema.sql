create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'master' check (role in ('owner', 'admin', 'master')),
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id bigint generated always as identity primary key,
  stage text not null default 'new' check (stage in ('new', 'booked', 'work', 'paid')),
  client_name text not null,
  phone text not null default '',
  car text not null default '',
  service text not null default '',
  master text not null default '',
  price numeric(12,2) not null default 0,
  tag text not null default 'New',
  scheduled_time text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists orders_recent_idx on public.orders (created_at desc, id desc);
create index if not exists orders_stage_idx on public.orders (stage, created_at desc, id desc);
create index if not exists orders_client_trgm_idx on public.orders using gin (client_name gin_trgm_ops);
create index if not exists orders_car_trgm_idx on public.orders using gin (car gin_trgm_ops);
create index if not exists orders_service_trgm_idx on public.orders using gin (service gin_trgm_ops);

create table if not exists public.clients (
  id bigint generated always as identity primary key,
  name text not null,
  phone text not null default '',
  car text not null default '',
  visits integer not null default 0,
  total_spent numeric(12,2) not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists clients_recent_idx on public.clients (created_at desc, id desc);
create index if not exists clients_name_trgm_idx on public.clients using gin (name gin_trgm_ops);

alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.clients enable row level security;

create or replace function public.current_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.role from public.profiles p where p.id = auth.uid() limit 1;
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_role() in ('owner', 'admin', 'master');
$$;

create or replace function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_role() in ('owner', 'admin');
$$;

-- Direct table grants leave money columns out. Everything that needs them reads
-- through orders_read / clients_read, which mask prices for the master role.
revoke select on public.orders from authenticated;
grant select (id, stage, client_name, phone, car, service, master, tag, scheduled_time, notes, created_at, updated_at) on public.orders to authenticated;
grant insert, update, delete on public.orders to authenticated;

revoke select on public.clients from authenticated;
grant select (id, name, phone, car, visits, notes, created_at) on public.clients to authenticated;
grant insert, update, delete on public.clients to authenticated;

grant select, insert, update, delete on public.profiles to authenticated;
grant usage on schema public to authenticated;

create or replace view public.orders_read as
select
  o.id, o.stage, o.client_name, o.phone, o.car, o.service, o.master,
  case when public.is_manager() then o.price else null end as price,
  o.tag, o.scheduled_time, o.notes, o.created_at, o.updated_at
from public.orders o
where public.is_staff();

create or replace view public.clients_read as
select
  c.id, c.name, c.phone, c.car, c.visits,
  case when public.is_manager() then c.total_spent else null end as total_spent,
  c.notes, c.created_at
from public.clients c
where public.is_staff();

grant select on public.orders_read to authenticated;
grant select on public.clients_read to authenticated;

do $$
declare p record;
begin
  for p in select polname, relname from pg_policies
    where schemaname = 'public' and relname in ('profiles', 'orders', 'clients')
  loop
    execute format('drop policy if exists %I on public.%I', p.polname, p.relname);
  end loop;
end $$;

create policy nl_profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.current_role() = 'owner');

-- New accounts can only register themselves as master; roles above that are assigned by an owner.
create policy nl_profiles_self_register on public.profiles for insert to authenticated
  with check (id = auth.uid() and role = 'master');

create policy nl_profiles_owner_write on public.profiles for all to authenticated
  using (public.current_role() = 'owner')
  with check (public.current_role() = 'owner');

create policy nl_orders_read on public.orders for select to authenticated
  using (public.is_staff());

create policy nl_orders_write on public.orders for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

create policy nl_clients_read on public.clients for select to authenticated
  using (public.is_staff());

create policy nl_clients_write on public.clients for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_orders_updated on public.orders;
create trigger trg_orders_updated before update on public.orders
for each row execute function public.set_updated_at();

insert into public.orders (stage, client_name, phone, car, service, master, price, tag, scheduled_time)
select * from (values
  ('new','Michael Foster','+1 415 555-0142','Audi Q5','Interior detailing','Noah Brooks',115,'VIP','10:00'),
  ('booked','Sarah Bennett','+1 415 555-0187','Mazda CX-5','Body polish','Lucas Reed',180,'Rush','11:30'),
  ('work','Daniel Price','+1 415 555-0214','BMW 5 G30','Ceramic coating (2 layers)','Ethan Cole',290,'VIP','12:00'),
  ('work','Olivia Grant','+1 415 555-0308','Kia Sportage','Interior detailing','Noah Brooks',115,'Return','13:30'),
  ('paid','Thomas Ward','+1 415 555-0339','Toyota Camry','Paint protection film','Lucas Reed',340,'VIP','09:00')
) as v(stage,client_name,phone,car,service,master,price,tag,scheduled_time)
where not exists (select 1 from public.orders limit 1);

insert into public.clients (name, phone, car, visits, total_spent)
select * from (values
  ('Michael Foster','+1 415 555-0142','Audi Q5',2,230),
  ('Sarah Bennett','+1 415 555-0187','Mazda CX-5',1,180),
  ('Daniel Price','+1 415 555-0214','BMW 5 G30',3,670),
  ('Olivia Grant','+1 415 555-0308','Kia Sportage',1,115),
  ('Thomas Ward','+1 415 555-0339','Toyota Camry',4,980)
) as v(name,phone,car,visits,total_spent)
where not exists (select 1 from public.clients limit 1);

create or replace function public._nl_allowed_table(tbl text)
returns boolean language sql immutable as $$
  select tbl in ('orders', 'clients');
$$;

create or replace function public.nl_list_columns(tbl text)
returns table (
  column_name text,
  data_type text,
  is_nullable text,
  column_default text
)
language plpgsql
security definer
set search_path = public, information_schema
as $$
begin
  if public.current_role() <> 'owner' then raise exception 'forbidden'; end if;
  if not public._nl_allowed_table(tbl) then raise exception 'table not allowed'; end if;

  return query
  select c.column_name::text, c.data_type::text, c.is_nullable::text, c.column_default::text
  from information_schema.columns c
  where c.table_schema = 'public' and c.table_name = tbl
  order by c.ordinal_position;
end;
$$;

create or replace function public.nl_add_column(tbl text, col_name text, col_type text, col_default text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  stmt text;
begin
  if public.current_role() <> 'owner' then raise exception 'forbidden'; end if;
  if not public._nl_allowed_table(tbl) then raise exception 'table not allowed'; end if;
  if col_name !~ '^[a-z][a-z0-9_]{0,40}$' then raise exception 'invalid column name'; end if;
  if col_type not in ('text','integer','numeric','boolean','timestamptz','date','jsonb') then
    raise exception 'type not allowed';
  end if;

  stmt := format('alter table public.%I add column %I %s', tbl, col_name, col_type);
  if col_default is not null and col_default <> '' then
    if col_default in ('now()', 'current_timestamp', 'current_date', 'true', 'false', '0') then
      stmt := stmt || ' default ' || col_default;
    else
      stmt := stmt || format(' default %L', col_default);
    end if;
  end if;
  execute stmt;
end;
$$;

create or replace function public.nl_rename_column(tbl text, old_name text, new_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_role() <> 'owner' then raise exception 'forbidden'; end if;
  if not public._nl_allowed_table(tbl) then raise exception 'table not allowed'; end if;
  if old_name in ('id','created_at','updated_at') then raise exception 'cannot rename system column'; end if;
  if new_name !~ '^[a-z][a-z0-9_]{0,40}$' then raise exception 'invalid column name'; end if;
  execute format('alter table public.%I rename column %I to %I', tbl, old_name, new_name);
end;
$$;

create or replace function public.nl_drop_column(tbl text, col_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.current_role() <> 'owner' then raise exception 'forbidden'; end if;
  if not public._nl_allowed_table(tbl) then raise exception 'table not allowed'; end if;
  if col_name in ('id','created_at','updated_at') then raise exception 'cannot drop system column'; end if;
  execute format('alter table public.%I drop column if exists %I', tbl, col_name);
end;
$$;

create or replace function public.nl_orders_page(
  p_stage text default null,
  p_query text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id bigint,
  stage text,
  client_name text,
  phone text,
  car text,
  service text,
  master text,
  price numeric,
  tag text,
  scheduled_time text,
  notes text,
  created_at timestamptz,
  updated_at timestamptz,
  total_count bigint
)
language sql
stable
as $$
  select
    o.id, o.stage, o.client_name, o.phone, o.car, o.service, o.master,
    o.price, o.tag, o.scheduled_time, o.notes, o.created_at, o.updated_at,
    count(*) over () as total_count
  from public.orders_read o
  where (p_stage is null or o.stage = p_stage)
    and (
      nullif(btrim(coalesce(p_query, '')), '') is null
      or o.client_name ilike '%' || btrim(p_query) || '%'
      or o.phone ilike '%' || btrim(p_query) || '%'
      or o.car ilike '%' || btrim(p_query) || '%'
      or o.service ilike '%' || btrim(p_query) || '%'
      or o.master ilike '%' || btrim(p_query) || '%'
      or o.tag ilike '%' || btrim(p_query) || '%'
    )
  order by o.created_at desc, o.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.nl_clients_page(
  p_query text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id bigint,
  name text,
  phone text,
  car text,
  visits integer,
  total_spent numeric,
  notes text,
  created_at timestamptz,
  total_count bigint
)
language sql
stable
as $$
  select
    c.id, c.name, c.phone, c.car, c.visits, c.total_spent, c.notes, c.created_at,
    count(*) over () as total_count
  from public.clients_read c
  where (
      nullif(btrim(coalesce(p_query, '')), '') is null
      or c.name ilike '%' || btrim(p_query) || '%'
      or c.phone ilike '%' || btrim(p_query) || '%'
      or c.car ilike '%' || btrim(p_query) || '%'
      or c.notes ilike '%' || btrim(p_query) || '%'
    )
  order by c.created_at desc, c.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.nl_orders_summary()
returns table (
  total_count bigint,
  new_count bigint,
  booked_count bigint,
  work_count bigint,
  paid_count bigint,
  collected numeric
)
language sql
stable
as $$
  select
    count(*)::bigint,
    count(*) filter (where o.stage = 'new')::bigint,
    count(*) filter (where o.stage = 'booked')::bigint,
    count(*) filter (where o.stage = 'work')::bigint,
    count(*) filter (where o.stage = 'paid')::bigint,
    coalesce(sum(o.price) filter (where o.stage = 'paid'), 0)::numeric
  from public.orders_read o;
$$;

create or replace function public.nl_chart_series(p_granularity text default 'month')
returns table (
  key text,
  label text,
  clients bigint,
  active_clients bigint,
  earnings numeric,
  pipeline numeric,
  orders bigint,
  average numeric
)
language plpgsql
stable
as $$
declare
  anchor date := date_trunc(p_granularity, now() at time zone 'UTC')::date;
  start_date date;
  span interval;
begin
  if public.current_role() <> 'owner' then raise exception 'forbidden'; end if;
  if p_granularity not in ('month', 'year') then raise exception 'invalid granularity'; end if;

  if p_granularity = 'month' then
    span := interval '1 month';
    start_date := (anchor - interval '11 months')::date;
  else
    span := interval '1 year';
    start_date := (anchor - interval '4 years')::date;
  end if;

  return query
  with buckets as (
    select
      to_char(gs, case when p_granularity = 'month' then 'YYYY-MM' else 'YYYY' end) as key,
      to_char(gs, case when p_granularity = 'month' then 'Mon' else 'YYYY' end) as label,
      gs::date as starts_at
    from generate_series(start_date, anchor, span) as gs
  ),
  client_counts as (
    select
      to_char(date_trunc(p_granularity, c.created_at at time zone 'UTC'), case when p_granularity = 'month' then 'YYYY-MM' else 'YYYY' end) as key,
      count(*)::bigint as clients
    from public.clients_read c
    where c.created_at >= start_date
    group by 1
  ),
  order_counts as (
    select
      to_char(date_trunc(p_granularity, o.created_at at time zone 'UTC'), case when p_granularity = 'month' then 'YYYY-MM' else 'YYYY' end) as key,
      count(*)::bigint as orders,
      count(distinct lower(btrim(o.client_name)))::bigint as active_clients,
      coalesce(sum(o.price) filter (where o.stage = 'paid'), 0)::numeric as earnings,
      coalesce(sum(o.price), 0)::numeric as pipeline
    from public.orders_read o
    where o.created_at >= start_date
    group by 1
  )
  select
    b.key,
    b.label,
    coalesce(cc.clients, 0)::bigint,
    coalesce(oc.active_clients, 0)::bigint,
    coalesce(oc.earnings, 0)::numeric,
    coalesce(oc.pipeline, 0)::numeric,
    coalesce(oc.orders, 0)::bigint,
    case when coalesce(oc.orders, 0) > 0
      then round(coalesce(oc.pipeline, 0) / oc.orders)::numeric
      else 0::numeric end
  from buckets b
  left join client_counts cc on cc.key = b.key
  left join order_counts oc on oc.key = b.key
  order by b.key;
end;
$$;

create or replace function public.nl_analytics_summary()
returns table (
  collected numeric,
  pipeline numeric,
  order_count bigint,
  average_ticket numeric,
  by_master jsonb,
  by_service jsonb
)
language plpgsql
stable
as $$
begin
  if public.current_role() <> 'owner' then raise exception 'forbidden'; end if;

  return query
  with agg as (
    select
      coalesce(sum(o.price) filter (where o.stage = 'paid'), 0)::numeric as collected,
      coalesce(sum(o.price), 0)::numeric as pipeline,
      count(*)::bigint as order_count,
      case when count(*) > 0 then round(sum(o.price) / count(*))::numeric else 0::numeric end as average_ticket
    from public.orders_read o
  ),
  masters as (
    select coalesce(jsonb_agg(jsonb_build_object('name', master, 'sum', total) order by total desc), '[]'::jsonb) as items
    from (
      select case when btrim(o.master) = '' then 'Unassigned' else o.master end as master, sum(o.price) as total
      from public.orders_read o group by 1
    ) t
  ),
  services as (
    select coalesce(jsonb_agg(jsonb_build_object('name', service, 'sum', total) order by total desc), '[]'::jsonb) as items
    from (
      select case when btrim(o.service) = '' then 'Unspecified' else o.service end as service, sum(o.price) as total
      from public.orders_read o group by 1
    ) t
  )
  select agg.collected, agg.pipeline, agg.order_count, agg.average_ticket, masters.items, services.items
  from agg, masters, services;
end;
$$;

create or replace function public.nl_db_page(tbl text, p_limit integer default 100, p_offset integer default 0)
returns table (total_count bigint, rows jsonb)
language plpgsql
security definer
set search_path = public
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 100), 1), 200);
  off integer := greatest(coalesce(p_offset, 0), 0);
  cnt bigint;
begin
  if public.current_role() <> 'owner' then raise exception 'forbidden'; end if;
  if not public._nl_allowed_table(tbl) then raise exception 'table not allowed'; end if;

  execute format('select count(*) from public.%I', tbl) into cnt;
  return query execute format(
    'select %s::bigint, coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), ''[]''::jsonb) from (select * from public.%I order by id desc limit %s offset %s) x',
    cnt, tbl, lim, off
  );
end;
$$;

revoke all on all functions in schema public from public;
grant execute on all functions in schema public to authenticated;

notify pgrst, 'reload schema';
