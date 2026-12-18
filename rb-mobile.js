/* Renderblender: phones and touch for the editor (app.html).
   Load AFTER the editor's inline script. It reads the editor's own globals (cv, state, drag, zoomAt,
   applyView, fit, render, buildProps, openMenu, tab) and changes nothing unless a finger or a small
   screen shows up:
     - body.rbt  : someone has touched the screen (bigger tap targets, no hover-only controls)
     - body.rbm  : narrow screen (canvas on top, both side panels in a bottom sheet with tabs)
   Hooks in app.html: window.RB_TOUCHK (handle size, read by kscale) and window.RB_STAGEPAD /
   RB_STAGEPADY (stage margins, read by fit; the tall one leaves room for the docked toolbar). */
(()=>{'use strict';
if(typeof cv==='undefined'||typeof state==='undefined'||!document.getElementById('stage'))return;
const $=s=>document.querySelector(s),B=document.body,st=$('#stage'),main=$('main'),hdr=$('header');
const mk=(t,p={},...k)=>{const e=document.createElement(t);Object.assign(e,p);e.append(...k);return e;};
const clampN=(v,a,b)=>Math.max(a,Math.min(b,v));
const PHONE='(max-width:1000px),(max-height:520px)',TOUCHK=1.6;

/* ---------------- styles ---------------- */
document.head.append(mk('style',{id:'rb-mobile-css',textContent:`
html,body{overscroll-behavior:none}
#stage,#cv{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
#stage{touch-action:none}
#mMore,#msheet,#tabs button[data-t=design]{display:none}
/* --- touch: bigger targets, nothing that needs a hover --- */
body.rbt{touch-action:manipulation;-webkit-tap-highlight-color:transparent}
body.rbt .seg button{min-width:38px;height:34px;padding:0 10px}
body.rbt .lrow{padding:10px 0}
body.rbt .list button{padding:10px 0}
body.rbt .lbtn{padding:6px 5px;font-size:13px}
body.rbt .row{margin:6px 0;min-height:34px}
body.rbt input[type=range]{height:30px}
body.rbt .row input[type=color]{width:44px;height:30px}
body.rbt .acts{gap:6px 20px}
body.rbt .acts .link,body.rbt aside .link{padding:6px 0}
body.rbt summary{padding:6px 0;margin:16px 0 4px}
body.rbt .tw .del{display:block;width:24px;height:24px;line-height:24px;top:-6px;right:-6px}
body.rbt .tile[data-tip]:hover::after{display:none}
body.rbt .lockar{width:34px;height:34px}
body.rbt .nf{height:34px}
body.rbt .xywh{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 34px}
body.rbt .nf .nfi{width:100%}
body.rbt select,body.rbt textarea,body.rbt aside input:not([type=range]):not([type=color]):not([type=checkbox]),body.rbt .nfi,body.rbt .num,body.rbt #title{font-size:16px}
body.rbt .num{width:58px}
body.rbt #cm{min-width:236px;max-height:72vh;overflow:auto;padding:6px;border-radius:12px;-webkit-overflow-scrolling:touch}
body.rbt #cm button{font-size:15px;line-height:22px;padding:9px 12px}
body.rbt #cm kbd{display:none}
/* the floating toolbar would sit on top of the touch-sized handles: dock it to the bottom of the stage */
body.rbt #tb{left:50%;top:auto;bottom:10px;transform:translateX(-50%)!important;max-width:calc(100% - 16px);overflow-x:auto;scrollbar-width:none}
body.rbt #tb::-webkit-scrollbar{display:none}
body.rbt #tb button{flex:none;font-size:14px;line-height:22px;padding:7px 12px;white-space:nowrap}
body.rbt .zoombar{bottom:auto;top:10px;right:10px}
body.rbt #pv button{padding:7px 14px}
body.rbt .zoombar button{padding:6px 12px}
/* --- small screens: canvas on top, panels in a bottom sheet --- */
body.rbm{height:100dvh}
body.rbm header{gap:10px;padding:8px 12px;padding-top:max(8px,env(safe-area-inset-top));align-items:center;min-width:0}
body.rbm header .slash,body.rbm header .sp,body.rbm header #mode{display:none}
body.rbm header .link:not(#exportBtn):not(#mMore):not([id*=undo i]):not([id*=redo i]){display:none}
body.rbm header .home{flex:none;white-space:nowrap;padding:6px 0}
body.rbm #title{flex:1;min-width:0;width:auto}
body.rbm header .saved{min-width:0;flex:none;font-size:12px}
body.rbm #exportBtn{flex:none;white-space:nowrap;background:var(--ink);color:var(--bg);text-decoration:none;border-radius:7px;padding:4px 12px;font-size:14px;line-height:24px}
body.rbm #mMore{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:7px;text-decoration:none;font-size:20px;line-height:1;color:var(--ink);background:var(--soft)}
body.rbm main{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);padding-bottom:var(--msh,45vh)}
body.rbm .stage{padding:10px}
body.rbm .hint{display:none}
body.rbm .zoombar{right:8px;top:8px;bottom:auto}
body.rbm #tb button{font-size:13px;padding:7px 10px}
body.rbm #toast{bottom:auto;top:58px;z-index:70}
body.rbm #msheet{display:flex;flex-direction:column;position:fixed;left:0;right:0;bottom:var(--kb,0px);height:var(--mh,45vh);max-height:calc(100dvh - var(--kb,0px) - 52px);background:var(--bg);border-top:1px solid var(--line);border-radius:14px 14px 0 0;box-shadow:0 -8px 28px rgba(0,0,0,.09);z-index:20;transition:height .22s cubic-bezier(.2,.8,.2,1);padding-bottom:env(safe-area-inset-bottom)}
body.rbm #msheet.drag{transition:none}
#msheet .mhead{flex:none;touch-action:none}
#msheet .mgrab{height:20px;display:grid;place-items:center;cursor:grab;touch-action:none}
#msheet .mgrab i{width:38px;height:4px;border-radius:2px;background:#D3D3CE}
body.rbm #tabs{display:flex;gap:1px;margin:0 10px 8px;overflow-x:auto;scrollbar-width:none;touch-action:pan-x;font-size:13px}
body.rbm #tabs::-webkit-scrollbar{display:none}
body.rbm #tabs button{flex:1 0 auto;padding:7px 6px;position:relative}
body.rbm #tabs button[data-t=design]{display:block}
body.rbm #tabs button[data-t=design].has::after{content:"";position:absolute;top:5px;right:3px;width:5px;height:5px;border-radius:50%;background:var(--accent)}
#msheet .mbody{flex:1;min-height:0;position:relative}
body.rbm #msheet aside{display:block;height:100%;overflow:auto;padding:6px 16px 32px;border:0;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y}
body.rbm:not(.rbm-design) #msheet aside.r,body.rbm.rbm-design #msheet aside.l{display:none}
body.rbm .thumbs{grid-template-columns:repeat(auto-fill,minmax(62px,1fr))}
body.rbm .thumbs.w,body.rbm .thumbs.lay{grid-template-columns:repeat(auto-fill,minmax(140px,1fr))}
body.rbm .layers{margin-top:8px}
/* a phone on its side: too short for a bottom sheet, so the panels sit down the right edge */
body.rbm.rbl main{padding-bottom:0;padding-right:var(--msw,340px)}
body.rbm.rbl #msheet{left:auto;top:var(--mtop,50px);bottom:0;height:auto;max-height:none;width:var(--msw,340px);border-radius:0;border-top:0;border-left:1px solid var(--line);box-shadow:none;padding-right:env(safe-area-inset-right)}
body.rbm.rbl #msheet .mgrab{display:none}
body.rbm.rbl #tabs{margin-top:8px}
body.rbm.rbl header{padding-top:6px;padding-bottom:6px}
@media (max-width:480px){
  body.rbm header .home b,body.rbm header .acct,body.rbm header .saved{display:none}
  body.rbm header .home{font-size:18px;width:28px}
  body.rbm .row{grid-template-columns:84px 1fr}
}
`}));

/* ---------------- touch state ---------------- */
let touchSeen=false,ready=false;
function setTouch(on){const k=on?TOUCHK:1;if(on&&!touchSeen){touchSeen=true;B.classList.add('rbt');const h=$('.hint');if(h)h.textContent='Pinch to zoom · two fingers to move · hold for more';if(ready){pads();try{fit();}catch(e){}}}
  if((window.RB_TOUCHK||1)!==k){window.RB_TOUCHK=k;try{render();}catch(e){}}}

/* keep the page still: no pinch-zoom of the page, no rubber-band, no double-tap zoom */
{const vp=document.querySelector('meta[name=viewport]');if(vp)vp.content='width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';
  for(const t of['gesturestart','gesturechange','gestureend'])document.addEventListener(t,e=>e.preventDefault(),{passive:false});
  st.addEventListener('touchmove',e=>{if(e.target.closest&&e.target.closest('#board,#pdock,#vprev'))return;if(e.cancelable)e.preventDefault();},{passive:false});}   // (Prompt mode's version board and prompt box still scroll by finger)

/* ---------------- canvas gestures ---------------- */
const pts=new Map();let G=null,gRaf=0,snap=null,lp=null,lpAt=0,eat=false,pan1=null;
const takeSnap=()=>{try{return JSON.stringify({layers:state.layers,split:state.split,fx:state.fx,sel:state.sel,multi:state.multi,part:state.part});}catch(e){return null;}};
/* stop whatever the first finger started; put the design back the way it was before that finger landed */
function cancelDrag(restore){const had=!!drag;drag=null;try{guide=null;SG=null;}catch(e){}
  if(restore&&snap){try{const s=JSON.parse(snap);state.layers=s.layers;state.split=s.split;state.fx=s.fx;state.sel=s.sel;state.multi=s.multi;state.part=s.part;}catch(e){}}
  if(had||restore){try{buildProps();render();}catch(e){}}}
const clearLP=()=>{if(lp){clearTimeout(lp.t);lp=null;}};
function fireLP(){const p=lp;lp=null;if(!p||pts.size!==1||G)return;cancelDrag(true);eat=true;lpAt=Date.now();
  cv.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:p.x,clientY:p.y,button:2}));}
