/* Renderblender platform extras. Needs rb-store.js, rb-manifest.js, rb-jar.js and rb-pack.js first.
   1. Free default textures (rb-default-pack.js, Pixel Perfection, CC BY-SA 4.0) when no game file is loaded.
   2. A texture pack for one design only (kept on the design's own file record: file.pack).
   3. Mod items and blocks from a mod's .jar (kept in this browser, key "mcmods").
   4. Bedrock skins by gamertag through GeyserMC's public API.
   Nothing here is uploaded anywhere, and nothing here is Mojang's art. */
const RBPLAT=(()=>{
  const DEFAULT_SRC='rb-default-pack.js',MODKEY='mcmods',MAX_ITEMS=400,MAX_BLOCKS=300,MAX_PX=256;
  const fileId=()=>new URLSearchParams(location.search).get('file');
  const say=t=>{try{toast(t);}catch(e){}};
  const loadScript=src=>new Promise(res=>{if(window.RB_DEFAULT_PACK)return res(true);const s=document.createElement('script');s.src=src;s.onload=()=>res(true);s.onerror=()=>res(false);document.head.append(s);});
  const label=n=>{const t=n.split('/').pop().replace(/_/g,' ').trim();return t?t[0].toUpperCase()+t.slice(1):n;};
  const dataURL=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b);});
  const pngSize=u8=>u8&&u8.length>24&&u8[0]===0x89&&u8[1]===0x50?{w:(u8[16]<<24|u8[17]<<16|u8[18]<<8|u8[19])>>>0,h:(u8[20]<<24|u8[21]<<16|u8[22]<<8|u8[23])>>>0}:null;
  const reloadSoon=ms=>setTimeout(async()=>{try{if(typeof saveNow==='function')await saveNow();}catch(e){}location.reload();},ms||800);
  const S={design:null,mods:[],groups:new Map()};

  /* ---------- 1. free default textures ---------- */
  async function base(){
    const MF=window.RB_MANIFEST;if(!MF)return null;
    if(!window.RB_DEFAULT_PACK&&!(await loadScript(DEFAULT_SRC)))return null;
    const D=window.RB_DEFAULT_PACK;if(!D||!D.tex||!D.tex['b:stone'])return null;
    const tex={...D.tex};
    return{version:'',isDefault:true,packName:D.name,tex,cubes:[...MF.cubes],items:MF.items.filter(([id])=>tex['i:'+id]),skins:(D.skins||[]).filter(n=>tex['s:wide:'+n]),
      armor:(MF.armor||[]).filter(m=>tex['a:'+m]),trims:(MF.trims||[]).filter(t=>tex['tr:'+t]),trimMats:(MF.trimMats||[]).filter(t=>tex['tp:'+t]),panos:[]};
  }
  const usingDefault=()=>!!(window.MC&&window.MC.isDefault);

  /* ---------- 2. a pack for this design only ---------- */
  // called by loadMC with the usual (all designs) pack; returns the pack this design should use
  async function pack(usual){
    S.design=null;
    try{const id=fileId(),f=id&&await RB.getFile(id);if(f&&f.pack&&f.pack.tex){S.design=f.pack;return{...f.pack,kind:'This design · '+(f.pack.kind||'pack')};}}catch(e){}
    return usual;
  }
  async function setDesignPack(file){
    try{if(typeof CUR==='undefined'||!CUR.file){say('Open a design first');return;}say('Reading the pack…');const P=await RBPACK.build(file);CUR.file.pack=P;await RB.putFile(CUR.file);
      say(`${P.name}: ${P.count} textures, for this design only`);reloadSoon();}catch(e){say(e.message||'Couldn’t read that pack');}
  }
  async function clearDesignPack(){if(typeof CUR!=='undefined'&&CUR.file){delete CUR.file.pack;await RB.putFile(CUR.file);}S.design=null;}
  // a .renderblender file that carries its own pack
  async function adopt(P){
    if(!P||!P.tex||typeof CUR==='undefined'||!CUR.file)return;const same=S.design&&S.design.name===P.name&&S.design.count===P.count;
    CUR.file.pack=P;await RB.putFile(CUR.file);if(!same){say(`This design uses the pack “${P.name}”. Loading it…`);reloadSoon(1200);}
  }
  // "Remove the pack" in the editor removes whichever pack is showing
  if(typeof RBPACK!=='undefined'){const clear0=RBPACK.clear;RBPACK.clear=async()=>S.design?clearDesignPack():clear0();}

  /* ---------- 3. mod items and blocks ---------- */
  async function readMod(file){
    if(typeof DecompressionStream==='undefined')throw new Error('This browser is too old to read mods. Try the latest Chrome, Edge, Safari or Firefox.');
    const Z=await RBZIP.open(file),re=/^assets\/([a-z0-9_.-]+)\/textures\/(items?|blocks?)\/(.+)\.png$/,found=[];
    for(const n of Z.names){const m=re.exec(n);if(!m||m[1]==='minecraft'||m[1]==='realms')continue;found.push({path:n,ns:m[1],kind:m[2][0]==='i'?'i':'b',name:m[3]});}
    if(!found.length)throw new Error('No mod items or blocks in that file. It needs an assets/<mod>/textures/item or block folder.');
    let name='';
    try{const j=JSON.parse(await Z.text('fabric.mod.json')||await Z.text('quilt.mod.json')||'null');name=j&&(j.name||(j.quilt_loader&&j.quilt_loader.metadata&&j.quilt_loader.metadata.name))||'';}catch(e){}
    if(!name)for(const t of['META-INF/neoforge.mods.toml','META-INF/mods.toml']){try{const s=await Z.text(t),m=s&&/displayName\s*=\s*"([^"]+)"/.exec(s);if(m){name=m[1];break;}}catch(e){}}
    const count={};for(const f of found)count[f.ns]=(count[f.ns]||0)+1;const ns=Object.keys(count).sort((a,b)=>count[b]-count[a])[0];
    name=String(name||'').replace(/[<>]/g,'').trim().slice(0,40)||label(ns);
    found.sort((a,b)=>a.name<b.name?-1:1);
    const tex={},items=[],faces=new Set();let skipped=0;
    for(const f of found){const isItem=f.kind==='i';if(isItem?items.length>=MAX_ITEMS:faces.size>=MAX_BLOCKS*2){skipped++;continue;}
      const u8=await Z.read(f.path),sz=pngSize(u8);if(!sz||!sz.w||sz.w>MAX_PX||(isItem?sz.h!==sz.w:sz.h%sz.w!==0)){skipped++;continue;}
      const id='m/'+f.ns+'/'+f.name;tex[f.kind+':'+id]=await dataURL(new Blob([u8],{type:'image/png'}));
      if(isItem)items.push([id,label(f.name)]);else faces.add(id);}
    // blocks: join name_top / name_side / name_front into one cube; everything else is the same on all sides
    const cubes=[],used=new Set();
    for(const id of faces){const m=/^(.*)_top$/.exec(id);if(!m)continue;const b=m[1],side=faces.has(b+'_side')?b+'_side':faces.has(b)?b:null;if(!side)continue;
      const front=faces.has(b+'_front')?b+'_front':side;cubes.push([b,label(b),id,front,side]);[id,side,front,b+'_bottom',b+'_end'].forEach(x=>used.add(x));}
    for(const id of faces){if(used.has(id)||cubes.length>=MAX_BLOCKS)continue;if(/_(overlay|particle|flow|bottom|e|n|s)$/.test(id))continue;cubes.push([id,label(id),id,id,id]);}
    if(!items.length&&!cubes.length)throw new Error('That mod’s textures couldn’t be read.');
    return{id:ns,name,file:file.name||'',tex,items,cubes,skipped,at:Date.now()};
  }
  async function addMod(file){
    const M=await readMod(file),list=(await RB.get(MODKEY))||[],i=list.findIndex(m=>m.id===M.id);if(i>=0)list[i]=M;else list.push(M);await RB.set(MODKEY,list);
    return M;
  }
  const modSummary=M=>`${M.name}: ${M.items.length} item${M.items.length===1?'':'s'} and ${M.cubes.length} block${M.cubes.length===1?'':'s'} added`+(M.skipped?` (${M.skipped} skipped)`:'');
  async function pickMod(file){try{say('Reading the mod…');const M=await addMod(file);say(modSummary(M));reloadSoon(900);}catch(e){say(e.message||'Couldn’t read that mod');}}
  async function removeMod(id){const list=((await RB.get(MODKEY))||[]).filter(m=>m.id!==id);if(list.length)await RB.set(MODKEY,list);else await RB.del(MODKEY);reloadSoon(200);}
  // called by loadMC once the game textures are in: adds every saved mod's textures and lists its items and blocks
  async function mods(MCI,loadImg){
    const M=window.MC;S.mods=[];S.groups.clear();if(!M)return;let list=[];try{list=(await RB.get(MODKEY))||[];}catch(e){}
    if(!list.length)return;const items=[...M.items],cubes=[...M.cubes];
    for(const mod of list){try{const keys=Object.keys(mod.tex),imgs=await Promise.all(keys.map(k=>loadImg(mod.tex[k]).catch(()=>null)));keys.forEach((k,i)=>{if(imgs[i])MCI.tex[k]=imgs[i];});
        const grp='Mod: '+mod.name;for(const it of mod.items)if(MCI.tex['i:'+it[0]]){items.push(it);S.groups.set('i:'+it[0],grp);}
        for(const c of mod.cubes)if(MCI.tex['b:'+c[2]]&&MCI.tex['b:'+c[3]]&&MCI.tex['b:'+c[4]]){cubes.push(c);S.groups.set('c:'+c[0],grp);}
        S.mods.push({id:mod.id,name:mod.name,items:mod.items.length,cubes:mod.cubes.length});}catch(e){console.warn('mod failed to load',mod&&mod.name,e);}}
    M.items=items;M.cubes=cubes;
  }
  // called by boot after the asset library is filled: mod things get their own group in the Assets tab
  function library(IMG){for(const[id,grp]of S.groups){const i=IMG.get(id);if(i)i.grp=grp;}}
  // dropping or choosing a mod .jar where the game .jar is expected also works
  if(typeof RBJAR!=='undefined'){const build0=RBJAR.build.bind(RBJAR);RBJAR.build=async(file,progress)=>{try{return await build0(file,progress);}catch(e){let M=null;try{M=await addMod(file);}catch(x){}if(!M)throw e;reloadSoon(1200);throw new Error(modSummary(M));}};}

  /* ---------- 4. Bedrock skins by gamertag (GeyserMC) ---------- */
  const GEYSER='https://api.geysermc.org/v2';
  const isBedrock=name=>{name=String(name||'').trim();return name[0]==='.'||/\s/.test(name)||/^\d{13,20}$/.test(name)||/^0{8}-0{4}-0{4}-/i.test(name);};
  async function bedrockSkin(name,h){
    const tag=String(name||'').trim().replace(/^\.+/,'').replace(/\s+/g,' '),note=h.toast||say;
    if(!/^[A-Za-z0-9 _-]{1,36}$/.test(tag)){note('Type a Bedrock gamertag after the dot, like .Steve');return false;}
    note(`Getting ${tag}’s Bedrock skin…`);
    const missing=`No Bedrock skin found for “${tag}”. This only works for players who have joined a Geyser server. Upload the skin PNG instead.`;
    let xuid='';
    if(/^\d{13,20}$/.test(tag))xuid=tag;
    else if(/^0{8}-0{4}-0{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tag)){try{xuid=BigInt('0x'+tag.replace(/-/g,'').slice(16)).toString();}catch(e){}}
    else{try{const r=await fetch(`${GEYSER}/xbox/xuid/${encodeURIComponent(tag)}`);if(r.ok){const j=await r.json();xuid=j&&j.xuid?String(j.xuid):'';}}
      catch(e){note('Couldn’t reach the Bedrock skin service. Check your connection, or upload the skin PNG.');return false;}}
    if(!xuid){note(missing);return false;}
    try{const r=await fetch(`${GEYSER}/skin/${xuid}`),j=r.ok?await r.json():null;let url='';
      if(j&&j.texture_id)url='https://textures.minecraft.net/texture/'+String(j.texture_id).replace(/[^0-9a-f]/gi,'');
      else if(j&&j.value){try{const v=JSON.parse(atob(j.value)),u=v.textures&&v.textures.SKIN&&v.textures.SKIN.url;if(/^https?:\/\/textures\.minecraft\.net\/texture\/[0-9a-f]+$/i.test(u||''))url=u.replace(/^http:/,'https:');}catch(e){}}
      if(!url){note(missing);return false;}
      const im=await fetch(url);if(!im.ok){note(missing);return false;}
      const sk=h.normalizeSkin(await createImageBitmap(await im.blob()));if(!sk){note('That Bedrock skin isn’t a standard 64×64 skin, so it can’t be used here.');return false;}
      h.useSkin(sk,/^\d+$/.test(tag)||tag.includes('-0000-')?'Bedrock player':tag);return true;
    }catch(e){note('Couldn’t reach the Bedrock skin service. Check your connection, or upload the skin PNG.');return false;}
  }

  /* ---------- the extra rows in Assets > Textures ---------- */
  let inputs=null;
  function pickers(){if(inputs)return inputs;const mk=(accept,fn)=>{const i=document.createElement('input');i.type='file';i.accept=accept;i.style.display='none';i.onchange=()=>{const f=i.files[0];i.value='';if(f)fn(f);};document.body.append(i);return i;};
    return inputs={pack:mk('.zip,.mcpack,application/zip',setDesignPack),mod:mk('.jar,application/java-archive',pickMod)};}
  function panel(el){
    const I=pickers(),D=window.RB_DEFAULT_PACK,out=[];
    out.push(el('div',{class:'list',style:'margin-top:10px'},
      el('button',{onclick:()=>I.pack.click()},S.design?'Change this design’s pack':'Pack for this design only',el('small',{},'.zip or .mcpack')),
      el('button',{onclick:()=>I.mod.click()},'Add a mod’s items and blocks',el('small',{},'.jar')),
      ...S.mods.map(m=>el('button',{title:'Remove this mod’s items and blocks',onclick:()=>{if(confirm(`Remove ${m.name}’s items and blocks?`))removeMod(m.id);}},'Mod: '+m.name,el('small',{},`${m.items+m.cubes} · remove`)))));
    out.push(el('p',{class:'note'},'A design’s own pack is saved with that design. Mod items stay in this browser.'));
    if(usingDefault())out.push(el('p',{class:'note'},'You’re seeing free textures: ',el('a',{href:'disclaimer.html#credits',target:'_blank'},(D&&D.name||'Pixel Perfection')+' by XSSheep'),' (CC BY-SA 4.0). Choose your Minecraft .jar above for the real ones.'));
    return out;
  }
  return{base,usingDefault,pack,adopt,setDesignPack,clearDesignPack,readMod,addMod,removeMod,mods,library,isBedrock,bedrockSkin,panel,state:S};
})();
window.RBPLAT=RBPLAT;
