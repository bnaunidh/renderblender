/* Renderblender shared store: accounts, sessions and files.
   Everything lives in this browser (IndexedDB "renderblender"). Accounts are local to this computer:
   passwords are kept only as a salted, stretched SHA-256 hash. */
const RB=(()=>{
  const DBN='renderblender';let dbp=null;
  const db=()=>dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open(DBN,1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}));
  async function tx(mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction('kv',mode),q=fn(t.objectStore('kv'));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error);});}
  const get=k=>tx('readonly',s=>s.get(k)),set=(k,v)=>tx('readwrite',s=>s.put(v,k)),del=k=>tx('readwrite',s=>s.delete(k)),keys=()=>tx('readonly',s=>s.getAllKeys());
  const range=p=>IDBKeyRange.bound(p,p+'\uffff');
  const getAll=p=>tx('readonly',s=>s.getAll(range(p))),keysOf=p=>tx('readonly',s=>s.getAllKeys(range(p)));
  const rid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);

  // SHA-256 (pure JS so it works the same over file:// and http)
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const ror=(x,n)=>(x>>>n)|(x<<(32-n));
  function sha256(str){const bytes=new TextEncoder().encode(str),l=bytes.length,buf=new Uint8Array(((l+9+63)>>6)<<6);buf.set(bytes);buf[l]=0x80;const dv=new DataView(buf.buffer),bits=l*8;dv.setUint32(buf.length-4,bits>>>0);dv.setUint32(buf.length-8,Math.floor(bits/4294967296));
    let H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];const w=new Uint32Array(64);
    for(let i=0;i<buf.length;i+=64){for(let t=0;t<16;t++)w[t]=dv.getUint32(i+t*4);for(let t=16;t<64;t++){const a=w[t-15],b=w[t-2],s0=ror(a,7)^ror(a,18)^(a>>>3),s1=ror(b,17)^ror(b,19)^(b>>>10);w[t]=(w[t-16]+s0+w[t-7]+s1)>>>0;}
      let[a,b,c,d,e,f,g,h]=H;for(let t=0;t<64;t++){const t1=(h+(ror(e,6)^ror(e,11)^ror(e,25))+((e&f)^(~e&g))+K[t]+w[t])>>>0,t2=((ror(a,2)^ror(a,13)^ror(a,22))+((a&b)^(a&c)^(b&c)))>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}
      H=[H[0]+a,H[1]+b,H[2]+c,H[3]+d,H[4]+e,H[5]+f,H[6]+g,H[7]+h].map(x=>x>>>0);}
    return H.map(x=>x.toString(16).padStart(8,'0')).join('');}
  const stretch=(salt,pw)=>{let h=sha256(salt+':'+pw);for(let i=0;i<3000;i++)h=sha256(salt+h);return h;};

  // accounts + session
  const SKEY='rb:session';
  const normEmail=e=>String(e||'').trim().toLowerCase();
  async function users(){return(await get('users'))||[];}
  async function signUp({name,email,password,remember=true}){name=String(name||'').trim();email=normEmail(email);
    if(!name)throw new Error('Tell us your name.');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('That email doesn’t look right.');if(String(password||'').length<8)throw new Error('Use at least 8 characters for your password.');
    const list=await users();if(list.some(u=>u.email===email))throw new Error('There’s already an account with that email. Sign in instead.');
    const salt=rid()+rid(),u={id:'u'+rid(),name,email,salt,hash:stretch(salt,password),created:Date.now()};list.push(u);await set('users',list);setSession(u.id,remember);await migrate(u.id);return pub(u);}
  async function signIn(email,password,remember=true){email=normEmail(email);const u=(await users()).find(x=>x.email===email);if(u&&!u.hash)throw new Error('This account signs in with '+Object.keys(u.providers||{}).map(p=>p[0].toUpperCase()+p.slice(1)).join(' or ')+'. Use that button above.');if(!u||stretch(u.salt,password)!==u.hash)throw new Error('That email and password don’t match.');setSession(u.id,remember);await migrate(u.id);return pub(u);}
  async function oauthSignIn(provider,p){if(!p||!p.sub)throw new Error('Sign-in didn’t return an account.');const list=await users(),email=normEmail(p.email);let u=list.find(x=>x.providers&&x.providers[provider]===p.sub)||(email&&list.find(x=>x.email===email));
    if(!u){u={id:'u'+rid(),name:String(p.name||'').trim()||(email?email.split('@')[0]:'Player'),email:email||'',salt:null,hash:null,created:Date.now(),providers:{}};list.push(u);}u.providers={...(u.providers||{}),[provider]:p.sub};await set('users',list);setSession(u.id,true);await migrate(u.id);return pub(u);}
  const pub=u=>u&&{id:u.id,name:u.name,email:u.email,created:u.created,mcname:u.mcname||'',plan:u.plan||'free'};
  async function updateProfile(patch){const list=await users(),u=list.find(x=>x.id===sessionId());if(!u)throw new Error('Not signed in.');
    if(patch.name!==undefined){const n=String(patch.name).trim();if(!n)throw new Error('Your name can’t be empty.');u.name=n;}
    if(patch.email!==undefined){const e=normEmail(patch.email);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))throw new Error('That email doesn’t look right.');if(list.some(x=>x.id!==u.id&&x.email===e))throw new Error('Another account already uses that email.');u.email=e;}
    if(patch.mcname!==undefined){const m=String(patch.mcname).trim();if(m&&!/^[A-Za-z0-9_]{2,16}$/.test(m))throw new Error('Minecraft usernames are 2–16 letters, numbers or underscores.');u.mcname=m;}
    await set('users',list);return pub(u);}
  async function changePassword(cur,next){const list=await users(),u=list.find(x=>x.id===sessionId());if(!u)throw new Error('Not signed in.');if(u.hash&&stretch(u.salt,cur)!==u.hash)throw new Error('Your current password isn’t right.');if(String(next||'').length<8)throw new Error('Use at least 8 characters for your new password.');u.salt=rid()+rid();u.hash=stretch(u.salt,next);await set('users',list);}
  async function deleteAccount(){const id=sessionId(),list=await users();for(const p of await listFiles(id))await deleteFile(p.id);for(const k of await keysOf('my:'+id+':'))await del(k);for(const k of await assetKeys(id))await del(k);for(const k of await keysOf('tl:'+id+':'))await del(k);await set('users',list.filter(u=>u.id!==id));signOut();}
  async function backup(uid){const files=await listFiles(uid),assets=[];for(const a of await listAssets(uid)){const c={...a,blob:await toDataURL(a.blob)};if(a.faces)c.faces=await Promise.all(a.faces.map(toDataURL));assets.push(c);}
    const library=await getAll('my:'+uid+':');return new Blob([JSON.stringify({app:'renderblender',kind:'backup',v:1,at:Date.now(),files,assets,library})],{type:'application/json'});}
  async function storageInfo(uid){const files=await listFiles(uid),assets=await listAssets(uid);let bytes=0;for(const a of assets){bytes+=(a.blob&&a.blob.size)||0;}for(const f of files)bytes+=JSON.stringify(f).length;return{files:files.length,assets:assets.length,bytes};}
  function setSession(id,remember){try{localStorage.removeItem(SKEY);sessionStorage.removeItem(SKEY);(remember?localStorage:sessionStorage).setItem(SKEY,id);}catch(e){}}
  function sessionId(){try{return localStorage.getItem(SKEY)||sessionStorage.getItem(SKEY);}catch(e){return null;}}
  async function currentUser(){const id=sessionId();if(!id)return null;return pub((await users()).find(u=>u.id===id))||null;}
  function signOut(){try{localStorage.removeItem(SKEY);sessionStorage.removeItem(SKEY);}catch(e){}}
  async function requireUser(){const u=await currentUser();if(!u){const here=location.pathname.split('/').pop()+location.search;location.replace('signin.html?next='+encodeURIComponent(here||'files.html'));throw new Error('signed out');}return u;}
  async function updateName(name){const list=await users(),u=list.find(x=>x.id===sessionId());if(u){u.name=String(name).trim()||u.name;await set('users',list);}}

  // the single autosaved project from before accounts becomes this account's first file
  async function migrate(uid){const old=await get('project');if(!old)return;const ks=await keys();
    for(const k of ks)if(/^(img|skin|font):/.test(k)){await set('a:'+uid+':'+k,await get(k));await del(k);}
    const id=rid();await set('p:'+id,{id,owner:uid,title:old.title||'Untitled thumbnail',created:old.at||Date.now(),updated:old.at||Date.now(),thumb:null,data:old});await del('project');}

  // files
  async function listFiles(uid){return(await getAll('p:')).filter(p=>p.owner===uid);}
  const getFile=id=>get('p:'+id),putFile=p=>set('p:'+p.id,p),deleteFile=async id=>{await del('p:'+id);for(const k of await keysOf('tl:'))if(String(k).split(':')[2]===id)await del(k);};   // its timeline goes too
  async function createFile(uid,title='Untitled thumbnail',data=null){const now=Date.now(),p={id:rid(),owner:uid,title,created:now,updated:now,thumb:null,data};await putFile(p);return p;}
  async function duplicateFile(id){const p=await getFile(id),now=Date.now(),c={...p,id:rid(),title:p.title+' copy',created:now,updated:now};await putFile(c);return c;}
  const assetKey=(uid,k)=>'a:'+uid+':'+k;
  const listAssets=uid=>getAll('a:'+uid+':'),assetKeys=uid=>keysOf('a:'+uid+':');

  // .renderblender files (data URLs inside, so they move between computers)
  const toDataURL=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b);});
  function assetRefs(data){const r=new Set();if(!data)return r;const all=[data,...(data.sizes||[])].filter(Boolean);for(const l of all.flatMap(d=>d.layers||[])){if(l.type==='img'&&/^u:/.test(l.img))r.add('img:'+l.img);if(l.type==='char'&&/^s:/.test(l.skin))r.add('skin:'+l.skin);if(l.capeId&&/^u:/.test(l.capeId))r.add('img:'+l.capeId);if(l.type==='text'&&/^U /.test(l.font))r.add('font:'+l.font);}if(data.bg&&data.bg.kind==='image'&&data.bg.img)r.add('img:'+data.bg.img);for(const b of all.flatMap(d=>d.bgs||[d.bg]))if(b&&b.kind==='build'&&b.build)r.add('build:'+b.build);return r;}
  async function packFile(p){const assets=[];for(const k of assetRefs(p.data)){const a=await get(assetKey(p.owner,k));if(!a)continue;const c={...a,blob:await toDataURL(a.blob)};if(a.faces)c.faces=await Promise.all(a.faces.map(toDataURL));assets.push(c);}
    return new Blob([JSON.stringify({...(p.data||{app:'renderblender',v:1}),app:'renderblender',title:p.title,assets,pack:p.pack||(/^u/.test(p.packId||'')?await get('pack:'+p.packId):undefined)})],{type:'application/json'});}
  // packed assets (data URLs) <-> this account's asset library
  const toBlobU=async u=>(await fetch(u)).blob();
  const libKey=a=>a.kind==='font'?'font:'+a.fam:a.kind+':'+a.id;
  async function packAssets(uid,data){const out=[];for(const k of assetRefs(data)){const a=await get(assetKey(uid,k));if(!a)continue;const c={...a,blob:await toDataURL(a.blob)};if(a.faces)c.faces=await Promise.all(a.faces.map(toDataURL));out.push(c);}return out;}
  async function unpackAssets(uid,list){const got=[];for(const a of list||[]){if(!a||!a.blob)continue;const c={...a,blob:await toBlobU(a.blob)};if(a.faces)c.faces=await Promise.all(a.faces.map(toBlobU));await set(assetKey(uid,libKey(a)),c);got.push(c);}return got;}

  // your library: templates (a whole design) and assets (a few layers you reuse), kept share-ready
  // item = {app:'renderblender',kind:'template'|'asset',v:1,id,name,desc,author,thumb,format?,data?|layers?,w?,h?,assets:[packed],created,from?}
  const myKey=(uid,id)=>'my:'+uid+':'+id;
  async function listMine(uid,kind){return(await getAll('my:'+uid+':')).filter(x=>!kind||x.kind===kind).sort((a,b)=>b.created-a.created);}
  const putMine=(uid,item)=>set(myKey(uid,item.id),item),getMine=(uid,id)=>get(myKey(uid,id)),delMine=(uid,id)=>del(myKey(uid,id));
  function checkKit(P){if(!P||P.app!=='renderblender'||(P.kind!=='template'&&P.kind!=='asset'))throw new Error('That isn’t a Renderblender template or asset.');if(P.kind==='template'&&!(P.data&&Array.isArray(P.data.layers)))throw new Error('That template is empty.');if(P.kind==='asset'&&!(Array.isArray(P.layers)&&P.layers.length))throw new Error('That asset is empty.');return P;}
  async function addToLibrary(uid,P,from){checkKit(P);const item={...P,id:rid(),created:Date.now(),from:from||P.from||undefined};await putMine(uid,item);return item;}
  async function useTemplate(uid,T){checkKit(T);await unpackAssets(uid,T.assets);const data={...JSON.parse(JSON.stringify(T.data)),app:'renderblender',v:2,format:T.format||T.data.format||'thumb'};const nf=await createFile(uid,T.name||'Untitled thumbnail',data);nf.format=data.format;if(T.pack&&T.pack.tex)nf.pack=T.pack;await putFile(nf);return nf;}
  const kitBlob=P=>new Blob([JSON.stringify({...P,from:undefined})],{type:'application/json'});
  async function importFile(uid,file){const P=JSON.parse(await file.text());if(P.app!=='renderblender')throw new Error('That isn’t a Renderblender file.');if(P.kind==='template'||P.kind==='asset'){const it=await addToLibrary(uid,P);return{library:it};}const toBlob=toBlobU;
    for(const a of P.assets||[]){const k=a.kind==='font'?'font:'+a.fam:a.kind+':'+a.id,c={...a,blob:await toBlob(a.blob)};if(a.faces)c.faces=await Promise.all(a.faces.map(toBlob));await set(assetKey(uid,k),c);}
    const data={...P};delete data.assets;delete data.pack;const nf=await createFile(uid,P.title||file.name.replace(/\.renderblender$/i,''),data);if(P.pack&&P.pack.tex){nf.pack=P.pack;await putFile(nf);}return nf;}
  const slug=t=>((t||'thumbnail').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-').toLowerCase()||'thumbnail');

  function timeAgo(ts){const s=Math.max(1,Math.round((Date.now()-ts)/1000));if(s<60)return'just now';const m=Math.round(s/60);if(m<60)return m+(m===1?' minute ago':' minutes ago');const h=Math.round(m/60);if(h<24)return h+(h===1?' hour ago':' hours ago');const d=Math.round(h/24);if(d<7)return d+(d===1?' day ago':' days ago');return new Date(ts).toLocaleDateString(undefined,{day:'numeric',month:'short',year:new Date(ts).getFullYear()===new Date().getFullYear()?undefined:'numeric'});}
  return{get,set,del,keys,sha256,users,signUp,signIn,oauthSignIn,signOut,currentUser,requireUser,updateName,updateProfile,changePassword,deleteAccount,backup,storageInfo,listFiles,getFile,putFile,deleteFile,createFile,duplicateFile,assetKey,listAssets,assetKeys,packFile,importFile,slug,timeAgo,rid,packAssets,unpackAssets,listMine,putMine,getMine,delMine,addToLibrary,useTemplate,checkKit,kitBlob};
})();
