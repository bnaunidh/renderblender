/* Renderblender builds: use your own build or world as the 3D background.
   Reads Litematica (.litematic), WorldEdit / Sponge (.schem v1-3), old MCEdit (.schematic), structure (.nbt) files
   and Java world saves (level.dat + region .mca, 1.13 and newer), all inside the browser. Nothing is uploaded.
   Block shapes and textures come from the player's own Minecraft (.jar) or, when running locally, mc/blocks.js.
   This file holds no Mojang files. It plugs into the editor through RBB.install(), RBB.panel(), RBB.assets()
   and RBB.loadAsset() (see app.html). */
(function(){'use strict';
const LIM={xz:320,y:256,cells:26e6,quads:1400000,pad:24};
const RBB=window.RBB={builds:new Map(),area:72,on:false};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const say=t=>{try{toast(t);}catch(e){}};

/* ---------------- bytes + NBT ---------------- */
async function pipe(u8,T){return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(T)).arrayBuffer());}
const inflate=(u8,fmt)=>pipe(u8,new DecompressionStream(fmt));
async function unpack(u8){if(u8[0]===0x1f&&u8[1]===0x8b)return inflate(u8,'gzip');if(u8[0]===0x78)return inflate(u8,'deflate');return u8;}
const fileBytes=async f=>new Uint8Array(await f.arrayBuffer());
function nbt(u8){const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),td=new TextDecoder();let p=0;
  const str=()=>{const n=dv.getUint16(p);p+=2;let s='';if(n<24){let ok=true;for(let i=0;i<n;i++){const c=u8[p+i];if(c>127){ok=false;break;}s+=String.fromCharCode(c);}if(!ok)s=td.decode(u8.subarray(p,p+n));}else s=td.decode(u8.subarray(p,p+n));p+=n;return s;};
  const val=t=>{switch(t){
    case 1:return dv.getInt8(p++);
    case 2:{const v=dv.getInt16(p);p+=2;return v;}
    case 3:{const v=dv.getInt32(p);p+=4;return v;}
    case 4:{const hi=dv.getInt32(p),lo=dv.getUint32(p+4);p+=8;return hi*4294967296+lo;}
    case 5:{const v=dv.getFloat32(p);p+=4;return v;}
    case 6:{const v=dv.getFloat64(p);p+=8;return v;}
    case 7:{const n=dv.getInt32(p);p+=4;const a=u8.subarray(p,p+n);p+=n;return a;}
    case 8:return str();
    case 9:{const et=u8[p++],n=dv.getInt32(p);p+=4;const a=new Array(Math.max(0,n));for(let i=0;i<n;i++)a[i]=val(et);return a;}
    case 10:{const o={};for(;;){const tt=u8[p++];if(!tt)break;const k=str();o[k]=val(tt);}return o;}
    case 11:{const n=dv.getInt32(p);p+=4;const a=new Int32Array(n);for(let i=0;i<n;i++,p+=4)a[i]=dv.getInt32(p);return a;}
    case 12:{const n=dv.getInt32(p);p+=4;const a=new Uint32Array(n*2);for(let i=0;i<n*2;i++,p+=4)a[i]=dv.getUint32(p);return a;}   // longs as hi,lo pairs
    default:throw new Error('bad tag '+t);}};
  if(u8[p++]!==10)throw new Error('not NBT');str();return val(10);}
// values packed into 64-bit longs (L = hi,lo pairs). tight = values may straddle two longs (Litematica, pre-1.16 chunks)
function packed(L,bits,tight){
  const g=(li,off,n)=>{const hi=L[2*li]||0,lo=L[2*li+1]||0,m=n>=32?0xffffffff:(1<<n)-1;if(off>=32)return((hi>>>(off-32))&m)>>>0;if(off+n<=32)return((lo>>>off)&m)>>>0;const nl=32-off;return((lo>>>off)+((hi&((1<<(n-nl))-1))>>>0)*Math.pow(2,nl));};
  if(tight)return i=>{const b=i*bits,li=Math.floor(b/64),off=b-li*64;if(off+bits<=64)return g(li,off,bits);const n1=64-off;return g(li,off,n1)+g(li+1,0,bits-n1)*Math.pow(2,n1);};
  const per=Math.floor(64/bits);return i=>{const li=(i/per)|0;return g(li,(i-li*per)*bits,bits);};}
const bitsFor=(n,min)=>Math.max(min,32-Math.clz32(Math.max(0,n-1)));

/* ---------------- block palette ---------------- */
const AIRS=new Set(['minecraft:air','minecraft:cave_air','minecraft:void_air','minecraft:structure_void']);
function stateStr(name,props){if(name.indexOf(':')<0)name='minecraft:'+name;if(!props)return name;const k=Object.keys(props);if(!k.length)return name;k.sort();return name+'['+k.map(x=>x+'='+props[x]).join(',')+']';}
function parseState(s){const i=s.indexOf('[');if(i<0)return{name:s,props:{}};const props={};for(const kv of s.slice(i+1,-1).split(',')){const j=kv.indexOf('=');if(j>0)props[kv.slice(0,j).trim()]=kv.slice(j+1).trim();}return{name:s.slice(0,i),props};}
class Pal{constructor(){this.list=['minecraft:air'];this.map=new Map([['minecraft:air',0]]);}
  id(s){if(AIRS.has(s))return 0;let i=this.map.get(s);if(i===undefined){if(this.list.length>65000)return 0;i=this.list.length;this.list.push(s);this.map.set(s,i);}return i;}
  tag(e){return e&&e.Name?this.id(stateStr(e.Name,e.Properties)):0;}
  text(s){const q=parseState(s);return this.id(stateStr(q.name,q.props));}}
// which part of a too-big build to keep (the middle)
function windowOf(sx,sy,sz){const nx=Math.min(sx,LIM.xz),nz=Math.min(sz,LIM.xz),ny=Math.min(sy,LIM.y);return{x0:(sx-nx)>>1,y0:0,z0:(sz-nz)>>1,nx,ny,nz,cut:nx<sx||ny<sy||nz<sz};}
// drop the empty space around a build
function trim(b){const{sx,sy,sz,data}=b;let x0=sx,y0=sy,z0=sz,x1=-1,y1=-1,z1=-1,n=0;for(let y=0,i=0;y<sy;y++)for(let z=0;z<sz;z++)for(let x=0;x<sx;x++,i++)if(data[i]){n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(z<z0)z0=z;if(z>z1)z1=z;}
  b.count=n;if(!n)throw new Error('That file has no blocks in it.');if(x0===0&&y0===0&&z0===0&&x1===sx-1&&y1===sy-1&&z1===sz-1)return b;
  const nx=x1-x0+1,ny=y1-y0+1,nz=z1-z0+1,d=new Uint16Array(nx*ny*nz);for(let y=0;y<ny;y++)for(let z=0;z<nz;z++){const s=x0+sx*(z+z0+sz*(y+y0));d.set(data.subarray(s,s+nx),nx*(z+nz*y));}
  b.sx=nx;b.sy=ny;b.sz=nz;b.data=d;return b;}

/* ---------------- build files ---------------- */
function readLitematic(n){const R=n.Regions||{},regs=[];let X0=1e9,Y0=1e9,Z0=1e9,X1=-1e9,Y1=-1e9,Z1=-1e9;
  for(const k in R){const r=R[k],S=r.Size,P=r.Position;if(!S||!P||!r.BlockStatePalette||!r.BlockStates)continue;const ax=Math.abs(S.x),ay=Math.abs(S.y),az=Math.abs(S.z),ox=P.x+(S.x<0?S.x+1:0),oy=P.y+(S.y<0?S.y+1:0),oz=P.z+(S.z<0?S.z+1:0);
    regs.push({r,ax,ay,az,ox,oy,oz});X0=Math.min(X0,ox);Y0=Math.min(Y0,oy);Z0=Math.min(Z0,oz);X1=Math.max(X1,ox+ax);Y1=Math.max(Y1,oy+ay);Z1=Math.max(Z1,oz+az);}
  if(!regs.length)throw new Error('That Litematica file has no regions in it.');
  const W=windowOf(X1-X0,Y1-Y0,Z1-Z0),pal=new Pal(),data=new Uint16Array(W.nx*W.ny*W.nz);
  for(const{r,ax,ay,az,ox,oy,oz}of regs){const ids=r.BlockStatePalette.map(e=>pal.tag(e)),get=packed(r.BlockStates,bitsFor(ids.length,2),true);
    for(let y=0;y<ay;y++){const gy=y+oy-Y0-W.y0;if(gy<0||gy>=W.ny)continue;for(let z=0;z<az;z++){const gz=z+oz-Z0-W.z0;if(gz<0||gz>=W.nz)continue;const row=(y*az+z)*ax,o=W.nx*(gz+W.nz*gy)+ox-X0-W.x0;
      for(let x=0;x<ax;x++){const gx=x+ox-X0-W.x0;if(gx<0||gx>=W.nx)continue;const id=ids[get(row+x)];if(id)data[o+x]=id;}}}}
  return{sx:W.nx,sy:W.ny,sz:W.nz,data,pal:pal.list,cut:W.cut};}
function readSponge(n){const S=n.Schematic||n,B=S.Blocks||S,P=B.Palette,D=B.Data||B.BlockData;if(!P||!D)throw new Error('That schematic has no blocks in it.');
  const sx=S.Width&0xffff,sy=S.Height&0xffff,sz=S.Length&0xffff,W=windowOf(sx,sy,sz),pal=new Pal(),ids=[];for(const k in P)ids[P[k]]=pal.text(k);
  const data=new Uint16Array(W.nx*W.ny*W.nz);let p=0;const A=sx*sz,N=A*sy;
  for(let i=0;i<N&&p<D.length;i++){let v=0,s=0,c;do{c=D[p++];v|=(c&127)<<s;s+=7;}while(c&128);const id=ids[v];if(!id)continue;const y=(i/A)|0,r=i-y*A,z=(r/sx)|0,x=r-z*sx,gx=x-W.x0,gy=y-W.y0,gz=z-W.z0;
    if(gx>=0&&gy>=0&&gz>=0&&gx<W.nx&&gy<W.ny&&gz<W.nz)data[gx+W.nx*(gz+W.nz*gy)]=id;}
  return{sx:W.nx,sy:W.ny,sz:W.nz,data,pal:pal.list,cut:W.cut};}
function readStructure(n){const S=n.size,P=n.palette||(n.palettes&&n.palettes[0]),Bk=n.blocks;if(!S||!P||!Bk)throw new Error('That structure file has no blocks in it.');
  const sx=S[0],sy=S[1],sz=S[2],W=windowOf(sx,sy,sz),pal=new Pal(),ids=P.map(e=>pal.tag(e)),data=new Uint16Array(W.nx*W.ny*W.nz);
  for(const b of Bk){const id=ids[b.state];if(!id)continue;const gx=b.pos[0]-W.x0,gy=b.pos[1]-W.y0,gz=b.pos[2]-W.z0;if(gx>=0&&gy>=0&&gz>=0&&gx<W.nx&&gy<W.ny&&gz<W.nz)data[gx+W.nx*(gz+W.nz*gy)]=id;}
  return{sx:W.nx,sy:W.ny,sz:W.nz,data,pal:pal.list,cut:W.cut};}
