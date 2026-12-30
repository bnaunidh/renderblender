/* Spark's eye for layout: a tidy-up after each new version, using the real sizes on the canvas.
   Level 0 (the version you asked for): only new or changed things move, so your own layout is left alone.
   Level 1 and 2 (another take, bolder): it may also move the title, grow the subject and pick a title colour.
   The rules: nothing over a face or the title, keep clear of the edges and YouTube's time stamp, a title you can read
   when the picture is tiny, colours that stand apart from what's behind them, one clear subject. */
(()=>{
'use strict';
const lum=h=>{const n=parseInt(String(h||'#ffffff').slice(1),16),f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};return .2126*f(n>>16&255)+.7152*f(n>>8&255)+.0722*f(n&255);};
const ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
const hex=(r,g,b)=>'#'+[r,g,b].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const over=(a,b)=>Math.max(0,Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0))*Math.max(0,Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0));
const area=b=>Math.max(1,(b.x1-b.x0)*(b.y1-b.y0));
const at=(b,x,y)=>{const w=(b.x1-b.x0)/2,h=(b.y1-b.y0)/2;return{x0:x-w,x1:x+w,y0:y-h,y1:y+h};};
const mid=b=>[(b.x0+b.x1)/2,(b.y0+b.y1)/2];
const who=l=>l.type==='char'||l.type==='mob',shown=l=>!l.hidden,big=l=>{const b=bounds(l);return(b.y1-b.y0)>H*.18;};
// roughly where the head is: the part of someone that must stay visible
const face=l=>{const b=bounds(l),w=b.x1-b.x0,h=b.y1-b.y0;return{x0:b.x0+w*.2,x1:b.x1-w*.2,y0:b.y0,y1:b.y0+h*.38};};
const mainT=()=>state.layers.filter(l=>l.type==='text'&&shown(l)).sort((a,b)=>(b.size||0)-(a.size||0))[0];
const mainC=()=>state.layers.filter(l=>l.type==='char'&&shown(l)).sort((a,b)=>area(bounds(b))-area(bounds(a)))[0]||state.layers.filter(l=>who(l)&&shown(l))[0];
function off(b){const m=.03;return(Math.max(0,W*m-b.x0)+Math.max(0,b.x1-W*(1-m)))/W+(Math.max(0,H*m-b.y0)+Math.max(0,b.y1-H*(1-m)))/H;}
const stamp=()=>({x0:W*.87,x1:W,y0:H*.89,y1:H});   // where YouTube puts the video length

/* the average colour just around a box: what the title has to stand out from */
function around(b){try{const c=mk(48,27),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(scene,0,0,48,27);const d=x.getImageData(0,0,48,27).data,p=W*.05,o={x0:b.x0-p,x1:b.x1+p,y0:b.y0-p,y1:b.y1+p};let r=0,g=0,bl=0,n=0;
  for(let j=0;j<27;j++)for(let i=0;i<48;i++){const X=(i+.5)/48*W,Y=(j+.5)/27*H;if(X<o.x0||X>o.x1||Y<o.y0||Y>o.y1||(X>b.x0&&X<b.x1&&Y>b.y0&&Y<b.y1))continue;const k=(j*48+i)*4;r+=d[k];g+=d[k+1];bl+=d[k+2];n++;}return n?hex(r/n,g/n,bl/n):null;}catch(e){return null;}}
const far=(a,b)=>{const p=parseInt(a.slice(1),16),q=parseInt(b.slice(1),16);return Math.hypot((p>>16&255)-(q>>16&255),(p>>8&255)-(q>>8&255),(p&255)-(q&255));};

