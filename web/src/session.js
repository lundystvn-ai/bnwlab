// Who is signed in, their role, region and credit balance. Sign-in / sign-up / reset dialogs.
import { trackEvent } from './track.js';
import { db, onAfterInvoke, invoke } from './supa.js';
import { cfg, IG_DM } from './config.js';
import { $, esc, rupiah, openModal, closeModal, notice, icon } from './util.js';
import { leakedCount, leakedMessage } from './pwned.js';
import { parseTutorials } from './tutorial.js';
import { L, tr, pkgName, pkgNote } from './i18n.js';

export const state = {
  user: null,
  profile: null,
  credits: 0,
  region: { id: 'web', nama: 'Web', timezone: 'Asia/Jakarta' },
  regions: [{ id: 'web', nama: 'Web' }],
  packages: cfg.packages,
  welcome: null,   // { pct, endsAt } while the signed-in user may still claim the welcome bonus
};

const listeners = new Set();
export const onSession = (fn) => (listeners.add(fn), fn);
const emit = () => listeners.forEach((fn) => fn(state));

export const isAdmin = () => state.profile?.user_role === 'admin';
export const isManager = () => ['admin', 'supervisor'].includes(state.profile?.user_role);
export const regionId = () => state.profile?.wilayah_id || state.region?.id || 'web';
export const regionTz = () => state.region?.timezone || 'Asia/Jakarta';
export const regionName = (id) => state.regions.find((r) => String(r.id) === String(id))?.nama || id || '-';

export function setCredits(n) { state.credits = Math.max(0, Number(n) || 0); emit(); }
export async function refreshCredits() {
  if (!state.user) return emit();
  const { data, error } = await db.rpc('my_credits');
  if (!error && typeof data === 'number') setCredits(data);
  if (state.welcome) await loadWelcome();
}
onAfterInvoke(refreshCredits);

// ---------- welcome bonus: +P% credits on the first paid top-up within N hours of signing up ----------
export async function loadWelcome() {
  if (!state.user) { state.welcome = null; return; }
  const { data, error } = await db.rpc('welcome_offer');
  const ends = data?.ends_at ? new Date(data.ends_at) : null;
  state.welcome = !error && data?.active && ends && ends > new Date() ? { pct: Number(data.pct) || 0, endsAt: ends } : null;
  emit();
}
export const welcomePct = () => state.welcome?.pct || 0;
export const bonusFor = (kredit) => Math.round((kredit * promoPct()) / 100);
const pad2 = (n) => String(n).padStart(2, '0');
const fmtLeft = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)); return `${pad2(Math.floor(t / 3600))}:${pad2(Math.floor((t % 3600) / 60))}:${pad2(t % 60)}`; };
export function welcomeBanner() {
  if (state.welcome) {
    return `<div class="welcome-banner" role="status"><span class="wb-ic" aria-hidden="true">+${state.welcome.pct}%</span><span class="wb-tx"><b>${L(`Bonus akun baru: +${state.welcome.pct}% kredit`, `New-account bonus: +${state.welcome.pct}% credits`)}</b> ${L('untuk top-up pertama Anda. Satu kali saja.', 'on your first top-up. One time only.')}</span><span class="wb-time">${L('Berakhir dalam', 'Ends in')} <b class="mono" data-wtimer>${fmtLeft(state.welcome.endsAt - Date.now())}</b></span></div>`;
  }
  const pct = Number(cfg.promoPct) || 0;
  if (!state.user && pct > 0) {
    const h = Number(cfg.promoHours) || 24;
    return `<div class="welcome-banner" role="status"><span class="wb-ic" aria-hidden="true">+${pct}%</span><span class="wb-tx"><b>${L(`Bonus akun baru: +${pct}% kredit`, `New-account bonus: +${pct}% credits`)}</b> ${L(`untuk top-up pertama dalam ${h} jam setelah daftar (email terverifikasi). Satu kali saja.`, `on your first top-up within ${h} hours of signing up (verified email). One time only.`)}</span></div>`;
  }
  return '';
}

const promoPct = () => (state.welcome ? state.welcome.pct : (!state.user ? Number(cfg.promoPct) || 0 : 0));
function promoExample() {
  const pct = promoPct(); const p = state.packages.find((x) => x.populer) || state.packages[state.packages.length - 1];
  if (!p || !pct) return '';
  const b = Math.round((p.kredit * pct) / 100);
  return L(`Contoh paket ${esc(pkgName(p))}: ${p.kredit} + <b>${b} bonus</b> = <b>${p.kredit + b} kredit</b> dengan harga yang sama.`, `Example, ${esc(pkgName(p))} pack: ${p.kredit} + <b>${b} bonus</b> = <b>${p.kredit + b} credits</b> for the same price.`);
}
// Big ticket above the price cards. Signed-in eligible users get a live countdown; guests see the rule and a sign-up button.
export function promoTicket() {
  const pct = promoPct(); if (!pct) return '';
  const hours = Number(cfg.promoHours) || 24;
  const left = state.welcome ? fmtLeft(state.welcome.endsAt - Date.now()).split(':') : null;
  const clock = left ? `<div class="pt-clock" role="timer" aria-label="${L('Sisa waktu bonus', 'Bonus time left')}">
      <span><b data-wp="h">${left[0]}</b><i>${L('jam', 'hrs')}</i></span><span><b data-wp="m">${left[1]}</b><i>${L('menit', 'min')}</i></span><span><b data-wp="s">${left[2]}</b><i>${L('detik', 'sec')}</i></span></div>` : `<div class="pt-note">${L(`Berlaku ${hours} jam sejak akun dibuat`, `Valid ${hours} hours from sign-up`)}</div>`;
  const cta = state.welcome ? `<button class="btn btn-xl pt-cta" data-topup>${L('Isi kredit, ambil bonus', 'Top up, claim the bonus')}</button>` : `<button class="btn btn-xl pt-cta" data-signup>${L('Daftar, ambil bonus', 'Sign up, claim the bonus')}</button>`;
  return `<aside class="promo-ticket" role="status">
    <div class="pt-num" aria-hidden="true"><span>+${pct}%</span></div>
    <div class="pt-body">
      <h3>${L('Bonus kredit untuk akun baru', 'Bonus credits for new accounts')}</h3>
      <p>${L(`Top-up pertama dalam ${hours} jam setelah daftar dapat <b>${pct}% kredit lebih banyak</b>.`, `Your first top-up within ${hours} hours of signing up earns <b>${pct}% more credits</b>.`)} ${promoExample()}</p>
      <p class="pt-fine">${L('Satu kali per akun, untuk top-up pertama yang berhasil dibayar. Email harus terverifikasi.', 'Once per account, on the first paid top-up. Verified email required.')}</p>
    </div>
    <div class="pt-act">${clock}${cta}</div>
  </aside>`;
}
// Small pill in the hero.
export function heroPromo() {
  const pct = promoPct();
  const free = !state.user ? `<button type="button" class="ho-cell ho-free" data-signup><b class="ho-big">5</b><span class="ho-tx"><b>${L('kredit gratis', 'free credits')}</b><small>${L('untuk akun baru, daftar sekarang', 'for new accounts, sign up now')}</small></span></button>` : '';
  let promo = '';
  if (pct && state.welcome) promo = `<a class="ho-cell ho-promo" href="#harga" data-route="harga"><b class="ho-big">+${pct}%</b><span class="ho-tx"><b>${L('bonus kredit', 'bonus credits')}</b><small>${L('top-up pertama, sisa', 'first top-up, ends in')} <span class="mono" data-wtimer>${fmtLeft(state.welcome.endsAt - Date.now())}</span></small></span></a>`;
  else if (pct) promo = `<a class="ho-cell ho-promo" href="#harga" data-route="harga"><b class="ho-big">+${pct}%</b><span class="ho-tx"><b>${L('bonus kredit', 'bonus credits')}</b><small>${L('di top-up pertama', 'on first top-up')}</small></span></a>`;
  return (free || promo) ? `<div class="hero-offer">${free}${promo}</div>` : '';
}
const setTimers = (left) => {
  const t = fmtLeft(left), [h, m, sec] = t.split(':');
  document.querySelectorAll('[data-wtimer]').forEach((n) => (n.textContent = t));
  document.querySelectorAll('[data-wp="h"]').forEach((n) => (n.textContent = h));
  document.querySelectorAll('[data-wp="m"]').forEach((n) => (n.textContent = m));
  document.querySelectorAll('[data-wp="s"]').forEach((n) => (n.textContent = sec));
};
setInterval(() => {
  const w = state.welcome; if (!w) return;
  const left = w.endsAt - Date.now();
  if (left <= 0) { state.welcome = null; document.querySelectorAll('.welcome-banner,.promo-ticket,.hero-promo').forEach((n) => n.remove()); emit(); return; }
  setTimers(left);
}, 1000);

