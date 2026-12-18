/* Renderblender Prompt mode.
   Two ways to work: Build (make it yourself with the tools) and Prompt (describe a change).
   Every prompt makes new versions next to the one you started from, so you can branch, compare and pick:
   A1 → A2, B1, C1 … like a tree. Edits you make by hand in Build mode become a "visual prompt": they are
   described in words and sent along with what you type, and the new versions push further in that direction.
   Versions are planned by Spark, Renderblender's own AI (rb-spark.js: runs in the browser, free, no account,
   works offline), or by Claude if the site owner set up a proxy (RB_CONFIG.aiProxyUrl) or you added your own
   API key. Spark also answers in a chat line. Loaded after the editor; uses its globals. */
(()=>{
'use strict';
const cfg=()=>window.RB_CONFIG||{};
let VERS=[],CURV=null,BASEV=null,MODE='build',busy=false,applying=false,CHAT=[],LAST=null;
const vById=id=>VERS.find(v=>v.id===id);
const clone=o=>JSON.parse(JSON.stringify(o));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;

/* ---------- keep versions inside the project ---------- */
const pd0=projectData;projectData=function(){const d=pd0();d.versions=VERS;d.curV=CURV;d.chat=CHAT.slice(-20);return d;};
const ap0=applyProject;applyProject=function(P){ap0(P);if(applying)return;VERS=Array.isArray(P.versions)?P.versions:[];CHAT=Array.isArray(P.chat)?P.chat:[];CURV=P.curV&&vById(P.curV)?P.curV:null;BASEV=CURV;drawBoard();};
const snap=()=>{const d=pd0();delete d.versions;delete d.curV;delete d.chat;delete d.imgMeta;delete d.at;return clone(d);};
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
const editsNow=()=>{const b=vById(BASEV);return b?diffEdits(b.data,snap()):[];};

/* ---------- operations: what both engines produce, applied the same way ---------- */
const WORLDS=()=>Object.keys(SCENES).filter(k=>BG[k]);
const STK=()=>[...IMG.entries()].filter(([,i])=>i.grp==='Shapes').map(([id,i])=>[id,i.name]);
const ITEMS=()=>(window.MC&&MC.items||[]).filter(([id])=>IMG.has('i:'+id)).map(([id,n])=>[id,n||id.replace(/_/g,' ')]);
const MOBK=()=>window.RBMOBS?RBMOBS.ORDER.filter(k=>RBMOBS.ready(k)):[];
const POSEN=()=>POSES.map(p=>p[0]);
const mainText=()=>state.layers.filter(l=>l.type==='text'&&!l.hidden).sort((a,b)=>(b.size||0)-(a.size||0))[0];
const mainChar=()=>state.layers.filter(l=>(l.type==='char'||l.type==='mob')&&!l.hidden).sort((a,b)=>(b.s||0)-(a.s||0))[0];
const mainPlayer=()=>state.layers.filter(l=>l.type==='char'&&!l.hidden).sort((a,b)=>(b.s||0)-(a.s||0))[0];
const isStk=l=>(l.type==='img'&&/^a:/.test(l.img||''));
const lastOf=f=>{const a=state.layers.filter(f);return a[a.length-1];};
// targets: a layer id, "main", "text", "char", "last" (what this plan just added), "mob:creeper", "item:diamond", "sticker:arrow"
function target(t,kind){if(t==='last')return LAST&&state.layers.includes(LAST)?LAST:(kind==='text'?mainText():mainChar());
  if(t==='text')return mainText();if(t==='char')return mainPlayer()||mainChar();
  if(t&&t.startsWith('mob:'))return lastOf(l=>l.type==='mob'&&l.mob===t.slice(4));
  if(t&&t.startsWith('item:'))return lastOf(l=>(l.ref||l.img)==='i:'+t.slice(5));
  if(t&&t.startsWith('sticker:'))return lastOf(l=>l.img==='a:'+t.slice(8));
  if(t&&t!=='main'&&byId(t))return byId(t);return kind==='text'?mainText():mainChar();}
let ADDN=0;function applyOps(ops){const did=[];LAST=null;ADDN=0;for(const o of ops||[])try{const r=applyOp(o);if(r)did.push(o);}catch(e){console.warn('op failed',o,e);}return did;}
const GKEYS=()=>[...new Set(Object.values(GRADES).flatMap(g=>Object.keys(g)))];
function applyOp(o){const v=o.value,n=o.num;switch(o.op){
  case'world':{if(!BG[v])return;state.bgs=state.bgs.map((b,i)=>i===0?{...b,kind:v,yaw:b.yaw}:b);return'world';}
  case'camera':{state.bgs[0]={...state.bgs[0],yaw:((+n||0)%360+360)%360};return'camera';}
  case'fx':{const lim={dof:[0,24],bri:[-.5,.5],bloom:[0,1]}[v];if(!lim)return;const cur=state.fx[v]||0,nv=Math.max(lim[0],Math.min(lim[1],o.rel?cur+(+o.num||0):+o.num||0));if(nv===cur)return;state.fx={...state.fx,[v]:Math.round(nv*100)/100};if(v==='dof'&&typeof BGC!=='undefined')BGC.clear();return'fx';}
  case'mood':{if(v==='none'){const fx={...state.fx};for(const k of GKEYS())if(typeof fx[k]==='number')fx[k]=0;state.fx=fx;return'mood';}const g=GRADES[v]||GRADES[cap(v||'')];if(!g)return;state.fx={...state.fx,...g};return'mood';}
  case'particles':{state.fx={...state.fx,ptype:v||'none',pamt:state.fx.pamt??.55};return'particles';}
  case'text':{const L=target(o.target,'text');if(L){L.text=String(v||'');return'text';}const t=addText(STYLES[0][1],String(v||''));t.y=H*.2;return'text';}
  case'add_text':{const big=mainText(),t=addText(STYLES[0][1],String(v||'NEW TEXT'));t.y=H*(n>0&&n<1?n:.2);if(big&&big!==t&&n>.5)t.size=Math.round((big.size||120)*.45);LAST=t;return'add_text';}
  case'text_color':{const L=target(o.target,'text');if(!L||!/^#[0-9a-f]{6}$/i.test(v||''))return;L.fill=v;L.grad=false;return'color';}
  case'move_y':{const L=target(o.target);if(!L||!(n>=0&&n<=1))return;L.y=H*n;return'move';}
  case'rotate':{const L=target(o.target);if(!L)return;L.rot=Math.max(-45,Math.min(45,+n||0));return'rotate';}
  case'flip_v':{const L=target(o.target);if(!L)return;L.flipV=!L.flipV;return'flip';}
  case'enchant':{const L=target(o.target);if(!L)return;if(L.type==='char'){if(!L.armor&&!(L.pieces&&Object.values(L.pieces).some(Boolean)))return;if(v&&PIECES.some(p=>p[0]===v))L.pieceG={...(L.pieceG||{}),[v]:true};else{L.armorG=true;L.pieceG=undefined;}}else if(L.type==='obj')L.glint=true;else return;return'enchant';}
  case'armor_piece':{const L=target(o.target),[pt,m]=String(v||'').split(':');if(!L||L.type!=='char'||!PIECES.some(p=>p[0]===pt))return;setPiece(L,pt,m&&m!=='none'?m:null);return'armor';}
  case'add_char':{if(typeof addChar!=='function')return;const L=addChar({});if(!L)return;L.x=W*(n>0&&n<1?n:.3);if(state.layers.some(l=>l.type==='char'&&l!==L))L.s*=.9;LAST=L;return'char';}
  case'text_style':{const L=target(o.target,'text'),st=STYLES.find(s=>s[0].toLowerCase()===String(v).toLowerCase());if(!L||!st)return;Object.assign(L,{plate:false,glitch:0},st[1]);return'style';}
  case'text_size':{const L=target(o.target,'text');if(!L)return;L.size=Math.round(Math.max(30,Math.min(400,(L.size||120)*(+n||1.2))));return'size';}
  case'add_mob':{if(!window.RBMOBS||!RBMOBS.ready(v))return;const C=mainPlayer()||mainChar(),given=n>0&&n<1,k=ADDN++;let x=W*(given?n:.72-k*.12),y=H*.62;
    // next to the character, alternating sides, a little further out each time
    if(C&&!given){const side=(C.x<W/2?1:-1)*(k%2?-1:1);x=C.x+side*W*(.15+.08*Math.floor(k/2));y=C.y-H*(.04+.015*k);}x=Math.max(W*.06,Math.min(W*.94,x));
    const L=RBMOBS.addMob(v,x,y);if(!L)return;LAST=L;
    if(C){L.s=(L.s||1)*(o.target==='front'?1:.85-.04*Math.min(3,k));const a=state.layers;a.splice(a.indexOf(L),1);a.splice(o.target==='front'?a.indexOf(C)+1:a.indexOf(C),0,L);}return'mob';}
  case'add_item':{const id=IMG.has('i:'+v)?'i:'+v:IMG.has(v)?v:null;if(!id)return;const L=addAsset(id,W*(n>0&&n<1?n:.75),H*(o.y>0&&o.y<1?o.y:.32));if(L)LAST=L;return L&&'item';}
  case'add_sticker':{const id=IMG.has('a:'+v)?'a:'+v:IMG.has(v)?v:null;if(!id)return;let x=W*(n>0&&n<1?n:.5),y=H*(o.y>0&&o.y<1?o.y:.5);
    const T=o.aim?target(o.aim):null;if(T&&T!==LAST){if(v==='ring'||v==='scribble'||v==='target'){x=T.x;y=T.y-H*.05;}else{x=T.x+(T.x>W/2?-1:1)*W*.17;y=T.y-H*.16;}}
    const before=state.layers.length,L=addAsset(id,x,y);if(!L)return;LAST=Array.isArray(L)?L[L.length-1]:(state.layers.length>before?state.layers[state.layers.length-1]:L);
    if(T&&(v==='arrow'||v==='curve')&&LAST&&LAST.type==='img'){LAST.flip=T.x>LAST.x?false:true;LAST.rot=T.y>LAST.y?18:-18;}return'sticker';}
  case'pose':{const L=target(o.target),p=POSES.find(p=>p[0].toLowerCase()===String(v).toLowerCase());if(!L||L.type!=='char'||!p)return;L.pose={...p[1]};return'pose';}
  case'armor':{const L=target(o.target);if(!L||L.type!=='char')return;setPiece(L,'all',v&&v!=='none'?v:null);return'armor';}
  case'hold':{const L=target(o.target);if(!L||L.type!=='char')return;L.hold=v&&v!=='none'&&IMG.has('i:'+v)?'i:'+v:null;return'hold';}
  case'move':{const L=target(o.target);if(!L||!(n>=0&&n<=1))return;L.x=W*n;return'move';}
  case'scale':{const L=target(o.target);if(!L)return;L.s=(L.s||1)*Math.max(.3,Math.min(3,+n||1.2));return'scale';}
  case'flip':{const L=target(o.target);if(!L)return;L.flip=!L.flip;return'flip';}
  case'mirror':{for(const L of state.layers){L.x=W-L.x;if(L.type!=='text')L.flip=!L.flip;}return'mirror';}
  case'glow_eyes':{const L=target(o.target);if(!L||L.type!=='char')return;if(v==='none'){if(!L.eyes)return;L.eyes=0;return'eyes';}L.eyes=1;L.eyec=/^#[0-9a-f]{6}$/i.test(v||'')?v:'#FF3030';return'eyes';}
  case'remove':{const t=String(o.target||'');if(t.startsWith('all:')){const r=t.slice(4),f=r==='text'?l=>l.type==='text':r==='mob'?l=>l.type==='mob':r.startsWith('mob:')?l=>l.type==='mob'&&l.mob===r.slice(4):r==='sticker'?isStk:r.startsWith('sticker:')?l=>l.img==='a:'+r.slice(8):r==='item'?l=>/^i:/.test(l.ref||l.img||''):null;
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
    scene:{world:(state.bgs[0]||{}).kind,yaw:Math.round((state.bgs[0]||{}).yaw||0),hasChar:!!C,texts:ly.filter(l=>l.type==='text').map(l=>({text:l.text,size:l.size})),
      mobs:ly.filter(l=>l.type==='mob').map(l=>l.mob),items:ly.filter(l=>/^i:/.test(l.ref||l.img||'')).map(l=>(l.ref||l.img).slice(2)),stickers:ly.filter(isStk).map(l=>l.img.slice(2)),
      hold:C&&C.hold?String(C.hold).replace(/^i:/,''):null}};}
const engine=()=>aiOn()?'claude':window.RBSPARK?'spark':'basic';
function say(who,t){if(!t)return;CHAT.push({who,t,at:Date.now()});if(CHAT.length>40)CHAT.splice(0,CHAT.length-40);drawChat();}
function drawChat(){const c=$('#pChat');if(!c)return;c.innerHTML='';const last=CHAT.slice(-4);c.hidden=!last.length;
  for(const m of last)c.append(el('div',{class:'cm '+m.who},el('b',{},m.who==='you'?'You':m.who==='claude'?'Claude':'Spark'),el('span',{},m.t)));c.scrollTop=c.scrollHeight;}

/* ---------- making versions ---------- */
async function create(){if(busy)return;const ta=$('#pText'),prompt=ta.value.trim(),useEd=$('#pEdits')&&$('#pEdits').checked,edits=useEd?editsNow():[],n=+($('#pCount')||{value:3}).value||3;
  if(!prompt&&!edits.length){ta.focus();toast('Type what to change, or make some changes by hand first');return;}
  busy=true;setBusy('Thinking…');await ensureRoot();
  const eng=engine(),ctx=eng==='spark'?sparkCtx(n,edits):null;let plans,res=null;
  if(prompt)say('you',prompt);ta.value='';
  if(eng==='spark'){res=RBSPARK.plan(prompt,ctx);
    if(res.kind==='chat'){say('spark',res.reply);busy=false;setBusy('');return;}
    if(res.kind==='undo'){busy=false;setBusy('');
      // undo the last batch of versions made from here; if there are none, step back to the version before
      const lastV=VERS[VERS.length-1],batch=lastV&&lastV.parent===BASEV?VERS.filter(v=>v.parent===lastV.parent&&v.prompt===lastV.prompt&&lastV.at-v.at<120000&&v.title!=='Your edits'):[];
      if(batch.length&&VERS.length>1){VERS=VERS.filter(v=>!batch.includes(v));drawBoard();scheduleSave();say('spark',`Removed the last ${batch.length>1?batch.length+' versions':'version'} (${batch.map(v=>v.label).join(', ')}).`);return;}}
    if(res.kind==='undo'||res.kind==='reset'){const b=vById(BASEV),to=res.kind==='reset'?VERS[0]:b&&vById(b.parent);busy=false;setBusy('');
      if(!to||to===b){say('spark',res.kind==='reset'?'You’re already at the start.':'There’s nothing before this one.');return;}checkout(to,false);say('spark',(res.kind==='reset'?'Back to the start, ':'Went back to ')+to.label+(to.title?' · '+to.title:'')+'.');return;}
    plans=res.versions;}
  else try{plans=eng==='claude'?await claude(prompt,edits,n):builtIn(prompt,edits,n);}catch(e){console.warn(e);toast((e.message||'Claude didn’t answer')+'. Spark is making them instead');
    if(window.RBSPARK){const r=RBSPARK.plan(prompt,sparkCtx(n,edits));if(r.kind==='edit'){res=r;plans=r.versions;}else plans=[];}else plans=builtIn(prompt,edits,n);}
  // hand edits become their own version first, so the tree shows them
  let parent=vById(BASEV)||VERS[0];if(edits.length){parent=await addVersion(snap(),parent,'',edits,'Your edits');}
  const from=clone(parent.data),startData=snap(),made=[];let i=0;
  for(const pl of plans||[]){i++;setBusy(`Making version ${i} of ${plans.length}…`);applying=true;ap0(clone(from));const did=applyOps(pl.ops);fitLayers&&fitLayers();const data=snap();applying=false;
    // skip a version when none of what you asked for could be done (extras alone don't count)
    if(!did.length||(pl.ops.some(o=>!o.x)&&!did.some(o=>!o.x)))continue;const v=await addVersion(data,parent,prompt||'(from your edits)',edits,pl.title||'');made.push(v);v._did=did;}
  applying=true;ap0(startData);applying=false;render();
  if(made.length){CURV=parent.id;BASEV=parent.id;}busy=false;setBusy('');drawBoard(made.map(v=>v.id));
  const R=res?RBSPARK.reply(res,made.map(v=>({label:v.label,title:v.title,ops:v._did})),ctx||sparkCtx(n,edits)):made.length?`Made ${made.length} version${made.length>1?'s':''}: ${made.map(v=>v.label+(v.title?' · '+v.title:'')).join(', ')}.`:'Nothing changed. Try naming a world, mood, mob, pose or the words to use.';
  made.forEach(v=>delete v._did);say(res?'spark':eng==='claude'?'claude':'spark',R);scheduleSave();}
function checkout(v,toBuild){if(!v)return;applying=true;ap0(clone(v.data));applying=false;CURV=v.id;BASEV=v.id;charCache.clear();objCache.clear();BGC.clear();select(null);render();buildPanel();scheduleSave();if(toBuild)setMode('build');else drawBoard();}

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
    el('div',{class:'pchat',id:'pChat',hidden:true,'aria-live':'polite'}),
    el('div',{class:'prow2'},el('textarea',{id:'pText',rows:2,placeholder:'Tell Spark what to change: “make it night, add 2 creepers behind me, title says \u201CI SURVIVED\u201D”',onkeydown:e=>{e.stopPropagation();if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();create();}}}),
      el('div',{class:'pact'},el('select',{id:'pCount','aria-label':'How many versions'},...[3,2,1].map(n=>el('option',{value:n},n+(n>1?' versions':' version')))),el('button',{class:'go',id:'pGo',onclick:create},'Create'))),
    el('div',{class:'ideas',id:'pIdeas'}),el('div',{class:'pbusy',id:'pBusy'}));
  const pv=el('div',{id:'vprev',hidden:true,onclick:e=>{if(e.target.id==='vprev')e.currentTarget.hidden=true;}},el('div',{class:'vcard'},el('div',{class:'vh'},el('b',{id:'vpT'}),el('button',{class:'x',onclick:()=>{$('#vprev').hidden=true;},'aria-label':'Close'},'×')),el('img',{id:'vpImg',alt:''}),el('p',{id:'vpP',class:'vpp'}),
    el('div',{class:'vacts'},el('button',{class:'go',id:'vpEdit'},'Edit this one'),el('button',{id:'vpFrom'},'Make versions from this'))));
  {const t=dock.querySelector('#pText');for(const[k,v]of[['autocorrect','off'],['autocapitalize','off'],['spellcheck','false'],['enterkeyhint','send'],['aria-label','What to change']])t.setAttribute(k,v);}   // autocorrect would turn “nether” into “neither”
  st.append(b,dock,pv);for(const n of[b,dock,pv]){for(const t of['pointerdown','mousedown','dblclick','contextmenu','dragover','drop'])n.addEventListener(t,e=>e.stopPropagation());n.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});}}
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
      el('div',{class:'vl'},el('span',{class:'tag'},v.label),el('span',{class:'vt'},v.title||(v.parent?'':'Start')),v.id===BASEV?el('span',{class:'basechip'},'starting point'):null),el('div',{class:'vimg'},el('img',{src:v.thumb,alt:''})));
    wrap.append(card);
    const par=vById(v.parent);if(par&&pos.get(par.id)){const pp=pos.get(par.id),x1=X(pp)+CW,y1=Y(pp)+CH/2+10,x2=x,y2=y+CH/2+10,mx=x1+GX/2;
      const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',`M${x1} ${y1} H${mx-10} Q${mx} ${y1} ${mx} ${y1+(y2>y1?10:y2<y1?-10:0)} V${y2+(y2>y1?-10:y2<y1?10:0)} Q${mx} ${y2} ${mx+10} ${y2} H${x2-6}`);svg.append(path);
      const key=par.id+'|'+v.prompt+'|'+(v.edits||[]).length;if((v.prompt||(v.edits||[]).length)&&!notes.has(key)){const own=v.title==='Your edits',fromEd=par.title==='Your edits';notes.set(key,{x:x1+9,y:y+22,text:v.prompt&&v.prompt!=='(from your edits)'?v.prompt:(fromEd&&!own?'More in the direction of your edits':''),edits:fromEd&&!own?[]:(v.edits||[]),own});}}}
  for(const n of notes.values()){const note=el('div',{class:'pnote'+(n.own?' hand':''),onclick:e=>e.currentTarget.classList.toggle('open'),style:`left:${n.x}px;top:${n.y}px`},n.text?el('div',{},n.text):null,n.edits.length?el('div',{class:'ed'},'✋ '+n.edits.length+' hand edit'+(n.edits.length>1?'s':''),el('span',{class:'tip'},n.edits.map(e=>'• '+e.t).join('\n'))):null);if(!n.text&&n.own)note.prepend(el('div',{},'Your edits'));wrap.append(note);}
  svg.setAttribute('width',mw);svg.setAttribute('height',mh);wrap.style.width=mw+'px';wrap.style.height=mh+'px';drawDock();
  {const f=wrap.querySelector(fresh&&fresh.length?'.vnode.fresh':'.vnode.base'),B=$('#board');if(f&&B)B.scrollTo({left:Math.max(0,f.offsetLeft-B.clientWidth*.45),top:Math.max(0,f.offsetTop-100),behavior:'smooth'});}}
