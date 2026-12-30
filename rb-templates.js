/* Canvas formats and starter templates. Templates are plain project data; the editor sizes characters
   and objects from fitH/fitW the first time it opens them. */
const RB_FORMATS={thumb:{name:'YouTube thumbnail',w:1280,h:720,note:'1280 × 720'},shorts:{name:'Shorts, Reels and TikTok',w:1080,h:1920,note:'1080 × 1920'},square:{name:'Instagram post',w:1080,h:1080,note:'1080 × 1080'},portrait:{name:'Instagram portrait',w:1080,h:1350,note:'1080 × 1350'},pfp:{name:'Profile picture',w:1080,h:1080,note:'1080 × 1080'},keyart:{name:'Key art',w:1920,h:1080,note:'1920 × 1080'}};
const RB_TEMPLATES=(()=>{
  const id=()=>Math.random().toString(36).slice(2,9);
  const S={classic:{font:'Impact',fill:'#FFFFFF',stroke:'#000000',sw:10,depth:0,shadow:true,grad:false},yellow:{font:'Luckiest Guy',fill:'#FFE14D',stroke:'#000000',sw:12,depth:8,shadow:true,grad:false},
    pixel:{font:'__pixel',fill:'#FFFFFF',stroke:'#1B1B1B',sw:6,depth:6,shadow:true,grad:false},gold:{font:'Lilita One',fill:'#FFF2A8',fill2:'#F5A300',stroke:'#3A2200',sw:10,depth:0,shadow:true,grad:true},
    danger:{font:'Bangers',fill:'#FF3B30',stroke:'#FFFFFF',sw:10,depth:0,shadow:true,grad:false}};
  const P={stand:{},wave:{rar:150,ras:5,hy:12,hr:-6},shocked:{rar:155,lar:155,ras:12,las:12,ht:8},cheer:{rar:165,lar:165,ras:-8,las:-8,ht:18,lls:12,rls:-6},think:{ras:118,rar:-28,ht:-12,hr:10,hy:-8,lar:8},fight:{ras:75,las:55,rar:-18,lar:-14,rls:18,lls:-18,lean:8},point:{ras:88,rar:-4,hy:18},run:{ras:-55,las:65,rls:50,lls:-45,lean:14,ht:12}};
  const base={rot:0,op:1};
  const T=(text,st,x,y,size,o={})=>({id:id(),...base,type:'text',text,fill2:'#F5A300',upper:true,...S[st],size,x,y,...o});
  const C=(skin,pose,x,y,h,o={})=>({id:id(),...base,type:'char',skin,slim:skin==='mc:alex',pose:{...P[pose]},vy:-24,vp:6,s:1,fitH:h,x,y,ow:8,oc:'#FFFFFF',shadow:true,flip:false,...o});
  const O=(ref,x,y,h,o={})=>({id:id(),...base,type:'obj',ref,yaw:ref.startsWith('c:')?45:0,pitch:ref.startsWith('c:')?30:0,roll:0,s:1,fitH:h,x,y,ow:ref.startsWith('i:')?8:0,oc:'#FFFFFF',shadow:true,flip:false,...o});
  const M=(mob,x,y,h,o={})=>({id:id(),...base,type:'mob',mob,ref:'mob:'+mob,mo:{},mp:{},vy:-24,vp:6,s:1,fitH:h,x,y,ow:0,oc:'#FFFFFF',shadow:false,flip:false,...o});
  const I=(img,x,y,w,o={})=>({id:id(),...base,type:'img',img,s:1,fitW:w,x,y,ow:0,oc:'#FFFFFF',shadow:false,flip:false,...o});
  const bg=(kind,o={})=>({kind,c1:'#FFD23F',c2:'#FF7A1A',img:null,...o});
  const one={n:1,cx:[.5],cy:.5,slant:0,lw:10,lc:'#FFFFFF'};
  return[
    {id:'manhunt',name:'Manhunt',desc:'One speedrunner, four hunters on the chase.',format:'thumb',make:()=>({bgs:[bg('sunset',{yaw:200,pitch:-2})],split:one,fx:{warm:.28,con:.2,sat:.12,vig:.42,bloom:.15},
      layers:[C('mc:makena','run',1080,500,300,{armor:'iron',hold:'i:netherite_sword',flip:true,tag:'Hunter'}),C('mc:sunny','run',960,490,330,{armor:'chainmail',hold:'i:bow',holdV:2,flip:true,tag:'Hunter'}),
        C('mc:kai','run',840,480,360,{armor:'iron',hold:'i:diamond_sword',flip:true,tag:'Hunter'}),C('mc:efe','run',1190,505,270,{armor:'gold',hold:'i:diamond_axe',flip:true,tag:'Hunter'}),
        C('mc:steve','run',330,470,580,{hold:'i:diamond_pickaxe',tag:'Speedrunner',lt:{rim:.9,rimc:'#FFB15C'}}),
        T('SPEEDRUNNER\nVS 4 HUNTERS','classic',900,140,92,{fill:'#FFE14D',sw:11})]})},
    {id:'army',name:'Army',desc:'One prisoner surrounded by enchanted purple knights.',format:'thumb',make:()=>({bgs:[bg('forest',{yaw:30})],split:one,fx:{ptype:'swirls',pamt:.6,vig:.38,con:.12,sat:.08},
      layers:[...[[470,520,360,false],[820,520,360,true]].map(([x,y,h,f])=>C('mc:steve','fight',x,y,h,{armor:'leather',dye:'#7B3FD6',armorG:true,hold:'i:netherite_sword',holdG:true,flip:f})),
        C('rb:prisoner','shocked',640,480,470,{ow:10}),...[[260,500,430,false],[1020,500,430,true]].map(([x,y,h,f])=>C('mc:steve','fight',x,y,h,{armor:'leather',dye:'#7B3FD6',armorG:true,hold:'i:netherite_sword',holdG:true,flip:f}))]})},
    {id:'day100',name:'Day 100',desc:'A survival milestone at night, with a health bar.',format:'thumb',make:()=>({bgs:[bg('night')],split:one,fx:{vig:.35},
      layers:[C('mc:noor','think',880,470,520,{armor:'iron',flip:true,lt:{rim:.7,rimc:'#9EC9FF'}}),T('DAY 100','gold',380,250,170),I('h:bar',380,400,480)]})},
    {id:'nether',name:'Nether challenge',desc:'Netherite armour, a rim light and big red text.',format:'thumb',make:()=>({bgs:[bg('nether')],split:one,fx:{vig:.35},
      layers:[C('mc:alex','fight',360,470,520,{armor:'netherite',hold:'i:netherite_sword',lt:{rim:.8,rimc:'#FF7A3A'}}),O('i:netherite_ingot',930,540,170,{yaw:-25,pitch:10}),T('NETHER\nONLY','danger',900,240,150)]})},
    {id:'cave',name:'Rare find',desc:'A torch-lit cave, an ore block and the Minecraft font.',format:'thumb',make:()=>({bgs:[bg('cave')],split:one,fx:{vig:.45,glow:.35,gx:.72,gy:.7,gcol:'#9EF3FF'},
      layers:[C('mc:kai','shocked',360,470,520,{hold:'i:diamond_pickaxe',lt:{bri:1.3,col:'#FFD9A0'}}),O('c:ds_diamond',920,520,260,{yaw:30}),T('1 IN A\nMILLION','pixel',900,220,120)]})},
    {id:'versus',name:'Noob vs Pro',desc:'Two worlds, a VS badge, rim lights and crit sparks.',format:'thumb',make:()=>({bgs:[bg('plains',{yaw:20}),bg('nether')],split:{...one,n:2,cx:[.5],slant:10,lw:14},fx:{tone:.5,tsh:'#1E5C78',thi:'#FFB15A',con:.22,sat:.15,vig:.42,bloom:.18,sharp:.35,ptype:'crits',pamt:.35,psize:1},
      layers:[C('mc:steve','shocked',300,500,520,{alt:'builder',hold:'i:wooden_shovel',rim:1,rimc:'#BFE6FF',rima:40}),C('mc:kai','fight',980,500,540,{alt:'miner',flip:true,armor:'netherite',armorG:true,hold:'i:netherite_sword',holdG:true,rim:1.3,rimc:'#FF8A3A',rima:140,eyes:1.2,eyec:'#FF3A2A'}),
        I('a:impact',640,380,360,{op:.95}),I('a:vs',640,370,250,{rot:-6}),T('NOOB','classic',300,110,120,{fill:'#BFE6FF'}),T('PRO','classic',980,110,130,{fill:'#FFD23F'})]})},
    {id:'rich',name:'I got rich',desc:'Gold armour, a light burst, cash and confetti.',format:'thumb',make:()=>({bgs:[bg('sunset',{yaw:160})],split:one,fx:{tone:.4,tsh:'#2A1E5C',thi:'#FFC46B',con:.25,sat:.2,vig:.45,bloom:.32,sharp:.35,ptype:'confetti',pamt:.45,psize:1.2},
      layers:[I('a:rays',380,380,820,{op:.9}),C('mc:efe','cheer',380,500,560,{alt:'red',armor:'gold',armorG:true,helmet:false,rim:1.1,rimc:'#FFE7A0',rima:90}),I('a:money',930,560,330,{rot:-8,shadow:true}),I('a:trophy',1130,470,190,{rot:10,shadow:true}),
        T('I GOT\nRICH','gold',930,230,150,{depth:6})]})},
    {id:'record',name:'World record',desc:'Speed lines, a timer and a runner caught mid-sprint.',format:'thumb',make:()=>({bgs:[bg('plains',{yaw:300})],split:one,fx:{sat:.4,con:.24,sharp:.45,bloom:.12,bgdim:.2,vig:.3},
      layers:[I('a:speed',640,360,1280,{op:.7}),C('mc:sunny','run',430,480,560,{alt:'frost',hold:'i:diamond_pickaxe',rim:1.2,rimc:'#FFFFFF',rima:20}),I('a:timer',1010,470,230,{rot:12,shadow:true}),
        T('WORLD\nRECORD','yellow',960,190,130),T('0:59','pixel',1010,650,90,{fill:'#FF3B30'})]})},
    {id:'night3am',name:'3 AM',desc:'A night world, green toning, grain and a shape in the fog.',format:'thumb',make:()=>({bgs:[bg('night',{yaw:90})],split:one,fx:{tone:.5,tsh:'#0E2A1E',thi:'#C8FFD0',bri:-.08,con:.3,sat:-.4,vig:.72,grain:.3,haze:.35,hazec:'#9FB8A8',hy:.6,ptype:'souls',pamt:.25},
      layers:[M('enderman',1020,440,420,{op:.9,glow:34,glowc:'#C9A0FF',vy:-12,flip:true}),C('mc:noor','shocked',420,500,560,{alt:'builder',rim:1.2,rimc:'#9CFFB4',rima:30}),
        T("DON'T PLAY\nAT 3 AM",'danger',940,150,96,{stroke:'#000000',fill:'#FF2A2A'})]})},
    {id:'secret',name:'Secret base',desc:'A cave, a magnifier, a hand-drawn circle and haze.',format:'thumb',make:()=>({bgs:[bg('cave',{yaw:40})],split:one,fx:{con:.2,sat:.15,vig:.5,glow:.4,gx:.7,gy:.62,gcol:'#9EF3FF',haze:.2,hazec:'#7FB8FF',sharp:.3},
      layers:[C('mc:alex','think',340,490,560,{alt:'miner',slim:true,rim:1,rimc:'#9EF3FF',rima:20}),O('c:diamond_block',900,500,200,{yaw:30}),I('a:scribble',900,500,420),I('a:search',1110,380,200,{rot:-15,shadow:true}),
        T('SECRET\nBASE?!','classic',900,150,120,{fill:'#FFE14D'})]})},
    {id:'blizzard',name:'Blizzard',desc:'A close-up hero, glowing eyes, snow and a cold-and-fire grade.',format:'thumb',make:()=>({bgs:[bg('night',{yaw:40,pitch:4})],split:one,fx:{dof:9,tone:.55,tsh:'#123A66',thi:'#FFB060',con:.25,sat:.15,vig:.55,bloom:.28,sharp:.35,ptype:'snow',pamt:.85,haze:.3,hazec:'#9CC8FF'},
      layers:[C('mc:kai','stand',450,600,880,{pose:{ras:38,rar:-6,las:-12,lar:6,ht:-8,hy:-14,hr:4},alt:'frost',vy:-22,vp:2,fov:34,armor:'diamond',helmet:false,hold:'i:netherite_sword',holdG:true,eyes:.85,eyec:'#7DF9FF',lt:{ang:-55,el:25,bri:1.05,col:'#FFC890',rim:.9,rimc:'#7FD0FF'},rim:.9,rimw:.6,rimc:'#9FDFFF',rima:30,ow:0,shadow:false}),
        T('SURVIVE\nTHE STORM','classic',990,230,118,{fill:'#E8F6FF',stroke:'#0B2340',sw:12,glow:24,glowc:'#7FD0FF'})]})},
    {id:'boss',name:'Final boss',desc:'Netherite, red glowing eyes, embers and a blurred Nether.',format:'thumb',make:()=>({bgs:[bg('nether',{yaw:120})],split:one,fx:{dof:10,tone:.4,tsh:'#2A0A10',thi:'#FFB04A',con:.25,sat:.15,vig:.6,bloom:.3,sharp:.35,ptype:'embers',pamt:.8,bgdim:.2},
      layers:[C('mc:steve','stand',850,600,880,{pose:{ras:30,rar:-8,las:-10,lar:6,ht:-10,hy:-12,hr:-4},alt:'miner',vy:-22,vp:2,fov:34,flip:true,armor:'netherite',armorG:true,helmet:false,hold:'i:diamond_axe',holdG:true,eyes:1.1,eyec:'#FF2A2A',lt:{ang:55,el:20,bri:1,col:'#FFA070',rim:.9,rimc:'#FF5A2A'},rim:.9,rimw:.6,rimc:'#FFB060',rima:150,ow:0,shadow:false}),
        T('FINAL\nBOSS','gold',330,250,170,{depth:8,glow:30,glowc:'#FF6A2A'})]})},
    {id:'which',name:'Which one?',desc:'Three worlds side by side for a choice video.',format:'thumb',make:()=>({bgs:[bg('plains'),bg('nether'),bg('end')],split:{...one,n:3,cx:[1/3,2/3],slant:8,lw:12},fx:{con:.1},
      layers:[T('WHICH ONE?','yellow',640,600,120)]})},
    {id:'pfp',name:'Profile picture',desc:'Your character big and bold on a burst.',format:'pfp',make:()=>({bgs:[bg('burst',{c1:'#2AD4F2',c2:'#1565C0',rays:14})],split:one,fx:{vig:.25},
      layers:[C('mc:steve','wave',560,620,980,{ow:14,vp:4})]})},
    {id:'keyart',name:'Key art',desc:'A wide hero image for a skin pack or add-on.',format:'keyart',make:()=>({bgs:[bg('sunset')],split:one,fx:{bloom:.35,ptype:'rays',pamt:.5,gx:.5,gy:.15,warm:.15},
      layers:[C('mc:efe','cheer',640,680,700,{armor:'gold'}),C('mc:zuri','point',1300,690,680,{flip:true}),T('SKIN PACK','gold',960,190,190)]})},
  ];})();
