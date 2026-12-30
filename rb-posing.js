/* Renderblender — posing: elbows, knees, waist + Army crowds.
   Loaded AFTER the editor's inline script (it reads the editor's globals: T, P0, POSES, JOINTS, VOX, state ...).
   Everything here is additive: it wraps a few editor functions instead of editing them, so app.html only needs the <script> tag.
   Wrapped: T.makeRig, T.apply, solveJoint, buildProps, drawLayer, draw, box, setInWorld, worldActs, VOX.placeActors.
   New pose keys (all default 0, so old designs look the same): reb leb (elbows), rat lat (arm twist), rkn lkn (knees), bend (waist), hip (lower-body twist).
   New layer field: L.army = {shape, cols, rows, layers, sp, mess, seed, face, turn, tilt, depth, rise, regs, gap, lead, outline, shadow}. */
(function(){
'use strict';
if(typeof T==='undefined'||typeof P0==='undefined'||!window.THREE){return;}
const RAD=Math.PI/180,cl=(v,a,b)=>Math.max(a,Math.min(b,v));
function rnd(a,b,c){let h=(Math.imul(a|0,374761393)+Math.imul(b|0,668265263)+Math.imul(c|0,1442695041))|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967295;}

/* ================= 1. bendy rig ================= */
const NEW_KEYS={reb:0,leb:0,rat:0,lat:0,rkn:0,lkn:0,bend:0,hip:0};
Object.assign(P0,NEW_KEYS);

function setUV(g,R,tw,th){const a=g.attributes.uv;R.forEach(([x,y,rw,rh],i)=>{const u0=x/tw,u1=(x+rw)/tw,v0=1-y/th,v1=1-(y+rh)/th;a.setXY(i*4,u0,v0);a.setXY(i*4+1,u1,v0);a.setXY(i*4+2,u0,v1);a.setXY(i*4+3,u1,v1);});a.needsUpdate=true;return g;}
/* one half of a skin box. rows r0..r1 of the side faces; the cut end is flat (not puffed out) and either shows the
   pixel row at the cut (cap:true, used by the solid base layer) or has no face at all (overlay + armour). */
function half(o){const i=o.i||0,hh=o.yb-o.ya,e=o.bot&&!o.top?.03:0,Ht=hh+e+i*((o.top?1:0)+(o.bot?1:0)),g=new THREE.BoxGeometry(o.w+2*i,Ht,o.d+2*i),{U,V,w,d}=o,rows=o.r1-o.r0,sy=V+d+o.r0,strip=y=>[U+d,y,w,1];
  setUV(g,[[U+d+w,sy-e,d,rows+e],[U,sy-e,d,rows+e],o.top?[U+d,V,w,d]:strip(sy),o.bot?[U+d+w,V,w,d]:strip(sy+rows-1),[U+d,sy-e,w,rows+e],[U+d+w+d,sy-e,w,rows+e]],o.tw||64,o.th||64);   // the tucked-in sliver shows the row above, same as the piece it hides in
  if(!o.cap){const drop=[];if(!o.top)drop.push(2);if(!o.bot)drop.push(3);g.setIndex(Array.from(g.index.array).filter((_,n)=>!drop.includes(Math.floor(n/6))));}
  const m=new THREE.Mesh(g,o.mat);m.position.y=(o.ya+o.yb)/2+e/2+i*((o.top?1:0)-(o.bot?1:0))/2;return m;}   // e: the lower piece tucks a hair into the upper one so no seam shows
/* the little wedge that fills the outside of a bent joint, textured from the pixel row at the cut */
function mkWedge(par,y,o){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(30),3));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(30),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(20),2));g.setIndex(new THREE.BufferAttribute(new Uint16Array(12),1));
  g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),Math.hypot(o.w/2,o.hd*1.5));g.boundingBox=new THREE.Box3(new THREE.Vector3(-o.w/2,-o.hd,-o.hd),new THREE.Vector3(o.w/2,o.hd,o.hd));
  const m=new THREE.Mesh(g,o.mat);m.position.set(0,y,0);m.visible=false;m.userData.wg=o;par.add(m);return m;}
function setWedge(m,phi){if(m.userData.phi===phi)return;m.userData.phi=phi;if(Math.abs(phi)<.008){m.visible=false;return;}m.visible=true;
  const o=m.userData.wg,g=m.geometry,P=g.attributes.position.array,N=g.attributes.normal.array,UV=g.attributes.uv.array,I=g.index.array,sn=Math.sin(phi),cs=Math.cos(phi),zs=o.s*sn>0?-1:1,hd=o.hd,hw=o.w/2,pz=zs*hd,cy=-zs*hd*sn,cz=zs*hd*cs;
  [[-hw,0,pz],[hw,0,pz],[hw,cy,cz],[-hw,cy,cz],[-hw,0,0],[-hw,0,pz],[-hw,cy,cz],[hw,0,0],[hw,0,pz],[hw,cy,cz]].forEach((v,i)=>{P[i*3]=v[0];P[i*3+1]=v[1];P[i*3+2]=v[2];});
  let ny=-(cz-pz),nz=cy,fl=false;if(ny*cy/2+nz*(pz+cz)/2<0){ny=-ny;nz=-nz;fl=true;}const nl=Math.hypot(ny,nz)||1;ny/=nl;nz/=nl;
  for(let i=0;i<10;i++){N[i*3]=i<4?0:i<7?-1:1;N[i*3+1]=i<4?ny:0;N[i*3+2]=i<4?nz:0;}
  I.set(fl?[0,2,1,0,3,2]:[0,1,2,0,2,3],0);I.set(sn<0?[4,5,6,7,9,8]:[4,6,5,7,8,9],6);
  const{U,V,d,wp}=o,v=1-(V+d+o.cut-.5)/64,fx=zs>0?U+d:U+d+wp+d,uL=(zs>0?fx+.02:fx+wp-.02)/64,uR=(zs>0?fx+wp-.02:fx+.02)/64,sl=(zs>0?U+d-.5:U+.5)/64,sr=(zs>0?U+d+wp+.5:U+d+wp+d-.5)/64;
  [uL,uR,uR,uL,sl,sl,sl,sr,sr,sr].forEach((u,i)=>{UV[i*2]=u;UV[i*2+1]=v;});
  g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=g.attributes.uv.needsUpdate=g.index.needsUpdate=true;}

