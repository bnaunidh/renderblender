/* Renderblender community: templates and assets other people made.
   The gallery is community/index.json on the site. Anyone can send one in: the editor's Share button
   downloads a .renderblender.json file and opens a short form; Thankdapro checks it and adds it with
   tools/community.py. Needs rb-store.js first. */
const RBC=(()=>{
  const cfg=()=>window.RB_CONFIG||{};
  let idx=null;
  async function index(){if(idx)return idx;
    try{const r=await fetch('community/index.json',{cache:'no-cache'});if(!r.ok)throw new Error(r.status);const j=await r.json();idx={items:Array.isArray(j.items)?j.items:[]};}
    catch(e){idx={items:[],error:location.protocol==='file:'?'file':'net'};}
    return idx;}
  const cache=new Map();
  async function load(it){if(cache.has(it.id))return cache.get(it.id);const r=await fetch(it.file);if(!r.ok)throw new Error('Couldn’t download “'+it.name+'”.');const P=RB.checkKit(await r.json());P.author=P.author||it.author;cache.set(it.id,P);return P;}
  function save(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000);}
  const fileName=P=>RB.slug(P.name||P.kind)+'.renderblender.json';
  function download(P){save(RB.kitBlob(P),fileName(P));}
  // send to the community: the file downloads, then the form opens with the details filled in
  function submit(P){download(P);const base=cfg().communitySubmitUrl||'https://github.com/bnaunidh/renderblender/issues/new';let u;
    try{u=new URL(base);if(/github\.com\/.+\/issues\/new/.test(u.href)){u.searchParams.set('template','community.yml');u.searchParams.set('title',(P.kind==='template'?'Template: ':'Asset: ')+(P.name||''));u.searchParams.set('name',P.name||'');u.searchParams.set('credit',P.author||'');u.searchParams.set('about',P.desc||'');}}catch(e){return false;}
    setTimeout(()=>window.open(u.href,'_blank','noopener'),400);return true;}
  const kindName=k=>k==='template'?'Template':'Asset';
  return{index,load,download,submit,fileName,kindName};
})();
