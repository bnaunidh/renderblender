/* Renderblender Prompt mode.
   Two ways to work: Build (make it yourself with the tools) and Prompt (describe a change).
   Every prompt makes new versions next to the one you started from, so you can branch, compare and pick:
   A1 → A2, B1, C1 … like a tree. Edits you make by hand in Build mode become a "visual prompt": they are
   described in words and sent along with what you type, and the new versions push further in that direction.
   Versions are planned by Spark, Renderblender's own AI: rb-spark.js answers plain orders at once, and rb-llm.js (a small
   language model, downloaded once, running on this device) takes the stories it can't follow. Or by Claude if the site owner set up a proxy (RB_CONFIG.aiProxyUrl) or you added your own
   API key. Spark also answers in a chat line. Loaded after the editor; uses its globals. */
(()=>{
'use strict';
const cfg=()=>window.RB_CONFIG||{};
let VERS=[],CURV=null,BASEV=null,MODE='build',busy=false,applying=false,CHAT=[],LAST=null;
let ANCHOR=null,FRESH=null,FB=null,SWITCHED='';   // the branch on the strip, the newest batch not opened yet, what the feedback row is about, label for the timeline
const vById=id=>VERS.find(v=>v.id===id);
const clone=o=>JSON.parse(JSON.stringify(o));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;

/* ---------- keep versions inside the project ---------- */
const pd0=projectData;projectData=function(){const d=pd0();d.versions=VERS;d.curV=CURV;d.chat=CHAT.slice(-20);d.fresh=FRESH;return d;};
const ap0=applyProject;applyProject=function(P){ap0(P);if(applying)return;VERS=Array.isArray(P.versions)?P.versions:[];CHAT=Array.isArray(P.chat)?P.chat:[];CURV=P.curV&&vById(P.curV)?P.curV:null;BASEV=CURV;ANCHOR=CURV;FRESH=Array.isArray(P.fresh)?P.fresh:null;FB=null;drawBoard();drawStrip();};
const snap=()=>{const d=pd0();delete d.versions;delete d.curV;delete d.chat;delete d.fresh;delete d.imgMeta;delete d.at;return clone(d);};
async function thumbOfData(data){applying=true;const keep=snap(),sel0=state.sel,multi0=state.multi.slice();try{ap0(clone(data));charCache.clear();objCache.clear();BGC.clear();draw();await sleep(140);draw();return makeThumb();}finally{ap0(keep);state.sel=sel0;state.multi=multi0;charCache.clear();objCache.clear();BGC.clear();applying=false;render();}}
function nextLabel(parent){if(!parent)return'A1';const kids=VERS.filter(v=>v.parent===parent.id),m=/^([A-Z]+)(\d+)$/.exec(parent.label)||[,'A','1'];
  if(!kids.some(k=>k.label===m[1]+(+m[2]+1)))return m[1]+(+m[2]+1);const used=new Set(VERS.map(v=>(/^[A-Z]+/.exec(v.label)||[''])[0])),name=i=>i<26?String.fromCharCode(65+i):String.fromCharCode(64+Math.floor(i/26))+String.fromCharCode(65+i%26);for(let i=1;i<702;i++){const L=name(i);if(!used.has(L))return L+'1';}return'V'+VERS.length;}
async function addVersion(data,parent,prompt,edits,title){const v={id:'v'+rid(),label:nextLabel(parent),parent:parent?parent.id:null,prompt:prompt||'',edits:edits||[],title:title||'',data:clone(data),thumb:await thumbOfData(data),at:Date.now()};VERS.push(v);if(VERS.length>40)VERS.splice(1,1);return v;}
async function ensureRoot(){if(VERS.length)return;const v=await addVersion(snap(),null,'',[], 'Start');CURV=BASEV=v.id;scheduleSave();}

/* ---------- visual prompt: what changed by hand since the version you started from ---------- */
const nm=L=>L.type==='text'?'“'+String(L.text).slice(0,24)+'”':L.type==='char'?(L.tag||'the character'):L.type==='mob'?(window.RBMOBS&&RBMOBS.DEFS[L.mob]?RBMOBS.DEFS[L.mob].name.toLowerCase():'the mob'):(IMG.get(L.img||L.ref)?.name||'an item').toLowerCase();
const side=x=>x<W*.38?'the left':x>W*.62?'the right':'the middle';
function diffEdits(a,b){const out=[];if(!a||!b)return out;const A=new Map((a.layers||[]).map(l=>[l.id,l])),B=new Map((b.layers||[]).map(l=>[l.id,l]));
  const ba=(a.bgs||[a.bg])[0]||{},bb=(b.bgs||[b.bg])[0]||{};if(ba.kind!==bb.kind)out.push({k:'world',to:bb.kind,t:'Changed the world to '+(SCENES[bb.kind]?.name||BG[bb.kind]?.name||bb.kind)});else if(Math.abs((ba.yaw||0)-(bb.yaw||0))>20)out.push({k:'camera',t:'Turned the camera'});
  const ga=JSON.stringify(a.fx||{}),gb=JSON.stringify(b.fx||{});if(ga!==gb){const g=Object.keys(GRADES).find(k=>Object.entries(GRADES[k]).every(([p,v])=>(b.fx||{})[p]===v));out.push({k:'mood',to:g,t:g?'Gave it the '+g+' mood':'Changed the lighting and colour'});if((b.fx||{}).ptype&&(b.fx||{}).ptype!==(a.fx||{}).ptype)out.push({k:'particles',to:b.fx.ptype,t:'Added '+b.fx.ptype+' particles'});}
  for(const[id,l]of B){const o=A.get(id);if(!o){out.push({k:'add',type:l.type,t:'Added '+nm(l)+' on '+side(l.x)});continue;}
    if(l.type==='text'&&l.text!==o.text)out.push({k:'text',t:'Changed the words '+nm(o)+' to '+nm(l)});
    if(JSON.stringify(l.sign)!==JSON.stringify(o.sign)||/^sign:/.test(l.ref||'')&&(l.ref!==o.ref||l.yaw!==o.yaw))out.push({k:'sign',t:'Changed the sign'});
    if(l.type==='text'&&(l.font!==o.font||l.fill!==o.fill))out.push({k:'style',t:'Restyled the text '+nm(l)});
    if(Math.hypot(l.x-o.x,l.y-o.y)>W*.06)out.push({k:'move',t:'Moved '+nm(l)+' to '+side(l.x)});
    if(Math.abs((l.s||1)/(o.s||1)-1)>.12||(l.type==='text'&&Math.abs((l.size||1)/(o.size||1)-1)>.12))out.push({k:'size',t:((l.s||1)>(o.s||1)||(l.size||0)>(o.size||0)?'Made ':'Shrank ')+nm(l)+((l.s||1)>(o.s||1)||(l.size||0)>(o.size||0)?' bigger':'')});
    if(Math.abs((l.rot||0)-(o.rot||0))>8)out.push({k:'rot',t:'Tilted '+nm(l)});
    if(l.flip!==o.flip)out.push({k:'flip',t:'Flipped '+nm(l)});
    if((l.type==='char'||l.type==='mob')&&JSON.stringify(l.pose||l.mp)!==JSON.stringify(o.pose||o.mp))out.push({k:'pose',t:'Re-posed '+nm(l)});
    if(l.armor!==o.armor||JSON.stringify(l.pieces)!==JSON.stringify(o.pieces))out.push({k:'armor',t:'Changed the armour on '+nm(l)});
    if(l.hold!==o.hold)out.push({k:'hold',t:l.hold?'Put '+(IMG.get(l.hold)?.name||'an item').toLowerCase()+' in the hand of '+nm(l):'Emptied the hand of '+nm(l)});}
  for(const[id,o]of A)if(!B.has(id))out.push({k:'remove',t:'Removed '+nm(o)});
  return out.slice(0,12);}
const editsNow=()=>{const b=vById(BASEV);return!b?[]:leafEdits(b)&&!touched(b)?b.edits||[]:diffEdits(b.data,snap());};
const leafEdits=v=>v.title==='Your edits'&&!!vById(v.parent)&&!VERS.some(x=>x.parent===v.id);
/* what you changed by hand gets its own spot on the board, next to the version you started from. Runs when Prompt opens */
function commitEdits(){let made=null;const put=(b,data,thumb)=>{const from=leafEdits(b)?vById(b.parent):b,ed=diffEdits(from.data,data),edits=ed.length?ed:[{k:'other',t:'Small changes'}];delete b.wip;delete b.wipThumb;
    if(from!==b){Object.assign(b,{data:clone(data),thumb,edits,at:Date.now()});return b;}   // still the same round of edits: update it
    const v={id:'v'+rid(),label:nextLabel(b),parent:b.id,prompt:'',edits,title:'Your edits',data:clone(data),thumb,at:Date.now()};VERS.push(v);return v;};
  const c=vById(CURV);for(const v of VERS.slice())if(v!==c&&v.wip)made=put(v,v.wip,v.wipThumb||v.thumb);
  if(c&&touched(c)){flush();made=put(c,snap(),makeThumb());CURV=BASEV=ANCHOR=made.id;FRESH=null;}
  if(made)scheduleSave();return made;}

/* ---------- operations: what both engines produce, applied the same way ---------- */
const WORLDS=()=>Object.keys(SCENES).filter(k=>BG[k]);
const STK=()=>[...IMG.entries()].filter(([id,i])=>i.grp==='Shapes'&&id!=='a:fog').map(([id,i])=>[id,i.name]);
const ITEMS=()=>(window.MC&&MC.items||[]).filter(([id])=>IMG.has('i:'+id)).map(([id,n])=>[id,n||id.replace(/_/g,' ')]);
const MOBK=()=>window.RBMOBS?RBMOBS.ORDER.filter(k=>RBMOBS.ready(k)):[];
const POSEN=()=>POSES.map(p=>p[0]);
const mainText=()=>state.layers.filter(l=>l.type==='text'&&!l.hidden).sort((a,b)=>(b.size||0)-(a.size||0))[0];
const mainChar=()=>state.layers.filter(l=>(l.type==='char'||l.type==='mob')&&!l.hidden).sort((a,b)=>(b.s||0)-(a.s||0))[0];
const mainPlayer=()=>state.layers.filter(l=>l.type==='char'&&!l.hidden).sort((a,b)=>(b.s||0)-(a.s||0))[0];
const isStk=l=>(l.type==='img'&&/^a:/.test(l.img||'')&&l.img!=='a:fog');
const lastOf=f=>{const a=state.layers.filter(f);return a[a.length-1];};
// targets: a layer id, "main", "text", "char", "last" (what this plan just added), "mob:creeper", "item:diamond", "sticker:arrow"
function target(t,kind){if(t==='last')return LAST&&state.layers.includes(LAST)?LAST:(kind==='text'?mainText():mainChar());
  if(t==='text')return mainText();if(t==='char')return mainPlayer()||mainChar();
  if(t&&t.startsWith('mob:'))return lastOf(l=>l.type==='mob'&&l.mob===t.slice(4));
  if(t&&t.startsWith('item:'))return lastOf(l=>(l.ref||l.img)==='i:'+t.slice(5));
  if(t&&t.startsWith('sticker:'))return lastOf(l=>l.img==='a:'+t.slice(8));
  if(t&&t!=='main'&&byId(t))return byId(t);return kind==='text'?mainText():mainChar();}
let ADDN=0;function applyOps(ops){const did=[];LAST=null;ADDN=0;for(const o of RBSPARK.mergePoses(ops))try{const r=applyOp(o);if(r)did.push(o);}catch(e){console.warn('op failed',o,e);}return did;}
const GKEYS=()=>[...new Set(Object.values(GRADES).flatMap(g=>Object.keys(g)))];
function applyOp(o){const v=o.value,n=o.num;switch(o.op){
  case'world':{if(!BG[v])return;state.bgs=state.bgs.map((b,i)=>i===0?{...b,kind:v,yaw:b.yaw}:b);return'world';}
  case'camera':{state.bgs[0]={...state.bgs[0],yaw:((+n||0)%360+360)%360};return'camera';}
  case'fx':{const lim={dof:[0,24],bri:[-.5,.5],bloom:[0,1]}[v];if(!lim)return;const cur=state.fx[v]||0,nv=Math.max(lim[0],Math.min(lim[1],o.rel?cur+(+o.num||0):+o.num||0));if(nv===cur)return;state.fx={...state.fx,[v]:Math.round(nv*100)/100};if(v==='dof'&&typeof BGC!=='undefined')BGC.clear();return'fx';}
  case'mood':{if(v==='none'){const fx={...state.fx};for(const k of GKEYS())if(typeof fx[k]==='number')fx[k]=0;state.fx=fx;return'mood';}const g=GRADES[v]||GRADES[cap(v||'')];if(!g)return;state.fx={...state.fx,...g};return'mood';}
  case'particles':{const fogs=state.layers.filter(isFog),old=state.fx.ptype==='smoke',noP=()=>{state.fx={...state.fx,ptype:'none'};};
    if(v==='nofog'||!v||v==='none'){const had=fogs.length||old||(v!=='nofog'&&state.fx.ptype&&state.fx.ptype!=='none');if(!had)return;state.layers=state.layers.filter(l=>!isFog(l));if(v!=='nofog'||old)noP();return'particles';}
    if(v==='smoke'){if(old)noP();const F=fogs[fogs.length-1];if(!F){const N=addFog({op:o.rel>0?1:o.rel<0?.45:.8});if(o.back)putFog(N,true);return'particles';}
      if(o.back!=null&&(o.back||o.front)){putFog(F,!!o.back);F.hidden=false;return'particles';}if(o.rel){const n1=Math.max(.15,Math.min(1,Math.round(((F.op??1)+o.rel*.25)*100)/100));if(n1===F.op)return;F.op=n1;return'particles';}if(F.hidden){F.hidden=false;return'particles';}return;}
    state.fx={...state.fx,ptype:v||'none',pamt:state.fx.pamt??.55};return'particles';}
  case'text':{const L=target(o.target,'text');if(L){L.text=String(v||'');return'text';}const t=addText(STYLES[0][1],String(v||''));t.y=H*.2;return'text';}
  case'add_text':{const big=mainText(),t=addText(STYLES[0][1],String(v||'NEW TEXT'));t.y=H*(n>0&&n<1?n:.2);if(big&&big!==t&&n>.5)t.size=Math.round((big.size||120)*.45);LAST=t;return'add_text';}
  case'text_color':{const L=target(o.target,'text');if(!L||!/^#[0-9a-f]{6}$/i.test(v||''))return;L.fill=v;L.grad=false;return'color';}
  case'move_y':{const L=target(o.target);if(!L||!(n>=0&&n<=1))return;L.y=H*n;return'move';}
  case'rotate':{const L=target(o.target);if(!L)return;L.rot=Math.max(-45,Math.min(45,+n||0));return'rotate';}
  case'flip_v':{const L=target(o.target);if(!L)return;L.flipV=!L.flipV;return'flip';}
  case'enchant':{const L=target(o.target);if(!L)return;if(L.type==='char'){if(!L.armor&&!(L.pieces&&Object.values(L.pieces).some(Boolean)))return;if(v&&PIECES.some(p=>p[0]===v))L.pieceG={...(L.pieceG||{}),[v]:true};else{L.armorG=true;L.pieceG=undefined;}}else if(L.type==='obj')L.glint=true;else return;return'enchant';}
  case'armor_piece':{const L=target(o.target),[pt,m]=String(v||'').split(':');if(!L||!(L.type==='char'||L.type==='mob'&&window.RBMOBS&&RBMOBS.canGear(L,'armor'))||!PIECES.some(p=>p[0]===pt))return;if(/^hat_/.test(m||'')){const h=HATS.find(q=>q[0]===m.slice(4));if(!h||!MCI.tex[h[2]])return;setHat(L,h[0]);}else if(m==='elytra'){if(L.type!=='char')return;if(!MCI.tex.elytra||L.ely)return;setWings(L);}else setPiece(L,pt,m&&m!=='none'?m:null);return'armor';}
  case'add_char':{if(typeof addChar!=='function')return;const L=addChar({});if(!L)return;L.x=W*(n>0&&n<1?n:.3);if(state.layers.some(l=>l.type==='char'&&l!==L))L.s*=.9;LAST=L;return'char';}
  case'text_style':{const L=target(o.target,'text'),st=STYLES.find(s=>s[0].toLowerCase()===String(v).toLowerCase());if(!L||!st)return;Object.assign(L,{plate:false,glitch:0},st[1]);return'style';}
  case'text_size':{const L=target(o.target,'text');if(!L)return;L.size=Math.round(Math.max(30,Math.min(400,(L.size||120)*(+n||1.2))));return'size';}
  case'add_mob':{if(!window.RBMOBS||!RBMOBS.ready(v))return;const C=(o.near&&byId(o.near))||mainPlayer()||mainChar(),given=n>0&&n<1,k=ADDN++;let x=W*(given?n:.72-k*.12),y=H*.62;
    // next to the character, alternating sides, a little further out each time
    if(C&&!given){const side=(C.x<W/2?1:-1)*(k%2?-1:1);x=C.x+side*W*(.15+.08*Math.floor(k/2));y=C.y-H*(.04+.015*k);}x=Math.max(W*.06,Math.min(W*.94,x));
    const L=RBMOBS.addMob(v,x,y);if(!L)return;LAST=L;
    if(C){L.s=(L.s||1)*(o.target==='front'?1:.85-.04*Math.min(3,k));const a=state.layers;a.splice(a.indexOf(L),1);a.splice(o.target==='front'?a.indexOf(C)+1:a.indexOf(C),0,L);}return'mob';}
  case'add_item':{const id=IMG.has('i:'+v)?'i:'+v:IMG.has(v)?v:null;if(!id)return;const L=addAsset(id,W*(n>0&&n<1?n:.75),H*(o.y>0&&o.y<1?o.y:.32));if(L)LAST=L;return L&&'item';}
  case'add_sticker':{const id=IMG.has('a:'+v)?'a:'+v:IMG.has(v)?v:null;if(!id)return;let x=W*(n>0&&n<1?n:.5),y=H*(o.y>0&&o.y<1?o.y:.5);
    const T=o.aim?target(o.aim):null;if(T&&T!==LAST){if(v==='ring'||v==='scribble'||v==='target'){x=T.x;y=T.y-H*.05;}else{x=T.x+(T.x>W/2?-1:1)*W*.17;y=T.y-H*.16;}}
    const before=state.layers.length,L=addAsset(id,x,y);if(!L)return;LAST=Array.isArray(L)?L[L.length-1]:(state.layers.length>before?state.layers[state.layers.length-1]:L);
    if(T&&(v==='arrow'||v==='curve')&&LAST&&LAST.type==='img'){LAST.flip=T.x>LAST.x?false:true;LAST.rot=T.y>LAST.y?18:-18;}return'sticker';}
  case'add_sign':{if(!MCI.ok||!window.THREE)return;const C=mainChar(),L=RBSIGN.make({text:v||'',wood:o.wood,post:o.post,x:C&&C.x>W/2?W*.24:W*.76,y:H*.64,yaw:C&&C.x>W/2?20:-20});LAST=L;return'sign';}
  case'set_sign':{const L=[...state.layers].reverse().find(l=>RBSIGN.is(l));if(!L)return;L.sign={...(L.sign||{}),...(v?{text:v}:{}),...('post'in o?{post:o.post}:{})};if(o.wood)L.ref='sign:'+o.wood;LAST=L;return'sign';}
  case'pose':{const L=target(o.target),p=RBSPARK.mixPose(v,POSES);if(!L||L.type!=='char'||!p)return;L.pose=p;if(o.vb||o.x)L.aip=JSON.stringify(L.pose);else delete L.aip;return'pose';}
  case'armor':{const L=target(o.target);if(!L||L.type!=='char')return;setPiece(L,'all',v&&v!=='none'?v:null);return'armor';}
  case'hold':{const L=target(o.target);if(!L||L.type!=='char')return;L.hold=v&&v!=='none'&&IMG.has('i:'+v)?'i:'+v:null;return'hold';}
  case'move':{const L=target(o.target);if(!L||!(n>=0&&n<=1))return;L.x=W*n;return'move';}
  case'scale':{const L=target(o.target);if(!L)return;L.s=(L.s||1)*Math.max(.3,Math.min(3,+n||1.2));return'scale';}
  case'flip':{const L=target(o.target);if(!L)return;L.flip=!L.flip;return'flip';}
  case'mirror':{for(const L of state.layers){L.x=W-L.x;if(L.type!=='text')L.flip=!L.flip;}return'mirror';}
  case'glow_eyes':{const L=target(o.target);if(v==='none'&&o.target==='char'){const on=state.layers.filter(l=>l.type==='char'&&l.eyes);on.forEach(l=>{l.eyes=0;});return on.length&&'eyes';}if(!L||L.type!=='char')return;if(v==='none'){if(!L.eyes)return;L.eyes=0;return'eyes';}L.eyes=1;L.eyec=/^#[0-9a-f]{6}$/i.test(v||'')?v:'#FF3030';return'eyes';}
  case'remove':{const t=String(o.target||'');if(t.startsWith('all:')){const r=t.slice(4),f=r==='text'?l=>l.type==='text':r==='mob'?l=>l.type==='mob':r.startsWith('mob:')?l=>l.type==='mob'&&l.mob===r.slice(4):r==='sticker'?isStk:r.startsWith('sticker:')?l=>l.img==='a:'+r.slice(8):r==='sign'?l=>RBSIGN.is(l):r==='item'?l=>/^i:/.test(l.ref||l.img||''):null;
      if(!f)return;const n0=state.layers.length;state.layers=state.layers.filter(l=>!f(l));return state.layers.length<n0&&'remove';}
    const L=target(o.target);if(!L)return;state.layers=state.layers.filter(l=>l!==L);return'remove';}
}}

/* ---------- built-in engine: reads the prompt and the hand edits, makes up to 3 versions ---------- */
const WW={night:'night',midnight:'night',dark:'night',nether:'nether',hell:'nether',lava:'nether',snow:'snowy',snowy:'snowy',winter:'snowy',ice:'snowy',icy:'snowy',beach:'beach',ocean:'beach',sea:'beach',sunset:'sunset',evening:'sunset',dusk:'sunset',cave:'cave',mine:'cave',underground:'cave',desert:'desert',sand:'desert',mountain:'peaks',mountains:'peaks',peaks:'peaks',end:'end',void:'end',forest:'forest',woods:'forest',jungle:'forest',plains:'plains',field:'plains',day:'plains',grass:'plains'};
const MW={dramatic:'Epic',epic:'Epic',intense:'Epic',scary:'Horror',horror:'Horror',creepy:'Horror',spooky:'Horror',cinematic:'Cinematic',movie:'Cinematic',warm:'Warm',cozy:'Warm',cold:'Cold',punchy:'Punchy',vibrant:'Punchy',colourful:'Punchy',colorful:'Punchy',bright:'Punchy',moody:'Moody',gloomy:'Moody',dreamy:'Dreamy',soft:'Dreamy',blockbuster:'Blockbuster',pop:'Pop',fun:'Pop'};
const PW={hearts:'hearts',love:'hearts',flames:'flames',fire:'flames',burning:'flames',snowing:'snow',snowflakes:'snow',sparkles:'sparkles',sparkly:'sparkles',magic:'glyphs',enchanted:'glyphs',confetti:'confetti',party:'confetti',embers:'embers',smoke:'smoke',bubbles:'bubbles',music:'notes',notes:'notes',souls:'souls',portal:'portal',totem:'totem',dust:'dust'};
const SW={arrow:'arrow',circle:'ring',circled:'ring','x mark':'cross',cross:'cross',check:'check',tick:'check',crown:'crown',vs:'vs',versus:'vs',trophy:'trophy',lock:'lock',locked:'lock',timer:'timer',clock:'timer',cash:'money',money:'money',question:'quest',exclamation:'excl',lightning:'bolt',star:'starv',target:'target','speech bubble':'bubble',bubble:'bubble'};
const ARM=['netherite','diamond','iron','gold','golden','chainmail','leather'];
function parse(prompt){const p=' '+String(prompt||'').toLowerCase().replace(/[’']/g,"'")+' ',ops=[],has=w=>new RegExp('\\b'+w+'\\b').test(p);
  const q=/["“”]([^"“”]{1,60})["“”]/.exec(prompt||'');if(q){if(/\b(add|another|new|second|extra)\b[^"“”]*text|subtitle/.test(p))ops.push({op:'add_text',value:q[1].toUpperCase(),num:.82});else ops.push({op:'text',target:'main',value:q[1]});}
  for(const[w,k]of Object.entries(WW))if(has(w)&&BG[k]){if(w==='end'&&!/\bthe end\b|\bend dimension\b/.test(p))continue;if(w==='dark'&&ops.some(o=>o.op==='world'))continue;ops.push({op:'world',value:k});break;}
  for(const[w,g]of Object.entries(MW))if(has(w)&&GRADES[g]){ops.push({op:'mood',value:g});break;}
  for(const[w,t]of Object.entries(PW))if(has(w)&&(has('particle')||has('particles')||/\b(add|with|more|falling|raining)\b/.test(p))){ops.push({op:'particles',value:t});break;}
  for(const k of MOBK()){const n=(RBMOBS.DEFS[k].name||k).toLowerCase();if(has(n)||has(k.replace(/_/g,' '))){ops.push({op:'add_mob',value:k,num:has('left')?.25:.74});break;}}
  if(/\b(armou?r|suit|gear)\b/.test(p)){if(/\b(no|remove|without|take off)\b[^.]*armou?r/.test(p))ops.push({op:'armor',target:'main',value:'none'});else{const m=ARM.find(a=>has(a));if(m)ops.push({op:'armor',target:'main',value:m==='golden'?'gold':m});}}
  const holdM=/\b(holding|hold|with an?|wielding|give (?:him|her|them|it) an?)\s+([a-z ]{3,30})/.exec(p);
  const its=ITEMS().sort((a,b)=>b[1].length-a[1].length);let usedItem=false;
  if(holdM){const it=its.find(([id,n])=>holdM[2].includes(n.toLowerCase())||holdM[2].includes(id.replace(/_/g,' ')));if(it){ops.push({op:'hold',target:'main',value:it[0]});usedItem=true;}}
  if(!usedItem&&/\b(add|put|place|floating|with)\b/.test(p)){const it=its.find(([id,n])=>has(n.toLowerCase())||has(id.replace(/_/g,' ')));if(it)ops.push({op:'add_item',value:it[0],num:has('left')?.22:.78});}
  for(const[w,s]of Object.entries(SW))if(has(w)&&/\b(add|put|with|draw|circle)\b/.test(p)&&IMG.has('a:'+s)){ops.push({op:'add_sticker',value:s,num:.5});break;}
  const pose=POSEN().find(n=>has(n.toLowerCase())||has(n.toLowerCase()+'ing')||(n==='Run'&&has('running'))||(n==='Shocked'&&/\b(shock|surprised|scared)\b/.test(p))||(n==='Point'&&has('pointing'))||(n==='Cheer'&&/\b(cheering|happy|win|winning)\b/.test(p))||(n==='Fight'&&/\b(fighting|battle|attack)\b/.test(p)));if(pose)ops.push({op:'pose',target:'main',value:pose});
  if(/\b(gold|golden)\b[^.]*\b(title|text|words)\b|\b(title|text)\b[^.]*\bgold/.test(p))ops.push({op:'text_style',target:'main',value:STYLES.find(s=>/gold/i.test(s[0]))?.[0]||'Gold'});
  else if(/\b(pixel|minecraft)\b[^.]*\b(title|text|font)\b/.test(p))ops.push({op:'text_style',target:'main',value:'Minecraft'});
  else if(/\b(red|danger)\b[^.]*\b(title|text)\b/.test(p))ops.push({op:'text_style',target:'main',value:'Danger'});
  if(/\b(bigger|huge|larger|massive|giant)\b[^.]*\b(title|text|words)\b|\b(title|text)\b[^.]*\b(bigger|huge|larger)\b/.test(p))ops.push({op:'text_size',target:'main',num:1.3});
  else if(/\b(smaller|tiny)\b[^.]*\b(title|text)\b/.test(p))ops.push({op:'text_size',target:'main',num:.8});
  if(/\b(glow|glowing)\b[^.]*\beyes?\b/.test(p))ops.push({op:'glow_eyes',target:'main',value:has('blue')?'#3FA9FF':has('purple')?'#B44CFF':has('green')?'#3DDC84':has('white')?'#FFFFFF':'#FF3030'});
  if(/\b(mirror|swap sides|other side)\b/.test(p))ops.push({op:'mirror'});else if(has('flip'))ops.push({op:'flip',target:'main'});
  if(/\b(closer|zoom in|bigger character|make (?:him|her|them) bigger)\b/.test(p))ops.push({op:'scale',target:'main',num:1.25});
  if(/\b(move|put)\b[^.]*\b(left)\b/.test(p)&&!ops.some(o=>o.op.startsWith('add')))ops.push({op:'move',target:'main',num:.28});
  if(/\b(move|put)\b[^.]*\b(right)\b/.test(p)&&!ops.some(o=>o.op.startsWith('add')))ops.push({op:'move',target:'main',num:.72});
  return ops;}
const pick=(a,i)=>a.length?a[((i%a.length)+a.length)%a.length]:undefined;
function builtIn(prompt,edits,n){const base=parse(prompt),seed=[...String(prompt)].reduce((h,c)=>h*31+c.charCodeAt(0)|0,VERS.length*7);
  const kinds=new Set(edits.map(e=>e.k)),worlds=WORLDS(),moods=Object.keys(GRADES),poses=POSEN(),cur=(state.bgs[0]||{}).kind;
  const near={night:['cave','end','nether'],nether:['night','end','cave'],snowy:['peaks','night','forest'],sunset:['beach','desert','plains'],cave:['night','nether','end'],desert:['sunset','beach','peaks'],beach:['sunset','plains','desert'],forest:['plains','snowy','sunset'],plains:['forest','sunset','beach'],peaks:['snowy','forest','sunset'],end:['night','nether','cave']};
  const out=[{title:'As asked',ops:base.slice()}];
  const alt=[];if(base.some(o=>o.op==='world')||kinds.has('world')){const w=(base.find(o=>o.op==='world')||{}).value||cur;alt.push({op:'world',value:pick((near[w]||worlds).filter(k=>BG[k]),seed)});alt.push({op:'camera',num:((state.bgs[0]||{}).yaw||0)+70});}
  if(kinds.has('pose')||base.some(o=>o.op==='pose')||!alt.length){const p=pick(poses.filter(x=>x!=='Stand'),seed+2);if(mainChar()&&mainChar().type==='char')alt.push({op:'pose',target:'main',value:p});}
  if(kinds.has('move'))alt.push({op:'mirror'});if(kinds.has('style'))alt.push({op:'text_style',target:'main',value:pick(STYLES.map(s=>s[0]),seed+3)});
  if(!alt.length)alt.push({op:'mood',value:pick(moods,seed+1)});
  out.push({title:'Another take',ops:[...base.filter(o=>!alt.some(a=>a.op===o.op)),...alt]});
  const bold=[{op:'mood',value:base.find(o=>o.op==='mood')?.value==='Horror'?'Horror':pick(['Epic','Blockbuster','Cinematic'],seed)},{op:'text_size',target:'main',num:1.18}];if(!base.some(o=>o.op==='particles'))bold.push({op:'particles',value:pick(['sparkles','embers','glyphs'],seed+4)});if(mainChar())bold.push({op:'scale',target:'main',num:1.12});
  out.push({title:'Pushed further',ops:[...base.filter(o=>o.op!=='mood'&&o.op!=='text_size'),...bold]});
  if(!base.length&&!edits.length){out[0]={title:'Moodier',ops:[{op:'mood',value:pick(['Cinematic','Moody','Epic'],seed)}]};}
  return out.slice(0,n);}

/* ---------- Claude engine (optional): same operations, planned by Claude ---------- */
const keyOf=()=>{try{return localStorage.getItem('rb:anthropicKey')||'';}catch(e){return'';}};
const aiOn=()=>!!(cfg().aiProxyUrl||keyOf());
const OP_ENUM=['world','camera','mood','particles','text','add_text','text_style','text_color','text_size','add_mob','add_item','add_sticker','add_char','pose','armor','armor_piece','enchant','hold','move','move_y','rotate','scale','flip','flip_v','mirror','glow_eyes','fx','remove'];
const SCHEMA={type:'object',additionalProperties:false,required:['versions'],properties:{versions:{type:'array',items:{type:'object',additionalProperties:false,required:['title','ops'],properties:{title:{type:'string'},ops:{type:'array',items:{type:'object',additionalProperties:false,required:['op','target','value','num'],properties:{op:{type:'string',enum:OP_ENUM},target:{type:['string','null']},value:{type:['string','null']},num:{type:['number','null']}}}}}}}}};
function sceneBrief(){const L=state.layers.map(l=>({id:l.id,type:l.type,...(l.type==='text'?{text:l.text,size:l.size,font:l.font}:{}),...(l.type==='char'?{pose:POSES.find(p=>JSON.stringify(p[1])===JSON.stringify(l.pose))?.[0]||'custom',armor:l.armor||null,hold:l.hold||null}:{}),...(l.type==='mob'?{mob:l.mob}:{}),...(l.type==='img'||l.type==='obj'?{asset:l.img||l.ref}:{}),x:Math.round(l.x/W*100)/100,y:Math.round(l.y/H*100)/100,flip:!!l.flip}));
  return{size:[W,H],world:(state.bgs[0]||{}).kind,camera_yaw:Math.round((state.bgs[0]||{}).yaw||0),fx:state.fx,layers:L};}
const SYSTEM=`You plan edits for Renderblender, a Minecraft thumbnail editor. You get the current design as JSON, what the person typed, and the edits they made by hand ("visual prompt"). Reply with 1 to 3 versions; each is a short title and a list of operations. Make the versions meaningfully different from each other (layout, world, mood, pose, wording), all faithful to the request; when hand edits are given, read them as the direction the person wants and push further that way. Only use the allowed values below. target is a layer id from the design, "text" (the main title), "char" (the main character), "last" (what this version just added), "mob:<mob>", "item:<item>", "sticker:<sticker>", "all:mob" / "all:text" / "all:sticker" (for remove), or null. armor_piece value is "helmet|chest|legs|boots:<material or none>". text_color value is a hex colour. mood and glow_eyes accept "none". num is a number where the operation needs one (positions are 0 to 1 across the canvas, sizes are multipliers), otherwise null. value is null when unused. Keep text short and punchy, in capitals for titles, and never include anything rude or unsafe for kids.
- fx: value 'dof' (background blur, num 0-24) or 'bri' (brightness, num -0.5..0.5). Add rel:1 to change by num instead of set.`;
function vocab(){return{worlds:WORLDS(),moods:Object.keys(GRADES),particles:['none','sparkles','embers','snow','dust','smoke','swirls','rays','totem','hearts','crits','happy','notes','flames','souls','bubbles','glyphs','portal','confetti','angry','drips'],text_styles:STYLES.map(s=>s[0]),poses:POSEN(),armor:['none',...(window.MC&&MC.armor||[])],mobs:MOBK(),items:ITEMS().map(i=>i[0]).slice(0,120),stickers:STK().map(([id])=>id.replace(/^a:/,''))};}
let sdk=null;
async function claude(prompt,edits,n){const body={model:'claude-opus-5-5',max_tokens:16000,output_config:{effort:'medium',format:{type:'json_schema',schema:SCHEMA}},system:SYSTEM,
    messages:[{role:'user',content:JSON.stringify({allowed:vocab(),design:sceneBrief(),typed:prompt||'',hand_edits:edits.map(e=>e.t),versions_wanted:n})}]};
  if(cfg().aiProxyUrl){const r=await fetch(cfg().aiProxyUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw new Error('The AI service said no ('+r.status+')');return readReply(await r.json());}
  if(!sdk)sdk=(await import('https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.15.0/+esm')).default;
  const client=new sdk({apiKey:keyOf(),dangerouslyAllowBrowser:true});
  const res=await client.beta.messages.create({...body,betas:['server-side-fallback-2026-07-01'],fallbacks:'default'});return readReply(res);}
function readReply(res){if(res.stop_reason==='refusal')throw new Error('Claude wouldn’t make that one. Try different words');const t=(res.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');const j=JSON.parse(t);return(j.versions||[]).slice(0,3);}

/* ---------- Spark: what it needs to know about the design ---------- */
function sparkCtx(n,edits){const ly=state.layers.filter(l=>!l.hidden),C=mainPlayer();
  return{n,edits,seed:VERS.length*7+CHAT.length,canAddChar:typeof addChar==='function',
    worlds:WORLDS().map(k=>[k,SCENES[k].name]),moods:Object.keys(GRADES),styles:STYLES.map(s=>s[0]),poses:POSEN(),armor:(window.MC&&MC.armor)||[],
    mobs:MOBK().map(k=>[k,RBMOBS.DEFS[k].name]),items:ITEMS(),stickers:STK().map(([id,nm])=>[id.replace(/^a:/,''),nm]),
    scene:{world:(state.bgs[0]||{}).kind,yaw:Math.round((state.bgs[0]||{}).yaw||0),hasChar:!!C,signs:ly.filter(l=>RBSIGN.is(l)).length,signText:ly.filter(l=>RBSIGN.is(l)&&l.sign).map(l=>l.sign.text||''),eyes:ly.some(l=>l.type==='char'&&l.eyes>0),chars:ly.filter(l=>l.type==='char').map(l=>{const sk=(SKINS.get(l.skin)||{}).name||'';return{id:l.id,name:l.tag||sk||'the character',names:[sk,String(l.skin).replace(/^[a-z]+:/,'')],x:l.x/W,main:l===C,eyes:l.eyes>0,hold:l.hold?String(l.hold).replace(/^i:/,''):null,posed:Object.values(l.pose||{}).some(v=>v)&&JSON.stringify(l.pose)!==l.aip};}),texts:ly.filter(l=>l.type==='text').map(l=>({text:l.text,size:l.size})),
      mobs:ly.filter(l=>l.type==='mob').map(l=>l.mob),items:ly.filter(l=>/^i:/.test(l.ref||l.img||'')).map(l=>(l.ref||l.img).slice(2)),stickers:ly.filter(isStk).map(l=>l.img.slice(2)),
      hold:C&&C.hold?String(C.hold).replace(/^i:/,''):null}};}
const engine=()=>aiOn()?'claude':window.RBSPARK?'spark':'basic';
function say(who,t){if(!t)return;CHAT.push({who,t,at:Date.now()});if(CHAT.length>40)CHAT.splice(0,CHAT.length-40);drawChat();}
function drawChat(){const c=$('#pChat');if(!c)return;c.innerHTML='';const last=CHAT.slice(-4);c.hidden=!last.length;
  for(const m of last)c.append(el('div',{class:'cm '+m.who},el('b',{},m.who==='you'?'You':m.who==='claude'?'Claude':'Spark'),el('span',{},m.t)));c.scrollTop=c.scrollHeight;}

/* ---------- Spark's language model: asked when the quick planner didn't follow, or would change nothing ---------- */
const LLM=()=>window.RBLLM,TEACH=()=>window.RBTEACH&&RBTEACH.on()?RBTEACH:null;
async function deeper(prompt,ctx,res){const L=LLM(),T=TEACH();if(!prompt)return res;
  if(T&&(res.kind==='edit'||res.miss)){const l=T.exact(prompt);if(l)return{...RBSPARK.expand(clone(l.ops),ctx),src:'lesson'};}
  if(!L)return res;
  const v1=((res.versions||[])[0]||{}).ops||[],same=res.kind==='edit'&&v1.length&&!(ctx.edits||[]).length&&v1.every(o=>o.op==='world'&&o.value===ctx.scene.world);
  const near=T&&res.kind==='edit'&&T.similar(prompt,1).some(x=>x.s>=.6&&x.l.how==='taught');
  if(!(res.miss||same||near)||/^\s*(what|why|how|who|when|where|are|do|does|is)\b[^?]*\?\s*$/i.test(prompt))return res;
  if(!(await L.supported()))return res;
  if(L.state!=='ready'){if(L.state!=='loading')await L.auto();if(!(await L.ready(120000,p=>setBusy(p>=1?'Almost ready…':`Getting ready… ${Math.round(p*100)}%`))))return res;}
  setBusy('Working out what you mean…');let ops=[];const redo=FB&&FB.st==='wrong'&&FB.p===prompt;
  try{ops=await L.ask(prompt,ctx,{shots:T?T.shots(prompt):[],temp:redo?.8:0});const who=RBSPARK.whoIn(prompt,ctx.scene);if(who)ops=ops.map(o=>o.target==='char'?{...o,target:who}:o);}catch(e){console.warn('Spark language model:',e.message);}
  return ops.length?{...RBSPARK.expand(ops,ctx),src:'model'}:res;}
function drawAI(){const c=$('#pEng'),L=LLM();if(!c||engine()!=='spark')return;const l=L&&L.state==='loading';
  c.textContent='✦ Spark AI'+(l?L.progress>=1?' · almost ready':` · getting ready ${Math.round(L.progress*100)}%`:'');
  c.title='Spark is Renderblender’s own AI. It runs on your device: free, no account. Say “help” to see what it knows.'+(L&&L.can&&L.pref()!=='off'?` The first time, it fetches its ${L.SIZE} brain and keeps it here.`:'');}

/* ---------- teaching (only in a browser switched on with #teach) ---------- */
function drawTeach(){const b=$('#pTeach'),T=TEACH();if(!b)return;b.innerHTML='';b.hidden=!T||!FB;if(b.hidden)return;
  const ctx=()=>sparkCtx(1,[]);
  if(FB.st==='done'){b.append(el('span',{class:'bt'},FB.say));return;}
  if(FB.st==='ask'){b.append(el('span',{class:'bt'},FB.ops.length?'Did Spark get that right?':'Want to teach Spark that one?'));
    if(FB.ops.length)b.append(el('button',{class:'bgo',onclick:()=>{T.add(FB.p,FB.ops,'liked');T.log({p:FB.p,src:FB.src,ops:FB.ops,rate:'good'});FB.st='done';FB.say=`Saved. Spark knows ${T.count} lesson${T.count===1?'':'s'} now.`;drawTeach();}},'Good'));
    b.append(el('button',{class:'bno',onclick:()=>{T.log({p:FB.p,src:FB.src,ops:FB.ops,rate:'bad'});T.forget(FB.p);FB.st='wrong';drawTeach();$('#pTeach input').focus();}},FB.ops.length?'Wrong':'Teach it'));return;}
  const inp=el('input',{type:'text',ariaLabel:'What Spark should have done',placeholder:'night, add a creeper, shocked pose',onkeydown:e=>{e.stopPropagation();if(e.key==='Enter')teach();}});
  const teach=()=>{const r=RBSPARK.plan(inp.value,ctx()),ops=r.kind==='edit'?r.versions[0].ops.filter(o=>!o.x):[];
    if(!ops.length){inp.focus();toast('Use words Spark knows: a world, mob, item, pose, mood or title');return;}
    const p=FB.p;T.add(p,ops,'taught');T.log({p,src:FB.src,ops,rate:'taught',words:inp.value});
    // the wrong ones make way for the right ones
    const f=vById(FB.from);if(f)openV(f);const gone=FB.ids.filter(id=>id!==CURV&&id!==BASEV&&!VERS.some(v=>v.parent===id));VERS=VERS.filter(v=>!gone.includes(v.id));if(FRESH)FRESH=FRESH.filter(id=>!gone.includes(id));
    FB=null;drawTeach();$('#pText').value=p;create();};
  b.append(el('span',{class:'bt'},`What should “${FB.p.length>40?FB.p.slice(0,39)+'…':FB.p}” do? Say it as plain orders.`),inp,el('button',{class:'bgo',onclick:teach},'Teach'),el('button',{class:'bno',onclick:()=>{const p=FB.p,f=vById(FB.from);if(f)openV(f);$('#pText').value=p;create();}},'Just try again'));}
function saveLessons(){const a=el('a',{href:URL.createObjectURL(new Blob([RBTEACH.dump()],{type:'application/json'})),download:'spark-lessons.json'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}

/* ---------- making versions ---------- */
async function create(){if(busy)return;commitEdits();const ta=$('#pText'),full=ta.value.trim(),useEd=$('#pEdits')&&$('#pEdits').checked,n=+($('#pCount')||{value:3}).value||3;
  let prompt=full,edits=useEd?editsNow():[],back='';
  if(!prompt&&!edits.length){ta.focus();toast('Type what to change, or make some changes by hand first');return;}
  busy=true;setBusy('Thinking…');await ensureRoot();
  // "undo that, and…": back to the version before, then the rest from there
  {const rest=window.RBSPARK&&RBSPARK.undoThen(full),b=rest&&vById(BASEV),p=b&&vById(b.parent);if(p){openV(p);prompt=rest;edits=[];back=`Went back to ${p.label} first. `;}}
  const eng=engine(),ctx=eng==='spark'?sparkCtx(n,edits):null;let plans,res=null;
  if(full)say('you',full);ta.value='';
  if(eng==='spark'){res=RBSPARK.plan(prompt,ctx);res=await deeper(prompt,ctx,res);
    if(res.kind==='chat'){say('spark',back+res.reply);busy=false;setBusy('');if(back)drawBoard();FB=res.miss?{p:prompt,ops:[],ids:[],src:'miss',st:'ask'}:null;drawTeach();return;}
    if(res.kind==='undo'){busy=false;setBusy('');
      // undo the last batch of versions made from here; if there are none, step back to the version before
      const lastV=VERS[VERS.length-1],now=vById(BASEV),b0=lastV&&lastV.parent&&lastV.title!=='Your edits'?batch(lastV):[],back=lastV&&vById(lastV.parent);
      if(back&&b0.length&&(b0.includes(now)||now===back)&&!VERS.some(v=>b0.some(x=>x.id===v.parent))){openV(back);ANCHOR=back.id;FRESH=null;FB=null;VERS=VERS.filter(v=>!b0.includes(v));drawBoard();scheduleSave();say('spark',`Took back the last ${b0.length>1?b0.length+' versions':'version'} (${b0.map(v=>v.label).join(', ')}). You’re on ${back.label} again.`);return;}}
    if(res.kind==='undo'||res.kind==='reset'){const b=vById(BASEV),to=res.kind==='reset'?VERS[0]:b&&vById(b.parent);busy=false;setBusy('');
      if(!to||to===b){say('spark',res.kind==='reset'?'You’re already at the start.':'There’s nothing before this one.');return;}checkout(to,false,true);say('spark',(res.kind==='reset'?'Back to the start, ':'Went back to ')+to.label+(to.title?' · '+to.title:'')+'.');return;}
    plans=res.versions;}
  else try{plans=eng==='claude'?await claude(prompt,edits,n):builtIn(prompt,edits,n);}catch(e){console.warn(e);toast((e.message||'Claude didn’t answer')+'. Spark is making them instead');
    if(window.RBSPARK){const r=RBSPARK.plan(prompt,sparkCtx(n,edits));if(r.kind==='edit'){res=r;plans=r.versions;}else plans=[];}else plans=builtIn(prompt,edits,n);}
  // hand edits are their own version already (commitEdits)
  const parent=vById(BASEV)||VERS[0];
  const from=clone(parent.data),startData=snap(),made=[];let i=0;
  for(const pl of plans||[]){i++;setBusy(`Making version ${i} of ${plans.length}…`);applying=true;ap0(clone(from));const had=new Set(state.layers.map(l=>l.id)),did=applyOps(pl.ops);fitLayers&&fitLayers();const tidied=did.length&&window.RBDESIGN?RBDESIGN.polish(had,did,i-1):[],data=snap();applying=false;if(raf){cancelAnimationFrame(raf);raf=0;}
    // skip a version when none of what you asked for could be done (extras alone don't count)
    if(!did.length||(pl.ops.some(o=>!o.x)&&!did.some(o=>!o.x)))continue;const v=await addVersion(data,parent,full||'(from your edits)',edits,pl.title||'');made.push(v);v._did=did;v._said=tidied;}
  applying=true;ap0(startData);applying=false;render();
  if(made.length){CURV=parent.id;BASEV=parent.id;FRESH=made.map(v=>v.id);ANCHOR=made[0].id;
    // the next prompt builds on the version you just asked for, so nothing you said before is lost
    if(MODE==='prompt')openV(made[0]);}busy=false;setBusy('');drawBoard(made.map(v=>v.id));
  if(MODE==='build'&&made.length){drawStrip();toast('New versions are ready on the strip below');}
  FB=res&&prompt?{p:prompt,ops:made.length?res.versions[0].ops.filter(o=>!o.x):[],ids:made.map(v=>v.id),from:parent.id,src:res.src||'rules',st:'ask'}:null;drawTeach();
  const R=res?RBSPARK.reply(res,made.map(v=>({label:v.label,title:v.title,ops:v._did})),ctx||sparkCtx(n,edits)):made.length?`Made ${made.length} version${made.length>1?'s':''}: ${made.map(v=>v.label+(v.title?' · '+v.title:'')).join(', ')}.`:'Nothing changed. Try naming a world, mood, mob, pose or the words to use.';
  const extra=made.length&&made[0]._said.length?' I also '+made[0]._said.join(' and ')+'.':'';made.forEach(v=>{delete v._did;delete v._said;});say(res?'spark':eng==='claude'?'claude':'spark',back+R+extra);scheduleSave();}
/* ---------- opening a version. Changes made by hand stay with the version they were made on (v.wip) ---------- */
const cmp=d=>JSON.stringify([d.bgs,d.split,d.layers,d.fx,(d.sizes||[]).map(s=>[s.format,s.bgs,s.layers,s.fx])]);
const flush=()=>{if(raf){cancelAnimationFrame(raf);draw();}};
const pic=v=>v.wipThumb||v.thumb;
const touched=v=>!!v&&(v.id===CURV?cmp(snap())!==cmp(v.data):!!v.wip);
function stash(){const b=vById(CURV);if(!b)return;const now=snap();if(cmp(now)===cmp(b.data)){delete b.wip;delete b.wipThumb;return;}
  if(b.wip&&cmp(b.wip)===cmp(now))return;b.wip=now;flush();b.wipThumb=makeThumb();}
function openV(v,raw){if(PV)cancelPreview();if(TEDIT&&document.activeElement)document.activeElement.blur();
  clearTimeout(HIST.t);histPush(histSnap());stash();
  const d=clone(raw?v.data:v.wip||v.data);delete d.title;delete d.curSkin;d.grid=state.grid;   // the file's name isn't part of a version
  if(d.sizes){const i=d.sizes.findIndex(s=>s.format===FORMAT),s=d.sizes[i];if(s&&i!==d.sizeCur)Object.assign(d,{sizeCur:i,format:s.format,bgs:s.bgs,split:s.split,layers:s.layers,fx:s.fx});}   // stay on the size you're looking at
  applying=true;ap0(d);applying=false;CURV=BASEV=v.id;charCache.clear();objCache.clear();BGC.clear();select(null);SWITCHED='Opened '+v.label;render();buildPanel();scheduleSave();}
function checkout(v,toBuild,raw){if(!v)return;openV(v,raw);ANCHOR=v.id;FRESH=null;
  if(toBuild){const T=TEACH();if(T&&FB&&FB.st==='ask'&&FB.ids.includes(v.id)&&FB.ops.length){T.add(FB.p,FB.ops,'picked');T.log({p:FB.p,src:FB.src,ops:FB.ops,rate:'picked'});}setMode('build');}else drawBoard();}
// undo, redo and the timeline can land on a step from another version: the strip follows
{const hp=histPush,ha=histApply;
  histPush=function(s,label,thumb){const n=HIST.stack[HIST.i]!==s;hp(s,label||SWITCHED||undefined,thumb);if(n&&HIST.meta[HIST.i])HIST.meta[HIST.i].v=CURV;SWITCHED='';if(n)markStrip();};
  histApply=function(str){const m=HIST.meta[HIST.stack[HIST.i]===str?HIST.i:HIST.stack.lastIndexOf(str)];if(m&&m.v&&m.v!==CURV&&vById(m.v)){stash();CURV=BASEV=m.v;}ha(str);drawStrip();};}

/* ---------- the version strip under the picture in Build: every version on this branch, in order ---------- */
const batch=v=>VERS.filter(x=>x.parent===v.parent&&x.prompt===v.prompt&&(x.title==='Your edits')===(v.title==='Your edits'));
function groups(){let a=vById(ANCHOR);const make=a=>{const g=[batch(a)];let p=a;while((p=vById(p.parent)))g.unshift([p]);
    for(let c=a;c;){const ks=VERS.filter(x=>x.parent===c.id);if(!ks.length)break;const b=batch(ks[ks.length-1]);g.push(b);c=b.filter(x=>VERS.some(y=>y.parent===x.id)).pop();}return g;};
  if(!a||!make(a).flat().some(v=>v.id===CURV)){a=vById(CURV);if(!a)return[];ANCHOR=a.id;}return make(a);}
const lane=()=>groups().flat();
let stripKey='';
function drawStrip(){const s=$('#vstrip');if(!s)return;const g=groups(),flat=g.flat(),show=flat.length>1;if(s.hidden===show){s.hidden=!show;}if(!show){stripKey='';return;}
  const key=g.map(b=>b.map(v=>v.id).join()).join('|'),box=s.querySelector('.vsbox');
  if(key!==stripKey){stripKey=key;box.innerHTML='';g.forEach((b,i)=>{if(i)box.append(el('i',{class:'vsgap'}));for(const v of b){const n=el('button',{class:'vs',title:v.label+(v.title?' · '+v.title:''),onclick:()=>{if(!dragged)flip(v);}},el('img',{alt:'',draggable:false}),el('span',{class:'tag'},v.label));n.dataset.v=v.id;box.append(n);}});}
  markStrip();}
const midStrip=now=>{const n=$('#vstrip .vs.on'),b=n&&n.parentNode;if(b)b.scrollTo({left:n.offsetLeft-b.offsetLeft-(b.clientWidth-n.offsetWidth)/2,behavior:now||calm()?'auto':'smooth'});};
function markStrip(){const s=$('#vstrip');if(!s||s.hidden)return;const c=vById(CURV),flat=lane(),i=flat.indexOf(c);
  for(const n of s.querySelectorAll('.vs')){const v=vById(n.dataset.v),on=v===c;if(!v)continue;n.classList.toggle('on',on);n.classList.toggle('ed',touched(v));n.setAttribute('aria-pressed',on);const im=n.firstChild,src=pic(v);if(im._s!==src){if(!im._s)im.onload=()=>midStrip(true);im._s=src;im.src=src;}}
  midStrip();
  s.querySelector('.vsn b').textContent=c?c.label:'';s.querySelector('.vsn span').textContent=c?(c.title||'Start'):'';s.querySelector('.vsr').hidden=!touched(c);
  const a=s.querySelectorAll('.vsa');a[0].disabled=i<=0;a[1].disabled=i>=flat.length-1;}
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const step=d=>{const f=lane(),i=f.findIndex(v=>v.id===CURV);if(f[i+d])flip(f[i+d]);};
/* the picture slides across: the old one out, the new one in from the side it sits on */
let FLIP=null,dragged=false;
function endFlip(){if(!FLIP)return;const f=FLIP;FLIP=null;f.an.forEach(a=>a.cancel());f.box.remove();cv.style.visibility='';}
function ghost(w){const k=Math.min(1,w*(devicePixelRatio||1)/W),c=mk(W*k,H*k);c.getContext('2d').drawImage(scene,0,0,c.width,c.height);return c;}
function flip(v,raw){if(!v||(v.id===CURV&&!raw)||busy||drag)return;const f=lane(),dir=f.indexOf(v)<f.findIndex(x=>x.id===CURV)?-1:1;endFlip();
  const st=$('#stage'),r=cv.getBoundingClientRect(),s=st.getBoundingClientRect(),still=calm()||!r.width||MODE!=='build';let a=null;if(!still){flush();a=ghost(r.width);}
  openV(v,raw);FRESH=null;flush();drawStrip();if(still)return;
  const b=ghost(r.width),box=el('div',{class:'vflip'},a,b),far=Math.max(r.width+36,s.width*.5+r.width*.5);for(const c of[a,b])c.style.cssText=`left:${r.left-s.left}px;top:${r.top-s.top}px;width:${r.width}px;height:${r.height}px`;
  const o={duration:380,easing:'cubic-bezier(.22,.75,.2,1)',fill:'both'},x=n=>`translateX(${n}px)`;
  st.append(box);cv.style.visibility='hidden';
  const an=raw?[a.animate({opacity:[1,0]},o),b.animate({opacity:[0,1]},o)]:[a.animate({transform:[x(0)+' scale(1)',x(-dir*far)+' scale(.94)']},o),b.animate({transform:[x(dir*far)+' scale(.94)',x(0)+' scale(1)']},o)];
  const me=FLIP={box,an};an[1].onfinish=()=>{if(FLIP===me)endFlip();};setTimeout(()=>{if(FLIP===me)endFlip();},700);}
function stripUI(){const col=$('#stage').parentNode;if($('#vstrip')||!col)return;
  const s=el('div',{id:'vstrip',hidden:true,role:'group',ariaLabel:'Versions'},el('div',{class:'vsn'},el('b',{}),el('span',{}),el('button',{class:'vsr',hidden:true,title:'Take my changes off this version',onclick:()=>{const v=vById(CURV);if(!v)return;flip(v,true);delete v.wip;delete v.wipThumb;markStrip();toast('Your changes are off '+v.label+'. Undo brings them back');}},'Reset')),
    el('button',{class:'vsa',title:'Version before ( , )',ariaLabel:'Version before',onclick:()=>step(-1)},'‹'),el('div',{class:'vsbox'}),el('button',{class:'vsa',title:'Next version ( . )',ariaLabel:'Next version',onclick:()=>step(1)},'›'));
  col.append(s);const box=s.querySelector('.vsbox');
  // scroll over it, or drag it, to run through the versions
  let acc=0,last=0,px=null;s.addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();const now=performance.now();if(now-last>260)acc=0;acc+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;if(Math.abs(acc)>=30&&now-(s._t||0)>190){s._t=now;step(acc>0?1:-1);acc=0;}last=now;},{passive:false});
  box.addEventListener('pointerdown',e=>{px=e.clientX;dragged=false;});
  addEventListener('pointermove',e=>{if(px===null)return;const d=e.clientX-px;if(Math.abs(d)>46){dragged=true;px=e.clientX;step(d<0?1:-1);}});
  for(const t of['pointerup','pointercancel'])addEventListener(t,()=>{px=null;setTimeout(()=>{dragged=false;},0);});
  addEventListener('keydown',e=>{if((e.key!==','&&e.key!=='.')||e.metaKey||e.ctrlKey||e.altKey||MODE!=='build'||s.hidden||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;e.preventDefault();step(e.key==='.'?1:-1);});}

/* ---------- ideas: one-tap prompts that fit this design ---------- */
function ideas(){const out=[],k=(state.bgs[0]||{}).kind,t=mainText(),c=mainChar();
  if(k!=='night'&&BG.night)out.push('Make it night');if(k!=='nether'&&BG.nether)out.push('Take it to the Nether');
  if(MOBK().includes('creeper')&&!state.layers.some(l=>l.mob==='creeper'))out.push('Add a creeper behind');
  out.unshift('Surprise me');if(t)out.push('Give it a clickbait title');if(!(state.fx.dof>0))out.push('Blur the background');if(t)out.push('Bigger gold title');if(c&&c.type==='char'){out.push('Make it scary','Shocked pose');if(!c.armor)out.push('Diamond armour');out.push('Holding a diamond sword');}
  out.push('Add explosions','Cinematic mood','Add flame particles','Mirror the layout');if(!t)out.push('Add the title "DAY 100"');
  return uniqA(out).slice(0,9);}
const uniqA=a=>[...new Set(a)];

/* ---------- board UI ---------- */
function ui(){if($('#board'))return;const st=$('#stage');
  const b=el('div',{id:'board',hidden:true},el('div',{class:'bwrap',id:'bwrap'}));
  const dock=el('div',{id:'pdock',hidden:true},
    el('div',{class:'prow1'},el('span',{class:'from',id:'pFrom'}),el('span',{class:'eng',id:'pEng'}),el('span',{class:'sp'}),el('label',{class:'pedits',id:'pEditsW'},el('input',{type:'checkbox',id:'pEdits',checked:true}),el('span',{id:'pEditsT'}))),
    el('div',{class:'pchat',id:'pChat',hidden:true,ariaLive:'polite'}),el('div',{class:'pbrain',id:'pTeach',hidden:true}),
    el('div',{class:'prow2'},el('textarea',{id:'pText',rows:2,placeholder:'Tell Spark what to change: “make it night, add 2 creepers behind me, title says \u201CI SURVIVED\u201D”',onkeydown:e=>{e.stopPropagation();if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();create();}}}),
      el('div',{class:'pact'},el('select',{id:'pCount','aria-label':'How many versions'},...[3,2,1].map(n=>el('option',{value:n},n+(n>1?' versions':' version')))),el('button',{class:'go',id:'pGo',onclick:create},'Create'))),
    el('div',{class:'ideas',id:'pIdeas'}),el('div',{class:'pbusy',id:'pBusy'}));
  const pv=el('div',{id:'vprev',hidden:true,onclick:e=>{if(e.target.id==='vprev')e.currentTarget.hidden=true;}},el('div',{class:'vcard'},el('div',{class:'vh'},el('b',{id:'vpT'}),el('button',{class:'x',onclick:()=>{$('#vprev').hidden=true;},'aria-label':'Close'},'×')),el('img',{id:'vpImg',alt:''}),el('p',{id:'vpP',class:'vpp'}),
    el('div',{class:'vacts'},el('button',{class:'go',id:'vpEdit'},'Edit this one'),el('button',{id:'vpFrom'},'Make versions from this'))));
  {const t=dock.querySelector('#pText');for(const[k,v]of[['autocorrect','off'],['autocapitalize','off'],['spellcheck','false'],['enterkeyhint','send'],['aria-label','What to change']])t.setAttribute(k,v);}   // autocorrect would turn “nether” into “neither”
  const bz=el('div',{id:'bzoom',hidden:true},el('button',{title:'Zoom out (⌘−)',ariaLabel:'Zoom out',onclick:()=>boardZoom(BZ/1.25)},'−'),el('button',{id:'bzPct',title:'Back to 100%',onclick:()=>boardZoom(1)},Math.round(BZ*100)+'%'),el('button',{title:'Zoom in (⌘+)',ariaLabel:'Zoom in',onclick:()=>boardZoom(BZ*1.25)},'+'),el('button',{title:'Show every version (⌘0)',onclick:boardFit},'Fit'));
  b.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();boardZoom(BZ*Math.exp(-e.deltaY*(e.ctrlKey?.012:.004)),e.clientX,e.clientY);},{passive:false});
  {let p=null;const two=e=>{const[a,c]=e.touches;return{d:Math.hypot(a.clientX-c.clientX,a.clientY-c.clientY),x:(a.clientX+c.clientX)/2,y:(a.clientY+c.clientY)/2};};
    b.addEventListener('touchstart',e=>{if(e.touches.length===2){e.preventDefault();p={...two(e),z:BZ};}},{passive:false});b.addEventListener('touchmove',e=>{if(p&&e.touches.length===2){e.preventDefault();const t=two(e);boardZoom(p.z*t.d/p.d,t.x,t.y);}},{passive:false});b.addEventListener('touchend',e=>{if(e.touches.length<2)p=null;});}
  addEventListener('keydown',e=>{if(MODE!=='prompt'||!(e.metaKey||e.ctrlKey)||!['=','+','-','0'].includes(e.key))return;e.preventDefault();e.stopImmediatePropagation();if(e.key==='0')boardFit();else boardZoom(BZ*(e.key==='-'?.8:1.25));},true);
  st.append(b,dock,pv,bz);for(const n of[b,dock,pv,bz]){for(const t of['pointerdown','mousedown','dblclick','contextmenu','dragover','drop'])n.addEventListener(t,e=>e.stopPropagation());n.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});}}
/* ---------- zooming the board ---------- */
let BZ=(()=>{try{return Math.max(.2,Math.min(1.5,+localStorage.getItem('rb:boardzoom')||1));}catch(e){return 1;}})();
function boardZoom(z,cx,cy){const B=$('#board'),w=$('#bwrap');if(!B||!w)return;const r=B.getBoundingClientRect();cx=cx==null?r.width/2:cx-r.left;cy=cy==null?(r.height-($('#pdock').offsetHeight||0))/2:cy-r.top;
  const n=Math.max(.2,Math.min(1.5,z)),u=(B.scrollLeft+cx)/BZ,v=(B.scrollTop+cy)/BZ;BZ=n;w.style.transform=`scale(${n})`;B.scrollLeft=u*n-cx;B.scrollTop=v*n-cy;$('#bzPct').textContent=Math.round(n*100)+'%';try{localStorage.setItem('rb:boardzoom',n);}catch(e){}}
function boardFit(){const B=$('#board'),w=$('#bwrap');if(!B||!VERS.length)return;boardZoom(Math.min(1,B.clientWidth/w._w,(B.clientHeight-$('#pdock').offsetHeight-24)/w._h));B.scrollTo(0,0);}
function setBusy(t){const e=$('#pBusy');if(e){e.textContent=t;e.classList.toggle('on',!!t);}const g=$('#pGo');if(g)g.disabled=!!t;}
function drawBoard(fresh){if(!$('#bwrap'))return;const wrap=$('#bwrap');wrap.innerHTML='';if(!VERS.length){wrap.append(el('p',{class:'bempty'},'Your versions show up here. Describe a change below and press Create.'));return;}
  // tree layout: x by depth, y by order
  const kids=id=>VERS.filter(v=>v.parent===id),pos=new Map();let row=0;const CW=250,CH=172,GX=150;
  const walk=(v,d)=>{const ks=kids(v.id);if(!ks.length){pos.set(v.id,{d,r:row++});return;}ks.forEach(k=>walk(k,d+1));const rs=ks.map(k=>pos.get(k.id).r);pos.set(v.id,{d,r:(Math.min(...rs)+Math.max(...rs))/2});};
  VERS.filter(v=>!v.parent||!vById(v.parent)).forEach(r=>walk(r,0));
  const X=p=>40+p.d*(CW+GX),Y=p=>36+p.r*(CH+34);let mw=0,mh=0;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('edges');wrap.append(svg);
  const notes=new Map();
  for(const v of VERS){const p=pos.get(v.id);if(!p)continue;const x=X(p),y=Y(p);mw=Math.max(mw,x+CW+40);mh=Math.max(mh,y+CH+40);
    const card=el('div',{className:'vnode'+(v.id===CURV?' cur':'')+(v.id===BASEV?' base':'')+(fresh&&fresh.includes(v.id)?' fresh':''),style:`left:${x}px;top:${y}px;width:${CW}px`,onclick:()=>openPrev(v)},
      el('div',{class:'vl'},el('span',{class:'tag'},v.label),el('span',{class:'vt'},v.title||(v.parent?'':'Start')),v.id===BASEV?el('span',{class:'basechip'},'starting point'):null),el('div',{class:'vimg'},el('img',{src:pic(v),alt:''})));
    wrap.append(card);
    const par=vById(v.parent);if(par&&pos.get(par.id)){const pp=pos.get(par.id),x1=X(pp)+CW,y1=Y(pp)+CH/2+10,x2=x,y2=y+CH/2+10,mx=x1+GX/2;
      const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',`M${x1} ${y1} H${mx-10} Q${mx} ${y1} ${mx} ${y1+(y2>y1?10:y2<y1?-10:0)} V${y2+(y2>y1?-10:y2<y1?10:0)} Q${mx} ${y2} ${mx+10} ${y2} H${x2-6}`);svg.append(path);
      const key=par.id+'|'+v.prompt+'|'+(v.edits||[]).length;if((v.prompt||(v.edits||[]).length)&&!notes.has(key)){const own=v.title==='Your edits',fromEd=par.title==='Your edits';notes.set(key,{x:x1+9,y:y+22,text:v.prompt&&v.prompt!=='(from your edits)'?v.prompt:(fromEd&&!own?'More in the direction of your edits':''),edits:fromEd&&!own?[]:(v.edits||[]),own});}}}
  for(const n of notes.values()){const note=el('div',{class:'pnote'+(n.own?' hand':''),onclick:e=>e.currentTarget.classList.toggle('open'),style:`left:${n.x}px;top:${n.y}px`},n.text?el('div',{},n.text):null,n.edits.length?el('div',{class:'ed'},'✋ '+n.edits.length+' hand edit'+(n.edits.length>1?'s':''),el('span',{class:'tip'},n.edits.map(e=>'• '+e.t).join('\n'))):null);if(!n.text&&n.own)note.prepend(el('div',{},'Your edits'));wrap.append(note);}
  svg.setAttribute('width',mw);svg.setAttribute('height',mh);wrap.style.width=mw+'px';wrap.style.height=mh+'px';wrap._w=mw;wrap._h=mh;wrap.style.transform=`scale(${BZ})`;drawDock();
  {const f=wrap.querySelector(fresh&&fresh.length?'.vnode.fresh':'.vnode.base'),B=$('#board');if(f&&B)B.scrollTo({left:Math.max(0,f.offsetLeft*BZ-B.clientWidth*.45),top:Math.max(0,f.offsetTop*BZ-100),behavior:'smooth'});}}
function openPrev(v){$('#vpT').textContent=v.label+(v.title?' · '+v.title:'');$('#vpImg').src=pic(v);$('#vpP').textContent=v.prompt&&v.prompt!=='(from your edits)'?'“'+v.prompt+'”':(v.edits||[]).length?(v.edits.map(e=>e.t).join(' · ')):'';
  $('#vpEdit').onclick=()=>{$('#vprev').hidden=true;checkout(v,true);toast('Editing '+v.label+'. Your changes here can become the next prompt');};
  $('#vpFrom').onclick=()=>{$('#vprev').hidden=true;checkout(v,false);$('#pText').focus();};$('#vprev').hidden=false;}
function drawDock(){if(!$('#pdock'))return;const b=vById(BASEV);$('#pFrom').textContent=b?'From '+b.label+(b.title?' · '+b.title:''):'From your design';
  const e=engine();$('#pEng').textContent=cfg().aiProxyUrl?'Claude':keyOf()?'Claude (your key)':e==='spark'?'✦ Spark AI':'Built-in engine';$('#pEng').classList.toggle('spark',e==='spark');
  if(e==='claude')$('#pEng').title='Versions are planned by Claude';drawAI();drawTeach();drawChat();
  const ed=editsNow();$('#pEditsW').hidden=!ed.length;$('#pEditsT').textContent=ed.length?`Follow my ${ed.length} hand edit${ed.length>1?'s':''}`:'';$('#pEditsW').title=ed.map(e=>e.t).join('\n');
  const I=$('#pIdeas');I.innerHTML='';I.append(el('span',{class:'il'},'Ideas'),...ideas().map(t=>el('button',{onclick:()=>{const ta=$('#pText');ta.value=ta.value.trim()?ta.value.trim().replace(/[.,]?$/,', ')+t.toLowerCase():t;ta.focus();}},t)));}

/* ---------- modes ---------- */
let wired=false;
async function wake(){const L=LLM();if(!L||engine()!=='spark')return;if(!wired){wired=true;L.on(drawAI);}if(await L.supported()){L.auto();drawAI();}}
async function setMode(m){const was=MODE;MODE=m;document.body.classList.toggle('pmode',m==='prompt');document.querySelectorAll('#modes button').forEach(b=>b.classList.toggle('on',b.dataset.m===m));
  $('#board').hidden=$('#pdock').hidden=$('#bzoom').hidden=m!=='prompt';if(m==='prompt'){endFlip();select(null);if(!VERS.length){setBusy('Saving your starting point…');await ensureRoot();setBusy('');}const mine=busy?null:commitEdits();drawBoard(mine?[mine.id]:undefined);setTimeout(()=>$('#pText').focus(),60);wake();}else{$('#vprev').hidden=true;
    // coming back from Prompt: the newest version is the one on the canvas, with the others on the strip
    if(was==='prompt'){const v=!busy&&(FRESH||[]).map(vById).find(Boolean);if(v){FRESH=null;ANCHOR=v.id;if(v.id!==CURV)openV(v);}drawStrip();requestAnimationFrame(()=>{flush();if(calm())return;const o={duration:320,easing:'cubic-bezier(.22,.75,.2,1)'};cv.animate({opacity:[0,1]},o);const s=$('#vstrip');if(!s.hidden)s.animate({opacity:[0,1],transform:['translateY(14px)','none']},o);});}
    render();}
  try{localStorage.setItem('rb:mode',m);}catch(e){}}
function header(){const h=document.querySelector('header');if(!h||$('#modes'))return;
  const mb=(m,ic,t,tip)=>{const b=el('button',{className:m==='build'?'on':'',title:tip,onclick:()=>setMode(m)},el('span',{class:'mi'},ic),t);b.dataset.m=m;return b;};
  const modes=el('div',{id:'modes',role:'tablist'},mb('build','✋','Build','Make it yourself with the tools'),mb('prompt','✦','Prompt','Describe changes and get new versions'));modes.setAttribute('aria-label','How to work');h.insertBefore(modes,h.querySelector('.sp'));
  // fewer buttons: Help, Grid and Download move into ⋯
  const more=el('button',{class:'link',id:'moreBtn',title:'More','aria-label':'More'},'⋯');const sh=$('#shareBtn');h.insertBefore(more,sh);
  for(const s of['a.link[href="guide.html"]','#gridBtn','#saveBtn'])h.querySelector(s)?.classList.add('tucked');
  more.onclick=e=>{const r=more.getBoundingClientRect();openMenu(r.left,r.bottom+6,[{t:'Help and guide',do:()=>window.open('guide.html','_blank')},{t:state.grid?'Hide grid':'Show grid',k:"⌘'",do:toggleGrid},{t:'Download file',do:()=>$('#saveBtn').click()},'-',...(TEACH()?[{t:'Save Spark’s lessons ('+RBTEACH.count+')',off:!RBTEACH.count,do:saveLessons},{t:'Forget all lessons',off:!RBTEACH.count,do:()=>{if(confirm('Forget everything you taught Spark in this browser? This can’t be undone.')){RBTEACH.clear();toast('Lessons cleared');}}},'-']:[]),
    ...(LLM()&&LLM().can?[LLM().pref()==='off'?{t:'Turn Spark’s story brain on ('+LLM().SIZE+')',do:()=>{LLM().setPref('');toast('It gets ready when you open Prompt');if(MODE==='prompt')wake();}}:{t:'Turn Spark’s story brain off (frees '+LLM().SIZE+')',do:async()=>{await LLM().forget();toast('Off. Spark still answers plain requests');}}]:[]),{t:'AI settings…',do:aiSettings}]);};}
function aiSettings(){const cur=keyOf();if(cfg().aiProxyUrl){alert('Prompt mode is using Claude through this site’s own AI service. Nothing to set up.');return;}
  const k=prompt('Prompt mode uses Spark, Renderblender’s own AI. It runs in your browser, so it’s free.\n\nIf you have your own Anthropic API key, you can paste it to use Claude instead. It is kept only in this browser and sent only to Anthropic. Leave empty to use Spark.',cur);
  if(k===null)return;try{if(k.trim())localStorage.setItem('rb:anthropicKey',k.trim());else localStorage.removeItem('rb:anthropicKey');}catch(e){}drawDock();toast(k.trim()?'Claude is on for Prompt mode':'Using Spark');}

/* ---------- styles ---------- */
const css=`
#modes{position:absolute;left:50%;transform:translateX(-50%);display:inline-flex;gap:2px;padding:3px;background:var(--soft,#F4F3EF);clip-path:var(--notch)}
#modes button{display:inline-flex;align-items:center;gap:6px;border:0;background:none;font:inherit;font-size:13px;font-weight:500;line-height:18px;padding:4px 14px;color:var(--sub,#63635E);cursor:pointer;clip-path:var(--notch)}
#modes button .mi{font-size:12px}#modes button:hover{color:var(--ink)}
#modes button.on{background:#fff;color:var(--ink);box-shadow:inset 0 -2px 0 var(--ember)}
#modes button[data-m="prompt"].on{background:var(--coal);color:var(--bone,#FBF1DD);box-shadow:inset 0 -2px 0 var(--ember)}
header .tucked{display:none!important}
body.pmode #rbxSizes{visibility:hidden;height:0!important;min-height:0!important;padding:0!important;margin:0!important;border:0!important;overflow:hidden}
@media (max-width:1240px){#modes{position:static;transform:none;flex:none}}@media (max-width:900px){header .wm,header .hdiv{display:none}}@media (max-width:430px){#modes button .mi{display:none}}
body.pmode:not(.rbm) main{grid-template-columns:0 minmax(0,1fr) 0!important}body.rbm.pmode #msheet{display:none!important}body.rbm.pmode main{padding-bottom:0!important;padding-right:0!important}body.rbm.pmode .stage{padding:0}body.pmode aside.l,body.pmode aside.r{visibility:hidden;overflow:hidden}
body.pmode #cv,body.pmode .zoombar,body.pmode #tb,body.pmode #pv,body.pmode #tedit{display:none!important}
#board{position:absolute;inset:0;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y;overscroll-behavior:contain;background:#F2EFE8 radial-gradient(circle,#D9D4C9 1px,transparent 1.4px) 0 0/22px 22px;padding-bottom:calc(var(--dockh,230px) + 28px)}
#board[hidden]{display:none}
.bwrap{position:relative;min-width:100%;min-height:100%}
.bempty{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);color:var(--sub);font-size:15px;text-align:center;max-width:360px}
.edges{position:absolute;left:0;top:0;pointer-events:none;overflow:visible}.edges path{fill:none;stroke:#BDB6A8;stroke-width:1.5}
.vnode{position:absolute;cursor:pointer;transition:transform .15s}
.vnode:hover{transform:translateY(-2px)}
.vnode .vl{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:500;color:var(--ink);margin:0 0 6px;white-space:nowrap}
.vnode .tag{font-size:10.5px;font-weight:700;padding:0 6px;line-height:17px;background:#E4E0F7;color:#4B3FB0;clip-path:var(--notch)}
.vnode .vt{overflow:hidden;text-overflow:ellipsis}
.vnode .basechip{margin-left:auto;font-size:10.5px;color:var(--ember);font-weight:600}
.vnode .vimg{background:#fff;padding:8px;clip-path:var(--notch8,var(--notch));box-shadow:inset 0 0 0 1px #E2DDD2,inset 0 -3px 0 #E2DDD2}
.vnode .vimg img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}
.vnode.cur .vimg{box-shadow:inset 0 0 0 2px var(--ember),inset 0 -4px 0 var(--ember)}
.vnode.fresh{animation:vin .5s cubic-bezier(.2,.8,.2,1.15) both}@keyframes vin{from{opacity:0;transform:translateX(-14px) scale(.96)}}
.pnote{position:absolute;width:132px;font-size:11.5px;line-height:15px;color:#4A3A10;background:#FFF0A8;padding:7px 8px;clip-path:var(--notch);box-shadow:inset 0 -2px 0 #EAD36A;z-index:2;max-height:84px;overflow:hidden}
.pnote.hand{background:#FFE1CC;box-shadow:inset 0 -2px 0 #F2B48C;color:#5A2A0A}
.pnote .ed{margin-top:4px;font-weight:600;position:relative}.pnote .tip{display:none}
.pnote:hover,.pnote.open{max-height:none;z-index:4}.pnote:hover .tip,.pnote.open .tip{display:block;white-space:pre-line;font-weight:400;margin-top:4px}
#pdock{position:absolute;left:50%;bottom:calc(max(16px,env(safe-area-inset-bottom) + 8px) + var(--kb,0px));transform:translateX(-50%);width:min(760px,calc(100% - 24px));background:#fff;clip-path:var(--notch8,var(--notch));box-shadow:inset 0 0 0 1px #E2DDD2,inset 0 -4px 0 #E2DDD2;padding:10px 12px 10px;z-index:9}
#pdock[hidden]{display:none}
.prow1{display:flex;align-items:center;gap:8px;font-size:12px;margin-bottom:6px;color:var(--sub)}
.prow1 .from{font-weight:600;color:var(--ink)}.prow1 .eng{padding:0 7px;line-height:18px;background:var(--soft);clip-path:var(--notch);font-size:11px;cursor:help}.prow1 .eng.spark{background:var(--coal);color:var(--gold);font-weight:700}.prow1 .sp{flex:1}
.pchat{max-height:132px;overflow:auto;display:flex;flex-direction:column;gap:5px;margin:0 0 8px;padding:2px 0}.pchat[hidden]{display:none}
.pchat .cm{font-size:13px;line-height:18px;color:var(--ink);display:flex;gap:8px;align-items:baseline}
.pchat .cm b{flex:none;font-size:10.5px;font-weight:700;letter-spacing:.02em;padding:0 6px;line-height:17px;clip-path:var(--notch);background:var(--soft);color:var(--sub)}
.pchat .cm.spark b,.pchat .cm.claude b{background:var(--coal);color:var(--gold)}.pchat .cm.you span{color:var(--sub)}
.pedits{display:inline-flex;align-items:center;gap:6px;cursor:pointer;color:var(--ember);font-weight:600}.pedits[hidden]{display:none}
.prow2{display:flex;gap:8px;align-items:stretch}
#pText{flex:1;resize:none;font:inherit;font-size:15px;line-height:21px;border:0;background:#FBF8F1;padding:8px 10px;color:var(--ink);outline:none;min-height:46px}
#pText:focus{box-shadow:inset 0 0 0 2px var(--ember)}
.pact{display:flex;flex-direction:column;gap:6px;justify-content:flex-end}
.pact select{font:inherit;font-size:12px;border:1px solid var(--line);background:#fff;padding:2px 4px;color:var(--sub)}
.pact .go{font:inherit;font-weight:600;font-size:14px;border:0;padding:8px 18px;cursor:pointer;background:var(--ember);color:#fff;clip-path:var(--notch);box-shadow:inset 0 -3px 0 var(--brick),inset 0 2px 0 rgba(255,255,255,.22)}
.pact .go:disabled{opacity:.6;cursor:progress}.pact .go:active{transform:translateY(1px)}
.ideas{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;align-items:center}
.ideas .il{font-size:11px;font-weight:700;color:#8A6D00;background:#FFF0A8;padding:0 7px;line-height:20px;clip-path:var(--notch)}
.ideas button{font:inherit;font-size:12px;border:0;background:var(--soft);color:var(--sub);padding:2px 9px;line-height:18px;cursor:pointer;clip-path:var(--notch)}
.ideas button:hover{color:var(--ink);background:#FFF3D1}
.pbrain{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 8px;padding:8px 10px;background:#FFF7DE;box-shadow:inset 0 0 0 1px #EBDCA8;clip-path:var(--notch);font-size:12.5px;line-height:18px;color:var(--ink)}.pbrain[hidden]{display:none}
.pbrain .bt{flex:1 1 260px}.pbrain button{font:inherit;font-weight:600;border:0;padding:4px 12px;cursor:pointer;clip-path:var(--notch)}.pbrain .bgo{background:var(--coal);color:var(--gold)}.pbrain .bno{background:none;color:var(--sub)}.pbrain .bno:hover{color:var(--ink)}
.pbrain input{flex:1 1 220px;font:inherit;border:0;background:#fff;box-shadow:inset 0 0 0 1px #EBDCA8;padding:5px 8px;color:var(--ink);outline:none;min-width:0}.pbrain input:focus{box-shadow:inset 0 0 0 2px var(--ember)}
#bzoom{position:absolute;right:14px;top:12px;display:flex;background:#fff;padding:2px;z-index:8;clip-path:var(--notch);box-shadow:inset 0 0 0 1px var(--line),inset 0 -3px 0 var(--line);font-size:12px}#bzoom[hidden]{display:none}
#bzoom button{border:0;background:none;font:inherit;font-weight:500;height:26px;min-width:28px;padding:0 8px;color:var(--sub);cursor:pointer}#bzoom button:hover{background:var(--soft);color:var(--ink)}
.bwrap{transform-origin:0 0}
.rbx-col{grid-template-rows:auto minmax(0,1fr) auto}
#vstrip{display:flex;align-items:center;gap:8px;padding:8px 14px;background:var(--bg,#fff);border-top:1px solid var(--line);min-width:0;user-select:none;-webkit-user-select:none}#vstrip[hidden],body.pmode #vstrip{display:none}
#vstrip .vsn{flex:0 0 150px;min-width:0;font-size:12.5px;line-height:17px;color:var(--sub)}#vstrip .vsn b{display:block;color:var(--ink);font-size:14px}#vstrip .vsn span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#vstrip .vsr{border:0;background:none;font:inherit;font-size:12px;font-weight:600;color:var(--ember);padding:0;cursor:pointer}#vstrip .vsr[hidden]{display:none}
#vstrip .vsa{flex:none;width:30px;height:44px;border:0;background:var(--soft);font-size:20px;line-height:1;color:var(--ink);cursor:pointer;clip-path:var(--notch)}#vstrip .vsa:hover:not(:disabled){background:#FFF3D1}#vstrip .vsa:disabled{opacity:.35;cursor:default}
#vstrip .vsbox{flex:1;display:flex;align-items:center;gap:8px;overflow:hidden;touch-action:none;cursor:grab;padding:3px 0}#vstrip .vsbox::before,#vstrip .vsbox::after{content:"";margin:auto}
#vstrip .vs{flex:none;position:relative;border:0;padding:3px;background:#E2DDD2;cursor:pointer;opacity:.62;transform:scale(.9);transition:transform .28s cubic-bezier(.22,.75,.2,1),opacity .2s,background .2s}#vstrip .vs:hover{opacity:.9}
#vstrip .vs img{display:block;height:50px;width:auto;min-width:28px;max-width:89px;pointer-events:none}#vstrip .vs.on{opacity:1;transform:none;background:var(--ember)}
#vstrip .vs .tag{position:absolute;left:3px;bottom:3px;font-size:10.5px;font-weight:700;line-height:15px;padding:0 5px;background:var(--coal);color:var(--gold)}#vstrip .vs.ed::after{content:"";position:absolute;right:5px;top:5px;width:8px;height:8px;background:var(--gold);box-shadow:0 0 0 2px var(--coal)}
#vstrip .vsgap{flex:none;width:2px;height:30px;background:var(--line)}#vstrip button:focus-visible{outline:2px solid var(--ember);outline-offset:1px}
.vflip{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:3}.vflip canvas{position:absolute;display:block;will-change:transform}
@media (max-width:760px){#vstrip{padding:5px 8px;gap:6px}#vstrip .vsn{display:none}#vstrip .vs img{height:38px}}
@media (prefers-reduced-motion:reduce){#vstrip .vs{transition:none}}
.pbusy{display:none;margin-top:8px;font-size:12.5px;font-weight:600;color:var(--ember)}.pbusy.on{display:block}
.pbusy.on::before{content:"";display:inline-block;width:8px;height:8px;margin-right:8px;background:var(--gold);box-shadow:inset -2px -2px 0 var(--ember);animation:pspin .8s steps(4) infinite}@keyframes pspin{to{transform:rotate(360deg)}}
#vprev{position:absolute;inset:0;z-index:12;background:rgba(26,15,10,.45);display:grid;place-items:center;padding:20px}
#vprev[hidden]{display:none}
#vprev .vcard{background:#fff;width:min(920px,100%);padding:14px 16px;clip-path:var(--notch8,var(--notch))}
#vprev .vh{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}#vprev .x{border:0;background:none;font-size:22px;cursor:pointer;color:var(--mute)}
#vprev img{display:block;width:100%;aspect-ratio:16/9;object-fit:contain;background:#F2EFE8}
#vprev .vpp{margin:10px 0 0;font-size:13px;color:var(--sub);min-height:1px}
#vprev .vacts{display:flex;gap:8px;margin-top:10px}#vprev .vacts button{font:inherit;font-size:14px;font-weight:500;border:0;padding:8px 14px;cursor:pointer;clip-path:var(--notch);background:var(--soft)}
#vprev .vacts .go{background:var(--ember);color:#fff;box-shadow:inset 0 -3px 0 var(--brick)}
@media (max-width:760px){#pdock{bottom:calc(max(8px,env(safe-area-inset-bottom)) + var(--kb,0px))}.pact{flex-direction:row;align-items:flex-end}.prow2{flex-direction:column}}
@media (max-height:820px){.pchat{max-height:78px}}
/* iPad and phones: finger-sized targets, a 16px box so Safari doesn't zoom in, ideas in one swipeable row */
${['body.rbt ','@media (pointer:coarse){'].map(p=>{const w=r=>p.startsWith('@')?r:r.split(',').map(x=>p+x.trim()).join(',');const R=[
  ['#pText,#pCount','font-size:16px'],['#pText','min-height:50px'],['.pact select','height:34px'],['.pact .go','padding:10px 20px;font-size:15px'],
  ['.ideas','flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;touch-action:pan-x;margin-left:-2px;padding:2px'],['.ideas::-webkit-scrollbar','display:none'],
  ['.ideas button','flex:none;white-space:nowrap;font-size:13.5px;line-height:20px;padding:7px 12px'],['.ideas .il','flex:none'],
  ['#modes button','padding:7px 16px'],['.pedits','padding:6px 0'],['.pedits input','width:20px;height:20px'],
  ['#vprev .x','width:44px;height:44px'],['#vprev .vacts button','padding:11px 16px;font-size:15px'],['.pchat .cm','font-size:14px;line-height:20px']];
  return(p.startsWith('@')?p:'')+R.map(([a,b])=>w(a)+'{'+b+'}').join('')+(p.startsWith('@')?'}':'');}).join('\n')}
`;
document.head.append(el('style',{},css));
header();ui();stripUI();
{const d=$('#pdock'),b=$('#board');if(window.ResizeObserver&&d&&b)new ResizeObserver(()=>{if(d.offsetHeight)b.style.setProperty('--dockh',d.offsetHeight+'px');}).observe(d);
  // on-screen keyboard (iPad / phone): keep the prompt box above it
  if(window.visualViewport&&d){const kb=()=>{const k=Math.max(0,Math.round(innerHeight-visualViewport.height-visualViewport.offsetTop));d.style.setProperty('--kb',(k>60&&document.activeElement&&document.activeElement.id==='pText'?k:0)+'px');};
    visualViewport.addEventListener('resize',kb);visualViewport.addEventListener('scroll',kb);$('#pText').addEventListener('focus',()=>setTimeout(kb,350));$('#pText').addEventListener('blur',()=>setTimeout(kb,100));}}
// a hand edit in Build mode updates the "include my edits" count next time Prompt opens
window.RBPROMPT={setMode,create,diffEdits,editsNow,parse,builtIn,applyOps,sparkCtx,get chat(){return CHAT;},get versions(){return VERS;},get mode(){return MODE;}};
})();