/* too big to fit without covering something: let it run off the nearest side (and the bottom), as long as you can still tell what it is */
/* Words are never covered, on a title, in a bubble or on a sign. A mob that doesn't fit stands further away (smaller) instead. */
const words=o=>{const b=bounds(o),h=b.y1-b.y0;return window.RBSIGN&&RBSIGN.is(o)?{...b,y1:(o.sign||{}).post===false?b.y1:b.y0+h*.5}:b;};
function slideOff(l,T){const own=who(l),b=bounds(l),w=b.x1-b.x0,h=b.y1-b.y0;if(!own&&area(b)<=W*H*.07&&h<=H*.42)return;
  const rest=state.layers.filter(o=>o!==l&&shown(o)&&!/^a:(fog|glow|rays|speed|frame|impact)/.test(o.img||'')).map(o=>({b:words(o),f:who(o)?face(o):null,t:o.type==='text'||window.RBSIGN&&RBSIGN.is(o)||o.img==='a:bubble',o})),C=mainC(),cx=C&&C!==l?mid(bounds(C))[0]:null;
  const bad=q=>{const v={x0:Math.max(0,q.x0),x1:Math.min(W,q.x1),y0:Math.max(0,q.y0),y1:Math.min(H,q.y1)};let c=0;for(const r of rest){const a=over(v,r.b);if(a)c+=r.t?a/area(r.b)*3.2:a/Math.min(area(q),area(r.b));if(r.f)c+=over(v,r.f)/area(r.f)*1.6;}return c;};
  const now=bad(b);if(now<.12)return;let best=null,bc=now+(own&&(b.x0<0||b.x1>W)?.1:0);
  for(const k of own?[1,.82,.66,.52]:[1]){const w1=w*k,h1=h*k,feet=own?[b.y1,H*.97,H*.9,H*.84,H+h1*.12,H+h1*.25]:[b.y1,H+h1*.2,H+h1*.35],xs=[-.3*w1,-.15*w1,0,W-w1,W-w1*.85,W-w1*.7];for(let x=.02;x<.98;x+=.04)if(x*W+w1<W)xs.push(x*W);
    for(const x0 of xs)for(const y1 of feet){const q={x0,x1:x0+w1,y0:y1-h1,y1};if(q.y0<H*.02)continue;const cut=Math.max(0,-x0,q.x1-W)/w1,low=Math.max(0,y1-H)/h1,c=bad(q)+(1-k)*.5+cut*.5+low*.3+(cx!=null&&own?Math.abs((x0+w1/2)-cx)/W*.5:Math.abs(x0-b.x0)/W*.4);if(c<bc-.06){bc=c;best=[k,q];}}}
  if(best){const[k,q]=best;if(k<1)l.s*=k;const n=bounds(l);l.x+=q.x0-n.x0;l.y+=q.y0-n.y0;}}
