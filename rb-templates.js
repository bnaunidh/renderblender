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
  const I=(img,x,y,w,o={})=>({id:id(),...base,type:'img',img,s:1,fitW:w,x,y,ow:0,oc:'#FFFFFF',shadow:false,flip:false,...o});
  const bg=(kind,o={})=>({kind,c1:'#FFD23F',c2:'#FF7A1A',img:null,...o});
  const one={n:1,cx:[.5],cy:.5,slant:0,lw:10,lc:'#FFFFFF'};
  return[
    {id:'manhunt',name:'Manhunt',desc:'One speedrunner, four hunters on the chase.',format:'thumb',make:()=>({bgs:[bg('sunset',{yaw:200,pitch:-2})],split:one,fx:{warm:.28,con:.2,sat:.12,vig:.42,bloom:.15},
      layers:[C('mc:makena','run',1080,500,300,{armor:'iron',hold:'i:netherite_sword',flip:true,tag:'Hunter'}),C('mc:sunny','run',960,490,330,{armor:'chainmail',hold:'i:bow',holdV:2,flip:true,tag:'Hunter'}),
        C('mc:kai','run',840,480,360,{armor:'iron',hold:'i:diamond_sword',flip:true,tag:'Hunter'}),C('mc:efe','run',1190,505,270,{armor:'gold',hold:'i:diamond_axe',flip:true,tag:'Hunter'}),
        C('mc:steve','run',330,470,580,{hold:'i:diamond_pickaxe',tag:'Speedrunner',lt:{rim:.9,rimc:'#FFB15C'}}),
        T('SPEEDRUNNER\nVS 4 HUNTERS','classic',900,140,92,{fill:'#FFE14D',sw:11})]})},
    {id:'apocalypse',name:'Apocalypse',desc:'A burning wasteland and a fight to survive.',format:'thumb',make:()=>({bgs:[bg('wasteland',{pitch:2})],split:one,fx:{ptype:'embers',pamt:.75,vig:.5,bloom:.35,con:.2,warm:.15},
      layers:[I('a:glow',640,260,620,{op:.85}),C('mc:steve','shocked',640,560,230,{ow:6}),C('mc:kai','fight',250,500,560,{lt:{rim:.9,rimc:'#FF5A2A'}}),C('mc:sunny','run',1050,500,440,{flip:true,lt:{rim:.9,rimc:'#FF5A2A'}})]})},
    {id:'army',name:'Army',desc:'One prisoner surrounded by enchanted purple knights.',format:'thumb',make:()=>({bgs:[bg('forest',{yaw:30})],split:one,fx:{ptype:'swirls',pamt:.6,vig:.38,con:.12,sat:.08},
      layers:[...[[470,520,360,false],[820,520,360,true]].map(([x,y,h,f])=>C('mc:steve','fight',x,y,h,{armor:'leather',dye:'#7B3FD6',armorG:true,hold:'i:netherite_sword',holdG:true,flip:f})),
        C('rb:prisoner','shocked',640,480,470,{ow:10}),...[[260,500,430,false],[1020,500,430,true]].map(([x,y,h,f])=>C('mc:steve','fight',x,y,h,{armor:'leather',dye:'#7B3FD6',armorG:true,hold:'i:netherite_sword',holdG:true,flip:f}))]})},
    {id:'day100',name:'Day 100',desc:'A survival milestone at night, with a health bar.',format:'thumb',make:()=>({bgs:[bg('night')],split:one,fx:{vig:.35},
      layers:[C('mc:noor','think',880,470,520,{armor:'iron',flip:true,lt:{rim:.7,rimc:'#9EC9FF'}}),T('DAY 100','gold',380,250,170),I('h:bar',380,400,480)]})},
    {id:'nether',name:'Nether challenge',desc:'Netherite armour, a rim light and big red text.',format:'thumb',make:()=>({bgs:[bg('nether')],split:one,fx:{vig:.35},
      layers:[C('mc:alex','fight',360,470,520,{armor:'netherite',hold:'i:netherite_sword',lt:{rim:.8,rimc:'#FF7A3A'}}),O('i:netherite_ingot',930,540,170,{yaw:-25,pitch:10}),T('NETHER\nONLY','danger',900,240,150)]})},
    {id:'cave',name:'Rare find',desc:'A torch-lit cave, an ore block and the Minecraft font.',format:'thumb',make:()=>({bgs:[bg('cave')],split:one,fx:{vig:.45,glow:.35,gx:.72,gy:.7,gcol:'#9EF3FF'},
      layers:[C('mc:kai','shocked',360,470,520,{hold:'i:diamond_pickaxe',lt:{bri:1.3,col:'#FFD9A0'}}),O('c:ds_diamond',920,520,260,{yaw:30}),T('1 IN A\nMILLION','pixel',900,220,120)]})},
    {id:'which',name:'Which one?',desc:'Three worlds side by side for a choice video.',format:'thumb',make:()=>({bgs:[bg('plains'),bg('nether'),bg('end')],split:{...one,n:3,cx:[1/3,2/3],slant:8,lw:12},fx:{con:.1},
      layers:[T('WHICH ONE?','yellow',640,600,120)]})},
    {id:'pfp',name:'Profile picture',desc:'Your character big and bold on a burst.',format:'pfp',make:()=>({bgs:[bg('burst',{c1:'#2AD4F2',c2:'#1565C0',rays:14})],split:one,fx:{vig:.25},
      layers:[C('mc:steve','wave',560,620,980,{ow:14,vp:4})]})},
    {id:'keyart',name:'Key art',desc:'A wide hero image for a skin pack or add-on.',format:'keyart',make:()=>({bgs:[bg('sunset')],split:one,fx:{bloom:.35,ptype:'rays',pamt:.5,gx:.5,gy:.15,warm:.15},
      layers:[C('mc:efe','cheer',640,680,700,{armor:'gold'}),C('mc:zuri','point',1300,690,680,{flip:true}),T('SKIN PACK','gold',960,190,190)]})},
  ];})();
