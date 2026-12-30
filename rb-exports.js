/* Renderblender: several sizes in one project, the export menu (PNG 1x / 2x / 4K, no background, JPG,
   layered PSD), PSD import and the small "made with Renderblender" tag.

   Loaded BEFORE the editor script. Everything here reaches the editor's globals lazily (state, W, H,
   drawLayer, ...), and the editor calls RBX.init() once, just before boot(). init() wraps four editor
   functions (applyProject, projectData, draw, handleFiles) instead of editing them in place.

   The PSD reader/writer at the top is pure (no DOM), so it can be tested on its own. */
window.RBX=(()=>{
'use strict';

/* ================= PSD: write ================= */
const BLEND_PSD={normal:'norm',screen:'scrn',multiply:'mul ',overlay:'over',lighter:'lddg','soft-light':'sLit','color-dodge':'div '};
const PSD_BLEND=Object.fromEntries(Object.entries(BLEND_PSD).map(([a,b])=>[b,a]));
function Buf(n0=1<<12){let a=new Uint8Array(n0),n=0,dv=new DataView(a.buffer);
  const need=m=>{if(n+m>a.length){const b=new Uint8Array(Math.max(a.length*2,n+m));b.set(a.subarray(0,n));a=b;dv=new DataView(a.buffer);}};
  return{u8(v){need(1);a[n++]=v&255;},u16(v){need(2);dv.setUint16(n,v);n+=2;},i16(v){need(2);dv.setInt16(n,v);n+=2;},u32(v){need(4);dv.setUint32(n,v);n+=4;},i32(v){need(4);dv.setInt32(n,v);n+=4;},
    str(s){for(let i=0;i<s.length;i++)this.u8(s.charCodeAt(i));},bytes(b){need(b.length);a.set(b,n);n+=b.length;},zero(m){need(m);n+=m;},get length(){return n;},out(){return a.slice(0,n);}};}
// PackBits one channel (w*h bytes, read from src at offset/stride). Returns row byte counts + packed bytes.
function packPlane(src,off,stride,w,h){const out=new Uint8Array(h*(w*2+2)),counts=new Uint16Array(h),row=new Uint8Array(w);let o=0;
  for(let y=0;y<h;y++){let p=off+y*w*stride;for(let i=0;i<w;i++,p+=stride)row[i]=src[p];const s=o;let i=0;
    while(i<w){if(i+2<w&&row[i]===row[i+1]&&row[i]===row[i+2]){let j=i+3;while(j<w&&j-i<128&&row[j]===row[i])j++;out[o++]=(257-(j-i))&255;out[o++]=row[i];i=j;}
      else{let j=i+1;while(j<w&&j-i<128&&!(j+2<w&&row[j]===row[j+1]&&row[j]===row[j+2]))j++;out[o++]=j-i-1;for(let k=i;k<j;k++)out[o++]=row[k];i=j;}}
    counts[y]=o-s;}
  return{counts,data:out.subarray(0,o)};}
function planeBytes(P,h){const b=Buf(2+h*2+P.data.length);b.u16(1);for(let y=0;y<h;y++)b.u16(P.counts[y]);b.bytes(P.data);return b.out();}
/* layers: bottom first. {name,left,top,w,h,rgba,opacity(0..1),blend,hidden}. merged: {rgba} at w*h. alpha: merged keeps transparency. */
function writePSD(w,h,layers,merged,alpha){
  const head=Buf(64);head.str('8BPS');head.u16(1);head.zero(6);head.u16(alpha?4:3);head.u32(h);head.u32(w);head.u16(8);head.u16(3);head.u32(0);head.u32(0);
  const rec=Buf(1024),chans=[];let chanLen=0;
  for(const L of layers){const lw=L.w|0,lh=L.h|0,has=lw>0&&lh>0,parts=[];
    for(const[id,off]of[[-1,3],[0,0],[1,1],[2,2]]){let b;if(has)b=planeBytes(packPlane(L.rgba,off,4,lw,lh),lh);else{b=new Uint8Array(2);}parts.push([id,b]);}
    rec.i32(has?L.top:0);rec.i32(has?L.left:0);rec.i32(has?L.top+lh:0);rec.i32(has?L.left+lw:0);rec.u16(4);
    for(const[id,b]of parts){rec.i16(id);rec.u32(b.length);chans.push(b);chanLen+=b.length;}
    rec.str('8BIM');rec.str(BLEND_PSD[L.blend]||'norm');rec.u8(Math.round(Math.max(0,Math.min(1,L.opacity??1))*255));rec.u8(0);rec.u8(L.hidden?2:0);rec.u8(0);
    const name=String(L.name||'Layer').slice(0,120),ascii=name.replace(/[^\x20-\x7e]/g,'?').slice(0,31),ex=Buf(128);
    ex.u32(0);ex.u32(0);ex.u8(ascii.length);ex.str(ascii);ex.zero((4-((1+ascii.length)%4))%4);
    const ul=4+name.length*2,up=(4-(ul%4))%4;ex.str('8BIM');ex.str('luni');ex.u32(ul+up);ex.u32(name.length);for(let i=0;i<name.length;i++)ex.u16(name.charCodeAt(i));ex.zero(up);
    rec.u32(ex.length);rec.bytes(ex.out());}
  let info=2+rec.length+chanLen;const pad=info%2;info+=pad;
  const sec=Buf(16);sec.u32(4+info+4);sec.u32(info);sec.i16(alpha?-layers.length:layers.length);
  const tail=Buf(8);tail.zero(pad);tail.u32(0);
  const nc=alpha?4:3,planes=[];for(let c=0;c<nc;c++)planes.push(packPlane(merged.rgba,c,4,w,h));
  const mh=Buf(2+nc*h*2);mh.u16(1);for(const P of planes)for(let y=0;y<h;y++)mh.u16(P.counts[y]);
  return new Blob([head.out(),sec.out(),rec.out(),...chans,tail.out(),mh.out(),...planes.map(P=>P.data)],{type:'image/vnd.adobe.photoshop'});}

/* ================= PSD: read ================= */
function unpack(src,p,len,out,o,n){const end=p+len,stop=o+n;while(p<end&&o<stop){const c=src[p++];if(c<128){let k=c+1;while(k--&&o<stop&&p<end)out[o++]=src[p++];}else if(c>128){let k=257-c;const v=src[p++];while(k--&&o<stop)out[o++]=v;}}}
async function inflate(bytes){if(typeof DecompressionStream==='undefined')throw new Error('zip');const s=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));return new Uint8Array(await new Response(s).arrayBuffer());}
async function readPlane(u8,dv,p,len,w,h){const out=new Uint8Array(w*h),comp=dv.getUint16(p);p+=2;
  if(comp===0)out.set(u8.subarray(p,p+Math.min(w*h,len-2)));
  else if(comp===1){let q=p+h*2;for(let y=0;y<h;y++){const c=dv.getUint16(p+y*2);unpack(u8,q,c,out,y*w,w);q+=c;}}
  else{const raw=await inflate(u8.subarray(p,p+len-2));out.set(raw.subarray(0,w*h));if(comp===3)for(let y=0;y<h;y++)for(let x=1;x<w;x++)out[y*w+x]=(out[y*w+x]+out[y*w+x-1])&255;}
  return out;}
