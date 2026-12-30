/* Spark's language model: what lets Spark follow a story ("a dragon is chasing me") as well as an order ("add a zombie").
   A small open model (Qwen3 0.6B) runs on this device through WebGPU. Nothing typed is sent anywhere.
   It answers in a fixed JSON shape, so it can only pick edits the editor has; tidy() then drops the ones nobody asked for.
   rb-spark.js still handles plain orders: it is instant, and better at them. rb-prompt.js decides who gets which prompt. */
(root=>{
'use strict';
const SIZE='350 MB',KEY='rb:brain';
let worker=null,state='off',progress=0,error='',f16=true,seq=0;const waiting=new Map(),subs=new Set();
const model=()=>f16?'Qwen3-0.6B-q4f16_1-MLC':'Qwen3-0.6B-q4f32_1-MLC';
const pref=()=>{try{return localStorage.getItem(KEY)||'';}catch(e){return'';}};
const setPref=v=>{try{v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY);}catch(e){}};
const set=(s,p,e)=>{state=s;progress=p||0;error=e||'';subs.forEach(f=>{try{f();}catch(x){}});};

/* computers only: phones and tablets close the page when a model this size fills their memory */
let sup=null;
async function supported(){if(sup!==null)return sup;const n=root.navigator||{},ua=n.userAgent||'';
  if(!n.gpu||typeof Worker==='undefined'||/Android|iPhone|iPad|Mobile/i.test(ua)||(/Mac/.test(ua)&&n.maxTouchPoints>1)||(n.deviceMemory&&n.deviceMemory<4))return sup=false;
  try{const a=await n.gpu.requestAdapter({powerPreference:'high-performance'});if(!a)return sup=false;f16=a.features.has('shader-f16');return sup=true;}catch(e){return sup=false;}}

function why(m){return/quota|storage/i.test(m)?'There isn’t enough free space on this device.':/lost|memory|OOM|allocate/i.test(m)?'This device ran out of graphics memory.':/fetch|network|load failed|import/i.test(m)?'The download stopped. Check your internet and try again.':'It didn’t start on this device.';}
function fail(msg){waiting.forEach(w=>w.no(new Error(msg)));waiting.clear();if(worker)worker.terminate();worker=null;set('error',0,why(msg));}
async function start(){if(state==='ready'||state==='loading')return;if(!(await supported())){set('none');return;}
  if(worker)worker.terminate();set('loading',0);
  try{worker=new Worker('rb-llm-worker.js',{type:'module'});}catch(e){fail(String(e.message||e));return;}
  worker.onerror=e=>{fail(String(e.message||'worker'));};
  worker.onmessage=e=>{const m=e.data;if(m.t==='progress')set('loading',Math.max(progress,m.p));else if(m.t==='ready'){setPref('yes');set('ready',1);}
    else if(m.t==='answer'){const w=waiting.get(m.id);waiting.delete(m.id);if(w)w.ok(m.text);}
    else if(m.t==='error'){const w=waiting.get(m.id);if(w){waiting.delete(m.id);w.no(new Error(m.msg));if(/lost|memory/i.test(m.msg))fail(m.msg);}else fail(m.msg);}
    else if(m.t==='forgotten'){worker.terminate();worker=null;setPref('off');set('off');}};
  worker.postMessage({t:'load',model:model()});}
/* built in: it gets itself ready the first time it's needed. Not on a phone hotspot or data saver, unless it's already here */
function metered(){const c=(root.navigator||{}).connection;return!!(c&&(c.saveData||c.type==='cellular'||/2g|3g/.test(c.effectiveType||'')));}
async function auto(){if(pref()==='off'||state==='ready'||state==='loading')return;if(pref()!=='yes'&&metered())return;return start();}
/* resolves true once it can answer, false if it won't */
function ready(ms,tick){return new Promise(ok=>{const t0=Date.now(),go=()=>{if(state==='ready')return ok(true);if(state!=='loading'||Date.now()-t0>ms)return ok(false);tick&&tick(progress);setTimeout(go,200);};go();});}
async function forget(){if(!(await supported()))return;if(!worker)worker=new Worker('rb-llm-worker.js',{type:'module'});if(!worker.onmessage)worker.onmessage=e=>{if(e.data.t==='forgotten'||e.data.t==='error'){worker.terminate();worker=null;setPref('off');set('off');}};worker.postMessage({t:'forget',model:model()});}
function raw(messages,schema,ms,temp){return new Promise((ok,no)=>{const id=++seq,t=setTimeout(()=>{if(waiting.delete(id)){worker&&worker.postMessage({t:'stop'});no(new Error('took too long'));}},ms||30000);
  waiting.set(id,{ok:x=>{clearTimeout(t);ok(x);},no:x=>{clearTimeout(t);no(x);}});worker.postMessage({t:'ask',id,messages,schema,temp:temp||0});});}

/* ---------- the question ---------- */
const PARTS=['sparkles','embers','snow','smoke','hearts','flames','bubbles','confetti','souls','portal','glyphs','none'];
const STICKS=['arrow','ring','cross','check','excl','quest','bolt','crown','heartv','vs','trophy','lock','timer','money','flame','speed'];
const names=c=>({worlds:c.worlds.map(w=>w[0]),mobs:c.mobs.map(m=>m[0]),items:c.items.map(i=>i[0]),sticks:STICKS.filter(s=>c.stickers.some(x=>x[0]===s))});
function schema(c){const N=names(c),e=a=>({type:'string',enum:a}),side=e(['left','right']);
  const one=(op,p)=>({type:'object',additionalProperties:false,required:['op',...Object.keys(p)],properties:{op:{type:'string',enum:[op]},...p}});
  const alts=[one('world',{value:e(N.worlds)}),one('mood',{value:e(c.moods)}),one('pose',{value:e(c.poses)}),one('armor',{value:e(['none',...c.armor])}),
    one('title',{value:{type:'string',maxLength:32}}),one('title_style',{value:e(c.styles)}),one('title_size',{value:e(['bigger','smaller'])}),
    one('particles',{value:e(PARTS)}),one('light',{value:e(['brighter','darker'])}),one('background',{value:e(['blurry','sharp'])}),
    one('glow_eyes',{value:e(['red','blue','green','purple','none'])}),one('move_me',{value:e(['left','middle','right'])}),one('size_me',{value:e(['bigger','smaller'])}),
    one('remove',{value:e(['title','mobs','items','stickers','particles'])})];
  if(N.mobs.length)alts.push(one('add_mob',{value:e(N.mobs),where:side}));
  if(N.items.length)alts.push(one('add_item',{value:e(N.items),where:side}),one('hold',{value:e(['none',...N.items])}));
  if(N.sticks.length)alts.push(one('sticker',{value:e(N.sticks)}));
  return JSON.stringify({type:'object',additionalProperties:false,required:['edits'],properties:{edits:{type:'array',minItems:1,maxItems:4,items:{anyOf:alts}}}});}
function system(c){const N=names(c);return`You edit a Minecraft YouTube thumbnail. Turn the request into 1 to 4 edits, as JSON. If it is a story or a feeling, show it: the place (world), who else is in it (add_mob), what I am doing (pose), how it feels (mood). Only use edits that fit the request.
world: ${N.worlds.join(', ')}
mood: ${c.moods.join(', ')}
pose: ${c.poses.join(', ')}
add_mob: ${N.mobs.join(', ')}
add_item, hold: ${N.items.join(', ')}
armor: none, ${c.armor.join(', ')}
particles: ${PARTS.join(', ')}
sticker: ${N.sticks.join(', ')}
title_style: ${c.styles.join(', ')}`;}
/* worked examples: a model this small learns the job from these far more than from the rules above */
const SHOTS=[
  ['bees took over my winter cabin',[['world','snowy'],['pose','Shocked'],['mood','Cold']]],
  ['a zombie army is coming for us',[['add_mob','zombie','left'],['add_mob','zombie','right'],['pose','Run'],['mood','Horror']]],
  ['i failed so hard',[['pose','Facepalm'],['mood','Moody']]],
  ['the gem on the side looks dumb, lose it',[['remove','items']]],
  ['we opened a gate to the fire dimension',[['world','nether'],['particles','portal'],['mood','Epic']]],
  ['its my birthday',[['particles','confetti'],['pose','Celebrate'],['mood','Pop']]],
  ['i should look like a rich prince',[['armor','gold'],['sticker','crown'],['pose','Stand']]],
  ['the old lady cursed me with a potion',[['add_mob','witch','right'],['particles','glyphs'],['pose','Shocked']]],
  ['its kinda plain',[['mood','Blockbuster'],['particles','embers']]],
  ['kaboom, my base is gone',[['add_mob','creeper','right'],['pose','Shocked'],['particles','smoke']]],
  ['swimming with fish',[['world','beach'],['particles','bubbles']]],
  ['my puppy is the best',[['add_mob','wolf','right'],['particles','hearts'],['mood','Warm']]],
  ['a monster lives in my basement',[['world','cave'],['add_mob','warden','right'],['pose','Shocked'],['mood','Horror']]],
  ['the evil gang took my gold',[['add_mob','pillager','right'],['add_item','gold_ingot','left'],['pose','Shocked']]],
  ['which door do i pick',[['pose','Think'],['sticker','quest']]],
  ['i got first place',[['sticker','trophy'],['pose','Celebrate'],['particles','confetti']]],
  ['put me in outer space',[['world','end']]],
  ['i have to be fast or i lose',[['pose','Run'],['sticker','timer']]],
  ['way too many monsters in the picture',[['remove','mobs']]],
  ['sad goodbye to my village',[['add_mob','villager','right'],['pose','Wave'],['world','sunset'],['mood','Moody']]],
  ['make me look tough',[['armor','netherite'],['pose','Fight'],['mood','Epic']]],
  ['it is burning hot here',[['world','desert'],['mood','Warm']]],
  ['i cant see my face',[['light','brighter']]],
  ['bow fight on a roof at midnight',[['world','night'],['add_mob','skeleton','right'],['hold','bow'],['pose','Fight']]]];
const pack=l=>JSON.stringify({edits:l.map(([op,value,where])=>where?{op,value,where}:{op,value})});
function messages(prompt,c,extra){const N=names(c),has=([op,v])=>op==='hold'||op==='add_item'?N.items.includes(v):op==='add_mob'?N.mobs.includes(v):op==='sticker'?N.sticks.includes(v):true;
  const m=[{role:'system',content:system(c)}];for(const[q,a0]of SHOTS.concat(extra||[])){const a=a0.filter(has);if(a.length)m.push({role:'user',content:q},{role:'assistant',content:pack(a)});}const s=c.scene||{},t=(s.texts||[])[0];if(t&&t.text)m[0].content+=`\nThe title on it now says: ${String(t.text).slice(0,60)}. Choose edits that fit it.`;
  m.push({role:'user',content:String(prompt).slice(0,400)});return m;}

/* ---------- the answer: keep what fits the request, turn it into editor operations ---------- */
const NEEDS={title:/\b(title|text|words?|say|says|saying|call|called|caption|write|name)\b/i,title_style:/\b(title|text|words?|font|letters|caption|read)\b/i,title_size:/\b(title|text|words?|font|letters|caption|read)\b/i,
  light:/\b(dark\w*|bright\w*|light\w*|dim\w*|see|shadow\w*|sun\w*)\b/i,background:/\b(blur\w*|sharp\w*|focus\w*|background|behind)\b/i,glow_eyes:/\b(eyes?|possessed|evil|demon|herobrine|laser\w*)\b/i,
  move_me:/\b(move|left|right|middle|center|centre|side|over)\b/i,size_me:/\b(big\w*|small\w*|tiny|huge|giant|size|close\w*|zoom|far)\b/i,
  remove:/\b(remove|delete|erase|lose|gone|get rid|rid|take|away|off|no|without|hide|clear|clean|less|too much|too many|dont|don't|hate|ugly)\b/i};
function tidy(edits,prompt,c){const X={left:.24,middle:.5,right:.76},seen=new Set(),o=[],p=String(prompt).replace(/[’]/g,"'");let mobs=0,items=0;
  const s=c.scene||{};
  for(const e of Array.isArray(edits)?edits:[]){if(!e||typeof e.value!=='string')continue;const v=e.value;if(NEEDS[e.op]&&!NEEDS[e.op].test(p))continue;
    const k=e.op+(e.op==='add_mob'?v+e.where:e.op==='add_item'||e.op==='sticker'||e.op==='remove'?v:'');if(seen.has(k))continue;seen.add(k);
    switch(e.op){
      case'world':if(v!==s.world)o.push({op:'world',value:v});break;case'mood':o.push({op:'mood',value:v});break;case'particles':o.push({op:'particles',value:v});break;
      case'pose':case'armor':if(s.hasChar)o.push({op:e.op,target:'char',value:v});break;
      case'hold':if(s.hasChar&&!(v==='none'&&!s.hold))o.push({op:'hold',target:'char',value:v});break;
      case'title':if(v.trim())o.push({op:s.texts&&s.texts.length?'text':'add_text',target:'text',value:v.trim().toUpperCase(),num:.18});break;
      case'title_style':o.push({op:'text_style',target:'text',value:v});break;case'title_size':o.push({op:'text_size',target:'text',num:v==='bigger'?1.3:.8});break;
      case'add_mob':if(mobs<3)o.push({op:'add_mob',value:v,num:X[e.where]||null,target:'behind',idx:mobs++});break;
      case'add_item':if(items++<2)o.push({op:'add_item',value:v,num:X[e.where]||.76});break;
      case'sticker':o.push({op:'add_sticker',value:v,num:.5});break;
      case'light':o.push({op:'fx',value:'bri',num:v==='darker'?-.12:.12,rel:1});break;case'background':o.push({op:'fx',value:'dof',num:v==='blurry'?8:0});break;
      case'glow_eyes':if(s.hasChar)o.push({op:'glow_eyes',target:'char',value:{red:'#FF3030',blue:'#3FA9FF',green:'#3DDC84',purple:'#B44CFF'}[v]||'none'});break;
      case'move_me':if(s.hasChar)o.push({op:'move',target:'char',num:X[v]});break;case'size_me':if(s.hasChar)o.push({op:'scale',target:'char',num:v==='bigger'?1.25:.8});break;
      case'remove':o.push(v==='title'?{op:'remove',target:'text',say:'removed the title'}:v==='particles'?{op:'particles',value:'none'}:{op:'remove',target:'all:'+v.replace(/s$/,''),say:'removed the '+v});break;}}
  return o;}
/* the operations for one prompt, or [] when nothing useful came back */
async function ask(prompt,c,o){o=o||{};const t=await raw(messages(prompt,c,o.shots),schema(c),0,o.temp);let j;try{j=JSON.parse(t.replace(/^[\s\S]*<\/think>\s*/,''));}catch(e){return[];}return tidy(j.edits,prompt,c);}

root.RBLLM={supported,start,auto,ready,forget,ask,tidy,schema,messages,SIZE,get state(){return state;},get progress(){return progress;},get error(){return error;},get can(){return!!sup;},pref,setPref,on:f=>{subs.add(f);}};
})(typeof window!=='undefined'?window:globalThis);
