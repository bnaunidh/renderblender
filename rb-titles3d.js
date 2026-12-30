/* Renderblender: rotatable 3D titles + pixel art (a small editor, placed flat or as a turnable 3D model).

   Loaded AFTER the editor's inline script in app.html. It plugs itself in without touching that script:
     - wraps drawLayer(x,L)   text layers with L.t3.on draw as real 3D letters
     - wraps box(L)           so the selection box / hit test / resize follow the 3D letters
     - wraps drawable(L)      img layers with L.p3 draw as an extruded, turnable model
     - wraps buildProps()     adds the "3D" sections on the right
     - wraps buildPanel()     adds "Pixel art" to the Assets tab
     - pushes 3D presets onto STYLES
   Data it adds (all plain JSON, saved with the project):
     text layer:  L.t3 = {on,yaw,pitch,roll,depth,side,fade,persp}   (+ L.lt, the usual light object)
     img layer:   L.p3 = true, L.yaw, L.pitch, L.roll, L.thick       (+ L.lt)
     pixel art:   IMG entry 'u:px…' = {name, c: crisp upscaled picture, faces:[the small grid itself], grp:null}
                  It rides the existing user-asset save (userAssets / loadAsset), so it persists per account. */
(()=>{'use strict';
if(typeof state==='undefined'||typeof drawLayer!=='function'||typeof box!=='function')return;
const D2R=Math.PI/180;

/* ------------------------------------------------------------------ shared GL */
const G={r:null,bad:false,
  init(){if(this.r)return true;if(this.bad||!window.THREE)return false;
    try{this.r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});}catch(e){this.bad=true;return false;}
    this.r.setPixelRatio(1);this.r.setClearColor(0,0);this.scene=new THREE.Scene();this.lr=lightRig(this.scene);
    this.hold=new THREE.Group();this.scene.add(this.hold);
    this.tmp=mk(8,8);this.tx=this.tmp.getContext('2d',{willReadFrequently:true});
    this.pcam=new THREE.PerspectiveCamera(30,1,1,1000);this.ocam=new THREE.OrthographicCamera(-1,1,1,-1,.1,50);this.ocam.position.set(0,0,20);
    // title rig
    this.grad=mk(1,64);this.gtex=new THREE.CanvasTexture(this.grad);this.gtex.minFilter=this.gtex.magFilter=THREE.LinearFilter;this.gtex.generateMipmaps=false;this.gkey='';
    this.capM=new THREE.MeshLambertMaterial({map:this.gtex});this.sideM=new THREE.MeshLambertMaterial({vertexColors:true});
    this.troot=new THREE.Group();this.tin=new THREE.Group();this.troot.add(this.tin);this.tcap=new THREE.Mesh(new THREE.BufferGeometry(),this.capM);this.tside=new THREE.Mesh(new THREE.BufferGeometry(),this.sideM);this.tin.add(this.tcap,this.tside);
    return true;},
  show(o){for(const c of[...this.hold.children])this.hold.remove(c);this.hold.add(o);},
  /* render at w×h, copy out, crop to what was drawn */
  shot(w,h,cam){this.r.setSize(w,h,false);this.r.render(this.scene,cam);if(this.tmp.width!==w||this.tmp.height!==h){this.tmp.width=w;this.tmp.height=h;}else this.tx.clearRect(0,0,w,h);
    this.tx.drawImage(this.r.domElement,0,0);const d=this.tx.getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;
    for(let y=0;y<h;y++){const row=y*w*4;let a=-1,b=-1;for(let x=0;x<w;x++)if(d[row+x*4+3]>8){a=x;break;}if(a<0)continue;for(let x=w-1;x>=a;x--)if(d[row+x*4+3]>8){b=x;break;}if(a<x0)x0=a;if(b>x1)x1=b;if(y<y0)y0=y;y1=y;}
    if(x1<0)return null;const c=mk(x1-x0+1,y1-y0+1);c.getContext('2d').drawImage(this.tmp,-x0,-y0);return{c,x0,y0};}};

/* ------------------------------------------------------------------ 3D titles: geometry */
const T0={on:false,yaw:-22,pitch:10,roll:0,depth:32,side:'#7A7F88',fade:.35,persp:.45};
const REF=200;                                   // letters are built once at this size, then scaled
const newOut=()=>({cp:[],cn:[],cu:[],ci:[],sp:[],sn:[],sb:[],si:[],x0:1e9,y0:1e9,x1:-1e9,y1:-1e9});
const grow=(o,x,y)=>{if(x<o.x0)o.x0=x;if(x>o.x1)o.x1=x;if(y<o.y0)o.y0=y;if(y>o.y1)o.y1=y;};
/* a wall from A to B (front edge), facing (ex,ey); na/nb are the shading normals at each end */
function wall(o,ax,ay,bx,by,ex,ey,nax,nay,nbx,nby){const n=o.sp.length/3;o.sp.push(ax,ay,.5,bx,by,.5,bx,by,-.5,ax,ay,-.5);o.sn.push(nax,nay,0,nbx,nby,0,nbx,nby,0,nax,nay,0);o.sb.push(0,0,1,1);
  if(-(by-ay)*ex+(bx-ax)*ey>=0)o.si.push(n,n+1,n+2,n,n+2,n+3);else o.si.push(n,n+2,n+1,n,n+3,n+2);}
/* blocky letters: one box per lit cell, faces only where a neighbour is empty (no T-joins, so no seams) */
function gridGeo(o,bits,gw,gh,u,X0,Y0,Hh){const A=(i,j)=>i>=0&&j>=0&&i<gw&&j<gh&&bits[j*gw+i];
  for(let j=0;j<gh;j++)for(let i=0;i<gw;i++){if(!bits[j*gw+i])continue;const x0=X0+i*u,x1=x0+u,y1=-(Y0+j*u),y0=y1-u;grow(o,x0,y0);grow(o,x1,y1);
    let n=o.cp.length/3;o.cp.push(x0,y0,.5,x1,y0,.5,x1,y1,.5,x0,y1,.5);o.cn.push(0,0,1,0,0,1,0,0,1,0,0,1);o.cu.push(0,.5+y0/Hh,0,.5+y0/Hh,0,.5+y1/Hh,0,.5+y1/Hh);o.ci.push(n,n+1,n+2,n,n+2,n+3);
    n=o.sp.length/3;o.sp.push(x0,y0,-.5,x0,y1,-.5,x1,y1,-.5,x1,y0,-.5);o.sn.push(0,0,-1,0,0,-1,0,0,-1,0,0,-1);o.sb.push(1,1,1,1);o.si.push(n,n+1,n+2,n,n+2,n+3);
    if(!A(i,j-1))wall(o,x0,y1,x1,y1,0,1,0,1,0,1);if(!A(i,j+1))wall(o,x0,y0,x1,y0,0,-1,0,-1,0,-1);
    if(!A(i-1,j))wall(o,x0,y0,x0,y1,-1,0,-1,0,-1,0);if(!A(i+1,j))wall(o,x1,y0,x1,y1,1,0,1,0,1,0);}}
