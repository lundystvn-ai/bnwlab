import{T as n,j as t,L as s,i as o,Q as r,R as d}from"./index-DSf6oNq5.js";function p(c){const i=n().filter(a=>a.live||t()),l=i.filter(a=>a.group==="cetak"),e=i.filter(a=>a.group==="ai");return c.innerHTML=`<div class="page"><div class="page-in tools-page">
    <div class="page-head"><div><h1>${s("Semua alat","All tools")}</h1>
      <p>${s("Coba gratis tanpa daftar. Bayar kredit saat unduh.","Try free without an account. Pay credits when you download.")}</p></div></div>
    <a class="tools-start" href="#cek" data-route="cek">${o("check")}<span><b>${s("Bingung mulai dari mana? Cek file dulu, gratis","Not sure where to start? Check your file first, free")}</b></span>${o("chev","i i-sm")}</a>
    <section class="tools-sec">
      <h2>${s("Siapkan file cetak","Prepare print files")}</h2>
      <div class="cards">${l.map(r).join("")}</div>
    </section>
    ${e.length?`<section class="tools-sec">
      <h2>${s("Alat AI","AI tools")}</h2>
      ${e.map(a=>a.routes?d(a,t()):`<div class="cards">${r(a)}</div>`).join("")}
    </section>`:""}
  </div></div>`,()=>{}}export{p as mount};