/* -> {w,h,layers:[{name,left,top,w,h,rgba,opacity,blend,hidden}]} bottom first. A flat PSD comes back as one layer. */
async function readPSD(buf){const u8=new Uint8Array(buf),dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),tag=p=>String.fromCharCode(u8[p],u8[p+1],u8[p+2],u8[p+3]);
  if(u8.length<30||tag(0)!=='8BPS')throw new Error('That isn’t a PSD file.');if(dv.getUint16(4)!==1)throw new Error('Large PSB files can’t be opened. Save it as a PSD.');
  const nch=dv.getUint16(12),h=dv.getUint32(14),w=dv.getUint32(18),depth=dv.getUint16(22),mode=dv.getUint16(24);
  if(depth!==8)throw new Error('Only 8-bit PSDs can be opened. In Photoshop: Image, Mode, 8 Bits.');if(mode!==3&&mode!==1)throw new Error('Only RGB PSDs can be opened. In Photoshop: Image, Mode, RGB.');
  let p=26;p+=4+dv.getUint32(p);p+=4+dv.getUint32(p);const lmLen=dv.getUint32(p);p+=4;const lmEnd=p+lmLen,layers=[];
  if(lmLen>8){const liLen=dv.getUint32(p);p+=4;if(liLen>2){const n=Math.abs(dv.getInt16(p));p+=2;const R=[];
    for(let i=0;i<n;i++){const top=dv.getInt32(p),left=dv.getInt32(p+4),bottom=dv.getInt32(p+8),right=dv.getInt32(p+12),cn=dv.getUint16(p+16);p+=18;const ch=[];for(let c=0;c<cn;c++){ch.push({id:dv.getInt16(p),len:dv.getUint32(p+2)});p+=6;}
      const key=tag(p+4),opacity=u8[p+8],flags=u8[p+10];p+=12;const exLen=dv.getUint32(p);p+=4;const exEnd=p+exLen;p+=4+dv.getUint32(p);p+=4+dv.getUint32(p);
      const nl=u8[p];let name='';for(let k=0;k<nl;k++)name+=String.fromCharCode(u8[p+1+k]);p+=Math.ceil((1+nl)/4)*4;let sect=0;
      while(p+12<=exEnd){const sg=tag(p);if(sg!=='8BIM'&&sg!=='8B64')break;const k=tag(p+4),len=dv.getUint32(p+8);p+=12;
        if(k==='luni'&&len>=4){const cnt=Math.min(dv.getUint32(p),(len-4)>>1);let s='';for(let j=0;j<cnt;j++){const c=dv.getUint16(p+4+j*2);if(c)s+=String.fromCharCode(c);}if(s)name=s;}
        if(k==='lsct'&&len>=4)sect=dv.getUint32(p);p+=len+(len&1);}
      p=exEnd;R.push({name:name||'Layer',top,left,w:right-left,h:bottom-top,ch,opacity:opacity/255,blend:PSD_BLEND[key]||'normal',hidden:!!(flags&2),sect});}
    for(const L of R){const ok=L.w>0&&L.h>0&&L.w<=30000&&L.h<=30000&&!L.sect,pl={};
      for(const c of L.ch){if(ok&&c.id>=-1&&c.id<=2&&c.len>=2)pl[c.id]=await readPlane(u8,dv,p,c.len,L.w,L.h);p+=c.len;}
      if(!ok||!pl[0])continue;const px=L.w*L.h,rgba=new Uint8ClampedArray(px*4),r=pl[0],g=pl[1]||pl[0],b=pl[2]||pl[0],a=pl[-1];
      for(let i=0,j=0;i<px;i++,j+=4){rgba[j]=r[i];rgba[j+1]=g[i];rgba[j+2]=b[i];rgba[j+3]=a?a[i]:255;}
      layers.push({name:L.name,left:L.left,top:L.top,w:L.w,h:L.h,rgba,opacity:L.opacity,blend:L.blend,hidden:L.hidden});}}}
  if(!layers.length){p=lmEnd;const comp=dv.getUint16(p);p+=2;const px=w*h,use=mode===1?1:Math.min(nch,4),pl=[];
    if(comp===0)for(let c=0;c<use;c++)pl.push(u8.subarray(p+c*px,p+(c+1)*px));
    else if(comp===1){let q=p+nch*h*2;for(let c=0;c<nch;c++){const out=c<use?new Uint8Array(px):null;for(let y=0;y<h;y++){const n=dv.getUint16(p+(c*h+y)*2);if(out)unpack(u8,q,n,out,y*w,w);q+=n;}if(out)pl.push(out);}}
    else throw new Error('That PSD is saved in a way that can’t be read here.');
    const rgba=new Uint8ClampedArray(px*4),r=pl[0],g=pl[1]||pl[0],b=pl[2]||pl[0],a=mode===3?pl[3]:null;for(let i=0,j=0;i<px;i++,j+=4){rgba[j]=r[i];rgba[j+1]=g[i];rgba[j+2]=b[i];rgba[j+3]=a?a[i]:255;}
    layers.push({name:'Image',left:0,top:0,w,h,rgba,opacity:1,blend:'normal',hidden:false});}
  return{w,h,layers};}

/* ================= re-fit a design to another size ================= */
/* Pure maths on boxes: each item is {cx,cy,w,h} (its rotated bounding box in the old canvas). Returns, per
   item, the scale to apply and the new centre. Area-preserving base scale, clamped so nothing that fitted
   before spills over now; things that covered the canvas still cover it. */
