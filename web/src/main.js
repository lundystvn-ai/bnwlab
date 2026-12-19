import './styles.css';
import { db } from './supa.js';
import { $, closeModal, toast } from './util.js';
import { state, onSession, applySession, clearSession, signOut, authDialog, topupDialog, newPasswordDialog, loadPackages, loadSettings, refreshCredits, isAdmin } from './session.js';
import { renderLanding, pricing } from './landing.js';
import { heroPromo } from './session.js';
import { giveCheckSample } from './handoff.js';
import { lang, L, setLang } from './i18n.js';
import { track, trackEvent, excludeThisDevice } from './track.js';
import { cfg } from './config.js';
import { syncTutorialButton } from './tutorial.js';
import { initHelpBot } from './helpbot.js';
import { toolOf, tabsFor, tabBar, firstTab, toolsMenu } from './tools.js';


// After a new deploy, a tab opened earlier still points at renamed chunks. Reload once to pick up the new build.
const staleChunk = (msg) => /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(String(msg || ''));
const reloadOnce = () => { try { if (sessionStorage.getItem('bnw-reload')) return false; sessionStorage.setItem('bnw-reload', '1'); } catch {} location.reload(); return true; };
window.addEventListener('vite:preloadError', (e) => { e.preventDefault(); reloadOnce(); });
window.addEventListener('unhandledrejection', (e) => { if (staleChunk(e.reason && e.reason.message)) reloadOnce(); });
window.addEventListener('load', () => setTimeout(() => { try { sessionStorage.removeItem('bnw-reload'); } catch {} }, 5000));

// Funnel events: which buttons do visitors press? (anonymous, see track.js)
const CLICK_EVT = { chkDl: ['download_click', 'cek'], dl: ['download_click', 'editor'], vecDl: ['download_click', 'vektor'], gsExport: ['download_click', 'gangsheet'], resUp: ['upscale_click', 'editor'] };
document.addEventListener('click', (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  const idEl = t.closest('button[id],a[id]');
  if (idEl && CLICK_EVT[idEl.id]) { trackEvent(...CLICK_EVT[idEl.id]); return; }
  if (t.closest('[data-fix="dpi"]')) { trackEvent('upscale_click', 'cek'); return; }
  if (t.closest('[data-own-file]')) { trackEvent('hero_cek'); return; }
  const card = t.closest('#fitur a.card.feat'); if (card) trackEvent('card_click', card.dataset.route);
}, true);

const APP_ROUTES = ['alat', 'editor', 'vektor', 'gangsheet', 'ai', 'tekstur', 'gambar', 'upscale', 'kredit', 'admin', 'support', 'cek'];
const OPEN_ROUTES = ['alat', 'kredit', 'support', 'cek', 'vektor', 'gangsheet', 'ai', 'tekstur', 'gambar', 'editor', 'upscale'];   // app pages that guests may open too
const LANDING_SECTIONS = ['harga', 'faq', 'fitur', 'cara', 'redraw'];
const LEGAL_ROUTES = ['privasi', 'ketentuan'];
const BASE_TITLE = document.title;
const view = $('view');
let current = null;       // current route name
let unmount = null;       // cleanup for the mounted app view

const authInUrl = /access_token|refresh_token|[?&]code=|type=recovery/.test(location.hash + location.search);

