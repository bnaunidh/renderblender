/* The one navigation bar for the light site pages. Needs rb-store.js first.
   Put <nav class="rbnav" data-page="files|community|account|guide"></nav> in the page. */
(()=>{const nav=document.querySelector('nav.rbnav');if(!nav)return;const page=nav.dataset.page||'';
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const draw=u=>{nav.innerHTML=`<div class="in"><a class="brand" href="index.html"><img src="img/logo.svg" alt="" width="20" height="20"><img class="wm" src="img/wordmark.svg" alt="Renderblender" width="121" height="11"></a><a href="files.html" class="${page==='files'?'on':''}">Files</a><a href="community.html" class="${page==='community'?'on':''}">Community</a><a href="guide.html" class="${page==='guide'?'on':''}">Guide</a><span class="sp"></span>${u?
    `<a class="who ${page==='account'?'on':''}" href="account.html" title="Your account">${RBNAV.avatar(u)}<span class="hide-s">${esc(u.name)}</span></a>`:
    `<a href="signin.html">Sign in</a><a class="go" href="signup.html">Get started</a>`}</div>`;};
  window.RBNAV={avatar:u=>u.mcname?`<span class="av"><img src="https://mc-heads.net/avatar/${encodeURIComponent(u.mcname)}/52" alt="" onerror="this.parentNode.textContent='${esc((u.name||'?').trim().slice(0,1).toUpperCase())}'"></span>`:`<span class="av">${esc((u.name||'?').trim().slice(0,1).toUpperCase())}</span>`,refresh:()=>RB.currentUser().then(draw)};
  draw(null);RB.currentUser().then(draw).catch(()=>{});
  window.toast=t=>{let e=document.getElementById('toast');if(!e){e=document.createElement('div');e.id='toast';document.body.append(e);}e.textContent=t;e.classList.add('on');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('on'),2000);};})();