function fitBoxes(items,W0,H0,W1,H1){const sx=W1/W0,sy=H1/H0,k=Math.sqrt(sx*sy);
  return{k,items:items.map(b=>{const fw=b.w/W0,fh=b.h/H0,x0=b.cx-b.w/2,x1=b.cx+b.w/2,y0=b.cy-b.h/2,y1=b.cy+b.h/2;
    if(x0<=W0*.02&&x1>=W0*.98&&y0<=H0*.02&&y1>=H0*.98){const s=Math.max(W1*fw/b.w,H1*fh/b.h);return{s,cx:b.cx*sx,cy:b.cy*sy};}
    const s=Math.min(k,Math.max(.94,fw)*W1/b.w,Math.max(.94,fh)*H1/b.h),nw=b.w*s,nh=b.h*s;let cx=b.cx*sx,cy=b.cy*sy;
    const m=Math.min(W1,H1)*.025,mx=Math.min(m,(W1-nw)/2,Math.max(0,Math.min(x0,W0-x1))*s),my=Math.min(m,(H1-nh)/2,Math.max(0,Math.min(y0,H0-y1))*s);
    if(x0>=-1&&x1<=W0+1&&nw<=W1)cx=Math.max(nw/2+mx,Math.min(W1-nw/2-mx,cx));if(y0>=-1&&y1<=H0+1&&nh<=H1)cy=Math.max(nh/2+my,Math.min(H1-nh/2-my,cy));
    return{s,cx,cy};})};}
const r1=v=>Math.round(v*10)/10,r2=v=>Math.round(v*2)/2;
function scaleLayer(L,s,cx,cy,ocx,ocy){L.x=r1(cx-(ocx-L.x)*s);L.y=r1(cy-(ocy-L.y)*s);
  if(L.type==='text'){L.size=Math.max(8,r1(L.size*s));if(L.sw)L.sw=Math.max(1,r2(L.sw*s));if(L.depth)L.depth=Math.max(1,Math.round(L.depth*s));}
  else{L.s=L.s*s;if(L.ow)L.ow=Math.max(1,r2(L.ow*s));if(L.fitH)L.fitH*=s;if(L.fitW)L.fitW*=s;}
  if(L.glow)L.glow=r1(L.glow*s);return L;}
const clone=o=>JSON.parse(JSON.stringify(o));
// uses the live editor (bounds needs real drawables), so call it while the source size is on the canvas
function refit(W1,H1){const D=clone({bgs:state.bgs,split:state.split,layers:state.layers,fx:state.fx}),src=state.layers,free=[],boxes=[];
  src.forEach((L,i)=>{if(L.img==='a:fog'){Object.assign(D.layers[i],{x:W1/2,y:H1*.79,s:Math.max(W1*1.35/1600,H1*.8/700)});return;}if((L.type==='char'||L.type==='mob')&&L.inWorld)return;let b;try{b=bounds(L);}catch(e){return;}if(!isFinite(b.x0)||b.x1<=b.x0||b.y1<=b.y0)return;free.push(i);boxes.push({cx:(b.x0+b.x1)/2,cy:(b.y0+b.y1)/2,w:b.x1-b.x0,h:b.y1-b.y0});});
  const F=fitBoxes(boxes,W,H,W1,H1);free.forEach((i,j)=>scaleLayer(D.layers[i],F.items[j].s,F.items[j].cx,F.items[j].cy,boxes[j].cx,boxes[j].cy));
  if(D.split&&D.split.lw)D.split.lw=Math.max(1,Math.round(D.split.lw*F.k));return D;}

/* ================= sizes in one project ================= */
const SHORT={thumb:'YouTube',shorts:'Shorts · Reels',square:'Instagram',portrait:'Instagram',pfp:'Profile picture',keyart:'Key art'};
const SLUG={thumb:'youtube',shorts:'shorts',square:'instagram',portrait:'instagram-portrait',pfp:'profile',keyart:'key-art'};
const MORE={shorts:{name:'Shorts, Reels and TikTok',w:1080,h:1920,note:'1080 × 1920'},square:{name:'Instagram post',w:1080,h:1080,note:'1080 × 1080'},portrait:{name:'Instagram portrait',w:1080,h:1350,note:'1080 × 1350'}};
const ratio=(w,h)=>{const g=(a,b)=>b?g(b,a%b):a,d=g(w,h);return w/d+':'+h/d;};
const FM=()=>RB_FORMATS;
let sizes=[],cur=0,ready=false,E={},bar=null,curPv=null,pvT=0,busy=false;
const newId=()=>Math.random().toString(36).slice(2,9);
const live=()=>clone({bgs:state.bgs,split:state.split,layers:state.layers,fx:state.fx});
function thumbURL(){try{const t=mk(Math.round(72*W/H),72);t.getContext('2d').drawImage(scene,0,0,t.width,t.height);return t.toDataURL('image/jpeg',.8);}catch(e){return null;}}
function stash(){const s=sizes[cur];if(!s)return;if(booted)E.draw();s.format=FORMAT;s.data=live();s.thumb=thumbURL()||s.thumb;}
function show(s){if(FORMAT!==s.format)setFormat(s.format);E.apply({...clone(s.data),grid:state.grid,curSkin});fitLayers();select(null);buildPanel();buildProps();render();buildStrip();
  document.dispatchEvent(new CustomEvent('rbx:size',{detail:{index:cur,format:s.format}}));}
// characters standing in the 3D world keep their spot in the world; a narrower picture can leave them out of
// frame, so anyone who ends up outside it is stood back on the ground near where they were across the picture
function rehome(rel){if(!booted)return;E.draw();let moved=false;for(const L of state.layers){if((L.type!=='char'&&L.type!=='mob')||!L.inWorld||L.hidden)continue;const b=WB[L.id],cx=b?(b.x0+b.x1)/2:NaN,cy=b?(b.y0+b.y1)/2:NaN;if(b&&cx>W*.05&&cx<W*.95&&cy>0&&cy<H)continue;
    const info=WP[Math.min(L.wpart||0,state.split.n-1)];if(!info)continue;const sx=Math.max(W*.18,Math.min(W*.82,(rel[L.id]??.5)*W));let g=null;try{g=groundSameDistance(info,sx,L.wpos)||placeNear(info,sx);}catch(e){}if(g){L.wpos=g;moved=true;}}
  if(moved)render();}
