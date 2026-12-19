// The tools of the site, in one place: the homepage cards, the "Semua alat" page (#alat) and the
// "Semua alat › Halftone" crumb in the top menu all read this list.
import { icon } from './util.js';
import { L } from './i18n.js';
import { cfg } from './config.js';

const aiMeta = () => L(`${cfg.aiPrices.cost['2K']} kredit (2K) · ${cfg.aiPrices.cost['4K']} kredit (4K)`, `${cfg.aiPrices.cost['2K']} credits (2K) · ${cfg.aiPrices.cost['4K']} credits (4K)`);

// group: 'cetak' (prepare print files) or 'ai'. live: open to customers (AI tools can be admin-only).
export const TOOLS = () => [
  { route: 'cek', group: 'cetak', icon: 'check', live: true, name: L('Cek Gambar', 'Image Checker'),
    desc: L('Periksa resolusi, latar, tepi berbayang, dan bintik sebelum cetak, lalu perbaiki otomatis atau dengan pipet.', 'Check resolution, background, haloed edges and specks before printing, then fix them automatically or with the eyedropper.'),
    meta: L('Cek gratis · 1 kredit per unduhan', 'Free check · 1 credit per download') },
  { route: 'editor', group: 'cetak', icon: 'halftone', live: true, name: 'Halftone',
    desc: L('Raster bulat atau garis 30–60 LPI dan knockout hitam, putih, atau warna pilihan, supaya gradasi tercetak halus di kain.', 'Round or line rasters at 30–60 LPI plus black, white or custom-colour knockout, so gradients print smoothly on fabric.'),
    meta: L('Di browser · 2 kredit per unduhan', 'In your browser · 2 credits per download') },
  { route: 'vektor', group: 'cetak', icon: 'pen', live: true, name: L('Vektor', 'Vector'),
    desc: L('Ubah logo dan desain warna rata jadi SVG berkurva yang tetap tajam di ukuran berapa pun.', 'Turn logos and flat-colour designs into a curve-based SVG that stays sharp at any size.'),
    meta: L('Di browser · 1 kredit per unduhan', 'In your browser · 1 credit per download') },
  { route: 'gangsheet', group: 'cetak', icon: 'sheet', live: true, name: 'Gangsheet',
    desc: L('Susun banyak desain di satu roll film otomatis, termasuk mengikuti bentuk logo supaya film lebih hemat, lalu ekspor PNG/PDF ukuran asli.', 'Arrange many designs on one roll of film automatically, even following logo shapes to save film, then export PNG/PDF at real size.'),
    meta: L('Di browser · 1 kredit per meter film', 'In your browser · 1 credit per metre of film') },
  { route: 'upscale', group: 'cetak', icon: 'expand', live: true, name: 'Upscale',
    desc: L('Perbesar gambar kecil 2×, 4×, 8×, atau 16× dengan AI, lengkap dengan progres dan riwayat.', 'Enlarge small images 2×, 4×, 8× or 16× with AI, with live progress and history.'),
    meta: L('Diproses di server · 1 kredit per gambar', 'Processed on our server · 1 credit per image') },
  { route: 'ai', group: 'ai', icon: 'spark', live: cfg.aiEnabled, name: 'Redraw AI',
    desc: L('Desain pecah, buram, atau hasil foto digambar ulang AI jadi bersih dan tajam, latar langsung dibuang. Kredit kembali kalau AI gagal.', 'Broken, blurry or photographed designs redrawn by AI as clean, sharp art, with the background removed. Credits come back if the AI fails.'),
    meta: aiMeta() },
  { route: 'tekstur', group: 'ai', icon: 'shirt', live: cfg.aiTexture.enabled, name: L('Efek Tekstur AI', 'AI Texture Effects'),
    desc: L('Ubah desain jadi terlihat bordir, patch, chenille, bulu fluffy, puff 3D, rajut, atau glitter, latar langsung dibuang. Kredit kembali kalau AI gagal.', 'Turn a design into embroidery, a patch, chenille, fluffy fur, 3D puff, knit or glitter, with the background removed. Credits come back if the AI fails.'),
    meta: aiMeta() },
  { route: 'gambar', group: 'ai', icon: 'pen', live: cfg.aiCreate.enabled, name: L('Buat Gambar AI', 'AI Image'),
    desc: L('Tulis ide desainnya, AI menggambar dalam resolusi tinggi dengan latar transparan, siap cetak DTF. Kredit kembali kalau AI gagal.', 'Describe the design and the AI draws it in high resolution with a transparent background, ready for DTF. Credits come back if the AI fails.'),
    meta: L(`${cfg.aiCreate.cost} kredit per gambar`, `${cfg.aiCreate.cost} credits per image`) },
];

// The tool a route belongs to (for the menu crumb), or null for other pages.
export const toolOf = (route) => TOOLS().find((t) => t.route === route) || null;

export function toolCard(t) {
  return `<a class="card feat" href="#${t.route}" data-route="${t.route}">${t.live ? '' : `<span class="badge feat-badge">${L('Hanya admin', 'Admins only')}</span>`}<div class="ic">${icon(t.icon)}</div><h3>${t.name}</h3><p>${t.desc}</p><div class="meta">${t.meta}</div><span class="open">${L('Buka alat', 'Open tool')}${icon('chev', 'i i-sm')}</span></a>`;
}