// old MCEdit .schematic files use block numbers: the common ones are mapped to today's names
const DYE=['white','orange','magenta','light_blue','yellow','lime','pink','gray','light_gray','cyan','purple','blue','brown','green','red','black'];
const WOOD=['oak','spruce','birch','jungle','acacia','dark_oak'];
const OLD={1:d=>['stone','granite','polished_granite','diorite','polished_diorite','andesite','polished_andesite'][d]||'stone',2:'grass_block',3:d=>['dirt','coarse_dirt','podzol'][d]||'dirt',4:'cobblestone',5:d=>(WOOD[d]||'oak')+'_planks',7:'bedrock',8:'water',9:'water',10:'lava',11:'lava',
  12:d=>d?'red_sand':'sand',13:'gravel',14:'gold_ore',15:'iron_ore',16:'coal_ore',17:d=>[WOOD[d&3]+'_log',{axis:'yxzy'[(d>>2)&3]}],18:d=>[WOOD[d&3]+'_leaves',{persistent:'true'}],19:'sponge',20:'glass',21:'lapis_ore',22:'lapis_block',
  24:d=>['sandstone','chiseled_sandstone','cut_sandstone'][d]||'sandstone',30:'cobweb',31:d=>d===2?'fern':'short_grass',32:'dead_bush',35:d=>DYE[d]+'_wool',37:'dandelion',38:d=>['poppy','blue_orchid','allium','azure_bluet','red_tulip','orange_tulip','white_tulip','pink_tulip','oxeye_daisy'][d]||'poppy',
  39:'brown_mushroom',40:'red_mushroom',41:'gold_block',42:'iron_block',43:d=>['smooth_stone','sandstone','oak_planks','cobblestone','bricks','stone_bricks','nether_bricks','quartz_block'][d&7],
  44:d=>[['smooth_stone','sandstone','oak','cobblestone','brick','stone_brick','nether_brick','quartz'][d&7]+'_slab',{type:d&8?'top':'bottom'}],45:'bricks',46:'tnt',47:'bookshelf',48:'mossy_cobblestone',49:'obsidian',
  50:d=>d>=1&&d<=4?['wall_torch',{facing:['east','west','south','north'][d-1]}]:'torch',51:'fire',52:'spawner',53:d=>stairs('oak',d),54:d=>['chest',{facing:FACE6[d]||'north'}],56:'diamond_ore',57:'diamond_block',58:'crafting_table',59:d=>['wheat',{age:''+(d&7)}],60:'farmland',
  61:d=>['furnace',{facing:FACE6[d]||'north',lit:'false'}],62:d=>['furnace',{facing:FACE6[d]||'north',lit:'true'}],64:d=>door('oak',d),65:d=>['ladder',{facing:FACE6[d]||'north'}],66:d=>['rail',{shape:d===1?'east_west':'north_south'}],67:d=>stairs('cobblestone',d),71:d=>door('iron',d),73:'redstone_ore',74:'redstone_ore',
  78:d=>['snow',{layers:''+((d&7)+1)}],79:'ice',80:'snow_block',81:'cactus',82:'clay',83:'sugar_cane',85:'oak_fence',86:'carved_pumpkin',87:'netherrack',88:'soul_sand',89:'glowstone',91:'jack_o_lantern',95:d=>DYE[d]+'_stained_glass',
  96:d=>['oak_trapdoor',{facing:['north','south','west','east'][d&3],half:d&8?'top':'bottom',open:d&4?'true':'false'}],98:d=>['stone_bricks','mossy_stone_bricks','cracked_stone_bricks','chiseled_stone_bricks'][d]||'stone_bricks',101:'iron_bars',102:'glass_pane',103:'melon',106:'vine',
  107:'oak_fence_gate',108:d=>stairs('brick',d),109:d=>stairs('stone_brick',d),110:'mycelium',111:'lily_pad',112:'nether_bricks',113:'nether_brick_fence',114:d=>stairs('nether_brick',d),121:'end_stone',123:'redstone_lamp',124:d=>['redstone_lamp',{lit:'true'}],125:d=>(WOOD[d&7]||'oak')+'_planks',
  126:d=>[(WOOD[d&7]||'oak')+'_slab',{type:d&8?'top':'bottom'}],128:d=>stairs('sandstone',d),129:'emerald_ore',133:'emerald_block',134:d=>stairs('spruce',d),135:d=>stairs('birch',d),136:d=>stairs('jungle',d),138:'beacon',139:d=>d?'mossy_cobblestone_wall':'cobblestone_wall',
  152:'redstone_block',153:'nether_quartz_ore',155:d=>d===1?'chiseled_quartz_block':d>1?'quartz_pillar':'quartz_block',156:d=>stairs('quartz',d),159:d=>DYE[d]+'_terracotta',160:d=>DYE[d]+'_stained_glass_pane',161:d=>[['acacia','dark_oak'][d&1]+'_leaves',{persistent:'true'}],
  162:d=>[['acacia','dark_oak'][d&1]+'_log',{axis:'yxzy'[(d>>2)&3]}],163:d=>stairs('acacia',d),164:d=>stairs('dark_oak',d),165:'slime_block',168:d=>['prismarine','prismarine_bricks','dark_prismarine'][d]||'prismarine',169:'sea_lantern',170:'hay_block',171:d=>DYE[d]+'_carpet',
  172:'terracotta',173:'coal_block',174:'packed_ice',179:'red_sandstone',180:d=>stairs('red_sandstone',d),188:'spruce_fence',189:'birch_fence',190:'jungle_fence',191:'dark_oak_fence',192:'acacia_fence',198:'end_rod',201:'purpur_block',202:'purpur_pillar',203:d=>stairs('purpur',d),
  206:'end_stone_bricks',208:'dirt_path',213:'magma_block',214:'nether_wart_block',215:'red_nether_bricks',216:'bone_block',251:d=>DYE[d]+'_concrete',252:d=>DYE[d]+'_concrete_powder'};