// a ground spot across the picture at about the same distance from the camera as before, so the character keeps its size
// (on a tall picture the bottom of the frame is right at the camera's feet, and standing there makes them huge)
function groundSameDistance(I,sx,p0){if(!I||!I.cam||!I.wd)return null;const o=new THREE.Vector3().setFromMatrixPosition(I.cam.matrixWorld),wp=I.wd.world.position,dist=g=>Math.hypot(g[0]+wp.x-o.x,g[2]+wp.z-o.z);
  const d0=Array.isArray(p0)?Math.max(4,dist(p0)):7;let best=null,bs=1e9;
  for(let fy=.96;fy>=.5;fy-=.02)for(const x of[sx,W/2]){const g=groundAt(I,x,H*fy);if(!g)continue;const d=dist(g);if(d<4)continue;const sc=Math.abs(d-d0)+(x===sx?0:1.5);if(sc<bs){bs=sc;best=g;}}
  return best;}
function switchTo(i){if(i===cur||!sizes[i]||busy)return;if(PV)cancelPreview();stash();cur=i;show(sizes[i]);}
function addSize(fmt){const F=FM()[fmt];if(!F||sizes.some(s=>s.format===fmt)||busy)return;if(PV)cancelPreview();stash();const rel={};for(const L of state.layers)if((L.type==='char'||L.type==='mob')&&L.inWorld&&WB[L.id])rel[L.id]=(WB[L.id].x0+WB[L.id].x1)/2/W;const data=refit(F.w,F.h);sizes.push({id:newId(),format:fmt,data,thumb:null});cur=sizes.length-1;show(sizes[cur]);rehome(rel);toast('Added '+F.name+'. You can change it on its own.');}
function removeSize(i){if(sizes.length<2||!sizes[i]||busy)return;const F=FM()[sizes[i].format];if(!confirm('Remove the '+(F?F.name:'size')+' size? Its layout is deleted. Your other sizes stay.'))return;
  if(i===cur){stash();const to=i?i-1:1,s=sizes[to];sizes.splice(i,1);cur=sizes.indexOf(s);show(s);}else{sizes.splice(i,1);if(i<cur)cur--;buildStrip();render();}}
function readSizes(P){if(!P||!Array.isArray(P.sizes)||P.sizes.length<2)return null;const seen=new Set(),S=[];
  for(const s of P.sizes){if(!s||!FM()[s.format]||seen.has(s.format)||!Array.isArray(s.layers))continue;seen.add(s.format);S.push({id:s.id||newId(),format:s.format,thumb:s.thumb||null,data:{bgs:s.bgs,split:s.split,layers:s.layers,fx:s.fx||{}}});}
  return S.length>1?S:null;}
function applyX(P){const S=readSizes(P);let c=S?Math.max(0,Math.min(S.length-1,P.sizeCur|0)):0;const fmt=S?S[c].format:(P&&FM()[P.format]?P.format:FORMAT);if(fmt!==FORMAT)setFormat(fmt);
  E.apply(P);sizes=S||[{id:newId(),format:FORMAT,data:null,thumb:null}];cur=c;buildStrip();}
function dataX(){const d=E.data();if(sizes.length>1){const t=thumbURL();if(t&&sizes[cur])sizes[cur].thumb=t;
  d.sizes=sizes.map((s,i)=>i===cur?{id:s.id,format:FORMAT,thumb:s.thumb,bgs:d.bgs,split:d.split,layers:d.layers,fx:d.fx}:{id:s.id,format:s.format,thumb:s.thumb,...s.data});d.sizeCur=cur;}return d;}

function shape(w,h,box=18){const r=w/h,a=r>=1?box:box*r,b=r>=1?box/r:box;return el('span',{className:'rbx-shape',style:`width:${a}px;height:${b}px`});}
function paintCur(){pvT=0;if(!curPv)return;if(!booted){pvT=setTimeout(paintCur,300);return;}try{const x=curPv.getContext('2d');x.clearRect(0,0,curPv.width,curPv.height);x.drawImage(scene,0,0,curPv.width,curPv.height);}catch(e){}}
function buildStrip(){if(!bar)return;closeMenus();bar.innerHTML='';curPv=null;
  sizes.forEach((s,i)=>{const F=FM()[s.format]||{w:W,h:H,name:s.format},ph=34,pw=Math.round(Math.max(19,Math.min(62,ph*F.w/F.h))),c=el('canvas',{width:pw*2,height:ph*2,style:`width:${pw}px;height:${ph}px`});
    if(i===cur)curPv=c;else if(s.thumb){const im=new Image();im.onload=()=>c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.src=s.thumb;}
    const t=el('div',{className:'rbx-tab'+(i===cur?' on':''),role:'tab',tabIndex:0,title:F.name+' · '+F.w+' × '+F.h,onclick:()=>switchTo(i),onkeydown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();switchTo(i);}}},
      c,el('span',{},el('b',{},SHORT[s.format]||F.name),el('small',{},ratio(F.w,F.h))));
    if(sizes.length>1)t.append(el('button',{className:'rbx-x',title:'Remove this size',ariaLabel:'Remove this size',onclick:e=>{e.stopPropagation();removeSize(i);}},'×'));bar.append(t);});
  const left=Object.keys(FM()).filter(k=>!sizes.some(s=>s.format===k));
  if(left.length){const add=el('button',{className:'rbx-add',title:'Make this design in another size',onclick:e=>{e.stopPropagation();sizeMenu(add,left);}},'+ Size');bar.append(add);}
  if(sizes.length<2)bar.append(el('span',{className:'rbx-tip'},'One design, every size: add Shorts or Instagram and it re-fits itself.'));
  paintCur();}
let menu=null;
function closeMenus(){if(menu){menu.remove();menu=null;}}
function place(m,anchor,right){document.body.append(m);const r=anchor.getBoundingClientRect(),w=m.offsetWidth,h=m.offsetHeight;let x=right?r.right-w:r.left,y=r.bottom+8;x=Math.max(8,Math.min(innerWidth-w-8,x));if(y+h>innerHeight-8)y=Math.max(8,innerHeight-h-8);m.style.left=x+'px';m.style.top=y+'px';}
function sizeMenu(anchor,left){const was=menu&&menu._a===anchor;closeMenus();if(was)return;const m=el('div',{className:'rbx-pop rbx-menu',onclick:e=>e.stopPropagation()},el('p',{className:'rbx-h'},'Add a size'),el('p',{className:'rbx-note'},'Copies this design and fits it. After that each size is its own.'));
  for(const k of left){const F=FM()[k];m.append(el('button',{className:'rbx-item',onclick:()=>{closeMenus();addSize(k);}},el('span',{className:'rbx-ic'},shape(F.w,F.h)),el('span',{},el('b',{},F.name),el('small',{},F.note||F.w+' × '+F.h))));}
  menu=m;m._a=anchor;place(m,anchor,false);}

