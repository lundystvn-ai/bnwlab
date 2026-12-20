// Knockout & Raster editor. Same operations, limits, file names, credit charge and history
// rows as the previous site, in the new editor layout.
import * as E from './engine.js';
import { db } from './supa.js';
import { $, esc, icon, notice, toast, uuid, fmtDate, num, previewMark } from './util.js';
import { L as T, tr, lang } from './i18n.js';
import { store } from './config.js';
import { takeHandoff, giveHandoff } from './handoff.js';
import { dpiFor } from './checker.js';
import { trackEvent } from './track.js';
import { issueText, issueTitle, ISSUE_ICON } from './checktext.js';
import { state, setCredits, topupDialog, authDialog, clearSession, isAdmin, isManager, regionId, regionTz } from './session.js';

// Downloaded PNGs open at 300 DPI in RIP software.
const dpiBlob = async (b, dpi = 300) => { try { return new Blob([E.setPngDpi(await b.arrayBuffer(), Math.max(30, Math.min(1200, dpi)))], { type: 'image/png' }); } catch { return b; } };

const opLabel = (op) => {
  const l = E.OPERATION_LABELS[op] || op || 'Original';
  return lang === 'en' ? l.replace('Perbaikan file', 'File cleanup').replace('Raster Bulat', 'Round Raster').replace('Raster Garis', 'Line Raster').replace('Warna', 'Colour') : l;
};

// Set while the page is open: refreshes the account parts after a guest signs in (see main.js).
let signInHook = null;
export function onSignIn() { if (!signInHook) return false; signInHook(); return true; }

// Quick recipes: one tap sets shirt preview, raster and knockout. 50 LPI is the floor for clean DTF prints.
// garment/ko left out = follow the detected background (dark -> black shirt + black knockout, light -> white knockout).
const RECIPES = () => [
  { id: 'hitam', name: T('Kaos hitam', 'Black shirt'), for: T('Latar desain gelap', 'Dark design background'), garment: 'black', kind: 'round', lpi: 50, ko: 'black' },
  { id: 'putih', name: T('Kaos putih', 'White shirt'), for: T('Latar desain terang', 'Light design background'), garment: 'white', kind: 'round', lpi: 50, ko: 'white' },
  { id: 'halus', name: T('Detail halus', 'Fine detail'), for: T('Foto wajah, gradasi lembut', 'Faces, soft gradients'), kind: 'round', lpi: 60, ko: 'auto' },
  { id: 'retro', name: T('Retro garis', 'Retro lines'), for: T('Gaya vintage, streetwear', 'Vintage, streetwear'), kind: 'line', lpi: 50, ko: 'auto' },
];
// Background tone from the image border: 'clear' (mostly transparent), 'dark', 'light' or 'mixed'.
function bgTone(d) {
  const { width: w, height: h, data: p } = d, step = Math.max(1, Math.floor((w + h) / 400));
  let n = 0, clear = 0, lum = 0, cnt = 0;
  const at = (x, y) => { const i = (y * w + x) * 4; n++; if (p[i + 3] < 32) { clear++; return; } lum += 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; cnt++; };
  for (let x = 0; x < w; x += step) { at(x, 0); at(x, h - 1); }
  for (let y = 0; y < h; y += step) { at(0, y); at(w - 1, y); }
  if (clear > n * 0.6) return 'clear';
  const m = cnt ? lum / cnt : 128;
  return m < 70 ? 'dark' : m > 190 ? 'light' : 'mixed';
}

