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
    var cancelled=false;
    doFetch(url,options,false).catch(function(){ return doFetch(url,options,true); })
      .then(function(resp){
        if(cancelled) return;
        /* lx 官方回调是 (err, resp, body)；body 已自动解析。星海只用前两参，多给一参不冲突。 */
        try{ cb(null,resp,resp&&resp.body); }catch(e){}
      })
      .catch(function(e){ if(cancelled) return; try{ cb(e||new Error('request failed'),null,null); }catch(e2){} });
    /* 官方约定 request 返回可调用的取消函数 */
    return function(){ cancelled=true; };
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
  /* ---- 紧凑 MD5（WebCrypto 不含 md5，纯 JS 实现；返回 32 位十六进制串）---- */
  var md5=function(msg){
    function safeAdd(x,y){ var l=(x&0xffff)+(y&0xffff); return ((((x>>16)+(y>>16)+(l>>16))<<16)|(l&0xffff)); }
    function rr(x,n){ return (x<<n)|(x>>>(32-n)); }
    function cmn(q,a,b,x,s,t){ a=safeAdd(safeAdd(a,q),safeAdd(x,t)); return safeAdd(rr(a,s),b); }
    function ff(a,b,c,d,x,s,t){ return cmn((b&c)|((~b)&d),a,b,x,s,t); }
    function gg(a,b,c,d,x,s,t){ return cmn((b&d)|(c&(~d)),a,b,x,s,t); }
    function hh(a,b,c,d,x,s,t){ return cmn(b^c^d,a,b,x,s,t); }
    function ii(a,b,c,d,x,s,t){ return cmn(c^(b|(~d)),a,b,x,s,t); }
    var bytes=bytesOf(msg,'utf-8'), n=bytes.length, bitLen=n*8;
    var withOne=n+1, pad=((withOne%64)<=56)?(56-withOne%64):(120-withOne%64);
    var total=withOne+pad+8, u=new Uint8Array(total);
    u.set(bytes); u[n]=0x80;
    for(var p=n+1;p<total-8;p++) u[p]=0;
    var bitHi=Math.floor(bitLen/4294967296), bitLo=bitLen>>>0;
    for(var k=0;k<4;k++){ u[total-8+k]=(bitLo>>>(k*8))&255; u[total-4+k]=(bitHi>>>(k*8))&255; }
    var X=new Array(16), a=0x67452301,b=0xefcdab89,c=0x98badcfe,d=0x10325476;
    for(var o=0;o<total;o+=64){
      for(var j=0;j<16;j++) X[j]=(u[o+j*4])|(u[o+j*4+1]<<8)|(u[o+j*4+2]<<16)|(u[o+j*4+3]<<24);
      var A=a,B=b,C=c,D=d;
      a=ff(a,b,c,d,X[0],7,-680876936); d=ff(d,a,b,c,X[1],12,-389564586); c=ff(c,d,a,b,X[2],17,606105819); b=ff(b,c,d,a,X[3],22,-1044525330);
      a=ff(a,b,c,d,X[4],7,-176418897); d=ff(d,a,b,c,X[5],12,1200080426); c=ff(c,d,a,b,X[6],17,-1473231341); b=ff(b,c,d,a,X[7],22,-45705983);
      a=ff(a,b,c,d,X[8],7,1770035416); d=ff(d,a,b,c,X[9],12,-1958414417); c=ff(c,d,a,b,X[10],17,-42063); b=ff(b,c,d,a,X[11],22,-1990404162);
      a=ff(a,b,c,d,X[12],7,1804603682); d=ff(d,a,b,c,X[13],12,-40341101); c=ff(c,d,a,b,X[14],17,-1502002290); b=ff(b,c,d,a,X[15],22,1236535329);
      a=gg(a,b,c,d,X[1],5,-165796510); d=gg(d,a,b,c,X[6],9,-1069501632); c=gg(c,d,a,b,X[11],14,643717713); b=gg(b,c,d,a,X[0],20,-373897302);
      a=gg(a,b,c,d,X[5],5,-701558691); d=gg(d,a,b,c,X[10],9,38016083); c=gg(c,d,a,b,X[15],14,-660478335); b=gg(b,c,d,a,X[4],20,-405537848);
      a=gg(a,b,c,d,X[9],5,568446438); d=gg(d,a,b,c,X[14],9,-1019803690); c=gg(c,d,a,b,X[3],14,-187363961); b=gg(b,c,d,a,X[8],20,1163531501);
      a=gg(a,b,c,d,X[13],5,-1444681467); d=gg(d,a,b,c,X[2],9,-51403784); c=gg(c,d,a,b,X[7],14,1735328473); b=gg(b,c,d,a,X[12],20,-1926607734);
      a=hh(a,b,c,d,X[5],4,-378558); d=hh(d,a,b,c,X[8],11,-2022574463); c=hh(c,d,a,b,X[11],16,1839030562); b=hh(b,c,d,a,X[14],23,-35309556);
      a=hh(a,b,c,d,X[1],4,-1530992060); d=hh(d,a,b,c,X[4],11,1272893353); c=hh(c,d,a,b,X[7],16,-155497632); b=hh(b,c,d,a,X[10],23,-1094730640);
      a=hh(a,b,c,d,X[13],4,681279174); d=hh(d,a,b,c,X[0],11,-358537222); c=hh(c,d,a,b,X[3],16,-722521979); b=hh(b,c,d,a,X[6],23,76029189);
      a=hh(a,b,c,d,X[9],4,-640364487); d=hh(d,a,b,c,X[12],11,-421815835); c=hh(c,d,a,b,X[15],16,530742520); b=hh(b,c,d,a,X[2],23,-995338651);
      a=ii(a,b,c,d,X[0],6,-198630844); d=ii(d,a,b,c,X[7],10,1126891415); c=ii(c,d,a,b,X[14],15,-1416354905); b=ii(b,c,d,a,X[5],21,-57434055);
      a=ii(a,b,c,d,X[12],6,1700485571); d=ii(d,a,b,c,X[3],10,-1894986606); c=ii(c,d,a,b,X[10],15,-1051523); b=ii(b,c,d,a,X[1],21,-2054922799);
      a=ii(a,b,c,d,X[8],6,1873313359); d=ii(d,a,b,c,X[15],10,-30611744); c=ii(c,d,a,b,X[6],15,-1560198380); b=ii(b,c,d,a,X[13],21,1309151649);
      a=ii(a,b,c,d,X[4],6,-145523070); d=ii(d,a,b,c,X[11],10,-1120210379); c=ii(c,d,a,b,X[2],15,718787259); b=ii(b,c,d,a,X[9],21,-343485551);
      a=safeAdd(a,A); b=safeAdd(b,B); c=safeAdd(c,C); d=safeAdd(d,D);
    }
    function hex(x){ var s=''; for(var i=0;i<4;i++) s+=((x>>>(i*8))&255).toString(16).padStart(2,'0'); return s; }
    return hex(a)+hex(b)+hex(c)+hex(d);
  };
  /* AES-CBC/ECB：用 WebCrypto；mode 兼容 'aes-128-cbc'/'aes-256-cbc'/'cbc'/'ecb' 等写法，返回 Buffer(Uint8Array)。 */
  function aesEncrypt(buffer,mode,key,iv){
    var bits=(String(mode||'').match(/256/)||[]).length?256:128;
    var m=/ecb/i.test(String(mode||''))?'AES-ECB':'AES-CBC';
    var kb=(typeof key==='string')?bytesOf(key,'utf-8'):new Uint8Array(key.buffer||key,key.byteOffset||0,key.byteLength||key.length);
    if(kb.length<bits/8) kb=bytesOf(String(typeof key==='string'?key:''),'utf-8');
    var data=buffer instanceof Uint8Array?buffer:bytesOf(buffer,'utf-8');
    var keyBuf=kb.slice(0,bits/8).buffer;
    var imp=crypto.subtle.importKey('raw',keyBuf,{name:m},false,['encrypt']);
    var alg=m==='AES-ECB'?{name:m}:{name:m,iv:(iv?(iv instanceof Uint8Array?iv:bytesOf(iv,'utf-8')).slice(0,16):new Uint8Array(16)).buffer};
    return imp.then(function(k){ return crypto.subtle.encrypt(alg,k,data.buffer); })
      .then(function(buf){ return new Uint8Array(buf); });
  }
  function randomBytes(size){ var a=new Uint8Array(size||16); if(typeof crypto!=='undefined'&&crypto.getRandomValues) crypto.getRandomValues(a); else for(var i=0;i<a.length;i++) a[i]=Math.floor(Math.random()*256); return a; }
  /* RSA NO_PADDING：官方 rsaEncrypt 自动左补 0 至 128 字节。Worker 无 Node crypto，尽力用 WebCrypto raw，失败返回 null。 */
  function rsaEncrypt(buffer,key){
    try{
      var data=buffer instanceof Uint8Array?buffer:bytesOf(buffer,'utf-8');
      var pem=String(key||'').replace(/-----(BEGIN|END)[^-]+-----/g,'').replace(/\s+/g,'');
      var bin=atob(pem), arr=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
      return crypto.subtle.importKey('spki',arr.buffer,{name:'RSAES-PKCS1-v1_5'},false,['encrypt'])
        .then(function(k){ return crypto.subtle.encrypt({name:'RSAES-PKCS1-v1_5'},k,data.buffer); })
        .then(function(b){ return new Uint8Array(b); })
        .catch(function(){ return null; });
    }catch(e){ return Promise.resolve(null); }
  }
  function zlibFn(kind){
    var C=(typeof CompressionStream!=='undefined'), D=(typeof DecompressionStream!=='undefined');
    var Stream=kind==='deflate'?C?CompressionStream:null:D?DecompressionStream:null;
    return function(buffer){
      if(!Stream) return Promise.resolve(null);
      try{
        var data=buffer instanceof Uint8Array?buffer:bytesOf(buffer,'utf-8');
        var cs=new Stream(kind==='deflate'?'gzip':'gzip');
        var w=cs.writable.getWriter(); w.write(data); w.close();
        return new Response(cs.readable).arrayBuffer().then(function(b){ return new Uint8Array(b); }).catch(function(){ return null; });
      }catch(e){ return Promise.resolve(null); }
    };
  }
  var cryptoUtils={md5:md5, aesEncrypt:aesEncrypt, randomBytes:randomBytes, rsaEncrypt:rsaEncrypt};
  var utils={
    buffer:{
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
    },
    crypto:cryptoUtils,
    zlib:{ inflate:zlibFn('inflate'), deflate:zlibFn('deflate') }
  };
  /* env：官方是字符串 'desktop'/'mobile'，第三方脚本（如星海）用 env.platform。
     用一个 String 对象兼顾两者：当字符串比较得到 'desktop'，.platform 也有值。 */
  var env=new String('desktop');
  try{ env.platform='linux'; env.version='1.0.0'; }catch(e){}
  var LX_API_VERSION='2.0.0';
  var currentScriptInfo={name:'',description:'',version:'',author:'',homepage:'',rawScript:''};
  self.lx={EVENT_NAMES:EVENT_NAMES, on:on, send:send, request:request, env:env, version:LX_API_VERSION,
           currentScriptInfo:currentScriptInfo, utils:utils};
  try{ globalThis.lx=self.lx; }catch(e){}
  /* 部分脚本会 console.log 调试；转发到主线程，避免 ReferenceError */
  if(typeof self.console==='undefined'||!self.console.log){
    self.console={log:function(){ try{ self.postMessage({t:'log',args:Array.prototype.slice.call(arguments)}); }catch(e){} },
                  warn:function(){}, error:function(){}};
  }

  self.onmessage=function(e){
    var m=e.data||{};
    if(m.cmd==='load'){
      try{
        /* 先把头部注释解析进 currentScriptInfo（官方 API：脚本执行时可读取自己的元信息） */
        var code=String(m.code||'');
        function h(tag){ var r=code.match(new RegExp('@'+tag+'\\s+([^\\n\\r*]+)')); return r?r[1].trim():''; }
        try{
          currentScriptInfo.name=h('name'); currentScriptInfo.description=h('description');
          currentScriptInfo.version=h('version'); currentScriptInfo.author=h('author');
          currentScriptInfo.homepage=h('homepage'); currentScriptInfo.rawScript=code;
        }catch(e){}
        /* 脚本作为函数体执行：顶层 const 落在函数作用域，不污染 Worker 全局。 */
        (new Function(code))();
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
    /* 桌面单文件版：Worker 内 lx 脚本的 request 也改走本地原生代理，解除 CORS/混合内容限制 */
    if(window.__desktopNet && window.__desktopProxyPrefix){
      src='var __DP__='+JSON.stringify(window.__desktopProxyPrefix)+';'+
          src.replace('fetch(url,init)','fetch((/^https?:/i.test(url)&&__DP__)?__DP__+encodeURIComponent(url):url,init)');
    }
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
  var a=(lxMeta.actions||[]).map(function(x){ return x==='musicUrl'?'取链':x==='lyric'?'歌词':x==='pic'?'封面':x==='search'?'搜索':x; }).join('、');
  var head=lxMeta.sandbox?'已装载并提炼':'已识别（静态提炼）';
  var canSearch=(lxMeta.actions||[]).indexOf('search')>=0;
  return head+'：'+(lxMeta.name||'lx 音源')+(lxMeta.version?' '+lxMeta.version:'')
       +(p?'\n平台：'+p:'')+(q?'\n音质：'+q:'')+(a?'\n能力：'+a:'')
       +(lxMeta.sandbox?'':'\n（当前环境未能运行脚本，已静态读出以上能力；取链走内置源 / 后端兜底）')
       +'\n搜索：'+(canSearch?'该脚本支持，可参与搜索':'该脚本未声明 search，仅取链；换支持搜索的脚本即可一并搜索');
}
/* ============ lx 音源参与搜索（增量增强，v1.9.27）============
   只有脚本在沙箱里真跑起来、且声明了 search 能力时才参与；否则 lxSearch 返回 null，
   搜索链路自然跳过——星海这类仅 musicUrl/lyric/pic 的脚本行为完全不变。 */
var LX_PLATFORM_ZH={wy:'网易',tx:'QQ',kg:'酷狗',kw:'酷我',mg:'咪咕',qs:'企鹅'};
/* 从提炼出的 sources 里挑出声明了 search 的源；没有明细但顶层声明了 search 时，
   用平台中文名反推常见 source code。 */
function lxSearchSources(){
  var meta=lxMeta; if(!meta || !meta.sandbox) return [];
  var ss=meta.sources||{}, ks=Object.keys(ss);
  if(ks.length){
    return ks.filter(function(k){
      var a=(ss[k]&&ss[k].actions)||[];
      return a.indexOf('search')>=0;
    });
  }
  if((meta.actions||[]).indexOf('search')>=0){
    var back={ '网易':'wy','QQ':'tx','酷狗':'kg','酷我':'kw','咪咕':'mg','企鹅':'qs' }, out=[];
    (meta.platforms||[]).forEach(function(p){
      Object.keys(back).forEach(function(zh){
        if(String(p).indexOf(zh)>=0 && out.indexOf(back[zh])<0) out.push(back[zh]);
      });
    });
    return out.length?out:['wy'];
  }
  return [];
}
/* 把 lx search 的返回映射成播放器搜索结果结构。兼容直接数组 / {list} / {songs} / {data}，
   以及 id/songmid/mid、singer/singers/artist 等常见字段差异。 */
function lxMapSearch(raw, source){
  var arr=Array.isArray(raw)?raw:(raw&&(raw.list||raw.songs||raw.data));
  if(!Array.isArray(arr)) return [];
  var label=LX_PLATFORM_ZH[source]||source||'lx';
  var out=[];
  arr.forEach(function(it){
    if(!it || typeof it!=='object') return;
    var name=it.name||it.title||it.songName||it.songname||'';
    var mid=it.id||it.songmid||it.mid||it.songId||it.song_id||it.hash||'';
    if(!name||!mid) return;
    var artist=it.singer||it.singers||it.artist||it.artists||it.author||'';
    if(Array.isArray(artist)) artist=artist.map(function(x){ return (x&&x.name)||(typeof x==='string'?x:''); }).filter(Boolean).join('/');
    else if(artist&&typeof artist==='object') artist=artist.name||'';
    var album=it.album||it.albumName||it.al||'';
    if(album&&typeof album==='object') album=album.name||'';
    var time='', dur=it.duration||it.interval||it.length||it.dt;
    if(dur){ var sec=Math.round(Number(dur)/1000); if(isFinite(sec)&&sec>0) time=Math.floor(sec/60)+':'+('0'+(sec%60)).slice(-2); }
    out.push({
      name:String(name), art:String(artist||''), time:time, url:it.url||'',
      from:'lx·'+label, srcLabel:'lx·'+label,
      /* lxSource 让点播时走 lx 取链、并用正确平台，而不是误交给常规接口 */
      meta:{ id:String(mid), lyricId:String(mid),
             picId:String(it.pic||it.picUrl||it.albumPic||''),
             lxSource:source, hash:String(it.hash||''), album:String(album||'') }
    });
  });
  return out;
}
/* 调沙箱里的 search action；多源最多试 3 个，去重后返回轨道数组，失败/无能力返回 null。 */
function lxSearch(kw){
  kw=String(kw||'').trim();
  if(!kw) return Promise.resolve(null);
  var sources=lxSearchSources().slice(0,3);
  if(!sources.length) return Promise.resolve(null);
  var jobs=sources.map(function(source){
    return lxCall('search',source,{keyword:kw,text:kw,page:1,limit:20})
      .then(function(r){ return lxMapSearch(r,source); })
      .catch(function(){ return []; });
  });
  return Promise.all(jobs).then(function(groups){
    var out=[], seen={};
    groups.forEach(function(g){ (g||[]).forEach(function(t){
      var key=t.name+'|'+t.art; if(seen[key]) return; seen[key]=1; out.push(t);
    }); });
    return out.length?out:null;
  }).catch(function(){ return null; });
}
