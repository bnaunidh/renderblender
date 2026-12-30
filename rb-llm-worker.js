/* Runs Spark's language model away from the page, so the editor never freezes while it thinks.
   The engine is WebLLM (Apache 2.0); the model is downloaded once and kept in this browser's storage.
   Messages in: {t:'load',model} {t:'ask',id,messages,schema,temp} {t:'stop'} {t:'forget',model}
   Messages out: {t:'progress',p,text} {t:'ready'} {t:'answer',id,text} {t:'error',id,msg} {t:'forgotten'} */
const LIB='https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm';
let lib=null,engine=null;
const getLib=async()=>lib||(lib=await import(LIB));
onmessage=async e=>{const m=e.data||{};
  try{
    if(m.t==='load'){const L=await getLib();engine=await L.CreateMLCEngine(m.model,{initProgressCallback:p=>postMessage({t:'progress',p:p.progress||0,text:p.text||''})},{context_window_size:4096});postMessage({t:'ready'});}
    else if(m.t==='ask'){const r=await engine.chat.completions.create({messages:m.messages,temperature:m.temp||0,max_tokens:200,response_format:{type:'json_object',schema:m.schema},extra_body:{enable_thinking:false}});
      postMessage({t:'answer',id:m.id,text:r.choices[0].message.content||''});}
    else if(m.t==='stop'){if(engine)engine.interruptGenerate();}
    else if(m.t==='forget'){const L=await getLib();if(engine){await engine.unload();engine=null;}await L.deleteModelAllInfoInCache(m.model);postMessage({t:'forgotten'});}
  }catch(err){postMessage({t:'error',id:m.id,msg:String(err&&err.message||err)});}};
