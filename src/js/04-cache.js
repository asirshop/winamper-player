/* ================= 持久音频缓存（IndexedDB） ================= */
const DISK_DB='winamper_media', DISK_STORE='audio', DISK_META='winamper_disk_cache_meta';
/* v1.8.14：歌词也进这个库（独立 store）。以前歌词挂在歌曲对象上随歌单写 localStorage，
   几百首就能把 5MB 配额吃满；一旦写失败，整个歌单/设置都会停用保存。挪进 IndexedDB 后彻底解耦。 */
const LYR_STORE='lyrics';
const DISK_DEFAULT_MB=500, DISK_MIN_MB=100, DISK_MAX_MB=20480;   /* 上限最高 20 GB：高清（SQ/Hi-Res）一首 30~80MB，留给重度用户 */
let diskDb=null, diskOk=true, diskReady=null;   /* diskOk=false 表示浏览器不支持/隐私模式，退回纯内存缓存 */
let diskBytes=0, diskCount=0;                   /* 由 meta 记录累加，避免每次开页统计几十万个字节 */
const diskPending=new Set();                    /* 正在写入的键，避免同一首并发写两份 */

/* 缓存键：歌名+歌手+音质。URL 带时效，绝不能进键里 */
function diskKey(tr,quality){
  if(!tr) return '';
  const name=String(tr.name||'').trim(), art=String(tr.artist||tr.art||'').trim();
  if(!name) return '';
  return name+'|'+art+'|'+String(quality||'auto');
}
function diskLimitBytes(){
  let mb=parseInt(localStorage.getItem('winamper_cache_mb')||'',10);
  if(!(mb>=DISK_MIN_MB)) mb=DISK_DEFAULT_MB;
  if(mb>DISK_MAX_MB) mb=DISK_MAX_MB;
  return mb*1024*1024;
}
function diskOpen(){
  if(diskReady) return diskReady;
  diskReady=new Promise(function(res){
    let req=null;
    try{ req=indexedDB.open(DISK_DB,2); }catch(e){ diskOk=false; res(null); return; }
    if(!req){ diskOk=false; res(null); return; }
    req.onupgradeneeded=function(){
      const db=req.result;
      if(!db.objectStoreNames.contains(DISK_STORE)){
        const os=db.createObjectStore(DISK_STORE,{keyPath:'k'});
        os.createIndex('t','t');                     /* 按写入时间淘汰（近似 LRU，够用且实现简单） */
      }
      if(!db.objectStoreNames.contains(LYR_STORE)){
        db.createObjectStore(LYR_STORE,{keyPath:'k'});   /* 歌词：只有 key 一个索引，永不参与「清缓存」 */
      }
    };
    req.onsuccess=function(){ diskDb=req.result; diskOk=true;
      diskDb.onversionchange=function(){ try{ diskDb.close(); }catch(e){} diskDb=null; diskReady=null; };
      try{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persist(); }catch(e){}
      res(diskDb); };
    req.onerror=function(){ diskOk=false; res(null); };
    req.onblocked=function(){ diskOk=false; res(null); };
  });
  return diskReady;
}
function diskTx(mode){ if(!diskDb) return null; try{ return diskDb.transaction([DISK_STORE],mode).objectStore(DISK_STORE); }catch(e){ return null; } }
function diskLoadMeta(){
  try{ const o=JSON.parse(localStorage.getItem(DISK_META)||'{}');
       /* 同 fmtSize：bytes 超过 2GB 后 |0 会溢出，下次启动的统计就直接是错的 */
       diskBytes=Math.max(0,Math.floor(+o.bytes||0)); diskCount=Math.max(0,Math.floor(+o.count||0)); }catch(e){ diskBytes=0; diskCount=0; }
}
function diskSaveMeta(){ try{ localStorage.setItem(DISK_META,JSON.stringify({bytes:diskBytes,count:diskCount})); }catch(e){} }
function diskStat(){ return {bytes:diskBytes,count:diskCount,ok:diskOk,limit:diskLimitBytes()}; }
/* 取当前语言下的文案：zh 原样，en/tw 让应用翻译层去处理 */
function _L(s){
  try{
    if(typeof window.__wmTr==='function'){ const o=window.__wmTr(s); if(o) return o; }
    const l=localStorage.getItem('winamper_lang')||'zh-CN';
    if(l==='zh-TW'&&typeof window.__wmS2T==='function') return window.__wmS2T(s);
  }catch(e){}
  return s;
}
/* 给可能永久挂起的异步操作套一个上限：IndexedDB 在个别 WebView 上会静默卡死，
   一旦 await 永不返回，这首歌不播、后面每首也都卡在同一行。宁可跳过缓存直接走网络。 */