function pixelTitle(o,L){const c=L.size/8,ls=lines(L),m=measure(L);let k=1;const frac=v=>Math.abs(v*k-Math.round(v*k))>1e-6;
  const gs=ls.map(ln=>[...ln].map(glyph));for(const g of gs.flat()){while(k<8&&(frac(g.w)||g.px.some(p=>frac(p[0])||frac(p[1]))))k*=2;}
  const u=c/k;ls.forEach((ln,li)=>{const lw=pxLineW(ln),X0=L.align==='left'?-m.w/2:L.align==='right'?m.w/2-lw*c:-lw*c/2,Y0=-m.h/2+li*9*c,gw=Math.ceil((lw+2)*k)+k,gh=10*k,bits=new Uint8Array(gw*gh);let cx=0;
    for(const g of gs[li]){for(const[a,b]of g.px){const i0=Math.round((cx+a)*k),j0=Math.round(b*k);for(let dj=0;dj<k;dj++)for(let di=0;di<k;di++){const i=i0+di,j=j0+dj;if(i>=0&&j>=0&&i<gw&&j<gh)bits[j*gw+i]=1;}}cx+=g.w+1;}
    gridGeo(o,bits,gw,gh,u,X0,Y0,m.h);});}
/* any other font: trace the outline of the drawn text (marching squares on its alpha), then extrude that */
function traceLoops(a,w,h){const T=127.5,segs=new Map();
  for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){const tl=a[j*w+i],tr=a[j*w+i+1],bl=a[(j+1)*w+i],br=a[(j+1)*w+i+1],c=(tl>T?8:0)|(tr>T?4:0)|(br>T?2:0)|(bl>T?1:0);if(c===0||c===15)continue;
    const E={T:()=>[i+(T-tl)/(tr-tl),j,2*(j*w+i)],B:()=>[i+(T-bl)/(br-bl),j+1,2*((j+1)*w+i)],L:()=>[i,j+(T-tl)/(bl-tl),2*(j*w+i)+1],R:()=>[i+1,j+(T-tr)/(br-tr),2*(j*w+i+1)+1]};
    const mid=(tl+tr+bl+br)/4>T;let ps;
    switch(c){case 1:case 14:ps=['LB'];break;case 2:case 13:ps=['BR'];break;case 3:case 12:ps=['LR'];break;case 4:case 11:ps=['TR'];break;case 6:case 9:ps=['TB'];break;case 7:case 8:ps=['TL'];break;
      case 5:ps=mid?['TL','BR']:['TR','LB'];break;default:ps=mid?['TR','LB']:['TL','BR'];}
    for(const p of ps){let A=E[p[0]](),B=E[p[1]]();
      // a corner we know the side of: the one this piece cuts off (or the top-left one for straight-through pieces)
      const rc=p==='TR'?[i+1,j,tr]:p==='BR'?[i+1,j+1,br]:p==='LB'?[i,j+1,bl]:[i,j,tl],s=(B[0]-A[0])*(rc[1]-A[1])-(B[1]-A[1])*(rc[0]-A[0]);
      if((s>0)!==(rc[2]>T)){const t=A;A=B;B=t;}segs.set(A[2],[B[2],A[0],A[1]]);}}
  const loops=[];while(segs.size){const k0=segs.keys().next().value;let k=k0,g=0;const pts=[];while(segs.has(k)&&g++<4e6){const s=segs.get(k);segs.delete(k);pts.push(s[1],s[2]);k=s[0];}if(k===k0&&pts.length>=6)loops.push(pts);}
  return loops;}
function simplify(p,eps){const n=p.length/2;if(n<8)return p;let m=1,md=-1;for(let i=1;i<n;i++){const d=(p[i*2]-p[0])**2+(p[i*2+1]-p[1])**2;if(d>md){md=d;m=i;}}
  const keep=new Uint8Array(n+1);keep[0]=keep[m]=1;const st=[[0,m],[m,n]],e2=eps*eps;
  while(st.length){const[a,b]=st.pop();if(b-a<2)continue;const ax=p[a*2],ay=p[a*2+1],bi=b%n,bx=p[bi*2],by=p[bi*2+1],dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy||1e-9;let bd=-1,bk=-1;
    for(let i=a+1;i<b;i++){const px=p[i*2]-ax,py=p[i*2+1]-ay,t=Math.max(0,Math.min(1,(px*dx+py*dy)/l2)),ex=px-dx*t,ey=py-dy*t,d=ex*ex+ey*ey;if(d>bd){bd=d;bk=i;}}
    if(bd>e2){keep[bk]=1;st.push([a,bk],[bk,b]);}}
  const o=[];for(let i=0;i<n;i++)if(keep[i])o.push(p[i*2],p[i*2+1]);return o;}
const areaOf=p=>{let s=0;for(let i=0,n=p.length/2;i<n;i++){const j=(i+1)%n;s+=p[i*2]*p[j*2+1]-p[j*2]*p[i*2+1];}return s/2;};
function inside(p,x,y){let c=false;for(let i=0,n=p.length/2,j=n-1;i<n;j=i++){const xi=p[i*2],yi=p[i*2+1],xj=p[j*2],yj=p[j*2+1];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c;}return c;}
function loopWalls(o,p,hole,ar){const n=p.length/2,right=(ar>0)!==hole,en=[];
  for(let i=0;i<n;i++){const j=(i+1)%n,dx=p[j*2]-p[i*2],dy=p[j*2+1]-p[i*2+1],l=Math.hypot(dx,dy)||1;en.push(right?[dy/l,-dx/l]:[-dy/l,dx/l]);}
  const vn=i=>{const a=en[(i+n-1)%n],b=en[i];if(a[0]*b[0]+a[1]*b[1]>.78){const x=a[0]+b[0],y=a[1]+b[1],l=Math.hypot(x,y)||1;return[x/l,y/l];}return null;};   // soft corners share a normal (round sides), sharp ones stay crisp
  const sm=[];for(let i=0;i<n;i++)sm.push(vn(i));
  for(let i=0;i<n;i++){const j=(i+1)%n,e=en[i],a=sm[i]||e,b=sm[j]||e;wall(o,p[i*2],p[i*2+1],p[j*2],p[j*2+1],e[0],e[1],a[0],a[1],b[0],b[1]);}}
