/* Spark: Renderblender's own AI for Prompt mode.
   It runs right here in the browser, so it's free, needs no key and works offline.
   Spark reads what you type (typos and slang too), splits it into parts ("make it night, add 2 creepers
   behind me and title says “DAY 100”"), works out what each part is about (worlds, moods, vibes like
   scary or funny, mobs, items, stickers, poses, armour, particles, title words, where things go and how
   big), writes titles when you ask for one, and plans up to 3 different versions. It answers in plain
   words. The editor applies the operations (see rb-prompt.js); Spark only plans them, so it can be tested
   on its own: RBSPARK.plan(text, ctx). */
(function(root){
'use strict';

/* ---------- small helpers ---------- */
const pick=(a,i)=>a&&a.length?a[((i%a.length)+a.length)%a.length]:undefined;
const uniq=a=>[...new Set(a)];
const capW=s=>String(s||'').replace(/\b\w/g,c=>c.toUpperCase());
const listJoin=a=>a.length<2?(a[0]||''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
function dist(a,b){if(Math.abs(a.length-b.length)>2)return 9;const d=[];for(let i=0;i<=a.length;i++){d[i]=[i];for(let j=1;j<=b.length;j++)d[i][j]=i?0:j;}
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){const c=a[i-1]===b[j-1]?0:1;d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);}
  return d[a.length][b.length];}

/* ---------- words Spark knows ---------- */
const WORLD={night:'night',midnight:'night',nighttime:'night',nite:'night',dark:'night',moon:'night',moonlight:'night',
  nether:'nether',hell:'nether',lava:'nether',
  snow:'snowy',snowy:'snowy',winter:'snowy',ice:'snowy',icy:'snowy',frozen:'snowy',tundra:'snowy',christmas:'snowy',
  beach:'beach',ocean:'beach',sea:'beach',island:'beach',summer:'beach',
  sunset:'sunset',evening:'sunset',dusk:'sunset',sundown:'sunset',sunrise:'sunset',dawn:'sunset',
  cave:'cave',caves:'cave',mines:'cave',mineshaft:'cave',underground:'cave',deepslate:'cave',
  desert:'desert',sand:'desert',dunes:'desert',pyramid:'desert',temple:'desert',
  mountain:'peaks',mountains:'peaks',peaks:'peaks',peak:'peaks',hills:'peaks',cliff:'peaks',cliffs:'peaks',
  'the end':'end','end dimension':'end',void:'end','end city':'end',
  forest:'forest',woods:'forest',jungle:'forest',trees:'forest',taiga:'forest',
  plains:'plains',field:'plains',fields:'plains',meadow:'plains',grass:'plains',day:'plains',daytime:'plains',morning:'plains',sunny:'plains',village:'plains'};
const WORLD_SAY={night:'made it night',nether:'took it to the Nether',snowy:'made it snowy',beach:'moved it to the beach',sunset:'set it at sunset',cave:'took it underground into a cave',desert:'moved it to the desert',peaks:'put it up in the mountains',end:'took it to the End',forest:'moved it to a forest',plains:'made it a sunny day'};
const NEAR={night:['cave','end','nether'],nether:['end','cave','night'],snowy:['peaks','night','forest'],sunset:['beach','desert','plains'],cave:['night','nether','end'],desert:['sunset','beach','peaks'],beach:['sunset','plains','desert'],forest:['plains','snowy','sunset'],plains:['forest','sunset','beach'],peaks:['snowy','forest','sunset'],end:['night','nether','cave']};
const MOOD={cinematic:'Cinematic',movie:'Cinematic',film:'Cinematic',warm:'Warm',golden:'Warm',cold:'Cold',chilly:'Cold',freezing:'Cold',punchy:'Punchy',vibrant:'Punchy',colorful:'Punchy',colourful:'Punchy',saturated:'Punchy',bright:'Punchy',vivid:'Punchy',
  moody:'Moody',gloomy:'Moody',dreamy:'Dreamy',soft:'Dreamy',glowy:'Dreamy',blockbuster:'Blockbuster',hollywood:'Blockbuster',dramatic:'Epic',pop:'Pop',cartoon:'Pop',cartoony:'Pop'};
const PART={sparkles:'sparkles',sparkly:'sparkles',glitter:'sparkles',glittery:'sparkles',embers:'embers',ember:'embers',ash:'embers',snowflakes:'snow',snowflake:'snow',snowing:'snow',dust:'dust',dusty:'dust',smoke:'smoke',smoky:'smoke',smokey:'smoke',fog:'smoke',foggy:'smoke',mist:'smoke',misty:'smoke',haze:'smoke',hazy:'smoke',
  swirls:'swirls',swirl:'swirls',rays:'rays','light rays':'rays','god rays':'rays',hearts:'hearts',crits:'crits',crit:'crits',critical:'crits','happy particles':'happy','green sparks':'happy',notes:'notes','music notes':'notes',music:'notes',
  flames:'flames',flame:'flames',fire:'flames',burning:'flames','on fire':'flames',souls:'souls','soul fire':'souls',soul:'souls',bubbles:'bubbles',underwater:'bubbles',magic:'glyphs',glyphs:'glyphs',runes:'glyphs',enchanting:'glyphs',
  portal:'portal',confetti:'confetti',angry:'angry',drips:'drips',dripping:'drips',rain:'drips',raining:'drips','totem pop':'totem'};
const STICK={arrow:'arrow',arrows:'arrow','curved arrow':'curve','two-way arrow':'double','double arrow':'double',circle:'ring',ring:'ring',circled:'ring','hand circle':'scribble',x:'cross','x mark':'cross',cross:'cross',wrong:'cross',
  check:'check',tick:'check',checkmark:'check','check mark':'check',correct:'check',exclamation:'excl','exclamation mark':'excl',question:'quest','question mark':'quest',star:'starv',stars:'starv',lightning:'bolt',bolt:'bolt',thunder:'bolt',
  crown:'crown','heart icon':'heartv','heart sticker':'heartv','speech bubble':'bubble',bubble:'bubble',underline:'swoosh',sparkle:'sparkle',box:'frame',frame:'frame',target:'target',crosshair:'target',vs:'vs',versus:'vs',
  impact:'impact',boom:'impact',explosion:'impact',kaboom:'impact','speed lines':'speed','light burst':'rays',burst:'burst',glow:'glow',trophy:'trophy',cup:'trophy',lock:'lock',locked:'lock',padlock:'lock',timer:'timer',clock:'timer',stopwatch:'timer',
  money:'money',cash:'money',dollars:'money','cash stack':'money',bill:'bill',dollar:'bill',magnifier:'search','magnifying glass':'search',search:'search','flame icon':'flame','fire icon':'flame','fire sticker':'flame'};
const POSE={stand:'Stand',standing:'Stand',idle:'Stand',walk:'Walk',walking:'Walk',run:'Run',running:'Run',sprint:'Run',sprinting:'Run',wave:'Wave',waving:'Wave',hi:'Wave',point:'Point',pointing:'Point',
  shocked:'Shocked',shock:'Shocked',surprised:'Shocked',scared:'Shocked',omg:'Shocked',shook:'Shocked',amazed:'Shocked',cheer:'Cheer',cheering:'Cheer',celebrate:'Cheer',celebrating:'Cheer',happy:'Cheer',excited:'Cheer',
  think:'Think',thinking:'Think',confused:'Think',wondering:'Think',hmm:'Think',facepalm:'Facepalm',embarrassed:'Facepalm',cringe:'Facepalm',shrug:'Shrug',shrugging:'Shrug',idk:'Shrug',
  fight:'Fight',fighting:'Fight',battle:'Fight',attack:'Fight',attacking:'Fight',punch:'Fight',punching:'Fight',combat:'Fight',sit:'Sit',sitting:'Sit',jump:'Cheer',jumping:'Cheer',hype:'Cheer',dab:'Point',dabbing:'Point',kneel:'Kneel',kneeling:'Kneel',begging:'Kneel',salute:'Salute',saluting:'Salute',salutes:'Salute',sneak:'Sneak',sneaking:'Sneak',crouch:'Sneak',crouching:'Sneak'};
/* two poses at once ("running while pointing"): 'Run+Point'. The legs come from the moving one, the arms and head from the other */
const LEGPOSE=/^(Stand|Walk|Run|Sit|Kneel|Sneak|Fall)$/,ONEARM=/^(Salute|Wave|Point|Think|Facepalm|Punch)$/;
const joinPoses=(a,b)=>uniq([...String(a).split('+'),...String(b).split('+')]).join('+');
function mergePoses(ops){const at={},out=[];for(const o of ops||[]){const k=o.target||'char';if(o.op==='pose'&&!o.x&&!o.vb){if(k in at){const p=at[k];out[p]={...out[p],value:joinPoses(out[p].value,o.value)};continue;}at[k]=out.length;}out.push(o);}return out;}
function mixPose(value,table){const get=n=>{const q=table.find(p=>p[0].toLowerCase()===n.trim().toLowerCase());return q?[q[0],q[1]]:null;},all=String(value).split('+').map(get).filter(Boolean);if(!all.length)return null;if(all.length===1)return{...all[0][1]};
  const legs=all.filter(p=>LEGPOSE.test(p[0])).pop(),one=all.filter(p=>ONEARM.test(p[0])),both=all.filter(p=>!LEGPOSE.test(p[0])&&!ONEARM.test(p[0])).pop(),q={...(legs||both||one[0])[1]};
  const arm=(s,from,src,flip)=>{for(const j of['as','ar','eb','at']){delete q[s+j];const v=from[(flip?src:s)+j];if(v!==undefined)q[s+j]=v;}},head=p=>{for(const j of['ht','hy','hr'])if(p[j]!==undefined)q[j]=p[j];};
  if(both&&legs){arm('r',both[1]);arm('l',both[1]);head(both[1]);}
  if(one[1]){arm('l',one[1][1],'r',true);head(one[1][1]);}if(one[0]&&(legs||both||one[1])){arm('r',one[0][1]);head(one[0][1]);}
  return q;}
const poseName=v=>String(v).split('+').map((s,i)=>i?s.toLowerCase():s).join(' and ');
const HATN={carved_pumpkin:'carved pumpkin',creeper:'creeper head',zombie:'zombie head',skeleton:'skeleton skull',wither_skeleton:'wither skeleton skull',piglin:'piglin head'};
const MATS={netherite:'netherite',diamond:'diamond',iron:'iron',gold:'gold',golden:'gold',chainmail:'chainmail',chain:'chainmail',leather:'leather',copper:'copper'};
const PIECE={helmet:'helmet',helm:'helmet',hat:'helmet',chestplate:'chest',chest:'chest',leggings:'legs',pants:'legs',legs:'legs',boots:'boots',shoes:'boots'};
const WEAK=new Set(['check','tick','correct','wrong','cross','box','frame','target','search','lock','locked','ring','circle','circled','star','stars','glow','burst','impact','boom','explosion','bolt','thunder','bubble','question','cup','bill','dollar','underline']);
const ARMW=/\b(armou?r|suit|gear|set|outfit|kit)\b/;
const CHARREF=/\b(me|myself|i|him|her|them|he|she|they|player|character|guy|dude|girl|boy|steve|alex|skin|you|yourself|herobrine|man|person)\b/;
const TEXTREF=/\b(title|text|words?|caption|heading|headline|label|writing|letters|font|subtitle)\b/;
const COLOR={red:'#FF3B30',orange:'#FF8A1C',yellow:'#FFE14D',gold:'#FFC83D',green:'#3DDC84',lime:'#8CF07A',blue:'#3FA9FF',cyan:'#4FE3FF',aqua:'#4FE3FF',purple:'#B44CFF',pink:'#FF6FB5',white:'#FFFFFF',black:'#151515',gray:'#9A9A9A',grey:'#9A9A9A'};
const NUMW={one:1,two:2,three:3,four:4,five:5,six:6,seven:6,eight:6,nine:6,ten:6,couple:2,pair:2,few:3,several:3,some:3,lots:4,many:4,bunch:4,loads:4,tons:5,army:5,horde:5,hundreds:6,hundred:6};
// mobs we don't have yet, and what to do instead
const MISSING={dragon:['enderman','the Ender Dragon'],'ender dragon':['enderman','the Ender Dragon'],wither:['wither_skeleton','the Wither'],ghast:['blaze','a ghast'],phantom:[null,'phantoms'],axolotl:[null,'axolotls'],
  horse:[null,'horses'],cat:[null,'cats'],fox:[null,'foxes'],bee:[null,'bees'],panda:[null,'pandas'],parrot:[null,'parrots'],llama:[null,'llamas'],frog:[null,'frogs'],allay:[null,'allays'],ravager:['vindicator','ravagers'],
  guardian:[null,'guardians'],shulker:[null,'shulkers'],silverfish:[null,'silverfish'],endermite:[null,'endermites'],hoglin:['piglin_brute','hoglins'],strider:[null,'striders'],ghost:[null,'ghosts'],dinosaur:[null,'dinosaurs'],
  'magma cube':['slime','magma cubes'],turtle:[null,'turtles'],dolphin:[null,'dolphins'],squid:[null,'squids'],bat:[null,'bats'],goat:[null,'goats'],camel:[null,'camels'],sniffer:[null,'sniffers'],breeze:['blaze','breezes'],creaking:[null,'the creaking']};
const MOBALIAS={dog:'wolf',dogs:'wolf',puppy:'wolf',doggo:'wolf',golem:'iron_golem',golems:'iron_golem','zombie pigman':'zombified_piglin',pigman:'zombified_piglin',skelly:'skeleton',skeleton:'skeleton',illager:'pillager',illagers:'pillager',
  piggy:'pig',chick:'chicken',lamb:'sheep',endermen:'enderman',witches:'witch',wolves:'wolf',sheep:'sheep'};
const HOLDABLE=/sword|axe|pickaxe|shovel|hoe|bow|crossbow|trident|shield|totem|rod|torch|stick|mace|spyglass|pearl|eye|apple|book|bucket|compass|clock|charge|star|bottle|egg|tag|beef|bread|cake|diamond|emerald|ingot|redstone|lapis/;

/* vibes: a feeling that becomes a bundle of changes, a little different in each version */
const VIBE_ADJ={scary:'scary',horror:'scary',creepy:'scary',spooky:'scary',terrifying:'scary',haunted:'scary',cursed:'scary',evil:'scary',
  epic:'epic',hype:'epic',intense:'epic',insane:'epic',legendary:'epic',crazy:'epic',action:'epic',badass:'epic',cool:'epic',awesome:'epic',
  funny:'funny',silly:'funny',meme:'funny',goofy:'funny',lol:'funny',lmao:'funny',derpy:'funny',hilarious:'funny',troll:'funny',prank:'funny',
  chill:'chill',calm:'chill',peaceful:'chill',cozy:'chill',relaxing:'chill',cute:'chill',wholesome:'chill',
  sad:'sad',depressing:'sad',emotional:'sad',crying:'sad',lonely:'sad',
  clickbait:'clickbait',clickbaity:'clickbait',viral:'clickbait',catchy:'clickbait'};
const VIBE_NOUN={money:'rich',rich:'rich',millionaire:'rich',wealthy:'rich',win:'win',winning:'win',victory:'win',winner:'win',champion:'win',fail:'fail',failed:'fail',noob:'fail',died:'fail',death:'fail',
  pvp:'pvp',duel:'pvp','1v1':'pvp',warrior:'pvp',battle:'pvp',love:'love',romantic:'love',valentine:'love',valentines:'love',party:'party',birthday:'party',celebration:'party',
  mystery:'mystery',mysterious:'mystery',secret:'mystery',hidden:'mystery',speedrun:'speedrun',speedrunning:'speedrun',speedrunner:'speedrun',record:'speedrun',youtube:'clickbait',mrbeast:'clickbait',challenge:'clickbait',hardcore:'hardcore',explosion:'boom',explosions:'boom',explode:'boom',exploding:'boom',boom:'boom',kaboom:'boom',blast:'boom'};
const VIBE_NAME={scary:'Scary',epic:'Epic',funny:'Funny',chill:'Chill',sad:'Sad',clickbait:'Clickbait',rich:'Rich',win:'Victory',fail:'Fail',pvp:'PvP',love:'Love',party:'Party',mystery:'Mystery',speedrun:'Speedrun',hardcore:'Hardcore',boom:'Boom'};

const TITLES={any:['I SURVIVED 100 DAYS','DAY 100','NOOB VS PRO','THIS CHANGED EVERYTHING','DON’T DO THIS','IT ACTUALLY WORKED?!','1 IN A MILLION','I WAS WRONG','WAIT FOR IT…','NEW RECORD!'],
  scary:['DON’T LOOK BEHIND YOU','IT’S WATCHING','3AM CHALLENGE','DON’T PLAY AT NIGHT','RUN.'],
  epic:['FINAL BOSS','THE ULTIMATE BATTLE','UNSTOPPABLE','LEGENDARY','I’M BACK'],
  funny:['WAIT… WHAT?!','BRO REALLY…','EPIC FAIL','I’M SO DONE','THIS IS FINE'],
  chill:['MY DREAM HOUSE','COZY BUILD','A CHILL DAY','PERFECT BASE'],
  sad:['GOODBYE…','IT’S OVER','I LOST EVERYTHING','WHY…'],
  clickbait:['YOU WON’T BELIEVE THIS','NOT CLICKBAIT','IMPOSSIBLE?!','SHOCKING!'],
  rich:['I’M RICH!','INFINITE MONEY','$1,000,000 BASE'],
  win:['I WON!','FIRST PLACE','VICTORY!'],fail:['I DIED…','EPIC FAIL','WORST LUCK EVER'],
  pvp:['1V1 ME','UNBEATABLE','PVP GOD'],love:['TRUE LOVE','BEST FRIENDS'],party:['PARTY TIME!','BIRTHDAY BASH'],
  mystery:['SECRET ROOM?!','WHAT IS THIS?','HIDDEN BASE'],speedrun:['WORLD RECORD?!','SPEEDRUN ANY%','SUB 10 MINUTES']};
const WORLD_TITLES={night:['1 NIGHT ALONE','DON’T SLEEP','NIGHT 1'],nether:['100 DAYS IN THE NETHER','NETHER ONLY','LOST IN THE NETHER'],end:['THE END?!','BEATING THE END','END ONLY'],cave:['LOST IN A CAVE','DEEPEST CAVE EVER','CAVE ONLY'],
  snowy:['FROZEN WORLD','SNOW ONLY','WINTER SURVIVAL'],desert:['DESERT ONLY','LOST IN THE DESERT','SECRET TEMPLE'],beach:['ISLAND ONLY','STRANDED','ONE BLOCK ISLAND'],peaks:['HIGHEST BASE EVER','MOUNTAIN ONLY'],forest:['FOREST BASE','TREEHOUSE'],sunset:['ONE LAST DAY','THE LAST SUNSET'],plains:['DAY 1','A NEW WORLD']};

/* ---------- vibe bundles: 3 variants each (as asked, another take, bolder) ---------- */
function vibeOps(v,i,S){const c=S.hasChar,o=[],w=S.world;const bright=!/night|cave|end|nether/.test(w||'');
  const P=(op,x)=>o.push({op,...x});
  switch(v){
  case'scary':P('mood',{value:'Horror'});if(i>0||bright)P('world',{value:pick(['night','cave','end'],i)});if(c)P('glow_eyes',{target:'char',value:pick(['#FF3030','#FFFFFF','#B44CFF'],i)});
    if(c)P('pose',{target:'char',value:pick(['Shocked','Think','Stand'],i)});P('particles',{value:pick(['smoke','souls','drips'],i)});if(i>0&&!S.mobs.length)P('add_mob',{value:pick(['enderman','zombie','warden','skeleton'],i+S.seed)});if(i===2&&S.text)P('text_style',{target:'text',value:'Danger'});break;
  case'epic':P('mood',{value:pick(['Epic','Blockbuster','Epic'],i)});P('particles',{value:pick(['embers','rays','sparkles'],i+S.seed)});if(c)P('pose',{target:'char',value:pick(['Fight','Point','Cheer'],i)});
    if(i===1)P('world',{value:pick(['sunset','nether','peaks'],S.seed)});if(i===2){if(S.text)P('text_size',{target:'text',num:1.18});if(c)P('scale',{target:'char',num:1.12});P('add_sticker',{value:'impact',num:.5});}break;
  case'funny':P('mood',{value:'Pop'});if(c)P('pose',{target:'char',value:pick(['Shocked','Facepalm','Shrug'],i)});if(S.text)P('text_style',{target:'text',value:'Pop'});
    if(i>=1)P('add_sticker',{value:pick(['quest','excl','bubble'],i+S.seed),num:.62});if(i===1&&!S.mobs.length)P('add_mob',{value:pick(['chicken','pig','sheep'],S.seed)});if(i===2)P('particles',{value:'confetti'});break;
  case'chill':P('mood',{value:pick(['Warm','Dreamy','Warm'],i)});P('world',{value:pick(['sunset','plains','beach'],i)});if(c)P('pose',{target:'char',value:pick(['Wave','Sit','Stand'],i)});P('particles',{value:pick(['notes','hearts','dust'],i)});break;
  case'sad':P('mood',{value:pick(['Moody','Cold','Moody'],i)});if(c)P('pose',{target:'char',value:pick(['Facepalm','Think','Sit'],i)});P('particles',{value:'drips'});if(i>0)P('world',{value:pick(['night','snowy','cave'],i)});break;
  case'clickbait':P('mood',{value:'Punchy'});if(c)P('pose',{target:'char',value:pick(['Shocked','Point','Shocked'],i)});P('add_sticker',{value:pick(['arrow','ring','cross'],i),num:.6});if(S.text){P('text_style',{target:'text',value:pick(['Danger','Pop','Danger'],i)});P('text_size',{target:'text',num:1.2});}
    if(i===2)P('add_sticker',{value:'excl',num:.85});break;
  case'rich':P('add_sticker',{value:'money',num:.7});if(S.text)P('text_style',{target:'text',value:'Gold'});if(c)P('pose',{target:'char',value:'Cheer'});P('particles',{value:'sparkles'});if(i===1)P('add_item',{value:'diamond',num:.8});if(i===2)P('add_sticker',{value:'crown',num:.3});break;
  case'win':if(c)P('pose',{target:'char',value:'Cheer'});P('add_sticker',{value:pick(['trophy','crown','trophy'],i),num:.72});P('particles',{value:pick(['confetti','totem','sparkles'],i)});P('mood',{value:'Punchy'});break;
  case'fail':if(c)P('pose',{target:'char',value:pick(['Facepalm','Shocked','Shrug'],i)});P('add_sticker',{value:'cross',num:.7});P('mood',{value:pick(['Moody','Pop','Moody'],i)});break;
  case'pvp':if(c){P('pose',{target:'char',value:'Fight'});P('hold',{target:'char',value:pick(['diamond_sword','netherite_sword','mace'],i)});P('armor',{target:'char',value:pick(['diamond','netherite','iron'],i)});}P('particles',{value:'crits'});P('mood',{value:'Epic'});break;
  case'love':P('particles',{value:'hearts'});P('add_sticker',{value:'heartv',num:.7});P('mood',{value:pick(['Dreamy','Warm','Dreamy'],i)});if(c)P('pose',{target:'char',value:'Wave'});break;
  case'party':P('particles',{value:'confetti'});P('mood',{value:'Pop'});if(c)P('pose',{target:'char',value:'Cheer'});if(i>0)P('add_item',{value:'cake',num:.78});break;
  case'mystery':P('mood',{value:pick(['Moody','Cinematic','Moody'],i)});P('add_sticker',{value:pick(['quest','search','quest'],i),num:.68});if(c)P('pose',{target:'char',value:'Think'});if(i>0)P('world',{value:pick(['cave','night','end'],i)});break;
  case'hardcore':P('mood',{value:pick(['Epic','Blockbuster','Horror'],i)});P('particles',{value:pick(['embers','smoke','souls'],i)});if(c){P('pose',{target:'char',value:pick(['Fight','Point','Fight'],i)});P('armor',{target:'char',value:pick(['iron','diamond','netherite'],i)});}if(S.text)P('text_style',{target:'text',value:'Danger'});if(i>0)P('world',{value:pick(['night','nether','cave'],i+S.seed)});break;
  case'boom':P('add_sticker',{value:'impact',num:pick([.62,.5,.7],i)});P('particles',{value:pick(['flames','smoke','embers'],i)});P('mood',{value:pick(['Blockbuster','Epic','Blockbuster'],i)});if(c)P('pose',{target:'char',value:pick(['Shocked','Fight','Shocked'],i)});if(i===2)P('add_sticker',{value:'excl',num:.85});break;
  case'speedrun':P('add_sticker',{value:'timer',num:.72});if(c)P('pose',{target:'char',value:'Run'});P('mood',{value:'Punchy'});if(i>0)P('add_sticker',{value:'speed',num:.4});break;}
  return o;}

/* ---------- reading the words ---------- */
const COMMON=new Set(('the a an and or but to of in on at for with from by is it its this that these those be are was were am i me my mine you your yours he him his she her they them their we us our '+
  'make made makes making put add adding give get set turn change move let have has had do does did can could would should will just also please more less very really so too some any all no not none without into onto over under '+
  'behind front back next near top bottom left right middle center centre side up down out off new another other same big bigger small smaller huge tiny little lot lots bit kind look looks like feel vibe mood style theme thing things '+
  'now then there here what how why when where who which sure want need try show only even still around about above below between thumbnail picture image scene background world version versions instead each every '+
  'hold holding wear wearing use using way much many most best good great nice super cool okay than been being got going go goes come comes says say said saying call called name named place placed far away '+
  'chasing chase chased lighting boring bored fighting watching hiding stuck '+
  'pose poses sticker stickers particle particles minecraft video channel youtuber subscribe block blocks build house base creative survival remove delete erase hide take keep stay start again bold bolder further different random surprise something anything everything nothing maybe think idea ideas help thanks thank hello hey yes yeah nope ok face faces head heads looking everywhere series episode ep part want wanted full whole entire love wish should survive surviving survived funnier scarier cooler better nicer lines line can').split(' '));
const SLANG={large:'big',larger:'bigger',largest:'biggest',u:'you',ur:'your',plz:'please',pls:'please',w:'with','w/':'with',abit:'a bit',alot:'a lot',rn:'now',thx:'thanks',ty:'thanks',cuz:'because',bc:'because',gonna:'going to',wanna:'want to',gimme:'give me',
  nite:'night',armour:'armor',colour:'color',colours:'colors',centre:'center',grey:'gray',favourite:'favorite',da:'the',teh:'the',hte:'the',infront:'in front',behide:'behind',bigg:'big',biger:'bigger',smaler:'smaller'};
/* ordinary words that are one letter away from something Spark knows (farm/warm, took/book). They are never “corrected” */
const PLAIN=new Set(('dont wont cant didnt doesnt isnt arent wasnt shouldnt human normal normally regular usual natural able accident acne across acute allan alloy amber ambient angel angeles anger applied apply arbor arms articles aside attach attract auction auctions avoid backed ball band beast beat bedroom bell '+
  'belt bench bend biggest bind birth bite blade blake blame blank bloom blow blowing boat boats bone bool boost boot booth booty boss bracket brad brain brass breach break breaking breed bring broad '+
  'brook brought brown brush bull bunny busy cable cafe cage calibration came cape captain care carrying cart case cases cast casting catering cattle caution caves celebrity cell century chair changed '+
  'changes charter chassis chat cheaper cheat checking chess child chile chuck cite clan class classes cleaning clearing click clinical clip close closed closely closure cluster coat coating cole collar '+
  'collect colored comment commons compact company compare compile complex connect cons cook cooper copy copying coral cord core counter courier courses cove covering crash creating credits crest cricket '+
  'criminal critics crops crowd cure current curve cuts daily dairy dame dancing dare dash deadline deaf deal dean dear dell depression depth derby deserve desk devil dice dies diet dinner disk dive dock '+
  'docs dome done doom drain drawn dream dreams dressing dried drilling drinking driving drops dual duck dump duty earl earning either elder emotions enhanced enter eric escape escaped exclude excluding '+
  'exclusion executed existed expanding expansion explanation explore explorer exploring fair fake fall fame fare farm farmed farmer farms feeding feeling fell fellow file filed fill filling find finding '+
  'fine finishing firm fitting flashing flex flight flights florist flour flow fold folding foods fool foot forecast fort foul fountain frank freeze freight friends frost fuel funky gain game garden gave '+
  'gays gender glory goal golf gone gore grab grad grain grams grant granted gras grave gravity grew gross grow growing grown hack hair hall handled hang hans hard hardware harm hart hash having healing '+
  'healthy hear heard hearing hearings heat heath heather heating heel height heist held helping hill hire hitting home honey hook hope hose host hosting hour housing hull hunt hunted iceland indicator '+
  'inner instance instant intended intensive inter isle item jail jake jane joint keeping kelly kick kill kills king knight know knowing lace lack lake lamp land lane lanes last later lawn layer lead '+
  'leaders leading leads leave lender lenders lens lets letter lies life lift lined link links lite live lives load loans logged logging lone long looked lose loss lost lottery lotus lows luck lunch mail '+
  'mailed main maintain maintains male mall marc marking mars mart mary mask mass masters mate meaning member members memo mere mess mice might miles mill mills mime mind minds mined mining mins minus '+
  'minutes miss mold monkey mono mounting must nail narrow neither nick nodes noon note noted once overall pace pack package packet packets paid pain paint painted painting paintings palm parents park '+
  'parker parks partial partly parts patents pays peas pick picked pill pills pine ping pins pitch plain plan plane planes planet planets planner plans played playing plots pool portable postal posting '+
  'pour pray prayer prayers print printed printer printing prison pump punk purpose push pushing quarter quest race rack raid rail raising rand range ranger ranging rank ranking rats reach read reading '+
  'recover reed reef relying remaining remote removal render replacing replica rescue resolve restore rice rick ride road roads robbed robber robots rock roll room rooms root ross rules rush sacred sail '+
  'sake sally sans save saves saving scanner scanning scored scoring scripting seating seed seem seen sell send sender sending setting settings share shared shark sheer sheet shell shelter shirt shoe '+
  'shoot shops shore shot shots shoulder showers showing shows sick sight signing sing singing sink situated size skating skill sleep slide slight slim slip slots slow smoking sofa soil sold sole soma '+
  'sons soon sort soup span spanking speak speaks spend spending spoke sport spray spring springs squad stable staffing starring started starting staying stays steam step stick stock stop store strand '+
  'strap stripes stuff stunning sublime suit summary swarm swarms switch switches tail tale talk talking teach teen tell template tender test thick thin tide tied tier tiger tight tile till timber time '+
  'times tire told toll tone tones tony took tool touch tour town towns toys train training trap trapdoor trapped travel tray tree trick tries trip trips trying tube tunes turning twin type underlying '+
  'vice victor vintage virtual vital volt voltage wage wait waiting wake wall walt walter wanting wants ward ware warming warren wars wash washing watch watched watches watt weak wealth weather wedding '+
  'weight welding well whether while wholesale wide wild willing wire wishing wood wool word working works worlds worm worse wright write yield yields zone').split(' '));
let LEX=null;
function lexicon(ctx){const L=new Set();const addW=s=>String(s).toLowerCase().split(/[\s_-]+/).forEach(w=>{if(w.length>=3)L.add(w);});
  for(const M of[WORLD,MOOD,PART,STICK,POSE,MATS,PIECE,COLOR,NUMW,VIBE_ADJ,VIBE_NOUN,MOBALIAS,MISSING])Object.keys(M).forEach(addW);
  (ctx.mobs||[]).forEach(([k,n])=>{addW(k);addW(n);});(ctx.items||[]).forEach(([k,n])=>{addW(k);addW(n);});
  ['blurry','blur','unblur','blurred','bokeh','focus','sharp','brighter','brighten','lighter','darker','darken','dimmer','brightness',
  'font','heading','headline','label','letters','writing','subtitle','pixel','blocky','retro','bubbly','comic','danger','warning','classic','nametag','player','character','steve','alex','herobrine','emoji','icon','straight','straighten','level','slanted','crooked','title','text','words','caption','armor','helmet','behind','bigger','smaller','huge','giant','tiny','mirror','flip','rotate','tilt','camera','angle','glowing','eyes','enchanted','particles','sticker','remove','replace','holding','wielding','surprise','random','left','right','middle','center','bottom','closer','zoom','front','corner','upside'].forEach(addW);
  return L;}
function correct(tok,ctx,fixes){if(tok.length<4||COMMON.has(tok)||PLAIN.has(tok)||LEX.has(tok)||/\d/.test(tok))return tok;
  for(const sg of[tok.slice(0,-1),tok.slice(0,-2),tok.replace(/men$/,'man'),tok.replace(/ies$/,'y'),tok.replace(/ves$/,'f')])if(sg!==tok&&LEX.has(sg))return tok;
  let best=null,bd=9;const lim=tok.length>=7?2:1;
  for(const w of LEX){if(Math.abs(w.length-tok.length)>lim)continue;const d=dist(tok,w);if(d<bd||(d===bd&&best&&w[0]===tok[0]&&best[0]!==tok[0])){bd=d;best=w;}}
  if(best&&bd<=lim&&(best[0]===tok[0]||bd===1)){fixes.push([tok,best]);return best;}return tok;}

// longest-phrase lookup in a table, with simple plurals
function look(T,words,i){for(let n=Math.min(4,words.length-i);n>=1;n--){const p=words.slice(i,i+n).join(' ');if(T[p]!==undefined)return[T[p],n,p];
    for(const s of[p.replace(/s$/,''),p.replace(/es$/,''),p.replace(/ies$/,'y'),p.replace(/ves$/,'f'),p.replace(/men$/,'man')])if(s!==p&&T[s]!==undefined)return[T[s],n,p];}return null;}

/* ---------- reading the title that's already on the picture ---------- */
const TITLE_WORDS={scary:'sleep alone haunted ghost ghosts nightmare watching followed hide monster monsters blood scream creepy scary cursed horror demon entity herobrine footsteps behind',
  mystery:'secret hidden found unknown mystery mysterious strange weird missing why who clue discovered portal',fail:'robbed stolen stole griefed betrayed scammed died fail failed worst mistake wrong banned ruined lost trapped quit',
  hardcore:'hardcore days survived survive survival surviving hours nights',rich:'diamond diamonds gold rich free infinite money million billionaire millionaire emerald emeralds netherite expensive',
  win:'won win beat beating finally record champion best victory legendary',boom:'tnt explode exploded explosion nuke boom destroyed destroying blew bomb',pvp:'vs pvp fight battle war boss 1v1 raid army duel attack',
  speedrun:'speedrun fastest minutes seconds minute speed race',love:'love girlfriend boyfriend married wedding crush valentine',party:'birthday party celebration',chill:'cozy relaxing peaceful farm garden cottage cute',
  funny:'funny noob troll trolling trolled prank pranked lol cursed? idiot dumb',clickbait:'insane crazy impossible never changed illegal hack hacks glitch op shocking',sad:'goodbye sad crying cried end? last leaving'};
const TW={};for(const[v,s]of Object.entries(TITLE_WORDS))for(const w of s.split(' '))if(!/\?$/.test(w)&&!TW[w])TW[w]=v;
const KIN={scary:['scary','mystery','hardcore'],mystery:['mystery','scary','clickbait'],hardcore:['hardcore','epic','scary'],rich:['rich','clickbait','win'],win:['win','epic','party'],fail:['fail','clickbait','funny'],boom:['boom','epic','clickbait'],pvp:['pvp','epic','hardcore'],
  speedrun:['speedrun','epic','clickbait'],love:['love','chill','party'],party:['party','funny','win'],chill:['chill','love','mystery'],funny:['funny','clickbait','party'],clickbait:['clickbait','epic','mystery'],sad:['sad','mystery','chill'],epic:['epic','hardcore','pvp']};
/* what goes together: every choice Spark makes by itself comes from one of these sets, so a version looks like one idea */
const LOOKS={scary:{mood:['Horror','Moody'],pose:['Shocked','Sneak','Fall'],style:['Danger','Classic'],part:['smoke','souls']},mystery:{mood:['Moody','Cinematic'],pose:['Think','Point','Sneak'],style:['Classic','Pixel'],part:['dust','portal']},
  hardcore:{mood:['Epic','Blockbuster'],pose:['Fight','Point'],style:['Danger','Classic'],part:['embers','smoke']},rich:{mood:['Punchy','Warm'],pose:['Cheer','Celebrate'],style:['Gold','Pop'],part:['sparkles','happy']},win:{mood:['Punchy','Epic'],pose:['Celebrate','Cheer'],style:['Gold','Pop'],part:['confetti','sparkles']},
  fail:{mood:['Moody','Pop'],pose:['Facepalm','Shrug','Shocked'],style:['Danger','Pop'],part:['smoke','angry']},boom:{mood:['Blockbuster','Epic'],pose:['Shocked','Fall'],style:['Danger','Pop'],part:['flames','embers']},pvp:{mood:['Epic','Blockbuster'],pose:['Fight','Punch'],style:['Danger','Classic'],part:['crits','embers']},
  speedrun:{mood:['Punchy','Pop'],pose:['Run','Point'],style:['Pop','Danger'],part:['crits','dust']},love:{mood:['Dreamy','Warm'],pose:['Wave','Cheer'],style:['Pop','Classic'],part:['hearts','sparkles']},party:{mood:['Pop','Punchy'],pose:['Celebrate','Cheer'],style:['Pop','Gold'],part:['confetti','notes']},
  chill:{mood:['Warm','Dreamy'],pose:['Wave','Sit'],style:['Classic','Pixel'],part:['dust','notes']},funny:{mood:['Pop','Punchy'],pose:['Shrug','Facepalm','Shocked'],style:['Pop','Pixel'],part:['confetti','happy']},clickbait:{mood:['Punchy','Pop'],pose:['Shocked','Point'],style:['Danger','Pop'],part:['sparkles','crits']},
  sad:{mood:['Moody','Cold'],pose:['Facepalm','Sit','Think'],style:['Classic'],part:['drips','snow']},epic:{mood:['Epic','Blockbuster','Cinematic'],pose:['Fight','Point','Cheer'],style:['Danger','Gold'],part:['embers','sparkles']}};
function readTitle(text,ctx){const ws=String(text||'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(Boolean),hits={};let world=null,mob=null;
  for(let i=0;i<ws.length;i++){const w=ws[i];if(TW[w])hits[TW[w]]=(hits[TW[w]]||0)+1;if(!world&&WORLD[w]&&w!=='dark'&&w!=='moon')world=WORLD[w];if(w==='end'&&ws[i-1]==='the')world='end';const m=look(mobTable(ctx),ws,i);if(!mob&&m)mob=m[0];}
  if(/\bday \d+\b/.test(ws.join(' ')))hits.hardcore=(hits.hardcore||0)+1;
  const v=Object.keys(hits).sort((a,b)=>hits[b]-hits[a])[0]||null;return{vibe:v,world,mob,text:String(text||'')};}
const titleIn=ctx=>((ctx.scene&&ctx.scene.texts)||[]).slice().sort((a,b)=>(b.size||0)-(a.size||0)).map(t=>t.text)[0]||'';

/* ---------- what makes sense in this picture ----------
   Every word on the picture (title, small text, signs) is read for what the video is about. Each story brings its own ideas; Spark
   uses those before any stock funny/shocked stuff, leaves out what is already there, and adds less when the picture is busy. */
const I=(op,value,why,pose,o)=>({op,value,why,pose,...o}),M=(v,w,p,o)=>I('add_mob',v,w,p,o),IT=(v,w,p,o)=>I('add_item',v,w,p,o),ST=(v,w,p,o)=>I('add_sticker',v,w,p,o);
const STORIES=[
  ['faking a death',/\bfak(e|ed|ing)\b.*\b(death|dead|dying|funeral)\b|\bplay(ed|ing)? dead\b/,[IT('totem_of_undying','a totem, because you never really died','Sneak'),M('skeleton','a skeleton standing in for you','Shrug')]],
  ['owing money',/\b(debts?|owed?|owes|owing|loans?|tax|taxes|bills?|rent|broke|bankrupt|pay(ing|ment)?|repay)\b/,[M('villager','the villager you owe, right behind you','Run'),ST('money','the money you never paid back','Run'),M('iron_golem','an iron golem sent to collect','Run')]],
  ['getting away',/\b(escap\w*|ran away|run(ning)? away|run from|hiding|hide from|hid from|chas\w*|hunted|manhunt|prison|jail|wanted|police|cops?)\b/,[M('iron_golem','an iron golem chasing you','Run'),ST('speed','speed lines, because you’re running for it','Run')]],
  ['stealing',/\b(st[eo]l\w*|robb?\w*|heist|thief|thieves|scam\w*|grief\w*)\b/,[ST('money','the loot','Sneak'),M('pillager','a pillager in on it','Sneak'),M('iron_golem','an iron golem that saw it','Run')]],
  ['dying',/\b(died|dead|death|deaths|rip|grave|funeral|killed|kills me)\b/,[M('skeleton','a skeleton','Fall'),ST('cross','a red X','Facepalm')]],
  ['getting rich',/\b(rich|million\w*|billion\w*|money|cash|infinite|free diamonds?|jackpot)\b/,[ST('money','a stack of cash','Cheer'),IT('diamond','a diamond','Cheer'),M('piglin','a piglin after your gold','Run')]],
  ['trading',/\b(trad(e|es|ed|ing)|villagers?|shop|sell\w*|bought|buy\w*|sold)\b/,[M('villager','a villager','Shrug'),IT('emerald','an emerald','Cheer')]],
  ['things blowing up',/\b(tnt|explo\w*|nuke\w*|boom|blew|bombs?|destroy\w*)\b/,[ST('impact','a blast','Shocked'),M('creeper','a creeper','Run')]],
  ['a tough challenge',/\b(surviv\w*|hardcore|\d+ (days|nights|hours)|challenge)\b/,[M('zombie','a zombie closing in','Run'),ST('timer','a timer','Shocked')]],
  ['a race against time',/\b(speedrun\w*|fastest|seconds?|minutes?|record|race)\b/,[ST('timer','a timer','Run'),ST('speed','speed lines','Run')]],
  ['winning',/\b(won|win|winn\w*|beat|champion|victory|finally beat)\b/,[ST('trophy','a trophy','Celebrate'),ST('crown','a crown','Celebrate')]],
  ['a fight',/\b(vs|versus|1v1|duel\w*)\b/,[ST('vs','a VS badge','Fight')]],
  ['a pet',/\b(dogs?|pupp\w*|pets?|tam(e|ed|ing)|wolf|wolves)\b/,[M('wolf','a dog','Cheer'),ST('heartv','a heart','Wave')]],
  ['food',/\b(eat\w*|ate|food|cook\w*|hungry|starv\w*|dinner|lunch|chef)\b/,[IT('cooked_beef','a steak','Cheer'),M('pig','a worried pig','Shrug')]],
  ['farming',/\b(farms?|farmer|farming|animals?|cows?|chickens?|pigs?|sheep)\b/,[M('chicken','a chicken','Shrug'),M('cow','a cow','Shrug')]],
  ['a secret',/\b(secret\w*|hidden|mystery|found|discover\w*|clue)\b/,[ST('search','a magnifying glass','Think'),ST('arrow','an arrow','Point')]],
  ['love',/\b(love|girlfriend|boyfriend|crush|marr\w*|wedding|valentine\w*)\b/,[ST('heartv','a heart','Wave'),M('villager','a villager as the guest','Cheer')]],
  ['getting banned',/\b(bann?ed|illegal|hack\w*|cheat\w*)\b/,[ST('cross','a red X','Facepalm'),ST('lock','a lock','Shocked')]],
  ['forgetting something',/\b(forg[eo]t\w*|lost my|can.?t remember)\b/,[ST('quest','a question mark','Facepalm')]]];
const STOCK=/^(quest|excl|bubble|cross|arrow|ring|search|impact|timer|money|trophy|crown)$/;
function readStory(ctx,own){const S=ctx.scene||{},all=[own||'',...(S.texts||[]).map(t=>t.text),...(S.signText||[])].join(' \n ').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9?! \n]+/g,' ').replace(/\s+/g,' ');
  const hits=STORIES.filter(([n,re])=>re.test(all));if(hits.some(h=>h[0]==='faking a death'))hits.splice(0,hits.length,...hits.filter(h=>h[0]!=='dying'));
  const known=x=>(x.op==='add_mob'?ctx.mobs:x.op==='add_item'?ctx.items:ctx.stickers||[]).some(m=>m[0]===x.value),there=x=>(x.op==='add_mob'?S.mobs:x.op==='add_item'?[...(S.items||[]),...(S.chars||[]).map(c=>c.hold)]:S.stickers||[])||[];
  // one idea from each story in turn, so three versions tell different parts of it
  const ideas=[];for(let k=0;k<3;k++)for(const[n,re,L]of hits.slice(0,3)){const x=L[k];if(x&&known(x)&&!there(x).includes(x.value)&&!ideas.some(y=>y.value===x.value))ideas.push(x);}
  return{about:hits.slice(0,2).map(h=>h[0]),ideas,asks:/\?|\b(why|how|what|who|wait|secret|mystery|where)\b/.test(all)};}
