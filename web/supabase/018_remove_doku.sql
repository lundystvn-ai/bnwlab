-- DOKU was removed (Midtrans is used). Undoes 016_doku.sql. The Edge Function "doku" now only answers 410.
drop function if exists public.doku_settle(uuid, numeric, text);
drop function if exists public.doku_expire(uuid);
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.admin_set_setting(text, text)'::regprocedure);
  n := replace(d, 'not in (''manual'', ''midtrans'', ''doku'')', 'not in (''manual'', ''midtrans'')');
  if n <> d then execute n; end if;
end $$;
delete from public.app_secrets where key in ('doku_client_id', 'doku_secret_key', 'doku_mode');