function outlineTitle(o,L){const m=measure(L),pad=Math.ceil(L.size*.3),w=Math.ceil(m.w)+pad*2,h=Math.ceil(m.h)+pad*2,c=mk(w,h),x=c.getContext('2d',{willReadFrequently:true});x.translate(w/2,h/2);
  drawText(x,{...L,fill:'#ffffff',grad:false,shadow:false,depth:0,plate:false,glitch:0,glow:0});const d=x.getImageData(0,0,w,h).data,a=new Uint8Array(w*h);for(let i=0;i<a.length;i++)a[i]=d[i*4+3];
  let loops=traceLoops(a,w,h).map(p=>{p=simplify(p,.25);for(let i=0;i<p.length;i+=2){p[i]=p[i]+.5-w/2;p[i+1]=-(p[i+1]+.5-h/2);}return{p,a:areaOf(p)};}).filter(l=>l.p.length>=6&&Math.abs(l.a)>3);
  if(!loops.length)return;const big=loops.reduce((b,l)=>Math.abs(l.a)>Math.abs(b.a)?l:b),sign=big.a>0,outers=loops.filter(l=>(l.a>0)===sign).map(l=>({...l,holes:[]})),holes=loops.filter(l=>(l.a>0)!==sign);
  for(const hl of holes){let best=null;for(const ou of outers)if(inside(ou.p,hl.p[0],hl.p[1])&&(!best||Math.abs(ou.a)<Math.abs(best.a)))best=ou;if(best)best.holes.push(hl);}
  const V=p=>{const r=[];for(let i=0;i<p.length;i+=2)r.push(new THREE.Vector2(p[i],p[i+1]));return r;};
  for(const ou of outers){const all=[ou,...ou.holes],pts=all.flatMap(l=>{const r=[];for(let i=0;i<l.p.length;i+=2)r.push([l.p[i],l.p[i+1]]);return r;});let faces;
    try{faces=THREE.ShapeUtils.triangulateShape(V(ou.p),ou.holes.map(hl=>V(hl.p)));}catch(e){faces=[];}
    const nc=o.cp.length/3,ns=o.sp.length/3;for(const[px,py]of pts){grow(o,px,py);o.cp.push(px,py,.5);o.cn.push(0,0,1);o.cu.push(0,.5+py/m.h);o.sp.push(px,py,-.5);o.sn.push(0,0,-1);o.sb.push(1);}
    for(const[a,b,c2]of faces){const A=pts[a],B=pts[b],C=pts[c2];if(!A||!B||!C)continue;const ccw=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0])>0;if(ccw){o.ci.push(nc+a,nc+b,nc+c2);o.si.push(ns+a,ns+c2,ns+b);}else{o.ci.push(nc+a,nc+c2,nc+b);o.si.push(ns+a,ns+b,ns+c2);}}
    for(const l of all)loopWalls(o,l.p,l!==ou,l.a);}}
const TG=new Map();                              // layer id -> built letters
const fontReady=L=>{if(L.font==='__pixel')return typeof MCG!=='undefined'&&MCG?2:1;try{return document.fonts.check(`20px "${L.font}"`)?1:0;}catch(e){return 1;}};
function freeGeo(g){if(g&&g.cap){g.cap.dispose();g.side.dispose();}}
function sweep(M,free){if(M.size<28)return;const live=new Set(state.layers.map(l=>l.id));for(const[k,v]of M){const id=String(k).split('|')[0];if(!live.has(id)){if(free)free(v);M.delete(k);}}}
function geoFor(L){const key=JSON.stringify([L.text,!!L.upper,L.font,L.align||'center',fontReady(L)]);let g=TG.get(L.id);if(g&&g.key===key)return g;freeGeo(g);sweep(TG,freeGeo);
  const m0=measure({...L,size:REF,sw:0}),ref=Math.max(40,Math.min(REF,REF*Math.sqrt(3.5e6/Math.max(1,m0.w*m0.h)))),Lr={...L,size:ref,sw:0},o=newOut();
  try{if(L.font==='__pixel')pixelTitle(o,Lr);else outlineTitle(o,Lr);}catch(e){console.warn('3D title',e);}
  g={key,ref,empty:!o.ci.length};
  if(!g.empty){const F=(a,n)=>new THREE.Float32BufferAttribute(a,n);g.cap=new THREE.BufferGeometry();g.cap.setAttribute('position',F(o.cp,3));g.cap.setAttribute('normal',F(o.cn,3));g.cap.setAttribute('uv',F(o.cu,2));g.cap.setIndex(o.ci);
    g.side=new THREE.BufferGeometry();g.side.setAttribute('position',F(o.sp,3));g.side.setAttribute('normal',F(o.sn,3));g.side.setAttribute('color',F(new Float32Array(o.sb.length*3).fill(1),3));g.side.setIndex(o.si);g.back=Uint8Array.from(o.sb);g.fade=-1;
    g.bb={x0:o.x0,y0:o.y0,x1:o.x1,y1:o.y1};}
  TG.set(L.id,g);return g;}

/* ------------------------------------------------------------------ 3D titles: picture */
const TC=new Map();                              // 'id|k' -> {key,d}
function ring(c,sw,col){const pad=Math.ceil(sw)+2,cw=c.width+pad*2,ch=c.height+pad*2,s=mk(cw,ch),sx=s.getContext('2d');sx.drawImage(c,pad,pad);sx.globalCompositeOperation='source-in';sx.fillStyle=col;sx.fillRect(0,0,cw,ch);
  const o=mk(cw,ch),ox=o.getContext('2d'),n=Math.min(90,Math.max(16,Math.ceil(sw*2.5)));for(let i=0;i<n;i++){const a=i/n*Math.PI*2;ox.drawImage(s,Math.cos(a)*sw,Math.sin(a)*sw);}ox.drawImage(c,pad,pad);return{c:o,pad};}