function bendify(R,slim,M){
  const isPart=o=>o&&o.isGroup&&o.children.length===2&&o.children.every(c=>c.isMesh);
  for(const k of['ra','la','rl','ll','upper'])if(!R[k]||!isPart(R[k].children[0]))return false;   // a rig we don't know: leave it alone
  const aw=slim?3:4,armSet=new Set(R.arm),gone=new Set(),W={};
  const armour=(par,part,spec)=>{const m=half({...spec,tw:64,th:32,cap:false});m.visible=false;m.userData.part=part;par.add(m);R.arm.push(m);return m;};
  const strip=g=>{const kids=[...g.children];g.remove(kids[0]);for(const c of kids)if(armSet.has(c)){g.remove(c);gone.add(c);if(c.geometry)c.geometry.dispose();}};
  const tip=(g,y)=>{const o=new THREE.Object3D();o.position.set(0,y,0);g.add(o);return o;};
  // arms + legs: yTop = top of the limb in its own group, cut 6 below it
  const limb=(key,w,yTop,uv,ouv,gear)=>{const g=R[key],cut=yTop-6,g2=new THREE.Group();strip(g);g2.position.set(0,cut,0);
    const sk=(mat,U,V,i,cap)=>{g.add(half({w,d:4,U,V,r0:0,r1:6,ya:cut,yb:yTop,i,top:true,cap,mat}));g2.add(half({w,d:4,U,V,r0:6,r1:12,ya:-6,yb:0,i,bot:true,cap,mat}));};
    sk(M.base,uv[0],uv[1],0,true);sk(M.over,ouv[0],ouv[1],.25,false);
    for(const[U,V,i,mat,part]of gear){armour(g,part,{w:4,d:4,U,V,r0:0,r1:6,ya:cut,yb:yTop,i,top:true,mat});armour(g2,part,{w:4,d:4,U,V,r0:6,r1:12,ya:-6,yb:0,i,bot:true,mat});}
    g.add(g2);R[key+'2']=g2;const t=R.tips[key];if(t&&t.parent===g){g2.add(t);t.position.y-=cut;}
    W[key]=[mkWedge(g,cut,{w,hd:2,s:-1,U:uv[0],V:uv[1],d:4,wp:w,cut:6,mat:M.base}),mkWedge(g,cut,{w:w+.5,hd:2.25,s:-1,U:ouv[0],V:ouv[1],d:4,wp:w,cut:6,mat:M.over})];return g2;};
  const A1=[[40,16,1,M.armA,'chest']],LG=[[0,16,.5,M.armL,'legs'],[0,16,1,M.armA,'boots']];
  limb('ra',aw,2,[40,16],[40,32],A1);limb('la',aw,2,[32,48],[48,48],A1);limb('rl',4,0,[0,16],[0,32],LG);limb('ll',4,0,[16,48],[0,48],LG);
  R.ra.rotation.order=R.la.rotation.order='XZY';   // lets the arm twist about its own length; with no twist this is the same as before
  // held items: the editor positions them in the old arm's space, so keep that space and hang it off the forearm
  for(const[k,a]of[['hold','ra'],['off','la']]){const h=R[k];if(h&&h.parent===R[a]){const s=new THREE.Group();s.position.set(0,4,0);R[a+'2'].add(s);s.add(h);}}
  R.tips.re=tip(R.ra2,0);R.tips.le=tip(R.la2,0);R.tips.rk=tip(R.rl2,0);R.tips.lk=tip(R.ll2,0);
  // body: chest (rows 0-6) turns at the waist, lower body (rows 6-12) stays with the hips
  const up=R.upper,kids=[...up.children];strip(up);const chest=new THREE.Group(),lower=new THREE.Group();chest.position.set(0,6,0);
  for(const c of kids.slice(1))if(!gone.has(c)){chest.add(c);c.position.y-=6;}
  const body=(mat,U,V,i,cap)=>{chest.add(half({w:8,d:4,U,V,r0:0,r1:6,ya:0,yb:6,i,top:true,cap,mat}));lower.add(half({w:8,d:4,U,V,r0:6,r1:12,ya:0,yb:6,i,bot:true,cap,mat}));};
  body(M.base,16,16,0,true);body(M.over,16,32,.25,false);
  for(const[i,mat,part]of[[1,M.armA,'chest'],[.5,M.armL,'legs']]){armour(chest,part,{w:8,d:4,U:16,V:16,r0:0,r1:6,ya:0,yb:6,i,top:true,mat});armour(lower,part,{w:8,d:4,U:16,V:16,r0:6,r1:12,ya:0,yb:6,i,bot:true,mat});}
  up.add(lower,chest);R.chest=chest;R.lower=lower;
  W.waist=[mkWedge(up,6,{w:8,hd:2,s:1,U:16,V:16,d:4,wp:8,cut:6,mat:M.base}),mkWedge(up,6,{w:8.5,hd:2.25,s:1,U:16,V:32,d:4,wp:8,cut:6,mat:M.over})];
  const hip=new THREE.Group();R.root.add(hip);hip.add(R.rl,R.ll);R.hip=hip;
  for(let n=R.arm.length-1;n>=0;n--)if(gone.has(R.arm[n]))R.arm.splice(n,1);
  R.bendy=W;return true;}