const FACE6=[,,'north','south','west','east'];
function stairs(m,d){return[m+'_stairs',{facing:['east','west','south','north'][d&3],half:d&4?'top':'bottom',shape:'straight'}];}
function door(m,d){return[m+'_door',d&8?{half:'upper',_up:'1'}:{half:'lower',facing:['east','south','west','north'][d&3],open:d&4?'true':'false',hinge:'left'}];}
const JOINS=/_fence$|_wall$|glass_pane$|^minecraft:iron_bars$/;
function readLegacy(n){const Bk=n.Blocks,D=n.Data||new Uint8Array(0),Add=n.AddBlocks;if(!Bk)throw new Error('That schematic has no blocks in it.');
  const sx=n.Width&0xffff,sy=n.Height&0xffff,sz=n.Length&0xffff,W=windowOf(sx,sy,sz),pal=new Pal(),data=new Uint16Array(W.nx*W.ny*W.nz),memo=new Map();
  const conv=(id,d)=>{const k=id*16+d;let v=memo.get(k);if(v!==undefined)return v;const o=OLD[id];let r=typeof o==='function'?o(d):o;if(!r)r=id?'stone':null;v=!r?0:pal.id(typeof r==='string'?'minecraft:'+r:stateStr(r[0],r[1]));memo.set(k,v);return v;};
  for(let y=0;y<W.ny;y++)for(let z=0;z<W.nz;z++)for(let x=0;x<W.nx;x++){const i=((y+W.y0)*sz+z+W.z0)*sx+x+W.x0;let id=Bk[i];if(Add)id|=((i&1?Add[i>>1]:Add[i>>1]>>4)&15)<<8;if(id)data[x+W.nx*(z+W.nz*y)]=conv(id,D[i]&15);}
  // old files don't say which way fences, walls and panes join, or which way a door top faces: work it out from the neighbours
  const b={sx:W.nx,sy:W.ny,sz:W.nz,data,pal:pal.list,cut:W.cut},A=b.sx*b.sz,at=(x,y,z)=>x<0||y<0||z<0||x>=b.sx||y>=b.sy||z>=b.sz?0:data[x+b.sx*(z+b.sz*y)],softy=/glass|leaves|torch|_slab|_stairs|door|rail|carpet|snow\[|water|lava|grass$|fern|flower|tulip|poppy|dandelion|mushroom|vine|ladder|fire|cobweb|sugar_cane|wheat|lily|bush|orchid|allium|bluet|daisy|end_rod/;
  const kind=pal.list.map(s=>{const nm=s.split('[')[0];return nm==='minecraft:air'?0:JOINS.test(nm)?(/_wall$/.test(nm)?3:2):/_door\[/.test(s)&&/_up=1/.test(s)?4:softy.test(s)?0:1;});
  for(let y=0;y<b.sy;y++)for(let z=0;z<b.sz;z++)for(let x=0;x<b.sx;x++){const i=x+b.sx*(z+b.sz*y),k=kind[data[i]];if(k<2)continue;const q=parseState(pal.list[data[i]]);
    if(k===4){const lo=parseState(pal.list[at(x,y-1,z)]||'');data[i]=pal.id(stateStr(q.name,{half:'upper',facing:lo.props.facing||'east',open:lo.props.open||'false',hinge:'left'}));continue;}
    const j=(dx,dz)=>{const o=kind[at(x+dx,y,z+dz)];return o===1||o===k;},p={north:j(0,-1),south:j(0,1),west:j(-1,0),east:j(1,0)};
    if(k===3){const o={up:'true'};for(const d in p)o[d]=p[d]?'low':'none';if((p.north&&p.south&&!p.west&&!p.east)||(p.west&&p.east&&!p.north&&!p.south))o.up=at(x,y+1,z)?'true':'false';data[i]=pal.id(stateStr(q.name,o));}
    else{const o={};for(const d in p)o[d]=''+p[d];data[i]=pal.id(stateStr(q.name,o));}}
  b.pal=pal.list;return b;}
async function readBuildFile(f){const n=nbt(await unpack(await fileBytes(f)));let b;
  if(n.Regions)b=readLitematic(n);else if(n.Schematic||(n.Palette&&(n.BlockData||n.Blocks))||(n.Blocks&&n.Blocks.Palette))b=readSponge(n);else if(n.Blocks&&n.Width!==undefined)b=readLegacy(n);else if(n.size&&n.blocks)b=readStructure(n);
  else throw new Error('That file isn’t a build Renderblender can read.');
  trim(b);b.name=(f.name||'Build').replace(/\.(litematic|schem|schematic|nbt)$/i,'');b.meta={kind:'build',cut:!!b.cut};return b;}

/* ---------------- world saves ---------------- */
const pathOf=f=>(f.webkitRelativePath||f._path||f.name||'').replace(/\\/g,'/');
const dimOf=d=>typeof d==='number'?(d===-1?'nether':d===1?'end':'overworld'):/nether/.test(d||'')?'nether':/the_end/.test(d||'')?'end':'overworld';
function chunkSections(root,pal,out,cx,cz){const ver=root.DataVersion||(root.Level&&root.Level.DataVersion)||0,secs=root.sections||(root.Level&&root.Level.Sections);if(!secs)return ver;
  for(const s of secs){const bs=s.block_states,P=bs?bs.palette:s.Palette,D=bs?bs.data:s.BlockStates;if(!P||!P.length){if(s.Blocks)out.old=true;continue;}const ids=P.map(e=>pal.tag(e));
    if(!D||!D.length){if(ids[0])out.push({cx,cz,Y:s.Y,fill:ids[0]});continue;}if(ids.every(v=>!v))continue;
    const get=packed(D,bitsFor(ids.length,4),ver<2529),a=new Uint16Array(4096);for(let i=0;i<4096;i++)a[i]=ids[get(i)]||0;out.push({cx,cz,Y:s.Y,a});}
  return ver;}
async function readWorld(files,radius){files=[...files];const lvl=files.find(f=>/(^|\/)level\.dat$/i.test(pathOf(f)));let pos=null,rot=null,dim='overworld',name='World',spawn=null;
  if(lvl){try{const D=nbt(await unpack(await fileBytes(lvl))).Data||{},P=D.Player;name=D.LevelName||name;if(P&&P.Pos){pos=[...P.Pos];rot=P.Rotation;dim=dimOf(P.Dimension);}
      if(D.spawn&&D.spawn.pos)spawn=[...D.spawn.pos];else if(D.SpawnX!==undefined)spawn=[D.SpawnX,D.SpawnY,D.SpawnZ];}catch(e){}}
  if(!pos){const pf=files.filter(f=>/(^|\/)(playerdata|players\/data)\/[^/]+\.dat$/i.test(pathOf(f))).sort((a,b)=>(b.lastModified||0)-(a.lastModified||0))[0];
    if(pf){try{const P=nbt(await unpack(await fileBytes(pf)));if(P.Pos){pos=[...P.Pos];rot=P.Rotation;dim=dimOf(P.Dimension);}}catch(e){}}}
  const regs=new Map(),loose=[];for(const f of files){const p=pathOf(f),m=p.match(/(?:^|\/)r\.(-?\d+)\.(-?\d+)\.mca$/i);if(!m||!f.size)continue;if(/(^|\/)(entities|poi)\//.test(p))continue;
    const d=/(^|\/)(DIM-1|the_nether)\//.test(p)?'nether':/(^|\/)(DIM1|the_end)\//.test(p)?'end':'overworld';if(p.indexOf('/')<0)loose.push([m,f]);else if(d===dim)regs.set(m[1]+','+m[2],f);}
  for(const[m,f]of loose)if(!regs.has(m[1]+','+m[2]))regs.set(m[1]+','+m[2],f);
  if(!regs.size)throw new Error(lvl?'No world area found there. Pick the whole world folder (the one with level.dat and a region folder).':'That isn’t a Minecraft world. Pick the world folder, or its level.dat and region .mca files.');
  let guess=false;if(!pos&&spawn){pos=[spawn[0]+.5,spawn[1],spawn[2]+.5];guess=true;}
  if(!pos){// no level.dat: stand in the middle of the biggest region file
    const[k,f]=[...regs].sort((a,b)=>b[1].size-a[1].size)[0],[rx,rz]=k.split(',').map(Number),h=new DataView(await f.slice(0,4096).arrayBuffer());let sxm=0,szm=0,c=0;for(let i=0;i<1024;i++)if(h.getUint32(i*4)){sxm+=i&31;szm+=i>>5;c++;}
    pos=[(rx*32+(c?sxm/c:16))*16+8,null,(rz*32+(c?szm/c:16))*16+8];guess=true;}
  const R=radius,px=Math.floor(pos[0]),pz=Math.floor(pos[2]),x0=px-R,z0=pz-R,nx=2*R+1,nz=2*R+1,pal=new Pal(),secs=[];let lz4=false,got=0,ver=0;
  for(let rx=(x0>>4)>>5;rx<=((x0+nx-1)>>4)>>5;rx++)for(let rz=(z0>>4)>>5;rz<=((z0+nz-1)>>4)>>5;rz++){const f=regs.get(rx+','+rz);if(!f)continue;const u8=await fileBytes(f);if(u8.length<8192)continue;const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
    for(let cz=Math.max(rz*32,z0>>4);cz<=Math.min(rz*32+31,(z0+nz-1)>>4);cz++)for(let cx=Math.max(rx*32,x0>>4);cx<=Math.min(rx*32+31,(x0+nx-1)>>4);cx++){
      const loc=dv.getUint32(4*((cx&31)+(cz&31)*32)),off=(loc>>>8)*4096;if(!off||off+5>u8.length)continue;const len=dv.getUint32(off),ct=u8[off+4],raw=u8.subarray(off+5,off+4+len);
      try{if(ct===4){lz4=true;continue;}const d=ct===1?await inflate(raw,'gzip'):ct===2?await inflate(raw,'deflate'):ct===3?raw:null;if(!d)continue;ver=chunkSections(nbt(d),pal,secs,cx,cz)||ver;got++;}catch(e){}}
    await sleep(0);}
  if(!secs.length)throw new Error(lz4?'This world is saved with LZ4 compression, which Renderblender can’t read yet.':secs.old?'This world was saved before Minecraft 1.13. Open it once in a newer version first.':got?'That part of the world is empty.':'No saved area was found around where you stood. Walk around there in the game first, then try again.');
  // how tall is the land here, and is the player under it?
  const tops=new Int16Array(nx*nz).fill(-32768),soft=pal.list.map(s=>/leaves|_log|_wood|glass|water|vine|mushroom_block|bamboo|scaffolding|_stem/.test(s)),kHere=(px-x0)+nx*(pz-z0);let roofY=-32768;
  for(const s of secs)for(let i=0;i<4096;i++){const id=s.fill||s.a[i];if(!id)continue;const gx=s.cx*16+(i&15)-x0,gz=s.cz*16+((i>>4)&15)-z0;if(gx<0||gz<0||gx>=nx||gz>=nz)continue;const y=s.Y*16+(i>>8),k=gx+nx*gz;if(y>tops[k])tops[k]=y;if(k===kHere&&!soft[id]&&y>roofY)roofY=y;}
  let lo=32767,hi=-32768;for(let i=0;i<tops.length;i++){const t=tops[i];if(t===-32768)continue;if(t<lo)lo=t;if(t>hi)hi=t;}
  const here=tops[kHere];if(pos[1]==null)pos[1]=(here===-32768?hi:here)+1;const py=Math.floor(pos[1]),under=dim==='nether'||(py<roofY-6&&dim==='overworld');
  let y0,y1;if(under){y0=py-40;y1=py+56;}else{y1=Math.max(hi,py+3)+1;y0=Math.min(lo-10,py-6);if(y1-y0>LIM.y)y0=Math.max(y1-LIM.y,Math.min(y0,py-24));if(y1-y0>LIM.y)y1=y0+LIM.y;}
  const ny=y1-y0,data=new Uint16Array(nx*ny*nz);
  for(const s of secs)for(let i=0;i<4096;i++){const id=s.fill||s.a[i];if(!id)continue;const gy=s.Y*16+(i>>8)-y0;if(gy<0||gy>=ny)continue;const gx=s.cx*16+(i&15)-x0,gz=s.cz*16+((i>>4)&15)-z0;if(gx<0||gz<0||gx>=nx||gz>=nz)continue;data[gx+nx*(gz+nz*gy)]=id;}
  let count=0;for(let i=0;i<data.length;i++)if(data[i])count++;
  const yaw=rot&&!guess?(((rot[0]+180)%360)+360)%360:0,pitch=rot&&!guess?Math.max(-40,Math.min(40,-rot[1])):-4;
  return{sx:nx,sy:ny,sz:nz,data,pal:pal.list,count,name,meta:{kind:'world',dim,roof:under,eye:[pos[0]-x0-.5,pos[1]-y0+1.62,pos[2]-z0-.5],yaw:Math.round(yaw),pitch:Math.round(pitch),radius:R}};}
RBB._read={nbt,unpack,packed,readBuildFile,readWorld,parseState,stateStr};

/* ---------------- block data: shapes (blockstates + models) and textures ---------------- */
let DATA=null;
const short=s=>s.replace(/^minecraft:/,'').replace(/^block\//,'');
function loadScript(src){return new Promise(res=>{const s=document.createElement('script');s.src=src;s.onload=()=>res(true);s.onerror=()=>{s.remove();res(false);};document.head.append(s);});}
async function loadData(){if(DATA)return DATA;let d=window.MCB||null;
  if(!d){try{d=await RB.get('mcblocks');}catch(e){}}
  if(!d&&!(window.MC&&window.MC.fromJar)&&await loadScript('mc/blocks.js'))d=window.MCB||null;       // running locally (tools/extract.py)
  DATA=d||{states:{},models:{},tex:{},ent:{}};DATA.have=!!d;DATA.ent=DATA.ent||{};return DATA;}
RBB.hasData=()=>!!(DATA&&DATA.have);
// read every block's shape and texture out of the player's own .jar (kept in this browser only)
RBB.fromJar=async function(file,progress){const zip=await RBZIP.open(file),td=new TextDecoder(),T='assets/minecraft/textures/',want=zip.names.filter(n=>/^assets\/minecraft\/(blockstates\/[^/]+\.json|models\/block\/[^/]+\.json|textures\/block\/[^/]+\.png|textures\/entity\/chest\/[^/]+\.png)$/.test(n));
  const d={v:1,version:(file.name||'').replace(/\.jar$/i,''),states:{},models:{},tex:{},ent:{}};
  for(let k=0;k<want.length;k+=48){const part=want.slice(k,k+48),got=await Promise.all(part.map(n=>zip.read(n)));for(let u=0;u<part.length;u++){const n=part[u],b=got[u],base=n.slice(n.lastIndexOf('/')+1);if(!b)continue;
    if(n.startsWith(T+'block/'))d.tex[base.slice(0,-4)]=b;else if(n.startsWith(T))d.ent['chest/'+base.slice(0,-4)]=b;
    else{let j;try{j=JSON.parse(td.decode(b));}catch(e){continue;}if(n.indexOf('/blockstates/')>0)d.states[base.slice(0,-5)]=j;else{const m={};for(const k of['parent','textures','elements'])if(k in j)m[k]=j[k];d.models[base.slice(0,-5)]=m;}}
    }if(progress)progress(Math.min(1,(k+48)/want.length));}
  if(!Object.keys(d.states).length)return null;await RB.set('mcblocks',d);DATA=null;TEXC.clear();return d;};
if(typeof RBJAR!=='undefined'&&RBJAR.build&&!RBJAR._rbb){const b0=RBJAR.build;RBJAR._rbb=1;RBJAR.build=async function(file,progress){const MC=await b0.call(this,file,progress);try{say('Reading every block…');await RBB.fromJar(file);}catch(e){console.warn('block data',e);}return MC;};}

const TEXC=new Map();
const hasTex=n=>!!(DATA.tex[n]||(MCI.tex&&MCI.tex['b:'+n]));
async function decode(src){if(!src)return null;try{if(typeof src==='string'){const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src;});return im;}return await createImageBitmap(new Blob([src],{type:'image/png'}));}catch(e){return null;}}
function square(im){const s=im.width,c=mk(s,s),x=c.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(im,0,0,s,s,0,0,s,s);return c;}        // first frame of animated textures
// plain colour for a block whose texture isn't loaded
const HUE=[['white','#E9ECEC'],['orange','#F07613'],['magenta','#BD44B3'],['light_blue','#3AAFD9'],['yellow','#F8C627'],['lime','#70B919'],['pink','#ED8DAC'],['light_gray','#8E8E86'],['gray','#3E4447'],['cyan','#158991'],['purple','#792AAC'],['blue','#35399D'],['brown','#724728'],['green','#546D1B'],['red','#A12722'],['black','#141519'],
  ['grass_block_top','#7FA84E'],['grass_block','#866043'],['leaves','#4C7A2B'],['dark_oak','#42301A'],['spruce','#6E5231'],['birch','#C4B27A'],['jungle','#A47854'],['acacia','#A85B32'],['mangrove','#75362F'],['cherry','#E2B3AC'],['crimson','#6A344B'],['warped','#2B6963'],['bamboo','#C2AD52'],['oak','#A2824E'],['planks','#A2824E'],['log','#6B5231'],
  ['deepslate','#505053'],['blackstone','#2A242B'],['basalt','#4A4A50'],['obsidian','#100C1C'],['bedrock','#555555'],['netherrack','#6F3634'],['nether_brick','#2C161A'],['end_stone','#DBDE9E'],['purpur','#A97DA9'],['prismarine','#63A28F'],['sandstone','#D8CB9B'],['red_sand','#BE6621'],['sand','#DBCFA3'],['gravel','#84807F'],['clay','#A0A6B3'],
  ['snow','#F9FEFE'],['ice','#91B7FD'],['quartz','#EBE5DE'],['brick','#966153'],['terracotta','#985E43'],['copper','#C06B50'],['iron','#D8D8D8'],['gold','#F6D03D'],['diamond','#62EDE4'],['emerald','#2ACB57'],['redstone','#AF1805'],['lapis','#1F4389'],['coal','#101010'],['netherite','#423D3F'],['amethyst','#8561BF'],['glowstone','#AB8354'],['lantern','#F9D49C'],
  ['lava','#D45A12'],['water','#3F76E4'],['glass','#C0E2E8'],['dirt','#866043'],['mud','#3C393C'],['moss','#596D2D'],['hay','#A68B0C'],['wool','#E9ECEC'],['tuff','#6C6D66'],['calcite','#DFE0DC'],['granite','#956755'],['diorite','#BCBCBC'],['andesite','#888888'],['cobble','#7F7F7F'],['stone','#7D7D7D'],['torch','#FFD866'],['flower','#D8C13F']];
const colourFor=n=>{for(const[k,c]of HUE)if(n.indexOf(k)>=0)return c;return'#8A8A8A';};
function flat(n){const c=mk(16,16),x=c.getContext('2d');x.fillStyle=colourFor(n);x.fillRect(0,0,16,16);for(let i=0;i<256;i++){const v=hash(i&15,i>>4,n.length*7+n.charCodeAt(0));if(v<.5){x.fillStyle=v<.25?'rgba(0,0,0,.06)':'rgba(255,255,255,.05)';x.fillRect(i&15,i>>4,1,1);}}
  if(/glass/.test(n)){x.clearRect(1,1,14,14);x.fillStyle='rgba(255,255,255,.25)';x.fillRect(2,2,3,1);x.fillRect(2,3,1,2);}if(/^(water|ice|slime|honey)/.test(n)){const d=x.getImageData(0,0,16,16);for(let i=3;i<d.data.length;i+=4)d.data[i]=170;x.putImageData(d,0,0);}return c;}
// chests are drawn by the game from one sheet: cut it into the faces of a block
async function chestTile(n){const[,kind,face]=n.split(':'),im=await decode(DATA.ent['chest/'+kind]||DATA.ent['chest/normal']);if(!im)return null;const k=im.width/64,c=mk(16*k,16*k),x=c.getContext('2d');x.imageSmoothingEnabled=false;
  const put=(sx,sy,w,h,dx,dy,flip)=>{x.save();if(flip){x.translate(0,(dy*2+h)*k);x.scale(1,-1);}x.drawImage(im,sx*k,sy*k,w*k,h*k,dx*k,dy*k,w*k,h*k);x.restore();};
  if(face==='top')put(28,0,14,14,1,1);else if(face==='bottom')put(14,19,14,14,1,1);else{const sx=face==='front'?42:face==='back'?14:face==='left'?0:28;put(sx,33,14,10,1,6,true);put(sx,14,14,5,1,2,true);if(face==='front')put(1,1,2,4,7,5,true);}return c;}
async function texture(n){if(TEXC.has(n))return TEXC.get(n);let c=null;
  if(n.startsWith('chest:'))c=await chestTile(n);
  else{const pk=typeof PACK!=='undefined'&&PACK&&MCI.tex['b:'+n],im=pk||await decode(DATA.tex[n])||MCI.tex['b:'+n];if(im)c=square(im);}
  if(!c)c=flat(n.startsWith('chest:')?'oak_planks':n);
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let clear=0,soft=0;for(let i=3;i<d.length;i+=4){if(d[i]<250)clear++;if(d[i]>12&&d[i]<244)soft++;}
  c.layer=!clear?0:soft>d.length/4*.04?2:1;TEXC.set(n,c);return c;}

/* ---------------- block models ---------------- */
const DN={down:0,up:1,north:2,south:3,west:4,east:5},DV=[[0,-1,0],[0,1,0],[0,0,-1],[0,0,1],[-1,0,0],[1,0,0]],SHADE=[.5,1,.8,.8,.6,.6];
// corners of each face as the game orders them: top-left, bottom-left, bottom-right, top-right
const CORN=[(a,b)=>[[a[0],a[1],b[2]],[a[0],a[1],a[2]],[b[0],a[1],a[2]],[b[0],a[1],b[2]]],(a,b)=>[[a[0],b[1],a[2]],[a[0],b[1],b[2]],[b[0],b[1],b[2]],[b[0],b[1],a[2]]],
  (a,b)=>[[b[0],b[1],a[2]],[b[0],a[1],a[2]],[a[0],a[1],a[2]],[a[0],b[1],a[2]]],(a,b)=>[[a[0],b[1],b[2]],[a[0],a[1],b[2]],[b[0],a[1],b[2]],[b[0],b[1],b[2]]],
  (a,b)=>[[a[0],b[1],a[2]],[a[0],a[1],a[2]],[a[0],a[1],b[2]],[a[0],b[1],b[2]]],(a,b)=>[[b[0],b[1],b[2]],[b[0],a[1],b[2]],[b[0],a[1],a[2]],[b[0],b[1],a[2]]]];
const UV0=[(a,b)=>[a[0],16-b[2],b[0],16-a[2]],(a,b)=>[a[0],a[2],b[0],b[2]],(a,b)=>[16-b[0],16-b[1],16-a[0],16-a[1]],(a,b)=>[a[0],16-b[1],b[0],16-a[1]],(a,b)=>[a[2],16-b[1],b[2],16-a[1]],(a,b)=>[16-b[2],16-b[1],16-a[2],16-a[1]]];
const UVP=[p=>[p[0],16-p[2]],p=>[p[0],p[2]],p=>[16-p[0],16-p[1]],p=>[p[0],16-p[1]],p=>[p[2],16-p[1]],p=>[16-p[2],16-p[1]]];
function spin(p,axis,deg,o){if(!deg)return p;const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a),x=p[0]-o[0],y=p[1]-o[1],z=p[2]-o[2];
  return axis==='x'?[p[0],o[1]+y*c-z*s,o[2]+y*s+z*c]:axis==='y'?[o[0]+x*c+z*s,p[1],o[2]-x*s+z*c]:[o[0]+x*c-y*s,o[1]+x*s+y*c,p[2]];}
const C8=[8,8,8],turn=(p,rx,ry)=>spin(spin(p,'x',-rx,C8),'y',-ry,C8);
function dirOf(v){let b=-1,m=.9;for(let i=0;i<6;i++){const d=v[0]*DV[i][0]+v[1]*DV[i][1]+v[2]*DV[i][2];if(d>m){m=d;b=i;}}return b;}
function modelOf(name,depth){const m=DATA.models[short(name)];if(!m)return null;let out={textures:{},elements:null};if(m.parent&&(depth||0)<12){const p=modelOf(m.parent,(depth||0)+1);if(p)out={textures:{...p.textures},elements:p.elements};}
  Object.assign(out.textures,m.textures||{});if(m.elements)out.elements=m.elements;return out;}
function texRef(T,r){for(let i=0;i<10&&r&&r[0]==='#';i++)r=T[r.slice(1)];if(r&&typeof r==='object')r=r.sprite;return r&&r[0]!=='#'?short(r):'?';}
// one model -> quads (block units 0..1)
function bakeModel(mdl,rx,ry,uvlock,tint,out){const T=mdl.textures||{};
  for(const e of mdl.elements||[]){const a=e.from,b=e.to,R=e.rotation;
    for(const fn in e.faces||{}){const f=e.faces[fn],d0=DN[fn];if(d0===undefined)continue;let P=CORN[d0](a,b);const uv=f.uv||UV0[d0](a,b),sh=(f.rotation||0)/90,U=[[uv[0],uv[1]],[uv[0],uv[3]],[uv[2],uv[3]],[uv[2],uv[1]]];
      if(R){const o=R.origin||C8;if(R.axis){P=P.map(p=>spin(p,R.axis,R.angle||0,o));if(R.rescale){const k=1/Math.cos((R.angle||0)*Math.PI/180);P=P.map(p=>p.map((v,i)=>'xyz'[i]===R.axis?v:o[i]+(v-o[i])*k));}}
        else P=P.map(p=>spin(spin(spin(p,'x',R.x||0,o),'y',R.y||0,o),'z',R.z||0,o));}
      P=P.map(p=>turn(p,rx,ry));
      const e1=[P[1][0]-P[0][0],P[1][1]-P[0][1],P[1][2]-P[0][2]],e2=[P[3][0]-P[0][0],P[3][1]-P[0][1],P[3][2]-P[0][2]],nn=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]],nl=Math.hypot(nn[0],nn[1],nn[2])||1,dir=dirOf(nn.map(v=>v/nl));
      let cull=-1;if(f.cullface&&DN[f.cullface]!==undefined){const v=DV[DN[f.cullface]],o=turn([8+v[0],8+v[1],8+v[2]],rx,ry);cull=dirOf([o[0]-8,o[1]-8,o[2]-8]);}
      const q={p:new Float32Array(12),uv:new Float32Array(8),tex:texRef(T,f.texture),cull,sh:e.shade===false?1:dir<0?.85:SHADE[dir],tint:f.tintindex!==undefined&&f.tintindex>=0?tint:null,dir,ao:false,tile:0,layer:0};
      let corner=true;for(let i=0;i<4;i++){const p=P[i],w=uvlock&&dir>=0?UVP[dir](p):U[(i+sh)&3];for(let k=0;k<3;k++){const v=Math.abs(p[k])<1e-4?0:Math.abs(p[k]-16)<1e-4?1:p[k]/16;q.p[i*3+k]=v;if(v!==0&&v!==1)corner=false;}q.uv[i*2]=Math.max(0,Math.min(16,w[0]))/16;q.uv[i*2+1]=Math.max(0,Math.min(16,w[1]))/16;}
      if(corner&&dir>=0){const k=[1,1,2,2,0,0][dir],v=dir&1;if(q.p[k]===v&&q.p[3+k]===v&&q.p[6+k]===v&&q.p[9+k]===v)q.ao=true;}
      out.push(q);}}}