function withTimeout(p, ms, fallback){
  return Promise.race([
    Promise.resolve(p).catch(function(){ return fallback; }),
    new Promise(function(r){ setTimeout(function(){ r(fallback); }, ms); })
  ]);
}
/* 异步读：先热层，再 IndexedDB。命中后回填热层 */
async function diskGet(key,urlForHot){
  if(!key) return null;
  if(urlForHot){ const hot=cacheGet(urlForHot); if(hot) return hot; }
  const db=await diskOpen(); if(!db) return null;
  let tx;
  try{ tx=db.transaction([DISK_STORE],'readonly'); }catch(e){ return null; }
  const blob=await new Promise(function(res){
    let req; try{ req=tx.objectStore(DISK_STORE).get(key); }catch(e){ res(null); return; }
    req.onsuccess=function(){ const rec=req.result; res(rec&&rec.b?rec.b:null); };
    req.onerror=function(){ res(null); };
  });
  if(!blob) return null;
  if(urlForHot) cachePut(urlForHot,blob);
  diskTouch(key);            /* 异步刷新「最后使用时间」，不拖慢本次取用 */
  return blob;
}
/* 只改时间戳，不重写音频本体：单独开事务，失败也不影响播放 */
function diskTouch(key){
  if(!diskDb) return;
  try{
    const t=diskDb.transaction([DISK_STORE],'readwrite').objectStore(DISK_STORE);
    const g=t.get(key);
    g.onsuccess=function(){
      const rec=g.result; if(!rec||!rec.b) return;
      rec.t=Date.now();
      try{ t.put(rec); }catch(e){}
    };
  }catch(e){}
}
/* 异步写：超上限就按时间从旧到新删，直到落进预算 */
async function diskPut(key,blob){
  if(!key||!blob||!diskOk||diskPending.has(key)) return false;
  const size=blob.size||0; if(size<1024) return false;
  const limit=diskLimitBytes();
  if(size>limit) return false;                      /* 单首就超总预算，不落盘 */
  diskPending.add(key);
  try{
    const db=await diskOpen(); if(!db) return false;
    const os=diskTx('readonly');
    const old=await new Promise(function(res){
      let req; try{ req=os.get(key); }catch(e){ res(null); return; }
      req.onsuccess=function(){ res(req.result||null); }; req.onerror=function(){ res(null); };
    });
    if(old&&old.b){ diskBytes-=old.b.size||0; diskCount--; }
    /* 等事务 oncomplete：IndexedDB 的 put 在 onsuccess 时还没真正 commit，紧接着读会读不到 */
    let ptx;
    try{ ptx=db.transaction([DISK_STORE],'readwrite'); }catch(e){ return false; }
    await new Promise(function(res){
      try{ ptx.objectStore(DISK_STORE).put({k:key,b:blob,t:Date.now(),n:String(blob.type||'')}); }catch(e){ res(); return; }
      ptx.oncomplete=function(){ res(); }; ptx.onerror=function(){ res(); }; ptx.onabort=function(){ res(); };
    });
    diskBytes+=size; diskCount++;
    /* 超额淘汰：全部清掉也超（比如刚把上限调小）时直接清空 */
    while((diskBytes>limit||diskCount>8000)&&diskCount>0){
      const done=await diskEvictOldest();
      if(!done) break;
    }
    diskSaveMeta();
    return true;
  }catch(e){ return false; }
  finally{ diskPending.delete(key); }
}
async function diskEvictOldest(){
  const db=await diskOpen(); if(!db) return false;
  const r=diskTx('readonly'); if(!r) return false;
  const first=await new Promise(function(res){
    let req; try{ req=r.index('t').openCursor(); }catch(e){ res(null); return; }
    req.onsuccess=function(){ res(req.result||null); }; req.onerror=function(){ res(null); };
  });
  if(!first) return false;
  const key=first.value.k, sz=(first.value.b&&first.value.b.size)||0;
  let dtx;
  try{ dtx=db.transaction([DISK_STORE],'readwrite'); }catch(e){ return false; }
  await new Promise(function(res){
    try{ dtx.objectStore(DISK_STORE).delete(key); }catch(e){ res(); return; }
    dtx.oncomplete=function(){ res(); }; dtx.onerror=function(){ res(); }; dtx.onabort=function(){ res(); };
  });
  diskBytes-=sz; diskCount--; if(diskBytes<0) diskBytes=0; if(diskCount<0) diskCount=0;
  diskSaveMeta();
  return true;
}
async function diskClear(){
  const db=await diskOpen();
  if(db){
    /* 逐条删除（不用 clear()）：某些 WebView 上 clear() 后再开事务会卡住 */
    const keys=await new Promise(function(res){
      let tx; try{ tx=db.transaction([DISK_STORE],'readonly'); }catch(e){ res([]); return; }
      let rq; try{ rq=tx.objectStore(DISK_STORE).getAllKeys(); }catch(e){ res([]); return; }
      rq.onsuccess=function(){ res(rq.result||[]); }; rq.onerror=function(){ res([]); };
    });
    if(keys.length){
      await new Promise(function(res){
        let tx; try{ tx=db.transaction([DISK_STORE],'readwrite'); }catch(e){ res(); return; }
        const os=tx.objectStore(DISK_STORE);
        keys.forEach(function(k){ try{ os.delete(k); }catch(e){} });
        tx.oncomplete=function(){ res(); }; tx.onerror=function(){ res(); }; tx.onabort=function(){ res(); };
        setTimeout(res,1500);                    /* 兜底：万一事件不回，也不要把界面卡死 */
      });
    }
  }
  diskBytes=0; diskCount=0; diskSaveMeta();
  audioCache.clear(); audioCacheBytes=0;
  return true;
}
/* ================= 歌词持久化（IndexedDB，v1.8.14） =================
   键 = 歌名|歌手（规范化）。歌词跟着歌走，不跟 URL、不跟音质 —— URL 有时效会变。
   「清空缓存」只清音频 store，歌词永远保留；用户删歌时歌词随之留在库里也不碍事（几 KB 级）。 */
