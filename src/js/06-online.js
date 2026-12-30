/* ---- 网络歌曲：先原生出声(任何引擎) + 后台取同源blob到手即热切出频谱；桌面保留原CORS流式路径 ---- */
const isMobile = /Android|iPhone|iPad|iPod|Windows Phone|Symbian|Mobile|SogouMobileBrowser|MQQBrowser|QQBrowser|MicroMessenger|HarmonyOS|MiuiBrowser/i.test(navigator.userAgent) || (('ontouchstart' in window) && window.innerWidth<900);
let sourceO=null, sourceB=null, opStage=0, opSrc='';
/* 把「滤波器组 → 增益 → 分析器 → 扬声器」这条后级链重新串一遍。
   幂等：重复调用只是重连，不会产生副作用的节点。 */
function rebuildFxChain(){
  if(!actx||!filters.length||!gainNode||!analyser) return false;
  try{
    for(const f of filters){ try{ f.disconnect(); }catch(e){} }
    try{ gainNode.disconnect(); }catch(e){}
    try{ analyser.disconnect(); }catch(e){}
    for(let i=0;i<filters.length-1;i++) filters[i].connect(filters[i+1]);
    filters[filters.length-1].connect(gainNode);
    gainNode.connect(analyser);
    analyser.connect(actx.destination);
    return true;
  }catch(e){ return false; }
}
function ensureOAttached(){
  /* 只有正在播「同源 blob」才接入 Web Audio。
     ★ 这道闸门至关重要：网络流大多是跨域且没带 crossorigin 的「不透明」资源，
       一旦被 createMediaElementSource 接管，浏览器按 CORS 规定直接输出静音 ——
       进度条照走、界面照常，就是没声音，而且这个元素再也回不到原生输出。
       以前只看调用时机（热切前就接了），等于每次缓存完成都把声音掐一次。 */
  if(audioO.getAttribute('data-blob')!=='1') return;
  try{ ensureCtx(); }catch(e){ return; }
  if(!actx || !filters.length) return;
  if(!sourceO){
    /* create 与 connect 必须分开 try：create 成功而 connect 抛错时若把 sourceO 置空，
       这个元素就永远接不回图了（第二次 create 必抛 InvalidStateError）。 */
    try{ sourceO=actx.createMediaElementSource(audioO); }catch(e){ sourceO=null; return; }
  }
  try{ sourceO.disconnect(); }catch(e){}
  try{ sourceO.connect(filters[0]); }catch(e){ return; }
  rebuildFxChain();
  audioO.volume=1; applyVolume(true);
  if(actx.state==='suspended'){ try{actx.resume();}catch(e){} }
  /* 自检：图接上了、引擎却没跑起来（手机 WebView 里 resume 被自动播放策略拒绝是常态：
     缓存是在后台异步完成的，那一刻早就不在用户手势里了）。等于接了一个不出声的图，
     而 currentTime 照走、锁屏进度照走 —— 正是「在播、没声、进度 0」那一类怪象。
     1.5 秒还没 running，就把这份 blob 交给 audioB 原生出声，宁可少个频谱。 */
  const mine=audioO, seq=blobSeq;
  setTimeout(function(){
    if(seq!==blobSeq || activeEl!==mine) return;
    if(mine.getAttribute('data-blob')!=='1' || !state.playing) return;
    if(actx && actx.state==='running') return;
    fallbackToStream('音频引擎未就绪，已切换原生播放以保证出声');
  },1500);
}
function reattachO(){
  /* 自检重连：链已挂但 analyser 仍无数据（多为移动端 AudioContext 在异步回调里 resume 失败/被挂起）。
     ★ 绝对不能再 createMediaElementSource：同一个元素第二次调用必然抛 InvalidStateError，
       而旧实现在之前已经 disconnect 掉了唯一通路 —— 等于把声音彻底掐死且无从恢复。
       这正是「进度条在走、界面正常、就是没声音，切哪首都一样」的根因。 */
  if(activeEl!==audioO) return;
  try{ ensureCtx(); }catch(e){ return; }
  if(!actx || !filters.length) return;
  if(!sourceO){
    try{ sourceO=actx.createMediaElementSource(audioO); }catch(e){ sourceO=null; }
  }
  try{ sourceO.disconnect(); }catch(e){}
  try{ sourceO.connect(filters[0]); }catch(e){}
  rebuildFxChain();
  applyVolume(true); specDead=0;
  if(actx.state!=='running'){ try{ actx.resume().then(function(){ applyVolume(true); try{ audioO.play().catch(function(){}); }catch(e){} }).catch(function(){}); }catch(e){} }
  try{ audioO.play().catch(function(){}); }catch(e){}
}
let __rescued=false;
/* 终极兜底：Web Audio 图彻底救不回来时，把这一首换到 audioB 上原生出声。
   audioB 从不接入 Web Audio，所以它一定走系统输出 —— 宁可少个频谱，也不能没声音。 */
function rescueToNative(){
  if(__rescued || activeEl!==audioO) return false;
  const src=audioO.currentSrc||audioO.src;
  if(!src) return false;
  __rescued=true;
  const t=audioO.currentTime||0, wasPlaying=state.playing;
  try{ audioO.pause(); }catch(e){}
  try{ audioB.removeAttribute('crossorigin'); audioB.src=desktopUrl(src); }catch(e){ return false; }
  setActive(audioB);
  audioB.addEventListener('loadedmetadata',function h(){
    audioB.removeEventListener('loadedmetadata',h);
    try{ audioB.currentTime=t; }catch(e){}
    if(wasPlaying) play();
  },{once:true});
  if(wasPlaying) play();
  return true;
}
function attachB(){ /* 兜底元素保持原生出声，绝不接入 Web Audio，杜绝污染流反而静音 */ }
/* 跨域音频代理池（v1.9.1 清空）
   原先填了 allorigins / codetabs / corsproxy / cors.lol 五个公共代理，
   现在实测全部不可用：allorigins 停服、codetabs 连接被拒、corsproxy 要 key（401）、
   cors.lol 限流（429）。留着只会让每次播放失败多绕一圈、白等超时，
   连续切歌时几个挂起的请求叠在一起，正在播的那首也跟着卡。
   音频 CDN（m801.music.126.net 等）本身不校验 Referer、可直接播，不需要代理。
   机制保留：以后确认有可用代理，往这里加一条即可自动恢复。 */
const BLOB_PROXIES=[];
/* ================= 试听片段识别与拒收（v1.9.32，借鉴 LenoMusic dl_engine 判据） =================
   老问题：部分源给的直链只有 30 秒试听 / VIP 6 秒提示音，它们能正常 loadedmetadata、
   能出声、不触发 audio error，播到 30 秒直接 ended 跳下一首，从来没被当成"坏链"。
   判据（纯函数，不依赖网络）：
     ① 有声明时长 ≥ 60s 时，用 LenoMusic 的「字节数 vs 时长 × 最低码率」：
        普通 mp3/m4a/aac 最低 5.5KB/s，flac/wav/ape 最低 20KB/s；
     ② 没有声明时长时，在线曲目（有曲库 meta.id）实际时长落在试听典型区间 3~36s → 判为试听；
     ③ 时长未知 / 本地文件 / 电台 / 无 meta.id 的用户直链不判，宁可不杀。
   命中后：不写缓存和落盘（避免下次从缓存命中 30 秒版本），按源列表 12345 轮转自动换源。 */
const TRIAL_MIN_BPS=5.5*1024;
const TRIAL_LOSSLESS_BPS=20*1024;
function trialClipDecision(info){
  info=info||{};
  const ext=String(info.ext||'').toLowerCase();
  const lossless=/(^|\.)(flac|wav|ape)$/.test(ext)||info.lossless===true;
  const minBps=lossless?TRIAL_LOSSLESS_BPS:TRIAL_MIN_BPS;
  const declared=Number(info.declaredDur)||0;
  const actual=Number(info.actualDur)||0;
  const bytes=Number(info.bytes)||0;
  /* v1.9.36：实际时长已明确超过试听区间（>36s）就是完整版。
     体积判据只是「拿不到实际时长」时的兜底，绝不能反过来推翻已经播出来的真实时长 ——
     否则完整版播了几句、后台缓存下完那一刻会被误判成试听，突然换到下一个（可能只有 30 秒的）源。 */
  if(actual>36) return {trial:false, reason:''};
  if(info.online && actual>=3 && actual<=36){
    return {trial:true, reason:'仅 '+Math.round(actual)+' 秒试听片段'};
  }
  /* 体积判据：只对「实际时长未知」生效，且留足安全边际（按最低码率的 75% 算），
     避免 128k mp3 被标了 flac 扩展名 / 码率偏低的完整版被误杀。 */
  if(actual<=0 && declared>=60 && bytes>0 && bytes<declared*minBps*0.75){
    return {trial:true, reason:'体积不足原曲的 '+Math.max(1,Math.round(bytes*100/(declared*minBps)))+'%（试听片段）'};
  }
  return {trial:false, reason:''};
}
function urlExt(u){
  const m=String(u||'').match(/\.(mp3|flac|wav|ape|m4a|aac|ogg)(?:\?|$)/i);
  return m?m[1].toLowerCase():'';
}
/* 一条播放链的身份：平台+曲目 ID（无 ID 时退化为直达 URL）。
   VIP 曲从同一个源再取一次会拿到带新签名的 URL，按 URL 字面去重根本拦不住，
   必须按「平台+ID」去重，自动换源才能真正走到下一个源而不是反复拿回同一条 30 秒试听链。 */
