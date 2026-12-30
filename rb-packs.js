/* Texture packs: a shelf of them, and switching without reloading the page.
   Always on the shelf: Pixel Perfection and Bold (the same pack redrawn flatter and brighter, in the browser), plus Minecraft itself
   once the player has picked their own .jar. Packs the player adds join them. Each design remembers the pack it uses.
   Kept in this browser: "packs" (names and icons), "pack:<id>" (the textures), "packsel" (the last one chosen). */
const RBPACKS=(()=>{
'use strict';
let list=[],cur='',busy=false;const icons={};
const fileId=()=>new URLSearchParams(location.search).get('file');
const jar=()=>!!(MCBASE&&!MCBASE.isDefault);
const builtins=()=>[...(jar()?[{id:'mc',name:'Minecraft',kind:'Your game file'}]:[]),{id:'pp',name:'Pixel Perfection',kind:'Free pack'},{id:'bold',name:'Bold',kind:'Flat and bright'}];
const all=()=>[...builtins(),...list];
const known=id=>all().some(p=>p.id===id);
const fallback=()=>jar()?'mc':'pp';
/* what gets written down: "default" means the usual textures, so a design made with the free ones turns into real Minecraft once the player picks their .jar */
const note=()=>cur===fallback()?'default':cur,real=id=>id==='default'?fallback():id;
const info=id=>all().find(p=>p.id===id)||all()[0];

/* Bold: tiny specks are smoothed into flat patches, the light and dark steps are fewer and wider, colours are brighter and stronger.
   Blocks wrap round at their edges so they still tile. Nearly grey textures (grass and leaves, which the game tints) keep their hue */
function bold(k,im){const block=k.startsWith('b:'),w=im.width,h=im.height,c=mk(w,h),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);const D=x.getImageData(0,0,w,h);let a=D.data;const O=block?{n:3,t:45,st:14,c:1.5,b:1.17,s:1.35}:{n:1,t:36,st:12,c:1.2,b:1.08,s:1.25},fr=block&&h%w===0?w:h;
  for(let p=0;p<O.n;p++){const o=new Uint8ClampedArray(a);
    for(let y=0;y<h;y++)for(let X=0;X<w;X++){const i=(y*w+X)*4;if(!a[i+3])continue;let r=0,g=0,b=0,n=0;const fy=Math.floor(y/fr)*fr;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){let q=X+dx,s=y+dy;if(block){q=(q+w)%w;s=fy+((s-fy)+fr)%fr;}else if(q<0||s<0||q>=w||s>=h)continue;const j=(s*w+q)*4;if(!a[j+3])continue;
        if(Math.abs(a[i]-a[j])+Math.abs(a[i+1]-a[j+1])+Math.abs(a[i+2]-a[j+2])>O.t)continue;r+=a[j];g+=a[j+1];b+=a[j+2];n++;}
      o[i]=r/n;o[i+1]=g/n;o[i+2]=b/n;}
    a=o;}
  let m=0,n=0,sat=0;for(let i=0;i<a.length;i+=4)if(a[i+3]){m+=.3*a[i]+.59*a[i+1]+.11*a[i+2];const hi=Math.max(a[i],a[i+1],a[i+2]);sat+=hi?(hi-Math.min(a[i],a[i+1],a[i+2]))/hi:0;n++;}
  m/=n||1;const S=1+(O.s-1)*Math.min(1,Math.max(0,(sat/(n||1)-.06)/.14));
  for(let i=0;i<a.length;i+=4){if(!a[i+3])continue;const L=.3*a[i]+.59*a[i+1]+.11*a[i+2],N=Math.max(0,Math.min(255,(m+Math.round((L-m)/O.st)*O.st*O.c)*O.b)),f=L>1?N/L:1;for(let q=0;q<3;q++)a[i+q]=N+(a[i+q]*f-N)*S;}
  D.data.set(a);x.putImageData(D,0,0);return c;}
const boldKeys=k=>/^(b|i|ip|ipo|a|al|e):/.test(k);

async function freeTex(){const b=MCBASE&&MCBASE.isDefault?MCBASE:await RBPLAT.base();return b?b.tex:null;}
/* what loadMC layers over the base textures; null means the base as it is */
async function layer(id){
  if(id==='mc')return null;
  if(id==='pp'){if(!jar())return null;const tex=await freeTex();return tex?{id,name:'Pixel Perfection',kind:'Free pack',tex,panos:[],count:Object.keys(tex).length}:null;}
  if(id==='bold'){const t=await freeTex();if(!t)return null;const tex={};for(const k in t)if(boldKeys(k))tex[k]=t[k];return{id,name:'Bold',kind:'Flat and bright',tex,panos:[],count:Object.keys(tex).length,draw:bold};}
  const P=await RB.get('pack:'+id);return P?{...P,id}:null;}