const box=(from,to,tex,faces)=>{const f={};for(const d of faces||['down','up','north','south','west','east'])f[d]={texture:typeof tex==='string'?tex:(tex[d]||tex.side||tex.all)};return{from,to,faces:f};};
const cubeT=(top,side,bottom)=>({elements:[{from:[0,0,0],to:[16,16,16],faces:{down:{texture:bottom||top,cullface:'down'},up:{texture:top,cullface:'up'},north:{texture:side,cullface:'north'},south:{texture:side,cullface:'south'},west:{texture:side,cullface:'west'},east:{texture:side,cullface:'east'}}}]});
const cross=t=>({elements:[{from:[.8,0,8],to:[15.2,16,8],rotation:{origin:C8,axis:'y',angle:45,rescale:true},shade:false,faces:{north:{texture:t},south:{texture:t}}},{from:[8,0,.8],to:[8,16,15.2],rotation:{origin:C8,axis:'y',angle:45,rescale:true},shade:false,faces:{west:{texture:t},east:{texture:t}}}]});
const FY={north:0,east:90,south:180,west:270};
const firstTex=(...c)=>c.find(n=>n&&hasTex(n))||c[0];
// best guess at the texture of a block we have no model for
function guessTex(n){const b=n.replace(/_(slab|stairs|wall|fence_gate|fence|button|pressure_plate|carpet|pane|door|trapdoor|sign|wall_sign|hanging_sign|bed|banner|wall_banner)$/,''),side=firstTex(b,b+'s',b+'_planks',b.replace(/_brick$/,'_bricks'),b.replace(/_tile$/,'_tiles'),b+'_block',b+'_side',b+'_block_side','smooth_'+b,b.replace(/^waxed_/,''),b+'_wool',n);
  return{side,top:firstTex(b+'_top',b+'_block_top',side),bottom:firstTex(b+'_bottom',b+'_top',side)};}
// blocks the game draws in code (no model), and stand-ins when a model is missing
function special(n,p,haveModel){const ry=FY[p.facing]||0,rot=p.rotation!==undefined?(+p.rotation)*22.5:null;let m;
  if(/^(barrier|light|structure_void|moving_piston|.*copper_golem_statue|.*air)$/.test(n))return[];
  if(/chest$/.test(n)&&!/boat/.test(n)){const k=n==='ender_chest'?'ender':n==='trapped_chest'?'trapped':/copper/.test(n)?(DATA.ent['chest/'+n.replace(/^waxed_/,'').replace(/_chest$/,'')]?n.replace(/^waxed_/,'').replace(/_chest$/,''):'copper'):'normal';if(!DATA.ent['chest/'+k]&&!DATA.ent['chest/normal'])return[[cubeT('oak_planks','oak_planks'),0,ry]];
    const c=f=>'chest:'+k+':'+f;return[[{elements:[{from:[1,0,1],to:[15,14,15],faces:{up:{texture:c('top')},down:{texture:c('bottom'),cullface:'down'},north:{texture:c('front')},south:{texture:c('back')},west:{texture:c('left')},east:{texture:c('right')}}}]},0,ry]];}
  if(haveModel)return null;
  if(/_wall_sign$/.test(n))return[[{elements:[box([0,4.5,14.25],[16,12.5,15.75],guessTex(n).side)]},0,ry]];
  if(/_hanging_sign$/.test(n))return[[{elements:[box([1,0,7.25],[15,10,8.75],guessTex(n).side)]},0,rot??ry]];
  if(/_sign$/.test(n))return[[{elements:[box([7.3,0,7.3],[8.7,9,8.7],guessTex(n).side),box([0,9,7.25],[16,17,8.75],guessTex(n).side)]},0,rot||0]];
  if(/_wall_banner$/.test(n))return[[{elements:[box([1.3,-12.7,14.2],[14.7,14,15],firstTex(n.replace('_wall_banner','_wool')))]},0,ry]];
  if(/_banner$/.test(n))return[[{elements:[box([7.3,0,7.3],[8.7,28.5,8.7],'dark_oak_planks'),box([1.3,1.5,8.7],[14.7,28,9.5],firstTex(n.replace('_banner','_wool')))]},0,rot||0]];
  if(/(_head|_skull)$/.test(n)){const t=/wither/.test(n)?'coal_block':/skeleton/.test(n)?'bone_block_side':/creeper/.test(n)?'lime_terracotta':/zombie/.test(n)?'green_terracotta':/dragon/.test(n)?'black_concrete':/piglin/.test(n)?'pink_terracotta':'brown_terracotta';
    return/_wall_/.test(n)?[[{elements:[box([4,4,8],[12,12,16],t)]},0,ry]]:[[{elements:[box([4,0,4],[12,8,12],t)]},0,rot||0]];}
  if(/_bed$/.test(n))return[[{elements:[box([0,3,0],[16,9,16],firstTex(n.replace('_bed','_wool'))),box([0,0,0],[16,3,16],'oak_planks')]},0,ry]];
  if(n==='decorated_pot')return[[{elements:[box([1,0,1],[15,16,15],'terracotta')]},0,0]];
  if(n==='conduit')return[[{elements:[box([5,5,5],[11,11,11],'dark_prismarine')]},0,0]];
  if(n==='end_portal')return[[{elements:[box([0,12,0],[16,12,16],'black_concrete',['up','down'])]},0,0]];
  if(n==='end_gateway')return[[cubeT('black_concrete','black_concrete'),0,0]];
  return null;}