export async function loadPackages() {
  const { data } = await db.from('credit_packages').select('id,nama,kredit,harga,catatan,populer').eq('aktif', true).order('urutan');
  if (data?.length) state.packages = data;
}

async function loadProfile(session) {
  const u = session.user;
  const [p, w, pm] = await Promise.all([
    db.from('profiles').select('username,user_role,wilayah_id').eq('id', u.id).maybeSingle(),
    db.from('wilayah').select('id,nama,timezone'),
    db.rpc('my_pay_mode').then((r) => r, () => ({ data: null })),
  ]);
  state.payOverride = pm?.data === 'midtrans' ? 'midtrans' : null;   // test accounts (Admin → Midtrans) always pay through Midtrans
  const username = p.data?.username || (u.email || 'pengguna').split('@')[0];
  state.user = { id: u.id, email: u.email };
  state.profile = { username, nama: username, user_role: p.data?.user_role || 'user', wilayah_id: p.data?.wilayah_id || 'web' };
  if (w.data?.length) {
    state.regions = w.data;
    state.region = w.data.find((r) => r.id === state.profile.wilayah_id) || w.data[0];
  }
  await refreshCredits();
  await loadWelcome().catch(() => {});
  emit();
}

export async function applySession(session) {
  if (!session?.user) { clearSession(); return; }
  if (state.user?.id !== session.user.id) await loadProfile(session);
}
export function clearSession() {
  state.user = null; state.profile = null; state.credits = 0; state.welcome = null; state.payOverride = null; emit();
}
export async function signOut() { await db.auth.signOut(); clearSession(); }

// ---------- dialogs ----------
const redirectTo = () => location.origin + location.pathname;

// Failed sign-ins: after 5 wrong passwords for one email (or 10 in total) this browser waits 15 minutes.
// It slows down people guessing through the form; Supabase's own limits and CAPTCHA protect the API itself.
const LOCK = { perEmail: 5, total: 10, minutes: 15, key: 'bnw-login-fails' };
function failLog() { try { return JSON.parse(localStorage.getItem(LOCK.key) || '[]').filter((f) => Date.now() - f.t < LOCK.minutes * 60000); } catch { return []; } }
function saveFails(list) { try { localStorage.setItem(LOCK.key, JSON.stringify(list.slice(-30))); } catch { /* private mode */ } }
function lockState(email) {
  const list = failLog(), mine = list.filter((f) => f.e === email);
  const hit = mine.length >= LOCK.perEmail ? mine : list.length >= LOCK.total ? list : null;
  const until = hit ? hit[hit.length - 1].t + LOCK.minutes * 60000 : 0;
  return { locked: until > Date.now(), until, left: Math.max(0, Math.min(LOCK.perEmail - mine.length, LOCK.total - list.length)) };
}
const noteFail = (email) => saveFails([...failLog(), { e: email, t: Date.now() }]);
const clearFails = (email) => saveFails(failLog().filter((f) => f.e !== email));
const minutesLeft = (until) => Math.max(1, Math.ceil((until - Date.now()) / 60000));

