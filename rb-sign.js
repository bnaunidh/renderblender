/* Signs: a Minecraft sign you can write on, turn any way, and stand on a post or not.
   A sign is a 3D item layer with ref "sign:<wood>" and L.sign = {text, col, glow, size, post, back}.
   The wood comes from the textures in use (keys "sg:<wood>"); a wood they don't have is the oak one, recoloured. Loaded after the editor's own script. */
const RBSIGN=(()=>{
'use strict';
const WOODS=[['oak','Oak','#B8945F'],['spruce','Spruce','#7A5A34'],['birch','Birch','#C8B77A'],['jungle','Jungle','#B1805C'],['acacia','Acacia','#AD5D32'],['dark_oak','Dark oak','#4F3218'],['mangrove','Mangrove','#773934'],['cherry','Cherry','#E4B5AE'],['pale_oak','Pale oak','#E5DAD5'],['bamboo','Bamboo','#D6B94A'],['crimson','Crimson','#7E3A56'],['warped','Warped','#398382']];
const COLS=[['#1A120A','Black'],['#FFFFFF','White'],['#C4281E','Red'],['#FFD83D','Yellow'],['#2E7D32','Green'],['#1F4FBF','Blue'],['#FF7A1A','Orange'],['#FF6FB5','Pink']];
const ink=(s,w)=>s.col||(/^(spruce|dark_oak|mangrove|crimson|warped)$/.test(w)?'#F6EDD8':'#1A120A');   // light words on dark wood unless you pick a colour
const is=L=>!!L&&/^sign:/.test(L.ref||''),woodOf=L=>L.ref.slice(5),S=L=>L.sign||(L.sign={text:'',post:true});
/* ---------- the wood ---------- */
function grey(c){const x=c.getContext('2d'),D=x.getImageData(0,0,c.width,c.height),d=D.data;let m=1;for(let i=0;i<d.length;i+=4)if(d[i+3]){const l=.3*d[i]+.59*d[i+1]+.11*d[i+2];m=Math.max(m,l);d[i]=d[i+1]=d[i+2]=l;}for(let i=0;i<d.length;i+=4)for(let q=0;q<3;q++)d[i+q]=d[i+q]/m*255;x.putImageData(D,0,0);return c;}
function plain(col){const c=mk(64,32),x=c.getContext('2d');x.fillStyle=col;x.fillRect(0,0,64,32);x.fillStyle='rgba(0,0,0,.2)';for(let y=4;y<14;y+=4)x.fillRect(0,y,52,1);x.fillStyle='rgba(0,0,0,.12)';for(let i=0;i<26;i++)x.fillRect(i*17%52,i*7%14,3,1);return c;}
function wood(w){const im=MCI.tex['sg:'+w];if(im)return imgCanvas(im);const col=(WOODS.find(q=>q[0]===w)||WOODS[0])[2],oak=MCI.tex['sg:oak'];return oak?tintC(grey(imgCanvas(oak)),col):plain(col);}
/* where each face sits on the picture, as fractions: right, left, top, bottom, front, back. The newest game packs them differently */
function faces(c){if(c.width===c.height){const q=a=>a.map(v=>v/16);return{board:[[12,1,1,6],[12,8,1,6],[0,0,12,1],[0,14,12,1],[0,1,12,6],[0,8,12,6]].map(q),post:[[15,0,1,7],[15,8,1,7],[14,15,1,1],[14,15,1,1],[14,0,1,7],[14,8,1,7]].map(q)};}
  const n=(u,v,w,h,d)=>[[u+d+w,v+d,d,h],[u,v+d,d,h],[u+d,v,w,d],[u+d+w,v,w,d],[u+d,v+d,w,h],[u+d+w+d,v+d,w,h]].map(([a,b,e,f])=>[a/64,b/32,e/64,f/32]);return{board:n(0,0,24,12,2),post:n(0,14,2,14,2)};}
function box3(w,h,d,F){const g=new THREE.BoxGeometry(w,h,d),a=g.attributes.uv;F.forEach(([x,y,rw,rh],i)=>{const e=.0008,u0=x+e,u1=x+rw-e,v0=1-y-e,v1=1-y-rh+e;a.setXY(i*4,u0,v0);a.setXY(i*4+1,u1,v0);a.setXY(i*4+2,u0,v1);a.setXY(i*4+3,u1,v1);});a.needsUpdate=true;return g;}
/* ---------- the words: split over up to four lines so they come out as big as they can ---------- */
const BW=90,BH=44;
function wrap(t,max){const out=[];let l='';for(const w of t.split(' ')){const n=l?l+' '+w:w;if(l&&pxLineW(n)>max){out.push(l);l=w;}else l=n;}if(l)out.push(l);return out;}
const fit=ls=>Math.min(BW/Math.max(1,...ls.map(pxLineW)),BH/(ls.length*10-2),4);
function lay(text){const t=String(text||'').replace(/\s+$/,'');if(!t.trim())return{ls:[],k:1};if(t.includes('\n')){const ls=t.split('\n');return{ls,k:fit(ls)};}
  const s=t.trim(),full=pxLineW(s);let best={ls:[s],k:fit([s])};for(let m=Math.ceil(full/6);m<=full;m+=3){const ls=wrap(s,m),k=fit(ls);if(k>best.k+.01)best={ls,k};}return best;}
function words(s,w){const col=ink(s,w);const U=8,c=mk(96*U,48*U),x=c.getContext('2d'),{ls,k}=lay(s.text),q=k*(s.size||1)*U,cell=(MCI.tex.font?128/MCI.tex.font.width:1)*q,P=[];
  ls.forEach((ln,i)=>{let cx=c.width/2-pxLineW(ln)*q/2;const y=c.height/2-(ls.length*10-2)*q/2+i*10*q;for(const ch of ln){const g=glyph(ch);for(const[a,b]of g.px)P.push([cx+a*q,y+b*q]);cx+=(g.w+1)*q;}});
  const e=Math.ceil(cell)+.5;if(s.glow){x.fillStyle=dim(col);for(const[a,b]of P)x.fillRect(a-cell*.8,b-cell*.8,e+cell*1.6,e+cell*1.6);}x.fillStyle=col;for(const[a,b]of P)x.fillRect(a,b,e,e);return c;}
/* glow ink: a dark edge round light letters, a light edge round dark ones */
function dim(h){const n=parseInt(h.slice(1),16),r=n>>16,g=n>>8&255,b=n&255,l=.3*r+.59*g+.11*b;return l<50?'#F2E7C9':`rgb(${r*.3|0},${g*.3|0},${b*.3|0})`;}
/* ---------- the model: 16 wide like a block, the board on top of the post ---------- */
function mesh(L){const s=L.sign||{},w=woodOf(L),key='sign|'+JSON.stringify([w,s]);if(OBJ.meshes[key])return OBJ.meshes[key];const old=Object.keys(OBJ.meshes).filter(k=>k.startsWith('sign|'));if(old.length>30)for(const k of old.slice(0,15)){OBJ.meshes[k].traverse(o=>{if(o.geometry){o.geometry.dispose();if(o.material.map)o.material.map.dispose();o.material.dispose();}});delete OBJ.meshes[k];}
  const g=new THREE.Group(),c=wood(w),F=faces(c),mat=new THREE.MeshLambertMaterial({map:nearestTex(c),alphaTest:.3}),D=4/3,board=new THREE.Mesh(box3(16,8,D,F.board),mat);board.position.y=4.67;g.add(board);
  if(s.post!==false){const p=new THREE.Mesh(box3(D,28/3,D,F.post),mat);p.position.y=-4;g.add(p);}
  if(String(s.text||'').trim()){const t=new THREE.CanvasTexture(words(s,w));t.generateMipmaps=false;t.minFilter=t.magFilter=THREE.LinearFilter;const m=new(s.glow?THREE.MeshBasicMaterial:THREE.MeshLambertMaterial)({map:t,transparent:true,depthWrite:false});
    for(const b of s.back?[0,1]:[0]){const p=new THREE.Mesh(new THREE.PlaneGeometry(16,8),m);p.position.set(0,4.67,(b?-1:1)*(D/2+.03));p.rotation.y=b?Math.PI:0;p.renderOrder=2;g.add(p);}}
  g.scale.setScalar(1/12);g.userData.obj=1;return OBJ.meshes[key]=g;}
/* ---------- the library picture ---------- */
function icon(w){const c=wood(w),F=faces(c),o=mk(24,26),x=o.getContext('2d');x.imageSmoothingEnabled=false;const put=(f,X,Y,W1,H1)=>x.drawImage(c,f[0]*c.width,f[1]*c.height,f[2]*c.width,f[3]*c.height,X,Y,W1,H1);put(F.post[4],11,12,2,14);put(F.board[4],0,0,24,12);x.fillStyle='rgba(26,18,10,.75)';x.fillRect(4,3,16,1);x.fillRect(6,6,12,1);x.fillRect(5,9,14,1);return up(o,260);}
function library(){for(const[w,n]of WOODS)IMG.set('sign:'+w,{name:n+' sign',c:icon(w),grp:'Signs'});}
function make(o={}){const w=WOODS.some(q=>q[0]===o.wood)?o.wood:'oak',L={id:rid(),...base,type:'obj',ref:'sign:'+w,sign:{text:o.text||'',post:o.post!==false,...(o.col?{col:o.col}:{})},yaw:o.yaw??18,pitch:o.pitch??6,roll:0,s:1,x:o.x??W/2,y:o.y??H/2,ow:0,oc:'#FFFFFF',shadow:true,flip:false},d=objDrawable(L);
  if(d)L.s=Math.min(W*.34/d.c.width,H*.62/d.c.height);state.layers.push(L);return L;}
/* ---------- settings ---------- */
function panel(L){const s=S(L),up2=()=>{render();buildProps();},ta=el('textarea',{id:'signText',rows:3,placeholder:'What it says',ariaLabel:'What the sign says',maxLength:160,style:'width:100%;resize:vertical;font:inherit;border:1px solid var(--line);border-radius:4px;padding:6px 8px;background:#fff'});ta.value=s.text||'';ta.oninput=()=>{s.text=ta.value;render();};ta.onkeydown=e=>e.stopPropagation();
  const w=el('select',{},...WOODS.map(([k,n])=>el('option',{value:k,selected:k===woodOf(L)},n)));w.onchange=()=>{L.ref='sign:'+w.value;up2();};
  return sec('Sign',[ta,el('p',{class:'note',style:'margin:4px 0 8px'},'It fits itself to the board. Press Enter to choose the lines yourself.'),
    row('On a post',check(()=>s.post!==false,v=>s.post=v)),row('Wood',w),
    el('div',{class:'eyecols'},...COLS.map(([h,n])=>el('button',{className:'eyecol'+(ink(s,woodOf(L)).toUpperCase()===h?' on':''),title:n+' words',ariaLabel:n+' words',style:'background:'+h,onclick:()=>{s.col=h;up2();}})),color(()=>ink(s,woodOf(L)),v=>s.col=v,true)),
    row('Glowing words',check(()=>!!s.glow,v=>s.glow=v)),row('Word size',range(()=>s.size||1,v=>s.size=v,.3,1.6,.01)),row('Words on the back',check(()=>!!s.back,v=>s.back=v))]);}
/* "say KEEP OUT", "take the stand off", "make it spruce" in Edit with AI */
function edit(raw,L){const t=' '+raw.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ')+' ',s=S(L),said=[],m=/^\s*(?:please )?(?:make (?:it|the sign|this) (?:say|read)|(?:it |the sign )?(?:should )?(?:say|says|write|read|reads)|(?:change|set) (?:it|this|the (?:text|words|sign))(?: to(?: say)?)?)\s*:?\s+["“']?([\s\S]+?)["”']?\s*$/i.exec(raw);
  if(m){s.text=m[1];return['Now it says “'+(m[1].length>24?m[1].slice(0,23)+'…':m[1])+'”'];}
  if(/ (post|stand|stick|pole) /.test(t)){s.post=!/ (no|without|remove|off|take|lose|delete|hide) /.test(t);said.push(s.post?'Put it on a post':'Took the post off');}
  const w=WOODS.slice().sort((a,b)=>b[1].length-a[1].length).find(q=>t.includes(' '+q[1].toLowerCase()+' '));if(w){L.ref='sign:'+w[0];said.push(w[1]+' wood');}
  if(/ (glow|glowing) /.test(t)){s.glow=!/ (no|stop|not|without|off) /.test(t);said.push(s.glow?'Glowing words':'No glow');}
  const c=!w&&COLS.find(q=>t.includes(' '+q[1].toLowerCase()+' '));if(c){s.col=c[0];said.push(c[1]+' words');}
  const a=/ (\d{1,3}) /.exec(t),by=(a?+a[1]:/ (bit|little|slightly) /.test(t)?15:35);if(/ (turn|rotate|spin|face) /.test(t)){if(/ (around|back|behind) /.test(t))L.yaw=(L.yaw||0)>0?L.yaw-180:(L.yaw||0)+180;else if(/ (front|forward|camera|straight) /.test(t))L.yaw=0;else if(/ left /.test(t))L.yaw=clamp((L.yaw||0)-by,-180,180);else L.yaw=clamp((L.yaw||0)+by,-180,180);said.push('Turned it');}
  return said;}
return{is,mesh,library,make,panel,edit,icon,lay,WOODS};
})();
window.RBSIGN=RBSIGN;
