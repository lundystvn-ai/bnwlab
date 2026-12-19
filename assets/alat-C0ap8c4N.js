import{T as l,j as d,L as a,i,M as r}from"./index-CuOjw2HV.js";function c(o){const s=l().filter(e=>e.live||d()),n=s.filter(e=>e.group==="cetak"),t=s.filter(e=>e.group==="ai");return o.innerHTML=`<div class="page"><div class="page-in tools-page">
    <div class="page-head"><div><h1>${a("Semua alat","All tools")}</h1>
      <p>${a("Semua alat bisa dicoba tanpa daftar. Kredit baru terpakai saat mengunduh hasil atau saat AI bekerja.","Every tool can be tried without an account. Credits are only used when you download a result or when the AI runs.")}</p></div></div>
    <a class="tools-start" href="#cek" data-route="cek">${i("check")}<span><b>${a("Belum tahu mulai dari mana?","Not sure where to start?")}</b>${a("Unggah desain ke Cek Gambar dulu: gratis, dan langsung terlihat apa yang perlu diperbaiki.","Upload your design to the Image Checker first: it is free and shows what needs fixing.")}</span>${i("chev","i i-sm")}</a>
    <section class="tools-sec">
      <h2>${a("Siapkan file cetak","Prepare print files")}</h2>
      <p class="sub">${a("Rapikan, raster, ubah jadi vektor, dan susun file sebelum masuk RIP.","Clean up, raster, vectorise and arrange files before they go to the RIP.")}</p>
      <div class="cards">${n.map(r).join("")}</div>
    </section>
    ${t.length?`<section class="tools-sec">
      <h2>${a("Alat AI","AI tools")}</h2>
      <p class="sub">${a("AI menggambar ulang, memberi tekstur, atau membuat desain baru. Kredit kembali otomatis kalau AI gagal.","The AI redraws, adds texture or creates a new design. Credits come back automatically if the AI fails.")}</p>
      <div class="cards">${t.map(r).join("")}</div>
    </section>`:""}
  </div></div>`,()=>{}}export{c as mount};
