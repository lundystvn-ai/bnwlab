-- Halftone quick recipes: count which recipe customers pick (detail = recipe id).
create or replace function public.track_event(p_visitor text, p_session text, p_name text, p_detail text default null)
returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if coalesce(p_visitor, '') !~ '^[A-Za-z0-9-]{8,40}$' or coalesce(p_session, '') !~ '^[A-Za-z0-9-]{8,40}$' then return; end if;
  if p_name not in ('sample_click','hero_cek','card_click','file_loaded','upscale_click','download_click','signup_open','topup_open','pack_click','recipe_click') then return; end if;
  if auth.uid() is not null and exists (select 1 from public.profiles where id = auth.uid() and user_role = 'admin') then return; end if;
  if (select count(*) from public.site_events where visitor = p_visitor and created_at > now() - interval '1 day') >= 200 then return; end if;
  if (select count(*) from public.site_events where created_at > now() - interval '1 minute') >= 1000 then return; end if;
  if random() < 0.01 then delete from public.site_events where created_at < now() - interval '90 days'; end if;
  insert into public.site_events (visitor, session, name, detail, user_id)
  values (p_visitor, p_session, p_name, nullif(left(regexp_replace(lower(coalesce(p_detail, '')), '[^a-z0-9_-]', '', 'g'), 20), ''), auth.uid());
end $function$;
