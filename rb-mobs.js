/* Renderblender: mobs, elytra and the hurt tint.
   Box models written by hand to match the game's entity models (sizes, pivots, texture offsets).
   No Mojang art in here: the textures come from the player's own game file (keys 'e:<name>' and 'elytra',
   listed by tools/extract.py in rb-manifest.js), or from the free Pixel Perfection textures (rb-default-pack.js),
   which have every mob and villager outfit (the warden and most villager outfits are Renderblender's own, painted by
   tools/defaultpack.py); options whose texture is missing are hidden.

   Loaded BEFORE the editor's inline script; the editor calls RBMOBS.install() once, right before boot().
   install() hooks the editor from the outside so app.html stays almost untouched:
     wraps   drawable, charDrawable, charOpts, gearUp, drawLayer, overlay, buildPanel, buildProps, preview,
             applyProject, T.apply, VOX.placeActors
     listens pointerdown/move/up + drop on window (capture) for the orange part dots and drag-in
   A mob layer: {type:'mob', mob:'zombie', ref:'mob:zombie', mo:{options}, mp:{part:[x,y,z] degrees}, vy, vp, s, x, y,
                 armor/trim/hold/off... (same fields as a character), hurt, tag, inWorld/wpos/wscale (same as a character)} */
window.RBMOBS=(function(){
'use strict';
const bx=(u,v,x,y,z,w,h,d,inf,mir)=>({u,v,x,y,z,w,h,d,inf:inf||0,mir:!!mir});

/* ---------- models (Minecraft model space: y down, 24 = the ground, -z = front; rotations in editor degrees) ---------- */
// a two-legged, two-armed body. o: head/body/ra/la/rl/ll box lists, hk = extra parts on the head
function hum(o){const top=o.top||0,hip=o.hip??top+12,lx=o.lx??1.9,armL=o.armL||12,legL=o.legL||12,ax=o.ax??1,legY=o.legY??hip,ov=o.ov||{},O=k=>ov[k]?{ov:ov[k]}:undefined,ar=o.armRot?[o.armRot,0,0]:undefined;
  return[{n:'upper',label:'Body',p:[0,hip,0],q:1,k:[
      {n:'body',p:[0,top-hip,0],b:o.body,o:O('body')},
      {n:'head',label:'Head',p:[0,(o.headY??top)-hip,0],b:o.head,o:O('head'),k:o.hk,j:{tip:[0,o.faceY??-4,-4.5],aim:[0,o.faceY??-4,-20],ax:'yx'}},
      {n:'right_arm',label:'Right arm',p:[-5,top+2-hip,0],b:o.ra,o:O('ra'),r:ar,j:{tip:[-ax,armL-2,0],ax:'xz'}},
      {n:'left_arm',label:'Left arm',p:[5,top+2-hip,0],b:o.la,o:O('la'),r:ar,j:{tip:[ax,armL-2,0],ax:'xz'}}]},
    {n:'right_leg',label:'Right leg',p:[-lx,legY,0],b:o.rl,o:O('rl'),j:{tip:[0,legL,0],ax:'xz'}},
    {n:'left_leg',label:'Left leg',p:[lx,legY,0],b:o.ll,o:O('ll'),j:{tip:[0,legL,0],ax:'xz'}}];}
// the game's standard humanoid boxes (zombie, armour-shaped overlays)
const std=(inf=0)=>({head:[bx(0,0,-4,-8,-4,8,8,8,inf),bx(32,0,-4,-8,-4,8,8,8,inf+.5)],body:[bx(16,16,-4,0,-2,8,12,4,inf)],ra:[bx(40,16,-3,-2,-2,4,12,4,inf)],la:[bx(40,16,-1,-2,-2,4,12,4,inf,1)],rl:[bx(0,16,-2,0,-2,4,12,4,inf)],ll:[bx(0,16,-2,0,-2,4,12,4,inf,1)]});
const thin=()=>({head:[bx(0,0,-4,-8,-4,8,8,8),bx(32,0,-4,-8,-4,8,8,8,.5)],body:[bx(16,16,-4,0,-2,8,12,4)],ra:[bx(40,16,-1,-2,-1,2,12,2)],la:[bx(40,16,-1,-2,-1,2,12,2,0,1)],rl:[bx(0,16,-1,0,-1,2,12,2)],ll:[bx(0,16,-1,0,-1,2,12,2,0,1)],lx:2,ax:0});
const zombie=()=>hum({...std(),armRot:-90});
const skeleton=ov=>hum({...thin(),ov:ov?std(.25):null});
const piglin=()=>hum({head:[bx(0,0,-5,-8,-4,10,8,8),bx(31,1,-2,-4,-5,4,4,1),bx(2,4,2,-2,-5,1,2,1),bx(2,0,-3,-2,-5,1,2,1)],
  hk:[{n:'left_ear',p:[4.5,-6,0],r:[0,0,30],b:[bx(51,6,0,0,-2,1,5,4)]},{n:'right_ear',p:[-4.5,-6,0],r:[0,0,-30],b:[bx(39,6,-1,0,-2,1,5,4)]}],
  body:[bx(16,16,-4,0,-2,8,12,4),bx(16,32,-4,0,-2,8,12,4,.25)],ra:[bx(40,16,-3,-2,-2,4,12,4),bx(40,32,-3,-2,-2,4,12,4,.25)],la:[bx(32,48,-1,-2,-2,4,12,4),bx(48,48,-1,-2,-2,4,12,4,.25)],
  rl:[bx(0,16,-2,0,-2,4,12,4),bx(0,32,-2,0,-2,4,12,4,.25)],ll:[bx(16,48,-2,0,-2,4,12,4),bx(0,48,-2,0,-2,4,12,4,.25)]});
const illager=()=>hum({head:[bx(0,0,-4,-10,-4,8,10,8)],hk:[{n:'nose',p:[0,-2,0],b:[bx(24,0,-1,-1,-6,2,4,2)]}],faceY:-5,
  body:[bx(16,20,-4,0,-3,8,12,6),bx(0,38,-4,0,-3,8,20,6,.5)],ra:[bx(40,46,-3,-2,-2,4,12,4)],la:[bx(40,46,-1,-2,-2,4,12,4,0,1)],rl:[bx(0,22,-2,0,-2,4,12,4)],ll:[bx(0,22,-2,0,-2,4,12,4,0,1)],lx:2});
const leg4=(n,label,x,y,z,b,len,o)=>({n,label,p:[x,y,z],b,o,j:{tip:[0,len,0],ax:'xz'}});
const quad=(hx,hz,fz,y,b,len,o)=>[leg4('right_hind_leg','Back right leg',-hx,y,hz,b,len,o),leg4('left_hind_leg','Back left leg',hx,y,hz,b,len,o),leg4('right_front_leg','Front right leg',-hx,y,fz,b,len,o),leg4('left_front_leg','Front left leg',hx,y,fz,b,len,o)];
const villagerParts=hat=>[
  {n:'head',label:'Head',p:[0,0,0],b:[bx(0,0,-4,-10,-4,8,10,8)],j:{tip:[0,-5,-4.5],aim:[0,-5,-20],ax:'yx'},k:[{n:'nose',p:[0,-2,0],b:[bx(24,0,-1,-1,-6,2,4,2)]},...hat]},
  {n:'body',p:[0,0,0],b:[bx(16,20,-4,0,-3,8,12,6),bx(0,38,-4,0,-3,8,20,6,.5)]},
  {n:'arms',label:'Arms',p:[0,3,-1],r:[-43,0,0],q:1,b:[bx(44,22,-8,-2,-2,4,8,4),bx(44,22,4,-2,-2,4,8,4,0,1),bx(40,38,-4,2,-2,8,4,4)]},
  leg4('right_leg','Right leg',-2,12,0,[bx(0,22,-2,0,-2,4,12,4)],12),leg4('left_leg','Left leg',2,12,0,[bx(0,22,-2,0,-2,4,12,4,0,1)],12)];
const spiderLeg=(n,label,x,z,ry,rz,left)=>({n,label,p:[x,15,z],r:[0,ry,rz],b:[left?bx(18,0,-1,-1,-1,16,2,2,0,1):bx(18,0,-15,-1,-1,16,2,2)],j:{tip:[left?15:-15,0,0],ax:'zy'}});
const spider=()=>[{n:'head',label:'Head',p:[0,15,-3],b:[bx(32,4,-4,-4,-8,8,8,8)],j:{tip:[0,0,-8.5],aim:[0,0,-24],ax:'yx'}},{n:'neck',p:[0,15,0],b:[bx(0,0,-3,-3,-3,6,6,6)]},{n:'abdomen',label:'Back end',p:[0,15,9],q:1,b:[bx(0,12,-5,-4,-6,10,8,12)]},
  spiderLeg('right_hind_leg','Right leg 4',-4,2,-45,45),spiderLeg('left_hind_leg','Left leg 4',4,2,45,-45,1),spiderLeg('right_middle_hind_leg','Right leg 3',-4,1,-22.5,33.3),spiderLeg('left_middle_hind_leg','Left leg 3',4,1,22.5,-33.3,1),
  spiderLeg('right_middle_front_leg','Right leg 2',-4,0,22.5,33.3),spiderLeg('left_middle_front_leg','Left leg 2',4,0,-22.5,-33.3,1),spiderLeg('right_front_leg','Right leg 1',-4,-1,45,45),spiderLeg('left_front_leg','Left leg 1',4,-1,-45,-45,1)];
const blazeRods=()=>{const o=[];for(let i=0;i<12;i++){const ring=i>>2,a=[0,Math.PI/4,.4712][ring]+(i&3)*Math.PI/2,r=[9,7,5][ring],y=[-2,2,11][ring]+Math.cos(i*(ring===2?.75:.5));o.push({n:'rod'+i,p:[Math.cos(a)*r,y,Math.sin(a)*r],b:[bx(0,16,0,0,0,2,8,2)]});}return o;};
const DYES=[['#E6E6E6','White'],['#9D9D97','Light grey'],['#474F52','Grey'],['#1D1D21','Black'],['#835432','Brown'],['#B02E26','Red'],['#F9801D','Orange'],['#FED83D','Yellow'],['#80C71F','Lime'],['#5E7C16','Green'],['#169C9C','Cyan'],['#3AB3DA','Light blue'],['#3C44AA','Blue'],['#8932B8','Purple'],['#C74EBD','Magenta'],['#F38BAA','Pink']];
const cap=s=>s[0].toUpperCase()+s.slice(1);
const BIOMES=['plains','desert','jungle','savanna','snow','swamp','taiga'],JOBS=['armorer','butcher','cartographer','cleric','farmer','fisherman','fletcher','leatherworker','librarian','mason','nitwit','shepherd','toolsmith','weaponsmith'];
const HG={armor:1,hold:1};
const DEFS={
  zombie:{name:'Zombie',tex:'e:zombie',hum:1,gear:HG,parts:zombie()},
  husk:{name:'Husk',tex:'e:husk',hum:1,gear:HG,s:1.0625,parts:zombie()},
  drowned:{name:'Drowned',tex:'e:drowned',hum:1,gear:HG,parts:zombie(),same:[{tex:'e:drowned_outer',inf:.25}]},
  skeleton:{name:'Skeleton',tex:'e:skeleton',th:32,hum:1,gear:HG,hold:'i:bow',parts:skeleton()},
  stray:{name:'Stray',tex:'e:stray',th:32,hum:1,gear:HG,hold:'i:bow',parts:skeleton(1),layers:{ov:{tex:'e:stray_overlay'}}},
  bogged:{name:'Bogged',tex:'e:bogged',th:32,hum:1,gear:HG,hold:'i:bow',parts:skeleton(1),layers:{ov:{tex:'e:bogged_overlay'}}},
  wither_skeleton:{name:'Wither skeleton',tex:'e:wither_skeleton',th:32,hum:1,gear:HG,hold:'i:stone_sword',s:1.2,parts:skeleton()},
  creeper:{name:'Creeper',tex:'e:creeper',th:32,parts:[{n:'head',label:'Head',p:[0,6,0],b:[bx(0,0,-4,-8,-4,8,8,8)],j:{tip:[0,-4,-4.5],aim:[0,-4,-20],ax:'yx'}},{n:'body',p:[0,6,0],b:[bx(16,16,-4,0,-2,8,12,4)]},...quad(2,4,-4,18,[bx(0,16,-2,0,-2,4,6,4)],6)]},
  enderman:{name:'Enderman',tex:'e:enderman',th:32,hum:1,same:[{tex:'e:enderman_eyes',glow:1,only:['head']}],
    parts:hum({top:-14,hip:-2,headY:-13,legY:-6,lx:2,ax:0,armL:30,legL:30,head:[bx(0,0,-4,-8,-4,8,8,8)],hk:[{n:'jaw',p:[0,-1,0],b:[bx(0,16,-4,-8,-4,8,8,8,-.5)]}],body:[bx(32,16,-4,0,-2,8,12,4)],
      ra:[bx(56,0,-1,-2,-1,2,30,2)],la:[bx(56,0,-1,-2,-1,2,30,2,0,1)],rl:[bx(56,0,-1,0,-1,2,30,2)],ll:[bx(56,0,-1,0,-1,2,30,2,0,1)]})},
  spider:{name:'Spider',tex:'e:spider',th:32,parts:spider(),same:[{tex:'e:spider_eyes',glow:1}]},
  cave_spider:{name:'Cave spider',tex:'e:cave_spider',th:32,s:.7,parts:spider(),same:[{tex:'e:spider_eyes',glow:1}]},
  pig:{name:'Pig',tex:'e:pig',parts:[{n:'head',label:'Head',p:[0,12,-6],b:[bx(0,0,-4,-4,-8,8,8,8),bx(16,16,-2,0,-9,4,3,1)],j:{tip:[0,0,-9],aim:[0,0,-24],ax:'yx'}},{n:'body',p:[0,11,2],r:[90,0,0],b:[bx(28,8,-5,-10,-7,10,16,8)]},...quad(3,7,-5,18,[bx(0,16,-2,0,-2,4,6,4)],6)]},
  cow:{name:'Cow',tex:'e:cow',parts:[{n:'head',label:'Head',p:[0,4,-8],b:[bx(0,0,-4,-4,-6,8,8,6),{...bx(1,33,-3,1,-7,6,3,1),min:64},bx(22,0,-5,-5,-5,1,3,1),bx(22,0,4,-5,-5,1,3,1)],j:{tip:[0,0,-7],aim:[0,0,-24],ax:'yx'}},
    {n:'body',p:[0,5,2],r:[90,0,0],b:[bx(18,4,-6,-10,-7,12,18,10),bx(52,0,-2,2,-8,4,6,1)]},...quad(4,7,-6,12,[bx(0,16,-2,0,-2,4,12,4)],12)]},
  sheep:{name:'Sheep',tex:'e:sheep',th:32,layers:{wool:{tex:'e:sheep_wool',tint:mo=>mo.wc||'#E6E6E6',on:mo=>mo.wool!==false}},
    opts:[{k:'wool',t:'check',label:'Wool',def:true},{k:'wc',t:'dye',label:'Wool colour',def:'#E6E6E6'}],
    parts:[{n:'head',label:'Head',p:[0,6,-8],b:[bx(0,0,-3,-4,-6,6,6,8)],o:{wool:[bx(0,0,-3,-4,-4,6,6,6,.6)]},j:{tip:[0,-1,-6.5],aim:[0,-1,-24],ax:'yx'}},
      {n:'body',p:[0,5,2],r:[90,0,0],b:[bx(28,8,-4,-10,-7,8,16,6)],o:{wool:[bx(28,8,-4,-10,-7,8,16,6,1.75)]}},...quad(3,7,-5,12,[bx(0,16,-2,0,-2,4,12,4)],12,{wool:[bx(0,16,-2,0,-2,4,6,4,.5)]})]},
  chicken:{name:'Chicken',tex:'e:chicken',th:32,parts:[{n:'head',label:'Head',p:[0,15,-4],b:[bx(0,0,-2,-6,-2,4,6,3),bx(14,0,-2,-4,-4,4,2,2),bx(14,4,-1,-2,-3,2,2,2)],j:{tip:[0,-3,-4.5],aim:[0,-3,-20],ax:'yx'}},
    {n:'body',p:[0,16,0],r:[90,0,0],b:[bx(0,9,-3,-4,-3,6,8,6)]},leg4('right_leg','Right leg',-2,19,1,[bx(26,0,-1,0,-3,3,5,3)],5),leg4('left_leg','Left leg',1,19,1,[bx(26,0,-1,0,-3,3,5,3)],5),
    {n:'right_wing',label:'Right wing',p:[-4,13,0],b:[bx(24,13,0,0,-3,1,4,6)],j:{tip:[.5,4,0],ax:'zx'}},{n:'left_wing',label:'Left wing',p:[4,13,0],b:[bx(24,13,-1,0,-3,1,4,6)],j:{tip:[-.5,4,0],ax:'zx'}}]},
  wolf:{name:'Wolf',tex:mo=>mo.v==='tame'?'e:wolf_tame':mo.v==='angry'?'e:wolf_angry':'e:wolf',th:32,same:[{tex:'e:wolf_collar',tint:mo=>mo.cc||'#B02E26',on:mo=>mo.v==='tame'}],
    opts:[{k:'v',t:'select',label:'Mood',def:'wild',vals:[['wild','Wild'],['tame','Tame'],['angry','Angry']]},{k:'cc',t:'dye',label:'Collar',def:'#B02E26',when:mo=>mo.v==='tame'}],
    parts:[{n:'head',label:'Head',p:[-1,13.5,-7],b:[bx(0,0,-2,-3,-2,6,6,4),bx(16,14,-2,-5,0,2,2,1),bx(16,14,2,-5,0,2,2,1),bx(0,10,-.5,0,-5,3,3,4)],j:{tip:[1,1,-5.5],aim:[1,1,-24],ax:'yx'}},
      {n:'body',p:[0,14,2],r:[90,0,0],b:[bx(18,14,-3,-2,-3,6,9,6)]},{n:'mane',p:[-1,14,-3],r:[90,0,0],b:[bx(21,0,-3,-3,-3,8,6,7)]},
      leg4('right_hind_leg','Back right leg',-2.5,16,7,[bx(0,18,0,0,-1,2,8,2)],8),leg4('left_hind_leg','Back left leg',.5,16,7,[bx(0,18,0,0,-1,2,8,2)],8),leg4('right_front_leg','Front right leg',-2.5,16,-4,[bx(0,18,0,0,-1,2,8,2)],8),leg4('left_front_leg','Front left leg',.5,16,-4,[bx(0,18,0,0,-1,2,8,2)],8),
      {n:'tail',label:'Tail',p:[-1,12,8],r:[36,0,0],b:[bx(9,18,0,0,-1,2,8,2)],j:{tip:[1,8,0],ax:'xz'}}]},
  villager:{name:'Villager',tex:mo=>['e:villager','e:vt:'+(mo.biome||'plains'),mo.job&&mo.job!=='none'?'e:vp:'+mo.job:null],
    opts:[{k:'biome',t:'select',label:'Biome',def:'plains',vals:BIOMES.map(b=>[b,cap(b)]),need:v=>'e:vt:'+v},{k:'job',t:'select',label:'Job',def:'none',vals:[['none','None'],...JOBS.map(b=>[b,cap(b)])],need:v=>v==='none'?null:'e:vp:'+v}],
    parts:villagerParts([{n:'hat',p:[0,0,0],b:[bx(32,0,-4,-10,-4,8,10,8,.51)],k:[{n:'hat_rim',p:[0,0,0],r:[-90,0,0],b:[bx(30,47,-8,-8,-6,16,16,1)]}]}])},
  witch:{name:'Witch',tex:'e:witch',th:128,parts:villagerParts([{n:'mole',p:[0,-2,0],b:[bx(0,0,0,3,-6.75,1,1,1,-.25)]},
    {n:'hat',p:[-5,-10.03,-5],b:[bx(0,64,0,0,0,10,2,10)],k:[{n:'hat2',p:[1.75,-4,2],r:[-3,0,-1.5],b:[bx(0,76,0,0,0,7,4,7)],k:[{n:'hat3',p:[1.75,-4,2],r:[-6,0,-3],b:[bx(0,87,0,0,0,4,4,4)],k:[{n:'hat4',p:[1.75,-2,2],r:[-12,0,-6],b:[bx(0,95,0,0,0,1,2,1,.25)]}]}]}]}])},
  iron_golem:{name:'Iron golem',tex:'e:iron_golem',tw:128,th:128,parts:[{n:'head',label:'Head',p:[0,-7,-2],b:[bx(0,0,-4,-12,-5.5,8,10,8),bx(24,0,-1,-5,-7.5,2,4,2)],j:{tip:[0,-7,-6],aim:[0,-7,-24],ax:'yx'}},
    {n:'body',p:[0,-7,0],b:[bx(0,40,-9,-2,-6,18,12,11),bx(0,70,-4.5,10,-3,9,5,6,.5)]},
    {n:'right_arm',label:'Right arm',p:[-11,-7,0],b:[bx(60,21,-2,-2.5,-3,4,30,6)],j:{tip:[0,27,0],ax:'xz'}},{n:'left_arm',label:'Left arm',p:[11,-7,0],b:[bx(60,58,-2,-2.5,-3,4,30,6)],j:{tip:[0,27,0],ax:'xz'}},
    leg4('right_leg','Right leg',-4,11,0,[bx(37,0,-3.5,-3,-3,6,16,5)],13),leg4('left_leg','Left leg',5,11,0,[bx(60,0,-3.5,-3,-3,6,16,5,0,1)],13)]},
  piglin:{name:'Piglin',tex:'e:piglin',hum:1,gear:HG,hold:'i:golden_sword',parts:piglin()},
  piglin_brute:{name:'Piglin brute',tex:'e:piglin_brute',hum:1,gear:HG,hold:'i:golden_axe',parts:piglin()},
  zombified_piglin:{name:'Zombified piglin',tex:'e:zombified_piglin',hum:1,gear:HG,hold:'i:golden_sword',parts:piglin()},
  pillager:{name:'Pillager',tex:'e:pillager',hum:1,gear:{hold:1},hold:'i:crossbow_standby',parts:illager()},
  vindicator:{name:'Vindicator',tex:'e:vindicator',hum:1,gear:{hold:1},hold:'i:iron_axe',parts:illager()},
  evoker:{name:'Evoker',tex:'e:evoker',hum:1,gear:{hold:1},parts:illager()},
  blaze:{name:'Blaze',tex:'e:blaze',th:32,parts:[{n:'head',label:'Head',p:[0,0,0],b:[bx(0,0,-4,-4,-4,8,8,8)],j:{tip:[0,0,-4.5],aim:[0,0,-20],ax:'yx'}},...blazeRods()]},
  slime:{name:'Slime',tex:'e:slime',th:32,layers:{gel:{tex:'e:slime',trans:1}},scale:mo=>+(mo.size||2),opts:[{k:'size',t:'select',label:'Size',def:'2',vals:[['1','Small'],['2','Medium'],['4','Big']]}],
    parts:[{n:'cube',p:[0,24,0],b:[bx(0,16,-3,-7,-3,6,6,6),bx(32,0,-3.25,-6,-3.5,2,2,2),bx(32,4,1.25,-6,-3.5,2,2,2),bx(32,8,0,-3,-3.5,1,1,1)],o:{gel:[bx(0,0,-4,-8,-4,8,8,8)]}}]},
  warden:{name:'Warden',tex:'e:warden',tw:128,th:128,same:[{tex:'e:warden_glow',glow:1}],parts:[
    {n:'body',label:'Body',p:[0,3,0],q:1,b:[bx(0,0,-9,-13,-4,18,21,11)],k:[
      {n:'right_ribcage',p:[-7,-2,-4],b:[bx(90,11,-2,-11,-.1,9,21,0)]},{n:'left_ribcage',p:[7,-2,-4],b:[bx(90,11,-7,-11,-.1,9,21,0,0,1)]},
      {n:'head',label:'Head',p:[0,-13,0],b:[bx(0,32,-8,-16,-5,16,16,10)],j:{tip:[0,-8,-5.5],aim:[0,-8,-28],ax:'yx'},k:[{n:'right_tendril',p:[-8,-12,0],b:[bx(52,32,-16,-13,0,16,16,0)]},{n:'left_tendril',p:[8,-12,0],b:[bx(58,0,0,-13,0,16,16,0)]}]},
      {n:'right_arm',label:'Right arm',p:[-13,-13,1],b:[bx(44,50,-4,0,-4,8,28,8)],j:{tip:[0,27,0],ax:'xz'}},{n:'left_arm',label:'Left arm',p:[13,-13,1],b:[bx(0,58,-4,0,-4,8,28,8)],j:{tip:[0,27,0],ax:'xz'}}]},
    leg4('right_leg','Right leg',-5.9,11,0,[bx(76,48,-3.1,0,-3,6,13,6)],13),leg4('left_leg','Left leg',5.9,11,0,[bx(76,76,-2.9,0,-3,6,13,6)],13)]},
};
const ORDER=['zombie','husk','drowned','skeleton','stray','bogged','wither_skeleton','creeper','enderman','spider','cave_spider','pig','cow','sheep','chicken','wolf','villager','iron_golem','piglin','piglin_brute','zombified_piglin','pillager','vindicator','evoker','witch','blaze','slime','warden'];
// per kind: the parts you can turn, with their default rotation
for(const k in DEFS){const d=DEFS[k],P=d.posable=[];(function walk(a){for(const p of a||[]){if(p.n&&(p.j||p.q))P.push({n:p.n,label:p.label||cap(p.n.replace(/_/g,' ')),r0:p.r||[0,0,0]});walk(p.k);}})(d.parts);}
const firstKey=(t,mo)=>{const k=typeof t==='function'?t(mo||{}):t;return Array.isArray(k)?k[0]:k;};
const ready=k=>!!(window.THREE&&DEFS[k]&&MCI.ok&&MCI.tex[firstKey(DEFS[k].tex)]);

/* ---------- textures + geometry ---------- */
const TEX=new Map();
function getTex(layer,mo){let ks=typeof layer.tex==='function'?layer.tex(mo):layer.tex;ks=(Array.isArray(ks)?ks:[ks]).filter(k=>k&&MCI.tex[k]);if(!ks.length)return null;const tint=layer.tint?layer.tint(mo):'',key=ks.join('+')+'|'+tint;let t=TEX.get(key);if(t)return t;
  let c=imgCanvas(MCI.tex[ks[0]]);const x=c.getContext('2d');x.imageSmoothingEnabled=false;for(const k of ks.slice(1))x.drawImage(MCI.tex[k],0,0,c.width,c.height);if(tint)c=tintC(c,tint);t=nearestTex(c);TEX.set(key,t);return t;}
// a box with the game's box-UV layout (same face order T.uvBox uses), with mirror
function boxGeo(b,inf,tw,th){const{u,v,w,h,d}=b,g=new THREE.BoxGeometry(w+inf*2,h+inf*2,d+inf*2),a=g.attributes.uv,R=[[u+d+w,v+d,d,h],[u,v+d,d,h],[u+d,v,w,d],[u+d+w,v,w,d],[u+d,v+d,w,h],[u+d+w+d,v+d,w,h]];if(b.mir){const t=R[0];R[0]=R[1];R[1]=t;}
  // pulled in a hair (E texels): with antialiasing an edge pixel samples just outside its face, and on a see-through
  // layer that lands on the neighbouring face's texels and draws a hairline around the box
  const E=.06;R.forEach(([x,y,rw,rh],i)=>{const ex=Math.min(E,rw/4),ey=Math.min(E,rh/4);let u0=(x+ex)/tw,u1=(x+rw-ex)/tw;const v0=1-(y+ey)/th,v1=1-(y+rh-ey)/th;if(b.mir){const t=u0;u0=u1;u1=t;}a.setXY(i*4,u0,v0);a.setXY(i*4+1,u1,v0);a.setXY(i*4+2,u0,v1);a.setXY(i*4+3,u1,v1);});a.needsUpdate=true;
  // flat boxes (fins, tendrils): drop the zero-width faces, they only draw as stray hairlines
  const W3=w+inf*2,H3=h+inf*2,D3=d+inf*2,flat=[D3*H3,D3*H3,W3*D3,W3*D3,W3*H3,W3*H3];if(flat.some(s=>!s)){const ix=g.index.array,keep=[];for(let f=0;f<6;f++)if(flat[f])for(let k=0;k<6;k++)keep.push(ix[f*6+k]);g.setIndex(keep);}
  return g;}
const d2r=Math.PI/180,setRot=(g,r)=>g.rotation.set(r[0]*d2r,r[1]*d2r,r[2]*d2r);

/* ---------- rig: shaped like the player rig where the editor needs it (root, tagPt, tagRef, arm, hold, off) ---------- */
function build(kind){const def=DEFS[kind],tw=def.tw||64,R={isMob:1,kind,root:new THREE.Group(),model:new THREE.Group(),parts:{},joints:[],mats:{},lm:{},arm:[],L:null,sc:1};R.root.add(R.model);
  const layers=R.layers={base:{tex:def.tex},...(def.layers||{})};(def.same||[]).forEach((s,i)=>layers['same'+i]=s);const TH={};
  for(const[id,ly]of Object.entries(layers)){const im=MCI.tex[firstKey(ly.tex)];TH[id]=im?tw*im.height/im.width:(def.th||64);R.lm[id]=[];
    R.mats[id]=ly.glow?new THREE.MeshBasicMaterial({alphaTest:.5,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}):ly.trans?new THREE.MeshLambertMaterial({transparent:true,depthWrite:false}):new THREE.MeshLambertMaterial({alphaTest:.5,side:THREE.DoubleSide});}   // the game draws mobs without culling: see-through texels show the far side
  const mesh=(b,id,g)=>{if(b.min&&TH[id]<b.min)return;const ly=layers[id],m=new THREE.Mesh(boxGeo(b,b.inf+(ly.inf||0),tw,TH[id]),R.mats[id]);m.position.set(b.x+b.w/2,-(b.y+b.h/2),-(b.z+b.d/2));if(ly.trans)m.renderOrder=2;g.add(m);R.lm[id].push(m);};
  const v3=(o,t)=>{const p=new THREE.Object3D();p.position.set(t[0],-t[1],-t[2]);o.add(p);return p;};
  (function mkParts(list,parent,top){for(const pd of list){const g=new THREE.Group();g.position.set(pd.p[0],top?24-pd.p[1]:-pd.p[1],-pd.p[2]);g.rotation.order=def.hum?'XYZ':'ZYX';g.userData.r0=pd.r||[0,0,0];setRot(g,g.userData.r0);parent.add(g);R.parts[pd.n]=g;
      for(const b of pd.b||[]){mesh(b,'base',g);(def.same||[]).forEach((s,i)=>{if(!s.only||s.only.includes(pd.n))mesh(b,'same'+i,g);});}
      for(const[id,bs]of Object.entries(pd.o||{}))if(layers[id])for(const b of bs)mesh(b,id,g);
      if(pd.j){const tip=v3(g,pd.j.tip);R.joints.push({n:pd.n,tip,aim:pd.j.aim?v3(g,pd.j.aim):tip,ax:pd.j.ax});}
      if(pd.k)mkParts(pd.k,g,false);}})(def.parts,R.model,true);
  // armour + hands, so the editor's own gearUp() works on it
  const P=R.parts,lam=()=>new THREE.MeshLambertMaterial({alphaTest:.5,side:THREE.DoubleSide}),M=R.M={base:{},over:{},armA:lam(),armL:lam()},G=def.gear||{};
  if(G.armor&&P.head&&P.body&&P.right_arm&&P.right_leg){const ax=def.parts[0].k[2].j.tip[0]?1:0,ap=(par,part,x,y,w,h,d,u,v,inf,mat)=>{const m=new THREE.Mesh(T.uvBox(new THREE.BoxGeometry(w+inf*2,h+inf*2,d+inf*2),u,v,w,h,d,64,32),mat);m.position.set(x,y,0);m.visible=false;m.userData.part=part;par.add(m);R.arm.push(m);return m;};
    R.helm=ap(P.head,'helmet',0,4,8,8,8,0,0,1,M.armA);ap(P.body,'chest',0,-6,8,12,4,16,16,1,M.armA);ap(P.right_arm,'chest',-ax,-4,4,12,4,40,16,1,M.armA);ap(P.left_arm,'chest',ax,-4,4,12,4,40,16,1,M.armA);
    ap(P.body,'legs',0,-6,8,12,4,16,16,.5,M.armL);ap(P.right_leg,'legs',0,-6,4,12,4,0,16,.5,M.armL);ap(P.left_leg,'legs',0,-6,4,12,4,0,16,.5,M.armL);ap(P.right_leg,'boots',0,-6,4,12,4,0,16,1,M.armA);ap(P.left_leg,'boots',0,-6,4,12,4,0,16,1,M.armA);}
  const hand=(part,sx)=>{const h=new THREE.Object3D();if(G.hold&&part){const a=new THREE.Object3D(),j=R.joints.find(q=>q.tip.parent===part);a.position.set(j?j.tip.position.x:sx,j?j.tip.position.y+10:0,0);part.add(a);a.add(h);}return h;};
  R.hold=hand(P.right_arm,-1);R.off=hand(P.left_arm,1);
  const dummy=new THREE.Group();R.upper=P.upper||dummy;R.head=P.head||dummy;R.ra=P.right_arm||dummy;R.la=P.left_arm||dummy;R.rl=P.right_leg||dummy;R.ll=P.left_leg||dummy;R.tips={};
  R.root.updateMatrixWorld(true);const bb=new THREE.Box3().setFromObject(R.model);R.bb=bb;R.tagPt=new THREE.Object3D();R.tagRef=new THREE.Object3D();R.root.add(R.tagPt,R.tagRef);return R;}
function pose(R,L){const def=DEFS[R.kind],mo=(L&&L.mo)||{},mp=(L&&L.mp)||{};
  for(const[id,ly]of Object.entries(R.layers)){const t=getTex(ly,mo),on=!!t&&(!ly.on||ly.on(mo)),m=R.mats[id];if(t&&m.map!==t){m.map=t;m.needsUpdate=true;}for(const o of R.lm[id])o.visible=on;}
  const sc=(def.s||1)*(def.scale?def.scale(mo):1);R.sc=sc;R.model.scale.setScalar(sc);R.tagPt.position.y=R.bb.max.y*sc+4.8;R.tagRef.position.y=R.tagPt.position.y-8;
  for(const p of def.posable)setRot(R.parts[p.n],mp[p.n]||p.r0);}
const lambertMats=R=>Object.values(R.mats).filter(m=>m.isMeshLambertMaterial);
const hurtMat=(m,on)=>{if(!m||!m.emissive)return;m.emissive.setRGB(on?.3:0,0,0);m.color.setScalar(on?.7:1);};

/* ---------- elytra (players) ---------- */
function elytra(R,o){let E=R._ely;if(!o.ely||!MCI.tex.elytra||!R.upper){if(E)E.g.visible=false;return;}
  if(!E){const mat=new THREE.MeshLambertMaterial({map:nearestTex(imgCanvas(MCI.tex.elytra)),alphaTest:.5,side:THREE.DoubleSide}),g=new THREE.Group(),wing=(sx,mir)=>{const p=new THREE.Group();p.rotation.order='ZYX';p.position.set(5*sx,12,-2);const m=new THREE.Mesh(boxGeo(bx(22,0,0,0,0,10,20,2,0,mir),1,64,32),mat);m.position.set(-5*sx,-10,-1);p.add(m);g.add(p);return{p,m};};
    E=R._ely={g,l:wing(1,false),r:wing(-1,true)};if(R.chest){g.position.y=-6;R.chest.add(g);}else R.upper.add(g);}   // bendy rig (rb-posing.js): wings ride the chest, which sits 6 px up the body
  E.g.visible=true;const t=clamp(+o.elyO||0,0,1),xr=rad(15+5*t),zr=rad(15+75*t);E.l.p.rotation.set(xr,0,zr);E.r.p.rotation.set(xr,0,-zr);setGlint(E.l.m,!!o.elyG,'armor');setGlint(E.r.m,!!o.elyG,'armor');}
/* ---------- worn on the head: a carved pumpkin or a mob's head ---------- */
function hat(R,o){let H=R._hat;const def=o.hat&&HATS.find(h=>h[0]===o.hat),im=def&&MCI.tex[def[2]];if(!im||!R.head){if(H)H.g.visible=false;return;}
  if(!H){H=R._hat={g:new THREE.Group(),m:{}};R.head.add(H.g);}H.g.visible=true;for(const k in H.m)H.m[k].visible=k===o.hat;
  if(!H.m[o.hat]){let m;if(o.hat==='carved_pumpkin'){const L1=k=>new THREE.MeshLambertMaterial({map:nearestTex(imgCanvas(MCI.tex[k]||im))}),s=L1('b:pumpkin_side'),t=L1('b:pumpkin_top');m=new THREE.Mesh(new THREE.BoxGeometry(10,10,10),[s,s,t,t,L1('b:carved_pumpkin'),s]);}
    else{const c=imgCanvas(im);m=new THREE.Mesh(boxGeo(bx(0,0,0,0,0,o.hat==='piglin'?10:8,8,8),o.hat==='piglin'?.4:.75,64,c.height*64/c.width),new THREE.MeshLambertMaterial({map:nearestTex(c),alphaTest:.5}));}m.position.y=4;H.m[o.hat]=m;H.g.add(m);}}
/* ---------- capes (players): the player's own cape picture, hung from the shoulders ---------- */
const CTEX=new WeakMap();
function cape(R,o){let C=R._cape;const im=o.cape&&!o.ely&&IMG.get(o.cape);if(!im||!im.c||!R.upper){if(C)C.g.visible=false;return;}
  if(!C){const mat=new THREE.MeshLambertMaterial({alphaTest:.5,side:THREE.DoubleSide}),g=new THREE.Group(),p=new THREE.Group(),m=new THREE.Mesh(boxGeo(bx(0,0,0,0,0,10,16,1),0,64,32),mat);m.rotation.y=Math.PI;m.position.set(0,-8,-.5);p.position.set(0,12,-2);p.add(m);g.add(p);C=R._cape={g,p,mat};if(R.chest){g.position.y=-6;R.chest.add(g);}else R.upper.add(g);}
  let t=CTEX.get(im.c);if(!t)CTEX.set(im.c,t=nearestTex(im.c));if(C.mat.map!==t){C.mat.map=t;C.mat.needsUpdate=true;}
  C.g.visible=true;C.p.position.z=-2-(o.armor?1.05:.05);C.p.rotation.x=rad(6+clamp(+o.capeO||0,0,1)*95);C.p.rotation.z=rad((+o.capeS||0)*18);}
// runs after the editor's gearUp(): wings and the red hurt tint, for 2D and in-world rigs alike
function extras(R,o,M){if(R.isMob){for(const m of lambertMats(R))hurtMat(m,o.hurt);if(R.helm)hat(R,o);return;}elytra(R,o);cape(R,o);hat(R,o);hurtMat(M.base,o.hurt);hurtMat(M.over,o.hurt);}

/* ---------- 2D render (own scene + camera, the character renderer's GL canvas) ---------- */
const V={rigs:{},scene:null,cam:null,lr:null,tmp:null,ver:0,hold:{}},cache=new Map();
function init2D(){T.init();if(V.scene)return;V.scene=new THREE.Scene();V.cam=new THREE.PerspectiveCamera(26,1,1,2000);V.lr=lightRig(V.scene);V.tmp=mk(T.S,T.S);}
const rig2D=k=>V.rigs[k]||(V.rigs[k]=build(k));
function frame(R){const b=R.bb,sc=R.sc,sy=(b.max.y-b.min.y)*sc,sx=(b.max.x-b.min.x)*sc,sz=(b.max.z-b.min.z)*sc,r=Math.max(sy,Math.hypot(sx,sz))/2;return{c:new THREE.Vector3((b.min.x+b.max.x)/2*sc,(b.min.y+b.max.y)/2*sc,(b.min.z+b.max.z)/2*sc),half:Math.max(27.2,r*(DEFS[R.kind].hum?1.3:1.15)+3)};}
function setCam(R,L){const fov=L.fov||26,f=frame(R),y=rad(L.vy||0),pt=rad(L.vp||0),D=f.half/Math.tan(rad(fov/2)),c=V.cam;if(c.fov!==fov){c.fov=fov;c.updateProjectionMatrix();}
  c.position.set(f.c.x+Math.sin(y)*Math.cos(pt)*D,f.c.y+Math.sin(pt)*D,f.c.z+Math.cos(y)*Math.cos(pt)*D);c.lookAt(f.c);c.updateMatrixWorld();return f;}
function setup2D(L){init2D();const R=rig2D(L.mob);R.root.position.set(0,0,0);R.root.rotation.set(0,0,0);R.root.scale.setScalar(1);pose(R,L);setCam(R,L);R.root.updateMatrixWorld(true);return R;}
const proj2D=o=>{const v=new THREE.Vector3();o.getWorldPosition(v);v.project(V.cam);return[(v.x+1)/2*T.S,(1-v.y)/2*T.S];};
function render2D(L){if(!ready(L.mob))return null;const R=setup2D(L),S=T.S,f=frame(R);for(const o of V.scene.children.slice())if(o.isGroup)V.scene.remove(o);V.scene.add(R.root);
  setLights(V.lr,L.lt,rad(L.vy||0));gearUp(R,charOpts(L),R.M,V.hold);T.r.render(V.scene,V.cam);
  const a=f.c.clone().project(V.cam),ax=(a.x+1)/2*S,ay=(1-a.y)/2*S,tx=V.tmp.getContext('2d');tx.clearRect(0,0,S,S);tx.drawImage(T.r.domElement,0,0);const d=tx.getImageData(0,0,S,S).data;let x0=S,y0=S,x1=-1,y1=-1;
  for(let yy=0;yy<S;yy++){const row=yy*S*4;for(let xx=0;xx<S;xx++)if(d[row+xx*4+3]>8){if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(yy<y0)y0=yy;if(yy>y1)y1=yy;}}
  if(x1<0)return null;const c=mk(x1-x0+1,y1-y0+1);c.getContext('2d').drawImage(V.tmp,-x0,-y0);const tg=proj2D(R.tagPt),tr=proj2D(R.tagRef);
  return{c,ox:x0+c.width/2-ax,oy:y0+c.height/2-ay,ax,ay,tx:tg[0],ty:tg[1],tsp:Math.hypot(tg[0]-tr[0],tg[1]-tr[1])/8,ppu:S/2/f.half,v:'m'+(++V.ver)};}
function mobDrawable(L){if(!window.THREE||!DEFS[L.mob])return null;const key=JSON.stringify([L.vy,L.vp,charOpts(L)]),h=cache.get(L.id);if(h&&h.key===key)return h.d;let d=null;try{d=render2D(L);}catch(e){console.warn('mob render failed',e);}cache.set(L.id,{key,d});if(cache.size>200)cache.delete(cache.keys().next().value);return d;}

/* ---------- layers ---------- */
const isMob=L=>!!L&&L.type==='mob';
const canGear=(L,what)=>isMob(L)&&!!(DEFS[L.mob]||{}).gear&&(!what||!!DEFS[L.mob].gear[what]);
function addMob(kind,x,y){if(!ready(kind)){toast('Mobs need your Minecraft textures');return null;}const def=DEFS[kind],L={id:rid(),...base,type:'mob',mob:kind,ref:'mob:'+kind,mo:{},mp:{},vy:-24,vp:6,s:1,x:x??(state.layers.some(l=>(l.type==='char'||l.type==='mob')&&!l.hidden)?freeX():W/2),y:y??H/2,ow:8,oc:'#FFFFFF',shadow:true,flip:false};
  if(def.hold&&MCI.tex[def.hold])L.hold=def.hold;const d=mobDrawable(L);if(d){L.s=(540/32)/d.ppu;const k=Math.min(1,H*.86/(d.c.height*L.s),W*.8/(d.c.width*L.s));L.s*=k;}state.layers.push(L);select(L.id);render();return L;}
// a character pose (the Pose tiles) on a two-legged mob
const fromCharPose=p=>{p={...P0,...p};return{upper:[p.lean,0,0],head:[-p.ht,p.hy,p.hr],right_arm:[-p.ras,0,-p.rar],left_arm:[-p.las,0,p.lar],right_leg:[-p.rls,0,-p.rlr],left_leg:[-p.lls,0,p.llr]};};
function mirrorPose(L){const mp=L.mp||{},o={},sw=n=>n.startsWith('right_')?'left_'+n.slice(6):n.startsWith('left_')?'right_'+n.slice(5):n;for(const p of DEFS[L.mob].posable){const src=mp[sw(p.n)];if(src)o[p.n]=[src[0],-src[1],-src[2]];}L.mp=o;}

/* ---------- part dots (drag to turn one part) ---------- */
function worldEnv(L){const b=WB[L.id],r=WR.get(L.id);if(!b||!r||!b.cam||!r.R.isMob)return null;const v=new THREE.Vector3();return{R:r.R,proj(o){o.getWorldPosition(v);v.project(b.cam);return[(v.x+1)/2*W,(1-v.y)/2*H];}};}
const inWorld=L=>!!(L.inWorld&&WB[L.id]);
function joints(L){if(!ready(L.mob))return[];if(inWorld(L)){const E=worldEnv(L);if(!E)return[];pose(E.R,L);E.R.root.updateMatrixWorld(true);return E.R.joints.map(j=>{const[x,y]=E.proj(j.tip);return{j,x,y};});}
  const d=mobDrawable(L);if(!d)return[];const R=setup2D(L);return R.joints.map(j=>{const[rx,ry]=proj2D(j.tip);return{j,...charToScene(L,d,rx,ry)};});}
const AXI={x:0,y:1,z:2},LIM={x:[-180,180],y:[-90,90],z:[-170,170]};
function solve(L,j,tg){const E=inWorld(L)&&worldEnv(L),R=E?E.R:setup2D(L),PJ=E?E.proj:proj2D,def=DEFS[L.mob],r0=def.posable.find(p=>p.n===j.n).r0,cur=((L.mp=L.mp||{})[j.n]||r0).slice();L.mp[j.n]=cur;
  const err=()=>{setRot(R.parts[j.n],cur);R.root.updateMatrixWorld(true);const[px,py]=PJ(j.aim);return(px-tg[0])**2+(py-tg[1])**2;};let best=err();
  for(const st of[24,12,6,3,1.5])for(let it=0;it<8;it++){let imp=false;for(const a of j.ax){const i=AXI[a],[mn,mx]=LIM[a],old=cur[i];for(const sg of[1,-1]){const nv=clamp(old+sg*st,mn,mx);if(nv===old)continue;cur[i]=nv;const e=err();if(e<best-1e-6){best=e;imp=true;break;}cur[i]=old;}}if(!imp)break;}
  setRot(R.parts[j.n],cur);}
let MD=null;
function pointer(){const on=()=>{const L=sel();return isMob(L)&&!L.locked&&!L.hidden&&state.multi.length<=1?L:null;},near=(L,p)=>joints(L).find(o=>Math.hypot(o.x-p.x,o.y-p.y)<13*kscale());
  addEventListener('pointerdown',e=>{if(e.target!==cv||e.button)return;const L=on();if(!L)return;const p=toScene(e),jh=near(L,p);if(!jh)return;e.stopPropagation();try{cv.setPointerCapture(e.pointerId);}catch(_){}
    if(inWorld(L)){const E=worldEnv(L),a=E.proj(jh.j.aim);MD={L,j:jh.j,w:1,off:[a[0]-p.x,a[1]-p.y]};}else{const d=mobDrawable(L);setup2D(L);const a=proj2D(jh.j.aim),pr=sceneToChar(L,d,p);MD={L,j:jh.j,d,off:[a[0]-pr[0],a[1]-pr[1]]};}render();},true);
  addEventListener('pointermove',e=>{if(MD){e.stopPropagation();const p=toScene(e),L=MD.L;if(MD.w)solve(L,MD.j,[p.x+MD.off[0],p.y+MD.off[1]]);else{const pr=sceneToChar(L,MD.d,p);solve(L,MD.j,[pr[0]+MD.off[0],pr[1]+MD.off[1]]);}render();return;}
    if(e.target!==cv||e.buttons)return;const L=on();if(L&&near(L,toScene(e))){cv.style.cursor='grab';e.stopPropagation();}},true);
  const up=()=>{if(!MD)return;MD=null;buildProps();render();};/* not stopped: the editor's own pointerup still runs (it does nothing without its own drag) */addEventListener('pointerup',up,true);addEventListener('pointercancel',up,true);
  // drag a mob in from the panel; drop an item on a mob that can hold things
  addEventListener('drop',e=>{if(e.target!==cv)return;const raw=e.dataTransfer&&e.dataTransfer.getData('application/x-renderblender');if(!raw)return;let D;try{D=JSON.parse(raw);}catch(_){return;}const p=toScene(e);
    if(D.t==='mob'){e.preventDefault();e.stopPropagation();addMob(D.k,p.x,p.y);return;}
    if(D.t==='asset'&&/^i:/.test(D.id||'')){const top=[...state.layers].reverse().find(l=>!l.hidden&&hit(l,p,0));if(canGear(top,'hold')){e.preventDefault();e.stopPropagation();top.hold=D.id;top.holdV=0;select(top.id);render();}}},true);}
function dots(){const L=sel();if(!isMob(L)||L.locked||L.hidden||state.multi.length>1)return;const k=kscale();vx.save();for(const o of joints(L)){vx.beginPath();vx.arc(o.x,o.y,6.5*k,0,7);vx.fillStyle=MD&&MD.j===o.j?'#21201C':'#BC4C2E';vx.fill();vx.lineWidth=2*k;vx.strokeStyle='#FDFDFC';vx.stroke();}vx.restore();}
function tag2D(x,L){if(!L.tag||inWorld(L))return;const d=mobDrawable(L);if(!d||d.tx==null)return;x.save();x.globalAlpha=L.op;x.translate(L.x,L.y);x.rotate(rad(L.rot));drawNameTag(x,L.tag,(d.tx-d.ax)*L.s*(L.ax||1)*(L.flip?-1:1),(d.ty-d.ay)*L.s*(L.flipV?-1:1),3.2*d.tsp*L.s*(L.tagSize||1));x.restore();}

/* ---------- in the 3D world ---------- */
function prepWorld(L){if(!ready(L.mob))return;let r=WR.get(L.id);if(!r||r.sig!==L.mob){const R=build(L.mob);r={slim:false,sig:L.mob,M:R.M,R,cache:{}};WR.set(L.id,r);}r.R.L=L;}
// the editor lights every actor by where it stands; scale the red tint by that light so it doesn't glow in caves
function hurtWorld(L){const r=WR.get(L.id);if(!r)return;for(const m of(r.R.isMob?lambertMats(r.R):[r.M.base,r.M.over])){if(!m||!m.emissive)continue;if(L.hurt){m.emissive.setRGB(m.color.r*.3,0,0);m.color.multiplyScalar(.7);}else if(!(m.emissiveMap&&L.eyes>0))m.emissive.setRGB(0,0,0);}}

/* ---------- panels ---------- */
const thumbs=new Map(),waiting=new Map();
function thumb(k){const t=mk(96,96),c=thumbs.get(k);if(c){t.getContext('2d').drawImage(c,0,0);return t;}
  if(waiting.has(k)){waiting.get(k).push(t);return t;}waiting.set(k,[t]);
  thumbQ.push(()=>{const L={id:'thumb:'+k,type:'mob',mob:k,mo:{},mp:{},vy:-28,vp:8},def=DEFS[k];if(def.hold&&MCI.tex[def.hold])L.hold=def.hold;let c=mk(96,96);try{const d=render2D(L);if(d)c=thumbOf(d.c,96,96);}catch(e){console.warn(e);}
    thumbs.set(k,c);for(const w of waiting.get(k)||[])w.getContext('2d').drawImage(c,0,0);waiting.delete(k);});runQ();return t;}
function mobPanel(){if(tab!=='char'||!window.THREE)return;const P=$('#panel'),L=sel(),kinds=ORDER.filter(ready),out=[el('h2',{},'Mobs')];
  if(kinds.length)out.push(el('div',{class:'thumbs'},...kinds.map(k=>tileEl({tip:DEFS[k].name,on:isMob(L)&&L.mob===k,drag:{t:'mob',k},onclick:()=>addMob(k)},thumb(k)))),el('p',{class:'note'},'Click or drag a mob onto the canvas. Drag its orange dots to turn the head, arms and legs.'));
  const left=ORDER.filter(k=>!ready(k));if(kinds.length&&window.MC&&MC.isDefault)out.push(el('p',{class:'note'},'These are the free textures. For '+(left.length?'the '+left.map(k=>DEFS[k].name.toLowerCase()).join(', ')+', ':'')+'the real look, ',el('button',{class:'link go',onclick:()=>$('#fJar').click()},'pick your Minecraft .jar'),'.'));
  else if(MCI.ok)out.push(el('p',{class:'note'},window.MC&&MC.isDefault?'The free textures don’t include mobs. Pick your Minecraft game file to add them.':'Your saved Minecraft textures are from before mobs were added. Pick your game file again to get them.'),el('div',{class:'acts',style:'margin-top:8px'},el('button',{class:'link go',onclick:()=>$('#fJar').click()},'Choose your Minecraft .jar')));
  else out.push(el('p',{class:'note'},'Mobs use the textures from your own Minecraft game file. Pick it above.'));
  const ref=[...P.children].find(n=>n.tagName==='H2'&&n.textContent==='Armour')||[...P.children].find(n=>n.tagName==='P'&&/three\.js/.test(n.textContent))||null;for(const n of out)P.insertBefore(n,ref);}
const PARTSEL={};
function optRow(L,o){const mo=L.mo=L.mo||{},get=()=>mo[o.k]??o.def,set=v=>{L.mo={...L.mo,[o.k]:v};};if(o.when&&!o.when(mo))return null;
  if(o.t==='check')return row(o.label,check(get,set));
  const vals=o.t==='dye'?DYES:o.need?o.vals.filter(([v])=>{const k=o.need(v);return !k||MCI.tex[k]||String(get())===String(v);}):o.vals;if(vals.length<2&&o.need)return null;const s=el('select',{},...vals.map(([v,n])=>el('option',{value:v,selected:String(get())===String(v)},n)));s.onchange=()=>{set(s.value);render();buildProps();};return row(o.label,s);}
function mobProps(L){const def=DEFS[L.mob];if(!def)return[];const out=[],G=def.gear||{},up=()=>{render();buildProps();};
  // world
  const on=!!L.inWorld,canW=state.bgs.some((b,i)=>i<state.split.n&&SCENES[b.kind]);
  out.push(sec('World',[row('Stand in the world',check(()=>on,v=>setInWorld(L,v))),on?row('Turn',range(()=>L.vy||0,v=>L.vy=v,-180,180)):null,on?row('Size',range(()=>L.wscale||1,v=>L.wscale=v,.2,8,.01)):null,
    on?row('Brightness',range(()=>(L.lt&&L.lt.bri)||1,v=>L.lt={...LT0,...(L.lt||{}),bri:v},.3,2,.01)):null,on?el('div',{class:'acts'},el('button',{class:'link',onclick:()=>{L.wkey=null;render();}},'Bring into view')):null,
    el('p',{class:'note',style:'margin:2px 0 0'},on?'Drag it to walk across the ground. Corners change size, the top dot turns it, orange dots pose it.':canW?'Puts it inside the 3D scene, standing on the real ground with shadows and the scene’s light.':'Needs a Minecraft world background, like Plains, Cave or Nether.')]));
  // look
  out.push(sec('Mob',[...(def.opts||[]).map(o=>optRow(L,o)),row('Hurt',check(()=>!!L.hurt,v=>L.hurt=v)),
    row('Name tag',(()=>{const i=el('input',{type:'text',value:L.tag||'',placeholder:'Shown above the head',style:'width:100%;border:1px solid var(--line);border-radius:4px;padding:3px 8px;background:#fff'});i.oninput=()=>{L.tag=i.value;render();};i.onchange=()=>buildProps();return i;})()),
    L.tag?row('Tag size',range(()=>L.tagSize||1,v=>L.tagSize=v,.4,3,.01)):null]));
  // pose
  const parts=def.posable;if(parts.length){const cur=parts.find(p=>p.n===PARTSEL[L.id])||parts[0],ps=el('select',{},...parts.map(p=>el('option',{value:p.n,selected:p===cur},p.label)));ps.onchange=()=>{PARTSEL[L.id]=ps.value;buildProps();};
    const g=i=>((L.mp||{})[cur.n]||cur.r0)[i],S=(i,v)=>{const r=((L.mp||{})[cur.n]||cur.r0).slice();r[i]=v;L.mp={...(L.mp||{}),[cur.n]:r};};
    out.push(sec('Pose',[el('p',{class:'note',style:'margin:0 0 6px'},'Drag the orange dots on the mob, or pick a part and use these.'),row('Part',ps),row('Swing',range(()=>g(0),v=>S(0,v),-180,180)),row('Turn',range(()=>g(1),v=>S(1,v),-180,180)),row('Tilt',range(()=>g(2),v=>S(2,v),-180,180)),
      el('div',{class:'acts'},el('button',{class:'link',onclick:()=>{L.mp={};up();}},'Reset pose'),el('button',{class:'link',onclick:()=>{mirrorPose(L);up();}},'Mirror pose'),el('button',{class:'link',onclick:()=>{const mp={...(L.mp||{})};delete mp[cur.n];L.mp=mp;up();}},'Reset this part'))]));}
  // loadout
  if(G.armor||G.hold){const A=G.armor&&MCI.ok&&MC.armor?MC.armor.filter(m=>m!=='turtle_scute'):[],as=el('select',{},el('option',{value:''},'None'),...A.map(m=>el('option',{value:m,selected:L.armor===m},cap(m))));as.onchange=()=>{L.armor=as.value||null;up();};
    out.push(sec('Gear',[G.armor?row('Armour',as):null,
      G.armor&&L.armor?row('Pieces',(()=>{const w=el('span',{class:'seg'});for(const[k,n]of[['helmet','Helmet'],['chest','Chest'],['legs','Legs'],['boots','Boots']]){const pon=(L.armorParts||{})[k]!==false;w.append(el('button',{className:pon?'on':'',title:(pon?'Take off ':'Put on ')+n.toLowerCase(),onclick:()=>{L.armorParts={...(L.armorParts||{}),[k]:!pon};up();}},n));}return w;})()):null,
      G.armor&&L.armor&&MC.trims&&MC.trims.length?row('Trim',(()=>{const s=el('select',{},el('option',{value:''},'None'),...MC.trims.map(t=>el('option',{value:t,selected:L.trim===t},cap(t))));s.onchange=()=>{L.trim=s.value||null;if(L.trim&&!L.trimMat)L.trimMat='gold';up();};return s;})()):null,
      G.armor&&L.armor&&L.trim?row('Trim colour',(()=>{const s=el('select',{},...(MC.trimMats||[]).map(t=>el('option',{value:t,selected:L.trimMat===t},cap(t))));s.onchange=()=>{L.trimMat=s.value;render();};return s;})()):null,
      G.armor&&L.armor==='leather'?row('Dye colour',color(()=>L.dye||'#A06540',v=>L.dye=v)):null,G.armor&&L.armor?row('Enchanted',check(()=>!!L.armorG,v=>L.armorG=v)):null,
      ...(G.hold?[...handRows(L,'hold','Main hand'),...handRows(L,'off','Off hand')]:[]),
      el('p',{class:'note',style:'margin:6px 0 0'},'Pick items in the Character tab, or drag one from Assets onto the mob.'),
      el('div',{class:'acts'},el('button',{class:'link',onclick:()=>{tab='char';[...$('#tabs').children].forEach(x=>x.classList.toggle('on',x.dataset.t==='char'));buildPanel();}},'Change gear'))]));}
  if(!on)out.push(lightSec(L),sec('Camera',[row('Angle',range(()=>L.vy||0,v=>L.vy=v,-180,180)),row('Height',range(()=>L.vp||0,v=>L.vp=v,-30,50)),row('Lens',range(()=>L.fov||26,v=>L.fov=v,10,70))],false));
  return out;}
function props(){const L=sel();if(!L||state.multi.length>1)return;const P=$('#props'),dets=[...P.children].filter(n=>n.tagName==='DETAILS'),named=t=>dets.find(d=>d.firstElementChild&&d.firstElementChild.textContent===t);
  if(isMob(L)){const ref=named('Look')||dets[0]||null;for(const n of mobProps(L))if(n)P.insertBefore(n,ref);return;}
  if(L.type!=='char'||!window.THREE)return;
  // players: wings + hurt
  const rows=[row('Cape',check(()=>!!L.cape,v=>{if(v)capeOn(L);else L.cape=false;})),L.cape?row('Cape lift',range(()=>L.capeO||0,v=>L.capeO=v,0,1,.01)):null,MCI.tex.elytra?row('Elytra',check(()=>!!L.ely,v=>L.ely=v)):null,L.ely&&MCI.tex.elytra?row('Spread',range(()=>L.elyO||0,v=>L.elyO=v,0,1,.01)):null,L.ely&&MCI.tex.elytra?row('Wing glint',check(()=>!!L.elyG,v=>L.elyG=v)):null,row('Hurt',check(()=>!!L.hurt,v=>L.hurt=v))].filter(Boolean),gear=named('Gear');
  if(gear){const acts=[...gear.children].reverse().find(n=>n.classList&&n.classList.contains('acts'));for(const r of rows)gear.insertBefore(r,acts||null);}else P.insertBefore(sec('Wings & damage',rows),named('Look')||null);}

/* ---------- hook the editor ---------- */
let installed=false;
function install(){if(installed||!window.THREE||typeof T==='undefined'||!T.ok)return;installed=true;const G=window;
  for(const k in DEFS)IMG.set('mob:'+k,{name:DEFS[k].name,c:mk(1,1)});          // gives the layer its name in the editor's lists
  const drawable0=G.drawable;G.drawable=function(L){return isMob(L)?mobDrawable(L):drawable0(L);};
  const charDrawable0=G.charDrawable;G.charDrawable=function(L){return isMob(L)?mobDrawable(L):charDrawable0(L);};
  const charOpts0=G.charOpts;G.charOpts=function(L){const o=charOpts0(L);o.ely=L.ely;o.elyO=L.elyO;o.elyG=L.elyG;o.hat=L.hat;o.cape=L.cape?L.capeId:null;o.capeO=L.capeO;o.capeS=L.capeS;o.hurt=L.hurt;if(isMob(L)){const g=(DEFS[L.mob]||{}).gear||{};o.mob=L.mob;o.mo=L.mo;o.mp=L.mp;if(!g.armor){o.armor=null;o.hat=null;}if(!g.hold){o.hold=null;o.off=null;}}return o;};
  const gearUp0=G.gearUp;G.gearUp=function(R,o,M,c){gearUp0(R,o,M,c);try{extras(R,o,M);}catch(e){console.warn(e);}};
  const drawLayer0=G.drawLayer;G.drawLayer=function(x,L){drawLayer0(x,L);if(isMob(L))tag2D(x,L);};
  const overlay0=G.overlay;G.overlay=function(){overlay0();try{dots();}catch(e){console.warn(e);}};
  const buildPanel0=G.buildPanel;G.buildPanel=function(){buildPanel0();try{mobPanel();}catch(e){console.warn(e);}};
  const buildProps0=G.buildProps;G.buildProps=function(){buildProps0();try{props();}catch(e){console.warn(e);}};
  // Character-tab tiles (armour, items, poses) work on a selected mob too; skins don't apply
  const preview0=G.preview;G.preview=function(L,label,fn){if(!isMob(L))return preview0(L,label,fn);const before=L.pose;fn(L);if(L.pose&&L.pose!==before&&DEFS[L.mob].hum)L.mp=fromCharPose(L.pose);delete L.pose;delete L.skin;delete L.slim;if(!canGear(L,'armor'))delete L.armor;render();buildProps();};
  // keep mob layers when a project opens (the editor only knows its own layer types)
  const applyProject0=G.applyProject;G.applyProject=function(P){applyProject0(P);const kept=new Set(state.layers);state.layers=(P.layers||[]).filter(l=>kept.has(l)||(l&&l.id&&l.type==='mob'&&DEFS[l.mob]));};
  const apply0=T.apply;T.apply=function(R,p){if(R&&R.isMob){pose(R,R.L);return;}return apply0.call(this,R,p);};
  const place0=VOX.placeActors;VOX.placeActors=function(wd,acts){if(acts)for(const L of acts)if(isMob(L))prepWorld(L);place0.call(this,wd,acts);if(acts)for(const L of acts)hurtWorld(L);};
  pointer();}
(window.RBRESET=window.RBRESET||[]).push(()=>{TEX.clear();cache.clear();thumbs.clear();V.rigs={};V.hold={};});   // the texture pack changed
return{install,DEFS,ORDER,ready,addMob,canGear,isMob,_:{build,pose,render2D,joints,solve,mobDrawable,mirrorPose,fromCharPose}};
})();
