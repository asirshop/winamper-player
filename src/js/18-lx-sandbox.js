/* ================= lx 音源沙箱（v1.9.23）=================
   目标：用户导入任意 lx 格式音源 .js，播放器在隔离的 Web Worker 里「吃进去并智能提炼」——
   注入 lx 客户端约定的全局对象（EVENT_NAMES / on / send / request / env / utils.buffer），
   让脚本自己跑起来，自动读出它声明的音源、版本、平台、音质与能力，并拿到它的取链函数。
   网络请求由我们 shim 的 request 用 fetch 实现：先按原样发（带自定义头），
   若触发浏览器 CORS 预检失败则自动剥掉自定义头重试（简单请求），最大化兼容不同后端。

   安全边界：
   · Worker 与主线程隔离，脚本碰不到 DOM、localStorage、用户账号和歌单；
   · 脚本只在用户主动点「导入」时执行，且每次 load 有超时保护；
   · 取链失败一律回退到现有内置源 / 简单请求兜底，绝不因为导入的脚本坏掉而误伤播放；
   · file:// 下若浏览器禁止 blob Worker，load 返回 null，自动退回旧的「解析式导入」，功能不退化。

   存储：脚本文本单独存 LX_SCRIPT_KEY（不进 store/备份，避免把代码塞进用户数据文件）。 */
const LX_SCRIPT_KEY='winamp_lx_script_v1';
let lxMeta=null;            /* 提炼出的能力：{name,version,desc,platforms,qualities,actions,sources} */
let lxWorker=null;
let lxCallSeq=0;
const lxPending={};         /* call id -> {resolve,timer} */
let lxLoadResolve=null;     /* 当前 load 的 Promise resolve */

