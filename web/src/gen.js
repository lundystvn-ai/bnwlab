// Buat Gambar AI: the customer describes a design and the AI draws it (Gemini, up to 4K).
// Credits are taken when the AI runs and given back automatically if it fails. The AI draws on flat
// green (or magenta when the design itself is green); that background is removed here, so the download
// is a transparent PNG ready for DTF.
import { invoke, db } from './supa.js';
import { $, esc, icon, notice, toast, uuid, confirmBox } from './util.js';
import { L } from './i18n.js';
import { cfg } from './config.js';
import { state, authDialog, topupDialog, setCredits, refreshCredits, regionId, isAdmin } from './session.js';
import { giveHandoff } from './handoff.js';
import { removeKey, opaqueBox } from './ai-key.js';

const MAX_PROMPT = 500;

// Kept outside the page so the work survives signing in or switching pages.
const G = {
  prompt: '', style: 'bebas', ratio: '1:1', bg: 'transparent', strength: 50,
  results: [], cur: -1, busy: false, preview: 'check', mock: false, mockFail: false, downloaded: true, msg: null,
};
let pageApi = null;

const STYLES = () => [
  ['bebas', L('Bebas', 'Free'), L('Ikuti deskripsi saja', 'Just follow the description')],
  ['kartun', L('Kartun', 'Cartoon'), L('Garis tebal, warna cerah', 'Bold lines, bright colours')],
  ['anime', 'Anime', L('Gaya anime / manga', 'Anime / manga style')],
  ['realistis', L('Realistis', 'Realistic'), L('Detail & bayangan halus', 'Detail & soft shading')],
  ['vintage', L('Vintage', 'Vintage'), L('Retro, warna kalem', 'Retro, muted colours')],
  ['vektor', L('Vektor flat', 'Flat vector'), L('Warna polos, siap SVG', 'Flat colours, SVG-ready')],
  ['lineart', L('Line art', 'Line art'), L('Garis hitam saja', 'Black lines only')],
  ['street', 'Streetwear', L('Tegas, tipografi kuat', 'Bold, strong type')],
];
const RATIOS = () => [['1:1', L('Kotak', 'Square')], ['3:4', L('Tegak', 'Portrait')], ['2:3', L('Tegak tinggi', 'Tall')], ['4:3', L('Melebar', 'Landscape')]];
const IDEAS = () => [
  L('Harimau mengaum dengan mahkota emas, tulisan "KING OF JUNGLE" di bawahnya', 'A roaring tiger with a gold crown, the words "KING OF JUNGLE" below'),
  L('Astronot duduk di bulan sambil memancing bintang', 'An astronaut sitting on the moon fishing for stars'),
  L('Logo kedai kopi bulat dengan biji kopi dan tulisan "NGOPI DULU"', 'A round coffee shop badge with coffee beans and the words "NGOPI DULU"'),
  L('Motor klasik dengan sayap api, gaya tato old school', 'A classic motorbike with flaming wings, old-school tattoo style'),
];

const loadBitmap = async (blob) => { try { return await createImageBitmap(blob); } catch { const u = URL.createObjectURL(blob); try { const im = new Image(); im.src = u; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); } } };
const fromB64 = async (mime, data) => (await fetch(`data:${mime};base64,${data}`)).blob();
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const blobOf = (c, type = 'image/png', q) => new Promise((res) => c.toBlob(res, type, q));
const toB64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('read')); r.readAsDataURL(blob); });

// Raw AI image → canvas with the key background removed.
async function keyed(v, strength) {
  const bmp = await loadBitmap(v.raw);
  const c = canvasOf(bmp.width, bmp.height);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0);
  if (v.chroma !== 'none') {
    const d = x.getImageData(0, 0, c.width, c.height);
    removeKey(d.data, c.width, c.height, v.chroma, { strength });
    x.putImageData(d, 0, 0);
  }
  return c;
}

