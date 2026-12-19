// Kredit (#kredit): credit packs, cost per tool, and (signed in) the balance and purchase history.
// Guests can open it too; it replaces the separate "Harga" and "Riwayat kredit" menu items.
import { db } from './supa.js';
import { $, esc, icon, notice, fmtDate, rupiah, num, toast, confirmBox } from './util.js';
import { state, topupDialog, refreshCredits, onSession, authDialog } from './session.js';
import { pricing } from './landing.js';
import { TOOLS, payNote } from './tools.js';
import { L, pkgName } from './i18n.js';

const STATUS = {
  paid: [L('Berhasil', 'Paid'), 'b-success'],
  failed: [L('Ditolak', 'Rejected'), 'b-danger'],
  expired: [L('Dibatalkan', 'Cancelled'), ''],
};

export function mount(host) {
  let alive = true;
  const live = TOOLS().filter((t) => t.live);
  const draw = () => {
    const user = !!state.user;
    host.innerHTML = `
  <div class="page"><div class="page-in kredit-page" style="max-width:1040px">
    <div class="page-head"><div><h1>${L('Kredit', 'Credits')}</h1><p>${L('Beli paket kredit, lihat saldo, dan cek status pembelian. Kredit tidak pernah hangus.', 'Buy credit packs, see your balance and check your purchases. Credits never expire.')}</p></div>
      ${user ? `<div class="row"><button class="btn btn-secondary" id="cRefresh">${icon('refresh', 'i i-sm')}${L('Muat ulang', 'Reload')}</button><button class="btn btn-primary" id="cTopup">${icon('plus', 'i i-sm')}${L('Isi kredit', 'Top up')}</button></div>` : ''}</div>
    ${user ? `<div class="metrics m3" style="margin-bottom:8px">
      <div class="metric"><div class="label">${L('Saldo sekarang', 'Current balance')}</div><div class="value coin-val"><svg class="coin coin-md" aria-hidden="true"><use href="#i-credit"/></svg><span id="cBal">${num(state.credits)}</span></div></div>
      <div class="metric"><div class="label">${L('Total kredit dibeli', 'Total credits bought')}</div><div class="value" id="cBought">-</div></div>
      <div class="metric"><div class="label">${L('Total dibayar', 'Total paid')}</div><div class="value" id="cPaid">-</div></div>
    </div>` : `<div class="tools-start" role="note">${icon('user')}<span><b>${L('Akun baru dapat 5 kredit gratis', 'New accounts get 5 free credits')}</b>${L('Masuk untuk melihat saldo dan riwayat pembelian Anda.', 'Sign in to see your balance and purchase history.')}</span><button class="btn btn-primary" id="cLogin">${L('Masuk / Daftar', 'Sign in / Sign up')}</button></div>`}
    <section class="tools-sec">
      <h2>${L('Paket kredit', 'Credit packs')}</h2>
      <p class="sub">${esc(payNote())}</p>
      <div class="prices" id="kPrices">${pricing()}</div>
    </section>
    <section class="tools-sec">
      <h2>${L('Biaya tiap alat', 'Cost per tool')}</h2>
      <p class="sub">${L('Atur dan pratinjau gratis. Kredit baru terpakai saat mengunduh hasil atau saat AI bekerja.', 'Adjusting and previewing is free. Credits are only used when you download or when the AI runs.')}</p>
      <div class="cost-list">${live.map((t) => `<a href="#${t.route}" data-route="${t.route}">${icon(t.icon, 'i i-sm')}<b>${t.name}</b><span>${t.meta}</span></a>`).join('')}</div>
    </section>
    ${user ? `<section class="tools-sec"><h2>${L('Riwayat pembelian', 'Purchase history')}</h2><div id="cList" style="margin-top:12px"><div class="empty">${L('Memuat…', 'Loading…')}</div></div></section>` : ''}
  </div></div>`;
    if (user) {
      $('cRefresh').onclick = () => { refreshCredits(); load(); };
      $('cTopup').onclick = () => topupDialog();
      load();
    } else $('cLogin').onclick = () => authDialog('masuk', '', () => {});
  };

  async function load() {
    const box = $('cList'); if (!box || !state.user) return;
    const { data, error } = await db.from('payments').select('id,package_id,kredit,jumlah,status,claimed_at,paid_at,note,created_at')
      .eq('user_id', state.user.id).order('created_at', { ascending: false }).limit(200);
    if (!alive) return;
    if (error) { box.innerHTML = notice(esc(error.message), 'error'); return; }
    const paid = (data || []).filter((p) => p.status === 'paid');
    $('cBought').textContent = num(paid.reduce((a, p) => a + Number(p.kredit || 0), 0));
    $('cPaid').textContent = rupiah(paid.reduce((a, p) => a + Number(p.jumlah || 0), 0));
    $('cBal').textContent = num(state.credits);
    if (!data?.length) { box.innerHTML = `<div class="empty">${L('Belum ada pembelian kredit.', 'No credit purchases yet.')}</div>`; return; }
    const pack = (id) => pkgName(state.packages.find((p) => p.id === id)) || id || '-';
    box.innerHTML = `<div class="table-wrap"><table><thead><tr><th>${L('Tanggal', 'Date')}</th><th>${L('Paket', 'Pack')}</th><th class="num">${L('Kredit', 'Credits')}</th><th class="num">${L('Harga', 'Price')}</th><th>${L('Kode', 'Code')}</th><th>${L('Status', 'Status')}</th><th></th></tr></thead><tbody>
      ${data.map((p) => {
        const st = p.status === 'pending' ? (p.claimed_at ? [L('Menunggu konfirmasi', 'Awaiting confirmation'), 'b-warning'] : [L('Belum dibayar', 'Not paid'), '']) : STATUS[p.status] || [p.status, ''];
        const cancel = p.status === 'pending' && !p.claimed_at;
        return `<tr><td class="xs">${esc(fmtDate(p.created_at))}</td><td>${esc(pack(p.package_id))}</td><td class="num">${num(p.kredit)}</td><td class="num">${rupiah(p.jumlah)}</td>
          <td class="mono xs">${esc(String(p.id).slice(0, 8).toUpperCase())}</td>
          <td><span class="badge ${st[1]}">${st[0]}</span>${p.status === 'failed' && p.note ? `<div class="xs subtle">${esc(p.note)}</div>` : ''}</td>
          <td>${cancel ? `<button class="btn btn-quiet" data-cancel="${esc(p.id)}">${L('Batalkan', 'Cancel')}</button>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>`;
    box.querySelectorAll('[data-cancel]').forEach((b) => (b.onclick = async () => {
      if (!(await confirmBox({ title: L('Batalkan pembelian?', 'Cancel this purchase?'), body: L('Tagihan yang belum dibayar ini akan dibatalkan.', 'This unpaid invoice will be cancelled.'), okLabel: L('Batalkan', 'Cancel'), danger: true }))) return;
      const { error: e } = await db.rpc('cancel_topup', { p_id: b.dataset.cancel });
      if (e) toast(e.message, 'error'); else { toast(L('Tagihan dibatalkan.', 'Invoice cancelled.')); load(); }
    }));
  }

  let wasUser = !!state.user;
  onSession(() => {
    if (!alive) return;
    if (!!state.user !== wasUser) { wasUser = !!state.user; draw(); return; }
    if ($('cBal')) $('cBal').textContent = num(state.credits);
    const kp = $('kPrices'); if (kp) kp.innerHTML = pricing();
  });
  draw();
  return () => { alive = false; };
}
