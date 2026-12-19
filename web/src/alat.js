// "Semua alat" (#alat): every tool as a big card, in two groups. The top menu links here instead of
// listing each tool, so it stays short on phones and laptops.
import { icon } from './util.js';
import { L } from './i18n.js';
import { isAdmin } from './session.js';
import { TOOLS, toolCard } from './tools.js';

export function mount(host) {
  const show = TOOLS().filter((t) => t.live || isAdmin());
  const cetak = show.filter((t) => t.group === 'cetak'), ai = show.filter((t) => t.group === 'ai');
  host.innerHTML = `<div class="page"><div class="page-in tools-page">
    <div class="page-head"><div><h1>${L('Semua alat', 'All tools')}</h1>
      <p>${L('Semua alat bisa dicoba tanpa daftar. Kredit baru terpakai saat mengunduh hasil atau saat AI bekerja.', 'Every tool can be tried without an account. Credits are only used when you download a result or when the AI runs.')}</p></div></div>
    <a class="tools-start" href="#cek" data-route="cek">${icon('check')}<span><b>${L('Belum tahu mulai dari mana?', 'Not sure where to start?')}</b>${L('Unggah desain ke Cek Gambar dulu: gratis, dan langsung terlihat apa yang perlu diperbaiki.', 'Upload your design to the Image Checker first: it is free and shows what needs fixing.')}</span>${icon('chev', 'i i-sm')}</a>
    <section class="tools-sec">
      <h2>${L('Siapkan file cetak', 'Prepare print files')}</h2>
      <p class="sub">${L('Rapikan, raster, ubah jadi vektor, dan susun file sebelum masuk RIP.', 'Clean up, raster, vectorise and arrange files before they go to the RIP.')}</p>
      <div class="cards">${cetak.map(toolCard).join('')}</div>
    </section>
    ${ai.length ? `<section class="tools-sec">
      <h2>${L('Alat AI', 'AI tools')}</h2>
      <p class="sub">${L('AI menggambar ulang, memberi tekstur, atau membuat desain baru. Kredit kembali otomatis kalau AI gagal.', 'The AI redraws, adds texture or creates a new design. Credits come back automatically if the AI fails.')}</p>
      <div class="cards">${ai.map(toolCard).join('')}</div>
    </section>` : ''}
  </div></div>`;
  return () => {};
}
