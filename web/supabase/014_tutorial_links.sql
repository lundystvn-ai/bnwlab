-- Admin → Tutorial: one Instagram/YouTube tutorial link per tool, shown as a "Tutorial" button in the header.
-- Stored in app_settings 'tutorials' (public read) as JSON {"cek": "https://…", …}; only clean video links are accepted.
create or replace function public.admin_set_setting(p_key text, p_value text)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare k text; v text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_key not in ('qris_static', 'kontak_whatsapp', 'pay_mode', 'promo_welcome_pct', 'promo_welcome_hours', 'tutorials') then raise exception 'invalid_key'; end if;
  if p_key = 'pay_mode' and p_value not in ('manual', 'midtrans') then raise exception 'invalid_value'; end if;
  if p_key = 'promo_welcome_pct' and (p_value !~ '^[0-9]{1,3}$' or p_value::int > 100) then raise exception 'invalid_value'; end if;
  if p_key = 'promo_welcome_hours' and (p_value !~ '^[0-9]{1,3}$' or p_value::int < 1 or p_value::int > 168) then raise exception 'invalid_value'; end if;
  if p_key = 'tutorials' then
    if length(p_value) > 2000 or jsonb_typeof(p_value::jsonb) <> 'object' then raise exception 'invalid_value'; end if;
    for k, v in select key, value from jsonb_each_text(p_value::jsonb) loop
      if k not in ('cek', 'ai', 'editor', 'vektor', 'gangsheet', 'upscale') then raise exception 'invalid_value'; end if;
      if v !~ '^https://(www\.instagram\.com/(reel|p|tv)/[A-Za-z0-9_-]{5,40}/|www\.youtube\.com/(watch\?v=|shorts/)[A-Za-z0-9_-]{6,20}|youtu\.be/[A-Za-z0-9_-]{6,20})$' then raise exception 'invalid_value'; end if;
    end loop;
  end if;
  insert into public.app_settings (key, value, updated_at) values (p_key, p_value, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
end $function$;