function titleDrawable(L,k=1){if(!L.text||!String(L.text).trim()||!G.init())return null;const g=geoFor(L);if(!g||g.empty)return null;const t={...T0,...L.t3},lt={...LT0,...(L.lt||{})};
  const key=JSON.stringify([g.key,L.size,t.yaw,t.pitch,t.roll,t.depth,t.side,t.fade,t.persp,L.fill,L.grad?L.fill2:0,L.sw,L.stroke,lt,k]),ck=L.id+'|'+k,hit=TC.get(ck);if(hit&&hit.key===key)return hit.d;sweep(TC);
  const s=L.size/g.ref,dep=Math.max(.5,t.depth/100*L.size),gk=L.fill+'|'+(L.grad?L.fill2:L.fill);
  if(G.gkey!==gk){const x=G.grad.getContext('2d'),gr=x.createLinearGradient(0,0,0,64);gr.addColorStop(0,L.fill);gr.addColorStop(1,L.grad?(L.fill2||L.fill):L.fill);x.fillStyle=gr;x.fillRect(0,0,1,64);G.gtex.needsUpdate=true;G.gkey=gk;}
  if(g.fade!==t.fade){const c=g.side.attributes.color,f=1-Math.max(0,Math.min(1,t.fade));for(let i=0;i<g.back.length;i++){const v=g.back[i]?f:1;c.setXYZ(i,v,v,v);}c.needsUpdate=true;g.fade=t.fade;}
  G.sideM.color.set(t.side);G.tcap.geometry=g.cap;G.tside.geometry=g.side;G.tin.scale.set(s,s,dep);G.troot.rotation.set(t.pitch*D2R,t.yaw*D2R,t.roll*D2R,'XYZ');G.show(G.troot);
  // light: same controls as everything else, but levelled so a face-on title shows its true colour
  setLights(G.lr,L.lt,0);const nl=1/(.56+.52*Math.max(0,Math.cos(lt.ang*D2R)*Math.cos(lt.el*D2R)));G.lr.amb.intensity*=nl;G.lr.key.intensity*=nl;
  // camera: 1 unit = 1 canvas pixel at the middle of the letters, whatever the lens
  const bb=g.bb,hx0=Math.max(Math.abs(bb.x0),Math.abs(bb.x1))*s,hy0=Math.max(Math.abs(bb.y0),Math.abs(bb.y1))*s,Rs=Math.hypot(hx0,hy0,dep/2)||1,D=Rs/Math.tan((2.5+Math.max(0,Math.min(1,t.persp))*25.5)*D2R);
  // exact bounds straight from the letters (no pixel read-back, so turning stays quick)
  G.troot.updateMatrixWorld(true);const e=G.tin.matrixWorld.elements,P=g.cap.attributes.position.array;let mx0=1e9,mx1=-1e9,my0=1e9,my1=-1e9;
  for(let i=0;i<P.length;i+=3){const X=P[i],Y=P[i+1];for(let z=-.5;z<1;z+=1){const wz=e[2]*X+e[6]*Y+e[10]*z,f=D/Math.max(1,D-wz),px=(e[0]*X+e[4]*Y+e[8]*z)*f,py=(e[1]*X+e[5]*Y+e[9]*z)*f;if(px<mx0)mx0=px;if(px>mx1)mx1=px;if(py<my0)my0=py;if(py>my1)my1=py;}}
  let hx=Math.max(-mx0,mx1,1)+2,hy=Math.max(-my0,my1,1)+2,kk=k;const big=Math.max(hx,hy)*2*kk;if(big>4096)kk*=4096/big;const w=Math.max(2,Math.ceil(hx*2*kk)),h=Math.max(2,Math.ceil(hy*2*kk));hx=w/(2*kk);hy=h/(2*kk);
  const cam=G.pcam;cam.fov=2*Math.atan(hy/D)/D2R;cam.aspect=w/h;cam.near=Math.max(1,D-Rs*1.25);cam.far=D+Rs*1.25;cam.position.set(0,0,D);cam.lookAt(0,0,0);cam.updateProjectionMatrix();
  G.r.setSize(w,h,false);G.r.render(G.scene,cam);
  const X0=Math.max(0,Math.floor((mx0+hx)*kk)-1),X1=Math.min(w,Math.ceil((mx1+hx)*kk)+1),Y0=Math.max(0,Math.floor((hy-my1)*kk)-1),Y1=Math.min(h,Math.ceil((hy-my0)*kk)+1);let d=null;
  if(X1>X0&&Y1>Y0){const base=mk(X1-X0,Y1-Y0);base.getContext('2d').drawImage(G.r.domElement,-X0,-Y0);let c=base,pad=0;if(L.sw>0){const r=ring(c,L.sw*kk,L.stroke||'#000000');c=r.c;pad=r.pad;}d={c,k:kk,w:c.width/kk,h:c.height/kk,ox:((X0+X1)/2-w/2)/kk,oy:((Y0+Y1)/2-h/2)/kk};}
  TC.set(ck,{key,d});return d;}
const is3T=L=>L&&L.type==='text'&&L.t3&&L.t3.on;
function drawTitle3(x,L){let k=1;try{const m=x.getTransform(),sc=Math.sqrt(Math.abs(m.a*m.d-m.b*m.c));if(sc>1.2)k=Math.min(3,Math.round(sc*2)/2);}catch(e){}   // a scaled-up export gets a sharper render
  const d=titleDrawable(L,k);if(!d)return false;x.save();x.globalAlpha=L.op;if(L.blend&&L.blend!=='normal')x.globalCompositeOperation=L.blend;x.translate(L.x,L.y);x.rotate(rad(L.rot));if(L.ax&&L.ax!==1)x.scale(L.ax,1);if(L.flip||L.flipV)x.scale(L.flip?-1:1,L.flipV?-1:1);
  const X=d.ox-d.w/2,Y=d.oy-d.h/2;x.imageSmoothingQuality='high';
  if(L.glow>0){x.save();x.shadowColor=L.glowc||'#FFE14D';x.shadowBlur=L.glow;x.drawImage(d.c,X,Y,d.w,d.h);x.drawImage(d.c,X,Y,d.w,d.h);x.restore();}
  if(L.shadow){x.shadowColor='rgba(0,0,0,.45)';x.shadowBlur=L.size*.1;x.shadowOffsetY=L.size*.07;}x.drawImage(d.c,X,Y,d.w,d.h);x.restore();return true;}

/* ------------------------------------------------------------------ pixel art: assets */
const PXV=new Map();                             // img id -> edit count
const isPx=id=>{if(typeof id!=='string'||!id.startsWith('u:px'))return false;const i=IMG.get(id);return!!(i&&i.faces&&i.faces.length===1);};
const pxSrc=id=>{const i=IMG.get(id);if(!i)return null;if(isPx(id))return i.faces[0];if(/^u:/.test(id)&&!i.faces&&Math.max(i.c.width,i.c.height)<=128)return i.c;return null;};   // small uploads count as pixel art too
const pxList=()=>[...IMG.entries()].filter(([id])=>isPx(id));
function crisp(src,size){const s=Math.max(1,Math.floor(size/Math.max(src.width,src.height))),c=mk(src.width*s,src.height*s),x=c.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(src,0,0,c.width,c.height);return c;}
function savePx(id,name,grid){const up=crisp(grid,512),c=trim(up,0),copy=mk(grid.width,grid.height);copy.getContext('2d').drawImage(grid,0,0);const fresh=!id;if(fresh)id='u:px'+rid();
  IMG.set(id,{name:name||'Pixel art',c,faces:[copy],grp:null});PXV.set(id,(PXV.get(id)||0)+1);
  if(!fresh){try{savedKeys.delete('img:'+id);}catch(e){}for(const l of state.layers)if(l.img===id){outCache.delete(l.id);PC.delete(l.id);}}
  render();if(tab==='assets')buildPanel();buildProps();return id;}
function delPx(id){if(state.layers.some(l=>l.img===id)){toast('That drawing is on the canvas. Delete it there first.');return;}IMG.delete(id);PXV.delete(id);const m=PM.get(id);if(m){m.mesh.geometry.dispose();PM.delete(id);}render();buildPanel();}

/* ------------------------------------------------------------------ pixel art: 3D model */
const PM=new Map(),PC=new Map();let pver=0;
function pxMesh(id){const src=pxSrc(id);if(!src)return null;const ver=(PXV.get(id)||0)+'|'+src.width+'x'+src.height;let m=PM.get(id);if(m&&m.ver===ver)return m;if(m)m.mesh.geometry.dispose();
  if(!G.pxM)G.pxM=new THREE.MeshLambertMaterial({vertexColors:true});const grp=new THREE.Group(),mesh=new THREE.Mesh(extrudeGeo(src),G.pxM);grp.add(mesh);m={ver,mesh,grp,unit:1/Math.max(src.width,src.height),hw:src.width/Math.max(src.width,src.height)/2,hh:src.height/Math.max(src.width,src.height)/2};PM.set(id,m);return m;}