const makeRig0=T.makeRig,apply0=T.apply;
T.makeRig=function(slim,M){const R=makeRig0.call(this,slim,M);try{bendify(R,slim,M);}catch(e){console.warn('rb-posing: rig',e);}return R;};
T.apply=function(R,p){apply0.call(this,R,p);const B=R.bendy;if(!B)return;
  const e1=-(p.reb||0)*RAD,e2=-(p.leb||0)*RAD,k1=(p.rkn||0)*RAD,k2=(p.lkn||0)*RAD,bd=(p.bend||0)*RAD,hp=(p.hip||0)*RAD;
  R.ra.rotation.y=-(p.rat||0)*RAD;R.la.rotation.y=(p.lat||0)*RAD;R.ra2.rotation.x=e1;R.la2.rotation.x=e2;R.rl2.rotation.x=k1;R.ll2.rotation.x=k2;R.chest.rotation.x=bd;R.lower.rotation.y=R.hip.rotation.y=hp;
  for(const[k,a]of[['ra',e1],['la',e2],['rl',k1],['ll',k2],['waist',bd]])for(const m of B[k])setWedge(m,a);};
// rigs built before this file loaded are the old stiff kind: drop them
T.rigs={};if(typeof WR!=='undefined')WR.clear();if(typeof charCache!=='undefined')charCache.clear();

/* ---- presets: same order as before (other code uses the positions), bends added, new ones at the end ---- */
const BETTER={Walk:{ras:30,las:-30,rls:-22,lls:26,reb:14,leb:26,rkn:30,lkn:6},
  Run:{ras:-48,las:58,rls:50,lls:-36,lean:16,ht:10,reb:88,leb:82,rkn:58,lkn:80},
  Wave:{rar:108,rat:90,reb:72,hy:10,hr:-6,lar:6},
  Point:{ras:92,rar:-6,hy:16,las:-14,leb:30,lean:4,lls:-8,rls:8},
  Shocked:{rar:62,lar:62,rat:90,lat:90,reb:122,leb:122,ht:10,bend:-8},
  Cheer:{rar:152,lar:152,rat:60,lat:60,reb:28,leb:28,ht:18,lls:12,rls:-6,bend:-6},
  Think:{ras:52,reb:122,rar:-14,ht:-10,hr:10,hy:-8,las:18,leb:86,lar:-10},
  Facepalm:{ras:66,reb:132,rar:-22,ht:-24,bend:8},
  Shrug:{rar:30,lar:30,rat:-45,lat:-45,reb:96,leb:96,hr:10},
  Fight:{ras:48,reb:104,las:34,leb:112,rar:-10,lar:-6,rls:24,lls:-24,rkn:16,lkn:32,lean:8,hip:14},
  Sit:{rls:86,lls:86,rkn:86,lkn:86,ras:34,las:34,reb:42,leb:42}};
const EXTRA=[['Punch',{ras:90,rar:-4,reb:4,las:28,leb:118,hip:-18,rls:26,lls:-26,lkn:26,lean:10,hy:-6}],
  ['Fall',{rar:128,lar:140,rat:40,lat:40,reb:34,leb:48,rls:38,lls:-18,rkn:72,lkn:50,lean:-18,bend:-12,ht:-18}],
  ['Celebrate',{rar:158,rat:60,reb:26,las:62,leb:122,rls:22,rkn:64,lls:-8,lkn:14,lean:-6,ht:15}],
  ['Kneel',{rls:84,rkn:88,lls:-6,lkn:92,ras:44,reb:48,las:6,leb:12,ht:-8}],
  ['Sneak',{bend:26,lean:6,ht:24,rls:26,rkn:44,lls:-14,lkn:40,ras:12,las:12,reb:18,leb:18}],
  ['Salute',{rar:82,reb:128,rat:90,ras:18,ht:4}]];
for(const e of EXTRA)if(!POSES.some(p=>p[0]===e[0]))POSES.push([e[0],e[1]]);
/* two ways to pose. Blocky (the normal one): whole limbs in straight lines, like the game, with square corners only for sitting and
   kneeling. Bendy: elbows, knees and waist too. Switching changes the presets, and the character you have selected */
