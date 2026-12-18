/* Resource packs: a player's own Java (.zip) or Bedrock (.mcpack / .zip) texture pack, read in their browser.
   The pack is layered over the base textures (their .jar), so a partial pack only replaces what it includes.
   Kept in IndexedDB under "mcoverlay". Nothing is uploaded. */
const RBZIP={
  async open(file){const buf=await file.arrayBuffer(),dv=new DataView(buf),u8=new Uint8Array(buf),td=new TextDecoder();let e=-1;
    for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-66000);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break;}
    if(e<0)throw new Error('That file isn’t a zip, .mcpack or .jar.');
    const n=dv.getUint16(e+10,true),map=new Map();let p=dv.getUint32(e+16,true);
    for(let i=0;i<n;i++){if(dv.getUint32(p,true)!==0x02014b50)break;const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nlen=dv.getUint16(p+28,true),xlen=dv.getUint16(p+30,true),clen=dv.getUint16(p+32,true),loff=dv.getUint32(p+42,true),name=td.decode(u8.subarray(p+46,p+46+nlen));p+=46+nlen+xlen+clen;if(!name.endsWith('/'))map.set(name,{method,csize,loff});}
    return{names:[...map.keys()],has:k=>map.has(k),async read(k){const r=map.get(k);if(!r)return null;const st=r.loff+30+dv.getUint16(r.loff+26,true)+dv.getUint16(r.loff+28,true),data=u8.subarray(st,st+r.csize);
      if(r.method===0)return data.slice();if(r.method===8)return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());return null;},
      async text(k){const b=await this.read(k);return b?new TextDecoder().decode(b):null;}};}};