function pxDrawable(L){if(!G.init())return null;const m=pxMesh(L.img);if(!m)return null;const th=Math.max(1,L.thick||1),key=JSON.stringify([L.img,m.ver,L.yaw,L.pitch,L.roll,th,L.lt]),hit=PC.get(L.id);if(hit&&hit.key===key)return hit.d;sweep(PC);
  m.mesh.scale.set(1,1,th);m.grp.rotation.set(rad(L.pitch||0),rad(L.yaw||0),rad(L.roll||0),'XYZ');G.show(m.grp);setLights(G.lr,L.lt,0);
  const PPU=384,R=Math.hypot(m.hw,m.hh,th*m.unit/2)*1.04,S=Math.min(2048,Math.ceil(R*2*PPU)),half=S/(2*PPU),cam=G.ocam;cam.left=-half;cam.right=half;cam.top=half;cam.bottom=-half;cam.updateProjectionMatrix();
  const cr=G.shot(S,S,cam),d=cr?{c:cr.c,ox:cr.x0+cr.c.width/2-S/2,oy:cr.y0+cr.c.height/2-S/2,ax:S/2,ay:S/2,v:'p'+(++pver)}:null;PC.set(L.id,{key,d});return d;}
function pxTo3D(L){const hh=box(L).h;L.p3=true;L.yaw=L.yaw??-32;L.pitch=L.pitch??14;L.roll=L.roll||0;L.thick=L.thick||1;const d=pxDrawable(L);if(d)L.s=hh/d.c.height;else delete L.p3;render();buildProps();}
function pxToFlat(L){const hh=box(L).h;delete L.p3;L.s=hh/IMG.get(L.img).c.height;render();buildProps();}
function addPx(id,as3D){const L=addImg(id);if(as3D)pxTo3D(L);return L;}

/* ------------------------------------------------------------------ pixel art: the editor */
const PAL=['#F9FFFE','#9D9D97','#474F52','#1D1D21','#835432','#B02E26','#F9801D','#FED83D','#80C71F','#5E7C16','#169C9C','#3AB3DA','#3C44AA','#8932B8','#C74EBD','#F38BAA',
  '#7CBD6B','#4A7A32','#866043','#5C4530','#7D7D7D','#5A5A5A','#3D3D43','#DBCFA3','#B8945F','#6B4F2D','#3E2912','#D7CB8D','#3F76E4','#2A4FB0','#E25822','#FFB21E',
  '#FDF55F','#E9B115','#D8D8D8','#A8A8A8','#4AEDD9','#1AAAA5','#17DD62','#0B8A3C','#FF2A1A','#8F0F06','#1F4FA8','#443A3B','#15101F','#6F3535','#DBDE9E','#A97DA9',
  '#8E6ACB','#C06C4F','#C68E6C','#A8704F','#DB2F1A','#5DBB4B','#A5C8F5','#E3DDC8'];