function routeFromHash() {
  const h = location.hash.replace(/^#\/?/, '');
  if (!h || /access_token|error_description|type=/.test(h)) return '';
  return h.split(/[?&]/)[0].split('/')[0];
}

export function go(route) {
  if (location.hash.replace(/^#/, '') === route) render();
  else location.hash = route;
}

async function render() {
  let route = routeFromHash();
  syncTutorialButton(route);
  if (route === 'pengaturan') { history.replaceState(null, '', '#admin/koneksi'); route = 'admin'; }
  if (route === 'riwayat') { history.replaceState(null, '', '#kredit'); route = 'kredit'; }
  // Old homepage sections that are gone: send them somewhere useful.
  if (route === 'redraw') { route = 'ai'; history.replaceState(null, '', '#ai'); }
  if (route === 'cara') { route = 'fitur'; history.replaceState(null, '', '#fitur'); }
  // Bundled tools: "#studio" opens its first open tab.
  if (route === 'studio') { route = firstTab('studio', isAdmin()); history.replaceState(null, '', '#' + route); }
  track(route);
  closeModal();
  // On a tool page the menu shows "Semua alat › <tool>", so it is clear where you are and how to switch.
  const tool = toolOf(route);
  document.querySelectorAll('.menu a, .admin-link, #userBox').forEach((a) => (a.dataset.route && (a.dataset.route === route || (tool && a.dataset.route === 'alat')) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const crumb = $('menuCrumb');
  if (crumb) { crumb.hidden = !tool; if (tool) { crumb.textContent = tool.name; crumb.href = '#' + tool.route; crumb.dataset.route = tool.route; crumb.setAttribute('aria-current', 'page'); } }

  if (APP_ROUTES.includes(route)) {
    if (!state.user && !OPEN_ROUTES.includes(route)) { showLanding(); authDialog('masuk', '', () => render()); return; }
    if (route === 'admin' && !isAdmin()) { go('editor'); return; }
    if (current === route && !OPEN_ROUTES.includes(route)) return;
    unmount?.(); unmount = null;
    current = route;
    view.innerHTML = appFrame(tabsFor(route, isAdmin()));
    const host = $('appMain');
    const mod = route === 'editor' ? await import('./editor.js')
      : route === 'upscale' ? await import('./upscale.js')
      : route === 'kredit' ? await import('./credits.js')
      : route === 'support' ? await import('./support.js')
      : route === 'cek' ? await import('./check.js')
      : route === 'vektor' ? await import('./vector.js')
      : route === 'gangsheet' ? await import('./gangsheet.js')
      : route === 'ai' || route === 'tekstur' ? await import('./ai.js')
      : route === 'alat' ? await import('./alat.js')
      : route === 'gambar' ? await import('./gen.js')
      : await import('./admin.js');
    unmount = mod.mount(host, route === 'tekstur' ? 'tekstur' : undefined) || null; currentMod = mod;
    // Phones and tablets: "drop an image here" becomes "tap to choose" (there is nothing to drag on a touch screen).
    if (matchMedia('(hover:none)').matches) host.querySelectorAll('.dropzone > strong').forEach((el) => { if (/^(Tarik|Drop)\b/.test(el.textContent.trim())) el.textContent = L('Ketuk untuk pilih gambar', 'Tap to choose an image'); });
    if (isAdmin()) Promise.all([db.rpc('admin_stats'), db.from('support_tickets').select('id', { count: 'exact', head: true }).eq('status', 'baru')])
      .then(([{ data }, { count }]) => { const c = $('menuCount'), t = (data?.waiting || 0) + (count || 0); if (c) { c.hidden = !t; c.textContent = String(t); } });
    return;
  }
  if (LEGAL_ROUTES.includes(route)) {
    unmount?.(); unmount = null; current = route;
    const { renderLegal } = await import('./legal.js');
    renderLegal(view, route); window.scrollTo(0, 0);
    return;
  }
  document.title = BASE_TITLE;
  showLanding();
  if (LANDING_SECTIONS.includes(route)) requestAnimationFrame(() => $(route)?.scrollIntoView({ behavior: 'smooth' }));
  else window.scrollTo(0, 0);
}

function showLanding() {
  if (current !== 'landing') { unmount?.(); unmount = null; current = 'landing'; renderLanding(view); }
}

function appFrame(tabs) {
  // A bundled tool (Cek & Perbesar, Studio AI) gets its tabs above the page.
  return `<div class="app${tabs ? ' has-tabs' : ''}">${tabs ? tabBar(tabs) : ''}<div id="appMain" class="app-main" style="min-height:0;display:grid"></div></div>`;
}

// ---------- header + global clicks ----------
function syncHeader() {
  document.body.classList.toggle('is-auth', !!state.user);
  document.body.classList.toggle('is-admin', isAdmin());
  if (isAdmin()) excludeThisDevice();
  $('userBox').hidden = !state.user; $('logoutBtn').hidden = !state.user;
  $('userName').textContent = state.profile?.username || '';
}
onSession(syncHeader);

// "Semua alat" drop-down on laptops (mouse + wide screen): opens on hover or keyboard focus, so every tool
// is one click away. Phones and tablets go to the #alat page instead.
(function toolsDropdown() {
  const link = document.querySelector('.menu .menu-tools'), dd = $('toolsDd');
  if (!link || !dd) return;
  link.setAttribute('aria-controls', 'toolsDd'); link.setAttribute('aria-expanded', 'false');
  const can = () => matchMedia('(hover:hover) and (min-width:1101px)').matches;
  let timer = 0, quiet = false;
  const show = () => {
    if (!can() || quiet) return;
    clearTimeout(timer);
    if (dd.hidden) {
      dd.innerHTML = toolsMenu(isAdmin());
      const r = link.getBoundingClientRect();
      dd.style.left = Math.max(8, Math.min(r.left - 8, innerWidth - 560)) + 'px'; dd.style.top = r.bottom + 6 + 'px';
      dd.hidden = false; link.setAttribute('aria-expanded', 'true');
    }
  };
  const hide = (now) => { clearTimeout(timer); timer = setTimeout(() => { dd.hidden = true; link.setAttribute('aria-expanded', 'false'); }, now ? 0 : 180); };
  link.addEventListener('mouseenter', () => { clearTimeout(timer); timer = setTimeout(show, 90); });
  link.addEventListener('mouseleave', () => hide());
  link.addEventListener('focus', () => { if (link.matches(':focus-visible')) show(); });
  link.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && !dd.hidden) { e.preventDefault(); dd.querySelector('a')?.focus(); } });
  dd.addEventListener('mouseenter', () => clearTimeout(timer));
  dd.addEventListener('mouseleave', () => hide());
  dd.addEventListener('focusout', (e) => { if (!dd.contains(e.relatedTarget) && e.relatedTarget !== link) hide(true); });
  link.addEventListener('blur', (e) => { if (!dd.contains(e.relatedTarget)) hide(); });
  dd.addEventListener('click', (e) => { if (e.target.closest('a')) hide(true); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dd.hidden) { hide(true); quiet = true; link.focus(); quiet = false; } });
  addEventListener('hashchange', () => hide(true));
  addEventListener('resize', () => hide(true));
})();
onSession(() => { const p = $('prices'); if (p) p.innerHTML = pricing(); const h = $('heroPromo'); if (h) h.innerHTML = heroPromo(); });
// Re-draw the app (and its admin menu) whenever the signed-in account or its role changes,
// so the Admin menu never lingers for a non-admin account.
// A guest who signs in on Halftone or Upscale keeps the work on screen: those pages refresh their
// account parts themselves (onSignIn) instead of being rebuilt.
let lastAccess = '', currentMod = null;
onSession(() => {
  const access = state.user ? state.user.id + ':' + (state.profile?.user_role || '') : '';
  if (access === lastAccess) return;
  const wasGuest = !lastAccess;
  lastAccess = access;
  if (!current || current === 'landing') return;
  if (wasGuest && state.user && !isAdmin() && currentMod?.onSignIn?.()) return;
  unmount?.(); unmount = null; current = null; render();
});

function syncTheme() {
  const light = document.documentElement.dataset.theme === 'light';
  $('themeIcon').querySelector('use').setAttribute('href', light ? '#i-moon' : '#i-sun');
  $('themeBtn').setAttribute('aria-label', light ? L('Mode gelap', 'Dark mode') : L('Mode terang', 'Light mode'));
  document.querySelector('meta[name=theme-color]').content = light ? '#f4f4f4' : '#1d1d1d';
}
$('themeBtn').onclick = () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('bnw-theme', next); } catch {}
  syncTheme();
};
$('loginBtn').onclick = () => authDialog('masuk', '', () => go('editor'));
$('signupBtn').onclick = () => authDialog('daftar', '', () => go('editor'));
$('logoutBtn').onclick = async () => { await signOut(); current = null; go(''); toast(L('Anda sudah keluar.', 'You are signed out.')); };
$('creditChip').onclick = () => topupDialog();