const BLOCK={Stand:{},Walk:{ras:30,las:-30,rls:-30,lls:30},Run:{ras:-60,las:60,rls:45,lls:-45,lean:15,ht:12},Wave:{rar:150,hy:15},Point:{ras:90,rar:0,hy:15},Shocked:{rar:150,lar:150,ht:10,rlr:8,llr:8},Cheer:{rar:165,lar:165,ht:15},Think:{ras:120,rar:-30,ht:-10,hy:-10},Facepalm:{ras:135,rar:-20,ht:-25},
  Shrug:{rar:45,lar:45,hr:10},Fight:{ras:75,las:60,rar:-15,lar:-15,rls:20,lls:-20},Sit:{rls:90,lls:90,rlr:10,llr:10,ras:30,las:30},Punch:{ras:90,rar:-10,las:-30,rls:-20,lls:20,lean:8},Fall:{rar:135,lar:135,rls:30,lls:-30,lean:-15,ht:-15},Celebrate:{rar:165,las:-30,lar:30,rls:-20,lls:30,ht:15},
  Salute:{rar:82,reb:128,rat:90,ras:18,ht:4},Kneel:{rls:90,rkn:90,lls:0,lkn:90,ras:30,ht:-5},Sneak:{lean:28,ht:18}};
const BEND={...Object.fromEntries(POSES.map(p=>[p[0],p[1]])),...BETTER},KST='rb:posestyle';
let STYLE='blocky';try{if(localStorage.getItem(KST)==='bendy')STYLE='bendy';}catch(e){}
const setOf=s=>s==='bendy'?BEND:BLOCK;
function useStyle(s){STYLE=s;for(const p of POSES)p[1]=setOf(s)[p[0]]||p[1];if(typeof poseThumbs!=='undefined')poseThumbs.clear();try{localStorage.setItem(KST,s);}catch(e){}}
function switchStyle(s){if(s===STYLE)return;const from=setOf(STYLE),L=sel();useStyle(s);
  if(L&&L.type==='char'){const J=JSON.stringify,n=Object.keys(from).find(k=>J(from[k])===J(L.pose||{}));if(n)L.pose={...setOf(s)[n]};else if(s==='blocky'&&window.RBEDIT)L.pose=RBEDIT.blockify(L.pose||{});}
  render();buildPanel();buildProps();}
useStyle(STYLE);window.RBPOSE={get style(){return STYLE;},set:switchStyle};
(window.RBRESET=window.RBRESET||[]).push(()=>VC.clear());   // the texture pack changed

/* ---- drag dots: hands and feet reach (shoulder + elbow, hip + knee); new dots for elbows and knees ---- */
const jt=t=>JOINTS.find(j=>j.tip===t);
for(const[t,key,a,b]of[['ra','reb',4,6],['la','leb',4,6],['rl','rkn',6,6],['ll','lkn',6,6]]){const j=jt(t);if(j)j.ik=[key,a,b,150];}
for(const[t,k1,k2,leg]of[['re','ras','rar'],['le','las','lar'],['rk','rls','rlr',1],['lk','lls','llr',1]])if(!jt(t))JOINTS.push({tip:t,p:leg?[[k1,-90,120],[k2,-45,45]]:[[k1,-180,180],[k2,-30,180]]});
for(const t of['rl','ll']){const j=jt(t);if(j&&j.p[0])j.p[0][2]=120;}
const solve0=solveJoint;
window.solveJoint=function(L,j,tg){
  // blocky: the whole arm or leg swings, in steps. Elbows and knees only bend if you give them a bend yourself
  if(STYLE==='blocky'){if(j.ik)delete L.pose[j.ik[0]];const r=solve0(L,j,tg);for(const[k]of j.p||[])if(k in L.pose&&j.tip!=='head')L.pose[k]=Math.round(L.pose[k]/7.5)*7.5;return r;}
  if(j.ik){try{const E=inW(L)&&worldRig(L),R=E?E.R:T.setup(L),cam=E?WB[L.id].cam:T.cam,SW=E?W:T.S,SH=E?H:T.S,g=R[j.tip];
    if(g&&cam&&R.bendy){const v=new THREE.Vector3(),pr=()=>{v.project(cam);return[(v.x+1)/2*SW,(1-v.y)/2*SH];},sc=new THREE.Vector3();R.root.updateMatrixWorld(true);R.root.getWorldScale(sc);
      g.getWorldPosition(v);const w0=v.clone(),p0=pr(),right=new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld,0).normalize();v.copy(w0).addScaledVector(right,sc.x);const p1=pr(),pxu=Math.hypot(p1[0]-p0[0],p1[1]-p0[1])||1;
      const[key,a,b,mx]=j.ik,r=Math.hypot(tg[0]-p0[0],tg[1]-p0[1])/pxu;L.pose[key]=r>=a+b?0:Math.round(cl(Math.acos(cl((r*r-a*a-b*b)/(2*a*b),-1,1))/RAD,0,mx));}}catch(e){}}
  return solve0(L,j,tg);};

// on a small character nine dots are a crowd: hide an elbow or knee dot while it sits on top of its hand or foot dot
const jointScreen0=jointScreen;
window.jointScreen=function(L){let a=jointScreen0(L);if(STYLE==='blocky'&&L.type==='char')a=a.filter(o=>!/^[rl][ek]$/.test(o.j.tip)||L.pose[{re:'reb',le:'leb',rk:'rkn',lk:'lkn'}[o.j.tip]]>0);if(a.length<6)return a;const k=kscale(),at=t=>a.find(o=>o.j.tip===t),drop=new Set();
  for(const[m,e]of[['ra','re'],['la','le'],['rl','rk'],['ll','lk']]){const p=at(m),q=at(e);if(p&&q&&Math.hypot(p.x-q.x,p.y-q.y)<17*k)drop.add(e);}return drop.size?a.filter(o=>!drop.has(o.j.tip)):a;};

