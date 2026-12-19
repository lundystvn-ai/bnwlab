import { esc, rupiah, icon } from './util.js';
import { state, promoTicket, heroPromo, bonusFor } from './session.js';
import { L, pkgName, pkgNote } from './i18n.js';
import { footer } from './legal.js';
import { cfg } from './config.js';
import { TOOLS, toolCard, payShort, payNote } from './tools.js';

export function renderLanding(view) {
  const liveTools = TOOLS().filter((t) => t.live);
  const perCredit = state.packages.map((x) => x.harga / x.kredit);
  const fromPrice = rupiah(Math.floor(Math.min(...perCredit) / 100) * 100);
  const bestSave = Math.max(0, ...state.packages.map(save));
  const studio = state.packages[state.packages.length - 1];
  const ai = !!cfg.aiEnabled;
  view.innerHTML = `
  <main class="landing" id="landing">
    <div class="wrap hero">
      <div>
        ${cfg.aiTexture.enabled ? `<a class="ai-announce" href="#tekstur" data-route="tekstur"><b>${icon('spark', 'i i-sm')}${L('Baru', 'New')}</b><span>${L('Efek Tekstur: bordir, chenille, bulu, puff 3D', 'Texture Effects: embroidery, chenille, fur, 3D puff')}</span>${icon('chev', 'i i-sm')}</a>`
          : ai ? `<a class="ai-announce" href="#ai" data-route="ai"><b>${icon('spark', 'i i-sm')}${L('Baru', 'New')}</b><span>${L('Redraw AI: desain pecah jadi tajam', 'Redraw AI: broken designs made sharp')}</span>${icon('chev', 'i i-sm')}</a>` : ''}
        <span class="eyebrow">${L('Untuk usaha sablon &amp; percetakan DTF', 'For DTF print shops')}</span>
        <h1>${L('Cek file DTF sebelum cetak.', 'Check DTF files before you print.')}</h1>
        <p class="lead">${L('File pecah, latar kotor, atau tepi berbayang ketahuan dalam hitungan detik. <span class="badge-free">GRATIS</span>', 'Low resolution, dirty backgrounds or haloed edges, caught in seconds. <span class="badge-free">FREE</span>')}</p>
        <div class="cta">
          <button type="button" class="btn btn-primary btn-xl" data-own-file>${icon('upload', 'i i-sm')}${L('Cek file Anda gratis', 'Check your file free')}</button>
          <input type="file" id="heroFile" accept="image/png,image/jpeg,image/webp" hidden>
        </div>
        <p class="hero-alt small">${L('PNG, JPG, WebP · diperiksa di browser, tanpa daftar.', 'PNG, JPG, WebP · checked in your browser, no account needed.')} <a href="#alat" data-route="alat" class="linklike">${L('Lihat semua alat', 'See all tools')}</a></p>
        <div id="heroPromo">${heroPromo()}</div>
      </div>
      <div class="compare" id="heroCompare" aria-label="${L('Contoh sebelum dan sesudah raster', 'Before and after raster example')}">
        <img class="before" src="/sample-before.jpg" alt="" draggable="false">
        <img class="after" src="/sample-after.png" alt="${L('Contoh hasil: latar hitam dibuang dan gradasi menjadi titik raster', 'Example result: black background removed and gradients turned into halftone dots')}" draggable="false">
        <span class="ba l">${L('Sebelum', 'Before')}</span><span class="ba r">${L('Sesudah', 'After')} · Raster + Knockout</span>
        <div class="split" id="heroSplit"><button class="knob" id="heroKnob" role="slider" aria-label="${L('Bandingkan sebelum dan sesudah', 'Compare before and after')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="52">${icon('lr')}</button></div>
      </div>
    </div>

    <div class="wrap trust" aria-label="${L('Keunggulan', 'Highlights')}">
      <div><b>${L(`${liveTools.length} alat`, `${liveTools.length} tools`)}</b><span>${liveTools.map((t) => t.name).join(', ')}</span></div>
      <div><b>${L('Tanpa langganan', 'No subscription')}</b><span>${L('Kredit tidak hangus', 'Credits never expire')}</span></div>
      <div><b>${L('Di browser', 'In your browser')}</b><span>${L('Tanpa instal aplikasi', 'Nothing to install')}</span></div>
      <div><b>${esc(payShort()[0])}</b><span>${esc(payShort()[1])}</span></div>
    </div>


    <section class="section alt" id="fitur">
      <div class="wrap">
        <h2>${L('Alat', 'Tools')}</h2>
        <div class="cards${liveTools.length === 5 ? ' c5' : ''}">
          ${liveTools.map(toolCard).join('')}
        </div>
      </div>
    </section>

    <section class="section alt" id="harga">
      <div class="wrap">
        <h2>${L(`Bayar per unduhan, mulai ${fromPrice} per kredit`, `Pay per download, from ${fromPrice} per credit`)}</h2>
        <div class="prices" id="prices">${pricing()}</div>
        <p class="fine small muted price-foot">${L('Kredit tidak pernah hangus.', 'Credits never expire.')} ${esc(payNote())}</p>
      </div>
    </section>

    <section class="section" id="faq">
      <div class="wrap">
        <h2>${L('Pertanyaan umum', 'FAQ')}</h2>
        <div class="faq">
          ${faqList()}
        </div>
      </div>
    </section>

    ${footer()}
  </main>`;
  wireCompare(view.querySelector('#heroCompare'), view.querySelector('#heroSplit'), view.querySelector('#heroKnob'));
}