/* ================= rendering for export ================= */
const MAXF=4;
function hiCtx(c,k){const x=c.getContext('2d');x.setTransform(k,0,0,k,0,0);if(k!==1)for(const p of['shadowBlur','shadowOffsetX','shadowOffsetY']){const d=Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype,p);if(d&&d.set)Object.defineProperty(x,p,{configurable:true,get(){return d.get.call(this)/k;},set(v){d.set.call(this,v*k);}});}return x;}
// re-render a character or 3D object with f times the pixels (the renderer's own size is put back after)
function renderHi(L,f){const R=L.type==='char'?T:L.type==='obj'?OBJ:null;if(!R)return null;R.init();const S0=R.S,t0=R.tmp,S1=Math.min(4096,Math.round(S0*f));if(S1<=S0)return null;
  R.S=S1;R.r.setSize(S1,S1,false);R.tmp=mk(S1,S1);try{const d=L.type==='char'?T.render(L.skin,L.slim,L.pose,L.vy,L.vp,charOpts(L)):OBJ.render(L);return d?{d,f:S1/S0}:null;}catch(e){return null;}finally{R.S=S0;R.tmp=t0;R.r.setSize(S0,S0,false);}}
let HI=null,HK=1;
function outlinedHi(L,d,w,h){const k=HK,pad=Math.ceil(L.ow)+2,cw=Math.round((Math.ceil(w)+pad*2)*k),ch=Math.round((Math.ceil(h)+pad*2)*k),b=mk(cw,ch),bx=b.getContext('2d');bx.imageSmoothingQuality='high';bx.drawImage(d.c,pad*k,pad*k,w*k,h*k);
  const s=mk(cw,ch),sx=s.getContext('2d');sx.drawImage(b,0,0);sx.globalCompositeOperation='source-in';sx.fillStyle=L.oc;sx.fillRect(0,0,cw,ch);
  const o=mk(cw,ch),ox=o.getContext('2d'),n=Math.min(96,Math.max(16,Math.ceil(L.ow*k*2.5)));for(let i=0;i<n;i++){const a=i/n*Math.PI*2;ox.drawImage(s,Math.cos(a)*L.ow*k,Math.sin(a)*L.ow*k);}ox.drawImage(b,0,0);return{key:'',c:o,pad};}
// run fn with the editor's drawable()/outlined() swapped for sharp ones at k device pixels per canvas pixel
function sharp(k,fn){if(k===1)return fn();const d0=drawable,o0=outlined;HK=k;drawable=L=>HI&&L.id===HI.id?HI.d:d0(L);outlined=outlinedHi;try{return fn();}finally{drawable=d0;outlined=o0;HI=null;HK=1;}}
function drawLayerHi(x,L,k){if(k===1||L.type==='text'||inW(L)||(L.type!=='char'&&L.type!=='obj')||L.army)return drawLayer(x,L);   // L.army: rb-posing sizes its crowd from L.s and T.S, so a crowd is drawn at 1x render
  const f=Math.min(MAXF,Math.ceil(L.s*k*2)/2),h=f>1?renderHi(L,f):null;if(!h)return drawLayer(x,L);HI={id:L.id,d:h.d};try{drawLayer(x,{...L,s:L.s/h.f});}finally{HI=null;}}
// a character standing in the 3D world, as a flat layer the same size and place (used when there is no background)
function flatFromWorld(L){const b=WB[L.id],c={...L,inWorld:false,rot:0,ow:0,shadow:false},d=charDrawable(c);if(!b||!d)return null;c.s=(b.y1-b.y0)/d.c.height;c.x=(b.x0+b.x1)/2-d.ox*c.s*(c.flip?-1:1);c.y=(b.y0+b.y1)/2-d.oy*c.s;return c;}
function bgHi(bg,k){const w=Math.round(W*k),h=Math.round(H*k),dof=(state.fx.dof||0),acts=worldActs(bg),last=VOX.last;let c=mk(w,h);
  if(acts)acts.mask=dof>0;VOX.actorsFor=acts;VOX.out=null;try{drawBg(c.getContext('2d'),w,h,bg);}finally{VOX.actorsFor=null;}const wb=VOX.out;VOX.out=null;VOX.last=last;
  if(dof>0&&'filter' in c.getContext('2d')){const t=mk(w,h),tx=t.getContext('2d'),D=dof*k;tx.filter=`blur(${D}px)`;tx.drawImage(c,-D*2,-D*2,w+D*4,h+D*4);if(wb&&wb._mask){const sh=wb._sharp,m=sh.getContext('2d');m.globalCompositeOperation='destination-in';m.drawImage(wb._mask,0,0);tx.filter='none';tx.drawImage(sh,0,0,w,h);}c=t;}
  return c;}
function backdropHi(x,k){const S=state.split,part=i=>bgHi(state.bgs[i]||state.bgs[0],k);if(S.n<=1){x.drawImage(part(0),0,0,W,H);return;}
  partPolys().forEach((poly,i)=>{x.save();x.beginPath();poly.forEach(([a,b],j)=>j?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.clip();x.drawImage(part(i),0,0,W,H);x.restore();});
  if(S.lw>0){x.save();x.strokeStyle=S.lc||'#FFFFFF';x.lineWidth=S.lw;x.shadowColor='rgba(0,0,0,.35)';x.shadowBlur=14;for(const g of cutSegs()){x.beginPath();x.moveTo(...g.a);x.lineTo(...g.b);x.stroke();}x.restore();}}
const graded=f=>!!(f&&(f.bri||f.con||f.sat||f.warm||(typeof postGraded==='function'&&postGraded(f))));
function gradePx(d,f){const b=(f.bri||0)*255,c=1+(f.con||0)*1.4,s=1+(f.sat||0),wm=(f.warm||0)*28;for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;let r=d[i],g=d[i+1],bl=d[i+2];const l=.299*r+.587*g+.114*bl;r=l+(r-l)*s;g=l+(g-l)*s;bl=l+(bl-l)*s;d[i]=(r-128)*c+128+b+wm;d[i+1]=(g-128)*c+128+b+wm*.35;d[i+2]=(bl-128)*c+128+b-wm;}}
function gradeAll(d,w,h,f){gradePx(d,f);if(typeof postPx==='function'&&postGraded(f))postPx(d,w,h,f);}
function withFx(fx,fn){const keep=state.fx;state.fx=fx;try{return fn();}finally{state.fx=keep;}}
const NOGRADE={bri:0,con:0,sat:0,warm:0,tone:0,grain:0,sharp:0};
function fxHi(x,c,bare){const f=state.fx||{};if(!bare)withFx({...f,...NOGRADE,vig:0},()=>applyFx(x));
  if(graded(f)){const raw=c.getContext('2d'),im=raw.getImageData(0,0,c.width,c.height);gradeAll(im.data,c.width,c.height,f);raw.putImageData(im,0,0);}
  if(!bare&&f.vig>0)withFx({vig:f.vig},()=>applyFx(x));}