/* ---- sliders ---- */
function bendSec(L){const pr=(lab,key,min,max)=>row(lab,range(()=>(L.pose[key]??0),v=>{L.pose[key]=v;},min,max));
  return sec('Bend',[el('p',{class:'sub'},'Arms'),pr('Right elbow','reb',0,150),pr('Left elbow','leb',0,150),pr('Right twist','rat',-90,90),pr('Left twist','lat',-90,90),
    el('p',{class:'sub'},'Legs'),pr('Right knee','rkn',0,150),pr('Left knee','lkn',0,150),el('p',{class:'sub'},'Body'),pr('Waist','bend',-40,80),pr('Hips turn','hip',-70,70),
    el('div',{class:'acts'},el('button',{class:'link',onclick:()=>{for(const k in NEW_KEYS)delete L.pose[k];render();buildProps();}},'Straighten'))],false);}

/* ================= 2. Army ================= */
const SHAPES=[['block','Block'],['line','Line'],['circle','Circle'],['semi','Semicircle'],['stadium','Stadium'],['tower','Tower'],['regs','Regiments']];
const SHAPE0={block:{cols:5,rows:3,layers:1,rise:0},line:{cols:7,rows:1,layers:1,rise:0},circle:{cols:10,rows:1,layers:1,rise:0},semi:{cols:7,rows:2,layers:1,rise:0},stadium:{cols:8,rows:4,layers:1,rise:1},tower:{cols:1,rows:1,layers:5,rise:0},regs:{cols:3,rows:3,layers:1,rise:0,regs:3,gap:2}};
const ARMY0={shape:'block',cols:5,rows:3,layers:1,sp:1.3,mess:0,seed:1,face:'same',turn:0,tilt:.35,depth:.4,rise:0,regs:3,gap:2,lead:'in',outline:false,shadow:true};
const CAP2D=300,CAPW=120,PV=4;   // PV = how many different jittered poses a 2D crowd uses
const armyOn=L=>!!(L&&L.type==='char'&&L.army);
const AR=L=>({...ARMY0,...L.army});
/* where everyone stands, in blocks, leader at 0,0. u = to the right, v = away from the camera, h = up. */
function slots(A,cap){const sp=A.sp,S=[],sh=A.shape,cols=Math.max(1,A.cols|0),rows=sh==='line'?1:Math.max(1,A.rows|0);let lu=0,lv=0,cu=0,cv=0;
  if(sh==='circle'||sh==='semi'||sh==='stadium'){const full=sh==='circle',n=Math.max(2,cols),r0=Math.max(1.2*sp,full?sp*n/(2*Math.PI):sp*(n-1)/Math.PI);
    for(let k=0;k<rows;k++){const r=r0+k*sp,nk=k===0?n:Math.max(2,Math.round(full?2*Math.PI*r/sp:Math.PI*r/sp+1));
      for(let j=0;j<nk;j++){const a=full?j/nk*2*Math.PI:-Math.PI/2+j/(nk-1)*Math.PI;S.push({u:r*Math.sin(a),v:full?-r*Math.cos(a):r*Math.cos(a),h:k*(A.rise||0)});}}
    if(full&&A.lead!=='out'){lu=0;lv=-r0;}}
  else{const G=sh==='regs'?Math.max(1,A.regs|0):1,pitch=(cols+(A.gap||0))*sp;
    for(let g=0;g<G;g++)for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)S.push({u:(c-(cols-1)/2)*sp+(g-(G-1)/2)*pitch,v:r*sp,h:r*(A.rise||0)});
    cv=(rows-1)/2*sp;if(A.lead==='out')lv=-1.5*sp;else{const g0=Math.floor((G-1)/2),c0=Math.floor((cols-1)/2);lu=(c0-(cols-1)/2)*sp+(g0-(G-1)/2)*pitch;}}
  const base=S.length,lay=Math.max(1,A.layers|0);for(let l=1;l<lay;l++)for(let i=0;i<base;i++)S.push({u:S[i].u,v:S[i].v,h:S[i].h+l*2});
  if(lay>1&&!S.some(s=>Math.abs(s.u-lu)<1e-6&&Math.abs(s.v-lv)<1e-6))for(let l=1;l<lay;l++)S.push({u:lu,v:lv,h:l*2});
  const out=[],m=A.mess||0,ph=rad(A.turn||0),co=Math.cos(ph),si=Math.sin(ph);let i=0;
  for(const s of S){i++;const u0=s.u-lu,v0=s.v-lv;if(Math.abs(u0)<1e-6&&Math.abs(v0)<1e-6&&s.h<1e-6)continue;
    const ju=s.h>0?0:(rnd(i,1,A.seed)-.5)*m*sp*.9,jv=s.h>0?0:(rnd(i,2,A.seed)-.5)*m*sp*.9,u=u0+ju,v=v0+jv;
    out.push({i,u:u*co-v*si,v:u*si+v*co,h:s.h,jt:(rnd(i,3,A.seed)-.5)*2*m,pv:m>0?1+Math.floor(rnd(i,4,A.seed)*(PV-1)*.999):0});if(out.length>=cap)break;}
  const c0u=cu-lu,c0v=cv-lv;return{list:out,cu:c0u*co-c0v*si,cv:c0u*si+c0v*co};}