export function authDialog(mode = 'masuk', email = '', after) {
  if (mode === 'daftar') trackEvent('signup_open');
  if (mode === 'link') mode = 'masuk';
  const daftar = mode === 'daftar', lupa = mode === 'lupa', noPass = lupa;
  const title = daftar ? L('Daftar akun', 'Create an account') : lupa ? L('Lupa password', 'Forgot password') : L('Masuk', 'Sign in');
  openModal(`
    <div class="modal-logo"><img src="/logo-64.png" alt="BNW Lab" height="28"></div>
    <h3>${title}</h3>
    ${daftar ? `<p class="muted">${L('Akun baru langsung dapat <b>5 kredit gratis</b> untuk mencoba.', 'New accounts get <b>5 free credits</b> to try it out.')}</p>` : ''}
    ${lupa ? `<p class="muted">${L('Masukkan email akun. Kami kirim kode untuk membuat atau mengganti password.', 'Enter your account email. We will send a code to create or change your password.')}</p>` : ''}
    <form id="pwForm" class="form">
      ${daftar ? `<div class="field"><label for="pwName">${L('Nama', 'Name')}</label><input id="pwName" required autocomplete="name" autofocus></div>` : ''}
      <div class="field"><label for="pwEmail">Email</label><input id="pwEmail" type="email" required autocomplete="email" value="${esc(email)}"${daftar ? '' : ' autofocus'}></div>
      ${noPass ? '' : `<div class="field"><label for="pwPass">Password${daftar ? ` <span class="muted">${L('(minimal 8 karakter)', '(at least 8 characters)')}</span>` : ''}</label><input id="pwPass" type="password" required minlength="${daftar ? 8 : 1}" autocomplete="${daftar ? 'new-password' : 'current-password'}"></div>`}
      <div id="pwMsg" aria-live="polite"></div>
      ${daftar ? `<p class="xs muted" style="margin:0">${L('Dengan mendaftar, Anda menyetujui <a href="#ketentuan">Syarat &amp; Ketentuan</a> dan <a href="#privasi">Kebijakan Privasi</a>.', 'By signing up you agree to the <a href="#ketentuan">Terms of Service</a> and <a href="#privasi">Privacy Policy</a>.')}</p>` : ''}
      <button class="btn btn-primary btn-lg btn-block" type="submit" id="pwSubmit">${daftar ? L('Daftar', 'Sign up') : lupa ? L('Kirim kode', 'Send code') : L('Masuk', 'Sign in')}</button>
    </form>
    <div class="auth-links">
      ${lupa ? `<a href="#" data-pw="masuk">${L('← Kembali ke Masuk', '← Back to sign in')}</a>` : `
        ${daftar ? `<a href="#" data-pw="masuk">${L('Sudah punya akun? Masuk', 'Already have an account? Sign in')}</a>` : `<a href="#" data-pw="daftar">${L('Belum punya akun? Daftar', 'No account yet? Sign up')}</a>`}
        ${mode === 'masuk' ? `<a href="#" data-pw="lupa">${L('Lupa password?', 'Forgot password?')}</a>` : ''}`}
    </div>`);
  document.querySelectorAll('[data-pw]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); authDialog(a.dataset.pw, $('pwEmail').value.trim(), after); }));
  $('pwForm').onsubmit = async (e) => {
    e.preventDefault();
    const em = $('pwEmail').value.trim().toLowerCase();
    const btn = $('pwSubmit'), label = btn.textContent;
    btn.disabled = true; btn.textContent = L('Memproses…', 'Working…');
    let error = null, session = null, okMsg = '';
    if (lupa) {
      ({ error } = await db.auth.resetPasswordForEmail(em, { redirectTo: redirectTo() }));
      okMsg = L(`Link untuk membuat/mengganti password dikirim ke <b>${esc(em)}</b>.`, `We sent a link to create or change your password to <b>${esc(em)}</b>.`);
    } else if (daftar) {
      const leaked = await leakedCount($('pwPass').value);
      if (leaked) { btn.disabled = false; btn.textContent = label; $('pwMsg').innerHTML = notice(leakedMessage(leaked), 'error'); return; }
      const r = await db.auth.signUp({ email: em, password: $('pwPass').value, options: { emailRedirectTo: redirectTo(), data: { name: $('pwName').value.trim() } } });
      error = r.error; session = r.data?.session;
      okMsg = L(`Akun dibuat. Cek email <b>${esc(em)}</b> dan klik link konfirmasi, lalu masuk.`, `Account created. Check <b>${esc(em)}</b>, click the confirmation link, then sign in.`);
      if (!error && r.data?.user && r.data.user.identities?.length === 0) error = { message: L('Email ini sudah terdaftar. Silakan masuk, atau pakai "Lupa password".', 'This email is already registered. Sign in, or use "Forgot password".') };
    } else {
      const lk = lockState(em);
      if (lk.locked) {
        btn.disabled = false; btn.textContent = label;
        $('pwMsg').innerHTML = notice(L(`Terlalu banyak percobaan gagal. Coba lagi dalam <b>${minutesLeft(lk.until)} menit</b>, atau klik <a href="#" data-pw-lupa>Lupa password?</a> untuk membuat password baru.`, `Too many failed attempts. Try again in <b>${minutesLeft(lk.until)} min</b>, or click <a href="#" data-pw-lupa>Forgot password?</a> to set a new one.`), 'error');
        $('pwMsg').querySelector('[data-pw-lupa]').onclick = (ev) => { ev.preventDefault(); authDialog('lupa', em, after); };
        return;
      }
      const r = await db.auth.signInWithPassword({ email: em, password: $('pwPass').value });
      error = r.error; session = r.data?.session;
      if (error && /invalid login/i.test(error.message)) noteFail(em);
      if (!error) clearFails(em);
    }
    btn.disabled = false; btn.textContent = label;
    if (!error && lupa) return otpDialog(em, '', after);
    if (error && !lupa && !daftar && /not confirmed/i.test(error.message)) return checkEmailDialog(em, after, true);
    if (error) {
      const lk = !lupa && !daftar ? lockState(em) : null;
      const m = /invalid login/i.test(error.message)
        ? (lk?.locked
          ? L(`Password salah 5 kali. Demi keamanan, coba lagi dalam <b>${minutesLeft(lk.until)} menit</b>, atau pakai "Lupa password?" untuk membuat password baru.`, `Wrong password 5 times. For security, try again in <b>${minutesLeft(lk.until)} min</b>, or use "Forgot password?" to set a new one.`)
          : L(`Email atau password salah. Sisa percobaan: <b>${lk?.left ?? ''}</b>. Lupa? Klik "Lupa password?".`, `Wrong email or password. Attempts left: <b>${lk?.left ?? ''}</b>. Forgot it? Click "Forgot password?".`))
        : /too many|rate limit|429/i.test(error.message)
        ? L('Terlalu banyak percobaan dari jaringan ini. Tunggu beberapa menit lalu coba lagi.', 'Too many attempts from this network. Wait a few minutes and try again.')
        : /not confirmed/i.test(error.message) ? L('Email belum dikonfirmasi. Cek email dan klik link konfirmasi.', 'Your email is not confirmed yet. Check your inbox and click the confirmation link.') : esc(error.message);
      $('pwMsg').innerHTML = notice(m, 'error');
    } else if (session) {
      await applySession(session); closeModal(); after?.();
    } else if (daftar) checkEmailDialog(em, after);
    else $('pwMsg').innerHTML = notice(okMsg, 'ok');
  };
}

// After sign-up (or a sign-in before confirming): say clearly where the email is, and let the customer send it again.
export async function resendConfirmation(email) {
  return db.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo() } });
}
function checkEmailDialog(email, after, notConfirmed = false) {
  const gmail = /@(gmail|googlemail)\.com$/i.test(email);
  openModal(`
    <div class="mail-check">
      <div class="mail-ic">${icon('mail')}</div>
      <h3>${notConfirmed ? L('Konfirmasi email dulu', 'Confirm your email first') : L('Cek email Anda', 'Check your email')}</h3>
      <p class="muted">${notConfirmed
        ? L(`Akun <b>${esc(email)}</b> belum dikonfirmasi. Klik link di email dari BNW Lab untuk mengaktifkannya.`, `<b>${esc(email)}</b> is not confirmed yet. Click the link in the email from BNW Lab to activate it.`)
        : L(`Kami mengirim link konfirmasi ke <b>${esc(email)}</b>. Klik link itu untuk mengaktifkan akun dan mendapat <b>5 kredit gratis</b>.`, `We sent a confirmation link to <b>${esc(email)}</b>. Click it to activate your account and get <b>5 free credits</b>.`)}</p>
    </div>
    <ol class="mail-steps small">
      <li>${L('Buka email dengan judul <b>Konfirmasi</b> dari BNW Lab / Supabase.', 'Open the <b>confirmation</b> email from BNW Lab / Supabase.')}</li>
      <li>${L('Tidak ada di Kotak Masuk? Cek folder <b>Spam</b> dan tab <b>Promosi</b>.', 'Not in your inbox? Check <b>Spam</b> and the <b>Promotions</b> tab.')}</li>
      <li>${L('Klik <b>Konfirmasi email</b>. Anda langsung masuk ke BNW Lab.', 'Click <b>Confirm email</b>. You are signed in to BNW Lab right away.')}</li>
    </ol>
    <div id="ceMsg" aria-live="polite"></div>
    <div class="stack" style="gap:8px">
      ${gmail ? `<a class="btn btn-primary btn-lg btn-block" href="https://mail.google.com/mail/u/0/#search/in%3Aanywhere+konfirmasi+OR+confirm+newer_than%3A1d" target="_blank" rel="noopener">${icon('mail', 'i i-sm')}${L('Buka Gmail', 'Open Gmail')}</a>` : ''}
      <button class="btn ${gmail ? 'btn-secondary' : 'btn-primary btn-lg'} btn-block" id="ceResend">${L('Kirim ulang email', 'Send the email again')}</button>
    </div>
    <div class="auth-links"><a href="#" id="ceLogin">${L('Sudah konfirmasi? Masuk', 'Confirmed? Sign in')}</a><a href="#" id="ceWrong">${L('Salah email? Daftar lagi', 'Wrong email? Sign up again')}</a></div>`);
  $('ceLogin').onclick = (e) => { e.preventDefault(); authDialog('masuk', email, after); };
  $('ceWrong').onclick = (e) => { e.preventDefault(); authDialog('daftar', '', after); };
  const btn = $('ceResend'), label = btn.textContent;
  let timer = 0;
  const cooldown = (sec) => {
    clearInterval(timer); btn.disabled = true;
    const tick = () => { if (!btn.isConnected) return clearInterval(timer); if (sec <= 0) { clearInterval(timer); btn.disabled = false; btn.textContent = label; return; } btn.textContent = L(`Kirim ulang dalam ${sec} dtk`, `Send again in ${sec}s`); sec--; };
    tick(); timer = setInterval(tick, 1000);
  };
  if (!notConfirmed) cooldown(60);   // the first email was sent a moment ago
  btn.onclick = async () => {
    btn.disabled = true; btn.textContent = L('Mengirim…', 'Sending…');
    const { error } = await resendConfirmation(email);
    if (error) {
      const wait = /rate|seconds|after/i.test(error.message);
      $('ceMsg').innerHTML = notice(wait ? L('Tunggu sebentar sebelum mengirim ulang (maks. 1 kali per menit).', 'Please wait a moment before sending again (once a minute).') : esc(error.message), 'error');
      cooldown(wait ? 60 : 5); return;
    }
    $('ceMsg').innerHTML = notice(L('Email baru sudah dikirim. Pakai link di email yang paling baru.', 'A new email is on its way. Use the link in the newest one.'), 'ok');
    cooldown(60);
  };
}