function chainKey(meta,url){
  meta=meta||{};
  const id=meta.id||'';
  if(!id) return 'url|'+(url||'');
  const tag=meta.qqmid?'qq':(meta.kugou?'kg':(meta.lxSource?('lx:'+meta.lxSource):'ne'));
  return tag+'|'+id;
}
/* HEAD 探真实体积：跨域无 CORS 时静默失败，不阻塞播放（与出声并行） */
async function probeHeadBytes(url, timeoutMs){
  if(!url||!/^https?:/i.test(url)) return 0;
  let ctl=null, t=null;
  try{
    ctl=new AbortController();
    t=setTimeout(function(){ try{ ctl.abort(); }catch(e){} }, timeoutMs||3000);
    const r=await netFetch(url,{method:'HEAD',mode:'cors',signal:ctl.signal});
    const len=Number(r.headers.get('content-length')||0)||0;
    return r.ok?len:0;
  }catch(e){ return 0; }
  finally{ if(t) clearTimeout(t); }
}
/* 对当前曲目的一条链做试听判定；命中即标记并触发按源轮转换源。同一条链只判一次。 */
function checkTrialClip(tr, actualDur, bytes){
  if(!tr||tr.kind!=='online'||!(tr.meta&&tr.meta.id)) return false;
  const url=tr.url||'';
  if(!url) return false;
  if(tr.__trialCheckedUrl===url) return false;
  /* v1.9.36：能拿到当前播放元素的真实时长就以它为准；真实时长 >36s 直接认定完整版，
     不再用 HEAD 体积 / meta.ext 去猜 —— HEAD 可能只拿到错误页或旧体积，极易误杀完整版。 */
  let act=Number(actualDur)||0;
  if(!(act>0)){
    try{ if(activeEl&&opSrc===url&&isFinite(activeEl.duration)&&activeEl.duration>0) act=activeEl.duration||0; }catch(e){}
  }
  if(act>36) return false;
  const dec=trialClipDecision({
    declaredDur:Number(tr.dur||tr.duration||(tr.meta&&tr.meta.duration)||0)||0,
    actualDur:act,
    bytes:Number(bytes)||(tr.meta&&tr.meta.size)||0,
    ext:urlExt(url),
    online:true
  });
  if(!dec.trial) return false;
  tr.__trialCheckedUrl=url;
  tr.__trialUrls=tr.__trialUrls||[];
  if(tr.__trialUrls.indexOf(url)<0) tr.__trialUrls.push(url);
  tr.__triedKeys=tr.__triedKeys||[];
  const ck=chainKey(tr.meta,url);
  if(tr.__triedKeys.indexOf(ck)<0) tr.__triedKeys.push(ck);
  toast('检测到'+dec.reason+'，正在自动换源找完整版…','warn');
  if(typeof autoRelinkOnError==='function') autoRelinkOnError(state.track,'trial');
  return true;
}
/* 缓存到手后是否切到本地文件、切过去从哪一秒接上（纯函数，便于自动测试）
   原则：位置用 currentTime 原位接上，绝不往回退（回退等于重听一段，比断一下更明显）。
   v1.9.5：网络流卡着（readyState<3）时更要切 —— 手上的 blob 是完整本地文件，
   切过去必然能播；以前「卡着就不切」等于把唯一能救命的完整文件晾在一边，
   于是那首就一直停在「有信息、进度 0、没声音」。 */
function adoptDecision(el, playing){
  if(!el) return {ok:false, pos:0};
  return {ok:true, pos:Math.max(0, el.currentTime||0)};
}
let blobSeq=0;                 /* 每次换源自增：过期的回调不许再动当前这首 */
function blobSwitch(el, url, pos, wasPlaying){
  /* 换源到本地文件：加载成功就原位续播。
     ★ 必须带超时兜底 —— 旧实现只等 loadedmetadata，事件一旦不来（blob 解码失败、
       元素被系统挂起、换源时机撞上正在进行的加载），这首歌就永远停在「有信息、没声音」，
       而且 blobReady 已被消费掉，后面切哪首都救不回来。 */
  const seq=++blobSeq;
  let done=false;
  const finish=function(){
    if(done) return; done=true;
    /* 已被更晚的一次切歌取代：这个回调是上一首的残留，绝不能碰现在的元素，
       否则会把播放位置改回旧值、或重新播旧文件 —— 表现就是自动切歌后「卡住」。 */
    if(seq!==blobSeq) return;
    /* 标记「当前确实是同源 blob」之后才允许接入 Web Audio —— 顺序不能反：
       换源之前进来的还是跨域网络流，此刻接入会被 CORS 判为不可读而静音。 */
    try{ el.setAttribute('data-blob','1'); }catch(e){}
    try{ el.currentTime=pos; }catch(e){}
    if(wasPlaying){ try{ el.play().catch(function(){}); }catch(e){} }
    if(el===audioO) ensureOAttached();
  };
  el.addEventListener('loadedmetadata',function h(){ el.removeEventListener('loadedmetadata',h); finish(); },{once:true});
  /* 第一级：2.5 秒只判「真失败」（浏览器明确放弃该文件）。
     只是读得慢（低端机读十几兆 blob 常见）就继续等，绝不再强行 finish ——
     旧版在这里无条件 finish，等于把元素钉在「元数据还没来」的状态上：
     界面显示播放中、进度 0、没声音，正是用户报的那个现象。 */
  setTimeout(function(){
    if(done) return;
    if(seq!==blobSeq || el!==activeEl){ done=true; return; }
    const dead=!!el.error || el.networkState===3;
    if(dead && (el.readyState||0)<1){
      done=true;
      if(opSrc && opSrc!==url && opSrc!==el.src){
        try{ el.removeAttribute('data-blob'); el.src=opSrc; if(wasPlaying) el.play().catch(function(){}); }catch(e){}
      }else{
        toast('缓存文件读取失败，请再点一次播放','warn');
      }
      return;
    }
  },2500);
  /* 第二级：8 秒硬上限。既没报错也读不出任何数据，说明这个 blob 在本机就是放不了
     （半截文件、编码不支持、WebView 解码器异常），必须有尽头，不能永远停在进度 0。 */
  setTimeout(function(){
    if(done) return;
    if(seq!==blobSeq || el!==activeEl){ done=true; return; }
    if((el.readyState||0)<1){
      done=true;
      if(el===audioO && opSrc && opSrc!==url) fallbackToStream('音频加载超时，已自动切回在线播放');
      else { try{ el.removeAttribute('data-blob'); }catch(e){} }
      return;
    }
    finish();
  },8000);
  try{ el.src=url; }catch(e){}
}
/* 同源 blob 这条路走不通时，把「当前这个地址」原样交给 audioB 原生播放。
   audioB 永不接 Web Audio，所以任何来源都一定出声，代价只是没有真实频谱。
   两处会用到：① blob 播到一半卡死；② 音频引擎（AudioContext）起不来。 */
