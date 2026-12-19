import{T as n,j as o,L as s,i as r,Q as c,R as d}from"./index-DuGxtnlb.js";function h(l){const e=n().filter(a=>a.live||o()),i=e.filter(a=>a.group==="cetak"),t=e.filter(a=>a.group==="ai");return l.innerHTML=`<div class="page"><div class="page-in tools-page">
    <div class="page-head"><div><h1>${s("Semua alat","All tools")}</h1>
      <p>${s("Coba gratis tanpa daftar. Bayar kredit saat unduh.","Try free without an account. Pay credits when you download.")}</p></div></div>
    <a class="tools-start" href="#cek" data-route="cek">${r("check")}<span><b>${s("Bingung mulai dari mana? Cek file dulu, gratis","Not sure where to start? Check your file first, free")}</b></span>${r("chev","i i-sm")}</a>
    <section class="tools-sec">
      <h2>${s("Siapkan file cetak","Prepare print files")}</h2>
      <div class="cards${i.length===4?" c4":""}">${i.map(c).join("")}</div>
    </section>
    ${t.length?`<section class="tools-sec">
      <h2>${s("Alat AI","AI tools")}</h2>
      ${t.map(a=>a.routes?d(a,o()):`<div class="cards">${c(a)}</div>`).join("")}
    </section>`:""}
  </div></div>`,()=>{}}export{h as mount};