const RBPACK={
  // Bedrock names for the textures Renderblender uses (Java key -> path under the pack's textures/ folder)
  BEDROCK:{'b:grass_block_top':'blocks/grass_top.png','b:grass_block_side':'blocks/grass_side_carried.png','b:dirt':'blocks/dirt.png','b:stone':'blocks/stone.png','b:cobblestone':'blocks/cobblestone.png',
    'b:oak_log':'blocks/log_oak.png','b:oak_log_top':'blocks/log_oak_top.png','b:oak_planks':'blocks/planks_oak.png','b:spruce_log':'blocks/log_spruce.png','b:spruce_log_top':'blocks/log_spruce_top.png','b:birch_log':'blocks/log_birch.png','b:birch_log_top':'blocks/log_birch_top.png',
    'b:sand':'blocks/sand.png','b:red_sand':'blocks/red_sand.png','b:gravel':'blocks/gravel.png','b:sandstone':'blocks/sandstone_normal.png','b:sandstone_top':'blocks/sandstone_top.png','b:sandstone_bottom':'blocks/sandstone_bottom.png',
    'b:diamond_ore':'blocks/diamond_ore.png','b:gold_ore':'blocks/gold_ore.png','b:iron_ore':'blocks/iron_ore.png','b:coal_ore':'blocks/coal_ore.png','b:redstone_ore':'blocks/redstone_ore.png','b:emerald_ore':'blocks/emerald_ore.png','b:lapis_ore':'blocks/lapis_ore.png',
    'b:diamond_block':'blocks/diamond_block.png','b:gold_block':'blocks/gold_block.png','b:emerald_block':'blocks/emerald_block.png','b:iron_block':'blocks/iron_block.png','b:redstone_block':'blocks/redstone_block.png','b:netherite_block':'blocks/netherite_block.png',
    'b:obsidian':'blocks/obsidian.png','b:crying_obsidian':'blocks/crying_obsidian.png','b:bedrock':'blocks/bedrock.png','b:netherrack':'blocks/netherrack.png','b:glowstone':'blocks/glowstone.png','b:soul_sand':'blocks/soul_sand.png','b:magma':'blocks/magma.png','b:nether_quartz_ore':'blocks/quartz_ore.png','b:nether_gold_ore':'blocks/nether_gold_ore.png',
    'b:tnt_side':'blocks/tnt_side.png','b:tnt_top':'blocks/tnt_top.png','b:tnt_bottom':'blocks/tnt_bottom.png','b:crafting_table_top':'blocks/crafting_table_top.png','b:crafting_table_front':'blocks/crafting_table_front.png','b:crafting_table_side':'blocks/crafting_table_side.png',
    'b:furnace_front':'blocks/furnace_front_off.png','b:furnace_side':'blocks/furnace_side.png','b:furnace_top':'blocks/furnace_top.png','b:bookshelf':'blocks/bookshelf.png','b:snow':'blocks/snow.png','b:ice':'blocks/ice.png','b:end_stone':'blocks/end_stone.png',
    'b:lava_still':'blocks/lava_still.png','b:water_still':'blocks/water_still_grey.png','b:terracotta':'blocks/hardened_clay.png','b:orange_terracotta':'blocks/hardened_clay_stained_orange.png','b:deepslate':'blocks/deepslate/deepslate.png','b:slime_block':'blocks/slime.png','b:spawner':'blocks/mob_spawner.png',
    'b:ancient_debris_side':'blocks/ancient_debris_side.png','b:ancient_debris_top':'blocks/ancient_debris_top.png','b:pumpkin_side':'blocks/pumpkin_side.png','b:pumpkin_top':'blocks/pumpkin_top.png','b:jack_o_lantern':'blocks/pumpkin_face_on.png','b:torch':'blocks/torch_on.png','b:dead_bush':'blocks/deadbush.png',
    'i:diamond':'items/diamond.png','i:emerald':'items/emerald.png','i:gold_ingot':'items/gold_ingot.png','i:iron_ingot':'items/iron_ingot.png','i:netherite_ingot':'items/netherite_ingot.png','i:diamond_sword':'items/diamond_sword.png','i:netherite_sword':'items/netherite_sword.png',
    'i:diamond_pickaxe':'items/diamond_pickaxe.png','i:netherite_pickaxe':'items/netherite_pickaxe.png','i:diamond_axe':'items/diamond_axe.png','i:bow':'items/bow_standby.png','i:bow_pulling_0':'items/bow_pulling_0.png','i:bow_pulling_1':'items/bow_pulling_1.png','i:bow_pulling_2':'items/bow_pulling_2.png',
    'i:apple':'items/apple.png','i:golden_apple':'items/apple_golden.png','i:totem_of_undying':'items/totem.png','i:ender_pearl':'items/ender_pearl.png','i:ender_eye':'items/ender_eye.png','i:nether_star':'items/nether_star.png','i:experience_bottle':'items/experience_bottle.png',
    'i:cooked_beef':'items/beef_cooked.png','i:bread':'items/bread.png','i:cake':'items/cake.png','i:elytra':'items/elytra.png','i:diamond_helmet':'items/diamond_helmet.png','i:diamond_chestplate':'items/diamond_chestplate.png','i:netherite_helmet':'items/netherite_helmet.png',
    'i:lava_bucket':'items/bucket_lava.png','i:water_bucket':'items/bucket_water.png','i:enchanted_book':'items/book_enchanted.png','i:name_tag':'items/name_tag.png','i:redstone':'items/redstone_dust.png','i:lapis_lazuli':'items/dye_powder_blue.png','i:egg':'items/egg.png',
    'i:trident':'items/trident.png','i:crossbow_standby':'items/crossbow_standby.png','i:fishing_rod':'items/fishing_rod_uncast.png','i:fishing_rod_cast':'items/fishing_rod_cast.png','i:spyglass':'items/spyglass.png','i:mace':'items/mace.png','i:wind_charge':'items/wind_charge.png','i:fire_charge':'items/fireball.png'},
  async build(file){if(typeof DecompressionStream==='undefined')throw new Error('This browser is too old to read packs. Try the latest Chrome, Edge, Safari or Firefox.');
    const Z=await RBZIP.open(file),M=window.RB_MANIFEST,tex={},panos=[],url=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b);}),png=async k=>{const b=await Z.read(k);return b?url(new Blob([b],{type:'image/png'})):null;};
    let name=(file.name||'Pack').replace(/\.(zip|mcpack)$/i,''),kind;
    const java=Z.names.find(n=>/(^|\/)assets\/minecraft\/textures\//.test(n));
    if(java){kind='Java';const pre=java.slice(0,java.indexOf('assets/minecraft/'));
      for(const[key,path]of M.tex){const k=pre+path;if(Z.has(k))tex[key]=await png(k);}
      const faces=[];for(let i=0;i<6;i++){const k=pre+'assets/minecraft/textures/gui/title/background/panorama_'+i+'.png';if(Z.has(k))faces.push(await png(k));}if(faces.length===6)panos.push({name:'Pack title screen',faces});
      try{const meta=JSON.parse(await Z.text(pre+'pack.mcmeta')||'{}'),d=meta.pack&&meta.pack.description;const t=typeof d==='string'?d:Array.isArray(d)?d.map(x=>typeof x==='string'?x:x.text||'').join(''):d&&d.text;if(t&&t.length<60)name=t.replace(/§./g,'').trim()||name;}catch(e){}}
    else{const bed=Z.names.find(n=>/(^|\/)textures\/(blocks|items)\//.test(n));if(!bed)throw new Error('That doesn’t look like a resource pack. It needs an assets/minecraft/textures folder (Java) or a textures folder (Bedrock).');
      kind='Bedrock';const pre=bed.slice(0,bed.search(/textures\/(blocks|items)\//));for(const[key,rel]of Object.entries(this.BEDROCK)){const k=pre+'textures/'+rel;if(Z.has(k))tex[key]=await png(k);}
      try{const m=JSON.parse(await Z.text(pre+'manifest.json')||'{}');const t=m.header&&m.header.name;if(t&&t.length<60&&!/^pack\.name$/i.test(t))name=t.replace(/§./g,'').trim()||name;}catch(e){}}
    const count=Object.keys(tex).length;if(!count&&!panos.length)throw new Error('That pack doesn’t change any of the textures Renderblender uses.');
    return{name,kind,tex,panos,count,of:M.tex.length};},
  save:p=>RB.set('mcoverlay',p),load:()=>RB.get('mcoverlay'),clear:()=>RB.del('mcoverlay')
};