function fallbackToStream(msg){
  if(activeEl!==audioO) return false;
  const t=audioO.currentTime||state.cur||0;
  const src=audioO.currentSrc||audioO.src||opSrc;
  if(!src) return false;
  const was=state.playing;
  try{ audioO.pause(); }catch(e){}
  audioO.removeAttribute('data-blob');
  setActive(audioB);
  audioB.removeAttribute('crossorigin');
  try{ audioB.src=desktopUrl(src); }catch(e){ return false; }
  audioB.addEventListener('loadedmetadata',function h(){
    audioB.removeEventListener('loadedmetadata',h);
    try{ if(t>0.3) audioB.currentTime=t; }catch(e){}
  },{once:true});
  if(was) play();
  if(msg) toast(msg,'warn');
  return true;
}
let pendingAutoPlay=false;      /* 「用户在等这首」：为缓存让路时停播，缓存完成后要自动接上 */
function adoptBlob(){  /* 同源blob就绪：切过去并把 audioO 接入频谱链路 */
  if(!blobReady || blobTarget!==opSrc) return;
  if(activeEl===audioO && audioO.getAttribute('data-blob')==='1') return;   /* 已经是 blob 在播 */
  if(activeEl!==audioB && activeEl!==audioO) return;
  const b=blobReady; blobReady=null;
  const d=adoptDecision(audioB, state.playing);
  if(!d.ok) return;
  const wasPlaying=state.playing || pendingAutoPlay;
  pendingAutoPlay=false;
  const tt=d.pos;
  state.cur=tt;
  if(lastBlob){ try{ URL.revokeObjectURL(lastBlob); }catch(e){} }
  lastBlob=URL.createObjectURL(b);
  /* 先把「当前元素」指到 audioO，再停 audioB —— 顺序反了会触发 audioB 的 pause 事件，
     把 state.playing 打成 false，界面在切源瞬间闪一下「已暂停」。 */
  audioO.removeAttribute('data-blob');     /* 先摘标记：换源成功前不进 Web Audio */
  audioO.removeAttribute('crossorigin');
  setActive(audioO);
  try{ audioB.pause(); }catch(e){}
  blobSwitch(audioO, lastBlob, tt, wasPlaying);
  specDead=0;
  __rescued=false;
}
/* SECTION: blob 预取（并发 1、可取消、代理健康度）
   旧实现每切一首就开一个任务、每个任务串行试 1 个原址 + 5 个代理 × 9s 超时，
   快速连切时十几个请求同时挂着，把连接池占满，正在播放的歌也跟着卡。 */
let prefetchCtl=null, prefetchUrl='';
const proxyDeadAt=new Map();           /* 代理 -> 失效时间戳，10 分钟内不再尝试 */
const PROXY_COOLDOWN=10*60*1000;
function aliveProxies(){
  const now=Date.now();
  return BLOB_PROXIES.filter(function(p){ const t=proxyDeadAt.get(p); return !t||now-t>PROXY_COOLDOWN; });
}
function markProxyDead(p){ proxyDeadAt.set(p,Date.now()); }
/* ---- 后台缓存下载的「礼让」机制（v1.8.4）----
   病根：同一首歌被下了两次 —— 媒体元素边下边播一次，缓存 fetch 又一次，
   两条流抢同一条带宽。慢网时互相拖死：声音卡、缓存也要 20 秒以上（无损尤其明显）。
   做法：缓存下载每读一块之前先看播放器是否快没数据了；是就让一让，
   保证「听」优先、「存」其次。播放正常时全速下载，不影响缓存最终完成。 */
function sleepMs(ms){ return new Promise(function(r){ setTimeout(r,ms); }); }
function playbackStarved(){
  /* readyState<3 表示后面的数据接不上了，此刻它在等网络 */
  try{ return !!(state.playing && activeEl && activeEl.readyState<3); }catch(e){ return false; }
}
function cancelPrefetch(){
  if(prefetchCtl){ try{ prefetchCtl.abort(); }catch(e){} prefetchCtl=null; }
  prefetchUrl=''; cacheUrl='';               /* 旧歌的缓存进度一并作废，别让它留在状态窗里 */
}
/* 流式读取响应体：边下边回报进度，并在每块之间给播放让路。
   礼让规则：
   - 播放器饿缓冲（readyState<3）→ 完全停手，等缓过来
   - 剩余缓冲不足 4 秒 → 每块之间歇 250ms，给媒体元素让出带宽
   - 缓冲充足 → 全速下载，不拖慢缓存
   注意：老 WebView 没有 body.getReader 时只能一口气读完，礼让不生效（退化为原行为）。 */
async function fetchAudioStreamLazy(u, signal, onProg, isLive){
  const r=await netFetch(u,{mode:'cors',signal:signal});
  if(!r.ok) throw new Error('HTTP '+r.status);
  const ctype=r.headers.get('content-type')||'';
  const total=Number(r.headers.get('content-length')||0)||0;
  if(!(r.body && typeof r.body.getReader==='function')){
    const b=await r.blob(); onProg(b.size, b.size||total); return b;
  }
  const reader=r.body.getReader(); const chunks=[]; let got=0;
  for(;;){
    if(isLive && isLive()){                     /* 用户已切歌：立刻停手 */
      try{ reader.cancel(); }catch(e){}
      throw new Error('aborted');
    }
    if(state.playing){                           /* 只在真正出声时才让路；暂停/未播时全速下缓存 */
      if(playbackStarved()){
        /* 播放要断粮了：先等它缓过来，但最多等 2 秒。
           等不到就放弃这一轮缓存 —— 继续等下去是死锁：fetch 已经占着连接，
           播放永远等不到数据，表现就是「点了不播、切哪首都不播」。
           放弃后带宽全给播放，缓存下次重听时再下。 */
        let waited=0;
        while(playbackStarved() && waited<2000 && !signal.aborted){ await sleepMs(150); waited+=150; }
        if(playbackStarved() && !signal.aborted){
          try{ reader.cancel(); }catch(e){}
          throw new Error('yield-to-playback');
        }
      }else{
        const el=activeEl;
        if(el && el.buffered && el.buffered.length && typeof el.buffered.end==='function'){
          const left=el.buffered.end(el.buffered.length-1)-(el.currentTime||0);
          /* 余量越少让得越多。闸门开得很小是有意的：稍微一卡就全速，
             否则慢网下每块都歇 200ms，缓存永远下不完。 */
          if(left<2) await sleepMs(200);
          else if(left<4) await sleepMs(60);
        }
      }
    }
    const s=await reader.read();
    if(s.done) break;
    chunks.push(s.value); got+=s.value.length;
    onProg(got, total);
  }
  /* v1.9.2：完整性校验。看门狗在「8 秒没有新字节」时会掐断这条线，
     掐断时拿到的是**半截文件**，但 type 仍是 audio/mpeg、size 也过得了
     looksLikeAudio —— 于是被当成整首切过去播，解码到断点就停住：
     界面显示「播放中」、进度条不动、没有声音。宁可这一轮不切 blob，
     让网络流自己播完，也不能把元素钉死在半截文件上。 */
  if(total>0 && got < total*0.98) throw new Error('incomplete '+got+'/'+total);
  return new Blob(chunks,{type:ctype||'audio/mpeg'});
}
/* 缓存进度：只在暂停时显示，让用户看得见「它还在下、快完了」 */
let cacheGot=0, cacheTotal=0, cacheUrl='';
function cachePaint(){
  const d=$('dStatus'); if(!d) return;
  if(!cacheUrl){ return; }
  const mb=cacheGot>0?(' · '+(cacheGot/1048576).toFixed(1)+'MB'):'';
  const pct=cacheTotal>0?(' '+Math.min(99,Math.round(cacheGot*100/cacheTotal))+'%'):'…';
  /* v1.9.4：播放中也显示缓存进度。以前播放时一律让位给「播放中」，
     手机网速慢，一首歌后台缓存一两分钟，窗口却始终只写「播放中」，
     用户完全看不出它在下、更不知道下了多少。现在边播边标进度。 */
  d.textContent = state.playing ? ('播放中 · 缓存'+pct+mb) : ('缓存中'+pct+mb);
}
/* 后台缓存下载：原址优先，失败依次试存活代理。
   原实现是 fetch 整体 5 秒超时 —— 无损一首 30~50MB，慢网下 5 秒连 HTTP 头都拿不全，
   于是永远走代理、永远失败，缓存形同虚设。现在改成「无进展」超时。 */
