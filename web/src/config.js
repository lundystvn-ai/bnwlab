// Site settings. An admin can override the Supabase connection for their own browser
// from Pengaturan (stored as dtfe_cfg, same key as the previous site).
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem('dtfe_' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dtfe_' + k, JSON.stringify(v)); } catch {} },
};

const defaults = {
  brand: 'BNW Design Lab',
  tagline: 'Siapkan file DTF lebih rapi: knockout, raster halftone, dan upscale dalam satu tempat.',
  supabaseUrl: 'https://pxpdiazurjyqdcqginso.supabase.co',
  supabaseAnonKey: 'sb_publishable_vNppxiR4bcWIzIJhUWqN2w_1rScY6ex',
  freeCredits: 3,
  packages: [
    { id: 'starter', nama: 'Starter', kredit: 31, harga: 25000, catatan: 'Coba dulu untuk pesanan kecil' },
    { id: 'hemat', nama: 'Hemat', kredit: 71, harga: 50000, catatan: 'Pas untuk beberapa pesanan' },
    { id: 'pro', nama: 'Pro', kredit: 163, harga: 100000, catatan: 'Pas untuk produksi rutin', populer: true },
    { id: 'studio', nama: 'Studio', kredit: 600, harga: 300000, catatan: 'Untuk studio / banyak desain' },
  ],
  kontakWhatsApp: '',
  aiEnabled: false,
  aiTexture: { enabled: false },              // "Efek Tekstur AI" (Admin → Redraw AI)
  aiCreate: { enabled: false, cost: 30 },   // "Buat Gambar AI" (Admin → Redraw AI)
  bot: { enabled: false },                  // Bot Bantuan (Admin → Bot Bantuan)
  tutorials: {},   // { tool route: Instagram/YouTube link }, set in Admin → Tutorial
  aiPrices: { cost: { '2K': 20, '4K': 30 }, revise: { '2K': 6, '4K': 8 } },
  qrisStatic: '00020101021126610014COM.GO-JEK.WWW01189360091436811269360210G6811269360303UMI51440014ID.CO.QRIS.WWW0215ID10264964273150303UMI5204739353033605802ID5925bnwlabstudio, Jasa Keaman6013TEBING TINGGI61052063162070703A0163041323',
  kontakEmail: '',
};

// Customer contact goes through Instagram only.
export const IG_USER = 'bnwlab.studio';
export const IG_URL = `https://www.instagram.com/${IG_USER}`;
export const IG_DM = `https://ig.me/m/${IG_USER}`;

export const cfg = { ...defaults, ...(store.get('cfg') || {}) };
export const usingBrowserOverride = !!store.get('cfg');