function openPrev(v){$('#vpT').textContent=v.label+(v.title?' · '+v.title:'');$('#vpImg').src=v.thumb;$('#vpP').textContent=v.prompt&&v.prompt!=='(from your edits)'?'“'+v.prompt+'”':(v.edits||[]).length?(v.edits.map(e=>e.t).join(' · ')):'';
  $('#vpEdit').onclick=()=>{$('#vprev').hidden=true;checkout(v,true);toast('Editing '+v.label+'. Your changes here can become the next prompt');};
  $('#vpFrom').onclick=()=>{$('#vprev').hidden=true;checkout(v,false);$('#pText').focus();};$('#vprev').hidden=false;}
function drawDock(){if(!$('#pdock'))return;const b=vById(BASEV);$('#pFrom').textContent=b?'From '+b.label+(b.title?' · '+b.title:''):'From your design';
  const e=engine();$('#pEng').textContent=cfg().aiProxyUrl?'Claude':keyOf()?'Claude (your key)':e==='spark'?'✦ Spark AI':'Built-in engine';$('#pEng').classList.toggle('spark',e==='spark');
  $('#pEng').title=e==='claude'?'Versions are planned by Claude':'Spark is Renderblender’s own AI. It runs in your browser: free, no account, works offline. Say “help” to see what it knows';drawChat();
  const ed=editsNow();$('#pEditsW').hidden=!ed.length;$('#pEditsT').textContent=ed.length?`Include my ${ed.length} hand edit${ed.length>1?'s':''}`:'';$('#pEditsW').title=ed.map(e=>e.t).join('\n');
  const I=$('#pIdeas');I.innerHTML='';I.append(el('span',{class:'il'},'Ideas'),...ideas().map(t=>el('button',{onclick:()=>{const ta=$('#pText');ta.value=ta.value.trim()?ta.value.trim().replace(/[.,]?$/,', ')+t.toLowerCase():t;ta.focus();}},t)));}

