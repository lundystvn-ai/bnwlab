// The tools of the site, in one place: the homepage cards, the "Semua alat" page (#alat) and the
// "Semua alat › Halftone" crumb in the top menu all read this list.
import { icon } from './util.js';
import { L } from './i18n.js';
import { cfg } from './config.js';

// How customers pay right now (manual QRIS, or Midtrans QRIS + Virtual Account once it is live).
export const payShort = () => (cfg.payMode === 'midtrans'
  ? [L('QRIS & VA', 'QRIS & VA'), L('Bayar dari e-wallet atau transfer bank', 'Pay from an e-wallet or by bank transfer')]
  : ['QRIS', L('Scan dari e-wallet atau m-banking apa pun', 'Scan with any e-wallet or banking app')]);
export const payNote = () => (cfg.payMode === 'midtrans'
  ? L('Bayar dengan QRIS atau Virtual Account bank. Kredit masuk otomatis setelah pembayaran berhasil.', 'Pay with QRIS or a bank Virtual Account. Credits arrive automatically once the payment succeeds.')
  : L('Bayar dengan scan QRIS dari e-wallet atau m-banking apa pun. Kredit masuk setelah admin mengecek pembayaran.', 'Pay by scanning QRIS with any e-wallet or banking app. Credits arrive once the admin has checked the payment.'));

const aiMeta = () => L(`${cfg.aiPrices.cost['2K']} kredit (2K) · ${cfg.aiPrices.cost['4K']} kredit (4K)`, `${cfg.aiPrices.cost['2K']} credits (2K) · ${cfg.aiPrices.cost['4K']} credits (4K)`);

// group: 'cetak' (prepare print files) or 'ai'. live: open to customers. routes: the pages a tool bundles
// behind tabs (TABS below); the first live one opens when the card is clicked.
export const TOOLS = () => [
  { route: 'cek', routes: ['cek', 'upscale'], group: 'cetak', icon: 'check', live: true, name: L('Cek & Perbesar', 'Check & Enlarge'),
    desc: L('Cek file sebelum cetak, perbaiki, dan perbesar.', 'Check files before printing, fix and enlarge.'),
    meta: L('Cek gratis · 1 kredit', 'Free check · 1 credit') },
  { route: 'editor', group: 'cetak', icon: 'halftone', live: true, name: 'Halftone',
    desc: L('Raster & knockout supaya gradasi halus di kaos.', 'Raster & knockout for smooth gradients on shirts.'),
    meta: L('2 kredit', '2 credits') },
  { route: 'vektor', group: 'cetak', icon: 'pen', live: true, name: L('Vektor', 'Vector'),
    desc: L('Logo jadi SVG yang tetap tajam.', 'Logos into sharp SVG.'),
    meta: L('1 kredit', '1 credit') },
  { route: 'gangsheet', group: 'cetak', icon: 'sheet', live: true, name: 'Gangsheet',
    desc: L('Susun banyak desain di satu roll film, hemat.', 'Fit many designs on one roll of film.'),
    meta: L('1 kredit / meter', '1 credit / metre') },
  { route: 'studio', routes: ['ai', 'tekstur', 'gambar'], group: 'ai', icon: 'spark', live: cfg.aiEnabled || cfg.aiTexture.enabled || cfg.aiCreate.enabled, name: 'Studio AI',
    desc: L('Perbaiki desain, efek bordir & bulu, buat gambar baru.', 'Fix designs, embroidery & fur effects, new images.'),
    meta: L(`Mulai ${Math.min(cfg.aiPrices.cost['2K'], cfg.aiCreate.cost)} kredit`, `From ${Math.min(cfg.aiPrices.cost['2K'], cfg.aiCreate.cost)} credits`) },
];

// Tabs inside a bundled tool. live: open to customers (admins see the rest, marked).
export const TABS = () => ({
  cek: [
    { route: 'cek', icon: 'check', live: true, name: L('Cek & perbaiki', 'Check & fix') },
    { route: 'upscale', icon: 'expand', live: true, name: L('Perbesar (Upscale)', 'Enlarge (Upscale)') },
  ],
  studio: [
    { route: 'ai', icon: 'spark', live: cfg.aiEnabled, name: L('Perbaiki desain', 'Fix a design') },
    { route: 'tekstur', icon: 'shirt', live: cfg.aiTexture.enabled, name: L('Efek tekstur', 'Texture effects') },
    { route: 'gambar', icon: 'pen', live: cfg.aiCreate.enabled, name: L('Buat dari teks', 'Create from text') },
  ],
});

// The tool a route belongs to (for the menu crumb), or null for other pages.
export const toolOf = (route) => TOOLS().find((t) => t.route === route || t.routes?.includes(route)) || null;

// The tabs to show above a page (only for bundled tools), each { route, name, icon, live, on }.
export function tabsFor(route, admin) {
  const t = toolOf(route);
  const tabs = t?.routes ? TABS()[t.route] : null;
  if (!tabs) return null;
  const shown = tabs.filter((x) => x.live || admin);   // customers never see a closed tab
  return shown.length > 1 || admin ? shown.map((x) => ({ ...x, on: x.route === route })) : null;
}
// "#studio": the first tab a customer can open (admins: the first tab).
export function firstTab(id, admin) {
  const tabs = TABS()[id] || [];
  return (tabs.find((x) => x.live) || (admin ? tabs[0] : null) || tabs[0])?.route || 'alat';
}

export function toolCard(t) {
  return `<a class="card feat" href="#${t.route}" data-route="${t.route}">${t.live ? '' : `<span class="badge feat-badge">${L('Hanya admin', 'Admins only')}</span>`}<div class="ic">${icon(t.icon)}</div><h3>${t.name}</h3><p>${t.desc}</p><div class="meta">${t.meta}</div><span class="open">${L('Buka alat', 'Open tool')}${icon('chev', 'i i-sm')}</span></a>`;
}

export function tabBar(tabs) {
  return `<nav class="tool-tabs" aria-label="${L('Bagian alat', 'Tool sections')}">${tabs.map((x) => `<a href="#${x.route}" data-route="${x.route}"${x.on ? ' aria-current="page"' : ''}>${icon(x.icon, 'i i-sm')}<span>${x.name}</span>${x.live ? '' : `<span class="badge">${L('Admin', 'Admin')}</span>`}</a>`).join('')}</nav>`;
}