function polish(before,ops,level){const said=[],T=mainT(),C=mainC(),has=re=>(ops||[]).some(o=>re.test(o.op)),fresh=l=>!before.has(l.id);
  try{draw();
    // one clear subject: big enough to read on a phone
    if(level>0&&C&&!C.inWorld&&C.type==='char'){const b=bounds(C),h=b.y1-b.y0,want=H*(level>1?.72:.6);if(h<want*.92){const k=Math.min(1.35,want/h),[,y0]=mid(b);C.s*=k;const n=bounds(C);C.y+=Math.min(0,Math.max(H*.06-n.y0,H*1.02-n.y1))+(y0>H?0:0);}}
    // a title you can read when it's tiny, that still fits
    if(T){let b=bounds(T);const touched=level>0||fresh(T)||has(/^(text|add_text|text_size|text_style)$/);
      if(touched){const w=b.x1-b.x0,h=b.y1-b.y0,n=String(T.text||'').replace(/\s+/g,' ').length;if(w>W*.92)T.size=Math.max(24,Math.round(T.size*W*.92/w));else if(level>0&&n<=18&&h<H*.15)T.size=Math.round(T.size*Math.min(1.5,H*.17/h,W*.86/w));}
      // and where it goes: off faces, off the edges, off the time stamp
      const faces=state.layers.filter(l=>who(l)&&shown(l)&&big(l)).map(face),bodies=state.layers.filter(l=>who(l)&&shown(l)&&big(l)).map(l=>bounds(l)),bits=state.layers.filter(l=>l!==T&&shown(l)&&!who(l)&&!/^a:(fog|glow|rays|speed|frame|impact)/.test(l.img||'')).map(l=>bounds(l));
      b=bounds(T);const[cx,cy]=mid(b),A0=area(b),cost=(x,y,k=1)=>{const q=at({x0:0,x1:(b.x1-b.x0)*k,y0:0,y1:(b.y1-b.y0)*k},x,y),A=A0*k*k;let c=(1-k)*1.6+off(q)*14+over(q,stamp())/area(stamp())*.3+Math.hypot((x-cx)/W,(y-cy)/H)*(level?.3:.55);for(const f of faces)c+=over(q,f)/Math.min(A,area(f))*2.4;for(const f of bodies)c+=over(q,f)/A*.45;for(const f of bits)c+=over(q,f)/Math.min(A,area(f))*(area(f)>W*H*.3?.15:1.5);return c;};
      const now=cost(cx,cy);let best=null,bc=now;const w0=(b.x1-b.x0)/2/W,h0=(b.y1-b.y0)/2/H;
      for(const k of touched?[1,.88,.76]:[1])for(const x of[.5,w0*k+.035,1-w0*k-.035,.36,.64,cx/W])for(const y of[h0*k+.04,1-h0*k-.04,.3,.4,.6,.7,cy/H]){const c=cost(x*W,y*H,k);if(c<bc-(k<1?.04:0)){bc=c;best=[x*W,y*H,k];}}
      if(best&&touched&&now-bc>(level?.1:.25)){const k=best[2];if(k<1){T.size=Math.round(T.size*k);T.sw=(T.sw||0)*k;if(T.wrap)T.wrap*=k;const n=mid(bounds(T));T.x+=best[0]-n[0];T.y+=best[1]-n[1];}else{T.x+=best[0]-cx;T.y+=best[1]-cy;}if(!has(/^(text|add_text|move|move_y)$/))said.push('moved the title so it doesn’t cover anything');}}
    // new things keep off the title and off faces
    for(const l of state.layers){if(!fresh(l)||l===T||!shown(l)||l.inWorld)continue;const op=(ops||[]).find(o=>o.op==='add_sticker'&&l.img==='a:'+o.value);if(op&&(op.aim||/^(ring|scribble|target|rays|speed|frame|impact|swoosh|glow)$/.test(op.value)))continue;if(l.img==='a:fog')continue;
      const b=bounds(l),[cx,cy]=mid(b),A=area(b);if(A>W*H*.5)continue;const tb=T&&bounds(T),own=who(l),others=state.layers.filter(o=>o!==l&&who(o)&&shown(o)&&big(o));
      const cost=(x,y)=>{const q=at(b,x,y);let c=off(q)*(own?1.2:14)+Math.hypot((x-cx)/W,(y-cy)/H)*.6+over(q,stamp())/area(stamp())*.2;if(tb)c+=over(own?{...q,y1:q.y0+(q.y1-q.y0)*.4}:q,tb)/Math.min(A,area(tb))*1.6;for(const o of others){const f=face(o);c+=over(q,f)/Math.min(A,area(f))*(own?1:1.8);c+=over(q,bounds(o))/A*(own?.5:.95);}
        for(const o of state.layers)if(o!==l&&o!==T&&!who(o)&&shown(o))c+=over(q,bounds(o))/Math.min(A,area(bounds(o)))*.8;return c;};
      const now=cost(cx,cy);let best=null,bc=now;const ys=own?[cy/H,cy/H-.06,cy/H+.06]:[cy/H,.14,.26,.38,.5,.62,.74,.84];for(const x of[.07,.14,.22,.3,.38,.46,.54,.62,.7,.78,.86,.93])for(const y of ys){const c=cost(x*W,y*H);if(c<bc){bc=c;best=[x*W,y*H];}}
      if(best&&now-bc>.18){l.x+=best[0]-cx;l.y+=best[1]-cy;}
      slideOff(l,T);}
    // you as well, when Spark made you too big for the picture: feet go below the edge, never the face
    if(C&&!C.inWorld&&has(/^scale$/)){const b=bounds(C),f=face(C);if(b.y1-b.y0>H*.9){C.y+=Math.max(0,H*.05-b.y0);}if(f.x0<0)C.x-=f.x0;else if(f.x1>W)C.x-=f.x1-W;}
    // colours: the title has to stand apart from what's behind it
    if(T&&!T.plate){draw();const bg=around(bounds(T)),L0=bg?lum(bg):.2;
      if(bg&&level>1&&!has(/^text_(color|style)$/)&&/^#fff(fff)?$/i.test(T.fill||'')){const c=['#FFE23D','#6FF3FF','#FF5A4A','#8CFF5A'].map(h=>[h,far(h,bg)*Math.min(4,ratio(lum(h),L0))]).sort((a,b)=>b[1]-a[1])[0][0];T.fill=c;T.grad=false;}
      const F=lum(T.fill),weak=ratio(F,L0)<3,edge=T.sw>0?ratio(F,lum(T.stroke)):1;
      if(bg&&(weak&&edge<3||weak&&T.sw<T.size*.05)&&(level>0||fresh(T)||has(/^(world|mood|text|add_text|text_color|text_style|fx)$/))){T.stroke=F>.3?'#120C08':'#FFFFFF';T.sw=Math.max(T.sw||0,Math.round(T.size*.075));T.shadow=true;said.push('gave the title an outline so it stays readable');}}
    // the subject stands out from the world behind it
    if(level>1&&C&&!(state.fx.dof>0)&&!has(/^fx$/)&&state.bgs[0]&&state.bgs[0].kind!=='image'&&!state.layers.some(l=>l.inWorld)){state.fx={...state.fx,dof:5};BGC.clear();}
  }catch(e){console.warn('layout tidy skipped',e);}
  return said;}
window.RBDESIGN={polish};
})();
