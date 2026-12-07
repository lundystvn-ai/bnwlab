// Edge Function: doku — automatic top-ups through DOKU Checkout (hosted payment page: QRIS, VA, e-wallet).
// Customer: create (start a payment, returns DOKU's payment page URL), status (check a payment).
// Admin: config_status, save_config, test.
// DOKU: POST notification. The notification only tells us WHICH order changed; credits are added only after
// DOKU's Check Status API (called by us, signed with our key) says the order is paid with the right amount.
// The Client ID and Secret Key live in app_secrets and never leave the server.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

const DUE_MIN = 60;   // how long DOKU's payment page stays valid
const SITE = 'https://bnwlab.com';
type Admin = ReturnType<typeof createClient>;
type Conf = { cid: string; secret: string; mode: 'sandbox' | 'production' };

const host = (c: Conf) => (c.mode === 'production' ? 'https://api.doku.com' : 'https://api-sandbox.doku.com');
const mask = (k: string) => (k.length <= 10 ? '••••' : k.slice(0, 8) + '••••' + k.slice(-4));
const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const enc = new TextEncoder();

async function hmac(secret: string, text: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
// DOKU (non-SNAP) signature: HMAC-SHA256 over "Client-Id\nRequest-Id\nRequest-Timestamp\nRequest-Target[\nDigest]".
async function signature(c: Conf, reqId: string, ts: string, target: string, body?: string) {
  const lines = [`Client-Id:${c.cid}`, `Request-Id:${reqId}`, `Request-Timestamp:${ts}`, `Request-Target:${target}`];
  if (body !== undefined) lines.push(`Digest:${b64(await crypto.subtle.digest('SHA-256', enc.encode(body)))}`);
  return 'HMACSHA256=' + (await hmac(c.secret, lines.join('\n')));
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

async function conf(admin: Admin): Promise<Conf | null> {
  const { data } = await admin.from('app_secrets').select('key,value').in('key', ['doku_client_id', 'doku_secret_key', 'doku_mode']);
  const m = new Map((data ?? []).map((r: { key: string; value: string }) => [r.key, String(r.value ?? '')]));
  const cid = m.get('doku_client_id') || '', secret = m.get('doku_secret_key') || '';
  if (!cid || !secret) return null;
  return { cid, secret, mode: m.get('doku_mode') === 'production' ? 'production' : 'sandbox' };
}

async function doku(c: Conf, method: 'GET' | 'POST', target: string, payload?: unknown) {
  const reqId = crypto.randomUUID();
  const ts = new Date().toISOString().slice(0, 19) + 'Z';
  const body = payload === undefined ? undefined : JSON.stringify(payload);
  const res = await fetch(host(c) + target, {
    method,
    headers: {
      'Content-Type': 'application/json', 'Client-Id': c.cid, 'Request-Id': reqId, 'Request-Timestamp': ts,
      Signature: await signature(c, reqId, ts, target, method === 'POST' ? body : undefined),
    },
    body,
  });
  const data = await res.json().catch(() => ({}));
  return { http: res.status, data: data as Record<string, any> };
}

// Invoice numbers stay at 30 characters (DOKU's limit when cards are active): "BNW" + 27 hex characters.
const invoiceFor = (id: string) => 'BNW' + id.replace(/-/g, '').slice(0, 27).toUpperCase();

// Apply DOKU's Check Status answer to our payment row.
async function apply(admin: Admin, c: Conf, invoice: string) {
  if (!/^BNW[0-9A-F]{27}$/.test(invoice)) return 'ignored';
  const { data: p } = await admin.from('payments').select('id,status,provider').eq('provider_ref', invoice).maybeSingle();
  if (!p || p.provider !== 'doku') return 'ignored';
  if (p.status !== 'pending') return p.status;
  const s = await doku(c, 'GET', `/orders/v1/status/${encodeURIComponent(invoice)}`);
  if (s.http === 404) return 'pending';            // the customer has not picked a method yet
  if (s.http >= 400) { console.error('doku status', invoice, s.http, JSON.stringify(s.data).slice(0, 300)); return 'error'; }
  const st = String(s.data?.transaction?.status ?? '').toUpperCase();
  if (String(s.data?.order?.invoice_number ?? '') !== invoice) return 'pending';
  if (st === 'SUCCESS') {
    const via = [s.data?.service?.id, s.data?.channel?.id].filter(Boolean).join(' / ');
    const { error } = await admin.rpc('doku_settle', { p_id: p.id, p_amount: Number(s.data?.order?.amount), p_channel: String(via || '').slice(0, 60) || null });
    if (error) { console.error('settle', p.id, error.message); return /amount_mismatch/.test(error.message) ? 'mismatch' : 'error'; }
    return 'paid';
  }
  if (st === 'FAILED' || st === 'EXPIRED' || st === 'TIMEOUT') { await admin.rpc('doku_expire', { p_id: p.id }); return 'expired'; }
  return 'pending';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    if (req.method === 'GET') return json({ ok: true, service: 'doku' });
    const raw = await req.text();
    const body = (() => { try { return JSON.parse(raw); } catch { return {}; } })() as Record<string, any>;

    // ---------- notification from DOKU ----------
    if (!body.action && req.headers.get('Client-Id') && body.order?.invoice_number) {
      const c = await conf(admin);
      if (!c) return json({ error: 'not configured' }, 503);
      const invoice = String(body.order.invoice_number);
      // Signature check (logged only): the Check Status call below is what decides, so a wrong path in the
      // Request-Target cannot block a real payment, and a forged notification cannot add credits.
      const got = req.headers.get('Signature') ?? '';
      const rid = req.headers.get('Request-Id') ?? '', ts = req.headers.get('Request-Timestamp') ?? '';
      let ok = false;
      for (const t of [new URL(req.url).pathname, '/functions/v1/doku', '/doku']) {
        if (safeEqual(await signature({ ...c, cid: req.headers.get('Client-Id') ?? '' }, rid, ts, t, raw), got)) { ok = true; break; }
      }
      if (!ok) console.warn('doku notification signature did not match', invoice);
      const result = await apply(admin, c, invoice);
      return json({ ok: true, result });
    }

    // ---------- signed-in user ----------
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const userClient = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: u } = await userClient.auth.getUser();
    const user = u?.user;
    if (!user) throw new HttpError(401, 'Silakan login terlebih dahulu.');
    const isAdmin = async () => { const { data } = await admin.from('profiles').select('user_role').eq('id', user.id).maybeSingle(); return data?.user_role === 'admin'; };

    switch (body.action) {
      case 'create': {
        const c = await conf(admin);
        if (!c) throw new HttpError(503, 'Pembayaran otomatis belum aktif. Hubungi admin.');
        if (c.mode !== 'production' && !(await isAdmin())) throw new HttpError(403, 'Pembayaran otomatis sedang diuji coba. Untuk sementara pakai QRIS manual.');
        const { data: t, error } = await userClient.rpc('create_topup', { p_package: String(body.package ?? '') });
        if (error) throw new HttpError(400, /too_many_pending/.test(error.message) ? 'Terlalu banyak pembayaran yang belum selesai. Selesaikan atau batalkan dulu.' : /package_not_found/.test(error.message) ? 'Paket tidak ditemukan.' : 'Pembayaran gagal dibuat.');
        const pay = t as { id: string; package: string; nama: string; kredit: number; harga: number };
        const invoice = invoiceFor(pay.id);
        const back = `${SITE}/#kredit`;
        const { data: prof } = await admin.from('profiles').select('username').eq('id', user.id).maybeSingle();
        const r = await doku(c, 'POST', '/checkout/v1/payment', {
          order: {
            amount: pay.harga, invoice_number: invoice, currency: 'IDR',
            callback_url: back, callback_url_cancel: back, callback_url_result: back, auto_redirect: true,
            line_items: [{ id: pay.package, name: `Kredit BNW Lab ${pay.nama} (${pay.kredit})`.slice(0, 60), quantity: 1, price: pay.harga, type: 'Digital' }],
          },
          payment: { payment_due_date: DUE_MIN },
          customer: { id: user.id.slice(0, 36), name: String(prof?.username || user.email?.split('@')[0] || 'Pelanggan').slice(0, 50), email: user.email },
        });
        const payUrl = String(r.data?.response?.payment?.url ?? '');
        if (r.http !== 200 || !/^https:\/\//.test(payUrl)) {
          console.error('doku create', r.http, JSON.stringify(r.data).slice(0, 500));
          const why = Array.isArray(r.data?.error_messages) ? r.data.error_messages.join('; ') : String(r.data?.message ?? r.http);
          await admin.from('payments').update({ status: 'expired', provider: 'doku', note: ('Gagal membuat pembayaran DOKU: ' + why).slice(0, 300) }).eq('id', pay.id);
          if (await isAdmin()) throw new HttpError(502, `DOKU menolak (${r.http}): ${why}`);
          throw new HttpError(502, 'Halaman pembayaran gagal dibuat. Coba lagi sebentar atau hubungi admin.');
        }
        const expires = new Date(Date.now() + DUE_MIN * 60000).toISOString();
        await admin.from('payments').update({ provider: 'doku', provider_ref: invoice, pay_method: 'checkout', expires_at: expires }).eq('id', pay.id);
        return json({ id: pay.id, nama: pay.nama, kredit: pay.kredit, harga: pay.harga, url: payUrl, expires_at: expires, sandbox: c.mode !== 'production' });
      }
      case 'status': {
        const id = String(body.id ?? '');
        if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'ID pembayaran tidak valid.');
        const { data: p } = await admin.from('payments').select('id,user_id,status,provider,provider_ref,kredit').eq('id', id).maybeSingle();
        if (!p || p.user_id !== user.id) throw new HttpError(404, 'Pembayaran tidak ditemukan.');
        if (p.status !== 'pending' || p.provider !== 'doku') return json({ status: p.status, kredit: p.kredit });
        const c = await conf(admin);
        if (!c) return json({ status: p.status, kredit: p.kredit });
        const result = await apply(admin, c, String(p.provider_ref));
        return json({ status: result === 'paid' || result === 'expired' ? result : 'pending', kredit: p.kredit });
      }
      case 'config_status': {
        if (!(await isAdmin())) throw new HttpError(403, 'Hanya admin.');
        const c = await conf(admin);
        const { data } = await admin.from('app_secrets').select('key,value').in('key', ['doku_client_id', 'doku_secret_key', 'doku_mode']);
        const m = new Map((data ?? []).map((r: { key: string; value: string }) => [r.key, String(r.value ?? '')]));
        return json({
          configured: !!c, mode: m.get('doku_mode') === 'production' ? 'production' : 'sandbox',
          client_id: m.get('doku_client_id') || '', secret: m.get('doku_secret_key') ? mask(m.get('doku_secret_key')!) : '',
          notify_url: `${url}/functions/v1/doku`,
        });
      }
      case 'save_config': {
        if (!(await isAdmin())) throw new HttpError(403, 'Hanya admin.');
        const now = new Date().toISOString();
        const rows: { key: string; value: string; updated_at: string }[] = [{ key: 'doku_mode', value: body.mode === 'production' ? 'production' : 'sandbox', updated_at: now }];
        const cid = String(body.client_id ?? '').trim(), sk = String(body.secret_key ?? '').trim();
        if (cid) { if (!/^[A-Za-z0-9_-]{6,80}$/.test(cid)) throw new HttpError(400, 'Format Client ID tidak valid (contoh: BRN-0123-1234567890123).'); rows.push({ key: 'doku_client_id', value: cid, updated_at: now }); }
        if (sk) { if (sk.length < 16 || sk.length > 200 || /\s/.test(sk)) throw new HttpError(400, 'Format Secret Key tidak valid.'); rows.push({ key: 'doku_secret_key', value: sk, updated_at: now }); }
        const { error } = await admin.from('app_secrets').upsert(rows);
        if (error) throw new HttpError(500, 'Gagal menyimpan pengaturan.');
        return json({ message: 'Pengaturan DOKU disimpan.' });
      }
      case 'test': {
        if (!(await isAdmin())) throw new HttpError(403, 'Hanya admin.');
        const c = await conf(admin);
        if (!c) throw new HttpError(400, 'Client ID dan Secret Key belum diisi.');
        // Status of an order that does not exist: DOKU answers 404 when the key is right, 401/403 when it is not.
        const s = await doku(c, 'GET', '/orders/v1/status/BNWCEKKONEKSI');
        const txt = JSON.stringify(s.data);
        if (s.http === 401 || s.http === 403 || (s.http === 400 && /signature|client.?id|unauthori|invalid header/i.test(txt))) throw new HttpError(400, `Client ID atau Secret Key ditolak DOKU (${s.http}). Pastikan keduanya dari lingkungan yang sama dengan mode (Sandbox/Production).`);
        if (s.http >= 500) throw new HttpError(502, `DOKU sedang bermasalah (${s.http}). Coba lagi nanti.`);
        return json({ message: `Terhubung ke DOKU ${c.mode === 'production' ? 'Production' : 'Sandbox'} (kunci diterima).` });
      }
      default:
        throw new HttpError(400, 'Aksi tidak dikenal.');
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error('doku error', e);
    return json({ error: 'Terjadi kesalahan di server.' }, 500);
  }
});