/* Worker 主体：必须完全自包含（toString 后在独立上下文执行，引用不到闭包变量）。 */
function lxWorkerFactory(){
  var handlers={};
  var EVENT_NAMES={request:'request', inited:'inited', updateAlert:'updateAlert',
                   getMusicUrl:'musicUrl', lyric:'lyric', pic:'pic'};
  function send(event,data){
    try{ self.postMessage({t:'send',event:event,data:data}); }catch(e){}
  }
  function on(event,fn){
    try{ (handlers[event]=handlers[event]||[]).push(fn); }catch(e){}
  }
  /* lx 约定：request(url, options, callback)，回调风格 (err, resp)。
     resp.body 可能是字符串或对象；safeParseBody 两种都吃。 */
  function doFetch(url,options,stripCustom){
    return new Promise(function(resolve,reject){
      var ctl = (typeof AbortController!=='undefined') ? new AbortController() : null;
      var timer = setTimeout(function(){ if(ctl) ctl.abort(); }, (options&&options.timeout)||9000);
      var headers={};
      var src=(options&&options.headers)||{};
      Object.keys(src).forEach(function(k){
        if(stripCustom){ if(/^(accept|content-type|range)$/i.test(k)) headers[k]=src[k]; }
        else headers[k]=src[k];
      });
      var init={method:(options&&options.method)||'GET', headers:headers};
      if(ctl) init.signal=ctl.signal;
      if(options&&options.body && !/^(get|head)$/i.test(init.method)){
        init.body = typeof options.body==='string' ? options.body : JSON.stringify(options.body);
      }
      fetch(url,init).then(function(resp){
        return resp.text().then(function(txt){
          clearTimeout(timer);
          var body=txt; try{ body=JSON.parse(txt); }catch(e){}
          resolve({body:body,statusCode:resp.status,headers:{}});
        });
      }).catch(function(e){ clearTimeout(timer); reject(e); });
    });
  }
  function request(url,options,cb){
    doFetch(url,options,false).catch(function(){ return doFetch(url,options,true); })
      .then(function(resp){ try{ cb(null,resp); }catch(e){} })
      .catch(function(e){ try{ cb(e||new Error('request failed'),null); }catch(e2){} });
  }
  function bytesOf(s,enc){
    if(s==null) return new Uint8Array(0);
    if(typeof s==='string'){
      if(enc==='base64'){
        var bin=atob(s), a=new Uint8Array(bin.length);
        for(var i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i);
        return a;
      }
      if(typeof TextEncoder!=='undefined') return new TextEncoder().encode(s);
      var b=[],j; for(j=0;j<s.length;j++){ var c=s.charCodeAt(j); if(c<128) b.push(c); else if(c<2048){b.push(192|(c>>6));b.push(128|(c&63));} else {b.push(224|(c>>12));b.push(128|((c>>6)&63));b.push(128|(c&63));} }
      return new Uint8Array(b);
    }
    if(s.buffer && s.byteLength!=null) return new Uint8Array(s.buffer,s.byteOffset||0,s.byteLength);
    return new Uint8Array(s);
  }
  var utils={buffer:{
    from:function(s,enc){ return bytesOf(s,enc); },
    bufToString:function(b,enc){
      if(b==null) return '';
      if(typeof b==='string') return b;
      var bytes=(b.buffer && b.byteLength!=null)?new Uint8Array(b.buffer,b.byteOffset||0,b.byteLength):new Uint8Array(b);
      if(enc==='base64'){
        var s=''; for(var i=0;i<bytes.length;i++) s+=String.fromCharCode(bytes[i]);
        try{ return btoa(s); }catch(e){ return s; }
      }
      if(typeof TextDecoder!=='undefined') return new TextDecoder('utf-8').decode(bytes);
      var out=''; for(var k=0;k<bytes.length;k++) out+=String.fromCharCode(bytes[k]); return out;
    }
  }};
  var env={platform:'linux', version:'1.0.0'};
  self.lx={EVENT_NAMES:EVENT_NAMES, on:on, send:send, request:request, env:env, utils:utils};
  try{ globalThis.lx=self.lx; }catch(e){}

  self.onmessage=function(e){
    var m=e.data||{};
    if(m.cmd==='load'){
      try{
        /* 脚本作为函数体执行：顶层 const 落在函数作用域，不污染 Worker 全局。 */
        (new Function(String(m.code||'')))();
        /* 脚本的 async 启动块会在微任务里 send(inited)，这里不急着回 ready；
           由上面的 send 捕获到 inited 后再回传，主线程据此提炼能力。 */
      }catch(err){
        try{ self.postMessage({t:'load-error',msg:String(err&&err.message||err)}); }catch(e2){}
      }
      return;
    }
    if(m.cmd==='call'){
      var fns=handlers[EVENT_NAMES.request]||[];
      var fn=fns[fns.length-1];
      if(typeof fn!=='function'){
        try{ self.postMessage({t:'result',id:m.id,value:null,error:'no request handler'}); }catch(e){}
        return;
      }
      Promise.resolve().then(function(){ return fn(m.payload||{}); })
        .then(function(v){ try{ self.postMessage({t:'result',id:m.id,value:v==null?null:v}); }catch(e){} })
        .catch(function(err){ try{ self.postMessage({t:'result',id:m.id,value:null,error:String(err&&err.message||err)}); }catch(e){} });
      return;
    }
  };
}