function gStart(){const[a,b]=[...pts.values()];G={d:Math.hypot(a.x-b.x,a.y-b.y)||1,mx:(a.x+b.x)/2,my:(a.y+b.y)/2};}
function gStep(){gRaf=0;if(!G||pts.size<2)return;const[a,b]=[...pts.values()],d=Math.hypot(a.x-b.x,a.y-b.y)||1,mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
  PANX+=mx-G.mx;PANY+=my-G.my;if(Math.abs(d/G.d-1)>.004)zoomAt(d/G.d,mx,my);else applyView();G.d=d;G.mx=mx;G.my=my;}
addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'){if(e.pointerType==='mouse')setTouch(false);return;}setTouch(true);
  if(!st.contains(e.target))return;
  if(!pts.size){snap=takeSnap();eat=false;pan1=null;}
  pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pts.size===2){e.stopPropagation();clearLP();pan1=null;cancelDrag(true);try{closeMenu();}catch(x){}gStart();}
  else if(pts.size>2)e.stopPropagation();
  else if(e.target===cv){const x=e.clientX,y=e.clientY;lp={x,y,t:setTimeout(fireLP,480)};}
  else if(e.target===st)pan1={x:e.clientX,y:e.clientY,px:PANX,py:PANY};},true);
addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;p.x=e.clientX;p.y=e.clientY;
  if(G){e.stopPropagation();if(!gRaf)gRaf=requestAnimationFrame(gStep);return;}
  if(eat){e.stopPropagation();return;}
  if(lp&&Math.hypot(e.clientX-lp.x,e.clientY-lp.y)>9)clearLP();
  if(pan1){PANX=pan1.px+e.clientX-pan1.x;PANY=pan1.py+e.clientY-pan1.y;applyView();}},true);
