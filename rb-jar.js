/* Read real textures out of the player's OWN Minecraft .jar, inside their browser.
   Nothing is uploaded: the hosted site ships no Mojang files, only rb-manifest.js (file names).
   The result is kept in this browser (IndexedDB key "mcpack") so it only has to be done once. */
const RBJAR={
  async unzip(file,wanted,progress){const buf=await file.arrayBuffer(),dv=new DataView(buf),u8=new Uint8Array(buf),td=new TextDecoder();let e=-1;
    for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-66000);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break;}
    if(e<0)throw new Error('That file isn’t a Minecraft game file (.jar).');
    const n=dv.getUint16(e+10,true),out={};let p=dv.getUint32(e+16,true),done=0;
    for(let i=0;i<n;i++){if(dv.getUint32(p,true)!==0x02014b50)break;const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nlen=dv.getUint16(p+28,true),xlen=dv.getUint16(p+30,true),clen=dv.getUint16(p+32,true),loff=dv.getUint32(p+42,true),name=td.decode(u8.subarray(p+46,p+46+nlen));p+=46+nlen+xlen+clen;
      if(!wanted.has(name))continue;const start=loff+30+dv.getUint16(loff+26,true)+dv.getUint16(loff+28,true),data=u8.subarray(start,start+csize);
      if(method===0)out[name]=data.slice();else if(method===8)out[name]=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      done++;if(progress&&done%25===0)progress(done/wanted.size);}
    return out;},
  async build(file,progress){const M=window.RB_MANIFEST;if(!M)throw new Error('The texture list (rb-manifest.js) is missing.');if(typeof DecompressionStream==='undefined')throw new Error('This browser is too old to read the game file. Try the latest Chrome, Edge, Safari or Firefox.');
    const alts=(k,p)=>[p,...(window.RBPACK&&RBPACK.oldPaths?RBPACK.oldPaths(k,p):[])],wanted=new Set(M.tex.flatMap(t=>alts(t[0],t[1]))),files=await this.unzip(file,wanted,progress),tex={},url=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b);});
    for(const[k,path]of M.tex){const f=alts(k,path).find(p=>files[p]);if(f)tex[k]=await url(new Blob([files[f]],{type:'image/png'}));}
    if(!tex['b:stone']||!tex['b:grass_block_top'])throw new Error('That doesn’t look like a Minecraft Java game file. Pick the .jar inside a version folder.');
    return{version:(file.name||'').replace(/\.jar$/i,''),fromJar:true,tex,cubes:M.cubes,items:M.items.filter(([id])=>tex['i:'+id]),skins:M.skins.filter(n=>tex['s:wide:'+n]),armor:M.armor.filter(m=>tex['a:'+m]),trims:(M.trims||[]).filter(t=>tex['tr:'+t]),trimMats:(M.trimMats||[]).filter(t=>tex['tp:'+t]),panos:[]};},
  save:MC=>RB.set('mcpack',MC),load:()=>RB.get('mcpack'),clear:()=>RB.del('mcpack'),
  help:'Mac: in the file picker press ⌘⇧G and paste ~/Library/Application Support/minecraft/versions, then open a version folder (like 1.21.11) and pick the .jar inside. Windows: open %appdata%\\.minecraft\\versions and do the same. Play that version once in the launcher first so the file exists.'
};