// rough shapes by name, for when the player's block data isn't loaded yet
function synth(n,p){const g=guessTex(n),t=g.side,ry=FY[p.facing]||0;
  if(/_slab$/.test(n)){if(p.type==='double')return[[cubeT(g.top,t,g.bottom),0,0]];const y=p.type==='top'?8:0;return[[{elements:[box([0,y,0],[16,y+8,16],{up:g.top,down:g.bottom,side:t})]},0,0]];}
  if(/_stairs$/.test(n)){const top=p.half==='top';return[[{elements:[box([0,top?8:0,0],[16,top?16:8,16],t),box([8,top?0:8,0],[16,top?8:16,16],t)]},0,(ry+270)%360,true]];}
  if(/_fence$|_wall$/.test(n)){const w=/_wall$/.test(n),els=[box(w?[4,0,4]:[6,0,6],w?[12,16,12]:[10,16,10],t)];for(const[d,a,b]of[['north',[7,w?0:6,0],[9,w?14:15,8]],['south',[7,w?0:6,8],[9,w?14:15,16]],['west',[0,w?0:6,7],[8,w?14:15,9]],['east',[8,w?0:6,7],[16,w?14:15,9]]])if(p[d]&&p[d]!=='false'&&p[d]!=='none')els.push(box(a,b,t));return[[{elements:els},0,0]];}
  if(/pane$|^iron_bars$/.test(n)){const tx=firstTex(n.replace(/_pane$/,''),n),els=[box([7,0,7],[9,16,9],tx)];for(const[d,a,b]of[['north',[7,0,0],[9,16,7]],['south',[7,0,9],[9,16,16]],['west',[0,0,7],[7,16,9]],['east',[9,0,7],[16,16,9]]])if(p[d]==='true')els.push(box(a,b,tx));return[[{elements:els},0,0]];}
  if(/_trapdoor$/.test(n))return[[{elements:[p.open==='true'?box([0,0,13],[16,16,16],firstTex(n,t)):box([0,p.half==='top'?13:0,0],[16,p.half==='top'?16:3,16],firstTex(n,t))]},0,ry]];
  if(/_door$/.test(n))return[[{elements:[box([0,0,0],[3,16,16],firstTex(n+(p.half==='upper'?'_top':'_bottom'),t))]},0,(ry+270+(p.open==='true'?90:0))%360]];
  if(/_carpet$/.test(n))return[[{elements:[box([0,0,0],[16,1,16],firstTex(n.replace('_carpet','_wool'),t))]},0,0]];
  if(n==='snow')return[[{elements:[box([0,0,0],[16,2*(+p.layers||1),16],'snow')]},0,0]];
  if(/torch$/.test(n))return[[{elements:[{from:[7,0,7],to:[9,10,9],shade:false,faces:{up:{uv:[7,6,9,8],texture:firstTex(n.replace('wall_',''))},north:{uv:[7,6,9,16],texture:firstTex(n.replace('wall_',''))},south:{uv:[7,6,9,16],texture:firstTex(n.replace('wall_',''))},west:{uv:[7,6,9,16],texture:firstTex(n.replace('wall_',''))},east:{uv:[7,6,9,16],texture:firstTex(n.replace('wall_',''))}}}]},0,0]];
  if(PLANT.test(n))return[[cross(firstTex(n,n.replace(/^potted_/,''),n+'_bottom',n+'_stage0'))]];
  if(/_log$|_stem$|_pillar$|^hay_block$|^bone_block$/.test(n)){const top=firstTex(n+'_top',t),sd=firstTex(n,n+'_side',t);return[[cubeT(top,sd,top),p.axis&&p.axis!=='y'?90:0,p.axis==='x'?90:0]];}
  if(n==='grass_block')return[[cubeT('grass_block_top','grass_block_side','dirt'),0,0]];
  return[[cubeT(g.top,firstTex(n,n+'_side',t),g.bottom),0,0]];}
const PLANT=/sapling$|^(short_|tall_)?grass$|fern$|^dead_bush$|dandelion|poppy|orchid|allium|azure_bluet|tulip$|oxeye_daisy|cornflower|lily_of_the_valley|wither_rose|torchflower|sunflower|lilac|rose_bush|peony|mushroom$|_fungus$|_roots$|sugar_cane|^(wheat|carrots|potatoes|beetroots|nether_wart|sweet_berry_bush|cobweb|kelp|kelp_plant|seagrass|tall_seagrass|bamboo_sapling|nether_sprouts|vine|weeping_vines.*|twisting_vines.*|cave_vines.*|hanging_roots|dead_.*coral.*|.*_coral|.*_coral_fan|fire|soul_fire)$/;
const NOSTAND=/torch|_sign$|_banner$|button$|^lever$|rail$|^redstone_wire$|^repeater$|^comparator$|tripwire|^ladder$|pressure_plate$|_carpet$|^snow$|^fire$|^soul_fire$|portal|^vine$|glow_lichen|sculk_vein|^cobweb$|^string$|_candle$|^candle$|flower_pot|^potted_|pink_petals|leaf_litter|wildflowers|^lily_pad$|_door$|^end_rod$|^chain$|lightning_rod|amethyst_cluster|_bud$|pointed_dripstone|^scaffolding$|_fan$|^frogspawn$|sea_pickle|turtle_egg|sniffer_egg|^bell$|_head$|_skull$|item_frame|^lantern$|^soul_lantern$|_lantern$|bars$/;
function emitOf(n,p){if(p.lit==='false')return 0;
  if(/^(glowstone|sea_lantern|shroomlight|jack_o_lantern|lava|fire|beacon|conduit|end_portal|end_gateway|.*froglight|lantern|.*_lantern|campfire|redstone_lamp|lava_cauldron|copper_bulb|.*_copper_bulb|light)$/.test(n)&&!/soul/.test(n))return(n==='redstone_lamp'||/copper_bulb|campfire/.test(n))&&p.lit!=='true'?0:15;
  if(/^(torch|wall_torch|end_rod|copper_torch|copper_wall_torch)$/.test(n))return 14;if(/cave_vines/.test(n))return p.berries==='true'?14:0;if(/^(furnace|blast_furnace|smoker)$/.test(n))return p.lit==='true'?13:0;
  if(/^(nether_portal)$/.test(n))return 11;if(/soul_(torch|wall_torch|lantern|fire|campfire)/.test(n))return n==='soul_campfire'&&p.lit!=='true'?0:10;if(/^(crying_obsidian|respawn_anchor)$/.test(n))return n==='respawn_anchor'?(+p.charges||0)*4-(+p.charges?1:0):10;
  if(/redstone_(wall_)?torch/.test(n))return 7;if(/^(glow_lichen|enchanting_table|ender_chest)$/.test(n))return 7;if(/candle$/.test(n))return p.lit==='true'?3*(+p.candles||1):0;if(n==='sea_pickle')return p.waterlogged==='true'?3+3*(+p.pickles||1):0;if(n==='amethyst_cluster')return 5;if(n==='magma_block')return 3;
  if(/redstone_ore/.test(n))return p.lit==='true'?9:0;return 0;}
function tintOf(n,p){if(/^(grass_block|short_grass|tall_grass|fern|large_fern|potted_fern|sugar_cane|bush|firefly_bush)$/.test(n))return[.57,.74,.35];if(/^(birch_leaves)$/.test(n))return[.5,.655,.333];if(/^spruce_leaves$/.test(n))return[.38,.6,.38];
  if(/^(oak|jungle|acacia|dark_oak|mangrove)_leaves$|^vine$|leaf_litter/.test(n))return[.467,.67,.184];if(/^(water|bubble_column|water_cauldron)$/.test(n))return[.247,.463,.894];if(n==='lily_pad')return[.125,.5,.19];
  if(n==='redstone_wire'){const f=(+p.power||0)/15;return[.3+.7*f,f>.8?.15:0,0];}if(/attached_(melon|pumpkin)_stem/.test(n))return[.88,.78,.11];if(/(melon|pumpkin)_stem/.test(n))return[.3,.7,.1];if(/^(pink_petals|wildflowers)$/.test(n))return[.57,.74,.35];return[1,1,1];}
function whenOk(w,p){if(!w)return true;if(w.OR)return w.OR.some(x=>whenOk(x,p));if(w.AND)return w.AND.every(x=>whenOk(x,p));for(const k in w){const v=String(w[k]),neg=v[0]==='!',set=(neg?v.slice(1):v).split('|'),has=set.indexOf(String(p[k]))>=0;if(has===neg)return false;}return true;}
// a block state -> what to draw and how it behaves
function bakeState(s){const q=parseState(s),n=short(q.name),p=q.props,tint=tintOf(n,p),out=[],B={q:out,key:n,full:false,shape:false,occl:false,opq:false,emit:emitOf(n,p),fluid:n==='water'||n==='bubble_column'||p.waterlogged==='true'||/^(kelp|kelp_plant|seagrass|tall_seagrass)$/.test(n)?1:n==='lava'?2:0,stand:false,top:1,leaf:/_leaves$/.test(n),dim:0,cube:false};
  if(q.name.indexOf('minecraft:')!==0&&q.name.indexOf(':')>0){bakeModel(cubeT('?'+n,'?'+n),0,0,false,null,out);B.cube=true;return B;}
  if(n==='water'||n==='lava'||n==='bubble_column')return B;
  const bs=DATA.states[n];let parts=[];
  if(bs&&bs.variants){let pick=null,first=null;for(const k in bs.variants){if(first===null)first=bs.variants[k];if(!k||k.split(',').every(kv=>{const j=kv.indexOf('=');return String(p[kv.slice(0,j)])===kv.slice(j+1);})){pick=bs.variants[k];break;}}pick=pick||first;if(Array.isArray(pick))pick=pick[0];if(pick)parts.push(pick);}
  else if(bs&&bs.multipart)for(const c of bs.multipart)if(whenOk(c.when,p)){const a=Array.isArray(c.apply)?c.apply[0]:c.apply;if(a)parts.push(a);}
  const models=parts.map(a=>[modelOf(a.model),a.x||0,a.y||0,!!a.uvlock]).filter(m=>m[0]),have=models.some(m=>m[0].elements&&m[0].elements.length),sp=special(n,p,have);
  let list=sp||(have?models:null);
  if(!list){const pt=models[0]&&texRef(models[0][0].textures,models[0][0].textures.particle);list=pt&&pt!=='?'&&bs?[[cubeT(pt,pt),0,0]]:synth(n,p);
    if(!bs&&/_leaves$|^(grass_block|short_grass|tall_grass|fern|large_fern|vine|lily_pad|sugar_cane)$/.test(n))for(const[m]of list)for(const e of m.elements||[])for(const f in e.faces)if(n!=='grass_block'||f==='up')e.faces[f].tintindex=0;}
  for(const[m,rx,ry,lock]of list)if(m&&m.elements)bakeModel(m,rx||0,ry||0,!!lock,tint,out);
  return B;}
// once the textures are known: is it a full cube, does it block light, can you stand on it?
function finishState(B,tiles){let top=0,vol=false,x0=1,x1=0,z0=1,z1=0;const n=B.key;
  for(const q of B.q){const t=tiles.get(q.tex);q.tile=t.i;q.layer=t.layer;for(let i=0;i<4;i++){const x=q.p[i*3],y=q.p[i*3+1],z=q.p[i*3+2];if(y>top)top=y;if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z;}}
  const faces=[0,0,0,0,0,0],solid=[0,0,0,0,0,0];for(const q of B.q)if(q.ao){faces[q.dir]=1;if(q.layer===0)solid[q.dir]=1;}
  B.shape=faces.every(Boolean);B.full=B.shape&&solid.every(Boolean);B.occl=B.full||(B.shape&&B.leaf);B.opq=B.full;B.dim=B.leaf||B.fluid?1:0;B.top=Math.min(1,top||1);
  vol=B.q.length>0&&top>=3/16&&(x1-x0)>=.24&&(z1-z0)>=.24;B.stand=B.full||(vol&&!NOSTAND.test(n)&&!PLANT.test(n)&&!B.q.every(q=>q.dir<0));
  if(B.emit>=13&&!B.full)for(const q of B.q)q.glow=true;if(B.full&&B.emit>=13)B.glow=true;if(n==='lava')B.opq=false;return B;}