async function primeBlob(url, tr){
  blobReady=null; blobTarget=url; specDead=0;
  cancelPrefetch();                              /* 切歌即取消上一首的所有在途请求 */
  const myCtl=new AbortController();
  prefetchCtl=myCtl; prefetchUrl=url;
  cacheGot=0; cacheTotal=0; cacheUrl=url;
  let last=Date.now();
  const task=(async()=>{
    let b=null;
    const tries=[url, ...aliveProxies().map(function(p){ return p+encodeURIComponent(url); })];
    for(const u of tries){
      if(b) break;
      if(blobTarget!==url || myCtl.signal.aborted) return null;   // 用户已切歌，放弃旧任务
      const isProxy=(u!==url);
      last=Date.now(); cacheGot=0;
      /* 每次尝试用独立 ctl：单条线路超时只废掉它自己，还要接着试下一个地址。
         看门狗按「无进展」判：8 秒没有新字节才放弃这条线（持续有数据则永不打断）。 */
      const ctl=new AbortController();
      const onAbort=function(){ try{ ctl.abort(); }catch(e){} };
      myCtl.signal.addEventListener('abort',onAbort,{once:true});
      const wd=setInterval(function(){ if(Date.now()-last>8000){ try{ ctl.abort(); }catch(e){} } },1500);
      try{
        const bb=await fetchAudioStreamLazy(u, ctl.signal,
          function(got,total){ last=Date.now(); cacheGot=got; if(total) cacheTotal=total; cachePaint(); },
          function(){ return blobTarget!==url || myCtl.signal.aborted; });
        if(bb && bb.size>1024 && looksLikeAudio(bb)) b=bb;
        else if(isProxy){ for(const p of BLOB_PROXIES){ if(u.indexOf(p)===0){ markProxyDead(p); break; } } }
      }catch(e){
        /* 切歌导致的主动取消不算代理失效，别把它拉黑 */
        const self=myCtl.signal.aborted || blobTarget!==url;
        if(!self && isProxy){ for(const p of BLOB_PROXIES){ if(u.indexOf(p)===0){ markProxyDead(p); break; } } }
      }finally{
        clearInterval(wd);
        myCtl.signal.removeEventListener('abort',onAbort);
      }
    }
    if(b && blobTarget===url && !myCtl.signal.aborted){
      /* v1.9.32：已是试听片段的链坚决不写缓存/落盘，否则下次点同一首会直接从缓存命中 30 秒版，
         永远换不到完整源。同时用「声明时长 vs 实际字节数」复核一次体积比。 */
      const trialed=tr && ((tr.__trialCheckedUrl===url)||(tr.__trialUrls||[]).indexOf(url)>=0);
      const curAct=(opSrc===url&&activeEl&&isFinite(activeEl.duration)&&activeEl.duration>0)?activeEl.duration:0;
      const dec=trialClipDecision({
        declaredDur:Number(tr&&(tr.dur||tr.duration||(tr.meta&&tr.meta.duration)))||0,
        actualDur:curAct, bytes:curAct>36?0:b.size, ext:urlExt(url),
        online:!!(tr&&tr.meta&&tr.meta.id)
      });
      if(trialed || dec.trial){
        if(tr) checkTrialClip(tr, curAct, b.size);
        cacheUrl='';
        const ds=$('dStatus'); if(ds) ds.textContent=state.playing?'播放中':'已暂停';
        return null;
      }
      blobReady=b; cachePut(url,b);
      diskPut(diskKey(tr, effQuality()), b);            /* 顺手落盘，下次同一首直接本地取 */
      if(tr){ tr.__blob=b; holdBlob(tr); }
      adoptBlob();
    }
    /* 缓存收尾：暂停中归「已暂停」；播放中把窗口从「播放中 · 缓存98%」归回「播放中」，
       否则进度字样会一直挂着（v1.9.4） */
    if(cacheUrl===url){
      cacheUrl='';
      const d=$('dStatus');
      if(d) d.textContent = state.playing ? '播放中' : '已暂停';
    }
    return b||null;
  })();
  if(tr){
    tr.__blobPending=task;
    const clear=function(){ if(tr.__blobPending===task) tr.__blobPending=null; };
    task.then(clear,clear);
  }
}
function routeOnline(){
  /* v1.9.2：网络流一律「原生出声」，不再在 loadedmetadata 时接进 Web Audio。
     两条真实事故都出在这里：
     ① 音频 CDN 不保证回 Access-Control-Allow-Origin。元素一旦被
        createMediaElementSource 接管，浏览器按 CORS 规定直接输出静音 ——
        界面正常、就是没声，而且这首再也救不回来；
     ② AudioContext 在异步回调里 resume 常被自动播放策略拒绝，
        接管之后同样是「在播、没声」。
     频谱改由同源 blob 到手后的 ensureOAttached 接管 —— 那一刻能确保一定出声。
     宁可前几秒没有频谱，也不能没声音。 */
}
/* 缓存命中时直接出声：同源 blob 供 Web Audio 接频谱，零网络请求 */
function startOnlineBlob(url, tr, blob){
  opStage=3; opSrc=url; blobTarget=url; blobReady=blob;
  try{
    if(lastBlob){ try{ URL.revokeObjectURL(lastBlob); }catch(e){} lastBlob=null; }
    lastBlob=URL.createObjectURL(blob);
    audioO.removeAttribute('data-blob');     /* 先摘标记：换源成功前不进 Web Audio */
    audioO.removeAttribute('crossorigin');
    setActive(audioO);
    try{ audioB.pause(); }catch(e){}
    pendingAutoPlay=false;
    /* 与 adoptBlob 共用同一套「换源 + 超时兜底」，加载成功后才接入频谱链路 */
    blobSwitch(audioO, lastBlob, 0, true);
    spFade=0; specDead=0; __rescued=false;
  }catch(e){ startOnline(url, tr); }
}
/* v1.8.4：立刻出声（边下边播），后台缓存给播放让路；
   缓存到手后由 adoptBlob 做无缝热切，位置不可信时宁可不切。 */
function startOnline(url, tr){
  opStage=0; opSrc=url;
  pendingAutoPlay=false;
  if(tr){ tr.__errRetryUrl=''; }               /* v1.9.36：换到新链接，重新给一次断流重试机会 */
  /* ★ v1.9.5：网络流改由 audioB 承担，audioO 专用于同源 blob。
     原因是一个 Web Audio 的硬规则：元素一旦被 createMediaElementSource 接管过，
     就永久绑在图上 —— 跨域流经它必然静音（CORS 不透明），把图断开则彻底没有输出。
     以前「切歌时 disconnect」看似摘干净了，实际留下的是一段时间内所有网络流全哑，
     表现就是「显示播放中、进度 0、没声音，切走再切回来才好」。
     现在两类音源彻底分家：audioB 只播网络流（永不接图，任何来源都出声），
     audioO 只播同源 blob（接图、出真实频谱），互不污染。 */
  setActive(audioB);
  try{ audioO.pause(); }catch(e){}
  audioO.removeAttribute('data-blob');
  /* v1.9.2：不再设 crossorigin。
     元素不接 Web Audio，根本用不上 CORS；
     而设了它，遇到「不回 ACAO 的 CDN」反而会连加载都失败，
     表现就是点了歌一直转圈、进不了播放状态。 */
  audioB.removeAttribute('crossorigin');
  /* v1.9.39 电台直播流不走本地/原生代理：代理要等 8KB 缓冲才吐出响应头、且桌面端单线程转发
     会把整个服务卡住，直播流还会被 30 秒总超时掐断 —— 表现为「一直缓冲中 + 线路不稳」。
     电台全是 https 直链，WebView/浏览器可直接播放，绕开代理最稳。 */
  audioB.src=(tr&&tr.kind==='radio')?url:desktopUrl(url);
  spFade=0; applyVolume(true);                   // 音量从第一帧就按滑块生效，不再先最大声
  /* v1.9.32：并行 HEAD 探真实体积，供试听判据交叉印证；无 CORS 时静默跳过，绝不阻塞出声。 */
  if(tr&&tr.kind==='online'&&tr.meta&&tr.meta.id){
    tr.__probeUrl=url; tr.__headBytes=0;
    probeHeadBytes(url,3000).then(function(n){ if(n>0&&tr.__probeUrl===url) tr.__headBytes=n; });
  }
  /* v1.9.19 电台：直播流永不结束，不缓存（否则 primeBlob 会无限下载整条流）。
     直接出声即可；频谱由 drawSpectrum 的 updateSynth 反应式动画驱动，随节奏跳动。 */
  if(tr&&tr.kind==='radio'){
    cancelPrefetch(); blobReady=null; cacheUrl=''; blobTarget='';
    /* v1.9.40：电台直播独占播放 —— 释放其它 audio 元素占用的解码器，并挂起 Web Audio
       渲染线程（audioB 原生输出根本不经过音频图，挂起不影响出声），把手机有限的
       CPU/音频管线让给直播流，减少卡顿。切回歌曲时 play() 会自动 resume。 */
    try{ [audio,audioO].forEach(function(x){ if(x&&x!==audioB&&x.getAttribute('src')){ x.pause(); x.removeAttribute('src'); x.load(); } }); }catch(e){}
    try{ if(actx&&actx.state==='running') actx.suspend(); }catch(e){}
    return;
  }
  primeBlob(url, tr);
}
/* ---- 电台多线路自动切换（v1.9.37）----
   蜻蜓每个台配了 3 个官方 lhttp 域名 + 24k 降码率兜底。某些网络下某个域名连不上、
   或流被中途掐断时，自动轮换下一条候选线路，而不是停在「播放失败」。
   activeEl 仍是 audioB 原生出声，不缓存、不走试听检测。 */
