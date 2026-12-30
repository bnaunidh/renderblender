/* Edit with AI: say what to change about the thing you've selected ("raise the right arm", "fix the pose", "make it a creeper").
   The words are read here first, then by Spark's planner (rb-spark.js), then by the language model (rb-llm.js) if it's running.
   The first half is plain functions (tested in tests/spark.test.js); the second half is the box on the canvas. */
(root=>{
'use strict';
const cl=(v,a,b)=>Math.max(a,Math.min(b,v)),snap=(v,s)=>Math.round(v/s)*s;
const Z={ht:0,hy:0,hr:0,lean:0,ras:0,rar:4,las:0,lar:4,rls:0,rlr:0,lls:0,llr:0,reb:0,leb:0,rat:0,lat:0,rkn:0,lkn:0,bend:0,hip:0};
const LIM={ht:[-45,45],hy:[-80,80],hr:[-30,30],lean:[-30,35],ras:[-75,180],las:[-75,180],rar:[-35,170],lar:[-35,170],rls:[-60,95],lls:[-60,95],rlr:[-10,45],llr:[-10,45],reb:[0,135],leb:[0,135],rkn:[0,120],lkn:[0,120],rat:[-90,90],lat:[-90,90],bend:[-20,45],hip:[-35,35]};
const tidy=p=>{const o={};for(const k in p)if(k in Z&&Math.round(p[k])!==Z[k])o[k]=Math.round(p[k]);return o;};

/* stiff limbs like the game's: the hand or foot ends up pointing the same way, without the bend */
function blockify(p){const q={...Z,...p};for(const[s,r,e,t]of[['ras','rar','reb','rat'],['las','lar','leb','lat']])if(q[e]>=100&&q[r]>=60){q[s]=138;q[r]=-4;q[e]=q[t]=0;}   // a salute without elbows: the straight arm goes up to the brow
  for(const[s,r,e,t]of[['ras','rar','reb','rat'],['las','lar','leb','lat']]){const a=(q[t]||0)*Math.PI/180,h=q[e]/2;q[s]+=h*Math.cos(a);q[r]+=h*Math.sin(a);q[e]=q[t]=0;}
  for(const[s,k]of[['rls','rkn'],['lls','lkn']])if(!(q[k]>=75&&q[s]>=60)){q[s]-=q[k]*.4;q[k]=0;}else q[k]=q[s]=90;   // sitting and kneeling keep their square corner
  q.lean+=q.bend*.8;q.bend=0;q.hip=0;for(const k in q)q[k]=k==='rar'||k==='lar'?(Math.abs(q[k]-4)<8?4:cl(snap(q[k],15),-30,165)):cl(snap(q[k],k[0]==='h'||k==='lean'?5:15),...(LIM[k]||[-180,180]));return tidy(q);}
const dist=(a,b)=>{a={...Z,...a};b={...Z,...b};let s=0;for(const k in Z)s+=Math.abs(a[k]-b[k])*(/^h/.test(k)?.4:1);return s;};
const nearest=(p,presets)=>presets.map(([n,q])=>({n,q,d:dist(p,q)})).sort((a,b)=>a.d-b.d)[0];
/* a pose with limbs through the body or half-finished angles: snap to the pose it was going for, or bring every joint back in range */
function fixPose(p,presets,blocky){const near=nearest(p,presets.filter(x=>x[0]!=='Stand'));if(near&&near.d>0&&near.d<150)return{pose:{...near.q},say:`Tidied it into the ${near.n.toLowerCase()} pose`};
  let q={...Z,...p};for(const k in q)if(LIM[k])q[k]=cl(q[k],...LIM[k]);q.hy=cl(q.hy,-45,45);if(blocky)q=blockify(q);else{for(const k in q)q[k]=snap(q[k],5);q=tidy(q);}
  q={...Z,...q};if(q.rls*q.lls>0&&Math.abs(q.rls)<60&&Math.abs(q.lls)<60)q.rls=q.lls=0;q=tidy(q);   // both legs swung the same way: falling over
  if(dist(q,p)<10){const s=presets.find(x=>x[0]==='Stand');return{pose:{...(near&&near.d<260?near.q:s?s[1]:{})},say:near&&near.d<260?`Tidied it into the ${near.n.toLowerCase()} pose`:'Put it back to standing'};}
  return{pose:q,say:'Brought every joint back to where it can go'};}

/* c: {presets, blocky, vy (camera turn), flip, at (name -> -1|1 for "look at the …")} -> {pose?, vy?, say} or null */
function poseWords(text,pose,c){const t=' '+String(text||'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 -]+/g,' ').replace(/\s+/g,' ')+' ',has=r=>r.test(t),p={...Z,...pose},say=[];let vy=c.vy||0,hit=false,turned=false;
  const bit=has(/ (a bit|a little|slightly|a touch|tad|bit) /),more=has(/ (more|further|even|higher|lower|wider) /),L=c.flip?-1:1;
  const pre=n=>{const x=c.presets.find(q=>q[0]===n);return x?{...x[1]}:null;};
  if(has(/ (fix|repair|natural|naturally|weird|broken|wrong|better|clean|cleaner|tidy|proper|normal|off) /)&&!has(/ (arm|arms|hand|hands|leg|legs|foot|feet|head|eye|eyes|glow|glowing|colou?r|size|font|text) /)&&has(/ (pose|posing|body|stance|it|him|her|them|this|posture|limbs|fix) /)){const f=fixPose(pose,c.presets,c.blocky);return{pose:f.pose,say:f.say};}
  if(has(/ (blocky|blockier|stiff|stiffer|less bendy|less smooth|robotic|like minecraft|minecrafty|not bendy|no bends?) /))return{pose:blockify(pose),say:'Straightened the bends'};
  if(has(/ (another|different|new|random|other|change the) pose /)&&!has(/ (arm|leg|head) /)){const n=nearest(pose,c.presets),i=c.presets.findIndex(x=>x[0]===n.n),q=c.presets[(i+1)%c.presets.length];return{pose:{...q[1]},say:q[0]+' pose'};}
  if(has(/ (mirror|flip|swap|switch) (the |his |her |my |their )?(pose|arms|sides|limbs) /)){const m={ras:'las',rar:'lar',reb:'leb',rat:'lat',rls:'lls',rlr:'llr',rkn:'lkn'},q={...p};for(const a in m){q[a]=p[m[a]];q[m[a]]=p[a];}q.hy=-p.hy;q.hr=-p.hr;q.hip=-p.hip;return{pose:tidy(q),say:'Mirrored the pose'};}
  // one part at a time
  let side=null;
  for(let s of t.split(/ (?:and|then|but|with|while|also) /)){s=' '+s.trim()+' ';const is=r=>r.test(s);
    const sd=is(/ left (arm|hand|leg|foot|knee|elbow)/)?['l']:is(/ right (arm|hand|leg|foot|knee|elbow)/)?['r']:is(/ (both|arms|hands|legs|feet|knees|elbows|them) /)?['r','l']:is(/ other (arm|hand|leg|foot) /)&&side?[side[0]==='r'?'l':'r']:['r'];
    const nm=(a,b)=>sd.length>1?b:(sd[0]==='l'?'left ':'right ')+a;
    const num=/ (\d{1,3})( deg| degrees)? /.exec(s),st=bit?15:30;
    if(is(/ (arm|arms|hand|hands|elbow|elbows) /)&&!is(/ (hold|holding|put|give|in (his|her|my|their|the) hands?|empty) /)||is(/ t-? ?pose /)){let w='';side=sd;
      for(const k of is(/ t-? ?pose /)?['r','l']:sd){const S=k+'as',R=k+'ar',E=k+'eb',Tw=k+'at',flat=()=>{p[E]=0;p[Tw]=0;};
        if(is(/ (hip|hips|waist) /)){p[S]=-10;p[R]=45;p[E]=90;p[Tw]=90;w='on the hip';}
        else if(is(/ (cross|crossed|fold|folded) /)){flat();p[S]=65;p[R]=-30;w='crossed';}
        else if(is(/ (bend|bent) /)){p[E]=num?cl(+num[1],0,135):bit?45:90;w='bent';}
        else if(is(/ (straight|straighten|unbend) /)&&!is(/ (up|out|forward|down) /)){flat();w='straight';}
        else if((bit||more)&&is(/ (up|raise|raised|lift|higher|more) /)&&!is(/ out /)){flat();if(Math.abs(p[S])>p[R])p[S]=cl(p[S]+st,-75,180);else p[R]=cl(p[R]+st,0,170);w='higher';}
        else if((bit||more)&&is(/ (down|lower|lowered|drop) /)){flat();if(Math.abs(p[S])>p[R])p[S]=Math.max(0,p[S]-st);else p[R]=Math.max(4,p[R]-st);w='lower';}
        else if(is(/ (out|sideways|side|sides|spread|wide|apart) | t-? ?pose /)&&!is(/ (by|at) (his|her|my|its|their|the) sides? /)&&!is(/ in front /)){flat();p[S]=0;p[R]=90;w='out to the side';}
        else if(is(/ (forward|forwards|front|reach|reaching|ahead|point|pointing) /)){flat();p[S]=90;p[R]=0;w='forward';}
        else if(is(/ (up|raise|raised|raises|lift|lifted|air|sky|high|above) /)){flat();p[S]=0;p[R]=165;w='up';}
        else if(is(/ (back|behind|backwards) /)){flat();p[S]=-45;p[R]=4;w='back';}
        else if(is(/ (down|lower|lowered|drop|relax|relaxed|rest|side|sides|normal|reset) /)){flat();p[S]=0;p[R]=4;w='down';}}
      if(w){hit=true;say.push(is(/ t-? ?pose /)?'arms straight out':`${nm('arm','both arms')} ${w}`);}continue;}
    if(is(/ (leg|legs|foot|feet|knee|knees|kick|kicking) /)){let w='';side=sd;
      for(const k of sd){const S=k+'ls',R=k+'lr',K=k+'kn';
        if(is(/ (apart|spread|wide|wider) /)){for(const q of['r','l'])p[q+'lr']=cl((more?p[q+'lr']:0)+15,0,45);w='apart';}
        else if(is(/ (together|straight|straighten|down|closed|normal|reset) /)){p[S]=p[R]=p[K]=0;w='straight';}
        else if(is(/ (bend|bent|knee|knees) /)){p[K]=bit?45:90;p[S]=Math.max(p[S],bit?25:45);w='bent';}
        else if(is(/ (back|behind|backwards) /)){p[S]=-45;p[K]=0;w='back';}
        else if(is(/ (forward|forwards|front|up|raise|lift|kick|kicking|raised) /)){p[S]=bit?30:60;p[K]=0;w='forward';}}
      if(w){hit=true;say.push(`${nm('leg','legs')} ${w}`);}continue;}
    if(is(/ (head|look|looks|looking|face|facing|chin|stare|staring|gaze) /)&&!is(/ (whole|body) /)||hit&&is(/^ (at|towards?) /)){let w='';let m;
      const who=c.at&&(m=/ (?:at|towards?) (?:the |a |an |my |his |her )?([a-z ]+?) $/.exec(s))&&!/^(camera|viewer|me|us|you|left|right|front|screen)$/.test(m[1])?c.at(m[1]):0;
      if(who){p.hy=cl(vy+who*L*45,-80,80);p.hr=0;w='at the '+m[1];}
      else if(is(/ (camera|viewer|me|us|you|screen|forward|forwards|straight|front) /)){if(Math.abs(vy)>80){vy=vy>0?25:-25;turned=true;}p.hy=cl(vy,-80,80);p.ht=0;p.hr=0;w='at the camera';}
      else{if(is(/ left /)){p.hy=cl(vy-(bit?25:50)*L,-80,80);w='left';}else if(is(/ right /)){p.hy=cl(vy+(bit?25:50)*L,-80,80);w='right';}
        if(is(/ tilt/)&&!w){p.hr=p.hr>0?-15:15;w='tilted';}
        if(is(/ (up|sky) /)){p.ht=cl((more?p.ht:0)+(bit?12:25),-45,45);w=(w?w+' and ':'')+'up';}else if(is(/ (down|ground|floor|feet) /)){p.ht=cl((more?p.ht:0)-(bit?12:25),-45,45);w=(w?w+' and ':'')+'down';}}
      if(w){hit=true;say.push('looking '+w);}continue;}
    if(is(/ (lean|leaning|bow|bend over|crouch over|hunch) /)){p.lean=is(/ back/)?-(bit?8:15):bit?10:is(/ bow|over /)?35:20;hit=true;say.push('leaning '+(p.lean<0?'back':'forward'));continue;}
    if(is(/ (stand|standing) (up )?(straight|still|normal|normally)|^ stand (up )?$|reset (the |his |her |my )?pose/)){for(const k in Z)p[k]=Z[k];hit=true;say.push('standing straight');continue;}
    if(is(/ (turn|turned|rotate|spin|facing|face|show) /)&&!is(/ \d/)){let w='';
      if(is(/ (around|back|behind|backwards|away) /)){vy=((vy+180+180)%360)-180;w='around';}else if(is(/ (camera|front|forward|viewer|me) /)){vy=0;p.hy=0;w='to face the camera';}
      else if(is(/ (left) /)){vy=is(/ (side|sideways) /)?90*L:cl(vy+(bit?20:45)*L,-180,180);w='left';}else if(is(/ (right) /)){vy=is(/ (side|sideways) /)?-90*L:cl(vy-(bit?20:45)*L,-180,180);w='right';}else if(is(/ (side|sideways) /)){vy=-90*L;w='side on';}
      if(w){hit=turned=true;say.push('turned '+w);}}}
  return hit?{pose:tidy(p),vy:turned?vy:undefined,say:say.join(', ')}:null;}

root.RBEDIT={poseWords,blockify,fixPose,nearest,dist};
if(!root.document||typeof root.buildToolbar!=='function'||!root.RBPROMPT)return;

/* ================= the box on the canvas ================= */
const isC=L=>L.type==='char',hum=L=>L.type==='mob'&&window.RBMOBS&&RBMOBS.DEFS[L.mob]&&RBMOBS.DEFS[L.mob].hum;
const isI=L=>/^(i|c):/.test(L.ref||L.img||'');
const LK={upper:['lean'],head:['ht','hy','hr'],right_arm:['ras',0,'rar'],left_arm:['las',0,'lar'],right_leg:['rls',0,'rlr'],left_leg:['lls',0,'llr']};
function mobPose(L){const p={},m=L.mp||{};const g=(n,i,s)=>s*((m[n]||[0,0,0])[i]||0);p.lean=g('upper',0,1);p.ht=g('head',0,-1);p.hy=g('head',1,1);p.hr=g('head',2,1);p.ras=g('right_arm',0,-1);p.rar=g('right_arm',2,-1);p.las=g('left_arm',0,-1);p.lar=g('left_arm',2,1);p.rls=g('right_leg',0,-1);p.rlr=g('right_leg',2,-1);p.lls=g('left_leg',0,-1);p.llr=g('left_leg',2,1);return p;}
const names=L=>{try{return nameOf(L).toLowerCase();}catch(e){return'';}};
/* is the thing called that to the left or right of L? */
const lookAt=L=>n=>{n=n.trim().replace(/^(title|words)$/,'text');const T=state.layers.find(o=>o!==L&&!o.hidden&&(o.type==='text'?/^(text|title)$/.test(n):names(o).includes(n)||(o.mob||'').replace(/_/g,' ')===n||(o.ref||o.img||'').replace(/^\w:/,'').replace(/_/g,' ')===n||n.endsWith('s')&&names(o).includes(n.slice(0,-1))));return T?(T.x<L.x?-1:1):0;};

/* size, place, order, outline: true for anything on the canvas */
function common(t,L,raw){const has=r=>r.test(t),say=[];
  let words=L.type==='text'&&/^\s*(?:please )?(?:make it (?:say|read)|(?:it |the (?:text|title|words) )?(?:should )?(?:say|says|write|read|reads)|(?:change|set|rename) (?:it|this|the (?:text|title|words)|(?:text|title))(?: to(?: say)?)?|(?:replace|swap) (?:it|this) with)\s*:?\s+["“']?(.+?)["”']?\s*$/i.exec(raw||'');
  if(words&&!/^(gold|red|blue|green|yellow|orange|purple|pink|white|black|cyan|bigger|smaller|the (left|right|top|bottom|middle|front|back))\b/i.test(words[1])){L.text=words[1];return['Now it says “'+(words[1].length>24?words[1].slice(0,23)+'…':words[1])+'”'];}
  words=null;const bit=has(/ (a bit|a little|slightly|a touch) /),far=has(/ (a lot|way|much|far|really|very) /);let m;
  if(isC(L)||hum(L)){if(has(/ (arm|arms|hand|hands|leg|legs|foot|feet|head|knee|knees|elbow|elbows|look|looking|lean) /))return say;}
  if(has(/ (delete|remove|get rid of|erase) (it|this|that|him|her|them) /)){state.layers=state.layers.filter(l=>l!==L);select(null);return['Removed it'];}
  if(has(/ (duplicate|copy|clone|another one) /)){duplicate(L);return['Made a copy'];}
  const big=has(/ (bigger|larger|huge|giant|massive|grow|enlarge|big) /),small=has(/ (smaller|tiny|shrink|small|little one) /);
  if(big||small){let k=has(/ (huge|giant|massive|tiny) /)?1.7:far?1.5:bit?1.12:1.28;if(small)k=1/k;if((m=/ (\d)x | (twice|double) /.exec(t)))k=m[1]?+m[1]:2;else if(has(/ half /))k=.5;
    if(L.type==='text'){L.size=cl(L.size*k,10,900);L.sw=(L.sw||0)*k;if(L.wrap)L.wrap*=k;}else if(L.inWorld)L.wscale=cl((L.wscale||1)*k,.2,8);else L.s*=k;say.push(k>1?'Bigger':'Smaller');}
  const mv=has(/ (move|shift|nudge|put|slide|bring|place|go|to the|higher|lower) /),d=far?.25:bit?.05:.12,to=has(/ (to|on|at|in) the /)&&!bit;
  if(mv&&!has(/ (turn|rotate|tilt|spin) /)&&!L.inWorld){const x0=L.x,y0=L.y;if(has(/ left /))L.x=to?W*(far?.12:.25):L.x-W*d;else if(has(/ right /))L.x=to?W*(far?.88:.75):L.x+W*d;if(has(/ (cent(er|re)|middle) /))L.x=W/2;
    if(has(/ (up|higher) /))L.y-=H*d;else if(has(/ (down|lower) /))L.y+=H*d;else if(has(/ top /))L.y=H*.2;else if(has(/ bottom /))L.y=H*.8;if(L.x!==x0||L.y!==y0)say.push('Moved it');}
  if(say.includes('Moved it')&&to){const b=bounds(L),m=14;if(b.x1-b.x0<W-2*m)L.x+=Math.max(0,m-b.x0)-Math.max(0,b.x1-W+m);if(b.y1-b.y0<H-2*m)L.y+=Math.max(0,m-b.y0)-Math.max(0,b.y1-H+m);}   // all of it stays in the picture
  if(has(/ (to the front|to front|on top of everything|in front of everything|in front) /)){orderTo(L,'front');say.push('Brought to the front');}else if(has(/ (to the back|to back|behind everything|behind) /)&&!has(/ (arm|leg) /)){orderTo(L,'back');say.push('Sent to the back');}
  if(has(/ (straighten|straight|level|upright) /)&&L.rot){L.rot=0;say.push('Straightened');}
  else if(has(/ (tilt|rotate|slant) /)){m=/ (\d{1,3}) /.exec(t);const a=(m?+m[1]:bit?6:12)*(has(/ left | anti| counter/)?-1:1);L.rot=cl((L.rot||0)+a,-180,180);say.push('Tilted');}
  if(has(/ (flip|mirror) /)&&!has(/ (pose|arms) /)){if(has(/ (vertical|vertically|upside) /))L.flipV=!L.flipV;else L.flip=!L.flip;say.push('Flipped');}
  const col=Object.entries({red:'#FF3B30',blue:'#2F7BFF',green:'#3DDC84',yellow:'#FFD83D',gold:'#FFC21A',orange:'#FF8A1F',purple:'#A24CFF',pink:'#FF6FB5',white:'#FFFFFF',black:'#120C08',cyan:'#4CE4FF'}).find(([k])=>t.includes(' '+k+' '));
  if(has(/ (outline|border|stroke) /)){const off=has(/ (no|remove|without|take off|lose|delete) /);if(L.type==='text'){if(off)L.sw=0;else{if(!(L.sw>0))L.sw=Math.round(L.size*.08);if(has(/ (thick|thicker|more) /))L.sw*=1.5;if(has(/ (thin|thinner|less) /))L.sw*=.6;if(col)L.stroke=col[1];}}else{if(off)L.ow=0;else{L.ow=has(/ (thick|thicker|more) /)?(L.ow||8)*1.5:has(/ (thin|thinner|less) /)?(L.ow||8)*.6:L.ow||8;if(col)L.oc=col[1];}}say.push(off?'Took the outline off':'Changed the outline');}
    else if(L.type==='text'&&(m=STYLES.find(s=>t.includes(' '+s[0].toLowerCase()+' ')))&&(has(/ (style|look|font) /)||!col)){const z=L.size;Object.assign(L,{plate:false,glitch:0},m[1],{size:z});say.push(m[0]+' style');}
  else if(L.type==='text'&&col){L.fill=col[1];L.grad=false;say.push('Made it '+col[0]);}
  if((isC(L)||L.type==='mob')&&has(/ armou?r /)&&has(/ (off|remove|no|without|lose) /)){delete L.armor;delete L.pieces;delete L.trim;say.push('Armour off');}
  if(has(/ shadow /)){L.shadow=!has(/ (no|remove|without|take off) /);say.push(L.shadow?'Shadow on':'Shadow off');}
  if(has(/ (see-? ?through|transparent|faded|fade|ghostly) /)){L.op=has(/ (less|not) /)?1:cl((L.op??1)-.35,.15,1);say.push('More see-through');}else if(has(/ (solid|opaque) /)){L.op=1;say.push('Solid');}
  if(L.type==='obj'||L.type==='mob'||isC(L))if(has(/ (brighter|lighter|light up) /)){L.lt={...LT0,...(L.lt||{}),bri:cl(((L.lt||{}).bri||1)+.3,.2,2)};say.push('Brighter');}else if(has(/ (darker|dim) /)){L.lt={...LT0,...(L.lt||{}),bri:cl(((L.lt||{}).bri||1)-.3,.2,2)};say.push('Darker');}
  return say;}

const MINE=/^(pose|armor|armor_piece|hold|enchant|glow_eyes|text|text_style|text_color|text_size|scale|rotate|flip|flip_v)$/;
/* the planner's edits, pointed at this layer only */
function mine(ops,L,t){const out=[];for(const o of ops||[]){if(o.x)continue;
    if(o.op==='add_item'&&o.value){if(isC(L)||L.type==='mob'&&RBMOBS.canGear(L,'hold'))out.push({op:'_hold',value:o.value});else if(isI(L))out.push({op:'_item',value:o.value});}
    else if(o.op==='hold'&&!isC(L)){if(L.type==='mob')out.push({op:'_hold',value:o.value});else if(isI(L)&&o.value)out.push({op:'_item',value:o.value});}
    else if(o.op==='add_mob'&&L.type==='mob')out.push({op:'_mob',value:o.value});
    else if(o.op==='add_text'&&L.type==='text')out.push({op:'text',target:L.id,value:o.value});
    else if(o.op==='pose'&&hum(L))out.push({op:'_pose',value:o.value});
    else if(MINE.test(o.op)&&(o.op.startsWith('text')?L.type==='text':o.op==='armor_piece'?isC(L)||L.type==='mob'&&RBMOBS.canGear(L,'armor'):/^(pose|armor|glow_eyes)$/.test(o.op)?isC(L):o.op==='enchant'?isC(L)||L.type==='obj':true))out.push({...o,target:L.id});}
  return out;}
function doOps(ops,L){const said=[];for(const o of ops){let ok=false;
    if(o.op==='_hold'){const id='i:'+o.value;if(o.value&&o.value!=='none'&&!IMG.has(id))continue;L.hold=o.value&&o.value!=='none'?id:null;ok=true;said.push(L.hold?'Holding the '+IMG.get(id).name.toLowerCase():'Empty hands');continue;}
    if(o.op==='_item'){const id='i:'+o.value;if(!IMG.has(id))continue;if(L.type==='obj'){L.ref=id;L.v=undefined;if(L.pitch===30&&L.yaw===45)Object.assign(L,{yaw:0,pitch:0});objCache.delete(L.id);}else L.img=id;said.push('Now it’s '+(/^[aeiou]/i.test(IMG.get(id).name)?'an ':'a ')+IMG.get(id).name.toLowerCase());continue;}
    if(o.op==='_mob'){if(!RBMOBS.ready(o.value))continue;const h=box(L).h;L.mob=o.value;L.ref='mob:'+o.value;L.mo={};L.mp={};if(!RBMOBS.canGear(L,'hold'))delete L.hold;if(!RBMOBS.canGear(L,'armor')){delete L.armor;delete L.pieces;}const n=box(L).h;if(n>0&&!L.inWorld)L.s*=h/n;said.push('Now it’s a '+RBMOBS.DEFS[o.value].name.toLowerCase());continue;}
    if(o.op==='_pose'){const p=RBSPARK.mixPose(o.value,POSES);if(p){L.mp=RBMOBS._.fromCharPose(blockify(p));said.push(RBSPARK.poseName(o.value)+' pose');}continue;}
    ok=RBPROMPT.applyOps([o]).length;if(ok)said.push({pose:RBSPARK.poseName(o.value)+' pose',armor:o.value&&o.value!=='none'?cap(o.value)+' armour on':'Armour off',armor_piece:/:hat_/.test(o.value||'')?'Wearing a '+RBSPARK.HATN[o.value.split(':hat_')[1]]:'Changed the armour',hold:o.value&&o.value!=='none'?'Holding the '+String(o.value).replace(/_/g,' '):'Empty hands',enchant:'Enchanted it',glow_eyes:o.value==='none'?'Eyes back to normal':'Glowing eyes',text:'New words',text_style:o.value+' style',text_color:'New colour',text_size:o.num>1?'Bigger':'Smaller',scale:o.num>1?'Bigger':'Smaller',rotate:'Turned it',flip:'Flipped',flip_v:'Flipped'}[o.op]||'Done');}
  return said;}
const cap=s=>String(s||'').replace(/^\w/,c=>c.toUpperCase());

async function run(text,L,busy){const t=' '+text.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 -]+/g,' ').replace(/\s+/g,' ').trim()+' ';let said=[];const n0=state.layers.length;
  if(isC(L)||hum(L)){let cur=isC(L)?L.pose||{}:mobPose(L);
    // "run with your arms up": the run first, then the arms
    const lg=/ (?:not|stop|dont|without|of) \w+ing /.test(t)?null:/ (run|running|sprint|sprinting|walk|walking|sit|sitting|kneel|kneeling|sneak|sneaking) /.exec(t),lp=lg&&POSES.find(p=>p[0]==={run:'Run',spr:'Run',wal:'Walk',sit:'Sit',kne:'Kneel',sne:'Sneak'}[lg[1].slice(0,3)]);
    const o0={presets:POSES,blocky:window.RBPOSE?RBPOSE.style==='blocky':true,vy:L.inWorld?0:L.vy||0,flip:!!L.flip,at:lookAt(L)};if(lp&&poseWords(text,{...lp[1]},o0)){cur={...lp[1]};said.push(lp[0]+' pose');}
    const r=poseWords(text,cur,{presets:POSES,blocky:window.RBPOSE?RBPOSE.style==='blocky':true,vy:L.inWorld?0:L.vy||0,flip:!!L.flip,at:lookAt(L)});
    if(r){if(isC(L))L.pose=r.pose;else L.mp=RBMOBS._.fromCharPose(blockify(r.pose));if(r.vy!==undefined)L.vy=Math.round(r.vy);said.push(cap(r.say));}}
  if(window.RBSIGN&&RBSIGN.is(L)){said.push(...RBSIGN.edit(text,L));if(said.length)return said;}
  said.push(...common(t,L,text));if(!state.layers.includes(L))return said;
  if(state.layers.length!==n0)return said;
  const cx=RBPROMPT.sparkCtx(1,[]);cx.scene.hasChar=isC(L)||cx.scene.hasChar;if(isC(L))cx.scene.eyes=L.eyes>0;let plan=null;
  if(!said.length||/ (hold|holding|give|wear|wearing|armou?r|sword|axe|enchant|enchanted|glowing|eyes|skull|pumpkin|turn it into|make it an?|change it to|say|says) /.test(t)){plan=RBSPARK.plan(text.replace(/\b(turn|change|make|swap|switch) (it|this|him|her|that) (in)?to (an? )?/i,'add ').replace(/\bmake (it|this|that) an? /i,'add a '),cx);
    const did=doOps(mine(plan.kind==='edit'&&plan.versions[0]?plan.versions[0].ops:[],L,t),L);for(const d of did)if(!said.includes(d))said.push(d);if(!said.length&&plan.done)return Object.assign([],{note:plan.reply});}
  const M=window.RBLLM;
  if(!said.length&&M&&(await M.supported())){if(M.state!=='ready'){M.auto();if(!(M.progress>=.5))return said;busy('Getting ready…');if(!(await M.ready(30000,p=>busy(p>=1?'Almost ready…':`Getting ready… ${Math.round(p*100)}%`))))return said;}
    busy('Working out what you mean…');try{const ops=await M.ask(text,cx,{shots:window.RBTEACH&&RBTEACH.on()?RBTEACH.shots(text):[]});if(state.layers.includes(L))said.push(...doOps(mine(ops,L,t),L));}catch(e){console.warn('edit with AI',e);}}
  return said;}

const HINTS=L=>window.RBSIGN&&RBSIGN.is(L)?['Say KEEP OUT','Turn left','Take the stand off','White words','Make it spruce','Glowing words']:isC(L)?['Fix the pose','Raise the right arm','Look at the camera','Lean forward','Hold a diamond sword','Glowing red eyes']:hum(L)?['Fix the pose','Arms forward','Look left','Bigger','Turn around']:L.type==='mob'?['Bigger','Turn it into a creeper','Move left a bit','Flip it']:
  L.type==='text'?['Say DAY 100','Make it gold','Bigger','Thicker outline','Danger style','Tilt it left']:isI(L)?['Make it a netherite sword','Tilt it','Bigger','Enchant it','No outline']:['Bigger','Tilt it','Move right a bit','More see-through','Send to the back'];
let bar=null,forId=null,working=false,seq=0;
function close(){if(bar)bar.remove();bar=null;forId=null;}
function open(L){close();forId=L.id;const inp=el('input',{type:'text',placeholder:isC(L)?'raise the left arm, look right…':'say what to change…',ariaLabel:'What to change about '+(names(L)||'this'),autocomplete:'off',spellcheck:false}),out=el('div',{class:'aio',role:'status'}),go=el('button',{class:'aig',onclick:()=>send()},'Change it');
  const hints=el('div',{class:'aih'},...HINTS(L).map(h=>el('button',{onclick:()=>send(h)},h)));
  async function send(h){const T=byId(forId),text=(h||inp.value).trim();if(!T||working)return;if(!text){inp.focus();return;}working=true;const me=++seq;go.disabled=true;out.textContent='';clearTimeout(HIST.t);histPush(histSnap());let said=[];
    try{said=await run(text,T,m=>{if(me===seq)out.textContent=m;});}catch(e){console.warn('edit with AI',e);}
    working=false;go.disabled=false;if(said.length){charCache.delete(T.id);objCache.delete(T.id);fitLayers();clearTimeout(HIST.t);histPush(histSnap(),'AI: '+(text.length>28?text.slice(0,27)+'…':text));if(window.RBTEACH&&RBTEACH.on())RBTEACH.log({p:text,src:'edit',on:T.type,did:said});}
    render();buildProps();if(!state.layers.includes(T)){close();toast(said.join('. '));return;}
    if(!bar)return;if(said.length){inp.value='';out.innerHTML='';out.append(el('span',{},said.join('. ')+'.'),el('button',{onclick:()=>{histGo(-1);out.textContent='Undone.';}},'Undo'));}else if(said.note){inp.value='';out.textContent=said.note;}else out.textContent='I didn’t follow that. Try one of the ones below, or simpler words'+(isC(T)||hum(T)?', like a part to move: arm, leg, head.':'.');if(!matchMedia('(pointer:coarse)').matches)inp.focus();}
  inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')send();if(e.key==='Escape'){close();render();}});
  bar=el('div',{id:'aibar'},el('div',{class:'air'},el('b',{},'✦'),inp,go,el('button',{class:'aix',title:'Close',ariaLabel:'Close',onclick:()=>{close();render();}},'×')),out,hints);
  for(const n of['pointerdown','wheel','dblclick','contextmenu'])bar.addEventListener(n,e=>e.stopPropagation(),{passive:true});
  $('#stage').append(bar);place();if(!matchMedia('(pointer:coarse)').matches)inp.focus({preventScroll:true});}
function place(){if(!bar)return;const L=byId(forId);if(!L||sel()!==L||multiSel().length>1||L.hidden||document.body.classList.contains('pmode')){close();return;}$('#tb').hidden=true;bar.style.visibility=drag?'hidden':'';if(drag||document.body.classList.contains('rbt'))return;
  const b=bounds(L),r=cv.getBoundingClientRect(),st=$('#stage').getBoundingClientRect(),k=r.width/W,w=bar.offsetWidth,h=bar.offsetHeight,x=r.left-st.left,y=r.top-st.top;
  // under it, else over it, else beside it: never on top of what's being changed
  let left=x+(b.x0+b.x1)/2*k-w/2,top=y+b.y1*k+14;if(top+h>st.height-6){top=y+b.y0*k-h-14;if(top<6){top=st.height-h-10;const R=x+b.x1*k+14,Lf=x+b.x0*k-w-14;if(R+w<st.width-6)left=R;else if(Lf>6)left=Lf;}}
  bar.style.transform=`translate(${cl(left,6,Math.max(6,st.width-w-6))}px,${cl(top,6,Math.max(6,st.height-h-6))}px)`;}
const bt0=buildToolbar,pt0=placeToolbar;
buildToolbar=function(){bt0();const L=sel(),tb=$('#tb');if(!L||multiSel().length>1)return;tb.prepend(el('button',{class:'ai',title:'Say what to change about this',onclick:()=>open(L)},'✦ Edit with AI'));};
placeToolbar=function(){pt0();place();};
document.head.append(el('style',{},`#tb button.ai{color:#FFD98A}#tb button.ai:hover{color:#fff}
#aibar{position:absolute;left:0;top:0;width:min(400px,calc(100% - 12px));background:var(--coal);color:#F3F1EC;padding:8px;z-index:9;clip-path:var(--notch);font-size:13px}
#aibar .air{display:flex;gap:6px;align-items:center}#aibar .air b{color:#FFD98A;padding-left:3px}#aibar input{flex:1;min-width:0;height:32px;border:0;background:#fff;color:#1F1E1B;padding:0 9px;font:inherit;outline:none}#aibar input:focus{box-shadow:inset 0 0 0 2px var(--ember)}
#aibar button{border:0;font:inherit;color:inherit;cursor:pointer}#aibar .aig{height:32px;background:var(--ember);color:#fff;font-weight:600;padding:0 12px}#aibar .aig:disabled{opacity:.6}#aibar .aix{width:28px;height:32px;background:none;font-size:19px;line-height:1}
#aibar .aio{padding:7px 3px 0;line-height:18px;color:#E9E4D8}#aibar .aio:empty{display:none}#aibar .aio button{background:none;color:#FFD98A;font-weight:600;margin-left:8px;padding:0}
#aibar .aih{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}#aibar .aih button{background:rgba(255,255,255,.1);padding:4px 8px;font-size:12px;line-height:17px}#aibar .aih button:hover{background:rgba(255,255,255,.2)}#aibar button:focus-visible{outline:2px solid #FFD98A;outline-offset:1px}
body.rbt #aibar{left:50%;top:auto;bottom:10px;transform:translateX(-50%)}body.rbt #aibar input{font-size:16px}body.rbt #aibar .aih{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}body.rbt #aibar .aih button{flex:none;padding:7px 10px}`));
Object.assign(root.RBEDIT,{open,close,run});
})(typeof window!=='undefined'?window:globalThis);