function lyricKey(tr){
  if(!tr) return '';
  const name=String(tr.name||'').trim(), art=String(tr.artist||tr.art||'').trim();
  if(!name) return '';
  return name+'|'+art;
}
async function lyricPut(key,text){
  if(!key||!text||!diskOk) return false;
  try{
    const db=await diskOpen(); if(!db) return false;
    const os=db.transaction([LYR_STORE],'readwrite').objectStore(LYR_STORE);
    os.put({k:key,l:String(text),t:Date.now()});
    return true;
  }catch(e){ return false; }
}
async function lyricGet(key){
  if(!key||!diskOk) return null;
  try{
    const db=await diskOpen(); if(!db) return null;
    const tx=db.transaction([LYR_STORE],'readonly');
    return await new Promise(function(res){
      let req; try{ req=tx.objectStore(LYR_STORE).get(key); }catch(e){ res(null); return; }
      req.onsuccess=function(){ const r=req.result; res(r&&r.l?r.l:null); };
      req.onerror=function(){ res(null); };
    });
  }catch(e){ return null; }
}
/* 歌单里没带歌词（v1.8.14 起不再随歌单落 localStorage）就异步从库里补；
   只有当前正在播的这首歌才真正刷新歌词区，切走了就不打扰。 */
function ensureLrc(tr){
  if(!tr||tr.lrc) return;
  const k=lyricKey(tr); if(!k) return;
  lyricGet(k).then(function(txt){
    if(!txt||tr.lrc) return;
    tr.lrc=txt;
    const pl=currentPl();
    if(pl&&pl.tracks[state.track]===tr){ setLrc(txt); }
  }).catch(function(){});
}
/* 从一个歌曲数组里把 lrc 摘掉（浅拷贝，不动原对象）：这些数组随 store 进 localStorage，
   摘掉后 localStorage 只剩歌名歌手等元数据，体积小几个数量级 */