function up(e){if(!pts.delete(e.pointerId))return;clearLP();pan1=null;
  if(G){e.stopPropagation();if(pts.size<2){G=null;eat=pts.size>0;}return;}
  if(eat){e.stopPropagation();if(!pts.size)eat=false;return;}
  if(e.type==='pointercancel')cancelDrag(true);}
addEventListener('pointerup',up,true);addEventListener('pointercancel',up,true);
/* Android fires its own contextmenu on a long press: ours already opened the menu, so drop the echo */
cv.addEventListener('contextmenu',e=>{if(e.isTrusted&&touchSeen&&Date.now()-lpAt<1500){e.preventDefault();e.stopImmediatePropagation();}},true);

/* ---------------- header: a More menu for what no longer fits ---------------- */
const more=mk('button',{id:'mMore',className:'link',title:'More',textContent:'⋯'});more.setAttribute('aria-label','More');
{const ex=$('#exportBtn');(ex&&ex.parentNode===hdr)?hdr.insertBefore(more,ex):hdr.append(more);}
more.onclick=()=>{const items=[];
  for(const b of hdr.querySelectorAll('.link')){if(b===more||b.id==='exportBtn'||b.hidden||b.disabled||b.style.display==='none'||getComputedStyle(b).display!=='none')continue;
    const t=b.id==='gridBtn'?(state.grid?'Hide grid':'Show grid'):b.id==='saveBtn'?'Download project file':(b.textContent.trim()||b.title);if(t)items.push({t,do:()=>b.click()});}
  items.push('-',{t:'Zoom to fit',do:()=>zoomFit()});
  const ac=$('#acct');if(ac&&getComputedStyle(ac).display==='none')items.push({t:'Account',do:()=>{location.href=ac.href;}});
  const r=more.getBoundingClientRect();openMenu(r.right-236,r.bottom+6,items);};