RBB._bake={bakeState,loadData};
(window.RBRESET=window.RBRESET||[]).push(()=>{TEXC.clear();for(const b of RBB.builds.values()){if(b.wd){dispose(b.wd);b.wd=null;}b.bk=null;b.atlas=null;b.failed=null;}});   // the texture pack changed

/* ---------------- texture atlas ---------------- */
async function atlasFor(names){names=[...names];const cs=[];for(let i=0;i<names.length;i+=64)cs.push(...await Promise.all(names.slice(i,i+64).map(texture)));
  let TS=16;for(const c of cs)TS=Math.max(TS,Math.min(64,c.width));const cols=32,rows=Math.max(1,Math.ceil(names.length/cols)),c=mk(cols*TS,rows*TS),x=c.getContext('2d'),tiles=new Map();x.imageSmoothingEnabled=false;
  names.forEach((n,i)=>{x.drawImage(cs[i],(i%cols)*TS,Math.floor(i/cols)*TS,TS,TS);tiles.set(n,{i,layer:cs[i].layer,c:cs[i]});});
  const t=new THREE.CanvasTexture(c);t.magFilter=t.minFilter=THREE.NearestFilter;t.generateMipmaps=false;return{t,cols,rows,W:c.width,H:c.height,ts:TS,tiles};}

/* ---------------- light: sky light and block light, spread the way the game does ---------------- */
function lightBuild(G,S){const{sx,sy,sz,data,bk}=G,A=sx*sz,N=A*sy,sk=new Uint8Array(N),bl=new Uint8Array(N),P=bk.length,OPQ=new Uint8Array(P),DIM=new Uint8Array(P),EM=new Uint8Array(P);
  for(let i=1;i<P;i++){const b=bk[i];if(!b)continue;OPQ[i]=b.opq?1:0;DIM[i]=b.dim;EM[i]=Math.max(0,Math.min(15,b.emit|0));}
  let Q=new Int32Array(1<<16),qn=0;const push=i=>{if(qn===Q.length){const n=new Int32Array(Q.length*2);n.set(Q);Q=n;}Q[qn++]=i;};
  const flood=arr=>{for(let h=0;h<qn;h++){const i=Q[h],l=arr[i]-1;if(l<=0)continue;const x=i%sx,z=((i/sx)|0)%sz,y=(i/A)|0;
      for(let k=0;k<6;k++){let j;if(k===0){if(x===0)continue;j=i-1;}else if(k===1){if(x===sx-1)continue;j=i+1;}else if(k===2){if(z===0)continue;j=i-sx;}else if(k===3){if(z===sz-1)continue;j=i+sx;}else if(k===4){if(y===0)continue;j=i-A;}else{if(y===sy-1)continue;j=i+A;}
        const id=data[j];if(id&&OPQ[id])continue;const nl=l-(id?DIM[id]:0);if(nl>arr[j]){arr[j]=nl;push(j);}}}qn=0;};
  if(S.sky&&!G.roof){for(let z=0;z<sz;z++)for(let x=0;x<sx;x++){let l=15;for(let y=sy-1;y>=0;y--){const i=x+sx*(z+sz*y),id=data[i];if(id){if(OPQ[id]){l=0;continue;}if(DIM[id]&&l>0)l--;}sk[i]=l;}}
    for(let y=0,i=0;y<sy;y++)for(let z=0;z<sz;z++)for(let x=0;x<sx;x++,i++){const l=sk[i];if(l<2)continue;const t=l-1;
      if((x>0&&sk[i-1]<t&&!OPQ[data[i-1]])||(x<sx-1&&sk[i+1]<t&&!OPQ[data[i+1]])||(z>0&&sk[i-sx]<t&&!OPQ[data[i-sx]])||(z<sz-1&&sk[i+sx]<t&&!OPQ[data[i+sx]])||(y<sy-1&&sk[i+A]<t&&!OPQ[data[i+A]]))push(i);}
    flood(sk);}
  for(let i=0;i<N;i++){const id=data[i];if(id&&EM[id]){bl[i]=EM[id];push(i);}}flood(bl);return{sk,bl};}

/* ---------------- mesh ---------------- */
class Buf{constructor(){this.n=0;this.ni=0;this.cap=8192;this.p=new Float32Array(this.cap*3);this.u=new Float32Array(this.cap*2);this.c=new Float32Array(this.cap*3);this.i=new Uint32Array(this.cap*1.5);}
  room(){if(this.n+4<=this.cap)return;const g=(a,k)=>{const b=new a.constructor(this.cap*2*k);b.set(a);return b;};this.p=g(this.p,3);this.u=g(this.u,2);this.c=g(this.c,3);this.i=g(this.i,1.5);this.cap*=2;}
  geo(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(this.p.slice(0,this.n*3),3));g.setAttribute('uv',new THREE.BufferAttribute(this.u.slice(0,this.n*2),2));g.setAttribute('color',new THREE.BufferAttribute(this.c.slice(0,this.n*3),3));g.setIndex(new THREE.BufferAttribute(this.i.slice(0,this.ni),1));return g;}}
const AOV=[.45,.62,.8,1],TAN=[[0,2],[0,2],[0,1],[0,1],[1,2],[1,2]];
function meshBuild(G,L,S,atlas){const{sx,sy,sz,data,bk,edge}=G,A=sx*sz,{sk,bl}=L,sh=shader(S),skyOut=S.sky&&!G.roof?15:0,P=bk.length,FULL=new Uint8Array(P),OCC=new Uint8Array(P),OPQ=new Uint8Array(P);
  for(let i=1;i<P;i++){const b=bk[i];if(!b)continue;FULL[i]=b.full?1:0;OCC[i]=b.occl?1:0;OPQ[i]=b.opq?1:0;}
  const LUT=new Float32Array(61*61*3);for(let s=0;s<61;s++)for(let b=0;b<61;b++){const c=sh(s/4,b/4),o=(s*61+b)*3;LUT[o]=c[0];LUT[o+1]=c[1];LUT[o+2]=c[2];}
  const bufs=[new Buf(),new Buf(),new Buf()],TS=atlas.ts,AW=atlas.W,AH=atlas.H,cols=atlas.cols,col=new Float32Array(12),ao=[3,3,3,3],cc=[0,0,0];let quads=0,over=false,aS=0,aB=0,aN=0;
  const idAt=(x,y,z)=>x<0||y<0||z<0||x>=sx||y>=sy||z>=sz?-1:data[x+sx*(z+sz*y)];
  const acc=(x,y,z)=>{if(x<0||y<0||z<0||x>=sx||y>=sy||z>=sz){aS+=skyOut;aN++;return;}const i=x+sx*(z+sz*y);aS+=sk[i];aB+=bl[i];aN++;};
  const lut=(s,b,o,m,t)=>{const k=(Math.round(s*4)*61+Math.round(b*4))*3;col[o]=LUT[k]*m*(t?t[0]:1);col[o+1]=LUT[k+1]*m*(t?t[1]:1);col[o+2]=LUT[k+2]*m*(t?t[2]:1);};
  const put=(B,x,y,z,qp,quv,tile,flip)=>{B.room();const n=B.n,tx=(tile%cols)*TS,ty=Math.floor(tile/cols)*TS,cu=(quv[0]+quv[2]+quv[4]+quv[6])/4,cv=(quv[1]+quv[3]+quv[5]+quv[7])/4,e=.0015;
    for(let i=0;i<4;i++){const o=(n+i)*3,u=quv[i*2],v=quv[i*2+1];B.p[o]=qp[i*3]+x;B.p[o+1]=qp[i*3+1]+y;B.p[o+2]=qp[i*3+2]+z;B.c[o]=col[i*3];B.c[o+1]=col[i*3+1];B.c[o+2]=col[i*3+2];
      B.u[(n+i)*2]=(tx+(u+(u<cu?e:u>cu?-e:0))*TS)/AW;B.u[(n+i)*2+1]=1-(ty+(v+(v<cv?e:v>cv?-e:0))*TS)/AH;}
    const I=B.i,k=B.ni;if(flip){I[k]=n+1;I[k+1]=n+2;I[k+2]=n+3;I[k+3]=n+1;I[k+4]=n+3;I[k+5]=n;}else{I[k]=n;I[k+1]=n+1;I[k+2]=n+2;I[k+3]=n;I[k+4]=n+2;I[k+5]=n+3;}B.n+=4;B.ni+=6;quads++;};
  const wt=atlas.tiles.get('water_still'),lt=atlas.tiles.get('lava_still'),fp=new Float32Array(12),fuv=new Float32Array([0,0,0,1,1,1,1,0]),WT=[.247,.463,.894];
  for(let y=0;y<sy&&!over;y++)for(let z=0;z<sz;z++)for(let x=0;x<sx;x++){const i=x+sx*(z+sz*y),id=data[i];if(!id)continue;const b=bk[id];if(!b)continue;
    if(b.full&&x>0&&y>0&&z>0&&x<sx-1&&y<sy-1&&z<sz-1&&FULL[data[i-1]]&&FULL[data[i+1]]&&FULL[data[i-sx]]&&FULL[data[i+sx]]&&FULL[data[i-A]]&&FULL[data[i+A]])continue;
    if(quads>LIM.quads){over=true;break;}
    if(b.fluid){const up=idAt(x,y+1,z),same=up>0&&bk[up]&&bk[up].fluid===b.fluid,h=same?1:14/16,t=b.fluid===1?wt:lt;
      for(let d=0;d<6;d++){const v=DV[d],nb=idAt(x+v[0],y+v[1],z+v[2]);if(nb===-1){if(edge&&d!==1)continue;}else if(nb>0){const o=bk[nb];if(o&&(o.fluid===b.fluid||o.full))continue;}
        if(d===1&&same)continue;const c=CORN[d]([0,0,0],[1,h,1]);for(let k=0;k<4;k++){fp[k*3]=c[k][0];fp[k*3+1]=c[k][1];fp[k*3+2]=c[k][2];}
        for(let k=0;k<4;k++){if(b.fluid===2){col[k*3]=col[k*3+1]=col[k*3+2]=1;}else lut(Math.max(sk[i],d===1&&up===0&&y<sy-1?sk[i+A]:0),bl[i],k*3,SHADE[d],WT);}
        put(bufs[b.fluid===1?2:0],x,y,z,fp,fuv,t.i,false);}}
    const qs=b.q;for(let qi=0;qi<qs.length;qi++){const q=qs[qi],d=q.dir;
      if(q.cull>=0){const v=DV[q.cull],nb=idAt(x+v[0],y+v[1],z+v[2]);if(nb===-1){if(edge&&q.cull!==1)continue;}else if(nb>0){if(FULL[nb])continue;if(b.shape&&!b.full&&bk[nb]&&bk[nb].key===b.key&&(!b.leaf||!(q.cull&1)))continue;}}
      let flip=false;
      if(q.glow||b.glow){for(let k=0;k<12;k++)col[k]=q.tint?q.tint[k%3]:1;}
      else if(q.ao){const v=DV[d],bx=x+v[0],by=y+v[1],bz=z+v[2],t1=TAN[d][0],t2=TAN[d][1];
        for(let k=0;k<4;k++){const o1=q.p[k*3+t1]?1:-1,o2=q.p[k*3+t2]?1:-1;cc[0]=bx;cc[1]=by;cc[2]=bz;cc[t1]+=o1;const a1=idAt(cc[0],cc[1],cc[2]);const ax=cc[0],ay=cc[1],az=cc[2];cc[t1]-=o1;cc[t2]+=o2;const a2=idAt(cc[0],cc[1],cc[2]),bx2=cc[0],by2=cc[1],bz2=cc[2];cc[t1]+=o1;const a3=idAt(cc[0],cc[1],cc[2]);
          const oa=a1>0&&OPQ[a1],ob=a2>0&&OPQ[a2],oc=a3>0&&OPQ[a3];aS=aB=aN=0;acc(bx,by,bz);if(!oa)acc(ax,ay,az);if(!ob)acc(bx2,by2,bz2);if(!(oa&&ob)&&!oc)acc(cc[0],cc[1],cc[2]);
          const s1=a1>0&&OCC[a1]?1:0,s2=a2>0&&OCC[a2]?1:0,cr=a3>0&&OCC[a3]?1:0;ao[k]=s1&&s2?0:3-(s1+s2+cr);lut(aS/aN,aB/aN,k*3,q.sh*AOV[ao[k]],q.tint);}
        flip=ao[0]+ao[2]<ao[1]+ao[3];}
      else{let s=sk[i],l=bl[i];if(b.opq&&d>=0){const v=DV[d];aS=aB=aN=0;acc(x+v[0],y+v[1],z+v[2]);s=aS;l=aB;}for(let k=0;k<4;k++)lut(s,l,k*3,q.sh,q.tint);}
      put(bufs[q.layer],x,y,z,q.p,q.uv,q.tile,flip);}}
  // sample the texture inside each face even at its anti-aliased edges, so far-away blocks don't pick up their neighbours in the atlas
  const grp=new THREE.Group(),mat=o=>{const m=new THREE.MeshBasicMaterial({map:atlas.t,vertexColors:true,...o});m.onBeforeCompile=(sh,r)=>{if(!r.capabilities.isWebGL2)return;sh.vertexShader=sh.vertexShader.replace('#include <uv_pars_vertex>','#ifdef USE_UV\n centroid varying vec2 vUv;\n uniform mat3 uvTransform;\n#endif');sh.fragmentShader=sh.fragmentShader.replace('#include <uv_pars_fragment>','#ifdef USE_UV\n centroid varying vec2 vUv;\n#endif');};m.customProgramCacheKey=()=>'rbb-centroid';return m;};
  const solid=new THREE.Mesh(bufs[0].geo(),mat({}));grp.add(solid);
  const cut=new THREE.Mesh(bufs[1].geo(),mat({alphaTest:.5,side:THREE.DoubleSide}));cut.renderOrder=.5;grp.add(cut);
  const wm=new THREE.Mesh(bufs[2].geo(),mat({transparent:true,depthWrite:false}));wm.renderOrder=2;grp.add(wm);
  grp.userData={solid,sk,bl,sh,quads,over,lut:LUT};return grp;}

