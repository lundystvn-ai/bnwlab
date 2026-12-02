-- "Buat Gambar AI": a new image from the customer's description (no upload).
-- Charge ref 'aic:<id>', ledger reason 'ai_create'. Same safety limits as Redraw AI, and the
-- hourly limit counts both features together. Refunds use the existing ai_refund (now also for ai_create).
-- Called only by the ai-redraw Edge Function (service role).
create or replace function public.ai_charge_create(p_user uuid, p_id text, p_cost int, p_hourly_limit int default 40)
returns int language plpgsql security definer set search_path = public as $$
declare v_balance int; v_ref text;
begin
  if p_id !~ '^[0-9a-f-]{36}$' or p_cost is null or p_cost <= 0 or p_cost > 100 then raise exception 'invalid'; end if;
  v_ref := 'aic:' || p_id;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  if exists (select 1 from public.credit_ledger where ref = v_ref) then raise exception 'duplicate'; end if;
  if (select count(*) from public.credit_ledger where user_id = p_user and reason = 'ai_refund_refused' and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'refused_limit';
  end if;
  if (select count(*) from public.credit_ledger where user_id = p_user and reason in ('ai_refund', 'ai_refund_refused') and ref like 'aif:%' and created_at > now() - interval '1 hour') >= 4 then
    raise exception 'too_many_failures';
  end if;
  if (select count(*) from public.credit_ledger where user_id = p_user and reason in ('ai_redraw', 'ai_revise', 'ai_create') and created_at > now() - interval '1 hour') >= p_hourly_limit then
    raise exception 'rate_limited';
  end if;
  select coalesce(sum(delta), 0)::int into v_balance from public.credit_ledger where user_id = p_user;
  if v_balance < p_cost then raise exception 'insufficient_credits'; end if;
  insert into public.credit_ledger (user_id, delta, reason, ref) values (p_user, -p_cost, 'ai_create', v_ref);
  return v_balance - p_cost;
end $$;

-- Redraw AI's hourly limit now also counts new AI images.
create or replace function public.ai_charge(p_user uuid, p_id text, p_cost int, p_parent text default null, p_hourly_limit int default 40)
returns int language plpgsql security definer set search_path = public as $$
declare v_balance int; v_ref text;
begin
  if p_id !~ '^[0-9a-f-]{36}$' or (p_parent is not null and p_parent !~ '^[0-9a-f-]{36}$')
     or p_cost is null or p_cost <= 0 or p_cost > 100 then raise exception 'invalid'; end if;
  v_ref := case when p_parent is null then 'ai:' || p_id else 'air:' || p_parent || ':' || p_id end;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  if exists (select 1 from public.credit_ledger where ref = v_ref) then raise exception 'duplicate'; end if;
  if (select count(*) from public.credit_ledger where user_id = p_user and reason = 'ai_refund_refused' and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'refused_limit';
  end if;
  if (select count(*) from public.credit_ledger where user_id = p_user and reason in ('ai_refund', 'ai_refund_refused') and ref like 'aif:%' and created_at > now() - interval '1 hour') >= 4 then
    raise exception 'too_many_failures';
  end if;
  if (select count(*) from public.credit_ledger where user_id = p_user and reason in ('ai_redraw', 'ai_revise', 'ai_create') and created_at > now() - interval '1 hour') >= p_hourly_limit then
    raise exception 'rate_limited';
  end if;
  if p_parent is not null then
    if not exists (select 1 from public.credit_ledger where user_id = p_user and ref = 'ai:' || p_parent and created_at > now() - interval '60 minutes') then
      raise exception 'revision_expired';
    end if;
    if (select count(*) from public.credit_ledger l where l.user_id = p_user and l.ref like 'air:' || p_parent || ':%' and l.delta < 0
          and not exists (select 1 from public.credit_ledger f where f.ref = 'aif:' || l.ref)) >= 3 then
      raise exception 'revision_limit';
    end if;
  end if;
  select coalesce(sum(delta), 0)::int into v_balance from public.credit_ledger where user_id = p_user;
  if v_balance < p_cost then raise exception 'insufficient_credits'; end if;
  insert into public.credit_ledger (user_id, delta, reason, ref)
    values (p_user, -p_cost, case when p_parent is null then 'ai_redraw' else 'ai_revise' end, v_ref);
  return v_balance - p_cost;
end $$;

-- Refund once per charge (ref 'aif:<charge ref>'), for Redraw AI and new AI images alike.
create or replace function public.ai_refund(p_user uuid, p_ref text, p_refused boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare v_delta int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  select delta into v_delta from public.credit_ledger where user_id = p_user and ref = p_ref and delta < 0 and reason in ('ai_redraw', 'ai_revise', 'ai_create');
  if v_delta is not null and not exists (select 1 from public.credit_ledger where ref = 'aif:' || p_ref) then
    insert into public.credit_ledger (user_id, delta, reason, ref)
      values (p_user, -v_delta, case when p_refused then 'ai_refund_refused' else 'ai_refund' end, 'aif:' || p_ref);
  end if;
  return (select coalesce(sum(delta), 0)::int from public.credit_ledger where user_id = p_user);
end $$;

revoke all on function public.ai_charge_create(uuid, text, int, int) from public, anon, authenticated;
grant execute on function public.ai_charge_create(uuid, text, int, int) to service_role;
revoke all on function public.ai_charge(uuid, text, int, text, int) from public, anon, authenticated;
revoke all on function public.ai_refund(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.ai_charge(uuid, text, int, text, int) to service_role;
grant execute on function public.ai_refund(uuid, text, boolean) to service_role;

-- Off for customers until the admin opens it; 30 credits per image.
insert into public.app_settings (key, value) values ('ai_create_enabled', '0'), ('ai_create_cost', '30')
  on conflict (key) do nothing;

-- Admin → Pengunjung (menu alat) and Admin → Tutorial also know the new page '#gambar'.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.admin_visit_stats(integer)'::regprocedure);
  n := replace(d, '''upscale'', ''ai'']', '''upscale'', ''ai'', ''gambar'']');
  if n <> d then execute n; end if;
  d := pg_get_functiondef('public.admin_set_setting(text, text)'::regprocedure);
  n := replace(d, '''gangsheet'', ''upscale'')', '''gangsheet'', ''upscale'', ''gambar'')');
  if n <> d then execute n; end if;
end $$;