/* ---------------- bottom sheet ---------------- */
const tabs=$('#tabs'),aL=$('aside.l'),aR=$('aside.r');
const design=mk('button',{textContent:'Design'});design.dataset.t='design';tabs.append(design);
const grab=mk('div',{className:'mgrab'},mk('i')),mhead=mk('div',{className:'mhead'},grab),mbody=mk('div',{className:'mbody'}),sheet=mk('div',{id:'msheet'},mhead,mbody);
B.append(sheet);
let mobile=false,snapTo='half';
const syncTabs=()=>{for(const x of tabs.children)x.classList.toggle('on',B.classList.contains('rbm-design')?x===design:x.dataset.t===tab);};
function showDesign(on){if(on)design.classList.add('on');B.classList.toggle('rbm-design',!!on);syncTabs();}
design.addEventListener('click',e=>{e.stopPropagation();showDesign(true);if(snapTo==='peek')setSnap('half');});
tabs.addEventListener('click',()=>{if(mobile&&snapTo==='peek')setSnap('half');},true);
/* the editor switches tabs itself in places (Change gear, Change background): follow it out of Design */
new MutationObserver(()=>{if(B.classList.contains('rbm-design')&&!design.classList.contains('on'))B.classList.remove('rbm-design');}).observe(tabs,{attributes:true,attributeFilter:['class'],subtree:true});
new MutationObserver(()=>design.classList.toggle('has',!!state.sel)).observe($('#props'),{childList:true});
const vh=()=>(window.visualViewport?visualViewport.height:innerHeight);
const heights=()=>{const v=vh(),top=hdr.getBoundingClientRect().bottom;return{peek:mhead.offsetHeight+2,half:Math.round(v*.45),full:Math.max(200,Math.round(v-top-6))};};
function pads(){if(mobile){window.RB_STAGEPAD=20;window.RB_STAGEPADY=B.classList.contains('rbl')?96:116;}else{delete window.RB_STAGEPAD;if(touchSeen)window.RB_STAGEPADY=116;else delete window.RB_STAGEPADY;}}
function setSnap(s){snapTo=s;if(!mobile)return;const side=innerHeight<=520&&innerWidth>innerHeight,was=B.classList.contains('rbl');B.classList.toggle('rbl',side);
  if(side){sheet.style.setProperty('--mtop',Math.round(hdr.getBoundingClientRect().bottom)+'px');sheet.style.setProperty('--msw',Math.round(clampN(innerWidth*.44,260,360))+'px');main.style.setProperty('--msw',Math.round(clampN(innerWidth*.44,260,360))+'px');}
  if(side!==was){pads();try{fit();}catch(e){}}if(side)return;const h=heights();sheet.style.setProperty('--mh',h[s]+'px');main.style.setProperty('--msh',Math.min(h[s],h.half)+'px');sheet.dataset.snap=s;}
