create table public.gombe_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.gombe_events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 100),
  location text not null check (length(trim(location)) between 2 and 80),
  event_date date not null check (event_date between date '2020-01-01' and date '2100-12-31'),
  enabled boolean not null default true,
  archived boolean not null default false,
  queue text not null default 'unknown' check (queue in ('unknown','short','moderate','busy')),
  check (not archived or not enabled)
);
create index gombe_events_date_idx on public.gombe_events(event_date);

create table public.gombe_checkins (
  event_id uuid not null references public.gombe_events(id),
  visitor_key text not null check (visitor_key ~ '^[a-f0-9]{64}$'),
  recorded_at timestamptz not null default now(),
  primary key (event_id, visitor_key)
);

create table public.gombe_rate_limits (
  bucket timestamptz not null,
  rate_key text not null,
  attempts integer not null,
  primary key (bucket, rate_key)
);

create table public.gombe_activity (
  event_id uuid not null references public.gombe_events(id),
  bucket timestamptz not null,
  recorded integer not null default 0,
  duplicates integer not null default 0,
  primary key (event_id, bucket)
);
create index gombe_activity_bucket_idx on public.gombe_activity(bucket);

create table public.gombe_audit (
  id bigint generated always as identity primary key,
  actor uuid default auth.uid(),
  operation text not null,
  event_id uuid not null,
  before_event jsonb,
  after_event jsonb not null,
  logged_at timestamptz not null default now()
);

alter table public.gombe_admins enable row level security;
alter table public.gombe_events enable row level security;
alter table public.gombe_checkins enable row level security;
alter table public.gombe_rate_limits enable row level security;
alter table public.gombe_activity enable row level security;
alter table public.gombe_audit enable row level security;

revoke all on public.gombe_admins, public.gombe_events, public.gombe_checkins,
  public.gombe_rate_limits, public.gombe_activity, public.gombe_audit from public, anon, authenticated;
grant select on public.gombe_admins to authenticated;
grant select, insert, update on public.gombe_events to authenticated;
grant select on public.gombe_activity, public.gombe_audit to authenticated;
grant insert on public.gombe_audit to authenticated;
grant usage on sequence public.gombe_audit_id_seq to authenticated;
grant select, update on public.gombe_events to service_role;
grant select, insert on public.gombe_checkins to service_role;
grant select, insert, update on public.gombe_activity to service_role;
grant select, insert, update, delete on public.gombe_rate_limits to service_role;

create policy gombe_admin_self on public.gombe_admins for select to authenticated using (user_id = (select auth.uid()));
create policy gombe_events_read on public.gombe_events for select to authenticated
  using (exists (select 1 from public.gombe_admins where user_id = (select auth.uid())));
create policy gombe_events_insert on public.gombe_events for insert to authenticated
  with check (exists (select 1 from public.gombe_admins where user_id = (select auth.uid())));
create policy gombe_events_update on public.gombe_events for update to authenticated
  using (exists (select 1 from public.gombe_admins where user_id = (select auth.uid())))
  with check (exists (select 1 from public.gombe_admins where user_id = (select auth.uid())));
create policy gombe_activity_read on public.gombe_activity for select to authenticated
  using (exists (select 1 from public.gombe_admins where user_id = (select auth.uid())));
create policy gombe_audit_read on public.gombe_audit for select to authenticated
  using (exists (select 1 from public.gombe_admins where user_id = (select auth.uid())));