/* ---------- modes ---------- */
async function setMode(m){MODE=m;document.body.classList.toggle('pmode',m==='prompt');document.querySelectorAll('#modes button').forEach(b=>b.classList.toggle('on',b.dataset.m===m));
  $('#board').hidden=$('#pdock').hidden=m!=='prompt';if(m==='prompt'){select(null);if(!VERS.length){setBusy('Saving your starting point…');await ensureRoot();setBusy('');}drawBoard();setTimeout(()=>$('#pText').focus(),60);}else{$('#vprev').hidden=true;render();}
  try{localStorage.setItem('rb:mode',m);}catch(e){}}
function header(){const h=document.querySelector('header');if(!h||$('#modes'))return;
  const mb=(m,ic,t,tip)=>{const b=el('button',{className:m==='build'?'on':'',title:tip,onclick:()=>setMode(m)},el('span',{class:'mi'},ic),t);b.dataset.m=m;return b;};
  const modes=el('div',{id:'modes',role:'tablist'},mb('build','✋','Build','Make it yourself with the tools'),mb('prompt','✦','Prompt','Describe changes and get new versions'));modes.setAttribute('aria-label','How to work');h.insertBefore(modes,h.querySelector('.sp'));
  // fewer buttons: Help, Grid and Download move into ⋯
  const more=el('button',{class:'link',id:'moreBtn',title:'More','aria-label':'More'},'⋯');const sh=$('#shareBtn');h.insertBefore(more,sh);
  for(const s of['a.link[href="guide.html"]','#gridBtn','#saveBtn'])h.querySelector(s)?.classList.add('tucked');
  more.onclick=e=>{const r=more.getBoundingClientRect();openMenu(r.left,r.bottom+6,[{t:'Help and guide',do:()=>window.open('guide.html','_blank')},{t:state.grid?'Hide grid':'Show grid',k:"⌘'",do:toggleGrid},{t:'Download file',do:()=>$('#saveBtn').click()},'-',{t:'AI settings…',do:aiSettings}]);};}
