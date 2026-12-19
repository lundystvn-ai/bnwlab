// Bot Bantuan: a "Tanya" button that opens a small chat with the AI helper (Edge Function help-bot).
// Shown on the homepage, Support, Credits and legal pages only: the tool pages keep their bottom bars free.
// Each customer has a daily number of questions (Admin → Bot Bantuan); the chat itself stays in this tab only.
import { invoke } from './supa.js';
import { cfg, IG_DM, IG_USER } from './config.js';
import { esc, icon } from './util.js';
import { state, onSession, isAdmin, authDialog } from './session.js';
import { L } from './i18n.js';

const SHOW_ON = ['', 'alat', 'harga', 'faq', 'fitur', 'cara', 'redraw', 'support', 'kredit', 'privasi', 'ketentuan'];
const SAVE = 'bnw-bot';
const MAX_Q = 500;

let root = null, open = false, busy = false, info = null, msgs = [];
try { msgs = JSON.parse(sessionStorage.getItem(SAVE) || '[]').slice(-20); } catch { msgs = []; }
const save = () => { try { sessionStorage.setItem(SAVE, JSON.stringify(msgs.slice(-20))); } catch {} };
const route = () => (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || '');
const visible = () => (cfg.bot.enabled || isAdmin()) && SHOW_ON.includes(route());