let radioSeq=0, radioTimer=null, radioLastFail=0;
function radioCandidates(tr){
  const out=[], seen={};
  function add(u){ u=String(u||''); if(u&&!seen[u]){ seen[u]=1; out.push(u); } }
  add(tr&&tr.url);
  ((tr&&tr.alt)||[]).forEach(add);
  ((tr&&tr.meta&&tr.meta.alt)||[]).forEach(add);
  return out;
}
function startRadioTrack(tr, resetIdx){
  const list=radioCandidates(tr);
  if(!list.length) return false;
  if(resetIdx||tr.__radioIdx==null||tr.__radioIdx<0||tr.__radioIdx>=list.length) tr.__radioIdx=0;
  if(resetIdx){ tr.__radioFails=0; tr.__radioStarted=false; tr.__radioReconnects=0; tr.__radioBufHits=0; tr.__radioLow=false; }
  /* v1.9.41：每次换线路/重连都是「一条新连接」，必须重新等它真的出声。
     v1.9.40 只在用户点台时清 __radioStarted，重连后旧标记还在，停顿看门狗
     会把新连接当成「播到一半又卡了」，5.6 秒就再掐一次 —— 手机弱网下变成
     重连→缓冲→再重连的死循环，听感就是不停卡顿；宽带 PC 起播快不触发所以流畅。 */
  tr.__radioStarted=false;
  tr.__radioAt=Date.now();      /* 新连接起始时刻：1.2 秒内不认旧 currentTime 残留为「已起播」 */
  __radioStall=0; __stallT=-1; __stallN=0;
  const u=list[tr.__radioIdx];
  tr.__radioCur=u;
  const seq=++radioSeq; tr.__radioSeq=seq;
  startOnline(u, tr);
  clearTimeout(radioTimer);
  /* 起播看门狗（v1.9.39）：15 秒内连元数据都没拿到才算这条线路不通。
     只要 readyState≥1 说明已连上，慢慢缓冲也交给停顿看门狗，不再反复掐断重连。 */
  radioTimer=setTimeout(function(){
    if(state.track<0||!currentPl()) return;
    const cur=currentPl().tracks[state.track];
    if(!cur||cur!==tr||tr.__radioSeq!==seq) return;
    if(tr.__radioStarted) return;
    /* v1.9.41：不再因为 readyState≥1 就无限等。连上但 15 秒一个采样都没出来
       （手机 WebView 常见：TLS 通、元数据到手、数据不来）也要换线重来。 */
    radioFailover(tr,'timeout');
  },15000);
  return true;
}
function radioFailover(tr, reason){
  if(!tr||tr.kind!=='radio') return;
  const now=Date.now();
  if(now-radioLastFail<600) return;
  radioLastFail=now;
  const list=radioCandidates(tr);
  if(list.length<2){
    if(reason==='error') toast('电台「'+(tr.name||'')+'」连接失败，可稍后重试或换一个台','warn');
    return;
  }
  tr.__radioFails=(tr.__radioFails||0)+1;
  if(tr.__radioFails>list.length){
    /* 所有候选线路都试过仍不通：停下来明确告知，别再无限轮询刷「线路不稳」 */
    tr.__radioFails=0; tr.__radioStarted=false;
    try{ clearTimeout(radioTimer); }catch(e){}
    try{ state.playing=false; setIcon(false); updateDisplay(); toast('电台「'+(tr.name||'')+'」的线路暂时连不上，可能被当前网络屏蔽，换一个台试试','err'); }catch(e){}
    return;
  }
  tr.__radioIdx=((tr.__radioIdx||0)+1)%list.length; tr.__radioReconnects=0;
  try{ toast('「'+(tr.name||'电台')+'」线路不稳，自动切换备用线路（'+(tr.__radioIdx+1)+'/'+list.length+'）…','warn'); }catch(e){}
  startRadioTrack(tr,false);
  try{ if(state.playing) play(); }catch(e){}
}
/* v1.9.40：手机网络抖动时，同线路原位重连比换备用线路更快恢复；
   若重连两次仍卡，才交给 radioFailover 切线路。 */
function radioReconnect(tr){
  if(!tr||tr.kind!=='radio') return;
  tr.__radioReconnects=(tr.__radioReconnects||0)+1;
  try{ toast('「'+(tr.name||'电台')+'」缓冲中断，正在重连…','warn'); }catch(e){}
  try{ audioB.removeAttribute('src'); }catch(e){}   /* 清掉旧 src，确保 startOnline 重新发起请求 */
  startRadioTrack(tr,false);
  try{ if(state.playing) play(); }catch(e){}
}
/* v1.9.40：直播流频繁欠载（waiting）时自动降到 24k 线路 —— 手机网络带宽/抖动撑不住 64k 时
   低码率更容易连续出声。起播阶段与 30 秒窗口外不计数，避免误降。 */