const busyOf=S=>(S.texts||[]).length+(S.mobs||[]).length+(S.items||[]).length+(S.stickers||[]).length+(S.chars||[]).length+(S.signs||0)>=6;
/* goes over what a vibe wants to add, before it's added */
function sensible(v,extra,i,ctx,story,used){const S=ctx.scene||{},busy=busyOf(S),have=new Set(S.stickers||[]),isProp=e=>/^add_(sticker|mob|item)$/.test(e.op);
  extra=extra.filter(e=>!(e.op==='add_sticker'&&(e.value==='bubble'||have.has(e.value)||e.value==='quest'&&!story.asks))&&!(e.op==='add_item'&&(S.items||[]).includes(e.value)));   // no empty speech bubble, nothing twice, a ? only if there's a question
  if(story.ideas.length&&/^(funny|clickbait|fail|mystery)$/.test(v)){extra=extra.filter(e=>!(e.op==='add_mob'||e.op==='add_item'||e.op==='add_sticker'&&STOCK.test(e.value)));const n=story.ideas.length,x=story.ideas[i%n],pose=extra.find(e=>e.op==='pose');
    if(i<n){extra.push({op:x.op,value:x.value,...(x.op==='add_mob'?{num:null,target:'behind',idx:0}:{num:.64}),story:1});used[i]=x.why;}if(pose&&x.pose&&(i<n||x.pose!=='Run'))pose.value=x.pose;}
  if(busy){let k=0;extra=extra.filter(e=>!isProp(e)||k++<1).filter(e=>!(e.op==='particles'&&extra.some(isProp)));}   // a full picture gets one new thing
  return extra;}

