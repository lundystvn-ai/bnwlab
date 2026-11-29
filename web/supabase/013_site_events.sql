-- 013_site_events: anonymous action events (button clicks, file loaded, download clicked...) for the admin funnel.
-- Same privacy rules as site_visits: random ids only, no IP, admin devices not counted.
create table if not exists public.site_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor text not null,
  session text not null,
  name text not null,
  detail text,
  user_id uuid
);
create index if not exists site_events_created_idx on public.site_events (created_at desc);
alter table public.site_events enable row level security;   -- no policies: only the functions below touch it

create or replace function public.track_event(p_visitor text, p_session text, p_name text, p_detail text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_visitor, '') !~ '^[A-Za-z0-9-]{8,40}$' or coalesce(p_session, '') !~ '^[A-Za-z0-9-]{8,40}$' then return; end if;
  if p_name not in ('sample_click','hero_cek','card_click','file_loaded','upscale_click','download_click','signup_open','topup_open','pack_click') then return; end if;
  if auth.uid() is not null and exists (select 1 from public.profiles where id = auth.uid() and user_role = 'admin') then return; end if;
  if (select count(*) from public.site_events where visitor = p_visitor and created_at > now() - interval '1 day') >= 200 then return; end if;
  if (select count(*) from public.site_events where created_at > now() - interval '1 minute') >= 1000 then return; end if;
  if random() < 0.01 then delete from public.site_events where created_at < now() - interval '90 days'; end if;
  insert into public.site_events (visitor, session, name, detail, user_id)
  values (p_visitor, p_session, p_name, nullif(left(regexp_replace(lower(coalesce(p_detail, '')), '[^a-z0-9_-]', '', 'g'), 20), ''), auth.uid());
end $$;
revoke all on function public.track_event(text, text, text, text) from public;
grant execute on function public.track_event(text, text, text, text) to anon, authenticated;

create or replace function public.admin_event_funnel(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(r order by (r->>'visitors')::int desc) from (
    select jsonb_build_object('name', name, 'detail', coalesce(detail, ''), 'visitors', count(distinct visitor), 'events', count(*)) r
    from public.site_events where created_at >= now() - make_interval(days => greatest(1, least(p_days, 90)))
    group by name, detail) x), '[]'::jsonb);
end $$;
revoke all on function public.admin_event_funnel(int) from public, anon;
grant execute on function public.admin_event_funnel(int) to authenticated;