const SIZES=[8,16,24,32,48,64,96,128];
const TOOLS=[['pencil','Pencil','B'],['eraser','Eraser','E'],['fill','Fill','G'],['line','Line','L'],['rect','Box','R'],['circle','Circle','C'],['pick','Pick colour','I']];
const CSS=`#pxed{position:fixed;inset:0;z-index:80;background:rgba(33,32,28,.32);display:grid;place-items:center;padding:16px}
#pxed .pxbox{background:var(--bg);border:1px solid var(--line);border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.18);padding:18px 20px 16px;max-width:100%;max-height:100%;overflow:auto;font-size:14px;line-height:22px;outline:none}
#pxed .pxtop{display:flex;gap:12px;align-items:center;margin-bottom:12px}
#pxed .pxtop input{flex:1;min-width:0;border:0;border-bottom:1px solid var(--line);background:none;padding:2px 0;outline:none;font-weight:500;font-size:16px}
#pxed .pxtop input:focus{border-bottom-color:var(--accent)}
#pxed select{border:1px solid var(--line);background:#fff;border-radius:4px;padding:2px 6px;font-size:14px}
#pxed .pxbody{display:flex;gap:18px;flex-wrap:wrap}
#pxed .pxmain{display:flex;flex-direction:column;gap:8px;min-width:0}
#pxed .pxbar{display:flex;gap:8px 12px;flex-wrap:wrap;align-items:center}
#pxview{display:block;border:1px solid var(--line);border-radius:4px;touch-action:none;cursor:crosshair;background:#fff;max-width:100%}
#pxed .pxside{width:212px;flex:1 1 212px;max-width:300px}
#pxed .pxside p{margin:12px 0 6px;font-size:13px;color:var(--mute)}
#pxed .pxpal{display:grid;grid-template-columns:repeat(8,1fr);gap:3px}
#pxed .pxpal button{aspect-ratio:1;border:1px solid rgba(0,0,0,.14);border-radius:3px;padding:0;cursor:pointer}
#pxed .pxpal button.on{box-shadow:0 0 0 2px var(--bg),0 0 0 3px var(--ink)}
#pxed .pxcur{display:flex;align-items:center;gap:10px;color:var(--sub)}
#pxed .pxcur input[type=color]{width:44px;height:30px;border:1px solid var(--line);border-radius:4px;padding:0;background:none;cursor:pointer}
#pxed .pxfoot{display:flex;gap:10px 14px;align-items:center;margin-top:14px;flex-wrap:wrap}
#pxed .pxfoot .sp{flex:1}
#pxed .pxbtn{border:1px solid var(--line);background:#fff;border-radius:6px;padding:3px 12px;cursor:pointer;font-size:14px;line-height:22px}
#pxed .pxbtn:hover{border-color:#CFCFCA}
#pxed .pxbtn.k{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.tw .pxe{position:absolute;top:-7px;left:-7px;height:20px;border-radius:10px;border:0;background:var(--ink);color:var(--bg);font-size:11px;line-height:20px;padding:0 7px;cursor:pointer;display:none;z-index:31}
.tw:hover .pxe{display:block}
.tile canvas.pxt{image-rendering:pixelated}`;
let cssIn=false;const css=()=>{if(cssIn)return;cssIn=true;document.head.append(el('style',{textContent:CSS}));};
let ED=null,lastCol='#3AB3DA';
function openEditor(id,onSave){if(ED)return;css();const src=id&&isPx(id)?IMG.get(id).faces[0]:null;
  let N=src?Math.max(src.width,src.height):16,pc=mk(N,N),px=pc.getContext('2d',{willReadFrequently:true});if(src)px.drawImage(src,0,0);let im=px.getImageData(0,0,N,N);
  let tool='pencil',col=lastCol,filled=false,grid=true,dirty=false,armed=false,hover=null,stroke=null;const undo=[],redo=[],recent=[];
  const nameIn=el('input',{value:id?IMG.get(id).name:'Pixel art',placeholder:'Name',spellcheck:false,maxLength:40});
  const sizeSel=el('select',{title:'Grid size'},...SIZES.map(n=>el('option',{value:n,selected:n===N},n+' × '+n)));
  const VS=Math.max(220,Math.min(512,innerHeight-290,innerWidth<760?innerWidth-76:innerWidth-340)),dpr=Math.min(2,devicePixelRatio||1),view=el('canvas',{id:'pxview',width:Math.round(VS*dpr),height:Math.round(VS*dpr)});view.style.width=view.style.height=VS+'px';const vx2=view.getContext('2d');
  const rgba=h=>{const n=parseInt(h.slice(1),16);return[n>>16,n>>8&255,n&255,255];},hex=(r,g,b)=>'#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
  const at=(x,y)=>{const o=(y*N+x)*4,d=im.data;return[d[o],d[o+1],d[o+2],d[o+3]];},put=(x,y,c)=>{if(x<0||y<0||x>=N||y>=N)return;const o=(y*N+x)*4,d=im.data;d[o]=c[0];d[o+1]=c[1];d[o+2]=c[2];d[o+3]=c[3];};
  const snap=()=>{undo.push({n:N,d:im.data.slice()});if(undo.length>80)undo.shift();redo.length=0;dirty=true;armed=false;};
  const load=s=>{if(s.n!==N){N=s.n;pc.width=pc.height=N;im=px.createImageData(N,N);sizeSel.value=N;}im.data.set(s.d);flush();};
  const flush=()=>{px.putImageData(im,0,0);paint();};
  const doUndo=()=>{if(!undo.length)return;redo.push({n:N,d:im.data.slice()});load(undo.pop());},doRedo=()=>{if(!redo.length)return;undo.push({n:N,d:im.data.slice()});load(redo.pop());};
  const lineCells=(x0,y0,x1,y1)=>{const o=[],dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1;let e=dx+dy,g=0;for(;g++<600;){o.push([x0,y0]);if(x0===x1&&y0===y1)break;const e2=2*e;if(e2>=dy){e+=dy;x0+=sx;}if(e2<=dx){e+=dx;y0+=sy;}}return o;};
  const shapeCells=(t,a,b)=>{if(t==='line')return lineCells(a[0],a[1],b[0],b[1]);const x0=Math.min(a[0],b[0]),x1=Math.max(a[0],b[0]),y0=Math.min(a[1],b[1]),y1=Math.max(a[1],b[1]),o=[];
    if(t==='rect'){for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(filled||x===x0||x===x1||y===y0||y===y1)o.push([x,y]);return o;}
    const cx=(x0+x1+1)/2,cy=(y0+y1+1)/2,rx=(x1-x0+1)/2,ry=(y1-y0+1)/2,inE=(x,y)=>x>=x0&&x<=x1&&y>=y0&&y<=y1&&((x+.5-cx)/rx)**2+((y+.5-cy)/ry)**2<=1.0001;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(inE(x,y)&&(filled||!inE(x-1,y)||!inE(x+1,y)||!inE(x,y-1)||!inE(x,y+1)))o.push([x,y]);return o;};
  const flood=(x,y,c)=>{const t=at(x,y);if(t.every((v,i)=>v===c[i])||(t[3]===0&&c[3]===0))return;const same=(i,j)=>{const q=at(i,j);return t[3]===0?q[3]===0:q[0]===t[0]&&q[1]===t[1]&&q[2]===t[2]&&q[3]===t[3];},st=[[x,y]];
    while(st.length){const[i,j]=st.pop();if(i<0||j<0||i>=N||j>=N||!same(i,j))continue;put(i,j,c);st.push([i+1,j],[i-1,j],[i,j+1],[i,j-1]);}};
  const useCol=()=>{lastCol=col;const k=recent.indexOf(col);if(k>=0)recent.splice(k,1);recent.unshift(col);if(recent.length>8)recent.pop();drawSide();};
  function paint(){const S=view.width,c=S/N;vx2.setTransform(1,0,0,1,0,0);vx2.clearRect(0,0,S,S);const blk=Math.max(1,Math.ceil(8*dpr/c)),bs=c*blk;vx2.fillStyle='#FFFFFF';vx2.fillRect(0,0,S,S);vx2.fillStyle='#EFEFEC';for(let y=0;y*bs<S;y++)for(let x=(y&1);x*bs<S;x+=2)vx2.fillRect(x*bs,y*bs,bs,bs);
    vx2.imageSmoothingEnabled=false;vx2.drawImage(pc,0,0,S,S);
    if(stroke&&stroke.a&&stroke.b){vx2.fillStyle=col;for(const[x,y]of shapeCells(tool,stroke.a,stroke.b))vx2.fillRect(x*c,y*c,c,c);}
    if(grid&&c>=5*dpr){vx2.strokeStyle='rgba(33,32,28,.13)';vx2.lineWidth=1;vx2.beginPath();for(let i=1;i<N;i++){const p=Math.round(i*c)+.5;vx2.moveTo(p,0);vx2.lineTo(p,S);vx2.moveTo(0,p);vx2.lineTo(S,p);}vx2.stroke();}
    if(hover&&!stroke){vx2.strokeStyle='rgba(33,32,28,.75)';vx2.lineWidth=Math.max(1,dpr);vx2.strokeRect(hover[0]*c+.5,hover[1]*c+.5,c-1,c-1);}}
  const cell=e=>{const r=view.getBoundingClientRect();return[Math.max(0,Math.min(N-1,Math.floor((e.clientX-r.left)/r.width*N))),Math.max(0,Math.min(N-1,Math.floor((e.clientY-r.top)/r.height*N)))];};
  const pick=p=>{const q=at(p[0],p[1]);if(q[3]){col=hex(q[0],q[1],q[2]);useCol();}};
  view.addEventListener('pointerdown',e=>{if(e.button>1&&e.button!==2)return;e.preventDefault();view.setPointerCapture(e.pointerId);const p=cell(e);
    if(e.altKey||e.button===2||tool==='pick'){pick(p);if(tool==='pick')setTool('pencil');return;}
    if(tool==='fill'){snap();flood(p[0],p[1],rgba(col));useCol();flush();return;}
    snap();if(tool==='pencil'||tool==='eraser'){stroke={last:p};put(p[0],p[1],tool==='eraser'?[0,0,0,0]:rgba(col));if(tool==='pencil')useCol();flush();}else{stroke={a:p,b:p};paint();}});
  view.addEventListener('pointermove',e=>{const p=cell(e);hover=p;if(!stroke){paint();return;}
    if(stroke.last){const c=tool==='eraser'?[0,0,0,0]:rgba(col);for(const[x,y]of lineCells(stroke.last[0],stroke.last[1],p[0],p[1]))put(x,y,c);stroke.last=p;flush();}else{stroke.b=p;paint();}});
  const end=()=>{if(!stroke)return;if(stroke.a){const c=rgba(col);for(const[x,y]of shapeCells(tool,stroke.a,stroke.b))put(x,y,c);useCol();}stroke=null;flush();};
  view.addEventListener('pointerup',end);view.addEventListener('pointercancel',end);view.addEventListener('pointerleave',()=>{hover=null;if(!stroke)paint();});view.addEventListener('contextmenu',e=>e.preventDefault());
  function resize(n){if(n===N)return;snap();const old=mk(N,N);old.getContext('2d').putImageData(im,0,0);const off=Math.floor((n-N)/2);N=n;pc.width=pc.height=N;px.clearRect(0,0,N,N);px.drawImage(old,off,off);im=px.getImageData(0,0,N,N);paint();}
  sizeSel.onchange=()=>resize(+sizeSel.value);
  const fileIn=el('input',{type:'file',accept:'image/*'});fileIn.onchange=async()=>{const f=fileIn.files[0];fileIn.value='';if(!f)return;try{const b=await createImageBitmap(f);snap();const s=Math.min(N/b.width,N/b.height),w=Math.max(1,Math.round(b.width*s)),h=Math.max(1,Math.round(b.height*s));px.clearRect(0,0,N,N);px.imageSmoothingEnabled=b.width>N*2;px.imageSmoothingQuality='high';px.drawImage(b,Math.floor((N-w)/2),Math.floor((N-h)/2),w,h);im=px.getImageData(0,0,N,N);for(let i=3;i<im.data.length;i+=4)im.data[i]=im.data[i]>=128?255:0;flush();}catch(e){toast('That picture could not be read');}};
  const toolBar=el('span',{class:'seg'}),optBar=el('span',{class:'pxbar'}),side=el('div',{class:'pxside'});
  function setTool(t){tool=t;drawBars();}
  function drawBars(){toolBar.innerHTML='';for(const[t,n,k]of TOOLS)toolBar.append(el('button',{className:tool===t?'on':'',title:n+' ('+k+')',onclick:()=>setTool(t)},t==='pick'?'Pick':n));
    optBar.innerHTML='';if(tool==='rect'||tool==='circle'){const s=el('span',{class:'seg'});for(const[v,n]of[[false,'Outline'],[true,'Filled']])s.append(el('button',{className:filled===v?'on':'',onclick:()=>{filled=v;drawBars();}},n));optBar.append(s);}
    optBar.append(el('button',{class:'link',title:'Undo (⌘Z)',onclick:doUndo},'Undo'),el('button',{class:'link',title:'Redo (⇧⌘Z)',onclick:doRedo},'Redo'),el('button',{class:'link',onclick:()=>{snap();im.data.fill(0);flush();}},'Clear'),el('button',{class:'link'+(grid?' go':''),onclick:()=>{grid=!grid;drawBars();paint();}},'Grid'));}
  function drawSide(){side.innerHTML='';const ci=el('input',{type:'color',value:col});ci.oninput=()=>{col=ci.value.toUpperCase();lastCol=col;[...side.querySelectorAll('.pxpal button')].forEach(b=>b.classList.toggle('on',b.dataset.c===col));};ci.onchange=()=>{if(tool==='eraser'||tool==='pick')setTool('pencil');};
    const sw=list=>el('div',{class:'pxpal'},...list.map(c=>{const b=el('button',{className:c===col?'on':'',title:c,onclick:()=>{col=c;lastCol=c;if(tool==='eraser'||tool==='pick')setTool('pencil');drawSide();}});b.style.background=c;b.dataset.c=c;return b;}));
    side.append(...[el('div',{class:'pxcur'},ci,el('span',{},'Colour')),recent.length?el('p',{},'Just used'):null,recent.length?sw(recent):null,el('p',{},'Minecraft colours'),sw(PAL),el('p',{},'Hold Alt and click to pick a colour from your drawing.')].filter(Boolean));}
  const hasInk=()=>{for(let i=3;i<im.data.length;i+=4)if(im.data[i])return true;return false;};
  function save(mode){if(!hasInk()){toast('Draw something first');return;}const nid=savePx(id,nameIn.value.trim()||'Pixel art',pc);close(true);if(mode==='flat')addPx(nid,false);else if(mode==='3d')addPx(nid,true);else toast(id?'Drawing updated':'Saved to Pixel art');if(onSave)onSave(nid);scheduleSave();}
  function close(force){if(!force&&dirty&&!armed){armed=true;toast('Not saved. Press Cancel again to close.');return;}removeEventListener('keydown',onKey,true);ov.remove();ED=null;}
  function onKey(e){const typing=/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&e.target.type!=='color';e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();if(stroke){stroke=null;doUndo();redo.pop();return;}close();return;}if(typing){if(e.key==='Enter')e.target.blur();return;}
    const mod=e.metaKey||e.ctrlKey,k=e.key.toLowerCase();if(mod&&k==='z'){e.preventDefault();e.shiftKey?doRedo():doUndo();return;}if(mod&&k==='y'){e.preventDefault();doRedo();return;}if(mod&&k==='s'){e.preventDefault();save();return;}if(mod)return;
    const t=TOOLS.find(t=>t[2].toLowerCase()===k);if(t){e.preventDefault();setTool(t[0]);}else if(/^(Backspace|Delete)$/.test(e.key))e.preventDefault();}
  const box0=el('div',{class:'pxbox',tabIndex:-1},
    el('div',{class:'pxtop'},nameIn,sizeSel,el('button',{class:'link',title:'Close',onclick:()=>close()},'Close')),
    el('div',{class:'pxbody'},el('div',{class:'pxmain'},el('div',{class:'pxbar'},toolBar),optBar,view),side),
    el('div',{class:'pxfoot'},el('button',{class:'link',onclick:()=>fileIn.click()},'Start from a picture'),fileIn,el('span',{class:'sp'}),el('button',{class:'pxbtn',onclick:()=>close()},'Cancel'),
      id?el('button',{class:'pxbtn k',onclick:()=>save()},'Save'):el('button',{class:'pxbtn',onclick:()=>save()},'Save'),
      id?null:el('button',{class:'pxbtn',onclick:()=>save('3d'),title:'Save it and put a turnable 3D model on the canvas'},'Add as 3D'),id?null:el('button',{class:'pxbtn k',onclick:()=>save('flat')},'Add to canvas')));
  const ov=el('div',{id:'pxed',onpointerdown:e=>{if(e.target===ov)close();}},box0);
  drawBars();drawSide();document.body.append(ov);addEventListener('keydown',onKey,true);box0.focus();paint();
  ED={get N(){return N;},get tool(){return tool;},setTool,setColor:c=>{col=c;drawSide();},resize:n=>{sizeSel.value=n;resize(n);},save,close,undo:doUndo,redo:doRedo,view,data:()=>im.data,setFilled:v=>{filled=!!v;}};return ED;}