export function mount(host) {
  host.innerHTML = `
  <div class="editor" id="ed">
    <div class="tabsbar"><div class="doc empty" id="docTab"><span class="name" id="docName">${T('Belum ada gambar', 'No image yet')}</span><span class="num subtle" id="docZoom"></span></div></div>

    <main class="canvas" id="cv" aria-label="${T('Kanvas', 'Canvas')}">
      <label class="dropzone" id="drop" tabindex="0">
        <input type="file" id="file" accept="image/png,image/jpeg,image/webp" hidden>
        <span class="big">${icon('upload')}</span>
        <strong>${T('Tarik gambar ke sini', 'Drop an image here')}</strong>
        <span class="muted">${T('atau klik untuk memilih · bisa juga tempel (Ctrl+V)', 'or click to choose · you can also paste (Ctrl+V)')}</span>
        <span class="xs subtle">${T('PNG, JPG, atau WebP · gambar di atas 16 MP otomatis dioptimalkan', 'PNG, JPG or WebP · images above 16 MP are optimised automatically')}</span>
      </label>
      <div class="viewport" id="vp" hidden>
        <div class="artboard" id="ab">
          <span class="ab-label" id="abLabel"></span>
          <canvas class="orig" id="cOrig"></canvas>
          <canvas class="res" id="cRes"></canvas>
          <span class="ba l">${T('Sebelum', 'Before')}</span><span class="ba r">${T('Sesudah', 'After')}</span>
          <div class="split" id="split"><button class="knob" id="knob" role="slider" aria-label="${T('Bandingkan sebelum dan sesudah', 'Compare before and after')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">${icon('lr')}</button></div>
        </div>
      </div>
      <div class="float" id="float" hidden>
        <span role="radiogroup" aria-label="${T('Latar pratinjau', 'Preview background')}" style="display:flex;gap:2px">
          <button role="radio" aria-checked="true" data-bg="checker" aria-label="${T('Latar transparan', 'Transparent background')}"><span class="sw" style="background:repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 0 0/6px 6px"></span><span class="t">${T('Transparan', 'Transparent')}</span></button>
          <button role="radio" aria-checked="false" data-bg="white" aria-label="${T('Kaos putih', 'White shirt')}"><span class="sw" style="background:#fff"></span><span class="t">${T('Kaos putih', 'White shirt')}</span></button>
          <button role="radio" aria-checked="false" data-bg="black" aria-label="${T('Kaos hitam', 'Black shirt')}"><span class="sw" style="background:#0b0b0b"></span><span class="t">${T('Kaos hitam', 'Black shirt')}</span></button>
        </span>
        <span class="sep"></span>
        <button id="cmpBtn" aria-pressed="false" title="${T('Tampilkan garis pembanding', 'Show the compare line')}">${icon('lr', 'i i-sm')}${T('Bandingkan', 'Compare')}</button>
      </div>
      <div class="busy" id="busy" hidden><div class="card"><b id="busyText">${T('Memproses…', 'Processing…')}</b><div class="bar"><i id="busyBar"></i></div><span class="xs muted">${T('Diproses di perangkatmu, tidak diunggah.', 'Processed on your device, never uploaded.')}</span></div></div>
    </main>

    <aside class="panel" aria-label="${T('Properti', 'Properties')}">
      <div class="ptabs" role="tablist">
        <button role="tab" aria-selected="true" data-ptab="props">${T('Properti', 'Properties')}</button>
        <button role="tab" aria-selected="false" data-ptab="hist">${T('Riwayat unduhan', 'Download history')}</button>
      </div>
      <div id="tabProps" style="display:flex;flex-direction:column;flex:1">
        <details class="sec" open><summary>${icon('chev', 'i i-sm chev')}${T('Gambar', 'Image')}</summary>
          <div class="sec-body">
            <div class="row"><span class="lbl">File</span><span class="xs" id="fileInfo" style="flex:1;overflow-wrap:anywhere">${T('Belum ada gambar', 'No image yet')}</span></div>
            <div class="row"><span class="lbl">${T('Cetak @300 DPI', 'Print @300 DPI')}</span><span class="val" id="printSize">-</span></div>
            <button class="btn btn-secondary" id="pickBtn">${icon('upload', 'i i-sm')}${T('Pilih gambar', 'Choose image')}</button>
            <div id="resBox" class="res-box" hidden>
              <div class="row"><span class="lbl">${T('Lebar cetak', 'Print width')}</span><input type="number" class="ck-width" id="resWidth" min="1" max="200" step="0.5" inputmode="decimal" aria-label="${T('Lebar cetak dalam cm', 'Print width in cm')}"><span class="xs muted">cm</span></div>
              <div id="resItem"></div>
            </div>
          </div>
        </details>
        <details class="sec" open><summary>${icon('chev', 'i i-sm chev')}${T('Resep cepat', 'Quick recipes')}</summary>
          <div class="sec-body">
            <div class="rcp-grid" role="group" aria-label="${T('Resep raster siap pakai', 'Ready-made raster recipes')}">${RECIPES().map((r) => `<button type="button" class="rcp" data-rcp="${r.id}" aria-pressed="false" disabled><span class="rcp-sw rcp-sw-${r.id}" aria-hidden="true"></span><span class="rcp-txt"><b>${r.name}</b><span class="xs muted">${r.for}</span></span><span class="badge b-success rcp-rec" hidden>${T('Disarankan', 'Suggested')}</span></button>`).join('')}</div>
            <p class="hint" id="rcpHint">${T('Unggah gambar, lalu pilih resep. Raster dan knockout dibuat otomatis.', 'Upload an image, then pick a recipe. The raster and knockout are made for you.')}</p>
          </div>
        </details>
        <details class="sec"><summary>${icon('chev', 'i i-sm chev')}${T('Atur sendiri: raster', 'Manual: raster')}</summary>
          <div class="sec-body">
            <div class="row"><span class="lbl">${T('Pratinjau', 'Preview')}</span><div class="seg" role="radiogroup" aria-label="${T('Pratinjau di kaos hitam atau putih', 'Preview on a black or white shirt')}" id="garment"><button role="radio" aria-checked="false" data-v="black">${T('Hitam', 'Black')}</button><button role="radio" aria-checked="true" data-v="white">${T('Putih', 'White')}</button></div></div>
            <p class="hint">${T('Lihat hasil di kaos hitam atau putih. Ukuran titik dan garis menyesuaikan pilihan ini.', 'See the result on a black or white shirt. Dot and line sizes follow this choice.')}</p>
            <div class="row"><span class="lbl">${T('Titik bulat', 'Round dots')}</span><div class="seg" role="radiogroup" aria-label="${T('Bentuk raster bulat', 'Round raster style')}" id="dots"><button role="radio" aria-checked="true" data-v="keep">${T('Titik tetap', 'Keep dots')}</button><button role="radio" aria-checked="false" data-v="holes">${T('Jadi lubang', 'Dots as holes')}</button></div></div>
            <p class="hint" id="dotsHint"></p>
            <div class="row"><span class="lbl">${T('Detail raster', 'Raster detail')}</span><input type="range" id="lpi" min="30" max="60" step="1" value="50" aria-label="${T('Detail raster dalam LPI', 'Raster detail in LPI')}"><span class="val" id="lpiVal" style="width:44px;text-align:right">45 LPI</span></div>
            <p class="hint"><span id="lpiPx">±7 px</span> ${T('pada artwork 300 DPI. 30 = titik besar, 60 = halus.', 'on 300 DPI artwork. 30 = large dots, 60 = fine.')}</p>
            <div class="row"><span class="lbl">${T('Sudut garis', 'Line angle')}</span><select class="sel" id="angle" aria-label="${T('Sudut raster garis', 'Line raster angle')}"><option value="15">15°</option><option value="22.5">22,5°</option><option value="45" selected>45°</option><option value="60">60°</option></select></div>
            <p class="hint">${T('Arah garis untuk Raster garis. 45° paling umum; 0° atau 90° untuk garis lurus.', 'Line direction for the line raster. 45° is the usual choice; 0° or 90° for straight lines.')}</p>
            <div class="grid2"><button class="btn btn-secondary" id="rRound">${icon('halftone', 'i i-sm')}${T('Raster bulat', 'Round raster')}</button><button class="btn btn-secondary" id="rLine">${icon('menu', 'i i-sm')}${T('Raster garis', 'Line raster')}</button></div>
          </div>
        </details>
        <details class="sec"><summary>${icon('chev', 'i i-sm chev')}${T('Atur sendiri: knockout', 'Manual: knockout')}<span class="badge" id="koBadge" hidden></span></summary>
          <div class="sec-body">
            <div class="seg" role="radiogroup" aria-label="Knockout" id="ko"><button role="radio" aria-checked="true" data-v="none">${T('Tidak ada', 'None')}</button><button role="radio" aria-checked="false" data-v="black">${T('Hitam', 'Black')}</button><button role="radio" aria-checked="false" data-v="white">${T('Putih', 'White')}</button><button role="radio" aria-checked="false" data-v="color">${T('Warna', 'Colour')}</button></div>
            <p class="hint" id="koHint">${T('Knockout diterapkan pada hasil raster (atau gambar asli bila belum di-raster).', 'Knockout is applied to the raster result (or to the original if there is no raster yet).')}</p>
            <div id="koColor" hidden style="display:flex;flex-direction:column;gap:10px">
              <div class="row color-row"><span class="lbl">${T('Warna', 'Colour')}</span><input type="color" id="kcPick" value="#000000" aria-label="${T('Pilih warna knockout', 'Choose the knockout colour')}"><label class="inp"><input id="kcHex" value="#000000" maxlength="7" aria-label="${T('Kode warna HEX', 'HEX colour code')}"></label><button class="ibtn" id="kcDrop" aria-pressed="false" title="${T('Ambil warna dari gambar', 'Pick a colour from the image')}" aria-label="${T('Ambil warna dari gambar', 'Pick a colour from the image')}">${icon('pipette')}</button></div>
              <div class="row"><span class="lbl">Mode</span><div class="seg" role="radiogroup" aria-label="${T('Mode knockout warna', 'Colour knockout mode')}" id="kcMode"><button role="radio" aria-checked="true" data-v="global">${T('Seluruh gambar', 'Whole image')}</button><button role="radio" aria-checked="false" data-v="area">Area</button></div></div>
              <div class="row"><span class="lbl">${T('Toleransi', 'Tolerance')}</span><input type="range" id="kcTol" min="0" max="100" value="24" aria-label="${T('Toleransi warna', 'Colour tolerance')}"><span class="val" id="kcTolVal" style="width:28px;text-align:right">24</span></div>
              <button class="btn btn-secondary" id="kcArea" hidden>${icon('scan', 'i i-sm')}${T('Pilih area pada gambar', 'Pick an area on the image')}</button>
              <p class="hint" id="kcStatus">${T('Mode seluruh gambar menghapus warna serupa di semua bagian.', 'Whole-image mode removes similar colours everywhere.')}</p>
              <button class="btn btn-secondary" id="kcApply">${T('Terapkan knockout warna', 'Apply colour knockout')}</button>
            </div>
          </div>
        </details>
        <div class="pfoot">
          <div class="status-msg" id="msg" role="status" aria-live="polite"></div>
          <div class="row"><button class="btn btn-secondary" id="undo" disabled>${icon('undo', 'i i-sm')}Undo</button><button class="btn btn-secondary" id="reset" disabled>${icon('reset', 'i i-sm')}Reset</button></div>
          <button class="btn btn-primary btn-lg" id="dl" disabled>${icon('download', 'i i-sm')}${T('Unduh PNG', 'Download PNG')} <span class="cost">· ${T('2 kredit', '2 credits')}</span></button>
        </div>
      </div>
      <div id="tabHist" hidden style="padding:12px;display:flex;flex-direction:column;gap:8px">
        <div class="row"><span class="xs muted grow">${T('Tercatat saat PNG diunduh. Gambar tidak disimpan.', 'Logged when a PNG is downloaded. Images are not stored.')}</span><button class="ibtn" id="histRefresh" aria-label="${T('Muat ulang', 'Reload')}">${icon('refresh')}</button></div>
        <div id="histList"><div class="empty">${T('Memuat…', 'Loading…')}</div></div>
      </div>
    </aside>

    <footer class="status">
      <span class="zoombox"><button class="ibtn" id="zOut" aria-label="${T('Perkecil', 'Zoom out')}">${icon('minus', 'i i-sm')}</button><span class="num" id="zVal" title="${T('Klik untuk menyesuaikan layar', 'Click to fit the screen')}" role="button" tabindex="0">100%</span><button class="ibtn" id="zIn" aria-label="${T('Perbesar', 'Zoom in')}">${icon('plus', 'i i-sm')}</button><button class="ibtn" id="zFit" aria-label="${T('Sesuaikan layar', 'Fit to screen')}">${icon('fit', 'i i-sm')}</button></span>
      <span class="num" id="stSize">-</span><span id="stOp">-</span>
      <span class="grow"></span>
      <span><span class="dot"></span>${T('Diproses di perangkatmu', 'Processed on your device')}</span>
    </footer>
  </div>`;
  // Explanations open from a "?" next to their label, so the settings panel stays short.
  host.querySelectorAll('.sec-body > .row + p.hint').forEach((p, i) => {
    const lbl = p.previousElementSibling.querySelector('.lbl'); if (!lbl) return;
    p.id ||= 'edHint' + i; p.hidden = true;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'qhelp'; b.textContent = '?';
    b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', p.id); b.setAttribute('aria-label', T('Penjelasan', 'Explain'));
    b.onclick = () => { p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); };
    lbl.append(' ', b);
  });

  // ---------- state ----------
  const S = {
    name: 'image', fileName: 'image', k: null, w: null, B: null, s: 'original', m: 'none', ko: 'none',
    base: null, jpeg: false, dpi: 300,
    L: E.createColorKnockoutState(), undo: null, garment: 'white', bg: 'checker', dots: store.get('raster_dots', 'keep') === 'holes' ? 'holes' : 'keep',
    recipe: null, tone: '', z: 1, fit: 1, px: 0, py: 0, split: 50, compare: true, busy: false, job: null, blobUrl: '', blobFor: null,
  };
  const els = {
    cv: $('cv'), vp: $('vp'), ab: $('ab'), cOrig: $('cOrig'), cRes: $('cRes'), drop: $('drop'), file: $('file'), float: $('float'),
    busy: $('busy'), busyText: $('busyText'), busyBar: $('busyBar'), msg: $('msg'), dl: $('dl'), undo: $('undo'), reset: $('reset'),
    lpi: $('lpi'), angle: $('angle'), rRound: $('rRound'), rLine: $('rLine'),
  };
  const ctxOrig = els.cOrig.getContext('2d');
  const ctxRes = els.cRes.getContext('2d', { willReadFrequently: true });
  const say = (m, type = 'ok') => { els.msg.innerHTML = m ? notice(m, type) : ''; };
  const radio = (group, v) => group.querySelectorAll('[role=radio]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === v)));

  // ---------- view: zoom / pan / split ----------
  function layout() {
    if (!S.k) return;
    const r = els.cv.getBoundingClientRect();
    const pad = 56;
    S.fit = Math.min((r.width - pad) / S.k.width, (r.height - pad - 40) / S.k.height);
    if (!(S.fit > 0)) S.fit = 1;
    applyView();
  }
  function applyView() {
    if (!S.k) return;
    const scale = S.fit * S.z;
    els.ab.style.width = Math.max(1, S.k.width * scale) + 'px';
    els.ab.style.height = Math.max(1, S.k.height * scale) + 'px';
    els.vp.style.transform = `translate(${S.px}px,${S.py}px)`;
    const pct = Math.round(scale * 100) + '%';
    $('zVal').textContent = pct; $('docZoom').textContent = pct;
    const pixel = scale >= 2;
    els.cOrig.classList.toggle('pixel', pixel); els.cRes.classList.toggle('pixel', pixel);
    const comparing = S.compare && S.s !== 'original';
    els.ab.classList.toggle('comparing', comparing);
    els.ab.style.setProperty('--split', comparing ? S.split + '%' : '0%');
    els.cOrig.style.visibility = comparing ? 'visible' : 'hidden';
    $('knob').setAttribute('aria-valuenow', String(Math.round(S.split)));
    $('cmpBtn').setAttribute('aria-pressed', String(S.compare));
    $('cmpBtn').disabled = S.s === 'original';
  }
  const zoomTo = (z) => { S.z = Math.max(0.05 / S.fit, Math.min(8 / S.fit, z)); applyView(); };
  $('zIn').onclick = () => zoomTo(S.z * 1.25);
  $('zOut').onclick = () => zoomTo(S.z / 1.25);
  const fitView = () => { S.z = 1; S.px = 0; S.py = 0; applyView(); };
  $('zFit').onclick = fitView; $('zVal').onclick = fitView;
  $('zVal').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fitView(); } };
  els.cv.addEventListener('wheel', (e) => {
    if (!S.k) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoomTo(S.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    else { S.px -= e.deltaX; S.py -= e.deltaY; applyView(); }
  }, { passive: false });
  const ro = new ResizeObserver(layout); ro.observe(els.cv);

  // pan by dragging the canvas; eyedropper / area pick when sampling
  els.cv.addEventListener('pointerdown', (e) => {
    if (!S.k || e.button || e.target.closest('.split,.float,.dropzone')) return;
    if (S.L.sampling) { samplePoint(e); return; }
    e.preventDefault(); els.cv.setPointerCapture(e.pointerId); els.cv.classList.add('panning');
    const s0 = { x: e.clientX, y: e.clientY, px: S.px, py: S.py };
    const move = (ev) => { S.px = s0.px + ev.clientX - s0.x; S.py = s0.py + ev.clientY - s0.y; applyView(); };
    const up = () => { els.cv.classList.remove('panning'); els.cv.removeEventListener('pointermove', move); els.cv.removeEventListener('pointerup', up); els.cv.removeEventListener('pointercancel', up); };
    els.cv.addEventListener('pointermove', move); els.cv.addEventListener('pointerup', up); els.cv.addEventListener('pointercancel', up);
  });
  const split = $('split');
  split.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); split.setPointerCapture(e.pointerId);
    const move = (ev) => { const r = els.ab.getBoundingClientRect(); S.split = Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100)); applyView(); };
    const up = () => { split.removeEventListener('pointermove', move); split.removeEventListener('pointerup', up); };
    split.addEventListener('pointermove', move); split.addEventListener('pointerup', up);
  });
  $('knob').addEventListener('keydown', (e) => {
    const k = { ArrowLeft: -5, ArrowRight: 5, Home: -100, End: 100 }[e.key]; if (k === undefined) return;
    e.preventDefault(); S.split = Math.max(0, Math.min(100, S.split + k)); applyView();
  });
  $('cmpBtn').onclick = () => { S.compare = !S.compare; applyView(); };
  els.float.querySelector('[role=radiogroup]').addEventListener('click', (e) => {
    const b = e.target.closest('[role=radio]'); if (!b) return;
    setBg(b.dataset.bg);
  });
  function setBg(bg) {
    S.bg = bg;
    els.float.querySelectorAll('[data-bg]').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.bg === bg)));
    els.ab.classList.toggle('black', bg === 'black'); els.ab.classList.toggle('white', bg === 'white');
  }

  // ---------- drawing ----------
  function show() {
    const has = !!S.k;
    els.drop.hidden = has; els.vp.hidden = !has; els.float.hidden = !has;
    $('docTab').classList.toggle('empty', !has);
    $('docName').textContent = has ? S.fileName : T('Belum ada gambar', 'No image yet');
    if (!has) { $('docZoom').textContent = ''; $('stSize').textContent = '-'; $('stOp').textContent = '-'; $('printSize').textContent = '-'; }
    if (has) {
      if (els.cRes.width !== S.k.width || els.cRes.height !== S.k.height) {
        els.cOrig.width = els.cRes.width = S.k.width; els.cOrig.height = els.cRes.height = S.k.height;
      }
      ctxOrig.putImageData(S.k, 0, 0);
      ctxRes.putImageData(S.B || S.k, 0, 0);
      if (S.B && S.B !== S.k) previewMark(ctxRes, S.k.width, S.k.height);
      const cm = (px) => ((px / 300) * 2.54).toFixed(1).replace('.', ',');
      $('stSize').textContent = `${num(S.k.width)} × ${num(S.k.height)} px`;
      $('printSize').textContent = `${cm(S.k.width)} × ${cm(S.k.height)} cm`;
      $('abLabel').textContent = `${S.fileName} · ${num(S.k.width)} × ${num(S.k.height)} px`;
      $('stOp').textContent = opLabel(S.s);
    }
    controls();
    resUi();
    applyView();
  }
  function controls() {
    const has = !!S.k, busy = S.busy;
    [els.rRound, els.rLine, els.lpi, els.angle].forEach((x) => (x.disabled = !has || busy));
    $('garment').querySelectorAll('button').forEach((b) => (b.disabled = !has || busy));
    $('dots').querySelectorAll('button').forEach((b) => (b.disabled = busy));
    host.querySelectorAll('[data-rcp]').forEach((b) => (b.disabled = !has || busy));
    $('ko').querySelectorAll('button').forEach((b) => (b.disabled = !has || busy));
    els.undo.disabled = !has || busy || !S.undo;
    els.reset.disabled = !has || busy;
    els.dl.disabled = !has || busy || S.s === 'original';
    radio($('ko'), S.ko);
    const kb = $('koBadge'); kb.hidden = S.ko === 'none'; kb.textContent = { black: T('Hitam', 'Black'), white: T('Putih', 'White'), color: T('Warna', 'Colour') }[S.ko] || '';
    // colour knockout sub-panel
    const L = S.L, colorOn = S.ko === 'color';
    $('koColor').hidden = !colorOn;
    const dis = !has || busy;
    $('kcPick').value = L.color; $('kcHex').value = L.color.toUpperCase();
    radio($('kcMode'), L.mode);
    $('kcTol').value = String(L.tolerance); $('kcTolVal').textContent = String(L.tolerance);
    ['kcPick', 'kcHex', 'kcDrop', 'kcTol'].forEach((id) => ($(id).disabled = dis));
    $('kcMode').querySelectorAll('button').forEach((b) => (b.disabled = dis));
    $('kcArea').hidden = L.mode !== 'area'; $('kcArea').disabled = dis;
    $('kcApply').disabled = dis || (L.mode === 'area' && !L.seed);
    $('kcDrop').setAttribute('aria-pressed', String(L.sampling === 'color'));
    $('kcDrop').classList.toggle('is-on', L.sampling === 'color');
    $('kcArea').textContent = L.sampling === 'area' ? T('Klik area pada gambar…', 'Click an area on the image…') : T('Pilih area pada gambar', 'Pick an area on the image');
    $('kcStatus').textContent = L.mode === 'area'
      ? (L.seed ? `${T('Titik area', 'Area point')}: ${L.seed.x}, ${L.seed.y}` : T('Pilih titik area sebelum menerapkan knockout.', 'Pick an area point before applying the knockout.'))
      : T('Mode seluruh gambar menghapus warna serupa di semua bagian.', 'Whole-image mode removes similar colours everywhere.');
    els.cv.classList.toggle('sampling', !!L.sampling);
  }
  function setBusy(on, text = T('Memproses…', 'Processing…'), p = 0) {
    S.busy = on; els.busy.hidden = !on; els.busyText.textContent = text; els.busyBar.style.width = Math.round(p * 100) + '%';
    els.cv.setAttribute('aria-busy', String(on)); controls();
  }
  function lpiLabel() {
    const v = E.clampLpi(els.lpi.value); els.lpi.value = String(v);
    $('lpiVal').textContent = `${v} LPI`; $('lpiPx').textContent = `±${E.cellForLpi(v)} px`;
    els.lpi.setAttribute('aria-valuetext', T(`${v} LPI, sekitar ${E.cellForLpi(v)} piksel`, `${v} LPI, about ${E.cellForLpi(v)} pixels`));
  }
  lpiLabel();

  // ---------- result file (prepared ahead so the download starts right after the credit check) ----------
  let blobGen = 0;
  function prepareBlob() {
    if (S.blobUrl) { URL.revokeObjectURL(S.blobUrl); S.blobUrl = ''; }
    if (!S.B || S.s === 'original') return;
    const gen = ++blobGen, data = S.B;
    const c = document.createElement('canvas'); c.width = data.width; c.height = data.height;
    c.getContext('2d').putImageData(data, 0, 0);
    c.toBlob(async (b) => { if (gen !== blobGen || !b) return; const d = await dpiBlob(b, S.dpi); if (gen !== blobGen) return; S.blobUrl = URL.createObjectURL(d); S.blobFor = data; }, 'image/png');
  }

  // ---------- undo (one step, like before) ----------
  const snapshot = () => ({ base: S.base, B: S.B, w: S.w, s: S.s, m: S.m, ko: S.ko, L: E.createColorKnockoutState(S.L), lpi: els.lpi.value, angle: els.angle.value });
  const capture = () => { S.undo = snapshot(); };
  els.undo.onclick = () => {
    const u = S.undo; if (!u) return;
    S.job?.cancel(); S.undo = null;
    Object.assign(S, { base: u.base, B: u.B, w: u.w, s: u.s, m: u.m, ko: u.ko, L: u.L });
    els.lpi.value = u.lpi; els.angle.value = u.angle; lpiLabel();
    show(); prepareBlob();
    say(S.s === 'original' ? T('Undo selesai: kembali ke gambar asli.', 'Undone: back to the original image.') : T('Undo selesai: langkah sebelumnya dikembalikan.', 'Undone: the previous step was restored.'));
  };

  // ---------- resolution check (same rule as Cek Gambar) + upscale suggestion ----------
  function resUi() {
    const box = $('resBox'); if (!box) return;
    box.hidden = !S.k; if (!S.k) return;
    const v = Number($('resWidth').value), w = v > 0 ? Math.min(200, v) : 25;
    const dpi = dpiFor(S.k.width, w), level = dpi >= 250 ? 'ok' : dpi >= 150 ? 'warn' : 'bad';
    const sc = [2, 4, 8, 16].find((x) => x >= 300 / dpi) || 16;
    $('resItem').innerHTML = `<div class="ck-item ck-${level}"><span class="ck-ic">${icon(ISSUE_ICON[level], 'i i-sm')}</span><div class="ck-body"><b>${esc(issueTitle('dpi'))}</b><span>${issueText({ id: 'dpi', level, data: { dpi: Math.round(dpi) } })}</span></div></div>`
      + (level === 'ok' ? '' : `<p class="hint">${T(`Saran: upscale ${sc}× supaya mendekati 300 DPI sebelum dibuat raster.`, `Tip: upscale ${sc}× to get close to 300 DPI before making the raster.`)}</p><button class="btn btn-secondary btn-block" id="resUp">${icon('expand', 'i i-sm')}${T(`Upscale gambar ini · 1 kredit`, `Upscale this image · 1 credit`)}</button>`);
    const up = $('resUp');
    if (up) up.onclick = () => {
      els.cOrig.toBlob((b) => { if (!b) return; giveHandoff(new File([b], `${S.name}.png`, { type: 'image/png' })); location.hash = 'upscale'; }, 'image/png');
    };
  }
  $('resWidth').value = String(store.get('print_width_cm', 25));
  $('resWidth').addEventListener('change', () => { const v = Number($('resWidth').value); const w = v > 0 ? Math.min(200, v) : 25; $('resWidth').value = String(w); store.set('print_width_cm', w); resUi(); });

  // ---------- upload ----------
  function loadFile(f) {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(f.type)) { say(T('Format harus PNG, JPG, atau WebP.', 'The format must be PNG, JPG or WebP.'), 'error'); return; }
    S.job?.cancel();
    setBusy(true, T('Membaca gambar…', 'Reading image…'), 0.1);
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const r = E.prepareUpload(img, f.name || T('Gambar', 'Image'));
      if (r.error) { setBusy(false); say(r.error, 'error'); return; }
      const c = document.createElement('canvas'); c.width = r.plan.width; c.height = r.plan.height;
      const cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(r.image, 0, 0, r.plan.width, r.plan.height);
      const data = cx.getImageData(0, 0, c.width, c.height);
      Object.assign(S, {
        name: (f.name || 'image').replace(/\.[^.]+$/, '') || 'image', fileName: f.name || 'image',
        k: data, base: data, jpeg: /jpe?g/i.test(f.type), w: data, B: data, s: 'original', m: 'none', ko: 'none', undo: null, L: E.createColorKnockoutState(), z: 1, px: 0, py: 0, split: 50,
      });
      els.angle.value = '45';
      S.tone = bgTone(data); S.recipe = null; markRecipes();
      trackEvent('file_loaded', 'editor');
      $('fileInfo').textContent = r.fileInfo;
      setBusy(false); show(); layout(); prepareBlob();
      say(r.notice, r.noticeType);
    };
    img.onerror = () => { URL.revokeObjectURL(url); setBusy(false); say(T('Gambar tidak dapat dibaca.', 'The image could not be read.'), 'error'); };
    img.src = url;
  }
  els.file.onchange = () => { loadFile(els.file.files?.[0]); els.file.value = ''; };
  $('pickBtn').onclick = () => els.file.click();
  els.drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.file.click(); } };
  ['dragenter', 'dragover'].forEach((t) => els.cv.addEventListener(t, (e) => { e.preventDefault(); els.drop.classList.add('over'); }));
  els.cv.addEventListener('dragleave', () => els.drop.classList.remove('over'));
  els.cv.addEventListener('drop', (e) => { e.preventDefault(); els.drop.classList.remove('over'); loadFile(e.dataTransfer?.files?.[0]); });
  const onPaste = (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) loadFile(f); };
  document.addEventListener('paste', onPaste);

  // ---------- raster ----------
  async function runRaster(kind) {
    if (!S.k) { say(T('Upload gambar terlebih dahulu sebelum membuat raster.', 'Upload an image before making a raster.'), 'warn'); return false; }
    capture();
    const lpi = E.clampLpi(els.lpi.value), angle = E.normalizeLineAngle(els.angle.value);
    const label = kind === 'round' ? T('Raster bulat', 'Round raster') : T(`Raster garis ${String(angle).replace('.', ',')}°`, `Line raster ${angle}°`);
    setBusy(true, `Membuat ${label} ${lpi} LPI…`, 0);
    S.job = E.raster(S.base || S.k, { kind, lpi, angle, dots: S.dots, blackGarment: S.garment === 'black', onProgress: (p) => { els.busyBar.style.width = Math.round(p * 100) + '%'; els.busyText.textContent = `Membuat ${label} ${lpi} LPI… ${Math.round(p * 100)}%`; } });
    try {
      const out = await S.job.promise;
      Object.assign(S, { B: out, w: out, s: kind === 'round' ? 'raster_round' : 'raster_line', m: kind === 'round' ? 'raster_round' : 'raster_line', ko: 'none' });
      setBusy(false); show(); prepareBlob();
      say(T(`${label} selesai: ${lpi} LPI (sekitar ${S.job.cell} px). Pilih Knockout Hitam/Putih bila ingin membuang warna dari hasil raster.`, `${label} done: ${lpi} LPI (about ${S.job.cell} px). Choose Knockout Black/White to remove a colour from the raster.`));
      return true;
    } catch (e) {
      setBusy(false);
      if (e?.message !== 'cancelled') say(`${T('Raster gagal', 'Raster failed')}: ${e?.message || e}`, 'error');
      return false;
    }
  }
  els.rRound.onclick = () => { S.recipe = null; markRecipes(); runRaster('round'); };
  els.rLine.onclick = () => { S.recipe = null; markRecipes(); runRaster('line'); };

  // ---------- quick recipes ----------
  function markRecipes() {
    const rec = !S.k ? '' : S.tone === 'dark' ? 'hitam' : S.tone === 'light' ? 'putih' : '';
    host.querySelectorAll('[data-rcp]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.rcp === S.recipe));
      b.querySelector('.rcp-rec').hidden = b.dataset.rcp !== rec;
    });
    $('rcpHint').textContent = !S.k ? T('Unggah gambar, lalu pilih resep. Raster dan knockout dibuat otomatis.', 'Upload an image, then pick a recipe. The raster and knockout are made for you.')
      : S.tone === 'dark' ? T('Latar gelap terdeteksi: coba Kaos hitam.', 'Dark background detected: try Black shirt.')
      : S.tone === 'light' ? T('Latar terang terdeteksi: coba Kaos putih.', 'Light background detected: try White shirt.')
      : S.tone === 'clear' ? T('Latar sudah transparan. Pilih resep sesuai warna kaos.', 'The background is already transparent. Pick a recipe for the shirt colour.')
      : T('Pilih resep sesuai warna kaos.', 'Pick a recipe for the shirt colour.');
  }
  async function applyRecipe(id) {
    const r = RECIPES().find((x) => x.id === id); if (!r || !S.k || S.busy) return;
    const garment = r.garment || (S.tone === 'dark' ? 'black' : S.garment);
    S.garment = garment; radio($('garment'), garment); setBg(garment === 'black' ? 'black' : 'white');
    S.dots = 'keep'; store.set('raster_dots', 'keep'); dotsHint();
    els.lpi.value = String(r.lpi); els.angle.value = '45'; lpiLabel();
    S.recipe = id; markRecipes();
    if (!(await runRaster(r.kind))) return;
    const ko = r.ko === 'auto' ? (S.tone === 'dark' ? 'black' : S.tone === 'light' ? 'white' : 'none') : r.ko;
    if (ko !== 'none') applyKo(ko, true);
    trackEvent('recipe_' + id, 'editor');
    const koTxt = ko === 'black' ? T(' + knockout hitam', ' + black knockout') : ko === 'white' ? T(' + knockout putih', ' + white knockout') : '';
    say(T(`Resep ${r.name}: raster ${r.kind === 'round' ? 'bulat' : 'garis'} ${r.lpi} LPI${koTxt}. Kalau kurang pas, ubah di "Atur sendiri".`,
      `${r.name} recipe: ${r.kind === 'round' ? 'round' : 'line'} raster ${r.lpi} LPI${koTxt}. Fine-tune under "Manual" if needed.`));
  }
  host.querySelectorAll('[data-rcp]').forEach((b) => (b.onclick = () => applyRecipe(b.dataset.rcp)));
  markRecipes();
  els.lpi.oninput = lpiLabel;
  const dotsHint = () => {
    radio($('dots'), S.dots);
    $('dotsHint').textContent = S.dots === 'keep'
      ? T('Desain tetap ada di dalam titik; ruang di antara titik jadi transparan. Area penuh tetap penuh.', 'The design stays inside the dots; the space between them becomes transparent. Solid areas stay solid.')
      : T('Gaya klasik: titik hitam ditambahkan, lalu Knockout Hitam mengubah titik itu menjadi lubang.', 'Classic style: black dots are added, then Knockout Black turns them into holes.');
  };
  dotsHint();
  $('dots').addEventListener('click', (e) => {
    const b = e.target.closest('[role=radio]'); if (!b || b.disabled) return;
    S.dots = b.dataset.v === 'holes' ? 'holes' : 'keep'; store.set('raster_dots', S.dots); dotsHint();
    if (S.m === 'raster_round') runRaster('round');
  });
  $('garment').addEventListener('click', (e) => {
    const b = e.target.closest('[role=radio]'); if (!b || b.disabled) return;
    S.garment = b.dataset.v; radio($('garment'), S.garment);
    setBg(S.garment === 'black' ? 'black' : 'white');
  });

  // ---------- knockout ----------
  $('ko').addEventListener('click', (e) => {
    const b = e.target.closest('[role=radio]'); if (!b || b.disabled || !S.k) return;
    const v = b.dataset.v;
    S.recipe = null; markRecipes();
    S.L.sampling = null;
    if (v === 'color') { S.ko = 'color'; controls(); say(T('Pilih warna dan mode, lalu tekan Terapkan knockout warna.', 'Choose a colour and mode, then press Apply colour knockout.')); return; }
    applyKo(v);
  });
  function applyKo(v, quiet = false) {
    if (!quiet) capture();
    S.ko = v;
    S.s = v === 'none' ? (S.m !== 'none' ? S.m : 'original') : (S.m !== 'none' ? `${S.m}_knockout_${v}` : `knockout_${v}`);
    S.B = v === 'none' ? S.w : E.knockoutBW(S.w, v);
    show(); prepareBlob();
    const on = S.m !== 'none' ? T(' pada hasil raster', ' to the raster') : '';
    if (!quiet) say(v === 'black' ? T(`Knockout hitam diterapkan${on}: piksel hitam/netral dibuat transparan; warna lain tetap.`, `Black knockout applied${on}: black/neutral pixels are now transparent; other colours stay.`)
      : v === 'white' ? T(`Knockout putih diterapkan${on}: piksel putih/netral dibuat transparan; warna lain tetap.`, `White knockout applied${on}: white/neutral pixels are now transparent; other colours stay.`)
      : T(`Knockout dimatikan: ${S.m !== 'none' ? 'hasil raster dikembalikan tanpa knockout' : 'warna dan transparansi asli dikembalikan'}.`, `Knockout off: ${S.m !== 'none' ? 'raster restored without knockout' : 'original colours and transparency restored'}.`));
  }
  const setColor = (hex, clearSeed = true) => { const c = E.parseHexColor(hex); if (!c) return false; S.L.color = c.hex; if (clearSeed) S.L.seed = null; controls(); return true; };
  $('kcPick').oninput = () => setColor($('kcPick').value);
  $('kcHex').onchange = () => { if (!setColor($('kcHex').value)) { $('kcHex').value = S.L.color.toUpperCase(); say(T('Kode warna harus format HEX, misalnya #FF0000.', 'The colour code must be HEX, for example #FF0000.'), 'warn'); } };
  $('kcMode').addEventListener('click', (e) => { const b = e.target.closest('[role=radio]'); if (!b || b.disabled) return; S.L.mode = b.dataset.v === 'area' ? 'area' : 'global'; S.L.seed = null; S.L.sampling = null; controls(); });
  $('kcTol').oninput = () => { S.L.tolerance = Math.max(0, Math.min(100, Number($('kcTol').value) || 0)); $('kcTolVal').textContent = String(S.L.tolerance); };
  const startSampling = (kind) => { if (!S.k) return; S.L.sampling = S.L.sampling === kind ? null : kind; controls(); if (S.L.sampling) say(kind === 'area' ? T('Klik area target pada gambar.', 'Click the target area on the image.') : T('Klik warna yang ingin dibuat transparan pada gambar.', 'Click the colour you want to make transparent.'), 'warn'); };
  $('kcDrop').onclick = () => startSampling('color');
  $('kcArea').onclick = () => startSampling('area');
  function samplePoint(e) {
    e.preventDefault();
    const r = els.cRes.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < 0 || y < 0 || x >= r.width || y >= r.height) { say(T('Klik di dalam gambar.', 'Click inside the image.'), 'warn'); return; }
    const pt = { x: Math.min(S.k.width - 1, Math.floor((x / r.width) * S.k.width)), y: Math.min(S.k.height - 1, Math.floor((y / r.height) * S.k.height)) };
    const hit = E.sampleColor(S.B || S.w, pt);
    if (!hit) { say(T('Pilih piksel berwarna di dalam gambar; area transparan tidak dapat diambil.', 'Pick a coloured pixel inside the image; transparent areas cannot be picked.'), 'warn'); return; }
    if (S.L.sampling === 'color') setColor(hit.color.hex, false);
    if (S.L.mode === 'area' || S.L.sampling === 'area') S.L.seed = { ...hit.seed };
    S.L.sampling = null; controls();
    say(T(`Warna ${S.L.color.toUpperCase()} dipilih${S.L.mode === 'area' ? ' beserta titik area' : ''}.`, `Colour ${S.L.color.toUpperCase()} selected${S.L.mode === 'area' ? ' with its area point' : ''}.`));
  }
  $('kcApply').onclick = () => {
    if (!S.w) return;
    const L = E.createColorKnockoutState(S.L), target = E.parseHexColor(L.color);
    if (L.mode === 'area' && !L.seed) { say(T('Pilih area pada gambar sebelum menerapkan knockout warna.', 'Pick an area on the image before applying the colour knockout.'), 'warn'); return; }
    setBusy(true, T('Menerapkan knockout warna…', 'Applying colour knockout…'), 0.5);
    requestAnimationFrame(() => {
      try {
        const r = E.knockoutColor(S.w, { target, tolerance: L.tolerance, feather: 12, mode: L.mode, seed: L.seed });
        if (!r.changed) { setBusy(false); say(T('Tidak ada piksel yang cocok dengan warna dan toleransi tersebut.', 'No pixels match that colour and tolerance.'), 'warn'); return; }
        capture();
        S.B = r.data;
        S.s = S.m === 'raster_round' ? 'raster_round_knockout_color' : S.m === 'raster_line' ? 'raster_line_knockout_color' : 'knockout_color';
        setBusy(false); show(); prepareBlob();
        say(T(`Knockout warna ${L.color.toUpperCase()} diterapkan (${L.mode === 'area' ? 'area' : 'seluruh gambar'}) pada ${num(r.changed)} piksel.`, `Colour knockout ${L.color.toUpperCase()} applied (${L.mode === 'area' ? 'area' : 'whole image'}) to ${num(r.changed)} pixels.`));
      } catch (err) { setBusy(false); say(`${T('Knockout warna gagal', 'Colour knockout failed')}: ${err?.message || err}`, 'error'); }
    });
  };

  // ---------- reset ----------
  els.reset.onclick = () => {
    S.job?.cancel();
    if (S.blobUrl) URL.revokeObjectURL(S.blobUrl);
    Object.assign(S, { name: 'image', fileName: 'image', k: null, base: null, ck: null, w: null, B: null, s: 'original', m: 'none', ko: 'none', undo: null, L: E.createColorKnockoutState(), blobUrl: '', z: 1, px: 0, py: 0 });
    els.lpi.value = '50'; els.angle.value = '45'; lpiLabel();
    S.garment = 'white'; radio($('garment'), 'white'); setBg('checker');
    $('fileInfo').textContent = T('Belum ada gambar', 'No image yet');
    S.tone = ''; S.recipe = null; markRecipes();
    show(); say('');
  };

  // ---------- download: 2 credits, then history row ----------
  let downloading = false;
  els.dl.onclick = async () => {
    if (downloading || !S.B || S.s === 'original') return;
    if (!state.user) {
      say(T('Masuk atau daftar dulu untuk mengunduh. Hasilmu tetap di sini. Akun baru dapat 5 kredit gratis.', 'Sign in or sign up to download. Your work stays here. New accounts get 5 free credits.'), 'warn');
      authDialog('daftar', '', () => els.dl.click());
      return;
    }
    downloading = true; els.dl.disabled = true;
    try {
      const { data, error } = await db.rpc('consume_credit', { p_ref: uuid() });
      if (error) {
        if (/insufficient_credits/.test(error.message)) topupDialog(T('Kredit tidak cukup. Satu unduhan PNG memakai 2 kredit.', 'Not enough credits. One PNG download uses 2 credits.'));
        else if (/not_authenticated/.test(error.message)) { clearSession(); authDialog('masuk'); }
        else say(T('Gagal memotong kredit: ', 'Could not charge credits: ') + esc(tr(error.message)), 'error');
        return;
      }
      setCredits(data);
      if (!S.blobUrl || S.blobFor !== S.B) {
        await new Promise((res) => {
          const c = document.createElement('canvas'); c.width = S.B.width; c.height = S.B.height;
          c.getContext('2d').putImageData(S.B, 0, 0);
          c.toBlob(async (b) => { if (b) { S.blobUrl = URL.createObjectURL(await dpiBlob(b, S.dpi)); S.blobFor = S.B; } res(); }, 'image/png');
        });
      }
      const a = document.createElement('a');
      a.href = S.blobUrl; a.download = `${S.name}-${E.OPERATION_SLUG[S.s] || 'hasil'}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      toast(T(`PNG diunduh. Sisa ${data} kredit.`, `PNG downloaded. ${data} credits left.`));
      const { error: hErr } = await db.from('halftone_image_history').insert({
        user_id: state.user.id, username: state.profile?.username || 'Pengguna', wilayah_id: regionId(),
        file_name: String(S.fileName || S.name).slice(0, 255), operation: S.s,
        image_width: S.B.width, image_height: S.B.height, garment_color: S.garment,
      });
      if (hErr) say(T('PNG berhasil diunduh, tetapi riwayat gagal disimpan: ', 'PNG downloaded, but the history could not be saved: ') + esc(hErr.message), 'warn');
      else say(T('Unduhan tercatat di riwayat.', 'Download saved to your history.'));
      if (!$('tabHist').hidden) loadHist();
    } finally { downloading = false; controls(); }
  };

  // ---------- panel tabs + compact history ----------
  document.querySelectorAll('[data-ptab]').forEach((t) => (t.onclick = () => {
    document.querySelectorAll('[data-ptab]').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
    $('tabProps').hidden = t.dataset.ptab !== 'props'; $('tabHist').hidden = t.dataset.ptab !== 'hist';
    if (t.dataset.ptab === 'hist') loadHist();
  }));
  $('histRefresh').onclick = loadHist;
  async function loadHist() {
    const box = $('histList');
    if (!state.user) { box.innerHTML = `<div class="empty">${T('Masuk untuk melihat riwayat unduhanmu.', 'Sign in to see your download history.')}</div>`; return; }
    box.innerHTML = `<div class="empty">${T('Memuat…', 'Loading…')}</div>`;
    let q = db.from('halftone_image_history').select('id,file_name,operation,image_width,image_height,garment_color,created_at,username').order('created_at', { ascending: false }).limit(20);
    if (!isAdmin()) q = q.eq('user_id', state.user.id);
    const { data, error } = await q;
    if (error) { box.innerHTML = notice(esc(error.message), 'error'); return; }
    box.innerHTML = data?.length ? data.map((r) => `
      <div class="card" style="padding:8px 10px;display:flex;flex-direction:column;gap:2px">
        <b class="xs" style="overflow-wrap:anywhere">${esc(r.file_name || '-')}</b>
        <span class="xs muted">${esc(opLabel(r.operation))} · ${num(r.image_width)}×${num(r.image_height)} px</span>
        <span class="xs subtle">${esc(fmtDate(r.created_at, regionTz()))}${isAdmin() ? ' · ' + esc(r.username || '') : ''}</span>
      </div>`).join('') : `<div class="empty">${T('Belum ada unduhan.', 'No downloads yet.')}</div>`;
  }

  // keyboard: Ctrl+Z undo, 0 fit
  const onKey = (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); els.undo.click(); }
    else if (e.key === 'Escape' && S.L.sampling) { S.L.sampling = null; controls(); say(''); }
  };
  document.addEventListener('keydown', onKey);

  show();
  // image handed over from the Cek Gambar page
  const handed = takeHandoff();
  if (handed) loadFile(handed);

  signInHook = () => { controls(); if (!$('tabHist').hidden) loadHist(); };
  return () => {
    signInHook = null;
    S.job?.cancel(); ro.disconnect();
    document.removeEventListener('paste', onPaste); document.removeEventListener('keydown', onKey);
    if (S.blobUrl) URL.revokeObjectURL(S.blobUrl);
  };
}