function rrect(x,a,b,w,h,r){x.beginPath();if(x.roundRect)x.roundRect(a,b,w,h,r);else{x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath();}}
const TAG='made with Renderblender';
// the credit tag: a small quiet pill in the bottom right corner. c is a canvas in real pixels.
function drawTag(c){const x=c.getContext('2d'),w=c.width,h=c.height,u=Math.sqrt(w*h)/960,fs=12.5*u,ph=23*u,px=9*u,dot=6*u,gap=6*u,m=13*u;x.save();x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.shadowColor='transparent';
  x.font=`600 ${fs}px -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",Helvetica,Arial,sans-serif`;const tw=x.measureText(TAG).width,pw=px*2+dot+gap+tw,X=w-m-pw,Y=h-m-ph;
  x.fillStyle='rgba(22,21,18,.58)';rrect(x,X,Y,pw,ph,6*u);x.fill();x.fillStyle='#E9673F';x.fillRect(X+px,Y+(ph-dot)/2,dot,dot);x.fillStyle='rgba(255,255,255,.96)';x.textAlign='left';x.textBaseline='middle';x.fillText(TAG,X+px+dot+gap,Y+ph/2+fs*.04);x.restore();return c;}
const scaleFor=v=>v==='4k'?Math.max(1,3840/Math.max(W,H)):(+v||1);
/* the finished picture as a canvas. o: {scale:1|2|'4k'|number, transparent, tag} */
function renderCanvas(o={}){const k=typeof o.scale==='number'?o.scale:scaleFor(o.scale),bare=!!o.transparent;if(booted)E.draw();const w=Math.round(W*k),h=Math.round(H*k),c=mk(w,h);
  // 1x: draw everything at twice the size and scale it down, so edges, text and 3D come out clean and sharp
  if(k===1&&!o.noSS){let big=null;try{big=renderCanvas({...o,scale:2,tag:false,noSS:true});}catch(e){console.warn('supersample',e);}
    if(big){const x=c.getContext('2d');x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.drawImage(big,0,0,w,h);if(o.tag)drawTag(c);return c;}}
  if(k===1&&!bare)c.getContext('2d').drawImage(scene,0,0);
  else sharp(k,()=>{const x=hiCtx(c,k);if(!bare){backdropHi(x,k);if(typeof preFx==='function')preFx(x);}for(const L of state.layers){if(L.hidden)continue;const F=bare&&inW(L)?flatFromWorld(L):L;if(F)drawLayerHi(x,F,k);}fxHi(x,c,bare);});
  if(o.tag)drawTag(c);return c;}
const tick=()=>new Promise(r=>setTimeout(r,0));
function cropLayer(c,name,extra,grade){const w=c.width,h=c.height,x=c.getContext('2d'),d=x.getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=0;y<h;y++){const row=y*w*4;for(let i=0;i<w;i++)if(d[row+i*4+3]){if(i<x0)x0=i;if(i>x1)x1=i;if(y<y0)y0=y;if(y>y1)y1=y;}}
  if(x1<0)return{name,left:0,top:0,w:0,h:0,rgba:null,...extra};const lw=x1-x0+1,lh=y1-y0+1,rgba=new Uint8ClampedArray(lw*lh*4);for(let y=0;y<lh;y++)rgba.set(d.subarray(((y+y0)*w+x0)*4,((y+y0)*w+x0+lw)*4),y*lw*4);
  if(grade)gradeAll(rgba,lw,lh,grade);return{name,left:x0,top:y0,w:lw,h:lh,rgba,...extra};}
/* layered PSD: the background, every layer by name, the effects and the tag each on their own layer */
async function psdBlob(o={}){const k=typeof o.scale==='number'?o.scale:scaleFor(o.scale),bare=!!o.transparent;if(booted)E.draw();const w=Math.round(W*k),h=Math.round(H*k),f=state.fx||{},g=graded(f)?f:null,out=[];
  const c=mk(w,h),raw=c.getContext('2d'),x=hiCtx(c,k),wipe=()=>{raw.save();raw.setTransform(1,0,0,1,0,0);raw.globalCompositeOperation='source-over';raw.globalAlpha=1;raw.clearRect(0,0,w,h);raw.restore();};
  if(!bare){sharp(k,()=>{backdropHi(x,k);if(typeof preFx==='function')preFx(x);});out.push(cropLayer(c,'Background',{opacity:1,blend:'normal'},g));wipe();await tick();}
  for(const L of state.layers){const F=bare&&inW(L)?flatFromWorld(L):L;if(!F)continue;sharp(k,()=>drawLayerHi(x,{...F,op:1,blend:'normal'},k));const lay=cropLayer(c,nameOf(L),{opacity:L.op??1,blend:L.blend||'normal',hidden:!!L.hidden},g);wipe();if(lay.w||!inW(L))out.push(lay);await tick();}
  if(!bare){if(f.glow>0){withFx({glow:f.glow,gx:f.gx,gy:f.gy,gcol:f.gcol},()=>applyFx(x));out.push(cropLayer(c,'Glow',{opacity:1,blend:'screen'},g));wipe();}
    if((f.ptype&&f.ptype!=='none')||f.vig>0){withFx({...f,...NOGRADE,glow:0,bloom:0},()=>applyFx(x));out.push(cropLayer(c,'Effects',{opacity:1,blend:'normal'},null));wipe();}}
  if(o.tag){drawTag(c);out.push(cropLayer(c,'Made with Renderblender',{opacity:1,blend:'normal'},null));wipe();}
  await tick();const m=renderCanvas({scale:k,transparent:bare,tag:o.tag}),md=m.getContext('2d').getImageData(0,0,w,h).data;return writePSD(w,h,out,{rgba:md},bare);}