/* a slightly different pose for crowd member k (0 = exactly the leader) */
function poseVar(pose,k,m,seed){if(!k||!m)return pose;const p={...pose},j=(key,amt,lo,hi,one)=>{const r=rnd(k*31+key.length*7+key.charCodeAt(0),key.charCodeAt(1)||5,seed);p[key]=Math.round(cl((p[key]??P0[key]??0)+(one?r:(r-.5)*2)*amt*m,lo,hi));};
  j('hy',34,-80,80);j('ht',14,-60,60);j('ras',24,-180,180);j('las',24,-180,180);j('rar',12,-30,180,1);j('lar',12,-30,180,1);j('reb',28,0,150,1);j('leb',28,0,150,1);j('rls',10,-90,120);j('lls',10,-90,120);return p;}
const facing=(A,s,F)=>{if(A.face==='in'||A.face==='out'){const du=F.cu-s.u,dv=F.cv-s.v;if(Math.hypot(du,dv)<.05)return null;return Math.atan2(du,-dv)+(A.face==='out'?Math.PI:0);}return null;};   // heading: 0 = towards the camera, + = turning to screen right

/* ---- 2D crowd ---- */
const LAY=new WeakMap();
function layout2D(L){const A=AR(L),sig=JSON.stringify([L.army,L.s,L.vy,L.vp]),h=LAY.get(L);if(h&&h.sig===sig)return h;
  const F=slots(A,CAP2D),pu=L.s*T.S/(2*118*Math.tan(13*RAD)),B=16*pu,q=A.depth*.2/Math.max(.5,A.sp),foot=12*pu*Math.cos((L.vp||0)*RAD),all=[];
  for(const s of F.list){const k=1/(1+Math.max(-.6,s.v*q)),th=facing(A,s,F);let vy;if(A.face==='cam')vy=0;else if(th==null)vy=L.vy||0;else vy=-th/RAD;
    if(s.jt)vy+=s.jt*38;if(vy!==(L.vy||0))vy=Math.round((((vy+180)%360+360)%360-180)/10)*10;
    all.push({i:s.i,dx:s.u*B*k,dy:foot-A.tilt*B*s.v*k-s.h*B*k-foot*k,k,vy,pv:s.pv,z:s.v-s.h*.001});}
  all.sort((a,b)=>b.z-a.z);const r={sig,A,all,back:all.filter(c=>c.z>0),front:all.filter(c=>c.z<=0)};LAY.set(L,r);return r;}
const VC=new Map(),LAST=new WeakMap();let INTER=false,budget=0,pending=false;
function variantDrawable(L,A,c){const pose=poseVar(L.pose,c.pv,A.mess,A.seed),o=charOpts(L),key=JSON.stringify([L.skin,L.slim,pose,c.vy,L.vp,o]);let d=VC.get(key),st=LAST.get(L);if(!st)LAST.set(L,st={m:new Map()});
  if(!d){const busy=typeof drag!=='undefined'&&drag&&drag.m==='joint';if(INTER&&(busy||budget<=0)){if(!busy)pending=true;return st.m.get(c.i)||st.any||charDrawable(L);}
    budget--;d=T.render(L.skin,L.slim,pose,c.vy,L.vp,o);if(!d)return null;VC.set(key,d);if(VC.size>220)VC.delete(VC.keys().next().value);}
  else{VC.delete(key);VC.set(key,d);}
  st.m.set(c.i,d);st.any=d;return d;}
function drawCopies(x,L,A,list){if(!list.length)return;x.save();x.globalAlpha=L.op;if(L.blend&&L.blend!=='normal')x.globalCompositeOperation=L.blend;x.translate(L.x,L.y);x.rotate(rad(L.rot));x.imageSmoothingQuality='high';
  for(const c of list){const d=variantDrawable(L,A,c);if(!d)continue;const s=L.s*c.k,AX=L.ax||1,w=d.c.width*s*AX,h=d.c.height*s,ox=d.ox*s*AX,oy=d.oy*s;let src=d.c,pad=0;
    x.save();x.translate(c.dx,c.dy);if(L.flip||L.flipV)x.scale(L.flip?-1:1,L.flipV?-1:1);
    if(A.outline&&L.ow>0){const ow=Math.max(1,Math.round(L.ow*c.k)),o=outlined({id:L.id+'~'+c.i,ow,oc:L.oc},d,w,h);src=o.c;pad=o.pad;}
    if(A.shadow&&L.shadow){x.shadowColor='rgba(0,0,0,.4)';x.shadowBlur=20*c.k;x.shadowOffsetY=9*c.k;}
    x.drawImage(src,ox-w/2-pad,oy-h/2-pad,w+pad*2,h+pad*2);x.restore();}
  x.restore();}