const same=(P,m)=>m.name===P.name&&m.count===P.count&&m.kind===P.kind;
/* fresh: just read from the file, so it replaces the copy read earlier */
async function store(P,fresh){const old=list.find(m=>fresh?m.name===P.name&&m.kind===P.kind:same(P,m));if(old&&!fresh)return old.id;
  if(old){await RB.set('pack:'+old.id,{name:P.name,kind:P.kind,tex:P.tex,panos:P.panos||[],count:P.count,of:P.of});old.count=P.count;old.v=2;delete icons[old.id];await RB.set('packs',list);return old.id;}const id='u'+RB.rid();await RB.set('pack:'+id,{name:P.name,kind:P.kind,tex:P.tex,panos:P.panos||[],count:P.count,of:P.of});
  list=[...list,{id,name:P.name,kind:P.kind,count:P.count,...(fresh?{v:2}:{})}];await RB.set('packs',list);return id;}

/* first load: which pack does this design want? */
async function init(){
  try{list=(await RB.get('packs'))||[];}catch(e){list=[];}
  let id='';
  try{const old=await RBPACK.load();if(old&&old.tex){id=await store(old);await RB.set('packsel',id);await RBPACK.clear();}}catch(e){}   // the single pack slot from before the shelf
  try{const fid=fileId(),f=fid&&await RB.getFile(fid);if(f){if(f.pack&&f.pack.tex){f.packId=await store(f.pack);delete f.pack;await RB.putFile(f);}if(f.packId)id=f.packId;}}catch(e){}
  id=real(id);if(!known(id))try{id=real((await RB.get('packsel'))||'');}catch(e){}
  cur=known(id)?id:fallback();
  try{return await layer(cur);}catch(e){cur=fallback();return layer(cur);}}

async function use(id,quiet){if(busy||!known(id)||id===cur)return;busy=true;draw();
  try{const L=await layer(id);if(!L&&id!=='mc'&&!(id==='pp'&&!jar()))throw new Error('That pack couldn’t be opened.');PACK=L;if(!(await useTextures()))throw new Error('That pack couldn’t be opened.');cur=id;
    freshTextures();remember();if(!quiet)toast('Texture pack: '+info(id).name);}
  catch(e){console.warn('pack',e);toast(e.message||'That pack couldn’t be opened.');}
  busy=false;buildPanel();buildProps();}
function remember(){RB.set('packsel',note()).catch(()=>{});if(typeof CUR!=='undefined'&&CUR.file){CUR.file.packId=note();scheduleSave();}}
/* they've just picked their own game file: that's what they want to see after the reload */
async function useMine(){await RB.set('packsel','default');if(typeof CUR!=='undefined'&&CUR.file){CUR.file.packId='default';await RB.putFile(CUR.file);}}
const step=d=>{const a=all(),i=a.findIndex(p=>p.id===cur);use(a[(i+d+a.length)%a.length].id);};
async function add(file){try{toast('Reading the pack…');const P=await RBPACK.build(file),id=await store(P,true);if(id===cur)cur='';toast(`${P.name}: ${P.count} textures`);await use(id,true);}catch(e){toast(e.message||'Couldn’t read that pack');}}
async function remove(id){const p=info(id);if(!confirm(`Take “${p.name}” off your shelf? Designs that use it go back to ${info(fallback()).name}.`))return;if(cur===id)await use(fallback(),true);list=list.filter(m=>m.id!==id);await RB.set('packs',list);await RB.del('pack:'+id);buildPanel();}
/* a .renderblender file that carries its own pack */
async function adopt(P){if(!P||!P.tex)return;const id=await store(P);await use(id,true);}
/* the pack to put inside a downloaded project: only packs the player added */
async function carry(id){id=id||cur;return/^u/.test(id)?(await RB.get('pack:'+id))||undefined:undefined;}

/* a little sample of each pack: grass, stone, planks, diamond */
const SAMPLE=['b:grass_block_side','b:cobblestone','b:oak_planks','i:diamond_sword'];
async function icon(id){if(icons[id])return icons[id];let P=null;try{P=await layer(id);}catch(e){}const base=MCBASE?MCBASE.tex:{},c=mk(64,64),x=c.getContext('2d');x.imageSmoothingEnabled=false;x.fillStyle='#D9D3C6';x.fillRect(0,0,64,64);
  for(let i=0;i<4;i++){const k=SAMPLE[i],own=P&&P.tex&&P.tex[k],src=own||base[k]||(SAMPLE[i]==='b:cobblestone'&&(P&&P.tex&&P.tex['b:stone']||base['b:stone']));if(!src)continue;try{let im=await loadImg(src);if(own&&P.draw)im=P.draw(k,im);x.drawImage(im,0,0,im.width,im.width,i%2*32,(i>>1)*32,32,32);}catch(e){}}
  return icons[id]=c.toDataURL();}