function lxInitWorker(){
  if(lxWorker) return lxWorker;
  try{
    var src='('+lxWorkerFactory.toString()+')();';
    var url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
    lxWorker=new Worker(url);
    lxWorker.onmessage=function(e){
      var m=e.data||{};
      if(m.t==='send' && m.event==='inited'){
        if(lxLoadResolve){ var r=lxLoadResolve; lxLoadResolve=null; r(lxParseInited(m.data)); }
      }else if(m.t==='load-error'){
        if(lxLoadResolve){ var r2=lxLoadResolve; lxLoadResolve=null; r2(null); }
      }else if(m.t==='result'){
        var p=lxPending[m.id];
        if(p){ clearTimeout(p.timer); delete lxPending[m.id]; p.resolve(m.error?null:m.value); }
      }
    };
    lxWorker.onerror=function(){
      if(lxLoadResolve){ var r3=lxLoadResolve; lxLoadResolve=null; r3(null); }
      lxKillWorker();
    };
  }catch(e){ lxWorker=null; }
  return lxWorker;
}
function lxKillWorker(){
  try{ if(lxWorker) lxWorker.terminate(); }catch(e){}
  lxWorker=null; lxMeta=null;
  Object.keys(lxPending).forEach(function(id){ clearTimeout(lxPending[id].timer); try{ lxPending[id].resolve(null); }catch(e){} delete lxPending[id]; });
}
/* 从脚本注释头 + inited 消息里提炼人类可读的能力摘要。 */
function lxParseInited(data){
  var sources=(data&&data.sources)||{};
  var names=[], quals={}, actions={};
  Object.keys(sources).forEach(function(k){
    var s=sources[k]||{};
    if(s.name) names.push(s.name);
    (s.qualitys||[]).forEach(function(q){ quals[q]=1; });
    (s.actions||[]).forEach(function(a){ actions[a]=1; });
  });
  return {
    name:'',version:'',desc:'',
    platforms:names,
    qualities:Object.keys(quals),
    actions:Object.keys(actions),
    sources:sources
  };
}
function lxReadHeader(code){
  var h={};
  var m=String(code||'').match(/@name\s+(\S[^\n\r]*)/i);   if(m) h.name=m[1].trim();
  m=String(code||'').match(/@version\s+(\S[^\n\r]*)/i);    if(m) h.version=m[1].trim();
  m=String(code||'').match(/@description\s+(\S[^\n\r]*)/i);if(m) h.desc=m[1].trim();
  return h;
}
/* 纯文本静态分析：不执行任何代码，也能从脚本里读出音源/平台/音质/能力。
   这是「智能提炼」的可靠基线——沙箱在部分浏览器（手机 WebView / 禁 blob Worker）跑不起来时，
   照样能给出完整提炼结果，绝不让用户只看到「脚本未能跑起」。 */
function lxStaticAnalyze(code){
  code=String(code||'');
  if(!code) return null;
  var hd=lxReadHeader(code);
  var platforms={}, quals={}, actions={};
  /* 平台中文名：只从明确的『名称映射对象』里取，避免把错误提示等中文串误当成平台。
     优先匹配 PLATFORM_NAMES / SOURCE_NAMES / PLATFORM_MAP = {...}，其次匹配 @description 里的平台枚举。 */
  var block=code.match(/(?:PLATFORM_NAMES?|SOURCE_NAMES?|PLATFORM_MAP|PLATFORMS)\s*=\s*\{([\s\S]*?)\}/i);
  var pool=block?block[1]:'';
  var re=/['"]([^'"]*[\u4e00-\u9fa5][^'"]*)['"]/g, m, n=0;
  while((m=re.exec(pool)) && n<30){ var p=m[1].trim(); if(p.length<=12){ platforms[p]=1; n++; } }
  /* 若映射块没抓到，退回 @description 里「网易、QQ…」这类枚举也不稳妥，宁可不显示平台，也不塞噪声 */
  /* 音质字面量 */
  ['128k','192k','256k','320k','flac','hires','hi-res','atmos','atmos_plus','master','spatial','sq','hq','lossless','normal','exhigh'].forEach(function(q){
    if(new RegExp("['\"]"+q.replace('-','\\-')+"['\"]",'i').test(code)) quals[q]=1;
  });
  /* 能力：musicUrl/lyric/pic/search 等 action 名 */
  ['musicUrl','lyric','pic','search','url','lrc','cover','album','songlist','download'].forEach(function(a){
    if(new RegExp("['\"]"+a+"['\"]").test(code)) actions[a]=1;
  });
  var pl=Object.keys(platforms);
  if(!hd.name && !pl.length && !Object.keys(quals).length && !Object.keys(actions).length) return null;
  return {
    name:hd.name||'lx 音源', version:hd.version||'', desc:hd.desc||'',
    platforms:pl, qualities:Object.keys(quals), actions:Object.keys(actions),
    sources:{}, sandbox:false
  };
}
/* 吃进脚本文本 → 先静态提炼（永远可靠），再尝试沙箱执行增强取链能力。
   返回 Promise<meta>：meta.sandbox=true 表示脚本真的跑起来了（可取链），false 表示仅静态提炼。 */