// Bot text → safe HTML: **bold**, line breaks, and links to bnwlab.com pages or Instagram.
function format(text) {
  let h = esc(text);
  h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  h = h.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u.replace(/^https?:\/\//, '')}</a>`);
  h = h.replace(/(^|[\s(])((?:www\.)?bnwlab\.com\/#([a-z]+))/g, (_, pre, label, r) => `${pre}<a href="#${r}" data-bot-route="${r}">${label}</a>`);
  h = h.replace(/(^|[\s(])@bnwlab\.studio/g, `$1<a href="${IG_DM}" target="_blank" rel="noopener">@bnwlab.studio</a>`);
  return h.replace(/\n/g, '<br>');
}

function leftText() {
  if (!info) return '';
  if (isAdmin()) return L('Admin: tanpa batas', 'Admin: unlimited');
  return L(`Sisa ${info.left} dari ${info.limit} pertanyaan hari ini`, `${info.left} of ${info.limit} questions left today`);
}

function render() {
  if (!root) return;
  const show = visible();
  root.hidden = !show;
  if (!show) return;
  root.classList.toggle('open', open);
  root.querySelector('.hb-fab').setAttribute('aria-expanded', String(open));
  if (!open) return;
  const list = root.querySelector('.hb-msgs');
  const intro = `<div class="hb-msg bot">${L('Halo! Saya <b>Asisten BNW</b>. Tanyakan soal alat, kredit, harga, atau cara bayar di bnwlab.com.', 'Hi! I\'m the <b>BNW Assistant</b>. Ask about the tools, credits, prices or payments on bnwlab.com.')}</div>`;
  list.innerHTML = intro + msgs.map((m) => `<div class="hb-msg ${m.role === 'user' ? 'me' : m.error ? 'bot err' : 'bot'}">${m.role === 'user' ? esc(m.content) : format(m.content)}</div>`).join('')
    + (busy ? `<div class="hb-msg bot hb-typing" aria-label="${L('Sedang mengetik', 'Typing')}"><i></i><i></i><i></i></div>` : '');
  list.scrollTop = list.scrollHeight;
  const out = info && !isAdmin() && info.left <= 0;
  root.querySelector('.hb-left').textContent = leftText();
  const form = root.querySelector('.hb-form'), done = root.querySelector('.hb-done');
  form.hidden = out; done.hidden = !out;
  if (out) {
    done.innerHTML = info.guest && info.limit_user > info.limit
      ? `${L(`Batas pengunjung hari ini sudah habis. Login untuk ${info.limit_user} pertanyaan per hari, atau tanya admin.`, `You've used today's guest questions. Sign in for ${info.limit_user} questions a day, or ask the admin.`)}<div class="hb-row"><button class="btn btn-primary btn-sm" data-hb-login>${L('Masuk / Daftar', 'Sign in / Sign up')}</button><a class="btn btn-secondary btn-sm" href="${IG_DM}" target="_blank" rel="noopener">DM @${IG_USER}</a></div>`
      : `${L('Batas pertanyaan hari ini sudah habis. Coba lagi besok, atau tanya admin langsung.', 'You\'ve used today\'s questions. Try again tomorrow, or ask the admin directly.')}<div class="hb-row"><a class="btn btn-secondary btn-sm" href="#support" data-bot-route="support">${L('Halaman Support', 'Support page')}</a><a class="btn btn-secondary btn-sm" href="${IG_DM}" target="_blank" rel="noopener">DM @${IG_USER}</a></div>`;
  }
  const send = root.querySelector('.hb-send'); if (send) send.disabled = busy;
}

async function loadInfo() {
  try { info = await invoke('help-bot', { action: 'info' }); } catch { info = null; }
  render();
}

async function ask(q) {
  if (busy) return;
  busy = true;
  msgs.push({ role: 'user', content: q }); save(); render();
  try {
    const history = msgs.slice(0, -1).filter((m) => !m.error).slice(-6).map(({ role, content }) => ({ role, content }));
    const r = await invoke('help-bot', { action: 'ask', question: q, history, page: '#' + route() });
    msgs.push({ role: 'assistant', content: r.answer });
    if (info) { info.left = r.left; info.limit = r.limit; }
  } catch (e) {
    msgs.push({ role: 'assistant', content: e.message || L('Bot sedang tidak bisa menjawab.', 'The assistant can\'t answer right now.'), error: true });
    if (/batas|habis/i.test(e.message || '')) loadInfo();
  }
  busy = false; save(); render();
  root.querySelector('.hb-input')?.focus();
}

function build() {
  root = document.createElement('div');
  root.className = 'helpbot';
  root.hidden = true;
  root.innerHTML = `
    <section class="hb-panel" role="dialog" aria-label="${L('Asisten BNW', 'BNW Assistant')}">
      <header class="hb-head">
        <div><b>${L('Asisten BNW', 'BNW Assistant')}</b><small class="hb-left"></small></div>
        <button class="btn btn-quiet btn-sm hb-x" data-hb-close aria-label="${L('Tutup', 'Close')}">${icon('x')}</button>
      </header>
      <div class="hb-msgs" aria-live="polite"></div>
      <form class="hb-form">
        <textarea class="hb-input" rows="1" maxlength="${MAX_Q}" placeholder="${L('Tulis pertanyaan…', 'Type your question…')}" aria-label="${L('Pertanyaan', 'Question')}"></textarea>
        <button class="btn btn-primary btn-sm hb-send" type="submit">${L('Kirim', 'Send')}</button>
      </form>
      <div class="hb-done" hidden></div>
      <p class="hb-fine">${L('Jawaban AI bisa keliru. Untuk masalah akun atau pembayaran, tanya admin di', 'AI answers can be wrong. For account or payment problems, ask the admin on')} <a href="${IG_DM}" target="_blank" rel="noopener">@${IG_USER}</a>.</p>
    </section>
    <button class="hb-fab" aria-expanded="false" aria-label="${L('Tanya Asisten BNW', 'Ask the BNW Assistant')}">${icon('chat')}<span>${L('Tanya', 'Ask')}</span></button>`;
  document.body.appendChild(root);

  root.querySelector('.hb-fab').onclick = () => { open = !open; render(); if (open) { if (!info) loadInfo(); setTimeout(() => root.querySelector('.hb-input')?.focus(), 30); } };
  root.querySelector('[data-hb-close]').onclick = () => { open = false; render(); root.querySelector('.hb-fab').focus(); };
  const input = root.querySelector('.hb-input');
  const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; };
  input.addEventListener('input', grow);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); root.querySelector('.hb-form').requestSubmit(); } });
  root.querySelector('.hb-form').onsubmit = (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (q.length < 2 || busy) return;
    input.value = ''; grow(); ask(q);
  };
  root.addEventListener('click', (e) => {
    const r = e.target.closest('[data-bot-route]');
    if (r) { e.preventDefault(); location.hash = r.dataset.botRoute; if (window.innerWidth < 640) { open = false; render(); } }
    if (e.target.closest('[data-hb-login]')) authDialog('masuk', '', () => loadInfo());
  });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); open = false; render(); root.querySelector('.hb-fab').focus(); } });
}

export function initHelpBot() {
  if (!root) build();
  render();
  let lastUser = state.user?.id || '';
  onSession(() => {
    const u = state.user?.id || '';
    if (u !== lastUser) { lastUser = u; info = null; if (open) loadInfo(); }
    render();
  });
  window.addEventListener('hashchange', render);
}
// Open the chat from a button elsewhere (the Bantuan page).
export function openHelpBot() {
  if (!root) build();
  open = true; render(); if (!info) loadInfo();
  setTimeout(() => root.querySelector('.hb-input')?.focus(), 30);
}
// Admin opened or closed the bot: refresh the button without a reload.
export function refreshHelpBot() { render(); }
