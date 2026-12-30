/* Teaching Spark. Off unless this browser has been switched on with #teach at the end of any Renderblender address
   (#teach-off turns it off again), so only the person who runs the site sees it.
   A lesson is a prompt and the edits that were right for it. The same words again use the lesson as it is; words close to
   it are shown to the language model as worked examples (rb-llm.js). The model's own weights don't change.
   Lessons stay in this browser. Save them to a file from the menu to build them into the site or train a model. */
(root=>{
'use strict';
const K='rb:lessons',KL='rb:teachlog',KON='rb:teach',RANK={picked:1,liked:2,taught:3};
const store=root.localStorage||{_:{},getItem(k){return this._[k]||null;},setItem(k,v){this._[k]=String(v);},removeItem(k){delete this._[k];}};
const read=k=>{try{const a=JSON.parse(store.getItem(k)||'[]');return Array.isArray(a)?a:[];}catch(e){return[];}};
const write=(k,a)=>{try{store.setItem(k,JSON.stringify(a));return true;}catch(e){return false;}};
if(root.location){const look=()=>{const h=location.hash;if(h==='#teach'||h==='#teach-off'){try{h==='#teach'?store.setItem(KON,'1'):store.removeItem(KON);}catch(e){}history.replaceState(history.state,'',location.pathname+location.search);return true;}};look();addEventListener('hashchange',()=>{if(look())location.reload();});}
const on=()=>{try{return store.getItem(KON)==='1';}catch(e){return false;}};
const norm=p=>String(p||'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const STOP=new Set('a an the and or but to of in on at for with from is it its this that these those be are was were am i im me my we us our you your he she they them their his her make made put add give get have has had do does did can could would should will just please more very really so some like look looks thumbnail video episode'.split(' '));
const stem=w=>w.length>4?w.replace(/(ing|ed|es|s)$/,''):w;
const words=p=>new Set(norm(p).split(' ').filter(w=>w&&!STOP.has(w)).map(stem));
const clean=ops=>(ops||[]).filter(o=>o&&o.op&&!o.x).map(o=>{const c={...o};delete c.x;return c;});
function exact(p){const n=norm(p);return n?read(K).find(l=>norm(l.p)===n)||null:null;}
/* a stronger kind of lesson is never replaced by a weaker one */
function add(p,ops,how){const c=clean(ops);if(!norm(p)||!c.length)return false;const a=read(K),i=a.findIndex(l=>norm(l.p)===norm(p));if(i>=0){if(RANK[a[i].how]>RANK[how])return false;a.splice(i,1);}
  a.push({p:String(p).slice(0,300),ops:c,how,at:Date.now()});while(a.length>400)a.shift();return write(K,a);}
function forget(p){const n=norm(p);write(K,read(K).filter(l=>norm(l.p)!==n));}
/* lessons that share the telling words of this prompt, best first */
function similar(p,k){const A=words(p);if(!A.size)return[];return read(K).map(l=>{const B=words(l.p);let n=0;A.forEach(w=>{if(B.has(w))n++;});return{l,s:B.size?n/Math.sqrt(A.size*B.size):0};}).filter(x=>x.s>=.34).sort((a,b)=>b.s-a.s||RANK[b.l.how]-RANK[a.l.how]).slice(0,k||4);}
/* every prompt and what came of it, for training later */
function log(e){const a=read(KL);a.push({...e,at:Date.now()});while(a.length>800)a.shift();write(KL,a);}
/* the same edits in the words the language model uses */
function toEdits(ops){const side=n=>n!=null&&n<.5?'left':'right',o=[];for(const x of clean(ops)){const v=x.value;switch(x.op){
  case'world':case'mood':case'particles':o.push([x.op,v]);break;case'pose':case'armor':case'hold':if(!x.target||x.target==='char'||x.target==='main')o.push([x.op,x.op==='pose'?String(v).split('+')[0]:v]);break;
  case'text':case'add_text':o.push(['title',v]);break;case'text_style':o.push(['title_style',v]);break;case'text_size':o.push(['title_size',x.num>1?'bigger':'smaller']);break;
  case'add_mob':o.push([x.op,v,side(x.num)]);break;case'add_item':o.push([x.op,v,side(x.num)]);break;case'add_sticker':o.push(['sticker',v]);break;
  case'fx':o.push(v==='dof'?['background',x.num>0?'blurry':'sharp']:['light',x.num>0?'brighter':'darker']);break;
  case'glow_eyes':o.push(['glow_eyes',{'#FF3030':'red','#3FA9FF':'blue','#3DDC84':'green','#B44CFF':'purple'}[v]||(v==='none'?'none':'red')]);break;
  case'move':if(x.target==='char')o.push(['move_me',x.num<.4?'left':x.num>.6?'right':'middle']);break;case'scale':if(x.target==='char')o.push(['size_me',x.num>1?'bigger':'smaller']);break;
  case'remove':{const t=String(x.target||'');o.push(['remove',t==='text'||/^all:text/.test(t)?'title':/mob/.test(t)?'mobs':/sticker/.test(t)?'stickers':'items']);break;}}}
  return o.slice(0,4);}
const shots=p=>similar(p,4).reverse().map(({l})=>[l.p,toEdits(l.ops)]).filter(s=>s[1].length);   // closest one last: it counts most
const dump=()=>JSON.stringify({made:new Date().toISOString(),lessons:read(K),log:read(KL)},null,1);
root.RBTEACH={on,off(){store.removeItem(KON);},add,exact,forget,similar,shots,toEdits,log,dump,get count(){return read(K).length;},clear(){store.removeItem(K);store.removeItem(KL);}};
})(typeof window!=='undefined'?window:globalThis);