function stripLrcList(arr){
  return (arr||[]).map(function(t){
    if(t&&t.lrc!=null){ const c=Object.assign({},t); delete c.lrc; return c; }
    return t;
  });
}
/* 一次性迁移：老版本把歌词存在 localStorage 的歌单/收藏/最近播放里，
   开页时搬进 IndexedDB，然后立即 flushSave —— saveStore 会剥掉 lrc，localStorage 体积立刻降下来 */
async function migrateLyrics(){
  try{
    let n=0;
    for(const pk in store.profiles){
      const p=store.profiles[pk]; if(!p) continue;
      const groups=[p.plists||[], p.favs||[], p.recent||[]];
      for(const arr of groups){
        for(const tr of arr){
          if(tr&&tr.kind!=='local'&&tr.lrc&&String(tr.lrc).trim()){ lyricPut(lyricKey(tr),tr.lrc); n++; }
        }
      }
    }
    if(n) flushSave();
  }catch(e){}
}
function fmtSize(n){
  /* 不能用 n|0 取整：|0 是 32 位截断，字节数一到 2GB 的整数倍就溢出归零
     （2/4/8/20GB 全显示「0 B」，5.5GB 会错报成 1.5GB），缓存明明在却像被清空了 */
  n=Math.max(0,Math.floor(+n||0));
  const trim=function(v){ return String(v).replace(/\.0+$/,'').replace(/(\.\d)0+$/,'$1'); };
  if(n>=1024*1024*1024) return trim((n/1024/1024/1024).toFixed(2))+' GB';
  if(n>=1024*1024) return trim((n/1024/1024).toFixed(1))+' MB';
  if(n>=1024) return Math.round(n/1024)+' KB';
  return n+' B';
}
function extForType(t){
  t=String(t||'').toLowerCase();
  if(t.indexOf('mp4')>=0||t.indexOf('m4a')>=0||t.indexOf('aac')>=0) return '.m4a';
  if(t.indexOf('ogg')>=0||t.indexOf('opus')>=0) return '.ogg';
  if(t.indexOf('wav')>=0) return '.wav';
  if(t.indexOf('flac')>=0) return '.flac';
  if(t.indexOf('webm')>=0) return '.webm';
  return '.mp3';
}
function looksLikeAudio(b){
  const t=String((b&&b.type)||'').toLowerCase();
  if(t.indexOf('audio')>=0) return true;
  if(t.indexOf('octet-stream')>=0||t.indexOf('mpeg')>=0) return true;
  /* 接口失效时常返回 HTML/JSON 错误页 —— 这类一律判为假数据，不落盘 */
  if(t.indexOf('html')>=0||t.indexOf('json')>=0||t.indexOf('text')>=0||t.indexOf('xml')>=0||t.indexOf('javascript')>=0) return false;
  return !!(b&&b.size>200*1024);
}
async function fetchAudioBlob(url,onTry){
  if(!url) return null;
  const tries=[url].concat(BLOB_PROXIES.map(function(p){ return p+encodeURIComponent(url); }));
  for(let k=0;k<tries.length;k++){
    if(onTry) onTry(k,tries.length);
    try{
      const ctl=new AbortController(); const to=setTimeout(function(){ ctl.abort(); },12000);
      const r=await fetch(tries[k],{mode:'cors',signal:ctl.signal}); clearTimeout(to);
      if(!r.ok) continue;
      const b=await r.blob();
      if(b&&b.size>1024&&looksLikeAudio(b)) return b;
    }catch(e){}
  }
  return null;
}
let __lastFrame=0;