/* ------------------------------------------------------------------ plugging into the editor */
const _drawLayer=window.drawLayer,_box=window.box,_drawable=window.drawable,_buildProps=window.buildProps,_buildPanel=window.buildPanel;
window.drawLayer=function(x,L){if(is3T(L)){try{if(drawTitle3(x,L))return;}catch(e){console.warn('3D title',e);}}return _drawLayer(x,L);};
window.box=function(L){if(is3T(L)){let d=null;try{d=titleDrawable(L,1);}catch(e){}if(d){const ax=L.ax||1;return{w:d.w*ax,h:d.h,ox:d.ox*ax*(L.flip?-1:1),oy:d.oy*(L.flipV?-1:1)};}}return _box(L);};
window.drawable=function(L){if(L&&L.type==='img'&&L.p3){try{const d=pxDrawable(L);if(d)return d;}catch(e){console.warn('3D pixel art',e);}}return _drawable(L);};

const darker=h=>{const n=parseInt(String(h||'#888888').slice(1),16)||0;return'#'+[n>>16,n>>8&255,n&255].map(v=>Math.round(v*.5).toString(16).padStart(2,'0')).join('');};
function titleSecs(L){const t=()=>({...T0,...(L.t3||{})}),S=(k,v)=>{L.t3={...t(),[k]:v};},on=is3T(L);
  const kids=[row('3D letters',check(()=>on,v=>{L.t3=v?{...T0,side:darker(L.fill),...(L.t3||{}),on:true}:{...t(),on:false};}))];
  if(on)kids.push(row('Turn',range(()=>t().yaw,v=>S('yaw',v),-180,180)),row('Tilt',range(()=>t().pitch,v=>S('pitch',v),-85,85)),row('Spin',range(()=>t().roll,v=>S('roll',v),-180,180)),row('Depth',range(()=>t().depth,v=>S('depth',v),0,150)),
    row('Side colour',color(()=>t().side,v=>S('side',v))),row('Side shade',range(()=>t().fade,v=>S('fade',v),0,1,.01)),row('Lens',range(()=>t().persp,v=>S('persp',v),0,1,.01)),
    el('p',{class:'note'},'Fill, gradient, outline and shadow above still work.'),el('div',{class:'acts'},el('button',{class:'link',onclick:()=>{L.t3={...t(),yaw:T0.yaw,pitch:T0.pitch,roll:0};render();buildProps();}},'Reset angle'),el('button',{class:'link',onclick:()=>{L.t3={...t(),yaw:0,pitch:0,roll:0};render();buildProps();}},'Face front')));
  else kids.push(el('p',{class:'note'},'Turn your title into real block letters you can turn and tilt.'));
  return[sec('3D',kids),on?lightSec(L):null];}