const toBlob=(c,type,q)=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('too big')),type,q));
/* o: {type:'png'|'jpg'|'psd', scale, transparent, tag} -> Blob */
async function exportBlob(o={}){if(o.type==='psd')return psdBlob(o);if(o.type==='jpg'){const c=renderCanvas({...o,transparent:false});return toBlob(c,'image/jpeg',.93);}return toBlob(renderCanvas(o),'image/png');}

/* ================= PSD import ================= */
async function importPSD(file){try{toast('Opening the PSD…');const P=await readPSD(await file.arrayBuffer()),sc=Math.min(W/P.w,H/P.h),ox=(W-P.w*sc)/2,oy=(H-P.h*sc)/2,MAXL=60,use=P.layers.slice(-MAXL);let n=0,last=null;
    for(const L of use){let c=mk(L.w,L.h);c.getContext('2d').putImageData(new ImageData(L.rgba,L.w,L.h),0,0);const big=Math.max(L.w,L.h);let q=1;
      if(big>2400){q=2400/big;const s=mk(L.w*q,L.h*q),sx=s.getContext('2d');sx.imageSmoothingQuality='high';sx.drawImage(c,0,0,s.width,s.height);c=s;}
      const id='u:'+rid();IMG.set(id,{name:L.name,c,grp:'Yours'});last={id:rid(),rot:0,op:L.opacity,type:'img',img:id,s:sc*L.w/c.width,x:r1(ox+(L.left+L.w/2)*sc),y:r1(oy+(L.top+L.h/2)*sc),ow:0,oc:'#FFFFFF',shadow:false,flip:false};
      if(L.hidden)last.hidden=true;if(L.blend!=='normal')last.blend=L.blend;state.layers.push(last);n++;}
    if(last)select(last.id);render();buildPanel();buildProps();toast(`Opened ${file.name}: ${n} ${n===1?'layer':'layers'}`+(P.layers.length>MAXL?` (the top ${MAXL})`:''));return n;}
  catch(e){console.warn('psd import',e);toast(e&&/PSD|PSB|8-bit|RGB/.test(e.message||'')?e.message:'That PSD couldn’t be opened.');return 0;}}

