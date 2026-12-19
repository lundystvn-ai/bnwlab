import{I as w,L as a,G as I,H as g,j as h,i as p,J as k,$ as e,K as S,a as m,b as y,e as t,n as c,d as f,l as v,v as M}from"./index-DhIlFz5d.js";const T={pembayaran:"Pembayaran & kredit",upscale:"Upscale",editor:"Knockout & Raster",akun:"Akun & login",lainnya:"Lainnya"},L={baru:["Terkirim","b-warning"],diproses:["Sedang dicek","b-accent"],selesai:["Selesai","b-success"]},_={pembayaran:"Payments & credits",upscale:"Upscale",editor:"Knockout & Raster",akun:"Account & sign-in",lainnya:"Other"},x={baru:"Sent",diproses:"In progress",selesai:"Resolved"},$=n=>(M==="en"?_[n]:T[n])||n,A=n=>{const r=L[n]||[n,""];return M==="en"?[x[n]||n,r[1]]:r};function C(n){let r=!0;n.innerHTML=`
  <div class="page"><div class="page-in" style="max-width:1040px">
    <div class="page-head"><div><h1>${a("Bantuan","Help")}</h1><p>${a("Cari jawabannya di pertanyaan umum, tanya Asisten BNW, atau kirim pesan ke admin. Balasan admin muncul di halaman ini.","Find the answer in the FAQ, ask the BNW Assistant, or send the admin a message. Admin replies appear on this page.")}</p></div></div>
    <section class="card stack help-faq">
      <h2 style="margin:0">${a("Pertanyaan umum","FAQ")}</h2>
      <div class="faq">${I()}</div>
    </section>
    <div class="support">
      <div class="stack">
        <section class="card stack">
          <h2 style="margin:0">${a("Hubungi cepat","Quick contact")}</h2>
          ${g.bot.enabled||h()?`<button class="btn btn-primary btn-lg btn-block" id="spBot">${p("chat","i i-sm")}${a("Tanya Asisten BNW (langsung dijawab)","Ask the BNW Assistant (instant answer)")}</button>`:""}
          <a class="btn ${g.bot.enabled||h()?"btn-secondary":"btn-primary"} btn-lg btn-block" href="${w}" target="_blank" rel="noopener">${p("chat","i i-sm")}${a("Chat admin via Instagram","Chat with the admin on Instagram")}</a>
          <p class="xs muted" style="margin:0;text-align:center">${a(`DM ke @${k}. Sebutkan email akunmu supaya cepat dibantu.`,`DM @${k}. Include your account email so we can help faster.`)}</p>
        </section>
        <section class="card stack">
          <h2 style="margin:0">${a("Masalah yang sering terjadi","Common problems")}</h2>
          <ul class="help-list">
            ${a(`<li><b>Sudah bayar, kredit belum masuk.</b> Pastikan sudah menekan "Saya sudah bayar". Kredit masuk setelah admin mengecek pembayaran. Statusnya bisa dilihat di halaman <a href="#kredit">Kredit</a>.</li>
            <li><b>Upscale gagal.</b> Kredit dikembalikan otomatis. Coba lagi, atau pilih skala yang lebih kecil.</li>
            <li><b>Lupa password.</b> Di jendela Masuk, klik "Lupa password?" lalu masukkan kode dari email.</li>
            <li><b>Hasil raster kurang pas.</b> Coba ubah Detail raster (LPI) dan pratinjau kaos hitam/putih sebelum mengunduh.</li>`,`<li><b>I paid but got no credits.</b> Make sure you pressed "I have paid". Credits are added once the admin has checked the payment. See the status on the <a href="#kredit">Credits</a> page.</li>
            <li><b>Upscale failed.</b> Credits are refunded automatically. Try again, or choose a smaller scale.</li>
            <li><b>Forgot password.</b> In the sign-in window, click "Forgot password?" and enter the code from the email.</li>
            <li><b>The raster doesn't look right.</b> Try another Raster detail (LPI) and preview on a black/white shirt before downloading.</li>`)}
          </ul>
        </section>
      </div>
      <div class="stack">
        <section class="card stack" id="spFormBox"></section>
        <section class="stack" id="spMine"></section>
      </div>
    </div>
  </div></div>`,e("spBot")&&(e("spBot").onclick=()=>S());const u=e("spFormBox");if(!m.user)return u.innerHTML=`<h2 style="margin:0">${a("Kirim pesan ke admin","Message the admin")}</h2><p class="small muted" style="margin:0">${a("Masuk dulu supaya admin bisa melihat akun, kredit, dan pembayaranmu.","Sign in first so the admin can see your account, credits and payments.")}</p>
      <div class="row"><button class="btn btn-primary btn-lg" id="spLogin">${a("Masuk","Sign in")}</button><button class="btn btn-secondary btn-lg" id="spSignup">${a("Daftar","Sign up")}</button></div>`,e("spLogin").onclick=()=>y("masuk","",()=>{location.hash="support"}),e("spSignup").onclick=()=>y("daftar","",()=>{location.hash="support"}),()=>{r=!1};u.innerHTML=`
    <h2 style="margin:0">${a("Kirim pesan ke admin","Message the admin")}</h2>
    <form id="spForm" class="form">
      <div class="field"><label for="spTopic">${a("Topik","Topic")}</label><select id="spTopic">${Object.keys(T).map(i=>`<option value="${i}">${t($(i))}</option>`).join("")}</select></div>
      <div class="field"><label for="spMsg">${a("Pesan","Message")}</label><textarea id="spMsg" class="plain" rows="5" minlength="5" maxlength="2000" required placeholder="${a("Ceritakan kendalanya. Untuk pembayaran, sebutkan nominal dan kodenya.","Describe the problem. For payments, include the amount and code.")}"></textarea></div>
      <div class="field"><label for="spIg">${a("Username Instagram","Instagram username")} <span class="muted">${a("(opsional, kalau ingin dihubungi lewat DM)","(optional, if you want us to DM you)")}</span></label><input id="spIg" maxlength="31" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="@username"></div>
      <div id="spNotice" aria-live="polite"></div>
      <button class="btn btn-primary btn-lg" type="submit" id="spSend">${p("chat","i i-sm")}${a("Kirim pesan","Send message")}</button>
    </form>`,e("spForm").onsubmit=async i=>{i.preventDefault();const d=e("spMsg").value.trim(),l=e("spIg").value.trim().replace(/^@/,"");if(d.length<5){e("spNotice").innerHTML=c(a("Pesan terlalu pendek.","The message is too short."),"error");return}if(l&&!/^[A-Za-z0-9._]{1,30}$/.test(l)){e("spNotice").innerHTML=c(a("Username Instagram tidak valid.","Invalid Instagram username."),"error");return}const s=e("spSend");s.disabled=!0;const{error:o}=await f.from("support_tickets").insert({user_id:m.user.id,topik:e("spTopic").value,pesan:d,instagram:l||null});if(s.disabled=!1,o){e("spNotice").innerHTML=c(/too_many_tickets/.test(o.message)?a("Kamu sudah mengirim 5 pesan dalam 24 jam. Tunggu balasan admin dulu, atau DM kami di Instagram.","You have sent 5 messages in 24 hours. Please wait for a reply, or DM us on Instagram."):a("Pesan gagal dikirim: ","Could not send the message: ")+t(o.message),"error");return}e("spMsg").value="",e("spNotice").innerHTML=c(a("Pesan terkirim. Admin akan membalas di halaman ini.","Message sent. The admin will reply on this page."),"ok"),b()};async function b(){const i=e("spMine");if(!i)return;const{data:d,error:l}=await f.from("support_tickets").select("id,topik,pesan,status,balasan,dibalas_at,created_at").eq("user_id",m.user.id).order("created_at",{ascending:!1}).limit(50);if(r){if(l){i.innerHTML=c(t(l.message),"error");return}if(!d?.length){i.innerHTML="";return}i.innerHTML=`<h2 style="margin:4px 0 0">${a("Pesan saya","My messages")}</h2>`+d.map(s=>{const o=A(s.status);return`<article class="ticket">
        <div class="row"><b class="small">${t($(s.topik))}</b><span class="badge ${o[1]}">${o[0]}</span><span class="grow"></span><span class="xs subtle">${t(v(s.created_at))}</span></div>
        <div class="msg">${t(s.pesan)}</div>
        ${s.balasan?`<div class="reply"><div class="xs subtle" style="margin-bottom:4px">${a("Balasan admin","Admin reply")} · ${t(v(s.dibalas_at||s.created_at))}</div>${t(s.balasan)}</div>`:""}
      </article>`}).join("")}}return b(),()=>{r=!1}}export{L as TICKET_STATUS,T as TOPICS,C as mount};