function pxSecs(L){const out=[],R=(lab,key,min,max,step)=>row(lab,range(()=>L[key]||0,v=>L[key]=v,min,max,step)),edit=isPx(L.img)?el('button',{class:'link',onclick:()=>openEditor(L.img)},'Edit drawing'):null;
  if(L.p3)out.push(sec('3D',[R('Turn','yaw',-180,180),R('Tilt','pitch',-90,90),R('Spin','roll',-180,180),row('Thickness',range(()=>L.thick||1,v=>L.thick=v,1,16)),el('div',{class:'acts'},el('button',{class:'link',onclick:()=>{Object.assign(L,{yaw:0,pitch:0,roll:0});render();buildProps();}},'Reset angle'),el('button',{class:'link',onclick:()=>pxToFlat(L)},'Make flat'),edit)]),lightSec(L));
  else out.push(el('div',{class:'acts'},el('button',{class:'link go',onclick:()=>pxTo3D(L)},'Make 3D (turnable)'),edit));return out;}
function injectProps(){const P=$('#props'),L=sel();if(!P||!L||multiSel().length>1)return;const ds=[...P.querySelectorAll(':scope > details')],find=n=>ds.find(d=>d.firstChild&&d.firstChild.textContent===n);
  if(L.type==='text'){const kids=titleSecs(L).filter(Boolean),after=find('Text'),ref=after?after.nextSibling:null;for(const k of kids)P.insertBefore(k,ref);}
  else if(L.type==='img'&&pxSrc(L.img)&&window.THREE){const kids=pxSecs(L),ref=find('Look')||find('Arrange')||null;for(const k of kids)P.insertBefore(k,ref);}}
window.buildProps=function(){_buildProps.apply(this,arguments);try{injectProps();}catch(e){console.warn('3D props',e);}};
function injectPanel(){if(tab!=='assets')return;const P=$('#panel');if(!P)return;css();const list=pxList(),kids=[el('h2',{},'Pixel art'),
    list.length?el('div',{class:'thumbs'},...list.map(([id,i])=>{const t=mk(96,96),tx=t.getContext('2d'),ts=Math.min(96/i.c.width,96/i.c.height);tx.imageSmoothingEnabled=false;tx.drawImage(i.c,(96-i.c.width*ts)/2,(96-i.c.height*ts)/2,i.c.width*ts,i.c.height*ts);t.className='pxt';const w=tileEl({tip:i.name,drag:{t:'asset',id},onclick:()=>addAsset(id),del:()=>delPx(id)},t);w.append(el('button',{className:'pxe',title:'Edit this drawing',onclick:e=>{e.stopPropagation();openEditor(id);}},'Edit'));return w;})):null,
    el('div',{class:'list',style:list.length?'margin-top:10px':''},el('button',{onclick:()=>openEditor()},'Draw pixel art',el('small',{},'8 to 128 pixels'))),
    list.length?null:el('p',{class:'note'},'Draw your own item or logo. Use it flat, or as a 3D model you can turn.')].filter(Boolean);
  const ref=[...P.querySelectorAll(':scope > h2')].find(h=>h.textContent!=='Texture pack');for(const k of kids)P.insertBefore(k,ref);}
window.buildPanel=function(){_buildPanel.apply(this,arguments);try{injectPanel();}catch(e){console.warn('pixel art panel',e);}};

/* presets: flat styles switch 3D off, the new ones switch it on */
for(const s of STYLES)if(!('t3' in s[1]))s[1].t3=null;
STYLES.push(['Blocks 3D',{font:'__pixel',fill:'#FFFFFF',fill2:'#C9D2DC',stroke:'#16181D',sw:6,depth:0,shadow:true,grad:true,t3:{...T0,on:true,yaw:-18,pitch:12,depth:26,side:'#6C7480'}}],
  ['Gold 3D',{font:'Lilita One',fill:'#FFF2A8',fill2:'#F5A300',stroke:'#3A2200',sw:8,depth:0,shadow:true,grad:true,t3:{...T0,on:true,yaw:20,pitch:-10,depth:30,side:'#B35A00',fade:.45}}],
  ['Hero 3D',{font:'Impact',fill:'#FF5A4D',fill2:'#C2121F',stroke:'#FFFFFF',sw:8,depth:0,shadow:true,grad:true,t3:{...T0,on:true,yaw:-30,pitch:14,roll:-3,depth:36,side:'#5A0008',persp:.6}}]);

window.RBT3={T0,titleDrawable,geoFor,openEditor,savePx,delPx,isPx,pxSrc,pxTo3D,pxToFlat,addPx,pxDrawable,get editor(){return ED;},G};
try{render();if(booted){buildPanel();buildProps();}}catch(e){}
})();