/* ================= export menu ================= */
const pref={type:'png',scale:'1',transparent:false,all:false,get tag(){try{return localStorage.getItem('rb:credit')!=='0';}catch(e){return true;}},set tag(v){try{localStorage.setItem('rb:credit',v?'1':'0');}catch(e){}}};
const nameBase=()=>{let t=$('#title').value.trim();if(!t||/^untitled\b/i.test(t)){const L=(state.layers||[]).filter(l=>l.type==='text'&&String(l.text||'').trim()).sort((x,y)=>(y.size||0)-(x.size||0))[0];if(L)t=String(L.text).replace(/\s+/g,' ');}return t||'thumbnail';};   // untitled: name the file after its title words
const slug=()=>((nameBase()).replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-').toLowerCase()||'thumbnail');
function fileName(){return slug()+(sizes.length>1?'-'+(SLUG[FORMAT]||FORMAT):'')+(pref.scale==='2'?'-2x':pref.scale==='4k'?'-4k':'')+(pref.transparent&&pref.type!=='jpg'?'-no-bg':'')+'.'+pref.type;}
function save(blob,name){const a=el('a',{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
async function runExport(){if(busy)return;const back=cur,list=pref.all&&sizes.length>1?sizes.map((_,i)=>i):[cur];closeMenus();let done=0,name='',dim='';
  try{for(const i of list){if(i!==cur){switchTo(i);await tick();}busy=true;toast(pref.type==='psd'?'Building the PSD…':'Exporting…');await new Promise(r=>setTimeout(r,30));
      const k=scaleFor(pref.scale),o={type:pref.type,scale:pref.scale,transparent:pref.transparent&&pref.type!=='jpg',tag:pref.tag},blob=await exportBlob(o);name=fileName();dim=Math.round(W*k)+' × '+Math.round(H*k);save(blob,name);done++;busy=false;if(list.length>1)await new Promise(r=>setTimeout(r,450));}
    toast(done>1?`Saved ${done} files`:`Saved ${name} (${dim})`);}
  catch(e){console.warn('export failed',e);toast('That size is too big for this device. Try 2x or 1x.');}
  finally{busy=false;if(cur!==back)switchTo(back);}}
function segRow(items,get,set){const w=el('span',{className:'seg'});const paint=()=>{w.innerHTML='';for(const[v,t,tip]of items)w.append(el('button',{className:get()===v?'on':'',title:tip||'',onclick:()=>{set(v);paint();}},t));};paint();return w;}
function chk(label,hint,get,set,off){const i=el('input',{type:'checkbox',checked:get(),disabled:!!off,onchange:()=>set(i.checked)});return el('label',{className:'rbx-chk'+(off?' off':'')},i,el('span',{},el('b',{},label),hint?el('small',{},hint):null));}
function exportMenu(){const btn=$('#exportBtn'),was=menu&&menu._a===btn;closeMenus();if(was)return;const m=el('div',{className:'rbx-pop rbx-exp',onclick:e=>e.stopPropagation()});
  const paint=()=>{m.innerHTML='';const k=scaleFor(pref.scale),jpg=pref.type==='jpg',f=el('input',{type:'file',accept:'.psd,image/vnd.adobe.photoshop',onchange:()=>{const x=f.files[0];closeMenus();if(x)importPSD(x);}});
    m.append(el('p',{className:'rbx-h'},'Export'),
      el('div',{className:'rbx-row'},el('span',{},'File'),segRow([['png','PNG','Best quality'],['jpg','JPG','Smaller file'],['psd','PSD','Layers for Photoshop, Photopea or GIMP']],()=>pref.type,v=>{pref.type=v;paint();})),
      el('div',{className:'rbx-row'},el('span',{},'Size'),segRow([['1','1x'],['2','2x'],['4k','4K']],()=>pref.scale,v=>{pref.scale=v;paint();})),
      el('p',{className:'rbx-note rbx-dim'},Math.round(W*k)+' × '+Math.round(H*k)+' pixels'+(k>1?'. Characters and worlds are drawn again at this size, so they stay sharp.':'')),
      chk('No background',jpg?'JPG can’t be see-through. Pick PNG or PSD.':'Only your characters, text and items, on a see-through sheet.',()=>pref.transparent&&!jpg,v=>{pref.transparent=v;},jpg),
      chk('“made with Renderblender” tag','A small mark in the corner. Switch it off any time.',()=>pref.tag,v=>{pref.tag=v;}),
      ...(sizes.length>1?[chk('All '+sizes.length+' sizes','Saves one file for each size.',()=>pref.all,v=>{pref.all=v;})]:[]),
      el('button',{className:'rbx-go',onclick:runExport},'Export'),
      el('p',{className:'rbx-foot'},el('button',{className:'link',onclick:()=>f.click()},'Open a PSD'),' to bring its layers in.'),f);};
  paint();menu=m;m._a=btn;place(m,btn,true);}

const CSS=`
.rbx-col{display:grid;grid-template-rows:auto minmax(0,1fr);min-width:0;min-height:0}
.rbx-strip{display:flex;align-items:center;gap:8px;padding:8px 14px;border-bottom:1px solid var(--line);background:var(--bg);overflow-x:auto;font-size:13px;line-height:16px;scrollbar-width:none}
.rbx-strip::-webkit-scrollbar{display:none}
.rbx-tab{position:relative;display:flex;align-items:center;gap:9px;flex:none;border:1px solid var(--line);background:#fff;border-radius:8px;padding:5px 12px 5px 6px;cursor:pointer;color:var(--sub);outline:none;white-space:nowrap}
.rbx-tab:hover,.rbx-tab:focus-visible{border-color:#D3D3CE;color:var(--ink)}
.rbx-tab.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent);color:var(--ink);background:var(--accent-tint,#fff)}
.rbx-tab canvas{display:block;border-radius:3px;background:var(--soft)}
.rbx-tab b{display:block;font-weight:500}
.rbx-tab small,.rbx-item small,.rbx-chk small{display:block;color:var(--mute);font-size:12px;line-height:16px;font-weight:400}
.rbx-x{position:absolute;top:-7px;right:-7px;width:18px;height:18px;border-radius:50%;border:0;background:var(--ink);color:var(--bg);font-size:12px;line-height:18px;padding:0;cursor:pointer;display:none}
.rbx-tab:hover .rbx-x,.rbx-tab:focus-within .rbx-x{display:block}
.rbx-add{flex:none;height:46px;padding:0 14px;border:1px dashed #D3D3CE;border-radius:8px;background:none;color:var(--sub);font:inherit;cursor:pointer;white-space:nowrap}
.rbx-add:hover{color:var(--ink);border-color:var(--ink)}
.rbx-tip{color:var(--mute);margin-left:4px;white-space:nowrap}
.rbx-pop{position:fixed;z-index:60;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow-3,0 10px 30px rgba(0,0,0,.14));padding:14px;font-size:13px;line-height:19px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);overflow:auto}
.rbx-menu{width:280px;padding:12px 8px 8px}
.rbx-menu .rbx-h,.rbx-menu .rbx-note{padding:0 8px}
.rbx-exp{width:316px}
.rbx-h{font-weight:500;margin:0 0 8px}
.rbx-note{color:var(--mute);font-size:13px;line-height:18px;margin:0 0 8px}
.rbx-dim{margin:6px 0 10px}
.rbx-item{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;border-radius:7px;padding:7px 8px;text-align:left;font:inherit;font-size:14px;line-height:18px;color:var(--ink);cursor:pointer}
.rbx-item:hover{background:var(--soft)}
.rbx-item b{font-weight:500;display:block}
.rbx-ic{width:26px;height:26px;display:grid;place-items:center;flex:none}
.rbx-shape{display:block;border:1.5px solid var(--sub);border-radius:2px}
.rbx-row{display:grid;grid-template-columns:44px 1fr;align-items:center;gap:10px;margin:4px 0;color:var(--sub)}
.rbx-chk{display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-top:1px solid var(--line);cursor:pointer}
.rbx-chk input{margin:2px 0 0;accent-color:var(--ink);flex:none;-webkit-appearance:none;appearance:none;position:relative;width:28px;height:16px;border-radius:8px;background:var(--line2,#D9D6CF);cursor:pointer;transition:background .15s}
.rbx-chk input::before{content:'';position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.2);transition:transform .15s}
.rbx-chk input:checked{background:var(--ink)}.rbx-chk input:checked::before{transform:translateX(12px)}.rbx-chk input:disabled{opacity:.45}
.rbx-chk b{font-weight:400;display:block}
.rbx-chk.off{cursor:default}.rbx-chk.off b{color:var(--mute)}
.rbx-go{display:block;width:100%;margin-top:10px;border:0;border-radius:9px;height:36px;background:var(--ink);color:var(--bg);font:inherit;font-weight:500;padding:7px 0;cursor:pointer}
.rbx-go:hover{opacity:.88}
.rbx-foot{margin:10px 0 0;font-size:13px;color:var(--mute)}
.rbx-foot .link{font-size:13px}
@media (max-width:700px){.rbx-tip{display:none}.rbx-strip{padding:6px 10px}}
`;

/* called once by the editor, after its functions exist and before boot() */
function init(){if(ready)return;ready=true;for(const[k,v]of Object.entries(MORE))if(!RB_FORMATS[k])RB_FORMATS[k]=v;
  E={apply:applyProject,data:projectData,draw,files:handleFiles};
  applyProject=applyX;projectData=dataX;
  draw=function(){E.draw();if(!pvT)pvT=setTimeout(paintCur,160);};
  handleFiles=async function(files){const psd=[...files].find(f=>/\.psd$/i.test(f.name));if(psd){await importPSD(psd);return;}return E.files(files);};
  document.head.append(el('style',{textContent:CSS}));
  const stage=$('#stage'),col=el('div',{className:'rbx-col'});stage.parentNode.insertBefore(col,stage);bar=el('div',{className:'rbx-strip',id:'rbxSizes',role:'tablist',ariaLabel:'Sizes'});col.append(bar,stage);
  sizes=[{id:newId(),format:FORMAT,data:null,thumb:null}];cur=0;buildStrip();
  const b=$('#exportBtn');if(b){b.textContent='Export';b.title='Export this design';b.onclick=e=>{e.stopPropagation();exportMenu();};}
  addEventListener('click',closeMenus);addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus();});addEventListener('resize',closeMenus);}

return{init,writePSD,readPSD,fitBoxes,refit,switchTo,addSize,removeSize,renderCanvas,exportBlob,importPSD,exportMenu,drawTag,pref,
  get sizes(){return sizes.map((s,i)=>({id:s.id,format:i===cur?FORMAT:s.format,current:i===cur}));},get current(){return cur;}};
})();