let host=null;
const pic=id=>{const im=el('img',{alt:'',draggable:false});icon(id).then(u=>{im.src=u;});return im;};
function draw(){if(host&&host.isConnected)host.classList.toggle('busy',busy);}
/* the switcher. full: with the whole shelf under it */
function panel(full){const p=info(cur),n=all().length;
  host=el('div',{class:'packs'+(busy?' busy':'')},el('div',{class:'pkrow'},el('button',{class:'pka',title:'Pack before',ariaLabel:'Pack before',onclick:()=>step(-1)},'‹'),pic(cur),el('div',{class:'pkn'},el('b',{},p.name),el('span',{},p.count?`${p.kind} · ${p.count} textures`:p.kind)),el('button',{class:'pka',title:'Next pack',ariaLabel:'Next pack',onclick:()=>step(1)},'›')),
    full?el('div',{class:'pkshelf'},...all().map(q=>{const t=el('div',{class:'pkt'+(q.id===cur?' on':'')},el('button',{class:'pkb',title:q.name,ariaPressed:String(q.id===cur),onclick:()=>use(q.id)},pic(q.id),el('span',{},q.name)));if(/^u/.test(q.id))t.append(el('button',{class:'pkx',title:'Remove '+q.name,ariaLabel:'Remove '+q.name,onclick:()=>remove(q.id)},'×'));return t;}),
      el('div',{class:'pkt'},el('button',{class:'pkb add',title:'Add a pack: .zip or .mcpack',onclick:()=>$('#fPack').click()},el('i',{},'+'),el('span',{},'Add a pack')))):null);
  return[el('h2',{},'Texture pack'),host,/^u/.test(cur)&&!(p.v>=2)?el('p',{class:'note',style:'margin:6px 0 0'},'This pack was added before armour was read from older packs. ',el('button',{class:'link',onclick:()=>$('#fPack').click()},'Add it again'),' to use its armour.'):null,
    full?el('p',{class:'note',style:'margin-bottom:14px'},'Changes the whole canvas. Java and Bedrock packs both work.'):null].filter(Boolean);}
document.head.append(Object.assign(document.createElement('style'),{textContent:`.packs{transition:opacity .15s}.packs.busy{opacity:.5;pointer-events:none}
.pkrow{display:flex;align-items:center;gap:8px;background:var(--soft);padding:6px;clip-path:var(--notch)}.pkrow img{width:40px;height:40px;image-rendering:pixelated;flex:none}.pkn{flex:1;min-width:0;line-height:17px}.pkn b,.pkn span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pkn b{font-size:13.5px}.pkn span{font-size:12px;color:var(--sub)}
.pka{flex:none;width:30px;height:40px;border:0;background:#fff;color:var(--ink);font-size:20px;line-height:1;cursor:pointer}.pka:hover{background:#FFF3D1}
.pkshelf{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:8px;margin-top:8px}.pkt{position:relative;min-width:0}.pkb{display:block;width:100%;border:0;background:var(--soft);padding:5px;cursor:pointer;font:inherit;font-size:12px;line-height:16px;color:var(--ink);text-align:left}.pkb:hover{background:#FFF3D1}
.pkb img,.pkb i{display:block;width:100%;aspect-ratio:1;image-rendering:pixelated;margin-bottom:4px}.pkb i{display:grid;place-items:center;font-style:normal;font-size:24px;color:var(--mute);background:#fff}.pkb span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pkt.on .pkb{box-shadow:inset 0 0 0 2px var(--ember)}.pkx{position:absolute;right:3px;top:3px;width:22px;height:22px;border:0;background:var(--coal);color:#fff;font-size:15px;line-height:1;cursor:pointer;opacity:0}.pkt:hover .pkx,.pkx:focus-visible{opacity:1}@media (hover:none){.pkx{opacity:1}}
.packs button:focus-visible{outline:2px solid var(--ember);outline-offset:1px}`}));
return{init,note,use,useMine,step,add,remove,adopt,carry,panel,bold,get current(){return cur;},get all(){return all();}};
})();
window.RBPACKS=RBPACKS;