// Previews show the full result before it is paid for: no "Save image as" / "Copy image" on them.
document.addEventListener('contextmenu', (e) => { if (e.target.closest('canvas')) e.preventDefault(); });
document.addEventListener('dragstart', (e) => { if (e.target.closest('canvas')) e.preventDefault(); });

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) closeModal();
  if (e.target.closest('[data-signup]')) { authDialog('daftar', '', () => go('editor')); return; }
  if (e.target.closest('[data-topup]')) { if (state.user) topupDialog(); else authDialog('daftar', '', () => topupDialog()); }
  if (e.target.closest('[data-own-file]')) {
    // The visitor's own design goes straight into Cek Gambar (checked in the browser, nothing is uploaded).
    const inp = document.getElementById('heroFile');
    if (!inp) { go('cek'); return; }
    inp.value = '';
    inp.onchange = () => { const f = inp.files?.[0]; if (f) { giveCheckSample(f); go('cek'); } };
    inp.click();
    return;
  }
  if (e.target.closest('[data-cta]')) go('editor');
  const r = e.target.closest('[data-route]');
  if (r && r.tagName === 'A') { e.preventDefault(); go(r.dataset.route); }
});
$('modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
window.addEventListener('focus', () => refreshCredits());
window.addEventListener('hashchange', render);

// ---------- language ----------
function applyStaticText() {
  const pick = (v) => { const [id, en] = v.split('|'); return L(id, en ?? id); };
  document.querySelectorAll('[data-l]').forEach((el) => (el.textContent = pick(el.dataset.l)));
  document.querySelectorAll('[data-la]').forEach((el) => el.setAttribute('aria-label', pick(el.dataset.la)));
  document.querySelectorAll('[data-lt]').forEach((el) => el.setAttribute('title', pick(el.dataset.lt)));
  const b = $('langBtn');
  b.innerHTML = `<span${lang === 'id' ? ' class="on"' : ''}>ID</span><span${lang === 'en' ? ' class="on"' : ''}>EN</span>`;
  b.setAttribute('aria-label', L('Ganti bahasa ke English', 'Switch language to Bahasa Indonesia'));
  b.title = b.getAttribute('aria-label');
  b.onclick = () => setLang(lang === 'id' ? 'en' : 'id');
}
applyStaticText();

// ---------- boot ----------
(async function boot() {
  syncTheme();
  try { await Promise.all([loadPackages(), loadSettings()]); } catch {}
  syncHeader();
  const { data } = await db.auth.getSession();
  if (data?.session) await applySession(data.session);
  db.auth.onAuthStateChange((event, session) => {
    setTimeout(async () => {
      if (session) await applySession(session); else clearSession();
      if (event === 'PASSWORD_RECOVERY') newPasswordDialog(() => go('editor'));
      if (event === 'SIGNED_IN' && authInUrl && !APP_ROUTES.includes(routeFromHash())) go('editor');
    }, 0);
  });
  syncHeader();
  if (authInUrl && state.user && !APP_ROUTES.includes(routeFromHash())) { history.replaceState(null, '', location.pathname + '#editor'); }
  await render();
  const p = $('prices'); if (p) p.innerHTML = pricing();
  initHelpBot();
})().catch((e) => {
  console.error(e);
  view.innerHTML = `<div class="page-in"><div class="notice error">${L('Gagal memulai', 'Failed to start')}: ${String(e.message || e)}</div></div>`;
});
