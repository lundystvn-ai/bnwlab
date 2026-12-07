-- DOKU Checkout top-ups (Edge Function "doku"). Same rules as Midtrans: the amount must match exactly,
-- each payment adds credits once, and the welcome bonus only on the first paid top-up.
create or replace function public.doku_settle(p_id uuid, p_amount numeric, p_channel text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.payments; v_bal int; v_email text; v_pkg text; v_rp text; v_total int; v_grant int;
begin
  select * into r from public.payments where id = p_id for update;
  if not found then raise exception 'payment_not_found'; end if;
  if r.status = 'paid' then return jsonb_build_object('status', 'paid', 'already', true); end if;
  if coalesce(r.provider, '') <> 'doku' then raise exception 'wrong_provider'; end if;
  v_total := r.jumlah + coalesce(r.biaya, 0);
  v_rp := 'Rp' || replace(to_char(v_total, 'FM999,999,999'), ',', '.');
  if p_amount is null or p_amount <> v_total then
    update public.payments set note = left('Nominal DOKU ' || coalesce(p_amount::text, '?') || ' tidak sama dengan ' || v_total, 300) where id = p_id;
    perform public.notify_telegram('⚠️ <b>Nominal pembayaran tidak cocok</b>' || chr(10) || 'Kode: <code>' || upper(left(r.id::text, 8)) || '</code> · seharusnya ' || v_rp || ', masuk ' || coalesce(p_amount::text, '?') || '. Cek di DOKU Back Office.');
    raise exception 'amount_mismatch';
  end if;
  v_grant := r.kredit;
  if r.bonus > 0 and exists (select 1 from public.payments where user_id = r.user_id and status = 'paid' and bonus > 0 and id <> r.id) then
    v_grant := r.kredit - r.bonus;
  end if;
  update public.payments set status = 'paid', paid_at = now(),
    note = left('DOKU otomatis' || coalesce(' · ' || nullif(p_channel, ''), ''), 300) where id = p_id;
  v_bal := public.grant_credits(r.user_id, v_grant, 'topup_' || r.package_id, 'pay:' || r.id::text);
  select email into v_email from auth.users where id = r.user_id;
  select nama into v_pkg from public.credit_packages where id = r.package_id;
  perform public.notify_telegram('✅ <b>Pembayaran DOKU diterima</b>' || chr(10) ||
    '<b>' || v_rp || '</b>' || coalesce(' via ' || replace(replace(nullif(p_channel, ''), '<', ''), '>', ''), '') ||
    ' · ' || coalesce(v_pkg, r.package_id) || ' (' || v_grant || ' kredit' || case when r.bonus > 0 and v_grant = r.kredit then ', termasuk bonus ' || r.bonus else '' end || ')' || chr(10) ||
    'Akun: ' || replace(replace(replace(coalesce(v_email, '-'), '&', '&amp;'), '<', '&lt;'), '>', '&gt;') || chr(10) ||
    'Kode: <code>' || upper(left(r.id::text, 8)) || '</code> · kredit sudah masuk.');
  return jsonb_build_object('status', 'paid', 'balance', v_bal);
end $$;

create or replace function public.doku_expire(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.payments set status = 'expired' where id = p_id and status = 'pending' and provider = 'doku';
end $$;

revoke all on function public.doku_settle(uuid, numeric, text) from public, anon, authenticated;
revoke all on function public.doku_expire(uuid) from public, anon, authenticated;
grant execute on function public.doku_settle(uuid, numeric, text) to service_role;
grant execute on function public.doku_expire(uuid) to service_role;

-- Admin can pick DOKU as the payment method customers see.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.admin_set_setting(text, text)'::regprocedure);
  n := replace(d, 'not in (''manual'', ''midtrans'')', 'not in (''manual'', ''midtrans'', ''doku'')');
  if n <> d then execute n; end if;
end $$;