// Admin dry run: a plain test card on the key colour instead of a paid AI image.
async function mockCard(text, ratio, chroma) {
  const [a, b] = ratio.split(':').map(Number);
  const w = 1024, h = Math.round(1024 * b / a);
  const c = canvasOf(w, h), x = c.getContext('2d');
  x.fillStyle = chroma === 'magenta' ? '#ff00ff' : chroma === 'none' ? '#f4efe6' : '#00ff00'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#1b1b1b'; x.beginPath(); x.arc(w / 2, h * 0.42, Math.min(w, h) * 0.22, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#e8402a'; x.beginPath(); x.arc(w / 2, h * 0.42, Math.min(w, h) * 0.13, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#1b1b1b'; x.font = 'bold 44px sans-serif'; x.textAlign = 'center';
  x.fillText('UJI COBA', w / 2, h * 0.78);
  x.font = '24px sans-serif'; x.fillText(text.slice(0, 48), w / 2, h * 0.86);
  return toB64(await blobOf(c));
}

export function onSignIn() { pageApi?.render(); return true; }

export function mount(host) {
  let alive = true, tick = 0, keyTimer = 0;
  const open = cfg.aiCreate.enabled || isAdmin();
  if (!open) {
    host.innerHTML = `<div class="page"><div class="page-in" style="max-width:760px">
      <div class="page-head"><div><h1>${L('Buat Gambar AI', 'AI Image')}</h1></div></div>
      ${notice(L('Fitur ini segera hadir. Sementara itu, coba Redraw AI untuk merapikan desain yang sudah ada.', 'This feature is coming soon. Meanwhile, try Redraw AI to clean up an existing design.'), 'warn')}
      <p class="row"><a class="btn btn-secondary" href="#ai" data-route="ai">Redraw AI</a><a class="btn btn-quiet" href="#cek" data-route="cek">${L('Cek Gambar', 'Image Checker')}</a></p>
    </div></div>`;
    return () => {};
  }

  host.innerHTML = `
  <div class="ws">
      <section class="ws-view vec-view">
        <div class="vec-bar" id="gBar" hidden>
          <span class="xs muted" id="gInfo"></span><span class="grow"></span>
          <div class="seg vec-bgs" role="radiogroup" aria-label="${L('Latar pratinjau', 'Preview background')}" id="gBgs">
            <button role="radio" data-b="check">${L('Transparan', 'Transparent')}</button><button role="radio" data-b="white">${L('Putih', 'White')}</button><button role="radio" data-b="dark">${L('Gelap', 'Dark')}</button>
          </div>
        </div>
        <div class="gen-view">
        <div class="gen-empty" id="gEmpty">
          <span class="big">${icon('spark')}</span>
          <strong>${L('Tulis gambar yang Anda mau, AI yang menggambar', 'Describe the image you want, the AI draws it')}</strong>
          <span class="muted small">${L('Hasilnya PNG tanpa latar, langsung siap untuk DTF.', 'You get a PNG without a background, ready for DTF.')}</span>
          <div class="gen-ideas"><span class="xs muted">${L('Contoh ide (klik untuk memakai):', 'Example ideas (click to use):')}</span>
            ${IDEAS().map((t, i) => `<button type="button" class="gen-idea" data-idea="${i}">${esc(t)}</button>`).join('')}</div>
        </div>
        <div class="vec-stage ai-stage" id="gStage" hidden>
          <div class="ai-sheet bg-check" id="gSheet"><canvas id="gCanvas"></canvas></div>
        </div>
        <div class="chk-busy" id="gBusy" hidden><span class="spin"></span><span id="gBusyText"></span></div>
        </div>
        <div class="ai-versions" id="gVersions" hidden></div>
      </section>
      <aside class="ws-side vec-side" aria-label="${L('Pengaturan', 'Settings')}">
        <div class="ws-head"><h1>${L('Buat Gambar AI', 'AI Image')} <span class="badge b-accent">Beta</span></h1>
          <p>${L('Jelaskan desainnya, pilih gaya, lalu AI membuat gambar resolusi tinggi dengan latar transparan. Kredit terpakai saat AI bekerja; kalau gagal, kredit kembali.', 'Describe the design, pick a style, and the AI makes a high-resolution image with a transparent background. Credits are used when the AI runs; if it fails, they come back.')}</p></div>
        ${!cfg.aiCreate.enabled ? notice(L('Hanya admin yang melihat halaman ini. Pelanggan belum bisa membukanya sampai fitur dibuka di Admin → Redraw AI.', 'Only admins can see this page. Customers cannot open it until it is turned on in Admin → Redraw AI.'), 'warn') : ''}
        <div class="stack" id="gSide"></div>
      </aside>
  </div>`;

  const say = (m, t = 'ok') => { G.msg = m ? [m, t] : null; const el = $('gMsg'); if (el) el.innerHTML = m ? notice(m, t) : ''; };
  const busy = (text) => { const b = $('gBusy'); if (!b) return; b.hidden = !text; $('gBusyText').textContent = text || ''; };
  const cur = () => G.results[G.cur] || null;
  const cost = () => cfg.aiCreate.cost;

  // ---------- side panel ----------
  function side() {
    const v = cur();
    const afterHtml = v ? `<div class="ai-after stack">
        <div class="vec-field"><div class="row"><label for="gStrength">${L('Pembersihan latar', 'Background cleanup')}</label><span class="grow"></span><output class="val">${G.strength}%</output></div>
          <input type="range" id="gStrength" min="0" max="100" step="5" value="${G.strength}"${v.chroma === 'none' ? ' disabled' : ''}>
          <p class="hint">${L('Naikkan kalau masih ada sisa warna latar di tepi; turunkan kalau bagian desain ikut hilang.', 'Raise it if background colour is left on the edges; lower it if parts of the design disappear.')}</p></div>
        <button class="btn btn-primary btn-lg btn-block" id="gDl">${icon('download', 'i i-sm')}${L('Unduh PNG', 'Download PNG')} <span class="cost">· ${L('gratis', 'free')}</span></button>
        <label class="row xs muted" style="gap:8px"><input type="checkbox" id="gTrim" checked${v.chroma === 'none' ? ' disabled' : ''}> ${L('Potong ruang kosong di sekeliling desain', 'Trim empty space around the design')}</label>
        <div class="ai-next"><span class="xs muted">${L('Lanjutkan ke:', 'Continue in:')}</span>
          ${cfg.aiTexture.enabled || isAdmin() ? `<button class="btn btn-secondary btn-sm" data-next="tekstur">${icon('shirt', 'i i-sm')}${L('Efek tekstur', 'Texture effects')}</button>` : ''}<button class="btn btn-secondary btn-sm" data-next="ai">${L('Perbaiki desain', 'Fix a design')}</button><button class="btn btn-secondary btn-sm" data-next="vektor">${L('Vektor', 'Vector')}</button><button class="btn btn-secondary btn-sm" data-next="gangsheet">Gangsheet</button><button class="btn btn-secondary btn-sm" data-next="editor">Halftone</button></div>
      </div>
      <h2 class="ai-again">${L('Buat gambar lain', 'Make another image')}</h2>` : '';
    $('gSide').innerHTML = `
      <div id="gMsg" aria-live="polite">${G.msg ? notice(G.msg[0], G.msg[1]) : ''}</div>
      ${afterHtml}
      <div class="vec-field"><label for="gPrompt">${L('Gambar apa yang Anda mau?', 'What should the image show?')}</label>
        <div class="ai-note"><textarea class="ai-note-in gen-prompt" id="gPrompt" rows="4" maxlength="${MAX_PROMPT}" autocomplete="off" placeholder="${esc(L('Contoh: kucing oren pakai kacamata hitam naik skateboard, tulisan "CHILL" di atasnya', 'Example: an orange cat in sunglasses riding a skateboard, the word "CHILL" above it'))}">${esc(G.prompt)}</textarea><span class="xs subtle" id="gPromptN">${G.prompt.length}/${MAX_PROMPT}</span></div>
        <p class="hint">${L('Sebutkan objek, warna, dan suasananya. Kalau ada tulisan, tulis persis di dalam tanda kutip.', 'Mention the subject, colours and mood. For lettering, write it exactly inside quotes.')}</p></div>
      <div class="vec-field"><label>${L('Gaya', 'Style')}</label>
        <div class="gen-styles" role="radiogroup" aria-label="${L('Gaya', 'Style')}">${STYLES().map(([id, name, hint]) => `
          <button class="ai-style" role="radio" data-style="${id}" aria-checked="${G.style === id}"><b>${esc(name)}</b><span class="xs muted">${esc(hint)}</span></button>`).join('')}</div></div>
      <div class="vec-field"><label>${L('Bentuk gambar', 'Shape')}</label>
        <div class="seg" role="radiogroup" id="gRatio">${RATIOS().map(([r, name]) => `<button role="radio" data-r="${r}" aria-checked="${G.ratio === r}">${esc(name)}</button>`).join('')}</div>
        <p class="hint">${L('Kotak cocok untuk logo & desain dada, tegak untuk desain punggung.', 'Square suits logos & chest prints, portrait suits back prints.')}</p></div>
      <div class="vec-field"><label for="gBgSel">${L('Latar hasil', 'Result background')}</label>
        <select class="sel vec-sel" id="gBgSel"><option value="transparent"${G.bg === 'transparent' ? ' selected' : ''}>${L('Tanpa latar (PNG transparan, untuk DTF)', 'No background (transparent PNG, for DTF)')}</option><option value="keep"${G.bg === 'keep' ? ' selected' : ''}>${L('Dengan latar / pemandangan', 'With a background / scene')}</option></select></div>
      ${isAdmin() ? `<div class="stack" style="gap:4px"><label class="row xs muted" style="gap:8px"><input type="checkbox" id="gMock"${G.mock ? ' checked' : ''}> ${L('Uji coba tanpa AI (admin): alur kredit sungguhan, gambar contoh dikembalikan.', 'Dry run without AI (admin): real credit flow, a sample card comes back.')}</label>
        <label class="row xs muted" style="gap:8px"${G.mock ? '' : ' hidden'}><input type="checkbox" id="gMockFail"${G.mockFail ? ' checked' : ''}> ${L('Simulasikan AI gagal (cek kredit kembali)', 'Simulate an AI failure (check the refund)')}</label></div>` : ''}
<p class="hint" style="margin:0">${L('Resolusi tinggi (target 4K, ±4096 px). Setiap klik membuat gambar baru yang berbeda. Jangan minta logo merek atau karakter milik orang lain; pastikan Anda berhak mencetak hasilnya. Hasil hanya disimpan selama halaman ini terbuka.', 'High resolution (aiming for 4K, ±4096 px). Every click makes a new, different image. Do not ask for brand logos or characters owned by others; make sure you have the right to print the result. Results are kept only while this page is open.')}</p>
      <div class="${v ? '' : 'go-bar'}"><button class="btn ${v ? 'btn-secondary' : 'btn-primary btn-lg'} btn-block" id="gGo"${G.busy || G.prompt.trim().length < 5 ? ' disabled' : ''}>${icon('spark', 'i i-sm')}${v ? L('Buat lagi', 'Make another') : L('Buat gambar', 'Make image')} <span class="cost">· ${cost()} ${L('kredit', 'credits')}</span></button></div>`;
    bind();
  }

  function bind() {
    const p = $('gPrompt');
    p.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } };
    p.oninput = () => { G.prompt = p.value.slice(0, MAX_PROMPT); $('gPromptN').textContent = `${G.prompt.length}/${MAX_PROMPT}`; $('gGo').disabled = G.busy || G.prompt.trim().length < 5; };
    $('gSide').querySelectorAll('[data-style]').forEach((b) => (b.onclick = () => { G.style = b.dataset.style; side(); }));
    $('gRatio').onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; G.ratio = b.dataset.r; side(); };
    $('gBgSel').onchange = () => { G.bg = $('gBgSel').value; };
    if ($('gMock')) $('gMock').onchange = () => { G.mock = $('gMock').checked; side(); };
    if ($('gMockFail')) $('gMockFail').onchange = () => { G.mockFail = $('gMockFail').checked; };
    $('gGo').onclick = run;
    if (!cur()) return;
    $('gStrength').oninput = () => {
      G.strength = Number($('gStrength').value);
      $('gStrength').previousElementSibling.querySelector('output').textContent = G.strength + '%';
      clearTimeout(keyTimer); keyTimer = setTimeout(async () => { const v = cur(); if (!v) return; v.canvas = await keyed(v, G.strength); v.strength = G.strength; draw(); }, 180);
    };
    $('gDl').onclick = download;
    $('gSide').querySelectorAll('[data-next]').forEach((b) => (b.onclick = () => handOff(b.dataset.next)));
  }

  // ---------- preview ----------
  function draw() {
    const v = cur();
    $('gEmpty').hidden = !!v || G.busy; $('gStage').hidden = !v; $('gBar').hidden = !v;
    const vs = $('gVersions');
    vs.hidden = G.results.length < 2;
    vs.innerHTML = G.results.map((t, i) => `<button class="ai-ver" data-i="${i}" aria-pressed="${i === G.cur}" title="${esc(t.prompt)}"><img src="${t.thumb}" alt=""><span class="xs">${esc(L(`Hasil ${i + 1}`, `Result ${i + 1}`))}</span></button>`).join('');
    vs.querySelectorAll('[data-i]').forEach((b) => (b.onclick = async () => { const i = Number(b.dataset.i); if (i === G.cur) return; const prev = cur(); if (prev) prev.canvas = null; G.cur = i; const t = cur(); if (!t.canvas || t.strength !== G.strength) { t.canvas = await keyed(t, G.strength); t.strength = G.strength; } draw(); side(); }));
    if (!v || !v.canvas) return;
    $('gInfo').textContent = `${v.w || v.canvas.width}×${v.h || v.canvas.height} px · ${v.cost} ${L('kredit', 'credits')}`;
    const sheet = $('gSheet');
    sheet.className = 'ai-sheet bg-' + (v.chroma === 'none' ? 'white' : G.preview);
    const c = $('gCanvas'), stage = $('gStage');
    const fit = Math.min((stage.clientWidth - 48) / v.canvas.width, (stage.clientHeight - 48) / v.canvas.height, 8);
    const dw = Math.max(1, Math.round(v.canvas.width * fit)), dh = Math.max(1, Math.round(v.canvas.height * fit));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(dw * dpr); c.height = Math.round(dh * dpr);
    sheet.style.width = dw + 'px'; sheet.style.height = dh + 'px';
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.clearRect(0, 0, c.width, c.height); x.drawImage(v.canvas, 0, 0, c.width, c.height);
    $('gBgs').hidden = v.chroma === 'none';
    $('gBgs').querySelectorAll('[data-b]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.b === G.preview)));
  }
  $('gBgs').onclick = (e) => { const b = e.target.closest('[data-b]'); if (!b) return; G.preview = b.dataset.b; draw(); };
  host.querySelectorAll('[data-idea]').forEach((b) => (b.onclick = () => { G.prompt = IDEAS()[Number(b.dataset.idea)]; side(); $('gPrompt')?.focus(); }));

  // ---------- the AI call ----------
  async function run() {
    if (G.busy) return;
    const text = G.prompt.replace(/\s+/g, ' ').trim().slice(0, MAX_PROMPT);
    if (text.length < 5) { say(L('Tulis dulu gambar yang diinginkan (minimal 5 huruf).', 'Describe the image first (at least 5 characters).'), 'warn'); return; }
    if (!state.user) { say(L('Daftar atau masuk dulu untuk memakai AI.', 'Sign up or sign in to use the AI.'), 'warn'); authDialog('daftar', '', () => run()); return; }
    if (state.credits < cost()) { topupDialog(L(`Kredit tidak cukup. Buat Gambar AI memakai ${cost()} kredit.`, `Not enough credits. An AI image uses ${cost()} credits.`)); return; }
    if (G.results.length && !G.downloaded && !(await confirmBox({ title: L('Buat gambar baru?', 'Make a new image?'), body: L('Hasil sebelumnya tetap ada di daftar bawah selama halaman ini terbuka, tapi belum diunduh.', 'The previous result stays in the list below while this page is open, but it has not been downloaded.'), okLabel: L('Buat', 'Make') }))) return;

    G.busy = true; say(''); side(); draw();
    const started = Date.now();
    const label = () => L(`AI sedang menggambar… ${Math.round((Date.now() - started) / 1000)} dtk (biasanya 20–90 dtk)`, `The AI is drawing… ${Math.round((Date.now() - started) / 1000)} s (usually 20–90 s)`);
    busy(label()); tick = setInterval(() => { if (alive) busy(label()); }, 1000);
    const mock = G.mock && isAdmin();
    try {
      const id = uuid();
      const guessChroma = G.bg === 'keep' ? 'none' : 'green';
      const r = await invoke('ai-redraw', {
        action: 'create', id, prompt: text, style: G.style, ratio: G.ratio, background: G.bg,
        mock: mock || undefined, mock_fail: mock && G.mockFail ? true : undefined,
        mock_image: mock && !G.mockFail ? await mockCard(text, G.ratio, guessChroma) : undefined,
      });
      setCredits(r.balance);
      const raw = await fromB64(r.mime || 'image/png', r.image);
      // A dry-run card is always drawn on green (or plain), whatever the server picked.
      const v = { id, raw, chroma: mock ? guessChroma : (r.chroma || 'green'), w: r.w, h: r.h, cost: r.cost, prompt: text, strength: G.strength };
      v.canvas = await keyed(v, G.strength);
      const t = canvasOf(96, Math.max(1, Math.round(96 * v.canvas.height / v.canvas.width))); t.getContext('2d').drawImage(v.canvas, 0, 0, t.width, t.height);
      v.thumb = t.toDataURL('image/png');
      const prev = cur(); if (prev) prev.canvas = null;   // keep memory low: only the shown result stays decoded
      G.results.push(v); G.cur = G.results.length - 1; G.downloaded = false;
      toast(L(`Selesai. ${r.cost} kredit terpakai, sisa ${r.balance}.`, `Done. ${r.cost} credits used, ${r.balance} left.`));
      db.from('halftone_image_history').insert({
        user_id: state.user.id, username: state.profile?.username || 'Pengguna', wilayah_id: regionId(),
        file_name: 'gambar-ai.png', operation: 'ai_create', image_width: v.canvas.width, image_height: v.canvas.height, garment_color: 'white',
      }).then(() => {}, () => {});
    } catch (e) {
      const m = String(e.message || e);
      refreshCredits();
      if (/insufficient_credits/.test(m)) topupDialog(L(`Kredit tidak cukup. Buat Gambar AI memakai ${cost()} kredit.`, `Not enough credits. An AI image uses ${cost()} credits.`));
      else say(esc(m), 'error');
    } finally {
      clearInterval(tick); G.busy = false;
      if (alive && host.isConnected) { busy(''); draw(); side(); } else pageApi?.refresh?.();
    }
  }

  // ---------- output ----------
  async function finalCanvas() {
    const v = cur(); if (!v) return null;
    if (!$('gTrim')?.checked || v.chroma === 'none') return v.canvas;
    const x = v.canvas.getContext('2d', { willReadFrequently: true });
    const box = opaqueBox(x.getImageData(0, 0, v.canvas.width, v.canvas.height).data, v.canvas.width, v.canvas.height);
    if (!box) return v.canvas;
    const pad = Math.round(Math.max(box.w, box.h) * 0.01);
    const bx = Math.max(0, box.x - pad), by = Math.max(0, box.y - pad);
    const c = canvasOf(Math.min(v.canvas.width - bx, box.w + pad * 2), Math.min(v.canvas.height - by, box.h + pad * 2));
    c.getContext('2d').drawImage(v.canvas, bx, by, c.width, c.height, 0, 0, c.width, c.height);
    return c;
  }
  async function pngFile() {
    const c = await finalCanvas(); if (!c) return null;
    let blob = await blobOf(c, 'image/png');
    try { const { setPngDpi } = await import('./engine.js'); blob = new Blob([setPngDpi(await blob.arrayBuffer(), 300)], { type: 'image/png' }); } catch { /* keep without DPI */ }
    const slug = (cur()?.prompt || 'gambar').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'gambar';
    return new File([blob], `${slug}-ai.png`, { type: 'image/png' });
  }
  async function download() {
    const f = await pngFile(); if (!f) return;
    const url = URL.createObjectURL(f);
    const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    G.downloaded = true;
    toast(L(`${f.name} diunduh (300 dpi).`, `${f.name} downloaded (300 dpi).`));
  }
  async function handOff(route) {
    const f = await pngFile(); if (!f) return;
    giveHandoff(f); G.downloaded = true; location.hash = route;
  }

  const onUnload = (e) => { if (G.results.length && !G.downloaded) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', onUnload);
  const ro = new ResizeObserver(() => { if (alive && host.isConnected) draw(); });
  ro.observe($('gStage'));

  // Price from the server (in case it changed).
  invoke('ai-redraw', { action: 'info' }).then((r) => { if (r?.create?.cost) { cfg.aiCreate.cost = r.create.cost; if (alive) side(); } }).catch(() => {});

  pageApi = { render: () => { if (alive) side(); }, refresh: () => { if (alive) { busy(''); draw(); side(); } } };
  (async () => { const v = cur(); if (v && !v.canvas) { v.canvas = await keyed(v, G.strength); v.strength = G.strength; } if (alive) { draw(); side(); } })();
  side(); draw();
  if (G.busy) busy(L('AI sedang menggambar…', 'The AI is drawing…'));
  return () => { alive = false; pageApi = null; clearInterval(tick); clearTimeout(keyTimer); ro.disconnect(); window.removeEventListener('beforeunload', onUnload); };
}