-- The trigger's audit privilege is isolated from the Data API.
revoke insert on public.gombe_audit from authenticated;
revoke usage on sequence public.gombe_audit_id_seq from authenticated;
create schema gombe_internal;
revoke all on schema gombe_internal from public, anon, authenticated;
create function gombe_internal.audit_event() returns trigger language plpgsql security definer
set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.gombe_admins where user_id = auth.uid()) then
    raise exception 'Administrator required';
  end if;
  insert into public.gombe_audit(actor, operation, event_id, before_event, after_event)
  values (auth.uid(), tg_op, new.id, case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  return new;
end;
$$;
revoke all on function gombe_internal.audit_event() from public, anon, authenticated;

insert into public.gombe_events(name, location, event_date) values
  ('Kaltungo East Community Event','Kaltungo East','2026-12-07'),
  ('Billiri West Community Event','Billiri West','2026-12-11'),
  ('Yamaltu West Community Event','Yamaltu West','2026-12-12'),
  ('Yamaltu West Community Event','Yamaltu West','2026-12-14'),
  ('Akko Central Community Event','Akko Central','2026-12-15'),
  ('Billiri East Community Event','Billiri East','2026-12-16');

create trigger gombe_audit_event after insert or update on public.gombe_events
  for each row execute function gombe_internal.audit_event();

create function public.gombe_check_in(event_id uuid, visitor_key text, network_key text)
returns text language plpgsql set search_path = '' as $$
#variable_conflict use_column
declare
  minute_bucket timestamptz := date_trunc('minute', statement_timestamp());
  hour_bucket timestamptz := date_trunc('hour', statement_timestamp());
  hits integer;
  stored integer;
begin
  if $2 is null or $2 !~ '^[a-f0-9]{64}$' or ($3 is not null and $3 !~ '^[a-f0-9]{64}$') then
    raise exception 'Invalid check-in key';
  end if;

  delete from public.gombe_rate_limits where bucket < minute_bucket - interval '2 minutes';

  if $3 is not null then
    insert into public.gombe_rate_limits as rates(bucket, rate_key, attempts)
    values (minute_bucket, $3, 1)
    on conflict (bucket, rate_key) do update set attempts = rates.attempts + 1
      where rates.attempts < 180
    returning attempts into hits;
    if hits is null then return 'limited'; end if;
  end if;

  insert into public.gombe_rate_limits as rates(bucket, rate_key, attempts)
  values (minute_bucket, $2, 1)
  on conflict (bucket, rate_key) do update set attempts = rates.attempts + 1
    where rates.attempts < 8
  returning attempts into hits;
  if hits is null then return 'limited'; end if;

  perform 1 from public.gombe_events
    where id = $1 and enabled and not archived
      and event_date = (statement_timestamp() at time zone 'Africa/Lagos')::date
    for share;
  if not found then return 'closed'; end if;

  insert into public.gombe_checkins(event_id, visitor_key)
  values ($1, $2) on conflict do nothing;
  get diagnostics stored = row_count;

  insert into public.gombe_activity as activity(event_id, bucket, recorded, duplicates)
    values ($1, hour_bucket, stored, 1 - stored)
    on conflict (event_id, bucket) do update set
      recorded = activity.recorded + excluded.recorded,
      duplicates = activity.duplicates + excluded.duplicates;

  if stored = 0 then return 'duplicate'; end if;
  return 'recorded';
end;
$$;
revoke all on function public.gombe_check_in(uuid,text,text) from public, anon, authenticated;
grant execute on function public.gombe_check_in(uuid,text,text) to service_role;

create function public.gombe_report(from_date date, to_date date, by_location text)
returns jsonb language sql stable set search_path = '' as $$
  with chosen as (
    select * from public.gombe_events as e
    where (from_date is null or e.event_date >= from_date)
      and (to_date is null or e.event_date <= to_date)
      and (by_location is null or e.location = by_location)
  ), buckets as (
    select a.event_id, (a.bucket at time zone 'Africa/Lagos')::date as checkin_date,
      extract(hour from a.bucket at time zone 'Africa/Lagos')::int as hour,
      a.recorded, a.duplicates
    from chosen as e join public.gombe_activity as a on a.event_id = e.id
  )
  select jsonb_build_object(
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.event_date, e.location, e.id) from chosen as e), '[]'::jsonb),
    'activity', coalesce((select jsonb_agg(to_jsonb(b) order by b.checkin_date, b.hour, b.event_id) from buckets as b), '[]'::jsonb),
    'locations', coalesce((select jsonb_agg(distinct location order by location) from public.gombe_events), '[]'::jsonb)
  );
$$;
revoke all on function public.gombe_report(date,date,text) from public, anon;
grant execute on function public.gombe_report(date,date,text) to authenticated;