const drawLayer0=drawLayer;
window.drawLayer=function(x,L){if(armyOn(L)&&!L.hidden&&!inW(L)&&!L.inWorld){const F=layout2D(L);drawCopies(x,L,F.A,F.back);drawLayer0(x,L);drawCopies(x,L,F.A,F.front);return;}return drawLayer0(x,L);};
// the editor's own redraw (called by requestAnimationFrame with a time) may fill a big crowd in over a few frames; anything else (export) draws it all at once
const draw0=draw;
window.draw=function(ts){INTER=typeof ts==='number';budget=6;pending=false;try{return draw0.apply(this,arguments);}finally{INTER=false;if(pending){pending=false;setTimeout(()=>render(),20);}}};
// the selection box covers the whole crowd
let SOLO=false;const box0=box;
window.box=function(L){const b=box0(L);if(SOLO||!armyOn(L)||L.inWorld||inW(L))return b;const F=layout2D(L);let x0=b.ox-b.w/2,x1=b.ox+b.w/2,y0=b.oy-b.h/2,y1=b.oy+b.h/2;
  for(const c of F.all){const cx=c.dx+b.ox*c.k,cy=c.dy+b.oy*c.k,hw=b.w*c.k/2,hh=b.h*c.k/2;x0=Math.min(x0,cx-hw);x1=Math.max(x1,cx+hw);y0=Math.min(y0,cy-hh);y1=Math.max(y1,cy+hh);}
  return{w:x1-x0,h:y1-y0,ox:(x0+x1)/2,oy:(y0+y1)/2};};
const setInWorld0=setInWorld;window.setInWorld=function(L,on){SOLO=true;try{return setInWorld0(L,on);}finally{SOLO=false;}};

/* ---- crowd standing in the 3D world ---- */
const WLAST=new Map();   // leader id -> the copies as last placed (for "Split up")
const worldActs0=worldActs;
window.worldActs=function(bg){const a=worldActs0(bg);if(!a||!a.some(armyOn))return a;const out=[];
  for(const L of a){out.push(L);if(!armyOn(L))continue;const A=AR(L),F=slots(A,CAPW);
    for(const s of F.list)out.push({...L,id:L.id+'~'+s.i,army:null,tag:'',pose:poseVar(L.pose,s.pv,A.mess,A.seed),vy:JSON.stringify([L.army,L.vy,s.i]),wpos:null,wkey:null,_army:{L,A,F,s}});}
  return out;};
function groundY(w,x,z,y0){const X=Math.floor(x),Z=Math.floor(z);if(X<0||Z<0||X>=w.SX||Z>=w.SZ)return null;const ok=id=>id&&!/^(air|cross|emitcross|water)$/.test(KIND[id]);let best=null;
  for(let y=Math.min(w.SY-1,Math.floor(y0)+4);y>=Math.max(1,Math.floor(y0)-8);y--)if(!ok(w.get(X,y,Z))&&ok(w.get(X,y-1,Z))&&(best==null||Math.abs(y-y0)<Math.abs(best-y0)))best=y;
  if(best!=null&&typeof BK!=='undefined'&&w.get(X,best-1,Z)===BK.LAVA)best-=.45;return best;}
const place0=VOX.placeActors;
VOX.placeActors=function(wd,acts){if(acts&&acts.some(a=>a._army)){const wp=wd.world.position,cx=this.cam.position.x-wp.x,cz=this.cam.position.z-wp.z,seen=new Set();
    for(const a of acts){if(!a._army)continue;const{L,A,F,s}=a._army;
      if(!seen.has(L)){seen.add(L);if(L.wkey!==wd.key||!L.wpos){const I={wd,cam:this.cam},g=(L.wsy&&groundAt(I,L.x,L.wsy))||placeNear(I,cl(L.x||W/2,W*.12,W*.88));if(g)L.wpos=g;L.wkey=wd.key;}WLAST.set(L.id,[]);}
      a.wkey=wd.key;a.wpos=null;if(!L.wpos)continue;const[lx,ly,lz]=L.wpos,sc=L.wscale||1;let bx=lx-cx,bz=lz-cz;const bl=Math.hypot(bx,bz)||1;bx/=bl;bz/=bl;const rx=-bz,rz=bx;
      const px=lx+(rx*s.u+bx*s.v)*sc,pz=lz+(rz*s.u+bz*s.v)*sc,gy=groundY(wd.w,px,pz,ly);if(gy==null)continue;
      const toCam=Math.atan2(cx-px,cz-pz),Y=Math.atan2(cx-lx,cz-lz)-rad(L.vy||0);let yaw;
      if(A.face==='cam')yaw=toCam;else if(A.face==='in'||A.face==='out'){const qx=lx+(rx*F.cu+bx*F.cv)*sc-px,qz=lz+(rz*F.cu+bz*F.cv)*sc-pz;yaw=Math.hypot(qx,qz)<.05?Y:Math.atan2(qx,qz)+(A.face==='out'?Math.PI:0);}else yaw=Y;
      yaw+=s.jt*38*RAD;a.vy=+((toCam-yaw)/RAD).toFixed(2);a.wpos=[+px.toFixed(3),gy+s.h*sc,+pz.toFixed(3)];WLAST.get(L.id).push({wpos:a.wpos,vy:a.vy,pose:a.pose});}
    acts=acts.filter(a=>!a._army||a.wpos);}   // no ground there (edge of the world, a cliff): that one sits out
  return place0.call(this,wd,acts);};