function aiSettings(){const cur=keyOf();if(cfg().aiProxyUrl){alert('Prompt mode is using Claude through this site’s own AI service. Nothing to set up.');return;}
  const k=prompt('Prompt mode uses Spark, Renderblender’s own AI. It runs in your browser, so it’s free and works offline.\n\nIf you have your own Anthropic API key, you can paste it to use Claude instead. It is kept only in this browser and sent only to Anthropic. Leave empty to use Spark.',cur);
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
@media (max-width:1240px){#modes{position:static;transform:none;flex:none}}@media (max-width:900px){header .wm,header .hdiv{display:none}}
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
header();ui();
{const d=$('#pdock'),b=$('#board');if(window.ResizeObserver&&d&&b)new ResizeObserver(()=>{if(d.offsetHeight)b.style.setProperty('--dockh',d.offsetHeight+'px');}).observe(d);
  // on-screen keyboard (iPad / phone): keep the prompt box above it
  if(window.visualViewport&&d){const kb=()=>{const k=Math.max(0,Math.round(innerHeight-visualViewport.height-visualViewport.offsetTop));d.style.setProperty('--kb',(k>60&&document.activeElement&&document.activeElement.id==='pText'?k:0)+'px');};
    visualViewport.addEventListener('resize',kb);visualViewport.addEventListener('scroll',kb);$('#pText').addEventListener('focus',()=>setTimeout(kb,350));$('#pText').addEventListener('blur',()=>setTimeout(kb,100));}}
// a hand edit in Build mode updates the "include my edits" count next time Prompt opens
window.RBPROMPT={setMode,create,diffEdits,editsNow,parse,builtIn,applyOps,sparkCtx,get chat(){return CHAT;},get versions(){return VERS;},get mode(){return MODE;}};
})();