// The FAQ, also shown on the Bantuan page (#support).
export function faqList() {
  const ai = !!cfg.aiEnabled;
  return `${faq(L('Apakah gambar saya disimpan?', 'Are my images stored?'), L('Untuk Knockout dan Raster, gambar diproses di browser dan tidak disimpan. Yang tercatat hanya riwayat unduhan (nama file, jenis operasi, ukuran). Fitur Upscale dan Redraw AI mengirim gambar ke layanan pemroses agar bisa dikerjakan.', 'For Knockout and Raster, images are processed in your browser and never stored. We only log your download history (file name, operation, size). Upscale and Redraw AI send the image to a processing service so it can be worked on.'))}
          ${ai ? faq(L('Apa bedanya Redraw AI dengan Upscale?', 'How is Redraw AI different from Upscale?'), L('Upscale memperbesar gambar yang sudah bagus. Redraw AI menggambar ulang gambar yang pecah, buram, bergerigi, atau masih berupa foto kaos, lalu membuang latarnya. Hasil AI bisa sedikit berbeda dari aslinya, jadi selalu cek sebelum cetak. Kalau AI gagal, kredit kembali otomatis.', 'Upscale enlarges an image that is already good. Redraw AI redraws images that are broken, blurry, jagged or still a shirt photo, then removes the background. AI results can differ slightly from the original, so always check before printing. If the AI fails, your credits come back automatically.')) : ''}
          ${faq(L('Format apa yang dihasilkan?', 'What format do I get?'), L('PNG dengan latar transparan, siap dipakai di software RIP untuk DTF.', 'A PNG with a transparent background, ready for DTF RIP software.'))}
          ${faq(L('Apa yang terjadi kalau kredit habis?', 'What happens when I run out of credits?'), L('Isi kredit kapan saja. Pratinjau di layar tetap bisa dipakai; unduhan membutuhkan kredit.', 'Top up any time. On-screen previews keep working; downloads need credits.'))}
          ${faq(L('Bolehkah memakai desain milik orang lain?', 'Can I use other people\'s designs?'), L('Anda bertanggung jawab atas hak cipta gambar yang diunggah. Pastikan Anda berhak memakainya.', 'You are responsible for the copyright of the images you upload. Make sure you have the right to use them.'))}
          ${cfg.aiTexture.enabled ? faq(L('Apakah Efek Tekstur menghasilkan bordir sungguhan?', 'Does Texture Effects make real embroidery?'), L('Tidak. Hasilnya gambar datar (PNG) yang terlihat seperti bordir, chenille, bulu, atau puff saat dicetak DTF. Cocok untuk efek "faux embroidery" tanpa mesin bordir.', 'No. You get a flat image (PNG) that looks like embroidery, chenille, fur or puff when printed with DTF: a faux-embroidery look without an embroidery machine.')) : ''}`;
}
const faq = (q, a) => `<details><summary>${esc(q)}${icon('chev')}</summary><p>${esc(a)}</p></details>`;

// Discount per credit compared with the smallest package.
const save = (p) => {
  const base = Math.max(...state.packages.map((x) => x.harga / x.kredit));
  const pct = Math.round((1 - p.harga / p.kredit / base) * 100);
  return pct >= 5 ? pct : 0;
};

export function pricing() {
  const pop = state.packages.find((p) => p.populer);
  return promoTicket() + state.packages.map((p) => {
    const b = bonusFor(p.kredit);
    return `
    <div class="card price${p.populer ? ' pop' : ''}${b ? ' has-bonus' : ''}">
      ${p.populer ? `<span class="p-ribbon">${L('Terlaris', 'Most popular')}</span>` : ''}
      <div class="p-head"><b class="p-name">${esc(pkgName(p))}</b><span class="p-note">${esc(pkgNote(p))}</span></div>
      <div class="amt">${rupiah(p.harga)}</div>
      <div class="p-credits"><svg class="coin coin-lg" aria-hidden="true"><use href="#i-credit"/></svg>${b ? `<s>${p.kredit}</s><b>${p.kredit + b}</b>` : `<b>${p.kredit}</b>`}<span>${L('kredit', 'credits')}</span></div>
      ${b ? `<div class="p-bonus"><i></i>+${b} ${L('bonus akun baru', 'new-account bonus')}</div>` : ''}
      <div class="p-per">${L(`${rupiah(Math.round(p.harga / p.kredit))} per kredit`, `${rupiah(Math.round(p.harga / p.kredit))} per credit`)}${save(p) ? ` · <b class="save">${L('hemat', 'save')} ${save(p)}%</b>` : ''}</div>
      <div class="p-use">${L(`± ${Math.floor((p.kredit + b) / 2)} desain Raster/Knockout`, `± ${Math.floor((p.kredit + b) / 2)} Raster/Knockout designs`)}</div>
      <button class="btn ${p === pop ? 'btn-primary' : 'btn-secondary'} btn-lg" data-topup>${L('Pilih', 'Choose')} ${esc(pkgName(p))}</button>
    </div>`;
  }).join('');
}

export function wireCompare(box, split, knob) {
  if (!box) return;
  const set = (v) => { v = Math.max(0, Math.min(100, v)); box.style.setProperty('--split', v + '%'); knob.setAttribute('aria-valuenow', Math.round(v)); };
  split.addEventListener('pointerdown', (e) => {
    e.preventDefault(); split.setPointerCapture(e.pointerId);
    const move = (ev) => { const r = box.getBoundingClientRect(); set(((ev.clientX - r.left) / r.width) * 100); };
    const up = () => { split.removeEventListener('pointermove', move); split.removeEventListener('pointerup', up); };
    split.addEventListener('pointermove', move); split.addEventListener('pointerup', up);
  });
  knob.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (k === undefined) return;
    e.preventDefault(); set(Number(knob.getAttribute('aria-valuenow')) + k);
  });
}