/* ---------------- scene ---------------- */
const TIMES={day:{sky:['#78A7FF','#C2D9FF'],light:[1,1,1],sun:'day',clouds:1,ambient:.04},sunset:{sky:['#3E5FA8','#FF9F63'],fogC:'#E9A27A',light:[1,.83,.7],sun:'set',clouds:1,ambient:.04},night:{sky:['#02040E','#0D1733'],light:[.3,.34,.5],sun:'moon',stars:1,clouds:1,gamma:.6,ambient:.03},
  cave:{bg:'#0A0A0D',ambient:.17,gamma:1},nether:{bg:'#3B0A08',ambient:.3,gamma:.85,nether:1},end:{sky:['#07040C','#1B1029'],fogC:'#160E22',light:[.84,.8,.98],stars:1,ambient:.08}};
const GROUNDS={grass:'minecraft:grass_block[snowy=false]',sand:'minecraft:sand',stone:'minecraft:stone',snow:'minecraft:snow_block'};
const isWorld=b=>(b.meta||{}).kind==='world';
function optsFor(b,bg){const m=b.meta||{},t=m.dim==='nether'?'nether':m.dim==='end'?'end':m.roof?'cave':(TIMES[bg.btime]?bg.btime:'day'),S={...TIMES[t],name:'Your build',lift:3};
  if(isWorld(b)){const R=m.radius||72;S.fog=m.roof?[R*.25,R*.9]:[R*.5,R*.96];}else{const d=b.data,far=Math.max(130,Math.max(d.sx,d.sz)*1.6+90);S.fog=[far*.55,far];}return S;}
const variant=(b,bg)=>isWorld(b)?'w|'+((b.meta||{}).roof?'':bg.btime||'day'):(bg.btime||'day')+'|'+(bg.ground||'grass');
// where the camera starts for a build file: in front of it (south side), looking north
function camFor(b){const d=b.data||b.meta.dims||{sx:16,sy:8,sz:16},dist=Math.max(8,Math.min(70,Math.max(d.sx*.75,d.sy*1.25)+5));return{dist,pitch:Math.round(Math.max(-8,Math.min(30,Math.atan2(d.sy*.45-4.6,dist+d.sz/3)*180/Math.PI)))};}
function gridFor(b,bg){const d=b.data,m=b.meta||{};if(isWorld(b))return{sx:d.sx,sy:d.sy,sz:d.sz,data:d.data,edge:true,roof:!!m.roof,eye:m.eye.slice(),gtop:null};
  const g=bg.ground||'grass',M=g==='none'?2:LIM.pad;let n0=0;for(let i=0;i<d.sx*d.sz;i++)if(d.data[i])n0++;const flush=g!=='none'&&n0>d.sx*d.sz*.5,oy=g==='none'||flush?0:1,sx=d.sx+2*M,sz=d.sz+2*M,sy=d.sy+oy+1,data=new Uint16Array(sx*sy*sz);
  for(let y=0;y<d.sy;y++)for(let z=0;z<d.sz;z++){const s=d.sx*(z+d.sz*y);data.set(d.data.subarray(s,s+d.sx),M+sx*(z+M+sz*(y+oy)));}
  if(g!=='none'){const id=d.pal.indexOf(GROUNDS[g]||GROUNDS.grass);if(id>0)for(let i=0;i<sx*sz;i++)if(!data[i])data[i]=id;}
  const c=camFor(b);return{sx,sy,sz,data,edge:false,roof:false,gtop:g==='none'?null:1,ground:g,eye:[M+d.sx/2-.5,(g==='none'?0:1)+1.62,M+d.sz+c.dist-.5]};}
function sceneFor(G,world,S,atlas){const scene=new THREE.Scene(),fogC=new THREE.Color(S.bg||S.fogC||S.sky[1]),eye=G.eye;scene.background=fogC;scene.fog=new THREE.Fog(fogC,S.fog[0],S.fog[1]);world.position.set(-eye[0]-.5,0,-eye[2]-.5);scene.add(world);
  const follow=new THREE.Group();scene.add(follow);
  if(G.gtop!=null){const t=atlas.tiles.get(G.ground==='grass'?'grass_block_top':G.ground==='snow'?'snow':G.ground),L=world.userData.lut,k=(60*61)*3,tx=new THREE.CanvasTexture(t?t.c:mk(16,16));tx.magFilter=tx.minFilter=THREE.NearestFilter;tx.generateMipmaps=false;tx.wrapS=tx.wrapT=THREE.RepeatWrapping;tx.repeat.set(1600,1600);
    const tint=G.ground==='grass'?[.57,.74,.35]:[1,1,1],pl=new THREE.Mesh(new THREE.PlaneGeometry(1600,1600),new THREE.MeshBasicMaterial({map:tx,color:new THREE.Color(L[k]*tint[0],L[k+1]*tint[1],L[k+2]*tint[2])}));pl.rotation.x=-Math.PI/2;pl.position.set(Math.round(G.sx/2),G.gtop-.02,Math.round(G.sz/2));world.add(pl);}
  if(S.sky){const sg=new THREE.SphereGeometry(600,24,16),top=new THREE.Color(S.sky[0]),hor=new THREE.Color(S.sky[1]),colr=[],pa=sg.attributes.position;for(let i=0;i<pa.count;i++){const t=Math.pow(clamp(pa.getY(i)/600*2.4,0,1),.7),c=hor.clone().lerp(top,t);colr.push(c.r,c.g,c.b);}
    sg.setAttribute('color',new THREE.Float32BufferAttribute(colr,3));const sky=new THREE.Mesh(sg,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,fog:false,depthWrite:false}));sky.renderOrder=-2;follow.add(sky);
    const body=(yaw,el,size,color,glowC)=>{const d=new THREE.Vector3(Math.sin(rad(yaw))*Math.cos(rad(el)),Math.sin(rad(el)),-Math.cos(rad(yaw))*Math.cos(rad(el))).multiplyScalar(500),m=new THREE.Mesh(new THREE.PlaneGeometry(size,size),new THREE.MeshBasicMaterial({color,fog:false,depthWrite:false}));m.position.copy(d);m.lookAt(0,0,0);m.renderOrder=-1;follow.add(m);
      if(glowC){const gl=new THREE.Mesh(new THREE.PlaneGeometry(size*3,size*3),new THREE.MeshBasicMaterial({color:glowC,transparent:true,opacity:.22,fog:false,depthWrite:false}));gl.position.copy(d.clone().multiplyScalar(1.01));gl.lookAt(0,0,0);gl.renderOrder=-1;follow.add(gl);}};
    if(S.sun==='day')body(26,24,46,0xFFF6C8);if(S.sun==='set')body(-8,5,70,0xFFD47A,0xFF9A4A);if(S.sun==='moon')body(-26,28,34,0xE6EAF4);
    if(S.stars){const p=[];for(let i=0;i<500;i++){const a=hash(i,1,77)*Math.PI*2,e=Math.asin(.08+hash(i,2,77)*.92);p.push(Math.cos(e)*Math.cos(a)*560,Math.sin(e)*560,Math.cos(e)*Math.sin(a)*560);}
      const sg2=new THREE.BufferGeometry();sg2.setAttribute('position',new THREE.Float32BufferAttribute(p,3));follow.add(new THREE.Points(sg2,new THREE.PointsMaterial({color:0xffffff,size:2,sizeAttenuation:false,fog:false})));}}
  if(S.clouds){const cells=[];for(let a=-40;a<40;a++)for(let b=-40;b<40;b++)if(n2(a/2.6,b/2.6,40)>.64)cells.push([a,b]);const bg=new THREE.BoxGeometry(12,4,12),cl=[],Lc=S.light;
    [.8,.8,.8,.8,.93,.93,.93,.93,1,1,1,1,.7,.7,.7,.7,.86,.86,.86,.86,.86,.86,.86,.86].forEach(m=>cl.push(Lc[0]*m,Lc[1]*m,Lc[2]*m));bg.setAttribute('color',new THREE.Float32BufferAttribute(cl,3));
    const im=new THREE.InstancedMesh(bg,new THREE.MeshBasicMaterial({vertexColors:true,fog:false}),cells.length),m4=new THREE.Matrix4();cells.forEach(([a,b],i)=>{m4.makeTranslation(a*12,Math.max(eye[1],G.sy)+70,b*12);im.setMatrixAt(i,m4);});im.renderOrder=-1;scene.add(im);}
  return{scene,follow,world};}
function dispose(wd){try{if(wd.act&&wd.act.list)wd.world.remove(wd.act.list);wd.scene.traverse(o=>{if(o.geometry)o.geometry.dispose();const m=o.material;if(m){if(m.map&&m.map!==wd.atlasT)m.map.dispose();m.dispose();}});}catch(e){}}

/* ---------------- a build, ready to draw ---------------- */
async function packBuild(b){const d=b.data,head=new TextEncoder().encode(JSON.stringify({v:1,sx:d.sx,sy:d.sy,sz:d.sz,pal:d.pal})),len=new Uint8Array(4);new DataView(len.buffer).setUint32(0,head.length,true);
  return new Blob([await pipe(new Blob([len,head,new Uint8Array(d.data.buffer,d.data.byteOffset,d.data.byteLength)]),new CompressionStream('gzip'))],{type:'application/octet-stream'});}
async function unpackBuild(blob){const u8=await inflate(new Uint8Array(await blob.arrayBuffer()),'gzip'),n=new DataView(u8.buffer,u8.byteOffset).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(u8.subarray(4,4+n)));
  return{sx:h.sx,sy:h.sy,sz:h.sz,pal:h.pal,data:new Uint16Array(u8.slice(4+n,4+n+h.sx*h.sy*h.sz*2).buffer)};}
async function prepare(b,bg){const vk=variant(b,bg);await loadData();if(!b.data)b.data=await unpackBuild(b.blob);const d=b.data;for(const k in GROUNDS)if(d.pal.indexOf(GROUNDS[k])<0)d.pal.push(GROUNDS[k]);
  if(!b.bk||b.bkData!==DATA){const bk=d.pal.map((s,i)=>i?bakeState(s):null),names=new Set(['water_still','lava_still','grass_block_top','sand','stone','snow']);for(const B of bk)if(B)for(const q of B.q)names.add(q.tex);
    const atlas=await atlasFor(names);for(const B of bk)if(B)finishState(B,atlas.tiles);b.bk=bk;b.atlas=atlas;b.bkData=DATA;}
  await sleep(20);const G=gridFor(b,bg);G.bk=b.bk;const S=optsFor(b,bg),L=lightBuild(G,S);await sleep(0);const world=meshBuild(G,L,S,b.atlas),sc=sceneFor(G,world,S,b.atlas),bk=b.bk,{sx,sy,sz,data}=G;
  const w={SX:sx,SY:sy,SZ:sz,g:data,get(x,y,z){if(y<0||y>=sy)return 0;if(x<0||z<0||x>=sx||z>=sz)return G.gtop!=null&&y===G.gtop-1?3:0;const B=bk[data[x+sx*(z+sz*y)]];return!B?0:B.stand?3:B.fluid?5:0;},
    top(x,y,z){if(x<0||y<0||z<0||x>=sx||y>=sy||z>=sz)return 1;const B=bk[data[x+sx*(z+sz*y)]];return B&&B.stand?B.top:1;}};
  const eye=G.eye.slice();if(isWorld(b))eye[1]-=3;const old=b.wd,wd={...sc,eye,eye0:G.eye,w,S,key:'build|'+b.id,vk,atlasT:b.atlas.t,over:world.userData.over,quads:world.userData.quads};b.wd=wd;if(old)dispose(old);
  b.used=Date.now();const live=[...RBB.builds.values()].filter(o=>o.wd).sort((p,q)=>q.used-p.used);for(const o of live.slice(2)){dispose(o.wd);o.wd=null;o.bk=null;o.atlas=null;if(o.blob)o.data=null;}
  if(wd.over)say('That’s a very big build, so some of it is left out.');return wd;}
