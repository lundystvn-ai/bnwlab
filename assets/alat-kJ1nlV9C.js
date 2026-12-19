import{T as l,j as n,L as s,i as t,Q as o}from"./index-gNd-Zrpv.js";function p(r){const i=l().filter(a=>a.live||n()),c=i.filter(a=>a.group==="cetak"),e=i.filter(a=>a.group==="ai");return r.innerHTML=`<div class="page"><div class="page-in tools-page">
    <div class="page-head"><div><h1>${s("Semua alat","All tools")}</h1>
      <p>${s("Coba gratis tanpa daftar. Bayar kredit saat unduh.","Try free without an account. Pay credits when you download.")}</p></div></div>
    <a class="tools-start" href="#cek" data-route="cek">${t("check")}<span><b>${s("Bingung mulai dari mana? Cek file dulu, gratis","Not sure where to start? Check your file first, free")}</b></span>${t("chev","i i-sm")}</a>
    <section class="tools-sec">
      <h2>${s("Siapkan file cetak","Prepare print files")}</h2>
      <div class="cards">${c.map(o).join("")}</div>
    </section>
    ${e.length?`<section class="tools-sec">
      <h2>${s("Alat AI","AI tools")}</h2>
      <div class="cards">${e.map(o).join("")}</div>
    </section>`:""}
  </div></div>`,()=>{}}export{p as mount};