function lxLoadScript(code){
  code=String(code||'');
  if(!code) return Promise.resolve(null);
  var base=lxStaticAnalyze(code);                    /* 基线：静态分析，不依赖沙箱 */
  if(!base) return Promise.resolve(null);             /* 连静态都读不出 → 不是 lx 脚本 */
  base.name=base.name||'lx 音源';
  var w=lxInitWorker();
  if(!w){ lxMeta=base; try{ localStorage.setItem(LX_SCRIPT_KEY,code); }catch(e){} return Promise.resolve(base); } /* 无沙箱：保留静态结果 */
  lxKillWorker(); w=lxInitWorker(); if(!w){ lxMeta=base; return Promise.resolve(base); }
  return new Promise(function(resolve){
    var done=false;
    function finish(meta){
      if(done) return; done=true; clearTimeout(timer);
      if(meta){                                        /* 沙箱真跑起来了：用真实 sources 覆盖能力 */
        var hd=lxReadHeader(code);
        meta.name=hd.name||meta.name||'lx 音源'; meta.version=hd.version||meta.version||'';
        meta.desc=hd.desc||meta.desc||''; meta.sandbox=true;
        lxMeta=meta;
      }else{
        lxMeta=base;                                   /* 沙箱失败：静态提炼兜底，仍算装载成功 */
      }
      try{ localStorage.setItem(LX_SCRIPT_KEY,code); }catch(e){}
      resolve(lxMeta);
    }
    var timer=setTimeout(function(){ finish(null); },7000);
    lxLoadResolve=function(meta){ finish(meta); };
    try{ w.postMessage({cmd:'load',code:code}); }
    catch(e){ finish(null); }
  });
}
/* 调沙箱里提炼出的取链函数：action = musicUrl|lyric|pic，source = wy/tx/kg... */
function lxCall(action,source,info){
  if(!lxWorker||!lxMeta) return Promise.resolve(null);
  var id='c'+(++lxCallSeq);
  return new Promise(function(resolve){
    var timer=setTimeout(function(){ var p=lxPending[id]; if(p){ delete lxPending[id]; p.resolve(null); } },10000);
    lxPending[id]={resolve:resolve,timer:timer};
    try{ lxWorker.postMessage({cmd:'call',id:id,payload:{action:action,source:source,info:info}}); }
    catch(e){ clearTimeout(timer); delete lxPending[id]; resolve(null); }
  });
}
function lxLoadSaved(){
  var code=''; try{ code=localStorage.getItem(LX_SCRIPT_KEY)||''; }catch(e){}
  if(!code) return Promise.resolve(null);
  return lxLoadScript(code);
}
/* 能力摘要：给用户看「吃进去后提炼出了什么」。 */
function lxMetaText(){
  if(!lxMeta) return '';
  var p=(lxMeta.platforms||[]).join('、');
  var q=(lxMeta.qualities||[]).slice(0,8).join('/');
  var a=(lxMeta.actions||[]).map(function(x){ return x==='musicUrl'?'取链':x==='lyric'?'歌词':x==='pic'?'封面':x; }).join('、');
  var head=lxMeta.sandbox?'已装载并提炼':'已识别（静态提炼）';
  return head+'：'+(lxMeta.name||'lx 音源')+(lxMeta.version?' '+lxMeta.version:'')
       +(p?'\n平台：'+p:'')+(q?'\n音质：'+q:'')+(a?'\n能力：'+a:'')
       +(lxMeta.sandbox?'':'\n（当前环境未能运行脚本，已静态读出以上能力；取链走内置源 / 后端兜底）');
}