function note(w,h,t){const c=mk(w,h),x=c.getContext('2d');x.fillStyle='#EEEEEA';x.fillRect(0,0,w,h);x.fillStyle='#8A8A84';x.font='500 '+Math.max(11,Math.round(h/26))+'px Inter,system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(t,w/2,h/2);return c;}
function refresh(){try{BGC.clear();render();if(tab==='bg')buildPanel();}catch(e){}}
function drawBuild(V,r0,bg,w,h){const b=RBB.builds.get(bg.build);if(!b)return note(w,h,'This build isn’t on this computer');if(!window.THREE||!MCI.ok)return note(w,h,'Load Minecraft to see your build');
  const vk=variant(b,bg);if(!b.wd||b.wd.vk!==vk){if(b.busy!==vk&&b.failed!==vk){b.busy=vk;prepare(b,bg).then(()=>{b.busy=null;b.err=null;refresh();},e=>{console.warn('build failed',e);b.busy=null;b.failed=vk;b.err='Couldn’t build that: '+(e&&e.message||'something went wrong');refresh();});}
    if(!b.wd)return note(w,h,b.err||'Building your world…');}
  const wd=b.wd,key='build|'+(bg.seed||1),e=wd.eye0;b.used=Date.now();V.worlds[key]=wd;wd.world.position.set(-(e[0]+(bg.mx||0))-.5,0,-(e[2]+(bg.mz||0))-.5);
  const snap=()=>{let ch=false;for(const L of V.actorsFor||[]){const p=L.wpos;if(!p||L.wkey!==wd.key)continue;const yi=Math.ceil(p[1]-1e-4),ny=yi-1+wd.w.top(Math.floor(p[0]),yi-1,Math.floor(p[2]));if(Math.abs(ny-p[1])>1e-3){L.wpos=[p[0],+ny.toFixed(3),p[2]];ch=true;}}return ch;};
  snap();let c=null;try{c=r0.call(V,'build',bg,w,h);}finally{delete V.worlds[key];}
  if(snap())setTimeout(refresh,0);
  if(c&&!b.thumb&&w>=300){const t=mk(384,216);t.getContext('2d').drawImage(c,0,0,384,216);b.thumb=t;if(b.thumbDone)b.thumbDone();setTimeout(()=>{try{if(tab==='bg')buildPanel();scheduleSave();}catch(e){}},0);}
  return c;}

/* ---------------- import ---------------- */
const isBuildFile=f=>/\.(litematic|schem|schematic|nbt|mca)$/i.test(f.name)||/^level\.dat$/i.test(f.name);
function adopt(b){const id='b'+rid();const B={id,name:b.name,meta:{...b.meta,count:b.count,dims:{sx:b.sx,sy:b.sy,sz:b.sz}},data:{sx:b.sx,sy:b.sy,sz:b.sz,pal:b.pal,data:b.data},used:Date.now()};RBB.builds.set(id,B);B.ready=new Promise(r=>{B.thumbDone=r;});return B;}
function useBuild(B,fresh){const m=B.meta||{},w=isWorld(B),c=w?null:camFor(B);state.bg={...state.bg,kind:'build',build:B.id,yaw:w?m.yaw||0:0,pitch:w?m.pitch??-4:c.pitch,lift:undefined,fov:undefined,mx:0,mz:0,btime:fresh?undefined:state.bg.btime,ground:fresh?undefined:state.bg.ground};
  render();try{tab='bg';[...$('#tabs').children].forEach(x=>x.classList.toggle('on',x.dataset.t==='bg'));buildPanel();}catch(e){}}
RBB.importFiles=async function(files){files=[...files];if(!files.length)return;if(typeof DecompressionStream==='undefined'||typeof CompressionStream==='undefined'){say('This browser is too old to read builds. Try the latest Chrome, Edge, Safari or Firefox.');return;}
  const world=files.some(f=>/\.mca$/i.test(f.name)||/^level\.dat$/i.test(f.name));let last=null;
  try{if(world){say('Reading your world…');await sleep(30);const b=await readWorld(files,RBB.area);const B=adopt(b);B.blob=await packBuild(B);last=B;}
    else for(const f of files.filter(isBuildFile)){say('Reading '+f.name+'…');await sleep(30);const b=await readBuildFile(f);const B=adopt(b);B.blob=await packBuild(B);last=B;}
    if(!last){say('Pick a .litematic, .schem, .schematic or .nbt file, or a world folder.');return;}
    useBuild(last,true);const m=last.meta;say(isWorld(last)?`${last.name}: loaded ${RBB.area} blocks around ${m.dim==='overworld'?'you':'you in the '+(m.dim==='nether'?'Nether':'End')}`:`${last.name}: ${m.count.toLocaleString()} blocks`+(m.cut?` (too big, so only the middle ${LIM.xz} blocks are used)`:''));
  }catch(e){console.warn('import failed',e);say(e&&e.message&&/[.!?]$/.test(e.message)?e.message:'That file couldn’t be read. Is it a Minecraft build or world?');}};
let inFile=null,inDir=null;
function pickFiles(dir){if(!inFile){inFile=el('input',{type:'file',multiple:true,accept:'.litematic,.schem,.schematic,.nbt,.dat,.mca'});inDir=el('input',{type:'file'});inDir.webkitdirectory=true;inDir.setAttribute('webkitdirectory','');
    for(const i of[inFile,inDir]){i.style.display='none';i.onchange=()=>{const f=[...i.files];i.value='';RBB.importFiles(f);};document.body.append(i);}}(dir?inDir:inFile).click();}

/* ---------------- saved with the project (like uploaded images) ---------------- */
RBB.assets=function(A){for(const[id,b]of RBB.builds)if(b.blob)A.set('build:'+id,async()=>{if(!b.thumb&&b.ready)await Promise.race([b.ready,sleep(2500)]);let thumb=(b.meta||{}).thumb||null;try{if(b.thumb)thumb=b.thumb.toDataURL('image/jpeg',.8);}catch(e){}return{kind:'build',id,name:b.name,meta:{...b.meta,thumb},blob:b.blob};});};
RBB.loadAsset=function(a){if(!a||a.kind!=='build')return false;if(!RBB.builds.has(a.id))RBB.builds.set(a.id,{id:a.id,name:a.name,meta:a.meta||{},blob:a.blob,used:0});return true;};

/* ---------------- Background tab ---------------- */
function thumbOf(b){const t=mk(384,216),x=t.getContext('2d');if(b.thumb){x.drawImage(b.thumb,0,0);return t;}x.drawImage(note(384,216,b.name||'Build'),0,0);const u=(b.meta||{}).thumb;if(u){const im=new Image();im.onload=()=>x.drawImage(im,0,0,384,216);im.src=u;}return t;}
RBB.panel=function(P,kind){const cur=kind==='build'?RBB.builds.get(state.bg.build):null,B=(k,v)=>{state.bg={...state.bg,[k]:v};},list=[...RBB.builds.values()];
  const sizeOf=b=>{const d=(b.meta||{}).dims;return isWorld(b)?'world':d?`${d.sx}×${d.sy}×${d.sz}`:'';};
  P.append(el('h2',{},'Your builds'),list.length?el('div',{class:'thumbs w'},...list.map(b=>tileEl({tip:b.name+' · '+sizeOf(b),on:cur===b,onclick:()=>useBuild(b,true),
      del:()=>{if(b.wd)dispose(b.wd);RBB.builds.delete(b.id);for(let i=0;i<state.bgs.length;i++)if(state.bgs[i].kind==='build'&&state.bgs[i].build===b.id)state.bgs[i]={...state.bgs[i],kind:'plains',build:undefined};render();buildPanel();}},thumbOf(b)))):null,
    el('div',{class:'list',style:'margin-top:10px'},el('button',{onclick:()=>pickFiles(false)},'Import a build or world',el('small',{},'.litematic .schem .nbt')),el('button',{onclick:()=>pickFiles(true)},'Pick a world folder',el('small',{},'Java saves'))),
    el('p',{class:'note'},'Stand your characters inside your own build. Works with Litematica and WorldEdit files, structure files, and Java worlds (1.13 or newer): for a world, it loads the area around where you last stood. Nothing is uploaded.'),
    el('div',{class:'acts',style:'margin-top:8px'},el('span',{class:'note',style:'margin:0'},'World area'),...[[48,'Small'],[72,'Normal'],[104,'Big']].map(([r,n])=>el('button',{class:'link'+(RBB.area===r?' go':''),title:r+' blocks each way',onclick:()=>{RBB.area=r;buildPanel();}},n))));
  if(!cur)return;const w=isWorld(cur),m=cur.meta||{},wd=cur.wd,walk=(f,s)=>{const a=rad(state.bg.yaw||0),lim=w?(m.radius||72)-4:160;B('mx',clamp((state.bg.mx||0)+(Math.sin(a)*f+Math.cos(a)*s)*2,-lim,lim));B('mz',clamp((state.bg.mz||0)+(-Math.cos(a)*f+Math.sin(a)*s)*2,-lim,lim));render();};
  const pad=el('span',{class:'seg'},...[['←','Step left',0,-1],['↑','Step forward',1,0],['↓','Step back',-1,0],['→','Step right',0,1]].map(([t,tip,f,s])=>el('button',{title:tip,onclick:()=>walk(f,s)},t)));
  const kids=[row('Walk',pad)];
  if(!(w&&(m.roof||m.dim!=='overworld')))kids.push(row('Time',seg([['day','Day'],['sunset','Sunset'],['night','Night']],()=>state.bg.btime||'day',v=>B('btime',v))));
  if(!w)kids.push(row('Ground',seg([['grass','Grass'],['sand','Sand'],['stone','Stone'],['snow','Snow'],['none','None']],()=>state.bg.ground||'grass',v=>B('ground',v))));
  kids.push(el('div',{class:'acts'},el('button',{class:'link',onclick:()=>useBuild(cur,false)},'Back to the start')));
  const d=m.dims,info=w?`About ${m.radius||72} blocks each way around where you stood.`:d?`${d.sx} wide, ${d.sy} tall, ${d.sz} deep · ${(m.count||0).toLocaleString()} blocks.`+(m.cut?` It was too big, so only the middle ${LIM.xz} blocks are used.`:''):'';
  kids.push(el('p',{class:'note'},info+(wd&&wd.over?' Some of it is left out to keep things fast.':'')));
  if(DATA&&!DATA.have)kids.push(el('p',{class:'note'},'Some blocks are shown as plain shapes. Pick your Minecraft game file again to load every block.'),el('div',{class:'acts',style:'margin-top:6px'},el('button',{class:'link',onclick:()=>$('#fJar').click()},'Pick the .jar')));
  P.append(sec('Build',kids));};

/* ---------------- plug into the editor ---------------- */
RBB.install=function(){if(RBB.on)return;RBB.on=true;const hide=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:false,configurable:true,writable:true});
  hide(SCENES,'build',{name:'Your build',sky:TIMES.day.sky,fog:[60,150],light:[1,1,1],sun:'day',lift:3});
  hide(BG,'build',{name:'Your build',draw(x,bg,w,h){const c=VOX.render('build',bg,Math.max(16,Math.round(w)),Math.max(9,Math.round(h)));if(c)x.drawImage(c,0,0,W,H);}});
  const r0=VOX.render;VOX.render=function(kind,bg,w,h){return kind==='build'?drawBuild(this,r0,bg,w,h):r0.call(this,kind,bg,w,h);};
  if(typeof window.handleFiles==='function'){const h0=window.handleFiles;window.handleFiles=async function(files){const f=[...files];if(f.some(isBuildFile))return RBB.importFiles(f);return h0(files);};}};
RBB._t={prepare,camFor,texture,atlasFor,LIM};
})();
