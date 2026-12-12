-- Accounts that always see Midtrans at top-up (for Midtrans' own review), while other customers keep the normal method.
create or replace function public.my_pay_mode() returns text
language plpgsql stable security definer set search_path = public as $$
declare v_list text; v_email text;
begin
  if auth.uid() is null then return null; end if;
  select value into v_list from public.app_secrets where key = 'pay_test_emails';
  if coalesce(v_list, '') = '' then return null; end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is not null and v_email = any (string_to_array(replace(lower(v_list), ' ', ''), ',')) then return 'midtrans'; end if;
  return null;
end $$;
revoke all on function public.my_pay_mode() from public, anon;
grant execute on function public.my_pay_mode() to authenticated;

create or replace function public.admin_pay_testers(p_emails text default null) returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_emails is not null then
    v := array_to_string(array(select distinct e from unnest(string_to_array(replace(lower(p_emails), ' ', ''), ',')) e
                               where e ~ '^[^@,]+@[^@,]+\.[a-z]{2,}$' limit 5), ',');
    insert into public.app_secrets (key, value, updated_at) values ('pay_test_emails', v, now())
      on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;
  return coalesce((select value from public.app_secrets where key = 'pay_test_emails'), '');
end $$;
revoke all on function public.admin_pay_testers(text) from public, anon;
grant execute on function public.admin_pay_testers(text) to authenticated;

insert into public.app_secrets (key, value, updated_at) values ('pay_test_emails', 'bnwlabstudio@gmail.com', now())
  on conflict (key) do nothing;
