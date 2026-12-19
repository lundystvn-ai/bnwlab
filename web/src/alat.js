// "Semua alat" (#alat): every tool as a big card, in two groups. The top menu links here instead of
// listing each tool, so it stays short on phones and laptops.
import { icon } from './util.js';
import { L } from './i18n.js';
import { isAdmin } from './session.js';
import { TOOLS, toolCard, wideCard } from './tools.js';

export function mount(host) {
  const show = TOOLS().filter((t) => t.live || isAdmin());
  const cetak = show.filter((t) => t.group === 'cetak'), ai = show.filter((t) => t.group === 'ai');
  host.innerHTML = `<div class="page"><div class="page-in tools-page">
    <div class="page-head"><div><h1>${L('Semua alat', 'All tools')}</h1>
      <p>${L('Coba gratis tanpa daftar. Bayar kredit saat unduh.', 'Try free without an account. Pay credits when you download.')}</p></div></div>
    <a class="tools-start" href="#cek" data-route="cek">${icon('check')}<span><b>${L('Bingung mulai dari mana? Cek file dulu, gratis', 'Not sure where to start? Check your file first, free')}</b></span>${icon('chev', 'i i-sm')}</a>
    <section class="tools-sec">
      <h2>${L('Siapkan file cetak', 'Prepare print files')}</h2>
      <div class="cards${cetak.length === 4 ? ' c4' : ''}">${cetak.map(toolCard).join('')}</div>
    </section>
    ${ai.length ? `<section class="tools-sec">
      <h2>${L('Alat AI', 'AI tools')}</h2>
      ${ai.map((t) => (t.routes ? wideCard(t, isAdmin()) : `<div class="cards">${toolCard(t)}</div>`)).join('')}
    </section>` : ''}
  </div></div>`;
  return () => {};
}
