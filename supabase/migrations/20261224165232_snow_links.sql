create schema snow_private;
revoke all on schema snow_private from public, anon, authenticated;
create table snow_private.links (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  payload text not null check (octet_length(payload) between 1 and 5494 and payload ~ '^[A-Za-z0-9_-]+$'),
  created_at timestamptz not null default now()
);
create index snow_created on snow_private.links(created_at);
alter table snow_private.links enable row level security;
revoke all on snow_private.links from public, anon, authenticated;

-- Keep privileged operations outside the Data API schema. The public app
-- makes anonymous requests only, without any end-user authentication.
create function snow_private.save_link(p_data text) returns text
language plpgsql security definer set search_path = '' as $$
declare link_id text;
begin
  if auth.uid() is not null then
    raise exception 'anonymous_only';
  end if;
  if p_data is null or octet_length(p_data) not between 16 and 5494
     or p_data !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'invalid_payload';
  end if;
  -- Serialize writes for this small personal project. Reads never take the lock.
  perform pg_advisory_xact_lock(20261225, 1);
  if (select count(*) from snow_private.links where created_at > now()-interval '1 minute') >= 30
     or (select count(*) from snow_private.links where created_at > now()-interval '1 day') >= 500 then
    raise exception 'snow_limit';
  end if;
  insert into snow_private.links(payload) values (p_data) returning id into link_id;
  return link_id;
end;
$$;

create function snow_private.read_link(p_id text) returns text
language sql stable security definer set search_path = '' as $$
  select payload from snow_private.links
    where auth.uid() is null and id = p_id and p_id ~ '^[0-9a-f]{32}$';
$$;

revoke execute on function snow_private.save_link(text), snow_private.read_link(text) from public, anon, authenticated;
grant usage on schema snow_private to anon;
grant execute on function snow_private.save_link(text), snow_private.read_link(text) to anon;

create function public.snow_save_v1(p_data text) returns text
language sql volatile security invoker set search_path = '' as $$
  select snow_private.save_link(p_data);
$$;
create function public.snow_read_v1(p_id text) returns text
language sql stable security invoker set search_path = '' as $$
  select snow_private.read_link(p_id);
$$;
revoke execute on function public.snow_save_v1(text), public.snow_read_v1(text) from public, anon, authenticated;
grant execute on function public.snow_save_v1(text), public.snow_read_v1(text) to anon;