function otpDialog(email, msg = '', after) {
  openModal(`
    <h3>${L('Masukkan kode', 'Enter the code')}</h3>
    <p class="muted">${L(`Kode verifikasi dikirim ke <b>${esc(email)}</b>. Cek folder Spam bila tidak ada.`, `We sent a verification code to <b>${esc(email)}</b>. Check your Spam folder if you don't see it.`)}</p>
    <form id="otpForm" class="form">
      <div class="field"><label for="otpCode">${L('Kode dari email', 'Code from the email')}</label>
        <input id="otpCode" class="otp" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" placeholder="123456" autofocus></div>
      <div id="otpMsg" aria-live="polite">${msg}</div>
      <button class="btn btn-primary btn-lg btn-block" type="submit" id="otpSubmit">${L('Verifikasi', 'Verify')}</button>
    </form>
    <div class="auth-links"><a href="#" id="otpResend">${L('Kirim ulang kode', 'Resend code')}</a><a href="#" id="otpBack">${L('← Ganti email', '← Change email')}</a></div>`);
  $('otpBack').onclick = (e) => { e.preventDefault(); authDialog('lupa', email, after); };
  $('otpResend').onclick = async (e) => {
    e.preventDefault();
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: redirectTo() });
    $('otpMsg').innerHTML = error ? notice(esc(error.message), 'error') : notice(L('Kode baru dikirim. Pakai kode yang paling baru.', 'A new code was sent. Use the most recent one.'), 'ok');
  };
  $('otpForm').onsubmit = async (e) => {
    e.preventDefault();
    const b = $('otpSubmit'); b.disabled = true; b.textContent = L('Memeriksa…', 'Checking…');
    const { data, error } = await db.auth.verifyOtp({ email, token: $('otpCode').value.trim(), type: 'recovery' });
    b.disabled = false; b.textContent = L('Verifikasi', 'Verify');
    if (error || !data?.session) {
      $('otpMsg').innerHTML = notice(/expired|invalid/i.test(error?.message || '') ? L('Kode salah atau sudah kedaluwarsa. Periksa lagi, atau klik "Kirim ulang kode".', 'The code is wrong or expired. Check it, or click "Resend code".') : esc(error?.message || L('Verifikasi gagal.', 'Verification failed.')), 'error');
      return;
    }
    await applySession(data.session);
    newPasswordDialog(after);
  };
}

export function newPasswordDialog(after) {
  openModal(`
    <h3>${L('Buat password baru', 'Create a new password')}</h3>
    <form id="npForm" class="form">
      <div class="field"><label for="npPass">${L('Password baru', 'New password')} <span class="muted">${L('(minimal 8 karakter)', '(at least 8 characters)')}</span></label><input id="npPass" type="password" required minlength="8" autocomplete="new-password" autofocus></div>
      <div id="npMsg" aria-live="polite"></div>
      <div class="modal-actions"><button type="button" class="btn btn-quiet" data-close>${L('Nanti', 'Later')}</button><button class="btn btn-primary" type="submit">${L('Simpan password', 'Save password')}</button></div>
    </form>`);
  $('npForm').onsubmit = async (e) => {
    e.preventDefault();
    const leaked = await leakedCount($('npPass').value);
    if (leaked) { $('npMsg').innerHTML = notice(leakedMessage(leaked), 'error'); return; }
    const { error } = await db.auth.updateUser({ password: $('npPass').value });
    if (error) { $('npMsg').innerHTML = notice(esc(error.message), 'error'); return; }
    $('npMsg').innerHTML = notice(L('Password disimpan. Mulai sekarang bisa masuk dengan email + password.', 'Password saved. From now on you can sign in with email + password.'), 'ok');
    setTimeout(() => { closeModal(); after?.(); }, 1200);
  };
}

// ---------- top-up: pick a package → QRIS with the amount → "Saya sudah bayar" → admin confirms ----------
export async function loadSettings() {
  const { data } = await db.from('app_settings').select('key,value');
  for (const r of data || []) {
    if (r.key === 'qris_static' && r.value) cfg.qrisStatic = r.value;
    if (r.key === 'kontak_whatsapp') cfg.kontakWhatsApp = r.value;
    if (r.key === 'pay_mode') cfg.payMode = r.value;
    if (r.key === 'promo_welcome_pct') cfg.promoPct = Number(r.value) || 0;
    if (r.key === 'promo_welcome_hours') cfg.promoHours = Number(r.value) || 24;
    if (r.key === 'ai_enabled') cfg.aiEnabled = r.value === '1';
    if (r.key === 'ai_create_enabled') cfg.aiCreate.enabled = r.value === '1';
    if (r.key === 'ai_create_cost') { const n = Number(r.value); if (Number.isInteger(n) && n > 0) cfg.aiCreate.cost = n; }
    if (r.key === 'tutorials') cfg.tutorials = parseTutorials(r.value);
    if (r.key === 'ai_prices') { try { const p = JSON.parse(r.value); if (p?.cost?.['2K'] && p?.revise?.['2K']) cfg.aiPrices = p; } catch {} }
  }
}


export async function topupDialog(reason = '', opts = {}) {
  trackEvent('topup_open');
  if (!state.user) { authDialog('daftar', '', () => topupDialog(reason, opts)); return; }
  const mine = await db.from('payments').select('id,package_id,kredit,jumlah,biaya,status,claimed_at,created_at,provider,pay_method,va_bank,va_number,biller_code,expires_at').eq('user_id', state.user.id).order('created_at', { ascending: false }).limit(5);
  const waiting = (mine.data || []).filter((p) => p.status === 'pending' && p.claimed_at);
  const openVa = (mine.data || []).filter((p) => p.status === 'pending' && p.pay_method === 'va' && p.va_number && new Date(p.expires_at) > new Date());
  openModal(`
    <h3>${L('Isi kredit', 'Top up credits')}</h3>
    ${reason ? `<p class="muted">${esc(reason)}</p>` : ''}
    <div class="wallet-now"><svg class="coin" aria-hidden="true"><use href="#i-credit-sm"/></svg>${L(`Saldo sekarang <b class="mono">${state.credits}</b> kredit`, `Current balance <b class="mono">${state.credits}</b> credits`)}</div>
    ${waiting.length ? notice(L(`${waiting.length} pembayaran menunggu konfirmasi admin (${waiting.map((p) => rupiah(p.jumlah)).join(', ')}). Kredit masuk otomatis setelah dicek.`, `${waiting.length} payment(s) waiting for admin confirmation (${waiting.map((p) => rupiah(p.jumlah)).join(', ')}). Credits are added once checked.`), 'warn') : ''}
    ${openVa.map((p) => `<div class="va-open"><span class="small">${L(`Transfer belum selesai: <b>${rupiah(p.jumlah + (p.biaya || 0))}</b> ke ${esc(bankName(p.va_bank))} VA`, `Unfinished transfer: <b>${rupiah(p.jumlah + (p.biaya || 0))}</b> to ${esc(bankName(p.va_bank))} VA`)}</span><button class="btn btn-secondary btn-sm" data-va="${esc(p.id)}">${L('Lihat nomor', 'Show number')}</button></div>`).join('')}
    ${welcomeBanner()}
    <div class="pack-list" role="list">${state.packages.map((p) => { const bn = bonusFor(p.kredit); return `
      <button class="pack pack-btn${p.populer ? ' pop' : ''}" data-pack="${esc(p.id)}" role="listitem">
        <span class="pk-main">
          <span class="pk-top"><b class="pack-name">${esc(pkgName(p))}</b>${p.populer ? `<span class="badge b-accent">${L('Terlaris', 'Most popular')}</span>` : ''}</span>
          <span class="pk-credits"><svg class="coin" aria-hidden="true"><use href="#i-credit-sm"/></svg>${bn ? `<b>${p.kredit + bn}</b> ${L('kredit', 'credits')} <s>${p.kredit}</s> <i class="pk-bonus">+${bn} bonus</i>` : `<b>${p.kredit}</b> ${L('kredit', 'credits')}`}</span>
          <span class="pk-meta">${L(`${rupiah(Math.round(p.harga / p.kredit))} per kredit`, `${rupiah(Math.round(p.harga / p.kredit))} per credit`)} · ${esc(pkgNote(p))}</span>
        </span>
        <b class="pack-price">${rupiah(p.harga)}</b>
      </button>`; }).join('')}</div>
    <p class="muted small">${(payMode() === 'doku' && !opts.midtrans) || opts.doku
      ? L('Bayar lewat halaman aman DOKU: QRIS, transfer bank (Virtual Account), atau e-wallet. Kredit masuk otomatis dan tidak hangus.', 'Pay on DOKU\'s secure page: QRIS, bank transfer (Virtual Account) or e-wallet. Credits arrive automatically and never expire.')
      : L('Bayar dengan QRIS dari e-wallet atau m-banking apa pun. Kredit tidak hangus.', 'Pay with QRIS from any Indonesian e-wallet or mobile banking app. Credits never expire.')}</p>
    <div id="tpMsg"></div>`);
  document.querySelectorAll('[data-pack]').forEach((b) => (b.onclick = () => startTopup(b.dataset.pack, b, opts)));
  document.querySelectorAll('[data-va]').forEach((b) => (b.onclick = () => {
    const p = openVa.find((x) => x.id === b.dataset.va); if (!p) return;
    const pk = state.packages.find((x) => x.id === p.package_id) || { nama: p.package_id };
    showVa({ id: p.id, method: 'va', bank: p.va_bank, va_number: p.va_number, biller_code: p.biller_code, harga: p.jumlah, biaya: p.biaya || 0, kredit: p.kredit, nama: pk.nama, expires_at: p.expires_at, sandbox: false });
  }));
}

// The payment customers see; a test account set in Admin → Midtrans always gets Midtrans.
const payMode = () => state.payOverride || cfg.payMode;
async function startTopup(packId, btn, opts = {}) {
  trackEvent('pack_click', packId);
  if ((payMode() === 'doku' && !opts.midtrans) || opts.doku) return dokuTopup(packId, btn);
  if (payMode() === 'midtrans' || opts.midtrans) return midtransTopup(packId, btn);
  btn.disabled = true;
  let { data, error } = await db.rpc('create_topup', { p_package: packId });
  btn.disabled = false;
  let offline = false;   // database not upgraded yet: still show the QRIS, confirm by Instagram DM
  if (error && /function .* does not exist|Could not find the function|schema cache/i.test(error.message)) {
    const p = state.packages.find((x) => x.id === packId);
    if (p) { data = { id: 'manual-' + Date.now().toString(36), package: p.id, nama: p.nama, kredit: p.kredit, harga: p.harga }; error = null; offline = true; }
  }
  if (error) {
    const m = /too_many_pending/.test(error.message) ? L('Terlalu banyak pembayaran yang belum selesai. Selesaikan atau batalkan dulu.', 'Too many unfinished payments. Complete or cancel them first.') : esc(tr(error.message));
    $('tpMsg').innerHTML = notice(m, 'error');
    if (/too_many_pending/.test(error.message)) {
      $('tpMsg').insertAdjacentHTML('beforeend', `<button class="btn btn-secondary tp-clear" id="tpClear">${L('Batalkan semua tagihan yang belum dibayar', 'Cancel all unpaid invoices')}</button>`);
      $('tpClear').onclick = async (ev) => {
        ev.currentTarget.disabled = true;
        const { data: rows } = await db.from('payments').select('id').eq('user_id', state.user.id).eq('status', 'pending').is('claimed_at', null);
        for (const r of rows || []) await db.rpc('cancel_topup', { p_id: r.id });
        topupDialog('', opts);
      };
    }
    return;
  }
  let payload, svg;
  try {
    const { dynamicQris } = await import('./qris.js');
    const QR = (await import('qrcode')).default;
    payload = dynamicQris(cfg.qrisStatic, data.harga);
    svg = await QR.toString(payload, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#000000', light: '#ffffff' } });
  } catch (e) {
    if (/dynamically imported module|Importing a module script failed/i.test(String(e.message))) {
      $('tpMsg').innerHTML = notice(L('Situs baru saja diperbarui. Memuat ulang halaman…', 'The site was just updated. Reloading…'), 'info');
      setTimeout(() => location.reload(), 900); return;
    }
    $('tpMsg').innerHTML = notice(L('QRIS tidak dapat dibuat: ', 'Could not create the QRIS code: ') + esc(e.message), 'error'); return;
  }
  const { merchantName } = await import('./qris.js');
  const ref = offline ? data.id.slice(-6).toUpperCase() : String(data.id).slice(0, 8).toUpperCase();
  openModal(`
    <h3>${L('Bayar', 'Pay')} ${rupiah(data.harga)}</h3>
    <p class="muted">${L('Paket', 'Pack')} <b>${esc(pkgName(state.packages.find((x) => x.id === packId) || { nama: data.nama }))}</b> · ${data.kredit} ${L('kredit', 'credits')} · ${L('kode', 'code')} <span class="mono">${ref}</span></p>
    <div class="qris-box"><div class="qris">${svg}</div>
      <div class="qris-meta"><b>${esc(merchantName(cfg.qrisStatic))}</b><span class="mono">${rupiah(data.harga)}</span></div></div>
    <ol class="qris-steps small">
      <li>${L('Buka GoPay, OVO, DANA, ShopeePay, atau m-banking, lalu scan QRIS ini.', 'Open GoPay, OVO, DANA, ShopeePay or your mobile banking app and scan this QRIS code.')}</li>
      <li>${L(`Pastikan nominal <b>${rupiah(data.harga)}</b> dan bayar.`, `Check that the amount is <b>${rupiah(data.harga)}</b> and pay.`)}</li>
      <li>${L('Tekan <b>Saya sudah bayar</b>. Kredit masuk setelah admin mengecek pembayaran.', 'Press <b>I have paid</b>. Credits are added once the admin has checked the payment.')}</li>
    </ol>
    <div id="tpMsg"></div>
    <div class="modal-actions"><button class="btn btn-quiet" id="tpCancel">${L('Batal', 'Cancel')}</button><button class="btn btn-primary btn-lg" id="tpPaid">${L('Saya sudah bayar', 'I have paid')}</button></div>`, { wide: false });
  $('tpCancel').onclick = async () => { if (!offline) await db.rpc('cancel_topup', { p_id: data.id }); closeModal(); };
  $('tpPaid').onclick = async () => {
    const b = $('tpPaid'); b.disabled = true;
    if (!offline) {
      const r = await db.rpc('claim_topup', { p_id: data.id });
      if (r.error) { b.disabled = false; $('tpMsg').innerHTML = notice(esc(tr(r.error.message)), 'error'); return; }
    }
    openModal(`
      <h3>${L('Terima kasih!', 'Thank you!')}</h3>
      ${notice(offline
        ? L(`Kirim bukti pembayaran <b>${rupiah(data.harga)}</b> (kode <span class="mono">${ref}</span>) ke admin. <b>${data.kredit} kredit</b> ditambahkan setelah dicek.`, `Send the payment proof for <b>${rupiah(data.harga)}</b> (code <span class="mono">${ref}</span>) to the admin. <b>${data.kredit} credits</b> are added once checked.`)
        : L(`Pembayaran <b>${rupiah(data.harga)}</b> (kode <span class="mono">${ref}</span>) sedang dicek admin. <b>${data.kredit} kredit</b> masuk otomatis setelah dikonfirmasi.`, `Your payment of <b>${rupiah(data.harga)}</b> (code <span class="mono">${ref}</span>) is being checked by the admin. <b>${data.kredit} credits</b> are added as soon as it is confirmed.`), 'ok')}
      <p class="muted small">${L('Biasanya tidak lama. Saldo diperbarui sendiri saat kamu kembali ke halaman ini.', 'This usually doesn\'t take long. Your balance updates by itself when you come back to this page.')}</p>
      <div class="modal-actions"><a class="btn btn-secondary" href="${IG_DM}" target="_blank" rel="noopener">${L('Kirim bukti via Instagram', 'Send proof via Instagram')}</a><button class="btn btn-primary" data-close>${L('Selesai', 'Done')}</button></div>`);
  };
}

// ---------- automatic payments through Midtrans: credits arrive by themselves after paying ----------
const VA_MIN = 25000;    // bank transfer only from this pack price, same rule as the server
const BANKS = [['bca', 'BCA'], ['bni', 'BNI'], ['bri', 'BRI'], ['mandiri', 'Mandiri'], ['permata', 'Permata'], ['cimb', 'CIMB Niaga']];
const bankName = (b) => (BANKS.find((x) => x[0] === b) || [b, String(b || '').toUpperCase()])[1];
const fmtUntil = (d) => new Date(d).toLocaleString(L('id-ID', 'en-GB'), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// ---------- DOKU Checkout ----------
// The customer pays on DOKU's own page, then DOKU sends them back to #kredit, where the payment is checked.
const DOKU_KEY = 'bnw-doku-pay';
async function dokuTopup(packId, btn) {
  btn.disabled = true;
  let data;
  try { data = await invoke('doku', { action: 'create', package: packId }); }
  catch (e) { btn.disabled = false; const m = $('tpMsg'); if (m) m.innerHTML = notice(esc(tr(e.message)), 'error'); return; }
  try { localStorage.setItem(DOKU_KEY, JSON.stringify({ id: data.id, kredit: data.kredit, nama: data.nama, harga: data.harga, url: data.url, t: Date.now() })); } catch { /* still works, just no check on return */ }
  openModal(`
    <h3>${L('Menuju halaman pembayaran DOKU…', 'Going to the DOKU payment page…')}</h3>
    ${data.sandbox ? notice(L('Mode uji coba (Sandbox): tidak bisa dibayar dengan uang sungguhan.', 'Test mode (Sandbox): cannot be paid with real money.'), 'warn') : ''}
    <p class="muted">${L(`Paket <b>${esc(data.nama)}</b> · ${data.kredit} kredit · <b>${rupiah(data.harga)}</b>. Pilih QRIS, transfer bank, atau e-wallet di halaman DOKU. Setelah bayar, Anda kembali ke sini dan kredit masuk otomatis.`, `Pack <b>${esc(data.nama)}</b> · ${data.kredit} credits · <b>${rupiah(data.harga)}</b>. Choose QRIS, bank transfer or e-wallet on the DOKU page. After paying you come back here and the credits are added automatically.`)}</p>
    <div class="modal-actions"><a class="btn btn-primary" href="${esc(data.url)}" rel="noopener">${L('Buka halaman pembayaran', 'Open the payment page')}</a></div>`);
  location.href = data.url;
}

// Back from DOKU (or reopened later): check the last DOKU payment until it is paid or clearly not.
export async function resumeDokuPayment() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(DOKU_KEY) || 'null'); } catch { /* ignore */ }
  if (!p?.id || !state.user) return;
  if (Date.now() - p.t > 3 * 3600000) { localStorage.removeItem(DOKU_KEY); return; }
  const forget = () => { try { localStorage.removeItem(DOKU_KEY); } catch { /* ignore */ } };
  openModal(`
    <h3>${L('Memeriksa pembayaran', 'Checking your payment')}</h3>
    <p class="muted">${L(`Paket <b>${esc(p.nama)}</b> · ${p.kredit} kredit · ${rupiah(p.harga)}`, `Pack <b>${esc(p.nama)}</b> · ${p.kredit} credits · ${rupiah(p.harga)}`)}</p>
    <div class="mt-live" id="tpLive" aria-live="polite"><span class="spin"></span><span id="tpLiveText">${L('Menunggu kabar dari DOKU…', 'Waiting for DOKU…')}</span></div>
    <div class="modal-actions"><button class="btn btn-quiet" data-close>${L('Tutup', 'Close')}</button><a class="btn btn-secondary" id="tpBackToPay" href="${esc(p.url || '#')}">${L('Kembali ke halaman bayar', 'Back to the payment page')}</a></div>`);
  const started = Date.now();
  for (;;) {
    if (!$('tpLive')) return;   // closed: the server still adds the credits when DOKU reports the payment
    let st = 'pending';
    try { st = (await invoke('doku', { action: 'status', id: p.id })).status; } catch { /* try again */ }
    if (st === 'paid') {
      forget(); await refreshCredits();
      openModal(`
        <h3>${L('Pembayaran diterima!', 'Payment received!')}</h3>
        ${notice(L(`<b>${p.kredit} kredit</b> sudah masuk. Saldo sekarang <b>${state.credits}</b> kredit.`, `<b>${p.kredit} credits</b> have been added. Your balance is now <b>${state.credits}</b> credits.`), 'ok')}
        <div class="modal-actions"><button class="btn btn-primary" data-close>${L('Selesai', 'Done')}</button></div>`);
      return;
    }
    if (st === 'expired' || st === 'failed') {
      forget();
      const live = $('tpLive'); if (live) live.innerHTML = notice(L('Pembayaran ini batal atau sudah lewat batas waktu. Silakan buat pembayaran baru.', 'This payment was cancelled or has expired. Please start a new one.'), 'warn');
      const b = $('tpBackToPay'); if (b) { b.outerHTML = `<button class="btn btn-primary" id="tpAgain">${L('Isi kredit lagi', 'Top up again')}</button>`; $('tpAgain').onclick = () => topupDialog(); }
      return;
    }
    if (Date.now() - started > 150000) {
      const live = $('tpLive'); if (live) live.innerHTML = notice(L('Belum ada kabar pembayaran. Kalau Anda sudah membayar, kredit tetap masuk otomatis dalam beberapa menit. Kalau belum, lanjutkan di halaman bayar.', 'No payment yet. If you have paid, the credits still arrive automatically within a few minutes. If not, continue on the payment page.'), 'warn');
      return;
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
}

async function midtransTopup(packId, btn) {
  const pack = state.packages.find((x) => x.id === packId);
  if (pack) { chooseMethod(pack); return; }
  btn.disabled = true;
  try { await createMidtrans(packId, 'qris'); } finally { if (btn.isConnected) btn.disabled = false; }
}

function chooseMethod(pack) {
  openModal(`
    <h3>${L('Pilih cara bayar', 'Choose how to pay')}</h3>
    <p class="muted">${L('Paket', 'Pack')} <b>${esc(pkgName(pack))}</b> · ${pack.kredit} ${L('kredit', 'credits')} · <b>${rupiah(pack.harga)}</b></p>
    <div class="pay-methods">
      <button class="pay-qris" data-method="qris">
        <span class="pay-head"><span class="pack-name">QRIS <span class="badge b-success">${L('Disarankan', 'Recommended')}</span></span><b class="mono">${rupiah(pack.harga)}</b></span>
        <span class="muted small">${L('Paling cepat: kredit masuk beberapa detik setelah bayar. Bisa dari GoPay, OVO, DANA, ShopeePay, atau m-banking apa pun.', 'Fastest: credits arrive seconds after you pay. Works with GoPay, OVO, DANA, ShopeePay or any banking app.')}</span>
        <span class="btn btn-primary pay-qris-cta">${L('Bayar dengan QRIS', 'Pay with QRIS')}</span></button>
      ${pack.harga >= VA_MIN ? `<div class="pay-va"><span class="pay-head"><span class="pack-name">${L('Atau transfer bank (Virtual Account)', 'Or bank transfer (Virtual Account)')}</span><b class="mono">${rupiah(pack.harga)}</b></span>
        <span class="muted small">${L('Dari m-banking, internet banking, atau ATM. Berlaku 24 jam. Kredit masuk setelah bank mengonfirmasi, biasanya beberapa menit.', 'From mobile banking, internet banking or an ATM. Valid for 24 hours. Credits arrive once the bank confirms, usually within a few minutes.')}</span>
        <div class="bank-grid">${BANKS.map(([id, name]) => `<button class="btn btn-secondary" data-bank="${id}">${name}</button>`).join('')}</div></div>` : `<p class="xs muted" style="margin:0">${L('Transfer bank (Virtual Account) tersedia untuk paket mulai Rp25.000.', 'Bank transfer (Virtual Account) is available for packs from Rp25,000.')}</p>`}
    </div>
    <div id="tpMsg"></div>
    <div class="modal-actions"><button class="btn btn-quiet" id="tpBack">${L('Kembali', 'Back')}</button></div>`);
  $('tpBack').onclick = () => topupDialog();
  const lock = (on) => document.querySelectorAll('[data-method],[data-bank]').forEach((b) => (b.disabled = on));
  document.querySelector('[data-method=qris]').onclick = async () => { lock(true); await createMidtrans(pack.id, 'qris'); lock(false); };
  document.querySelectorAll('[data-bank]').forEach((b) => (b.onclick = async () => { lock(true); await createMidtrans(pack.id, 'va', b.dataset.bank); lock(false); }));
}

async function createMidtrans(packId, method, bank) {
  let data;
  try { data = await invoke('midtrans', { action: 'create', package: packId, method, bank }); }
  catch (e) { const m = $('tpMsg'); if (m) m.innerHTML = notice(esc(tr(e.message)), 'error'); return; }
  if (data.method === 'va') showVa(data); else await showQr(data);
}

// Poll the payment until it is paid or expired; stops by itself when the dialog closes.
function watchPayment(data, liveText) {
  const until = new Date(data.expires_at);
  let stopped = false, busy = false;
  const stop = () => { stopped = true; clearInterval(timer); clearInterval(clock); };
  const done = async (paid) => {
    stop();
    if (paid) {
      await refreshCredits();
      openModal(`
        <h3>${L('Pembayaran diterima!', 'Payment received!')}</h3>
        ${notice(L(`<b>${data.kredit} kredit</b> sudah masuk. Saldo sekarang <b>${state.credits}</b> kredit.`, `<b>${data.kredit} credits</b> have been added. Your balance is now <b>${state.credits}</b> credits.`), 'ok')}
        <div class="modal-actions"><button class="btn btn-primary" data-close>${L('Selesai', 'Done')}</button></div>`);
    } else {
      const live = $('tpLive'); if (live) live.innerHTML = notice(L('Batas waktu pembayaran ini sudah lewat. Buat pembayaran baru.', 'This payment has expired. Start a new one.'), 'warn');
      const alt = $('tpAlt'); if (alt) { alt.outerHTML = `<button class="btn btn-primary" id="tpAgain">${L('Bayar lagi', 'Pay again')}</button>`; $('tpAgain').onclick = () => topupDialog(); }
    }
  };
  const tick = () => { const t = $('tpLiveText'); if (t && !stopped) t.textContent = liveText(until); };
  const check = async () => {
    if (stopped || busy) return;
    if (!$('tpLive')) { stop(); return; }   // dialog closed: the server still adds the credits when paid
    busy = true;
    try {
      const r = await invoke('midtrans', { action: 'status', id: data.id });
      if (r.status === 'paid') await done(true);
      else if (r.status === 'expired' || Date.now() > until.getTime() + 120000) await done(false);
    } catch { /* try again on the next tick */ } finally { busy = false; }
  };
  const timer = setInterval(check, data.method === 'va' ? 6000 : 4000);
  const clock = setInterval(tick, 1000); tick();
  return stop;
}

async function showQr(data) {
  let svg = '', png = '';
  try {
    const QR = (await import('qrcode')).default;
    svg = await QR.toString(data.qr_string, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#000000', light: '#ffffff' } });
    png = await QR.toDataURL(data.qr_string, { errorCorrectionLevel: 'M', margin: 3, width: 720 });
  } catch (e) { const m = $('tpMsg'); if (m) m.innerHTML = notice(L('QRIS tidak dapat ditampilkan: ', 'Could not show the QRIS code: ') + esc(e.message), 'error'); return; }
  const { merchantName } = await import('./qris.js');
  const fee = Number(data.biaya || 0), tot = Number(data.total || (data.harga + fee));
  const ref = String(data.id).slice(0, 8).toUpperCase();
  const pack = state.packages.find((x) => x.nama === data.nama) || { nama: data.nama };
  openModal(`
    <h3>${L('Bayar', 'Pay')} ${rupiah(tot)}</h3>
    <p class="muted">${L('Paket', 'Pack')} <b>${esc(pkgName(pack))}</b> · ${data.kredit} ${L('kredit', 'credits')} · ${L('kode', 'code')} <span class="mono">${ref}</span></p>
    ${data.sandbox ? notice(L('Mode uji coba: tidak bisa dibayar dengan uang sungguhan.', 'Test mode: cannot be paid with real money.'), 'warn') : ''}
    ${data.sandbox && data.qr_url ? `<div class="va-open"><span class="small">${L('Untuk simulator Midtrans: salin link gambar QR, lalu tempel di QRIS Simulator.', 'For the Midtrans simulator: copy the QR image link and paste it into the QRIS Simulator.')}</span><button class="btn btn-secondary btn-sm" id="tpQrUrl">${L('Salin link QR', 'Copy QR link')}</button></div>` : ''}
    <div class="qris-box"><div class="qris">${svg}</div>
      <div class="qris-meta"><b>${esc(merchantName(data.qr_string) || 'BNW Lab')}</b><span class="mono">${rupiah(tot)}</span></div></div>
    ${fee ? `<p class="xs muted" style="margin:-4px 0 0;text-align:center">${L(`Harga paket ${rupiah(data.harga)} + biaya layanan QRIS 0,7% ${rupiah(fee)}`, `Pack price ${rupiah(data.harga)} + 0.7% QRIS service fee ${rupiah(fee)}`)}</p>` : ''}
    <ol class="qris-steps small">
      <li>${L('Buka GoPay, OVO, DANA, ShopeePay, atau m-banking, lalu scan QRIS ini. Di HP: simpan gambar QR, lalu pilih dari galeri di aplikasi pembayaran.', 'Open GoPay, OVO, DANA, ShopeePay or your banking app and scan this QRIS. On a phone: save the QR image, then pick it from your gallery in the payment app.')}</li>
      <li>${L(`Nominal <b>${rupiah(tot)}</b> sudah terisi. Bayar.`, `The amount <b>${rupiah(tot)}</b> is filled in. Pay.`)}</li>
      <li>${L('Selesai. Kredit masuk otomatis beberapa detik setelah pembayaran, tanpa perlu konfirmasi.', 'Done. Credits are added automatically a few seconds after you pay, no confirmation needed.')}</li>
    </ol>
    <div class="mt-live" id="tpLive" aria-live="polite"><span class="spin"></span><span id="tpLiveText"></span></div>
    <div id="tpMsg"></div>
    <div class="modal-actions"><button class="btn btn-quiet" id="tpCancel">${L('Batal', 'Cancel')}</button><a class="btn btn-secondary" id="tpAlt" href="${png}" download="qris-bnwlab-${ref}.png">${L('Simpan gambar QR', 'Save QR image')}</a></div>`);
  const left = (until) => {
    const ms = until - Date.now(); if (ms <= 0) return L('kedaluwarsa', 'expired');
    return `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
  };
  const qrBtn = $('tpQrUrl');
  if (qrBtn) qrBtn.onclick = async () => { try { await navigator.clipboard.writeText(data.qr_url); qrBtn.textContent = L('Tersalin', 'Copied'); } catch { prompt('Link QR', data.qr_url); } };
  const stop = watchPayment(data, (until) => L(`Menunggu pembayaran… berlaku ${left(until)}`, `Waiting for payment… valid for ${left(until)}`));
  $('tpCancel').onclick = async () => { stop(); await db.rpc('cancel_topup', { p_id: data.id }); closeModal(); };
}