function radioBufHit(el){
  const pl=currentPl(); const tr=(pl&&state.track>=0)?pl.tracks[state.track]:null;
  if(!tr||tr.kind!=='radio'||el!==audioB||!state.playing) return;
  if(!tr.__radioStarted) return;
  const now=Date.now();
  if(now-(tr.__radioBufAt||0)>30000) tr.__radioBufHits=0;
  tr.__radioBufAt=now;
  tr.__radioBufHits=(tr.__radioBufHits||0)+1;
  if(tr.__radioBufHits<4||tr.__radioLow) return;
  const list=radioCandidates(tr);
  let lowIdx=-1;
  for(let i=0;i<list.length;i++){ if(/\/24k\./.test(list[i])){ lowIdx=i; break; } }
  if(lowIdx<0||lowIdx===tr.__radioIdx) return;
  tr.__radioLow=true; tr.__radioBufHits=0;
  try{ toast('网络不稳，已切到低码率线路继续播放','warn'); }catch(e){}
  tr.__radioIdx=lowIdx;
  startRadioTrack(tr,false);
  try{ if(state.playing) play(); }catch(e){}
}
async function loadTrack(idx, userPick){
  const pl=currentPl();
  if(!pl||!pl.tracks.length) return;
  idx=clamp(idx,0,pl.tracks.length-1);
  const prevIdx=state.track;
  state.track=idx;
  __rescued=false;                             /* 换歌：允许这套保护重新介入一次 */
  audEl=null; audPos=0;                        /* 换歌：可听进度从零开始，别拿上一首的基线 */
  const tr=pl.tracks[idx];
  if(tr){
    /* v1.9.35：自动续播/单曲循环同一首时不重置试听换源状态 ——
       旧实现在这里无条件清零，导致 30 秒试听链播完又原样重来，永远换不到完整版、也永远停不下来。
       只有用户主动点歌/切歌，或换到另一首时才重新获得一轮换源机会。 */
    const resetTrial = userPick || idx!==prevIdx || !tr.__trialExhausted;
    if(resetTrial){
      tr.__nameRelinked=false;                 /* v1.9.29：主动切歌给这首歌一次「放不出自动换源搜索」的机会 */
      tr.__relinkCount=0;                      /* v1.9.32：试听换源计数与已拒收链一并重置 */
      tr.__trialCheckedUrl=''; tr.__trialUrls=[]; tr.__triedKeys=[]; tr.__trialExhausted=false;
    }
  }
  cancelPrefetch();                            /* 切歌先掐掉上一首的在途预取，避免请求叠积 */
  if(actx&&gainNode){ try{ gainNode.gain.cancelScheduledValues(actx.currentTime); gainNode.gain.setTargetAtTime(0,actx.currentTime,0.04);}catch(e){} }
  if(lastBlob){ try{ URL.revokeObjectURL(lastBlob); }catch(e){} lastBlob=null; }
  if(localObjUrl){ try{ URL.revokeObjectURL(localObjUrl); }catch(e){} localObjUrl=null; }   /* 本地文件的 objectURL 以前从不释放，切歌越多泄漏越多 */
  audio.pause(); audioO.pause(); audioB.pause();
  state.playing=false;         /* 元素已全部停下，语义上就是没在播；否则缓存下载会把「切歌瞬间的空缓冲」误判成播放断粮 */
  pendingAutoPlay=false;
  /* v1.9.5：不再 disconnect audioO 的音频图 —— 元素被接管过就永久绑在图上，
     断开后它再也没有任何输出。网络流已改由 audioB 承担，audioO 只在播同源 blob 时发声，
     保持图连通既安全又省掉每次重建（重建期间还会丢几帧频谱）。 */
  audioO.removeAttribute('data-blob');
  audio.removeAttribute('src'); audioO.removeAttribute('src'); audioB.removeAttribute('src');
  if(tr.kind==='local'&&tr.file){ localObjUrl=URL.createObjectURL(tr.file); audio.src=localObjUrl; setActive(audio); }
  else if(tr.kind==='radio'&&tr.url){
    /* v1.9.19 网络电台：直播流直接出声，跳过缓存/按名搜索/接口换链/歌词匹配。
       时长设为 0 —— 进度条显示「直播」而不是 0:00 / 拖动条。 */
    try{ state.dur=0; state.cur=0; $('totTime').textContent='直播'; $('curTime').textContent='● LIVE'; }catch(e){}
    startRadioTrack(tr, idx!==prevIdx || !!userPick);
    setLrc(null); followCurrentPage(); pushRecent(tr); updateDisplay(); renderPl();
    play(); applyVolume(true); watchVolume();
    return;
  }
  else{
    if(!tr.url&&!(tr.meta&&tr.meta.id)&&tr.name){
      /* 榜单加入的歌只有「歌名+歌手」：第一次播放前先按名搜索补全链接（v1.8.15） */
      const okName=await resolveTrackByName(tr);
      if(state.track!==idx) return;              /* 等待搜索期间用户已切歌 */
      if(!okName){                               /* 没搜到：提示已弹，别留一个「信息已显示、播放没起来」的半死状态 */
        state.playing=false;
        try{ setIcon(false); updateDisplay(); }catch(e){}
        return;
      }
    }
    let url=tr.url||'';
    /* ★ 先看本地缓存：命中就直接出声，不问接口要链接、不花一分流量 */
    const dk=diskKey(tr, effQuality());
    if(dk){
      const disk=await withTimeout(diskGet(dk, tr.url||''), 1200, null);
      if(disk&&looksLikeAudio(disk)){
        if(state.track!==idx){ if(state.track>=0) return; }
        tr.__blob=disk; holdBlob(tr);
        startOnlineBlob(url, tr, disk);
        setLrc(tr.lrc||null); ensureLrc(tr); followCurrentPage(); pushRecent(tr); updateDisplay(); renderPl();
        play(); applyVolume(true); watchVolume(); if(!tr.lrc) autoMatchLrc(tr);
        return;
      }
    }
    // 在线歌播放链接有时效，按所选音质重新获取新链接再播；取不到该码率则回退默认并提示
    if(tr.meta&&tr.meta.id){
      /* 整体 12 秒上限 + 已切歌即收手：接口全挂时也不能让这一首无限期挂着 */
      const r=await withTimeout(
        resolveOnlineUrl(tr, function(){ return state.track!==idx; }),
        12000, {url:url, hit:true, got:false});
      if(r&&r.url){ url=r.url; }
      const qs=$('qualitySel'); if(r&&!r.hit&&state.quality&&state.quality!=='auto'){ toast('无此音质源，正使用默认音质','warn'); if(qs) qs.classList.add('q-warn'); } else if(qs){ qs.classList.remove('q-warn'); }
      if(state.track!==idx) return;
      /* v1.9.29：清单里这首歌的链接彻底失效、所有接口用这个 ID 都取不到链时，
         自动按「歌名+歌手」走候选池换源搜索，搜到能播的版本就原位续播 —— 不用用户手动去搜。
         仅在确实没取到新链(got=false)时兜底；搜不到就保留原来的链接，不打断播放。 */
      if((!r||r.got===false) && tr.name){
        const keepUrl=url;
        const okName=await resolveTrackByName(tr);
        if(state.track!==idx) return;
        if(okName && tr.url){ url=tr.url; toast('原链接失效，已自动换源搜索到可播版本','ok'); }
        else { tr.url=keepUrl; }   /* 没搜到：还原旧链，维持原行为 */
      }
    }
    if(state.track!==idx) return;          // 已被更晚的切换覆盖
    startOnline(url, tr);
  }
  setLrc(tr.lrc||null); ensureLrc(tr);
  followCurrentPage();
  pushRecent(tr);                              /* 记入「最近播放」，去重并按最新在前 */
  updateDisplay(); renderPl();
  play();
  applyVolume(true);
  watchVolume();
  if(!tr.lrc) autoMatchLrc(tr);
}
async function autoMatchLrc(tr){
  if(!tr||tr.lrc) return;
  const norm=s=>String(s||'').replace(/[（(【\[].*$/,'').replace(/[\s·\-_~]/g,'').toLowerCase();
  let best=null;
  if(tr.meta&&tr.meta.lyricId){ best=tr.meta.lyricId; }
  else{
    let gd=[];
    try{ gd=await gdSearch(tr.name||''); }catch(e){}
    if(!gd.length){ toast('没自动匹配到歌词，可点「在线匹配歌词」自己改关键词搜','warn'); return; }
    const base=norm(tr.name);
    const cand=gd.find(g=>g.name&&norm(g.name)===base)||gd[0];
    if(cand&&cand.meta&&cand.meta.lyricId) best=cand.meta.lyricId;
  }
  if(!best){ toast('没自动匹配到歌词，可点「在线匹配歌词」自己改关键词搜','warn'); return; }
  let lrcText=null;
  try{ lrcText=await gdLyric(best); }catch(e){}
  if(lrcText&&lrcText.trim()){ tr.lrc=lrcText; lyricPut(lyricKey(tr),lrcText); savePrefs(); setLrc(lrcText); toast('已自动匹配歌词'); }
  else{ toast('没自动匹配到歌词，可点「在线匹配歌词」自己改关键词搜','warn'); }
}
/* ---- 换源取链（v1.9.28）：对当前在线歌强制走已导入的 lx 音源（星海等）重新取链 ----
   日常播放仍走常规源（清羽）；这个按钮是「我想用星海这首」时手动按一下。
   成功：替换当前链接并原位续播（保留进度）。失败：保持原播放不动，只提示原因。 */
async function relinkLxCurrent(){
  const pl=currentPl(); const tr=pl&&pl.tracks[state.track];
  if(!tr || tr.kind==='local' || tr.kind==='radio'){ toast('当前不是在线歌曲，无需换源取链','warn'); return; }
  if(!(tr.meta&&tr.meta.id)){ toast('这首歌没有曲目 ID，无法用 lx 音源取链','warn'); return; }
  const hasLx=((typeof lxMeta!=='undefined')&&lxMeta)||((typeof lxBase!=='undefined')&&lxBase);
  if(typeof lxResolve!=='function'||!hasLx){ toast('还没导入 lx 音源：请先到「API源」装载 .js 文件','warn'); return; }
  const btn=$('btnRelinkLx'); if(btn){ btn.disabled=true; }
  toast('正在用 lx 音源重新取链…');
  const idx=state.track, wasPlaying=state.playing;
  const el=activeEl; const pos=(el&&isFinite(el.currentTime))?el.currentTime:0;
  let r=null;
  try{ r=await withTimeout(lxResolve(tr, effQuality()), 13000, null); }catch(e){}
  if(btn){ btn.disabled=false; }
  if(state.track!==idx) return;                       /* 取链期间用户已切歌：放弃 */
  if(!r||!r.url){ toast('lx 音源没能给出链接（源失效或未授信），已保持原来的播放','err'); return; }
  tr.url=r.url;                                        /* 记住新链，切歌回来/下载都用它 */
  startOnline(r.url, tr);                              /* 走网络流 + 后台缓存（接频谱） */
  const restore=function(){
    if(pos>0){
      try{ audioB.currentTime=(isFinite(audioB.duration)&&audioB.duration>0)?Math.min(pos,audioB.duration-0.5):pos; }catch(e){}
    }
    if(wasPlaying){ try{ play(); }catch(e){} }
  };
  if(audioB.readyState>=1) restore();
  else{
    audioB.addEventListener('loadedmetadata',function h(){ audioB.removeEventListener('loadedmetadata',h); restore(); },{once:true});
    setTimeout(function(){ if(state.track===idx && audioB.paused && wasPlaying) try{ play(); }catch(e){} },2500); /* 元数据不来也别卡住 */
  }
  const nm=((typeof lxMeta!=='undefined')&&lxMeta&&lxMeta.name)||'lx 音源';
  toast('已用 '+nm+' 重新取链'+(pos>1?(' · 从 '+Math.round(pos)+'s 续播'):''),'ok');
}
$('btnRelinkLx').addEventListener('click',relinkLxCurrent);
/* v1.9.29：链接真正播放失败（audio error）时，自动按「歌名+歌手」换源搜索重试一次。
   v1.9.32：试听片段（30 秒预览 / VIP 提示音）不会触发 error，改由 loadedmetadata / ended 判出后
   走同一条换源通道，但允许按源列表 12345 最多轮转 5 次、跳过已判试听的链，直到找到完整版。
   带 __nameRelinked / __relinkCount 防循环：主动切歌重置，绝不无限重试。 */
const TRIAL_RELINK_MAX=5;
let nameRelinkBusy=false;
async function autoRelinkOnError(idx, reason){
  if(nameRelinkBusy) return;
  const pl=currentPl(); const tr=pl&&pl.tracks[idx];
  if(!tr || tr.kind==='local' || tr.kind==='radio' || !tr.name) return;
  if(state.track!==idx) return;                       /* 已切歌：别动 */
  const isTrial=(reason==='trial');
  if(!isTrial){
    if(tr.__nameRelinked){ toast('已自动换源搜索过仍放不出，请手动搜索或换一首','err'); return; }
    tr.__nameRelinked=true;
  }
  tr.__relinkCount=tr.__relinkCount||0;
  if(isTrial && tr.__trialExhausted){
    toast('这首歌各源都只有30秒试听（多为VIP/付费曲），不再自动重试','warn');
    return;
  }
  if(tr.__relinkCount>=TRIAL_RELINK_MAX){
    if(isTrial) tr.__trialExhausted=true;
    toast(isTrial?'已依次试过所有源，均只有试听片段（多为VIP/付费曲）':'已自动换源搜索过仍放不出，请手动搜索或换一首','err');
    return;
  }
  tr.__triedKeys=tr.__triedKeys||[];
  nameRelinkBusy=true;
  try{
    /* v1.9.35：一轮轮转拿到的仍是已试过的源（或该源取链失败）时，继续走到下一个源，
       直到把源池走完或找到非试听链 —— 旧实现试一次失败就收手，结果一直停在 30 秒试听上。 */
    const maxLoop=TRIAL_RELINK_MAX;
    while(tr.__relinkCount<maxLoop){
      if(state.track!==idx) return;
      tr.__relinkCount++;
      toast(isTrial?('检测到试听片段，正在按源列表换源（第 '+tr.__relinkCount+' 次）…'):'链接放不出，正在自动换源搜索…','warn');
      let ok=false;
      try{
        ok=await resolveTrackByName(tr, isTrial
          ? {rotated:true, excludeUrls:tr.__trialUrls||[], triedKeys:tr.__triedKeys, silent:true}
          : {silent:true, excludeUrls:[tr.url], triedKeys:tr.__triedKeys});
      }catch(e){ ok=false; }
      if(state.track!==idx) return;
      if(ok && tr.url){
        startOnline(tr.url,tr);
        toast((isTrial?'已换到新源：':'已自动换源搜索并重试：')+tr.name,'ok');
        try{ play(); }catch(e){}
        return;
      }
      if(!isTrial) break;                              /* 失效换源维持旧行为：只试一次 */
    }
    if(isTrial){
      tr.__trialExhausted=true;
      toast('已依次试过所有源，这首歌只有30秒试听（多为VIP/付费曲）；可导入支持该曲的lx音源后再试','err');
    }else{
      toast('已自动换源搜索过仍放不出，请手动搜索或换一首','err');
    }
  }finally{ nameRelinkBusy=false; }
}
$('btnPlay').addEventListener('click',toggle);
$('btnStop').addEventListener('click',stop);
$('btnPrev').addEventListener('click',()=>{ const pl=currentPl(); if(pl&&pl.tracks.length){ loadTrack(state.track>0?state.track-1:pl.tracks.length-1, true); } });
$('btnNext').addEventListener('click',()=>{ const pl=currentPl(); if(pl&&pl.tracks.length){ loadTrack((state.track+1)%pl.tracks.length, true); } });
function nudgeSkip(dt){ const el=activeEl; const d=(el&&el.duration)||state.dur; if(!d) return; let t=(el&&el.currentTime||0)+dt; t=clamp(t,0,d); try{ el.currentTime=t; }catch(e){} state.cur=t; seekRender(); updateDisplay(); }
function bindHold(id,fn){ const b=$(id); if(!b) return; let iv=null; const start=(e)=>{ e.preventDefault(); fn(); iv=setInterval(fn,260); }; const stop=()=>{ if(iv){ clearInterval(iv); iv=null; } }; b.addEventListener('pointerdown',start); b.addEventListener('pointerup',stop); b.addEventListener('pointerleave',stop); b.addEventListener('pointercancel',stop); }
bindHold('btnBack15',()=>nudgeSkip(-15));
bindHold('btnFwd15',()=>nudgeSkip(15));
$('btnShuffle').addEventListener('click',()=>{ state.shuffle=!state.shuffle; refreshShuffle(); savePrefs(); toast(state.shuffle?'随机播放：开':'随机播放：关'); });
$('btnRepeat').addEventListener('click',()=>{ state.repeat=(state.repeat+1)%3; refreshRepeat(); savePrefs(); });
function refreshShuffle(){
  const btn=$('btnShuffle'); if(!btn) return;
  btn.classList.toggle('off',!state.shuffle);
  btn.title='随机播放：'+(state.shuffle?'开':'关');
}
function refreshRepeat(silent){
  const btn=$('btnRepeat'); if(!btn) return;
  btn.classList.toggle('off',state.repeat===0);
  const badge=$('repeatBadge');
  /* 角标区分循环模式：关=空，单曲=1，列表=∞；配合描边高亮，两个键同亮也不再混淆 */
  if(badge) badge.textContent = state.repeat===1 ? '1' : (state.repeat===2 ? '∞' : '');
  const t=['循环模式：关','单曲循环','列表循环'][state.repeat];
  btn.title=t;
  if(!silent) toast('播放模式：'+['关','单曲循环','列表循环'][state.repeat]);
}
function randOther(n){ const pl=currentPl(); if(!pl||pl.tracks.length<2) return n; let r; do{ r=Math.floor(Math.random()*pl.tracks.length); }while(r===n); return r; }
function onEnded(){
  /* v1.9.19 电台：直播流若意外断开，重连当前台而不是跳到下一首/停止 */
  const _pl=currentPl(); const _tr=(_pl&&state.track>=0)?_pl.tracks[state.track]:null;
  if(_tr&&_tr.kind==='radio'){ setTimeout(function(){ if(state.track>=0&&currentPl()===_pl&&currentPl().tracks[state.track]===_tr) loadTrack(state.track); },800); return; }
  /* v1.9.32：30 秒试听片段会正常播完并触发 ended（不触发 audio error）。
     若实际时长落在试听区间且还有换源余量，拒收它、按源列表换完整版，而不是直接跳下一首。 */
  if(_tr&&_tr.kind==='online'&&_tr.meta&&_tr.meta.id&&state.dur>0&&state.dur<=36&&
     !_tr.__trialExhausted&&(_tr.__relinkCount||0)<TRIAL_RELINK_MAX&&typeof autoRelinkOnError==='function'){
    autoRelinkOnError(state.track,'trial');
    return;
  }
  /* 「播完当前这首后停止」优先于循环/随机：先让他停，不再自动接下一首 */
  if(typeof sleepAfterTrack!=='undefined' && sleepAfterTrack){
    sleepClear();
    toast('当前曲目已播完，按设定停止播放','ok');
    state.playing=false;
    updateDisplay();
    return;
  }
  const pl=currentPl(); if(!pl||!pl.tracks.length) return;
  if(state.repeat===1){
    /* v1.9.35：确认只有试听片段的歌不再单曲循环原地重播 30 秒 ——
       直接按列表顺序走下一首；歌单只有这一首就停下并说明原因。 */
    if(_tr&&_tr.kind==='online'&&_tr.__trialExhausted){
      toast('这首歌仅30秒试听，已跳过单曲循环','warn');
      if(pl.tracks.length<=1){ stop(); return; }
    }else{ loadTrack(state.track); return; }
  }
  let next;
  if(state.shuffle) next=randOther(state.track);
  else { next=state.track+1; if(next>=pl.tracks.length){ if(state.repeat===0){ stop(); return; } next=0; } }
  loadTrack(next);
}
/* ---- 在线播放优化：缓冲状态提示 + 下一首预加载 ---- */
let bufTimer=null, lastPrefetch=-1;
function setBuffering(on){
  const d=$('dStatus');
  if(on){
    if(state.playing&&d) d.textContent='缓冲中…';
    clearTimeout(bufTimer);
    bufTimer=setTimeout(function(){
      if(state.playing&&activeEl&&activeEl.readyState<3){
        toast('网络较慢，正在缓冲…可稍候或改用本地音乐','warn');
      }
    },3500);
  }else{
    clearTimeout(bufTimer); bufTimer=null;
    if(state.playing&&d) d.textContent='播放中';
  }
}
const prefetched={};
function prefetchNext(){
  const pl=currentPl();
  if(!pl||!pl.tracks.length) return;
  const ni=(state.track+1)%pl.tracks.length;
  const tr=pl.tracks[ni];
  if(!tr||tr.kind!=='online') return;
  (async function(){
    let url=tr.url||'';
    if(tr.meta&&tr.meta.id){ try{ const f=await gdPlay(tr.meta.id); if(f) url=f; }catch(e){} }
    if(!url||prefetched[url]) return;
    prefetched[url]=1;
    try{ const pa=new Audio(); pa.preload='auto'; pa.crossOrigin='anonymous'; pa.src=url; pa.load(); }catch(e){}
  })();
}
function maybePrefetch(){
  const dur=activeEl&&activeEl.duration?activeEl.duration:state.dur;
  if(dur>0&&state.dur>0&&(activeEl?activeEl.currentTime:state.cur)/dur>=0.5&&lastPrefetch!==state.track){
    lastPrefetch=state.track; prefetchNext();
  }
}
function bindAudio(el){
  el.addEventListener('waiting',function(){ if(el!==activeEl) return; setBuffering(true); try{ if(typeof radioBufHit==='function') radioBufHit(el); }catch(e){} });
  el.addEventListener('stalled',function(){ if(el!==activeEl) return; setBuffering(true); });
  el.addEventListener('playing',function(){ if(el!==activeEl) return; setBuffering(false); });
  el.addEventListener('canplay',function(){ if(el!==activeEl) return; setBuffering(false); });
  el.addEventListener('seeked',function(){ if(el!==activeEl) return; setBuffering(false);
    /* 用户主动跳转：可听进度立刻对齐到目标位置，别让它把进度拉回旧值 */
    audEl=el; audPos=el.currentTime||0; });
  el.addEventListener('timeupdate',function(){ if(el!==activeEl) return; if(state.playing) maybePrefetch(); });
  el.addEventListener('loadedmetadata',()=>{ if(el!==activeEl) return;
    const tr=(currentPl()&&state.track>=0)?currentPl().tracks[state.track]:null;
    if(tr&&tr.kind==='radio'){ state.dur=0; $('totTime').textContent='直播'; renderProg(); return; }  // 直播流 duration=Infinity，别碰进度条
    const d=el.duration;
    state.dur=(isFinite(d)&&d>0)?d:0; $('totTime').textContent=fmtDur(state.dur); renderProg(); if(el===audioO) routeOnline();
    /* v1.9.32：真实时长一出来就判试听片段（在线曲库曲目），命中即拒收并轮转找完整版 */
    if(tr && tr.kind==='online' && state.dur>0) checkTrialClip(tr, state.dur, 0); });
  el.addEventListener('timeupdate',()=>{ if(el!==activeEl) return;
    const t=el.currentTime||0;
    /* readyState>=3 表示后头还有不间断的数据、声音是真在出的；
       低于 3 说明在饿缓冲，此时不让进度往前走（否则慢网会「假装」播过去）。
       暂停状态下 currentTime 是用户主动定位的结果，照常采用。
       v1.9.5：再加一条「实际在推进」——部分 WebView 在大 blob 上 readyState 停在 2
       却正常出声、currentTime 稳定前进，旧判据会把进度钳死在上一帧，
       表现就是「主界面进度一直 0，锁屏那边进度条却在正常走」。 */
    const healthy=(el.readyState>=3)||!state.playing||(t>audPos+0.05);
    if(healthy){ audEl=el; audPos=t; state.cur=t; }
    else { state.cur=Math.min(t,audPos); }
    seekRender(); updateLrc(state.cur); try{ nativeMusicSync(); }catch(e){} });
  el.addEventListener('ended',onEnded);
  el.addEventListener('play',()=>{ if(el!==activeEl) return; state.playing=true; setIcon(true); updateDisplay(); });
  el.addEventListener('pause',()=>{ if(el!==activeEl) return; state.playing=false; setIcon(false); });
  el.addEventListener('error',()=>{ if(el!==activeEl) return; if(!el.getAttribute('src')) return; if(el===audioB&&opSrc){ if(blobReady&&blobTarget===opSrc){ adoptBlob(); return; } if(cacheUrl){ /* 网络流挂了但缓存在下：别报错，安静等缓存，完成自动播 */ pendingAutoPlay=true; return; } const _pl=currentPl(); const _tr=_pl&&state.track>=0?_pl.tracks[state.track]:null; /* v1.9.36：播到一半网络瞬断先原链接原位重试一次，别立刻当失效源换到 30 秒试听 */ if(_tr&&_tr.kind==='online'&&el.error&&el.error.code===2&&(el.currentTime||0)>1&&_tr.__errRetryUrl!==opSrc){ _tr.__errRetryUrl=opSrc; const _pos=el.currentTime||0; try{ setBuffering(true); el.src=desktopUrl(opSrc); }catch(e){} el.addEventListener('loadedmetadata',function h(){ el.removeEventListener('loadedmetadata',h); try{ el.currentTime=_pos; }catch(e){} if(state.playing){ try{ el.play().catch(function(){}); }catch(e){} } },{once:true}); setTimeout(function(){ if(el===activeEl&&state.playing&&el.paused){ try{ el.play().catch(function(){}); }catch(e){} } },2500); return; } if(_tr&&_tr.kind==='online'&&_tr.name&&typeof autoRelinkOnError==='function'){ autoRelinkOnError(state.track); return; } if(_tr&&_tr.kind==='radio'){ radioFailover(_tr,'error'); return; } toast('在线播放失败：链接失效或网络中断，稍后重试或换一首','err'); return; } if(el===audioO&&opSrc){ if(opStage===0){ if(blobReady){ adoptBlob(); return; } const ap=aliveProxies(); if(ap.length){ opStage=1; audioO.removeAttribute('crossorigin'); audioO.removeAttribute('data-blob'); audioO.src=ap[0]+encodeURIComponent(opSrc); return; } opStage=2; attachB(); audioB.src=blobReady?URL.createObjectURL(blobReady):desktopUrl(opSrc); setActive(audioB); play(); return; } if(opStage===1){ opStage=2; attachB(); audioB.src=blobReady?URL.createObjectURL(blobReady):desktopUrl(opSrc); setActive(audioB); play(); return; } } toast('无法播放：链接失效或文件不可用'+(el.error&&el.error.code?('（媒体错误 '+el.error.code+'）'):''),'err'); });
}
bindAudio(audio); bindAudio(audioO); bindAudio(audioB);
/* ---- 缓冲状态巡检（v1.8.20-beta2）----
   waiting/stalled 事件在部分 WebView 上切歌后不派发，状态就一直停在「播放中」，
   进度却不动，用户分不清是没源还是在缓存。每 700ms 看一眼 activeEl.readyState：
   · >=3（后头有连续数据）→ 若之前显示「缓冲中」，纠正回「播放中」；
   · <3  → 把「播放中/缓冲中」纠正成「缓冲中 N%」（N 取 buffered 末端占比，
           能看出缓存有没有在涨：涨=在缓存，一直 0=源有问题，随后 error 会报）。
   其它状态（就绪/已暂停/缓存中 N%）一律不动，避免抢缓存下载进度和暂停语义。 */

function seekRender(){
  const tr=(currentPl()&&state.track>=0)?currentPl().tracks[state.track]:null;
  const isRadio=tr&&tr.kind==='radio';
  const p=state.dur>0?clamp(state.cur/state.dur,0,1):0;
  $('seekFill').style.width=(p*100)+'%'; $('seekKnob').style.left=(p*100)+'%';
  $('curTime').textContent=isRadio?'● LIVE':fmtDur(state.cur);   // 电台：直播无进度
  renderProg();
}

/* 进度条 / 音量条（点击+拖动） */
function makeBar(barEl,setVal){
  let drag=false;
  function pos(e){ const r=barEl.getBoundingClientRect(); if(r.height>r.width) return clamp(1-(e.clientY-r.top)/r.height,0,1); return clamp((e.clientX-r.left)/r.width,0,1); }
  barEl.addEventListener('pointerdown',e=>{ drag=true; try{barEl.setPointerCapture(e.pointerId);}catch(_){} setVal(pos(e)); });
  barEl.addEventListener('pointermove',e=>{ if(drag) setVal(pos(e)); });
  barEl.addEventListener('pointerup',()=>{ drag=false; });
  barEl.addEventListener('pointercancel',()=>{ drag=false; });
}
makeBar($('seekBar'),p=>{ if(state.dur){ activeEl.currentTime=p*state.dur; state.cur=p*state.dur; seekRender(); } });
makeBar($('volBar'),p=>{ state.vol=clamp(p,0,1); ensureCtx(); applyVolume(); savePrefs(); });