/* ---------- planning ---------- */
/* which character is meant: by name ("alex"), or "the guy on the left" when there are a few */
const charNames=ch=>uniq([ch.name,...(ch.names||[])].filter(Boolean).map(n=>String(n).toLowerCase().replace(/[^a-z0-9_ ]/g,'').trim()).filter(n=>n.length>1));
function whoIn(c,S){const A=S.chars||[];if(!A.length)return null;const t=' '+String(c).toLowerCase().replace(/[’']s\b/g,'').replace(/[^a-z0-9_ ]+/g,' ')+' ';
  if(/ (add|another|second|extra|new|spawn) (a |an |the )?(steve|alex|player|character|guy|person) /.test(t))return null;
  const by=A.filter(ch=>charNames(ch).some(n=>t.includes(' '+n+' ')||t.includes(' '+n+'s ')));if(by.length)return(by.find(ch=>ch.main)||by[0]).id;
  if(A.length<2)return null;const P='(?:guy|person|player|character|one|dude|man|girl|boy)',xs=A.slice().sort((a,b)=>a.x-b.x),m=new RegExp(' (left|right)(?: hand| most)? '+P+' | '+P+' (?:on|at|to) the (?:far )?(left|right) ').exec(t);
  if(m)return(m[1]||m[2])==='left'?xs[0].id:xs[xs.length-1].id;
  if(new RegExp(' other '+P+' ').test(t)&&A.length===2)return A.find(ch=>!ch.main).id;return null;}
/* "undo that, and make it night": go back first, then do the rest */
function undoThen(text){const m=/^\s*(?:(?:no|nah|wait|ok|okay|pls|please)[,.!]*\s+)*(?:undo|revert|take back|go back|scrap|cancel)(?:\s+(?:that|this|it|one|a step|last|the last (?:one|change|thing|prompt)))?\s*(?:[,.;!]+\s*(?:(?:and|then|but|now|also)\s+)*|\s(?:and|then|but)\s+(?:then\s+|also\s+)?)(\S.*)$/is.exec(String(text||''));return m?m[1].trim():null;}
let plan=function(text,ctx){ctx=ctx||{};const S=ctx.scene||{},seed=ctx.seed||0,fixes=[],unknown=[],notes=[];
  LEX=lexicon(ctx);
  const sc={hasChar:!!S.hasChar,world:S.world||'',mobs:S.mobs||[],text:!!(S.texts&&S.texts.length),posed:(S.chars||[]).some(c=>c.main&&c.posed),seed};
  const raw=String(text||'').trim();
  // quoted words stay exactly as typed
  const quotes=[];let t=raw.replace(/["“”]([^"“”]{1,80})["“”]/g,(m,q)=>{quotes.push(q.trim());return' qq'+(quotes.length-1)+' ';});
  // also: title says DAY 100 / call it DAY 100 (no quotes)
  const cut=q=>{const m=/\s+(?:and|then|also|with|plus)\s+(?=[a-z])/.exec(q);return m?[q.slice(0,m.index),q.slice(m.index)]:[q,''];};
  const BADT=/^(?:the\s+)?(top|bottom|left|right|middle|centre|center|front|back|side|corner|red|blue|green|yellow|orange|purple|pink|white|black|gold|golden|bigger|smaller|big|small|pixel|bold|italic|minecraft font)\b/i;
  t=t.replace(/\b(?:add|put|another|new|extra|second)\s+(?:a\s+|some\s+|small\s+)?(?:text|caption|words?|subtitle|label)\s+(?:that\s+|which\s+)?(?:says?|saying|reads?|:)\s*:?\s*([^,.;!?]+)/i,(m,q)=>{if(/^\s*qq\d/.test(q))return m;const[a,rest]=cut(q);quotes.push(a.trim());return' add text qq'+(quotes.length-1)+' '+rest;});
  const STYW=/\b(font|style|styles|uppercase|lowercase|caps|capitals|lines?|colou?rs?|size|large|larger|small|smaller|big|bigger|huge|tiny|bold|italic|outline|glow|glowing|shadow|danger|gold|golden|pop|pixel|comic|bubbly|retro|blocky|rainbow|neon|cyan|aqua|lime|magenta|brown|gray|grey|silver|scarier|funnier|cooler|better|nicer|clearer|readable)\b/i;
  const titleish=q=>{q=q.trim();if(/[A-Z]{2}/.test(q))return true;if(/^(something|anything|be|a|an|more|less|as|two|one|look|fit|match)\b/i.test(q)||STYW.test(q)||/\b\w{3,}er\b$/i.test(q))return false;return true;};
  t=t.replace(/\b(?:change|set|rename|switch|make|turn)\s+(?:the\s+|my\s+)?(?:title|text|caption|words?|heading)\s+(?:to|into|as)\s+(?:say(?:s|ing)?\s+|read(?:s|ing)?\s+)?([^,.;!?]+)/i,(m,q)=>{if(/^\s*qq\d/.test(q)||BADT.test(q.trim())||!titleish(q))return m;const[a,rest]=cut(q);quotes.push(a.trim());return' title says qq'+(quotes.length-1)+' '+rest;});
  t=t.replace(/\b(?:title|text|caption)\s+(?:says?|saying|reads?|should say|to say|that says|which says|=)\s*:?\s*([^,.;!?]+)/i,(m,q)=>{if(/^qq\d/.test(q.trim()))return m;const[a,rest]=cut(q);quotes.push(a.trim());return' title says qq'+(quotes.length-1)+' '+rest;});
  t=t.replace(/\b(?:call it|name it|titled|caption it|write)\s+([^,.;!?]+)/i,(m,q)=>{if(/^\s*qq\d/.test(q)||/\b(something|anything|a title|a caption|the title|it|me)\b/i.test(q.split(/\s+/).slice(0,2).join(' ')))return m;const[a,rest]=cut(q);quotes.push(a.trim());return' title says qq'+(quotes.length-1)+' '+rest;});
  if(!quotes.length){const m=/\b(\d{1,5})\s+(days?|nights?|hours?|years?|deaths?|subs|subscribers)\b(?:\s+(?:in\s+|of\s+)?(hardcore|survival|skyblock|one block|the nether|nether|the end|a cave|minecraft))?/i.exec(t)||/\b(episode|ep|part|day)\s*#?\s*(\d{1,4})\b/i.exec(t);
    if(m&&!/\b(add|spawn|give|put|move|place|build|push|walk|go|zombies?|creepers?|mobs?)\b/i.test(t.slice(Math.max(0,m.index-24),m.index))){const w=m[0].replace(/^ep\b/i,'episode').replace(/^(\d+) (day|night|hour|year|death)\b/i,(x,n,u)=>n+' '+u+(+n===1?'':'s')).toUpperCase().replace(/\bIN THE\b/,'IN THE');quotes.push(w);t=t.slice(0,m.index)+' title says qq'+(quotes.length-1)+' '+t.slice(m.index+m[0].length);}}
  let low=' '+t.toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9 ,.;!?'%$#&+-]/g,' ')+' ';
  low=low.replace(/\b[a-z']+\b/g,w=>SLANG[w]!==undefined?SLANG[w]:w);
  // fix typos word by word
  const ppl=new Set((S.chars||[]).flatMap(charNames).flatMap(n=>n.split(' ')));
  low=low.replace(/\b[a-z]{4,}\b/g,w=>ppl.has(w)?w:correct(w,ctx,fixes));
  const has=re=>re.test(low);

  // whole-message intents first
  const words=low.replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(Boolean);
  if(!words.length&&!quotes.length&&!(ctx.edits&&ctx.edits.length))return chat('empty');
  const onlyChat=words.every(w=>/^(hi|hello|hey|yo|sup|hiya|thanks|thank|you|ty|thx|cool|nice|ok|okay|great|awesome|lol|wow|good|job|spark|please)$/.test(w));
  if(onlyChat&&!quotes.length){if(/thank|ty|thx/.test(low))return chat('thanks');if(/\b(hi|hello|hey|yo|sup|hiya)\b/.test(low))return chat('hello');}
  if(/\b(who are you|what are you|your name|are you (claude|ai|real|a bot))\b/.test(low))return chat('who');
  if(/\b(help|what can you do|how do (i|you)|what do you know|commands|examples?)\b/.test(low)&&words.length<9)return chat('help');
  if(/^\s*(undo|go back|revert|back|undo that|take it back)\s*[.!]*\s*$/.test(low))return{kind:'undo',reply:'Went back to the version before.',versions:[],fixes};
  if(/^\s*(start over|reset|from scratch|back to the start)\s*[.!]*\s*$/.test(low))return{kind:'reset',reply:'Back to where you started.',versions:[],fixes};

  if(/^\s*(delete|remove|clear|erase|get rid of)\s+(everything|all|it all|the whole thing|all of it)\s*[.!]*\s*$/.test(low))return{kind:'edit',versions:[{title:'Cleared',ops:[{op:'remove',target:'all:mob'},{op:'remove',target:'all:item'},{op:'remove',target:'all:sticker'}]}],fixes,unknown,notes:['I kept you and the title. Say “remove the text” too if you want it gone'],vibes:[],surprise:false};
  if(/\b(skin)\b/.test(low)&&!/\b(add|zombie|creeper|mob)\b/.test(low))return chat('skin');
  // replace X with Y / swap X for Y / turn X into Y  →  remove X, add Y
  low=low.replace(/\b(?:replace|swap)\s+(?:the\s+)?([a-z ]{2,30}?)\s+(?:with|for)\s+(?:an?\s+|some\s+)?([a-z ]{2,30}?)(?=[,.;!?]|$| and )/g,' remove the $1, add $2 ');
  low=low.replace(/\b(?:turn|change)\s+(?:the\s+)?([a-z ]{2,24}?)\s+(?:into|to)\s+(?:an?\s+)?([a-z ]{2,24}?)(?=[,.;!?]|$| and )/g,(m,a,b)=>{const mobA=mobOf(a.trim(),ctx),mobB=mobOf(b.trim(),ctx);return mobA&&mobB?' remove the '+a+', add '+b+' ':m;});
  low=low.replace(/\b([a-z]{3,20})\s+instead of\s+(?:the\s+|an?\s+)?([a-z ]{2,20}?)(?=[,.;!?]|$| and )/g,' remove the $2, add $1 ');

  low=low.replace(/\beyes? of ender\b/g,'ender eye');
  low=low.replace(/\btake (?:the |my |his |her |their |your |its )?([a-z ]{2,24}?) (off|away)\b/g,' take off the $1 ');   // take the armour off

  // whole-prompt modifiers
  const surprise=has(/\b(surprise me|random|anything|whatever|idk|you choose|your choice|dealer'?s choice|go wild|make it (better|good|cool|awesome|amazing|pop|nice|great)|improve( it)?|make it look (good|better|cool)|fix it|do your thing|something cool)\b/);
  const bolder=has(/\b(bolder|more intense|even more|crazier|go further|push it|turn it up|more extreme|over the top|go big|dial it up)\b/);
  const calmer=has(/\b(calmer|tone it down|less intense|simpler|cleaner|clean it up|minimal|less busy|too much|declutter)\b/);

  // split into parts
  const clauses=low.split(/[,;.!?]+|\s(?:and then|then|and|also|plus|but|while|with)\s/).map(c=>' '+c.trim()+' ').filter(c=>c.trim());
  const L=[],vibes=[];let last=null;      // last = what "it" refers to
  const exists={mob:k=>sc.mobs.includes(k),item:id=>(S.items||[]).includes(id),sticker:id=>(S.stickers||[]).includes(id)};
  const anyCharRef=CHARREF.test(low);
  let wantChar=false,notNow=false,named=null;const addedNow=new Set();

  for(let c of clauses){let hatW=null;
    // worn on the head: "a creeper head", "a skull on his head", "wearing a pumpkin" (not "tilt the zombie head")
    if(!/\b(bigger|smaller|huge|tiny|tilt|turn|look|looking|nod|rotate|move|title|text|says?)\b/.test(c)){const hm=/\b(?:an? |the |some )?(?:carved )?(creeper|zombie|wither(?: skeleton)?|skeleton|piglin|pumpkin)(?:s|'s)? (?:heads?|skulls?|masks?)\b/.exec(c)||/\b(?:an? |the )?(?:carved )?(pumpkin|jack ?o ?lantern|skull)\b(?= (?:on|over|for|as) (?:my |his |her |their |the |an? )?(?:head|face|hat|helmet|mask)\b)/.exec(c)||/\b(?:wear|wears|wearing|put on|take off|remove) (?:an? |the |my |his |her )?(?:carved )?(pumpkin|skull)\b/.exec(c)||/^\s*(?:give (?:me|him|her|them) )?(?:an? |the )?(skull) ?(?:head|mask|helmet)?\s*$/.exec(c);
      if(hm){hatW=/pumpkin|lantern/.test(hm[1])?'carved_pumpkin':/^wither/.test(hm[1])?'wither_skeleton':hm[1]==='skull'?'skeleton':hm[1];c=c.replace(hm[0],/\b(take off|remove)\b/.test(hm[0])?'take off':' ').replace(/\b(?:on|over|for|as) (?:my |his |her |their |the |an? )?(?:head|face|hat|helmet|mask)\b/,' ').replace(/\s+/g,' ');}}
    const ws=c.trim().split(/\s+/),hasC=re=>re.test(c),L0=L.length,who=whoIn(c,S);if(who)named=who;else if(hasC(/\b(me|my|myself|i)\b/))named=null;
    const neg=hasC(/\b(no|remove|delete|erase|without|take off|take away|get rid of|lose|hide|clear|kill|despawn|minus)\b|\b(don'?t|do not) (want|need|like|add|show|include|use)\b/)&&!hasC(/\bno+b\b/);
    const addV=hasC(/\b(add|put|place|spawn|bring|include|insert|throw in|drop in|give|need|want|show|have|with|there'?s|summon)\b/);
    const addStrong=hasC(/\b(add|spawn|another|more|extra|new|summon|bring|include|insert|second)\b/);
    const holdV=hasC(/\b(hold|holds|holding|wield|wielding|carry|carrying|in (his|her|my|their|your) hand|swinging|swing|grab|grabbing)\b/)||hasC(/\bgive (me|him|her|them|the player|the character)\b/);
    const charR=CHARREF.test(c),textR=TEXTREF.test(c),itR=hasC(/\b(it|that|this|them|those)\b/);
    // numbers
    let num=null;{const m=/\b(\d{1,3})\b/.exec(c);if(m)num=Math.min(6,+m[1]);else for(const w of ws)if(NUMW[w]){num=NUMW[w];break;}}
    // where and how big
    const posX=who&&hasC(/\b(on|at|to) the (far )?(left|right)\b|\b(left|right) (guy|person|player|character|one|dude|man|girl|boy)\b/)&&!hasC(/\b(move|put|place|shift|slide)\b/)?null:hasC(/\bfar left\b/)?.12:hasC(/\bfar right\b/)?.88:hasC(/\bleft\b/)?.25:hasC(/\bright\b/)&&!hasC(/\bright (now|away)\b/)?.75:hasC(/\b(center|middle)\b/)?.5:null;
    const posY=hasC(/\b(top|above|up high|sky)\b/)?.2:hasC(/\b(bottom|below|ground|floor)\b/)?.82:null;
    const front=hasC(/\b(in front|front of)\b/),behind=hasC(/\bbehind\b/);
    const very=hasC(/\b(very|really|super|way|much|massive|giant|gigantic|enormous|huge)\b/);
    const size=hasC(/\b(bigger|larger|huge|giant|massive|gigantic|enormous|big|grow|enlarge|scale up)\b/)?(very?1.5:1.3):hasC(/\b(smaller|tiny|little|shrink|small|mini|scale down)\b/)?(very?.6:.75):null;
    const col=ws.map(w=>COLOR[w]).find(Boolean);const colW=ws.find(w=>COLOR[w]);
    const notV=hasC(/\b(not|less|isn'?t|never|don'?t make|do not make|shouldn'?t)\b/)&&!hasC(/\benough\b/);   // "not scary", "dont make it dark"
    // things named in this part
    const found={world:null,mood:null,part:null,sticks:[],mobs:[],items:[],pose:null,mat:null,piece:null,missing:[]};
    for(let i=0;i<ws.length;i++){let r;
      if((r=look(MISSING,ws,i))&&!look(mobTable(ctx),ws,i)){found.missing.push(r[0]);i+=r[1]-1;continue;}
      if((r=look(mobTable(ctx),ws,i))){found.mobs.push({k:r[0],plural:/s$|men$/.test(r[2])&&!/^(sheep|silverfish)$/.test(r[2])});i+=r[1]-1;continue;}
      if((r=look(itemTable(ctx),ws,i))&&r[1]>1){found.items.push({id:r[0],plural:/s$/.test(r[2])});i+=r[1]-1;continue;}
      if((r=look(STICK,ws,i))&&r[1]>1){found.sticks.push(r[0]);i+=r[1]-1;continue;}
      if((r=look(PART,ws,i))&&r[1]>1){found.part=r[0];i+=r[1]-1;continue;}
      if(ws[i]==='the'&&ws[i+1]==='end'&&/^(of|result)$/.test(ws[i+2]||'')){i+=2;continue;}
      if((r=look(WORLD,ws,i))&&r[1]>1){found.world=r[0];i+=r[1]-1;continue;}
      const w=ws[i];
      if(VIBE_ADJ[w]){if(/^(title|text|caption|heading|headline|name)$/.test(ws[i+1]||'')||/^(title|text|caption)$/.test(ws[i+2]||'')&&ws[i+1]&&!VIBE_ADJ[ws[i+1]]){found.titleVibe=VIBE_ADJ[w];continue;}if(notV)found.unvibe=true;else vibes.push(VIBE_ADJ[w]);continue;}
      if(MATS[w]&&!look(itemTable(ctx),ws,i)?.[2]?.includes(' ')){found.mat=MATS[w];found.matItem=itemTable(ctx)[w]||null;const pc=PIECE[ws[i+1]];if(pc){found.piece=pc;i++;}continue;}
      if(PIECE[w]&&!found.piece&&ws[i-1]&&MATS[ws[i-1]])continue;
      if(w==='end'&&!hasC(/\bthe end\b/))continue;
      if(w==='snow'&&hasC(/\b(falling|snowing|particles?|flakes|add snow|more snow|with snow|some snow)\b/)){found.part='snow';continue;}
      if(w==='dark'&&(found.world||ws.some(x=>WORLD[x]&&x!=='dark'))){found.mood='Moody';continue;}
      if(w==='lava'&&hasC(/bucket/))continue;
      if((w==='heart'||w==='hearts')&&hasC(/\b(sticker|icon|emoji|a heart|big heart)\b/)){found.sticks.push('heartv');continue;}
      if((w==='fire'||w==='flame'||w==='flames')&&hasC(/\b(sticker|icon|emoji)\b/)){found.sticks.push('flame');continue;}
      if(w==='sparkle'&&!hasC(/particles?/)){found.sticks.push('sparkle');continue;}
      if(w==='totem'&&!hasC(/\bpop|particles?\b/)){const it=itemTable(ctx).totem||itemTable(ctx)['totem of undying'];if(it){found.items.push({id:it,plural:false});continue;}}
      if((w==='money'||w==='cash'||w==='rich')&&hasC(/\b(make it|vibe|theme|mood|feel|look)\b/)){vibes.push('rich');continue;}
      if(VIBE_NOUN[w]&&(hasC(/\b(make it|vibe|theme|themed|mood|feel|style|look|kind of|more)\b/)||/^(boom|hardcore|speedrun|clickbait)$/.test(VIBE_NOUN[w])&&(hasC(/\b(add|about|thumbnail|video|series|episode|want|need|do|make)\b/)||ws.length<=3))&&!(STICK[w]&&addV)){vibes.push(VIBE_NOUN[w]);continue;}
      if((w==='clock'||w==='timer')){found.sticks.push('timer');continue;}
      if(w==='x'&&!hasC(/\b(x mark|an x|big x|red x|the x|add x|x on)\b/))continue;
      if(w==='glow'&&hasC(/\beyes?\b/))continue;
      if(w==='right'&&hasC(/\bright (now|away)\b/))continue;
      if(WORLD[w]&&!found.world){found.world=WORLD[w];continue;}
      if(MOOD[w]&&!found.mood&&!(textR&&/^(pop|cartoon|cartoony|golden|bright)$/.test(w))){found.mood=MOOD[w];continue;}
      if(PART[w]&&!found.part){found.part=PART[w];continue;}
      if(POSE[w]&&(/^(stop|stops|quit|not|without|dont|never)$/.test(ws[i-1]||'')||/^(instead of|rather than|no longer|stop him|stop her|stop them)$/.test(ws.slice(Math.max(0,i-2),i).join(' ')))){found.unpose=true;continue;}
      if(POSE[w]&&found.pose&&w!=='hi'&&!look(mobTable(ctx),ws,i+1)){found.pose=joinPoses(found.pose,POSE[w]);continue;}
      if(POSE[w]&&!found.pose&&!(w==='hi')){if((w==='battle'||w==='fight'||w==='attack')&&found.mobs.length&&!charR){found.pose=POSE[w];continue;}found.pose=POSE[w];continue;}
      if(STICK[w]){if(WEAK.has(w)&&!(addV||hasC(/\b(sticker|icon|emoji)\b/)||(w==='circle'&&/^(the|it|him|her|me|them)$/.test(ws[i+1]||''))))continue;found.sticks.push(STICK[w]);continue;}
      if((r=look(itemTable(ctx),ws,i))){found.items.push({id:r[0],plural:/s$/.test(r[2])});i+=r[1]-1;continue;}
      if(w.length>=4&&!COMMON.has(w)&&!LEX.has(w)&&!/^qq\d/.test(w)&&!COLOR[w]&&!NUMW[w])unknown.push(w);}
    const P=o=>{L.push(o);};
    if(notV&&found.world){if(S.world===found.world)P({op:'world',value:found.world==='plains'?'forest':'plains'});else notNow=true;found.world=null;}
    if(notV&&found.mood){found.mood=null;found.unvibe=true;}
    if(found.unvibe){P({op:'mood',value:'none'});if(S.eyes)P({op:'glow_eyes',target:'char',value:'none'});}
    const subj=()=>{ // what a size / move / flip / colour change is about
      if(textR)return'text';
      if(found.mobs.length&&!addStrong)return'mob:'+found.mobs[0].k;
      if(found.items.length&&exists.item(found.items[0].id)&&!addStrong)return'item:'+found.items[0].id;
      if(found.sticks.length&&exists.sticker(found.sticks[0])&&!addStrong)return'sticker:'+found.sticks[0];
      if(charR)return'char';if(itR&&last)return last;return last||(sc.hasChar?'char':'text');};

    // a missing mob: say so, and use the closest one we have
    for(const m of found.missing){notes.push(`I don’t have ${m[1]} yet`+(m[0]?`, so I used ${mobName(m[0],ctx,1)} instead`:''));if(m[0]&&!neg)found.mobs.push({k:m[0],plural:false});}

    // quoted words
    const qm=c.match(/qq(\d+)/g)||[];
    for(const q of qm){const s=quotes[+q.slice(2)];if(!s)continue;
      if(hasC(/\b(add|another|new|second|extra|subtitle|small text|also says)\b/)&&!hasC(/\btitle says\b/)&&sc.text)P({op:'add_text',value:s.toUpperCase(),num:posY||.82,say:'added “'+s.toUpperCase()+'”'});
      else P({op:'text',target:'text',value:s,say:'changed the title to “'+s+'”'});last='text';}
    // write me a title
    const wantsTitle=!qm.length&&(hasC(/\b(title|caption|text|heading|headline)\b/)&&(hasC(/\b(add|give|write|make up|make a|come up|suggest|need|better|new|catchy|clickbait|funny|cool|good|different|generate|another|some|change the|swap the|rename)\b/))||hasC(/\b(clickbait|catchy) (title|text)\b/))&&!neg&&!hasC(/\b(bigger|big|large|larger|huge|smaller|small|tiny|move|color|colou?r|font|comic|bubbly|retro|blocky|danger|style|pixel|tilt|rotate|flip|top|bottom|left|right|red|blue|green|yellow|orange|purple|pink|white|black|gold|golden)\b/);
    if(wantsTitle){const topic=(/\b(?:about|saying|for|like)\s+(?:my |a |an |the )?([a-z0-9 ']{3,40})/.exec(c)||[])[1];
      P({op:'gen_title',topic:topic&&topic.trim(),vibe:found.titleVibe||vibes[vibes.length-1],add:!sc.text});last='text';}

    // things you wear, not things you hold
    const wearE=/\b(elytra|elytras|wings)\b/.test(c)&&!/\b(hold|holding|hand|title|text|says?)\b/.test(c),wearT=/\bturtle (shell|helmet|hat)\b/.test(c);if(wearE)found.items=found.items.filter(x=>x.id!=='elytra');if(wearT){found.piece=null;found.mobs=found.mobs.filter(m=>(m.k||m.id||m)!=='turtle');}
    // the world and the light
    if(found.world&&!neg){P({op:'world',value:found.world,vague:/\bdark\b/.test(c)&&found.world==='night'});}
    if(found.mood){P(neg?{op:'mood',value:'none'}:{op:'mood',value:found.mood});}
    else if(neg&&hasC(/\b(filter|mood|colou?r grade|effects?|lighting)\b/))P({op:'mood',value:'none'});
    if(found.part==='smoke')P(neg?{op:'particles',value:'nofog'}:{op:'particles',value:'smoke',...(hasC(/\b(behind|in the back)\b/)?{back:true}:hasC(/\bin front\b/)?{back:false,front:true}:hasC(/\b(more|thicker|heavier|denser)\b/)?{rel:1}:hasC(/\b(less|thinner|lighter)\b/)?{rel:-1}:{})});
    else if(found.part)P(neg?{op:'particles',value:'none'}:{op:'particles',value:found.part});
    else if(neg&&hasC(/\bparticles?\b/))P({op:'particles',value:'none'});

    // mobs
    for(const m of found.mobs){
      // "the zombie" after "at / to / near", or one added earlier in this message, is pointing at it, not adding another
      const ref=new RegExp('\\b(at|to|toward|towards|near|next to|beside|behind|on|from) (the |that |those )?'+mobName(m.k,ctx,1).split(' ')[0]).test(c)||(addedNow.has(m.k)&&new RegExp('\\b(the|that|it|those) '+mobName(m.k,ctx,1).split(' ')[0]).test(c));
      if(!neg&&ref&&!addStrong&&(found.sticks.length||addedNow.has(m.k)||exists.mob(m.k))&&!(posX!=null||size)){last='mob:'+m.k;continue;}
      if(neg){P({op:'remove',target:(m.plural||hasC(/\ball\b/)?'all:mob:':'mob:')+m.k,say:'removed the '+mobName(m.k,ctx,m.plural?2:1)});continue;}
      const moveOnly=exists.mob(m.k)&&!addStrong&&(posX!=null||size||hasC(/\b(flip|turn around|move)\b/));
      if(moveOnly){const tg='mob:'+m.k;if(posX!=null)P({op:'move',target:tg,num:posX});if(size)P({op:'scale',target:tg,num:size});if(hasC(/\b(flip|turn around)\b/))P({op:'flip',target:tg});last=tg;continue;}
      const n=num||(m.plural?3:1);
      addedNow.add(m.k);for(let k=0;k<n;k++){const x=posX!=null?Math.max(.06,Math.min(.94,posX+(k-(n-1)/2)*.1)):null;P({op:'add_mob',value:m.k,num:x,target:front?'front':'behind',idx:k});}
      if(size)P({op:'scale',target:'last',num:size});last='mob:'+m.k;}

    if(found.mat&&found.matItem&&!found.piece&&!ARMW.test(c)&&!/\b(full|fully|decked out|all)\s+(?:in\s+)?(netherite|diamond|iron|gold|golden|chain|chainmail|leather|copper)\b/.test(c)&&(addV||holdV)&&!/\b(dress|wear|wearing|put on|suit)\b/.test(c)){found.items.push({id:found.matItem,plural:false});found.mat=null;}
    if(found.pose==='Point'&&found.sticks.some(s=>s==='arrow'||s==='curve')&&!charR)found.pose=null;
    // items: in the hand, or floating in the picture
    for(const it of found.items){
      if(neg){P(S.hold===it.id?{op:'hold',target:'char',value:'none'}:{op:'remove',target:'item:'+it.id});continue;}
      const holdIt=sc.hasChar&&HOLDABLE.test(it.id)&&(holdV||(!addV&&(charR||anyCharRef))||(hasC(/\bgive\b/)&&!hasC(/\bgive (it|the picture|the thumbnail)\b/)))&&!(num>1)&&!it.plural;
      if(holdIt){P({op:'hold',target:'char',value:it.id});last='char';wantChar=true;continue;}
      const n=num||(it.plural?3:1);for(let k=0;k<n;k++)P({op:'add_item',value:it.id,num:posX!=null?posX+(k-(n-1)/2)*.1:pick([.78,.86,.7,.92,.64,.8],k),y:posY});
      if(size)P({op:'scale',target:'last',num:size});last='item:'+it.id;}

    // stickers
    for(const s of uniq(found.sticks)){
      if(neg){P({op:'remove',target:'all:sticker:'+s});continue;}
      if(exists.sticker(s)&&!addStrong&&(posX!=null||size)){const tg='sticker:'+s;if(posX!=null)P({op:'move',target:tg,num:posX});if(size)P({op:'scale',target:tg,num:size});last=tg;continue;}
      const at=(/\b(?:at|to|on|toward|towards|near)\s+(?:the\s+)?([a-z ]{3,20})/.exec(c)||[])[1];const atMob=at&&mobOf(at.trim(),ctx);
      P({op:'add_sticker',value:s,num:posX!=null?posX:(s==='arrow'||s==='curve')?.6:s==='ring'||s==='scribble'?.5:.5,y:posY,aim:atMob?'mob:'+atMob:(at&&/me|player|character|him|her/.test(at)?'char':at&&/title|text/.test(at)?'text':null)});last='sticker:'+s;}

    // the character
    if(wearE){P({op:'armor_piece',target:'char',value:'chest:'+(neg?'none':'elytra')});wantChar=true;last='char';}if(wearT){P({op:'armor_piece',target:'char',value:'helmet:'+(neg?'none':'turtle_scute')});wantChar=true;last='char';}
    if(found.unpose&&!found.pose&&!neg){P({op:'pose',target:'char',value:'Stand',un:1});wantChar=true;last='char';}
    if(hatW){P({op:'armor_piece',target:'char',value:'helmet:'+(neg?'none':'hat_'+hatW)});wantChar=true;last='char';}
    if(found.pose&&!neg){P({op:'pose',target:'char',value:found.pose});wantChar=true;last='char';}
    if(found.mat&&(found.piece||ARMW.test(c)||/\b(full|fully|decked out|all) (?:in )?(netherite|diamond|iron|gold|golden|chain|chainmail|leather|copper)\b/.test(c)||(!textR&&!found.items.length&&(charR||/\b(dress|wear|wearing|put on|suit up)\b/.test(c))))){
      if(neg)P({op:'armor',target:'char',value:'none'});else if(found.piece)P({op:'armor_piece',target:'char',value:found.piece+':'+found.mat});else P({op:'armor',target:'char',value:found.mat});wantChar=true;last='char';}
    else if(ARMW.test(c)&&neg)P({op:'armor',target:'char',value:'none'});
    else if(found.piece&&neg)P({op:'armor_piece',target:'char',value:found.piece+':none'});
    if(hasC(/\b(enchant|enchanted|glint|shiny|glowing armou?r)\b/)&&!neg){const s=found.items.length?'last':found.mat||ARMW.test(c)||charR?'char':subj();P({op:'enchant',target:s,value:s==='char'&&found.piece?found.piece:null});}
    // eyes: "normal eyes", "make his eyes not glow", "eyes off" and "why are the eyes red" all mean stop glowing; "change the eyes to blue" doesn't
    const eyeR=hasC(/\beyes?\b/)&&!found.items.some(x=>/eye/.test(x.id)),eyeTo=hasC(/\b(to|be) (glow(ing)? )?(red|orange|yellow|green|lime|blue|cyan|aqua|purple|pink|white|glow|glowing)\b/)&&!hasC(/\b(not|never)\b|n'?t\b/);
    if(eyeR&&!eyeTo&&(neg||hasC(/\b(normal|normally|regular|default|ordinary|original|natural|human|usual|plain|old|off|not|never|stop|undo|reset|fix|why|black|brown)\b|\b(do|does|is|are|should|did)n'?t\b/)))P({op:'glow_eyes',target:'char',value:'none'});
    else if(!eyeR&&S.eyes&&hasC(/\b(glow|glowing)\b/)&&(neg||hasC(/\b(stop|off|not)\b/))&&!textR&&!found.items.length&&!found.mat&&!ARMW.test(c))P({op:'glow_eyes',target:'char',value:'none'});
    else if(who&&!textR&&hasC(/\b(glow|glowing)\b/)&&!found.mat&&!found.items.length&&!ARMW.test(c)&&!neg)P({op:'glow_eyes',target:'char',value:col&&colW!=='gold'?col:'#FF3030'});
    else if(eyeR){if(col||hasC(/\b(glow|glowing|laser|evil|creepy)\b/))P({op:'glow_eyes',target:'char',value:col&&colW!=='gold'?col:hasC(/\bherobrine\b/)?'#FFFFFF':'#FF3030'});}
    if(hasC(/\bherobrine\b/)&&!hasC(/\beyes?\b/))P({op:'glow_eyes',target:'char',value:'#FFFFFF'});
    if(hasC(/\b(hand empty|empty hand|empty hands|put (it|that) away|drop (it|the item))\b/)||(neg&&hasC(/\b(item in|holding|what (he|she|they)'?s holding)\b/)))P({op:'hold',target:'char',value:'none'});
    if(hasC(/\b(another|second|extra|new|2nd|more) (player|character|guy|person|me|steve|alex)\b/)||hasC(/\badd (a |an )?(player|character|guy|person|steve|alex|me)\b/))P({op:'add_char',num:posX!=null?posX:.7});

    // the title's look
    if(textR&&!qm.length&&!wantsTitle){
      if(neg&&!hasC(/\b(stroke|outline|shadow)\b/)){P({op:'remove',target:hasC(/\ball\b/)?'all:text':'text',say:'removed the title'});}
      else{
        const st=hasC(/\b(gold|golden)\b/)?'Gold':hasC(/\b(pixel|minecraft|blocky|8-bit|8bit|retro)\b/)?'Pixel':hasC(/\b(pop|bubbly|cartoon|comic)\b/)?'Pop':hasC(/\b(danger|warning)\b/)?'Danger':hasC(/\b(classic|impact|normal|plain)\b/)?'Classic':hasC(/\b(nametag|name tag)\b/)?'Nametag':null;
        if(st)P({op:'text_style',target:'text',value:st});else if(col)P({op:'text_color',target:'text',value:col,say:'made the title '+colW});
        if(size)P({op:'text_size',target:'text',num:size});
        if(posY!=null)P({op:'move_y',target:'text',num:posY});if(posX!=null&&!found.mobs.length)P({op:'move',target:'text',num:posX});
        if(hasC(/\b(tilt|tilted|rotate|rotated|angle|slanted|crooked)\b/))P({op:'rotate',target:'text',num:hasC(/\bright\b/)?8:-8});
        if(hasC(/\b(straight|straighten|level)\b/))P({op:'rotate',target:'text',num:0});
        last='text';}}

    // moving, sizing and flipping whatever this part is about
    if(!textR){const s=found.mobs.length||found.items.length||found.sticks.length?null:subj();
      if(s&&size&&!found.mobs.length&&!found.items.length&&!found.sticks.length)P({op:s==='text'?'text_size':'scale',target:s,num:size});
      if(s&&posX!=null&&hasC(/\b(move|put|place|shift|slide|go|over)\b/)&&!found.mobs.length)P({op:'move',target:s,num:posX});
      if(s&&posY!=null&&hasC(/\b(move|put|place|shift|slide|raise|lower)\b/))P({op:'move_y',target:s,num:posY});
      if(s&&hasC(/\b(tilt|rotate|lean|spin)\b/)&&!hasC(/\b(camera|view|angle|background)\b/))P({op:'rotate',target:s,num:hasC(/\bright\b/)?12:-12});
      if(hasC(/\b(upside down)\b/))P({op:'flip_v',target:s||'char'});
      else if(hasC(/\b(flip|turn (?:me |him |her |it |them )?around|face the other way|look the other way|facing (left|right))\b/)&&!hasC(/\b(everything|all|whole|layout|picture|thumbnail|scene)\b/))P({op:'flip',target:s||'char'});}
    if(hasC(/\b(mirror|swap sides|switch sides|other side|flip (everything|the whole|the layout|the picture|it all))\b/))P({op:'mirror'});
    if(hasC(/\b(blurr?y|blur|blurred|out of focus|depth of field|bokeh)\b/))P({op:'fx',value:'dof',num:neg||hasC(/\b(no blur|unblur|un-blur|sharp|sharper|not blurr?y|not blurred|less blurr?y|less blur|too blurr?y|without blur)\b/)?0:8});
    else if(hasC(/\b(sharp|sharper|in focus)\b/)&&hasC(/\b(background|world|scene|behind)\b/))P({op:'fx',value:'dof',num:0});
    const briOK=!textR&&!found.items.length&&!found.mat&&!hasC(/\b(text|title|words?|letters|font|armou?r|sword|item|skin|eyes?|sticker|arrow)\b/);
    if(!briOK);else if(hasC(/\b(brighter|brighten|lighter|more light|lighten)\b/))P({op:'fx',value:'bri',num:.12,rel:1});else if(hasC(/\b(darker|darken|dimmer|less light)\b/))P({op:'fx',value:'bri',num:-.12,rel:1});
    if(hasC(/\b(zoom in|closer|close up|closeup)\b/))P({op:'scale',target:'char',num:1.25});
    if(hasC(/\b(zoom out|further away|farther|far away|wide shot)\b/))P({op:'scale',target:'char',num:.8});
    if(hasC(/\b(camera|angle|view|background)\b/)&&hasC(/\b(rotate|turn|spin|change|different|new|other|move|swing)\b/)&&!found.world)P({op:'camera',num:(S.yaw||0)+70,choice:[70,140,-70]});
    if(charR&&!found.pose&&!found.mat&&!found.items.length&&!textR&&!wantChar&&!addV)last='char';
    if(named)for(const o of L.slice(L0)){if(o.target==='char')o.target=named;else if(o.op==='add_mob'&&o.num==null)o.near=named;}
  }

  // putting the eyes back has one right answer: no other takes on it, and nothing to do if they're normal already
  const eyesBack=L.length>0&&L.every(o=>o.op==='glow_eyes'&&o.value==='none')&&!vibes.length&&!surprise&&!bolder&&!calmer;
  if(eyesBack&&S.eyes===false)return{kind:'chat',reply:'The eyes are normal already, so I left everything alone.',versions:[],fixes,unknown,done:true};
  // need a character but there isn't one
  if(!sc.hasChar&&(wantChar||L.some(o=>o.target==='char'))&&ctx.canAddChar)L.unshift({op:'add_char',num:.32});
  if(calmer)L.push({op:'particles',value:'none'},{op:'mood',value:pick(['Cinematic','none','Warm'],seed)},{op:'remove',target:'all:sticker'});

  // what the title says steers everything Spark picks by itself
  const own=L.find(o=>o.op==='text'),R=readTitle(own?own.value:titleIn(ctx),ctx);sc.look=vibes[0]&&LOOKS[vibes[0]]?vibes[0]:R.vibe;
  const story=readStory(ctx,own&&own.value),used=[];
  // build the versions
  const n=eyesBack?1:Math.max(1,Math.min(3,ctx.n||3)),vs=uniq(vibes);
  if(!L.length&&!vs.length&&!surprise&&!bolder&&!(ctx.edits&&ctx.edits.length&&(!raw||/^\s*(more|keep going|continue|more like (this|that)|do your thing)\s*[.!]*\s*$/i.test(raw)))){
    if(notNow)return{kind:'chat',reply:'It isn’t like that now, so I left everything alone.',versions:[],fixes,unknown,done:true};
    if(/\beyes?\b/.test(low))return{kind:'chat',reply:'I can make the eyes glow in any colour, or put them back to normal. Try “blue eyes” or “normal eyes”.',versions:[],fixes,unknown,done:true};
    const why=unknown.length?` I don’t know “${unknown.slice(0,3).join('”, “')}” yet.`:'';
    return{kind:'chat',reply:'I didn’t catch what to change.'+why+' I know worlds, moods, vibes (scary, funny, epic…), mobs, items, poses, armour, stickers, particles and title words. Try “make it night and add a zombie behind me”.',versions:[],fixes,unknown,miss:true};}
  const surpriseVibes=surprise?[pick(['epic','scary','funny','clickbait','chill','pvp','rich'],seed),pick(['funny','chill','epic','scary','mystery','win'],seed+3),pick(['clickbait','scary','epic','party','speedrun'],seed+5)]:null;
  if(surpriseVibes&&(vibes[0]||R.vibe)&&KIN[vibes[0]||R.vibe]){surpriseVibes.splice(0,3,...KIN[vibes[0]||R.vibe]);if(!vibes[0])notes.push(`your title reads as ${{win:'a win',fail:'a fail',boom:'an explosion',love:'a love story',party:'a party',mystery:'a mystery',pvp:'a fight',speedrun:'a speedrun',rich:'getting rich',hardcore:'a survival challenge'}[R.vibe]||R.vibe}, so I matched that`);R.said=1;}
  if(surpriseVibes&&surpriseVibes[1]===surpriseVibes[0])surpriseVibes[1]='mystery';if(surpriseVibes&&surpriseVibes[2]===surpriseVibes[0])surpriseVibes[2]='win';
  // "stop running and point": just the pointing. Everything else asked for at once is one pose
  if(L.some(o=>o.op==='pose'&&!o.un))for(let i=L.length-1;i>=0;i--)if(L[i].un)L.splice(i,1);L.forEach(o=>delete o.un);{const m=mergePoses(L);L.splice(0,L.length,...m);}
  const out=[];
  for(let i=0;i<n;i++){let ops=[],tag='';
    const myV=surpriseVibes?[surpriseVibes[i]]:vs;
    // what you asked, with choices made differently in each version
    for(const o of L){if(o.op==='gen_title'){ops.push(titleOp(o,i,sc,ctx,myV,L));continue;}
      if(o.op==='world'&&o.vague&&i>0){ops.push({op:'world',value:pick(['night','cave','end'],i)});continue;}
      if(o.op==='camera'&&o.choice){ops.push({op:'camera',num:(S.yaw||0)+pick(o.choice,i)});continue;}
      const c={...o};delete c.vague;delete c.choice;ops.push(c);}
    // vibes: a bundle each, explicit asks win
    for(const v of myV){const A=S.chars||[],armed=/^(scary|pvp|epic|hardcore)$/.test(v)&&A.length>1&&A.find(ch=>/sword|axe|trident|bow|mace/.test(ch.hold||'')),F=A.find(ch=>ch.id===named)||armed||A.find(ch=>ch.main);
      let extra=sensible(v,vibeOps(v,i,sc),i,ctx,story,used).map(e=>e.target==='char'?{...e,vb:1,target:F&&(A.length>1||named)?F.id:'char'}:e);
      if(F)extra=extra.filter(e=>!(e.op==='pose'&&F.posed)&&!(e.op==='hold'&&F.hold));   // a pose you made by hand stays
      if(named&&F&&F.id===named&&extra.some(e=>e.op==='glow_eyes'))for(const ch of A)if(ch.eyes&&ch.id!==named)extra.push({op:'glow_eyes',target:ch.id,value:'none'});   // only the one you named is the creepy one
      const isP=t=>t==='char'||A.some(ch=>ch.id===t);
      for(const e of extra){if(isP(e.target)&&ops.some(x=>x.op===e.op&&x.target==='char'&&!x.vb))continue;if(e.op==='add_sticker'||e.op==='add_item'||e.op==='add_mob'){if(ops.some(x=>x.op===e.op&&x.value===e.value))continue;}
        else if(ops.some(x=>x.op===e.op&&(x.target||'')===(e.target||'')))continue;ops.push(e);}}
    // and what it names is in the picture: a title about the Nether gets the Nether, a title about a zombie gets a zombie
    if(myV.length&&sc.text&&!own){const add=e=>ops.push({...e,x:1});
      if(R.world&&!L.some(o=>o.op==='world')){ops=ops.filter(o=>o.op!=='world');if(R.world!==sc.world)add({op:'world',value:R.world});}
      if(R.mob&&!sc.mobs.includes(R.mob)&&!ops.some(o=>o.op==='add_mob'&&o.value===R.mob))add({op:'add_mob',value:R.mob,num:null,target:'behind',idx:0});
      const lk=LOOKS[myV[0]];if(lk&&!ops.some(o=>/^text_(style|color)$/.test(o.op)))add({op:'text_style',target:'text',value:pick(lk.style,i)});}
    if(surprise&&!sc.text&&!ops.some(o=>o.op==='text'||o.op==='gen_title'||o.op==='add_text'))ops.push(titleOp({op:'gen_title',add:true},i,sc,ctx,myV,L));
    if(myV[0]&&(surprise||!L.length))tag=VIBE_NAME[myV[0]];
    // hand edits: keep going the same way
    if(ctx.edits&&ctx.edits.length&&i>0)ops.push(...fromEdits(ctx.edits,i,sc).map(o=>({...o,x:1})));
    // make version 2 and 3 different even when the ask was exact
    const asked=new Set(L.map(o=>o.op+'|'+(o.target||'')));
    if(bolder&&!surprise&&!vs.length){ops=merge(ops,amplify(ops,sc,seed+i),asked);if(i===1)ops=merge(ops,twist(ops,sc,seed,asked),asked);tag=i?'bolder':'';}
    else{
      if(i===1&&!surprise&&sameAs(ops,out[0]&&out[0].ops)){ops=merge(ops,twist(ops,sc,seed,asked),asked);tag='another take';}
      if(i===2&&!surprise&&!vs.length){ops=merge(ops,amplify(ops,sc,seed),asked);tag='bolder';}}
    if(!ops.length)continue;
    const key=JSON.stringify(ops.map(o=>[o.op,o.value,o.num,o.target]));if(out.some(v=>v.key===key))continue;
    out.push({key,ops,title:titleOf(ops,tag,ctx)});}
  out.forEach(v=>delete v.key);
  if(used.length&&story.about.length){if(R.said)notes.splice(notes.findIndex(n=>/so I matched that$/.test(n)),1);notes.push(`your picture is about ${story.about.join(' and ')}, so I went with ${uniq(used.filter(Boolean)).join('; ')}`);}
  return{kind:'edit',versions:out,fixes,unknown,notes,vibes:vs,surprise:!!surprise};}

/* versions 2 and 3 for operations that came from the language model (rb-llm.js): the same variations as above */
function expand(ops,ctx){const S=ctx.scene||{},seed=ctx.seed||0,sc={hasChar:!!S.hasChar,world:S.world||'',mobs:S.mobs||[],text:!!(S.texts&&S.texts.length),posed:(S.chars||[]).some(c=>c.main&&c.posed),seed,look:readTitle(titleIn(ctx),ctx).vibe},n=Math.max(1,Math.min(3,ctx.n||3));
  const asked=new Set(ops.map(o=>o.op+'|'+(o.target||''))),out=[{title:titleOf(ops,'',ctx),ops}];
  if(n>1){const b=merge(ops,twist(ops,sc,seed,asked),asked);out.push({title:titleOf(b,'another take',ctx),ops:b});}
  if(n>2){const b=merge(ops,amplify(ops,sc,seed),asked);out.push({title:titleOf(b,'bolder',ctx),ops:b});}
  return{kind:'edit',versions:out,fixes:[],unknown:[],notes:[],vibes:[],surprise:false,llm:true};}
function sameAs(a,b){return b&&JSON.stringify(a)===JSON.stringify(b);}
// merge extra ops in: same single-value op on the same thing is replaced, never what you asked for
const SINGLE=/^(world|mood|particles|text_style|text_color|text_size|pose|armor|hold|camera|glow_eyes)$/;
function merge(ops,extra,asked){let o=ops.slice();for(const e0 of extra){const e={...e0,x:1};const k=e.op+'|'+(e.target||'');if(asked&&asked.has(k))continue;
    if(SINGLE.test(e.op))o=o.filter(x=>!(x.op===e.op&&(x.target||'')===(e.target||'')));o.push(e);}return o;}
// another take: change things you didn't ask about (angle, pose, layout, title look, particles)
function twist(ops,S,seed,asked){const free=k=>!asked||!asked.has(k),c=[],lk=LOOKS[S.look]||{};
  if(free('camera|'))c.push({op:'camera',num:(S.yaw||0)+pick([70,140,-70],seed)});
  if(S.hasChar&&!S.posed&&free('pose|char')&&!(asked&&[...asked].some(k=>k.startsWith('pose|'))))c.push({op:'pose',target:'char',value:pick(lk.pose||['Point','Cheer','Shocked','Fight','Wave'],seed+1)});
  if(ops.some(o=>o.op==='add_mob'||o.op==='add_item')||S.mobs.length)c.push({op:'mirror'});
  if(S.text&&free('text_style|text'))c.push({op:'text_style',target:'text',value:pick(lk.style||['Pop','Gold','Pixel','Danger'],seed)});
  if(free('particles|')&&!ops.some(o=>o.op==='particles'))c.push({op:'particles',value:pick(lk.part||['sparkles','embers','dust'],seed+2)});
  if(!c.length)return[{op:'mirror'}];
  const a=pick(c,seed),b=pick(c.filter(x=>x!==a),seed+1);return b?[a,b]:[a];}
function amplify(ops,S,seed){const a=[],lk=LOOKS[S.look]||{};const m=ops.find(o=>o.op==='mood');
  if(!m||m.value!=='Horror')a.push({op:'mood',value:pick(lk.mood||['Epic','Blockbuster','Cinematic'],seed)});
  if((S.text||ops.some(o=>o.op==='text'||o.op==='add_text'))&&!ops.some(o=>o.op==='text_size'))a.push({op:'text_size',target:'text',num:1.18});
  if(!ops.some(o=>o.op==='particles'))a.push({op:'particles',value:m&&m.value==='Horror'?'smoke':pick(lk.part||['sparkles','embers','glyphs'],seed+4)});
  if(S.hasChar)a.push({op:'scale',target:'char',num:1.12});return a;}
function fromEdits(edits,i,S){const k=new Set(edits.map(e=>e.k)),a=[];
  if(k.has('world')){const w=edits.find(e=>e.k==='world').to;a.push({op:'world',value:pick(NEAR[w]||['night'],i)});}
  if(k.has('pose')&&S.hasChar&&!S.posed)a.push({op:'pose',target:'char',value:pick(['Fight','Point','Cheer','Shocked'],i)});
  if(k.has('move'))a.push({op:'mirror'});if(k.has('style'))a.push({op:'text_style',target:'text',value:pick(['Gold','Pop','Danger','Pixel'],i)});
  if(k.has('mood'))a.push({op:'mood',value:pick(['Epic','Cinematic','Blockbuster'],i)});
  if(k.has('add')&&!a.length)a.push({op:'scale',target:'char',num:1.1});
  if(!a.length)a.push({op:'mood',value:pick(['Cinematic','Epic'],i)});return a;}

/* ---------- titles ---------- */
function titleOp(o,i,S,ctx,vibes,L){const pool=[];if(o.vibe)pool.push(...(TITLES[o.vibe]||[]));
  if(o.topic){const T=o.topic.toUpperCase().replace(/\s+/g,' ').slice(0,28);pool.push(T,'I TRIED '+T,T+'?!');}
  for(const v of vibes||[])pool.push(...(TITLES[v]||[]));
  const mob=(L.find(x=>x.op==='add_mob')||{}).value||(S.mobs||[])[0];
  if(mob){const M=mobName(mob,ctx,1).toUpperCase(),Ms=mobName(mob,ctx,2).toUpperCase();pool.push(`I TRAPPED A ${M}`,`${M} VS ME`,`1000 ${Ms}?!`,`THE ${M} IS BACK`);}
  const w=(L.find(x=>x.op==='world')||{}).value||S.world;if(w&&WORLD_TITLES[w])pool.push(...WORLD_TITLES[w]);
  const it=(L.find(x=>x.op==='hold'||x.op==='add_item')||{}).value;if(it&&it!=='none'){const I=itemName(it,ctx).toUpperCase();pool.push(`FREE ${I}?!`,`OP ${I}`,`INFINITE ${I}`);}
  pool.push(...TITLES.any);
  const list=uniq(pool),seed=ctx.seed||0;let value;
  const head=o.topic?uniq(pool.slice(0,3)):o.vibe?TITLES[o.vibe]:null;   // asked for a kind of title: use those first
  if(head&&head.length)value=head[((o.topic?0:seed)+i)%head.length];else value=list[(seed+i*3)%list.length];
  return{op:o.add?'add_text':'text',target:'text',value,num:.18,say:(o.add?'added the title “':'wrote a new title: “')+value+'”'};}

/* ---------- names ---------- */
let _mt=null,_mtc=null,_it=null,_itc=null;
function mobTable(ctx){if(_mtc===ctx.mobs&&_mt)return _mt;const T={};for(const[k,n]of ctx.mobs||[]){T[k.replace(/_/g,' ')]=k;T[String(n).toLowerCase()]=k;}for(const[a,k]of Object.entries(MOBALIAS))if((ctx.mobs||[]).some(m=>m[0]===k))T[a]=k;_mt=T;_mtc=ctx.mobs;return T;}
function itemTable(ctx){if(_itc===ctx.items&&_it)return _it;const T={};for(const[id,n]of ctx.items||[]){const clean=s=>String(s).toLowerCase().replace(/_/g,' ').replace(/\s*\b(00|standby)\b/g,'').trim();T[clean(id)]=id;T[clean(n)]=id;
    const c=clean(n);if(/^golden /.test(c))T[c.replace(/^golden /,'gold ')]=id;if(c==='totem of undying')T.totem=id;if(c==='crossbow')T.crossbow=id;if(c==='experience bottle'){T['xp bottle']=id;T.xp=id;}if(c==='ender pearl')T.pearl=id;if(c==='tnt minecart')T.tnt=id;if(c==='enchanted book')T.book=id;if(c==='lava bucket')T['bucket of lava']=id;if(c==='cooked beef')T.steak=id;}
  const G={sword:['diamond_sword','netherite_sword','iron_sword','stone_sword'],pickaxe:['diamond_pickaxe','netherite_pickaxe'],pick:['diamond_pickaxe','netherite_pickaxe'],axe:['diamond_axe','iron_axe','golden_axe'],ingot:['gold_ingot','iron_ingot'],bucket:['water_bucket','lava_bucket'],crossbow:['crossbow_standby'],pearl:['ender_pearl'],steak:['cooked_beef'],book:['enchanted_book'],xp:['experience_bottle'],tnt:['tnt_minecart'],gold:['gold_ingot'],iron:['iron_ingot'],netherite:['netherite_ingot'],egg:['egg','creeper_spawn_egg'],rod:['fishing_rod'],clock:['clock_00'],compass:['compass_00']};
  const have=new Set((ctx.items||[]).map(x=>x[0]));for(const[k,ids]of Object.entries(G))if(!T[k]){const id=ids.find(x=>have.has(x));if(id)T[k]=id;}
  _it=T;_itc=ctx.items;return T;}
function mobOf(s,ctx){const T=mobTable(ctx);const w=s.toLowerCase().replace(/^(the|a|an)\s+/,'');return T[w]||T[w.replace(/s$/,'')]||T[w.replace(/men$/,'man')]||null;}
function mobName(k,ctx,n){const m=(ctx.mobs||[]).find(x=>x[0]===k),nm=(m?m[1]:k.replace(/_/g,' ')).toLowerCase();if(n>1)return/man$/.test(nm)?nm.replace(/man$/,'men'):/(sheep|silverfish)$/.test(nm)?nm:/(ch|sh|s|x)$/.test(nm)?nm+'es':/f$/.test(nm)?nm.replace(/f$/,'ves'):nm+'s';return nm;}
function itemName(id,ctx){const m=(ctx.items||[]).find(x=>x[0]===id);return String(m?m[1]:id).replace(/_/g,' ').replace(/\s*\b(00|standby)\b/g,'').toLowerCase();}
const stickName=(id,ctx)=>{const m=(ctx.stickers||[]).find(x=>x[0]===id);return(m?m[1]:id).toLowerCase();};
const chOf=(t,ctx)=>((ctx.scene||{}).chars||[]).find(c=>c.id===t);
const subjName=(t,ctx)=>!t||t==='char'?'you':chOf(t,ctx)?chOf(t,ctx).name||'that character':t==='text'?'the title':t==='last'?'it':t.startsWith('mob:')?'the '+mobName(t.slice(4),ctx,1):t.startsWith('item:')?'the '+itemName(t.slice(5),ctx):t.startsWith('sticker:')?'the '+stickName(t.slice(8),ctx):'it';

/* ---------- saying what happened ---------- */
function phrases(ops,ctx){const out=[];const mobs={},items={};
  for(const o of ops){if(o.op==='add_mob'){mobs[o.value]=(mobs[o.value]||0)+1;continue;}if(o.op==='add_item'){items[o.value]=(items[o.value]||0)+1;continue;}
    const p=phrase(o,ctx);if(p)out.push(p);}
  const nw=n=>['','a','2','3','4','5','6'][n]||n;
  for(const[k,n]of Object.entries(mobs)){const nm=mobName(k,ctx,n);out.splice(Math.min(out.length,1),0,`added ${n===1?(/^[aeiou]/.test(nm)?'an':'a'):nw(n)} ${nm}${ctxHasChar(ctx)?' behind '+subjName((ops.find(o=>o.op==='add_mob'&&o.value===k)||{}).near,ctx):''}`);}
  for(const[k,n]of Object.entries(items)){const nm=itemName(k,ctx);out.push(`added ${n===1?(/^[aeiou]/.test(nm)?'an':'a'):nw(n)} ${nm}${n>1&&!/s$/.test(nm)?'s':''}`);}
  return uniq(out);}
const ctxHasChar=ctx=>!!(ctx.scene&&ctx.scene.hasChar);
const PSAY={sparkles:'sparkles',embers:'embers',snow:'falling snow',dust:'dust',smoke:'fog as its own layer',swirls:'swirls',rays:'light rays',totem:'totem particles',hearts:'hearts',crits:'crit sparks',happy:'happy sparks',notes:'music notes',flames:'flames',souls:'soul flames',bubbles:'bubbles',glyphs:'magic glyphs',portal:'portal particles',confetti:'confetti',angry:'angry clouds',drips:'drips'};
const an=w=>/^([aeiou]|x\b|x )/i.test(String(w))?'an':'a';
function phrase(o,ctx){if(o.say)return o.say;const v=o.value,n=o.num,s=subjName(o.target,ctx),yr=s==='you'?'your':s+(/s$/i.test(s)?'’':'’s');switch(o.op){
  case'world':return WORLD_SAY[v]||'changed the world';case'camera':return'turned the camera';
  case'mood':return v==='none'?'took the colour filter off':`gave the picture ${v} colours`;
  case'fx':return v==='dof'?(n?'blurred the background':'made the background sharp'):n>0?'made it brighter':'made it darker';
  case'particles':return v==='none'?'cleared the particles':v==='nofog'?'took the fog away':v==='smoke'&&o.rel?(o.rel>0?'made the fog thicker':'made the fog thinner'):v==='smoke'&&o.back?'put fog behind everyone':v==='smoke'&&o.front?'put the fog in front':`added ${PSAY[v]||v+' particles'}`;
  case'text':return`changed the title to “${v}”`;case'add_text':return`added “${v}”`;
  case'text_style':return`switched the title to the ${v} style`;case'text_color':return'recoloured the title';
  case'text_size':return n>1?'made the title bigger':'made the title smaller';
  case'add_sticker':return v==='money'?'added a stack of cash':`added ${an(stickName(v,ctx))} ${stickName(v,ctx)}`;
  case'add_sign':return v?`put up a sign saying “${v}”`:'put up a blank sign';case'set_sign':return v?`made the sign say “${v}”`:'changed the sign';
  case'pose':return`set ${yr} pose to ${poseName(v)}`;case'armor':return v==='none'?`took ${yr} armour off`:`put ${s} in ${v} armour`;
  case'armor_piece':{const[p,m]=String(v).split(':');const pn={helmet:'helmet',chest:'chestplate',legs:'leggings',boots:'boots'}[p]||p;if(/^hat_/.test(m))return`put ${an(HATN[m.slice(4)])} ${HATN[m.slice(4)]} on ${s}`;return m==='elytra'?`gave ${s} an elytra`:m==='turtle_scute'?`gave ${s} a turtle helmet`:m==='none'?`took off ${yr} ${pn}`:`gave ${s} ${/s$/.test(pn)?'':an(m)+' '}${m} ${pn}`;}
  case'hold':return v==='none'?`emptied ${yr} hand`:`put ${/^[aeiou]/.test(itemName(v,ctx))?'an':'a'} ${itemName(v,ctx)} in ${yr} hand`;
  case'glow_eyes':return v==='none'?(s==='you'?'turned the glowing eyes off':`turned ${yr} glowing eyes off`):`gave ${s} glowing eyes`;case'enchant':return`made ${o.value?'your '+({helmet:'helmet',chest:'chestplate',legs:'leggings',boots:'boots'}[o.value]||'armour'):s==='you'?'your armour':s} enchanted`;
  case'scale':return n>1?`made ${s} bigger`:`made ${s} smaller`;case'move':return`moved ${s} ${n<.4?'left':n>.6?'right':'to the middle'}`;case'move_y':return`moved ${s} ${n<.4?'up':'down'}`;
  case'flip':return`flipped ${s}`;case'flip_v':return`turned ${s} upside down`;case'mirror':return'mirrored the layout';case'rotate':return n?`tilted ${s}`:`straightened ${s}`;
  case'remove':return o.target&&o.target.startsWith('all:sticker')?'cleared the stickers':`removed ${o.target&&o.target.startsWith('all:mob:')?'the '+mobName(o.target.slice(8),ctx,2):subjName(o.target.replace(/^all:/,''),ctx)}`;
  case'add_char':return'added a player';}return'';}
function shortOf(o,ctx){const v=o.value;switch(o.op){case'world':return({night:'Night',nether:'Nether',snowy:'Snowy',beach:'Beach',sunset:'Sunset',cave:'Cave',desert:'Desert',peaks:'Mountains',end:'The End',forest:'Forest',plains:'Day'})[v];
  case'mood':return v==='none'?'No filter':v;case'fx':return v==='dof'?(o.num?'Blurred':'Sharp'):o.num>0?'Brighter':'Darker';case'add_mob':return capW(mobName(v,ctx,1));case'text':case'add_text':{const s=String(v);return'“'+(s.length>16?s.slice(0,15).replace(/\s+\S*$/,'')+'…':s)+'”';}case'add_sign':case'set_sign':return'Sign';case'pose':return poseName(v);case'armor':return v==='none'?'No armour':capW(v)+' armour';
  case'particles':return v==='none'?'No particles':v==='nofog'?'No fog':v==='smoke'?'Fog':capW(v);case'add_sticker':return capW(stickName(v,ctx));case'hold':return v==='none'?null:capW(itemName(v,ctx));case'add_item':return capW(itemName(v,ctx));case'mirror':return'Mirrored';case'camera':return'New angle';
  case'glow_eyes':return v==='none'?'Normal eyes':'Glowing eyes';case'text_style':return v+' title';case'text_size':return o.num>1?'Bigger title':'Smaller title';case'remove':return'Removed';case'add_char':return'New player';case'armor_piece':{const[p,m]=String(v).split(':');return m==='none'?null:/^hat_/.test(m)?cap1(HATN[m.slice(4)]):m==='elytra'?'Elytra':m==='turtle_scute'?'Turtle helmet':capW(m)+' '+({helmet:'helmet',chest:'chestplate',legs:'leggings',boots:'boots'}[p]||p);}
  case'enchant':return'Enchanted';case'text_color':return'Coloured title';case'rotate':return'Tilted';case'flip':case'flip_v':return'Flipped';case'move':case'move_y':return'Moved';case'scale':return o.num>1?'Bigger':'Smaller';}return null;}
function titleOf(ops,tag,ctx){if(tag&&Object.values(VIBE_NAME).includes(tag)){const w=o=>/^add_/.test(o.op)?0:o.op==='world'?1:o.op==='pose'?2:o.op==='particles'?3:9;const b=ops.filter(o=>w(o)<9).sort((a,c)=>w(a)-w(c)).map(o=>shortOf(o,ctx)).filter(Boolean)[0];if(b)return(tag+': '+b.replace(/ Of /g,' of ')).slice(0,34);}const vt=tag&&Object.values(VIBE_NAME).includes(tag);const parts=uniq(ops.filter(o=>!(vt&&(o.op==='mood'||o.op==='pose'))).map(o=>shortOf(o,ctx)).filter(Boolean).filter(x=>!(tag==='Scary'&&x==='Horror')&&!(tag==='Funny'&&x==='Pop')&&!(tag==='Epic'&&x==='Epic'))).slice(0,2);let t=parts.join(' + ')||'Changes';if(tag&&!parts.includes(tag))t=(tag[0].toUpperCase()+tag.slice(1))+(parts.length&&tag!=='bolder'&&tag!=='another take'?': '+parts[0]:'')+(tag==='bolder'||tag==='another take'?(parts.length?' · '+parts[0]:''):'');return t.slice(0,34);}

/* the reply, once the editor knows which versions were made (labels like B1) and what actually applied */
function reply(res,made,ctx){if(res.kind!=='edit')return res.reply;
  if(!made.length){const asked=((res.versions[0]||{}).ops||[]).filter(o=>!o.x);
    if(asked.length&&asked.every(o=>o.op==='remove'||o.value==='none'))return'There’s nothing like that to take away in this version. Pick the version that has it first (click it, then “Make versions from this”).';
    return'I couldn’t change anything for that one. Try naming a world, a mob, a pose or the words for the title.'+((res.notes&&res.notes.length)?' '+res.notes.map(cap1).join('. ')+'.':'');}
  const first=phrases(made[0].ops,ctx);let s=first.length?'I '+listJoin(first.slice(0,5))+'.':'Made a version.';
  if(res.surprise)s=`Three directions to pick from: ${made.map(m=>m.label+' is '+(m.title.split(':')[0]).toLowerCase()).join(', ')}. In ${made[0].label} I `+listJoin(first.slice(0,3))+'.';
  else for(const m of made.slice(1)){const a=new Set(phrases(made[0].ops,ctx)),d=phrases(m.ops,ctx).filter(x=>!a.has(x));if(d.length)s+=` In ${m.label} I ${listJoin(d.slice(0,2))}.`;}
  if(res.notes&&res.notes.length)s+=' '+res.notes.map(cap1).join('. ')+'.';
  if(res.fixes&&res.fixes.length)s+=` (I read ${res.fixes.slice(0,3).map(([a,b])=>`“${a}” as ${b}`).join(', ')}.)`;
  return s.replace(/\s+/g,' ').trim();}
const cap1=s=>s?s[0].toUpperCase()+s.slice(1):s;

/* ---------- small talk ---------- */
function chat(kind){const R={
  empty:'Tell me what to change, like “make it night and add a creeper behind me”.',
  hello:'Hey! I’m Spark. Tell me what to change, like “make it scary” or “add 3 zombies behind me”, and I’ll make a few versions to pick from.',
  skin:'Skins are picked in Build mode: open the Character tab and type a Minecraft username, or drop in a skin file. Then come back and I’ll pose it.',
  thanks:'Any time! Want another round? Try “bolder”, “surprise me” or a new title.',
  who:'I’m Spark, Renderblender’s own AI. I run right here in your browser, so I’m free, need no account and work offline. I plan the changes and the editor draws them.',
  help:'I understand: worlds (night, Nether, the End, snowy, cave…), vibes (scary, funny, epic, chill, clickbait…), mobs (“add 3 creepers behind me”), items (“holding a diamond sword”), armour (“netherite armour”, “gold helmet”), poses (shocked, fight, cheer…), stickers (arrow, circle, X, crown, cash…), particles, the title (“title says “DAY 100””, “give it a clickbait title”, “make the title bigger and gold”), and moves (“move me left”, “mirror it”, “zoom in”). Say “surprise me” and I’ll pick three directions. “Undo” goes back.'};
  return{kind:'chat',reply:R[kind]||R.help,versions:[],fixes:[]};}

/* signs: "add a sign that says KEEP OUT", "a spruce sign with no stand", "make the sign say HELP", "remove the sign". The rest of the message is planned as usual */
const SWOOD=['dark oak','pale oak','oak','spruce','birch','jungle','acacia','mangrove','cherry','bamboo','crimson','warped'];
function signAsk(text,ctx){const has=((ctx||{}).scene||{}).signs||0,t=String(text||'');if(!/\bsign(s|post|board)?\b/i.test(t)||/\b(sign (in|up|out|me|here|my|the)|(dollar|peace|vs|question|plus|minus|neon|hand|call) signs?|signs? of)\b/i.test(t))return null;
  if(has&&/\b(remove|delete|get rid of|take away|erase|lose|no)\b[^,.;]*\bsigns?\b/i.test(t)&&!/\bsay(s|ing)?\b/i.test(t))return{op:{op:'remove',target:'all:sign',say:'took the sign away'},rest:t.replace(/(?:\band\s+)?\b(?:remove|delete|get rid of|take away|erase|lose|no)\b[^,.;]*?\bsigns?\b/i,' ')};
  const m=/^([\s\S]*?)((?:\b(?:and|then|also)\s+)?(?:\b(?:add|put|place|make|give me|give him|give her|i want|i need|want|need|with|holding|change|have)\s+)?(?:up\s+)?(?:\b(?:an?|another|the|my|one)\s+)?(?:(?:big|small|wooden|wood|dark|pale|oak|spruce|birch|jungle|acacia|mangrove|cherry|bamboo|crimson|warped|wall|minecraft|warning)\s+){0,3})\bsign(?:post|board)?s?\b([\s\S]*)$/i.exec(t);if(!m)return null;
  let tail=m[3],words=null,rest='';const w=/^([^"“,.;]*?)\s*\b(?:that\s+|which\s+|to\s+)?(?:says?|saying|reads?|reading|with (?:the )?(?:words?|text))\b\s*:?\s*(?:["“]([^"”]+)["”]|([\s\S]+?)(?=$|[,;]\s|\s+(?:and|then)\s+(?:add|make|put|give|remove|change|turn|set|move)\b|\s+(?:with(?:out)?|on|and)\s+(?:no |an? |the )?(?:stand|post|pole|stick)\b))([\s\S]*)$/i.exec(tail);
  if(w){words=(w[2]||w[3]).trim().replace(/^['‘]|['’]$/g,'');rest=(w[1]||'')+' '+(w[4]||'');}else rest=tail;
  const all=m[2]+' '+rest,post=!/\b(?:no|without|with no)\s+(?:an?\s+|the\s+)?(?:stand|post|pole|stick)\b|\bwall\b/i.test(all),wd=SWOOD.find(q=>new RegExp('\\b'+q+'\\b','i').test(all));
  rest=rest.replace(/\b(?:and\s+)?(?:with|without|on|no)\s+(?:no\s+|an?\s+|the\s+)?(?:stand|post|pole|stick)\b/ig,' ');const set=has&&/\b(the|my)\s+(\w+\s+)?$/i.test(m[2]);
  return{op:{op:set?'set_sign':'add_sign',target:null,value:words,...(wd?{wood:wd.replace(' ','_')}:{}),...(set&&!/\b(stand|post|pole|stick|wall)\b/i.test(all)?{}:{post})},rest:m[1]+' '+rest};}
const plan0=plan;plan=function(text,ctx){const s=signAsk(text,ctx);if(!s)return plan0(text,ctx);const left=s.rest.replace(/[^a-z0-9 ]+/gi,' ').replace(/\b(and|then|also|please|add|put|make|a|an|the|with|next to|beside|me|him|her|on|in|it|there|here|to)\b/gi,' ').trim(),r=left?plan0(s.rest,ctx):null;
  if(r&&r.kind==='edit'&&r.versions.length)return{...r,versions:r.versions.map((v,i)=>({...v,title:i?v.title:'Sign + '+v.title,ops:[...v.ops,s.op]}))};return expand([s.op],ctx);};
root.RBSPARK={readStory,signAsk,mergePoses,mixPose,poseName,HATN,readTitle,undoThen,whoIn,plan,expand,reply,phrases,version:'1.0'};
})(typeof window!=='undefined'?window:globalThis);