function enter(){mobile=true;B.classList.add('rbm');mhead.append(tabs);mbody.append(aL,aR);syncTabs();setSnap(snapTo);pads();try{fit();}catch(e){}}
function leave(){mobile=false;B.classList.remove('rbm','rbm-design','rbl');aL.prepend(tabs);main.prepend(aL);main.append(aR);pads();main.style.removeProperty('--msh');syncTabs();try{fit();}catch(e){}}
const mq=matchMedia(PHONE),onMq=()=>{if(mq.matches!==mobile)mq.matches?enter():leave();};
mq.addEventListener?mq.addEventListener('change',onMq):mq.addListener(onMq);onMq();
addEventListener('resize',()=>{if(mobile)setSnap(snapTo);});
/* pull the sheet up and down by its handle or its tab bar */
let sd=null,dragged=0;
mhead.addEventListener('pointerdown',e=>{if(!mobile||B.classList.contains('rbl')||(e.pointerType==='mouse'&&e.button))return;sd={y:e.clientY,h:sheet.offsetHeight,moved:false,id:e.pointerId};});
addEventListener('pointermove',e=>{if(!sd||e.pointerId!==sd.id)return;const dy=e.clientY-sd.y;if(!sd.moved){if(Math.abs(dy)<7)return;sd.moved=true;sheet.classList.add('drag');try{mhead.setPointerCapture(sd.id);}catch(x){}}
  const h=heights();sheet.style.setProperty('--mh',clampN(sd.h-dy,h.peek,h.full)+'px');});
function sheetUp(e){if(!sd||e.pointerId!==sd.id)return;const s=sd;sd=null;sheet.classList.remove('drag');
  if(s.moved){dragged=Date.now();const h=heights(),cur=sheet.offsetHeight,dir=cur-s.h;let best='half';
    /* a clear pull goes to the next stop that way; a small one settles on the nearest */
    const order=['peek','half','full'],near=order.reduce((a,b)=>Math.abs(h[b]-cur)<Math.abs(h[a]-cur)?b:a);best=near;
    if(Math.abs(dir)>40&&near===snapTo)best=order[clampN(order.indexOf(snapTo)+(dir>0?1:-1),0,2)];setSnap(best);}
  else if(e.type==='pointerup'&&grab.contains(e.target))setSnap(snapTo==='peek'?'half':snapTo==='half'?'peek':'half');}
addEventListener('pointerup',sheetUp);addEventListener('pointercancel',sheetUp);
mhead.addEventListener('click',e=>{if(Date.now()-dragged<350){e.stopPropagation();e.preventDefault();}},true);
/* on-screen keyboard: keep the sheet above it */
if(window.visualViewport){const kb=()=>{const k=Math.max(0,Math.round(innerHeight-visualViewport.height-visualViewport.offsetTop));sheet.style.setProperty('--kb',(k>60?k:0)+'px');};visualViewport.addEventListener('resize',kb);visualViewport.addEventListener('scroll',kb);}
/* things that jump to a box in the Design panel (double-tap a title, "Edit text") need it on screen first */
const needDesign=()=>{if(!mobile)return;showDesign(true);if(snapTo==='peek')setSnap('half');};
cv.addEventListener('dblclick',needDesign,true);
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#cm button');if(b&&/^Edit text/.test(b.textContent))needDesign();},true);

ready=true;if(matchMedia('(pointer:coarse)').matches)setTouch(true);
window.RBMOBILE={setSnap,showDesign,get mobile(){return mobile;},get snap(){return snapTo;}};
})();