/* ---- split a crowd into normal, separate characters (kept together as a group) ---- */
function splitArmy(L){const g='g'+rid(),made=[],mk1=o=>{const c=JSON.parse(JSON.stringify(L));delete c.army;c.id=rid();c.tag='';c.g=g;Object.assign(c,o);return c;};let before=[],after=[];
  if(L.inWorld){for(const w of WLAST.get(L.id)||[])after.push(mk1({wpos:w.wpos,vy:w.vy,pose:{...w.pose},wkey:L.wkey}));}
  else{const F=layout2D(L),A=F.A,a=rad(L.rot),co=Math.cos(a),si=Math.sin(a),one=c=>mk1({x:L.x+c.dx*co-c.dy*si,y:L.y+c.dx*si+c.dy*co,s:L.s*c.k,vy:c.vy,pose:{...poseVar(L.pose,c.pv,A.mess,A.seed)},ow:A.outline?Math.round(L.ow*c.k):0,shadow:!!(A.shadow&&L.shadow)});
    before=F.back.map(one);after=F.front.map(one);}
  delete L.army;L.g=g;const at=state.layers.indexOf(L);state.layers.splice(at+1,0,...after);state.layers.splice(at,0,...before);
  state.multi=[...before,L,...after].map(l=>l.id);state.sel=L.id;toast('Now '+(before.length+after.length+1)+' separate characters, grouped');buildProps();render();}

/* ---- the Army panel ---- */
function armySec(L){if(!L.army)return sec('Army',[el('p',{class:'note',style:'margin:0 0 6px'},'Turn this character into a whole crowd. Pose them and everyone follows.'),
    el('div',{class:'acts'},el('button',{class:'link go',onclick:()=>{L.army={...ARMY0};render();buildProps();}},'Make an army'))],false);
  const A=L.army,g=k=>A[k]??ARMY0[k],inWd=!!L.inWorld,cap=inWd?CAPW:CAP2D,count=el('p',{class:'note',style:'margin:0 0 6px'}),upd=()=>{const n=slots(AR(L),1e5).list.length+1;count.textContent=n+' characters'+(n-1>cap?' (showing the first '+(cap+1)+')':'');};
  const R=(lab,k,min,max,step)=>row(lab,range(()=>g(k),v=>{A[k]=v;upd();},min,max,step)),C=(lab,k)=>row(lab,check(()=>!!g(k),v=>{A[k]=v;})),sh=g('shape'),ring=sh==='circle'||sh==='semi'||sh==='stadium';
  const sel=el('select',{},...SHAPES.map(([v,n])=>el('option',{value:v,selected:sh===v},n)));sel.onchange=()=>{Object.assign(A,SHAPE0[sel.value],{shape:sel.value});if(sel.value==='regs')A.lead='out';render();buildProps();};upd();
  return sec('Army',[count,row('Shape',sel),R(ring?'In a ring':'Per row','cols',1,30),sh==='line'?null:R(ring?'Rings':'Rows','rows',1,20),sh==='regs'?R('Groups','regs',1,8):null,sh==='regs'?R('Gap','gap',0,8):null,
    R('Stacked','layers',1,10),R('Spacing','sp',.5,5,.05),ring||sh==='stadium'||g('rise')?R('Step up','rise',0,3,.05):null,R('Messy','mess',0,1,.01),
    row('Facing',seg([['same','Same','Everyone faces the way the leader does'],['in','In','Everyone faces the middle'],['out','Out','Everyone faces away from the middle'],['cam','You','Everyone faces the camera']],()=>g('face'),v=>{A.face=v;})),
    R('Turn','turn',-180,180),inWd?null:R('Tilt','tilt',0,1,.01),inWd?null:R('Depth','depth',0,1,.01),
    sh==='semi'||sh==='stadium'?null:row(sh==='circle'?'Leader in the middle':'Leader out front',check(()=>g('lead')==='out',v=>{A.lead=v?'out':'in';})),
    inWd?null:C('Outlines','outline'),inWd?null:C('Shadows','shadow'),
    el('div',{class:'acts'},el('button',{class:'link',onclick:()=>{A.seed=(g('seed')|0)+1;render();}},'Shuffle'),el('button',{class:'link',onclick:()=>splitArmy(L)},'Split up'),el('button',{class:'link',style:'color:var(--accent)',onclick:()=>{delete L.army;render();buildProps();}},'Remove army')),
    el('p',{class:'note',style:'margin:2px 0 0'},inWd?'They stand on the real ground around the leader.':'Split up turns them into separate characters you can move one by one.')]);}

/* ---- add both sections to the right panel, after Pose ---- */
const buildProps0=buildProps;
window.buildProps=function(){const r=buildProps0.apply(this,arguments);try{const L=sel(),P=document.querySelector('#props');
    if(P&&L&&L.type==='char'&&multiSel().length<=1&&!P.querySelector('[data-rbposing]')){const pose=[...P.querySelectorAll('details')].find(d=>d.firstElementChild&&d.firstElementChild.textContent==='Pose'),b=bendSec(L),a=armySec(L);b.dataset.rbposing=a.dataset.rbposing='1';
      if(pose)pose.after(b,a);else P.append(b,a);}}catch(e){console.warn('rb-posing: panel',e);}return r;};

window.RBPosing={slots,layout2D,splitArmy,poseVar,ARMY0,SHAPES,NEW_KEYS,_stiff:{makeRig:makeRig0,apply:apply0}};   // _stiff: the old rig, kept for tests
try{if(typeof booted!=='undefined'&&booted){buildProps();render();}}catch(e){}
})();
