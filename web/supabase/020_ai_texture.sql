-- Efek Tekstur AI (page '#tekstur'): a design re-rendered as embroidery, chenille, fur, puff… by the ai-redraw function.
-- Priced and charged like Redraw AI. Off for customers until the admin opens it (Admin → Redraw AI).
insert into public.app_settings (key, value) values ('ai_texture_enabled', '0')
  on conflict (key) do nothing;

-- Admin → Pengunjung (menu alat) and Admin → Tutorial also know the new page.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.admin_visit_stats(integer)'::regprocedure);
  n := replace(d, '''upscale'', ''ai'', ''gambar'']', '''upscale'', ''ai'', ''gambar'', ''tekstur'']');
  if n <> d then execute n; end if;
  d := pg_get_functiondef('public.admin_set_setting(text, text)'::regprocedure);
  n := replace(d, '''gangsheet'', ''upscale'', ''gambar'')', '''gangsheet'', ''upscale'', ''gambar'', ''tekstur'')');
  if n <> d then execute n; end if;
end $$;
