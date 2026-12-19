// Tutorial videos: one Instagram Reel or YouTube video per tool, set by the admin (Admin → Tutorial).
// The header shows a "Tutorial" button on a tool page only when that tool has a link.
import { cfg } from './config.js';
import { L } from './i18n.js';

export const TUTORIAL_TOOLS = [
  ['cek', 'Cek Gambar'], ['ai', 'Redraw AI'], ['tekstur', 'Efek Tekstur AI'], ['gambar', 'Buat Gambar AI'], ['editor', 'Halftone'],
  ['vektor', 'Vektor'], ['gangsheet', 'Gangsheet'], ['upscale', 'Upscale'],
];
const SAFE = /^https:\/\/(www\.instagram\.com\/(reel|p|tv)\/[A-Za-z0-9_-]{5,40}\/|www\.youtube\.com\/(watch\?v=|shorts\/)[A-Za-z0-9_-]{6,20}|youtu\.be\/[A-Za-z0-9_-]{6,20})$/;

// Turns any pasted Instagram/YouTube link (with tracking like ?igsh=…) into its clean form, or '' if it is not one.
export function cleanVideoUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { return ''; }
  const host = u.hostname.replace(/^(m\.|www\.)/, '');
  const parts = u.pathname.split('/').filter(Boolean);
  let out = '';
  if (host === 'instagram.com') {
    const i = parts.findIndex((p) => ['reel', 'reels', 'p', 'tv'].includes(p));
    if (i >= 0 && parts[i + 1]) out = `https://www.instagram.com/${parts[i] === 'reels' ? 'reel' : parts[i]}/${parts[i + 1]}/`;
  } else if (host === 'youtube.com') {
    if (parts[0] === 'shorts' && parts[1]) out = `https://www.youtube.com/shorts/${parts[1]}`;
    else if (u.searchParams.get('v')) out = `https://www.youtube.com/watch?v=${u.searchParams.get('v')}`;
  } else if (host === 'youtu.be' && parts[0]) out = `https://youtu.be/${parts[0]}`;
  return SAFE.test(out) ? out : '';
}

export function parseTutorials(value) {
  const out = {};
  try {
    const o = JSON.parse(value || '{}');
    for (const [k] of TUTORIAL_TOOLS) if (typeof o?.[k] === 'string' && SAFE.test(o[k])) out[k] = o[k];
  } catch { /* ignore */ }
  return out;
}

export function syncTutorialButton(route) {
  const btn = document.getElementById('tutBtn');
  if (!btn) return;
  const url = cfg.tutorials?.[route] || '';
  btn.hidden = !url;
  if (!url) { btn.removeAttribute('href'); return; }
  const name = TUTORIAL_TOOLS.find(([k]) => k === route)?.[1] || '';
  const where = url.includes('instagram.com') ? 'Instagram' : 'YouTube';
  btn.href = url;
  btn.title = L(`Video cara pakai ${name} (${where}, tab baru)`, `How to use ${name} video (${where}, new tab)`);
  btn.setAttribute('aria-label', btn.title);
}