function showVa(data) {
  const ref = String(data.id).slice(0, 8).toUpperCase();
  const mandiri = data.bank === 'mandiri';
  const pack = state.packages.find((x) => x.nama === data.nama) || { nama: data.nama };
  const fee = Number(data.biaya || 0), tot = Number(data.total || (data.harga + fee));
  const group = (n) => String(n).replace(/(\d{4})(?=\d)/g, '$1 ');
  openModal(`
    <h3>${L('Transfer', 'Transfer')} ${rupiah(tot)}</h3>
    <p class="muted">${L('Paket', 'Pack')} <b>${esc(pkgName(pack))}</b> · ${data.kredit} ${L('kredit', 'credits')} · ${L('kode', 'code')} <span class="mono">${ref}</span></p>
    ${data.sandbox ? notice(L('Mode uji coba: tidak bisa dibayar dengan uang sungguhan.', 'Test mode: cannot be paid with real money.'), 'warn') : ''}
    <div class="va-box">
      <span class="muted small">${mandiri ? 'Mandiri Bill Payment' : `${esc(bankName(data.bank))} Virtual Account`}</span>
      ${mandiri ? `<div class="row"><span class="small muted" style="width:120px">${L('Kode perusahaan', 'Company code')}</span><b class="mono">${esc(data.biller_code)}</b></div>` : ''}
      <div class="row"><span class="va-num mono" id="vaNum">${esc(group(data.va_number))}</span><button class="btn btn-secondary btn-sm" id="vaCopy">${L('Salin', 'Copy')}</button></div>
      <div class="row"><span class="small muted">${L('Jumlah transfer', 'Amount')}</span><span class="grow"></span><b class="mono">${rupiah(tot)}</b></div>
      ${fee ? `<span class="xs muted">${L(`Harga paket ${rupiah(data.harga)} + biaya transfer bank ${rupiah(fee)}`, `Pack price ${rupiah(data.harga)} + bank transfer fee ${rupiah(fee)}`)}</span>` : ''}
    </div>
    <ol class="qris-steps small">
      ${mandiri
        ? `<li>${L(`Buka Livin' by Mandiri atau ATM Mandiri, pilih <b>Bayar → Multipayment</b>, lalu cari kode perusahaan <b>${esc(data.biller_code)}</b> (Midtrans).`, `Open Livin' by Mandiri or a Mandiri ATM, choose <b>Pay → Multipayment</b>, then search company code <b>${esc(data.biller_code)}</b> (Midtrans).`)}</li><li>${L('Masukkan kode bayar di atas, cek nominal, lalu bayar.', 'Enter the payment code above, check the amount, then pay.')}</li>`
        : `<li>${L(`Buka m-banking, internet banking, atau ATM, pilih <b>Transfer → Virtual Account ${esc(bankName(data.bank))}</b>. Dari bank lain, pilih transfer antarbank ke ${esc(bankName(data.bank))} dengan nomor ini.`, `Open your mobile banking, internet banking or an ATM and choose <b>Transfer → ${esc(bankName(data.bank))} Virtual Account</b>. From another bank, use an interbank transfer to ${esc(bankName(data.bank))} with this number.`)}</li><li>${L(`Masukkan nomor di atas. Nominal <b>${rupiah(tot)}</b> akan muncul; pastikan sama, lalu bayar.`, `Enter the number above. The amount <b>${rupiah(tot)}</b> will show; check it matches, then pay.`)}</li>`}
      <li>${L('Kredit masuk otomatis setelah transfer diterima. Halaman ini boleh ditutup.', 'Credits are added automatically once the transfer arrives. You may close this page.')}</li>
    </ol>
    <div class="mt-live" id="tpLive" aria-live="polite"><span class="spin"></span><span id="tpLiveText"></span></div>
    <div id="tpMsg"></div>
    <div class="modal-actions"><button class="btn btn-quiet" id="tpCancel">${L('Batalkan', 'Cancel payment')}</button><button class="btn btn-primary" id="tpAlt" data-close>${L('Tutup, saya transfer nanti', 'Close, I will pay later')}</button></div>`);
  $('vaCopy').onclick = async () => { try { await navigator.clipboard.writeText(String(data.va_number)); $('vaCopy').textContent = L('Tersalin', 'Copied'); } catch { /* ignore */ } };
  const stop = watchPayment(data, (until) => L(`Menunggu transfer… berlaku sampai ${fmtUntil(until)}`, `Waiting for the transfer… valid until ${fmtUntil(until)}`));
  $('tpCancel').onclick = async () => { stop(); await db.rpc('cancel_topup', { p_id: data.id }); closeModal(); };
}

export function renderCreditChip() {
  const chip = $('creditChip');
  if (!chip) return;
  chip.hidden = !state.user;
  chip.classList.toggle('low', !!state.user && state.credits < 6 && state.credits > 0);
  chip.classList.toggle('empty', !!state.user && state.credits === 0);
  $('creditValue').textContent = String(state.credits);
}
onSession(renderCreditChip);
