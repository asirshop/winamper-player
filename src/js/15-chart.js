/* ================= 排行榜（v1.8.15） =================
   只取「歌名 + 歌手」这类公开元数据；点播时走现有搜索接口拿播放链接，
   与手动搜索同一条链路，不新增播放面。
   数据源：网易云 / 酷狗 官方网页接口。这两家都不带 CORS 头：
   APK 里走原生 HttpPlugin（HttpURLConnection，无跨域限制，最稳）；
   网页版依次试 直连 → allorigins 代理。榜单一天一更，取到就按天缓存。 */
const CHART_KEY='winamp_chart_v1';
const CHART_SRCS={
  netease:{ name:'网易云',
    listUrl:'https://music.163.com/api/toplist',
    parseList:function(j){ return (((j||{}).list)||[]).map(function(x){
        return {id:String(x.id||''),name:x.name||'',sub:x.updateFrequency||''}; })
      .filter(function(x){ return x.id&&x.name; }); },
    songsUrl:function(id){ return 'https://music.163.com/api/playlist/detail?id='+encodeURIComponent(id); },
    parseSongs:function(j){ return ((((j||{}).result||{}).tracks)||[]).map(function(t){
        return {name:t.name||'',art:((t.artists||[]).map(function(a){return a.name||'';}).filter(Boolean).join('/'))}; })
      .filter(function(t){ return t.name; }); } },
  kugou:{ name:'酷狗',
    listUrl:'http://mobilecdn.kugou.com/api/v3/rank/list?format=json',
    parseList:function(j){ return (((((j||{}).data)||{}).info)||[]).map(function(x){
        return {id:String(x.rankid||''),name:x.rankname||'',sub:''}; })
      .filter(function(x){ return x.id&&x.name; }); },
    songsUrl:function(id){ return 'http://mobilecdn.kugou.com/api/v3/rank/song?rankid='+encodeURIComponent(id)+'&page=1&pagesize=100'; },
    parseSongs:function(j){ return (((((j||{}).data)||{}).info)||[]).map(function(t){
        var nm=t.songname||(t.filename||'').split(' - ').slice(1).join(' - ')||t.filename||'';
        var ar=(t.authors||[]).map(function(a){return a.author_name||'';}).filter(Boolean).join('/')
              ||String(t.filename||'').split(' - ')[0]||'';
        return {name:nm,art:ar}; })
      .filter(function(t){ return t.name; }); } }
};
let chartSrcId='netease', chartCharts=[], chartCur='', chartSongs=[], chartReq=0;
/* v1.9.1：网页版的取数方式改了。
   起因：两家榜单接口都不发 Access-Control-Allow-Origin，网页 fetch 必被拦；
        原先兜底的公共 CORS 代理（allorigins 等）已全部失效，网页版榜单直接不可用。
   做法：由 GitHub Actions 每天抓一次榜单，生成同源的 charts.json；
        网页直接读同源文件——没有跨域问题，也不欠任何第三方代理的人情。
        APK 仍走原生 HttpPlugin 直连（更实时），逻辑不变。 */
let chartBundle=null, chartBundleTried=false;
function chartNative(){ 
  try{
    if(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()) return true;
    if(window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.HttpPlugin) return true;
  }catch(e){}
  return false;
}
/* 取 JSON：fetch 优先；老内核没有 fetch（或壳浏览器把它阉了）时退回 XHR。
   酷狗/UC 这类内置浏览器版本参差，缺一个入口就整块榜单空白，值得双通道。
   Gitee 内容 API 地址（/api/v5/repos/.../contents/）正文是 base64，走 giteeFileText 解开再解析。 */
function chartGetJSON(u,noStore){
  if(/\/api\/v5\/repos\//.test(u)){
    return giteeFileText(u,8000).then(function(t){ if(!t) return null; try{ return JSON.parse(t); }catch(e){ return null; } });
  }
  if(typeof fetch==='function'){
    return fetch(u,noStore?{cache:'no-store'}:undefined).then(function(r){ return r.ok?r.json():null; }).catch(function(){ return null; });
  }
  return new Promise(function(res){
    try{
      const x=new XMLHttpRequest();
      x.open('GET',u,true);
      if(noStore){ try{ x.setRequestHeader('Cache-Control','no-cache'); }catch(e){} }
      x.onload=function(){
        if(!(x.status>=200&&x.status<300)){ res(null); return; }
        try{ res(JSON.parse(x.responseText)); }catch(e){ res(null); }
      };
      x.onerror=function(){ res(null); };
      x.ontimeout=function(){ res(null); };
      x.timeout=8000;
      x.send();
    }catch(e){ res(null); }
  });
}
/* 读同源榜单包：主站 ./charts.json，beta 子目录 ../charts.json（release 也放了一份，双保险） */
async function chartBundleLoad(force){
  if(chartNative()) return null;                     /* APK 用原生桥，数据更新更及时 */
  if(force){ chartBundleTried=false; chartBundle=null; }
  if(chartBundle) return chartBundle;
  if(chartBundleTried) return null;
  chartBundleTried=true;
  /* 相对路径优先（同源、最快）；再加一条绝对地址兜底 ——
     部分手机浏览器（酷狗、UC 之类）会把页面转码/代理到自己的域名下，
     这时 ./charts.json 就指向了对方服务器、必然 404，榜单整块空白。
     绝对地址走 Gitee 内容 API（ACAO:*、base64），GitHub Pages 已随账号封禁 404。 */
  const cands=['./charts.json','../charts.json','https://gitee.com/api/v5/repos/siwey/winamper-player/contents/charts.json'];
  for(let i=0;i<cands.length;i++){
    /* 普通打开走浏览器/CDN 缓存（快）；点「刷新」才加时间戳强拉最新 */
    const u=force?cands[i]+'?t='+Date.now():cands[i];
    const j=await chartGetJSON(u,!!force);
    if(j&&j.sources){ chartBundle=j; return j; }
  }
  return null;
}
function chartBundleCharts(b,srcId){
  const s=b&&b.sources&&b.sources[srcId];
  return (s&&Array.isArray(s.charts)&&s.charts.length)?s.charts:null;
}
function chartPlugin(){ try{ if(window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.HttpPlugin) return Capacitor.Plugins.HttpPlugin; }catch(e){} return null; }
async function chartHttp(url){
  if(window.__mockChartHttp) return window.__mockChartHttp(url);
  /* 1) APK：原生桥，没有跨域一说 */
  try{
    const p=chartPlugin();
    if(p&&p.get){ const r=await p.get({url:url}); const t=(r&&(r.text||''))||''; if(t) return JSON.parse(t); }
  }catch(e){}
  /* 本地文件打开：fetch 必被 file:// 的跨域策略挡死，别白等，直接认失败 */
  if(location.protocol==='file:') return null;
  /* 2) 直连（两家都不发 CORS 头，实际必失败；留着以防对方哪天加了头） */
  try{
    const ac=new AbortController(); const t0=setTimeout(function(){ac.abort();},4000);
    const r=await fetch(url,{mode:'cors',signal:ac.signal}); clearTimeout(t0);
    if(r.ok) return await r.json();
  }catch(e){}
  /* 3) 公共代理兜底（当前基本都失效，超时压到 3s，避免用户干等） */
  const proxies=['https://api.allorigins.win/raw?url=','https://api.cors.lol/?url='];
  for(let i=0;i<proxies.length;i++){
    try{
      const ac=new AbortController(); const t0=setTimeout(function(){ac.abort();},3000);
      const r=await fetch(proxies[i]+encodeURIComponent(url),{mode:'cors',signal:ac.signal});
      clearTimeout(t0);
      if(!r.ok) continue;
      let t=await r.text();
      if(!t) continue;
      try{ return JSON.parse(t); }catch(e){}
    }catch(e){}
  }
  return null;
}
/* 批量写曲目缓存：一次读一次写，避免逐条 JSON.stringify 整个缓存 */
function chartCachePutMany(kv){
  try{
    const c=chartCacheLoad();
    let n=0;
    for(const k in kv){ if(Array.isArray(kv[k])&&kv[k].length){ c[k]={ts:Date.now(),data:kv[k]}; n++; } }
    const ks=Object.keys(c);
    if(ks.length>80){ ks.sort(function(a,b){ return (c[a].ts||0)-(c[b].ts||0); }).slice(0,ks.length-80).forEach(function(k){ delete c[k]; }); }
    localStorage.setItem(CHART_KEY,JSON.stringify(c));
    return n;
  }catch(e){ return 0; }
}
function chartCacheLoad(){ try{ return JSON.parse(localStorage.getItem(CHART_KEY))||{}; }catch(e){ return {}; } }
function chartCacheGet(key,maxAge){
  const e=chartCacheLoad()[key];
  if(e&&e.ts&&Array.isArray(e.data)&&Date.now()-e.ts<maxAge) return e.data;
  return null;
}
function chartCachePut(key,data){
  try{
    const c=chartCacheLoad(); c[key]={ts:Date.now(),data:data};
    const ks=Object.keys(c);
    if(ks.length>80){ ks.sort(function(a,b){ return (c[a].ts||0)-(c[b].ts||0); }).slice(0,ks.length-80).forEach(function(k){ delete c[k]; }); }
    localStorage.setItem(CHART_KEY,JSON.stringify(c));
  }catch(e){}
}
function chartStatus(s){ const el=$('chartStatus'); if(el) el.textContent=s||''; }
function chartSyncAddAll(){
  const b=$('btnChartAddAll'); if(!b) return;
  const n=chartSongs.length;
  b.disabled=!n;                              /* 没有曲目时置灰：点了也知道是「没内容」而不是「没反应」 */
  b.title=n?('把当前榜单全部 '+n+' 首加入当前歌单（自动跳过已有）'):'当前榜单还没有可用曲目';
}
function chartRefreshBusy(on){
  const b=$('btnChartRefresh'); if(!b) return;
  b.disabled=!!on;
  b.textContent=on?'刷新中…':'↻ 刷新';
}
function renderChartTabs(){
  const box=$('chartTabs'); if(!box) return;
  box.innerHTML='';
  chartCharts.forEach(function(c){
    const b=document.createElement('button');
    b.type='button'; b.textContent=c.name; b.title=c.sub||c.name;
    if(c.id===chartCur) b.classList.add('on');
    b.addEventListener('click',function(){ chartSelect(c.id); });
    box.appendChild(b);
  });
}
function renderChartSongs(){
  const box=$('chartList'); if(!box) return;
  box.innerHTML='';
  chartSongs.slice(0,200).forEach(function(t,i){
    const row=document.createElement('div'); row.className='chart-row'+(i<3?' cr-top':'');
    const idx=document.createElement('span'); idx.className='cr-idx'; idx.textContent=String(i+1);
    const nm=document.createElement('span'); nm.className='cr-name'; nm.textContent=t.name; nm.title=t.name;
    const ar=document.createElement('span'); ar.className='cr-art'; ar.textContent=t.art||''; ar.title=t.art||'';
    const add=document.createElement('button'); add.className='cr-add'; add.textContent='＋'; add.title='加入当前歌单'; add.type='button';
    add.addEventListener('click',function(ev){ ev.stopPropagation(); addChartSongs([t]); add.disabled=true; add.textContent='✓'; });
    row.appendChild(idx); row.appendChild(nm); row.appendChild(ar); row.appendChild(add);
    box.appendChild(row);
  });
  if(chartSongs.length>200){
    const p=document.createElement('div'); p.className='chart-row';
    p.style.color='var(--txt-dim)'; p.style.fontSize='11px';
    p.textContent='… 仅展示前 200 首，「全部加入」仍会加入完整榜单';
    box.appendChild(p);
  }
}
async function chartLoadCharts(force){
  const src=CHART_SRCS[chartSrcId]; if(!src) return;
  const key='list:'+chartSrcId;
  let list=force?null:chartCacheGet(key,24*3600*1000);
  if(!list){
    chartLoading=true;
    chartStatus('正在获取榜单列表…');
    const b=await chartBundleLoad(force);
    const bc=chartBundleCharts(b, chartSrcId);
    if(bc){
      list=bc.map(function(c){ return {id:String(c.id),name:c.name||'',sub:c.sub||''}; });
      /* 顺手把各榜单曲目批量落盘：之后点开任意榜单都是秒开，断网也还能看 */
      const kv={};
      bc.forEach(function(c){ if(c.songs&&c.songs.length) kv['songs:'+chartSrcId+':'+c.id]=c.songs; });
      chartCachePutMany(kv);
    }else{
      const j=await chartHttp(src.listUrl);
      list=j?src.parseList(j):[];
    }
    chartLoading=false;
    if(list.length) chartCachePut(key,list);
  }
  chartCharts=list;
  renderChartTabs();
  if(!list.length){
    chartSongs=[];                              /* 列表都没取到：曲目一律作废，别留下上一份的「全部加入」可点 */
    chartSyncAddAll();
    const box=$('chartList'); if(box) box.innerHTML='';
    const sub=$('chartSub'); if(sub) sub.textContent='';
    /* v1.9.2：本地文件版现在也能读线上榜单（走绝对地址，Gitee 内容 API 带 ACAO:*），
       所以失败不再是「格式不支持」，而是「真没连上」。文案按实际原因说。 */
    chartStatus(location.protocol==='file:'
      ? '榜单加载失败：本地文件版需要联网。请检查网络后点「↻ 刷新」重试'
      : '榜单暂时不可用，稍后再试或点「↻ 刷新」重试');
    return;
  }
  const keep=list.some(function(c){ return c.id===chartCur; });
  chartSelect(keep?chartCur:list[0].id, force);
}
async function chartSelect(id,force){
  const src=CHART_SRCS[chartSrcId]; if(!src||!id) return;
  const tok=++chartReq;                       /* 连续切换时只认最后一次 */
  chartCur=id;
  renderChartTabs();
  const key='songs:'+chartSrcId+':'+id;
  let songs=force?null:chartCacheGet(key,24*3600*1000);
  if(!songs){
    chartStatus('正在获取曲目…');
    const box=$('chartList'); if(box) box.innerHTML='';
    /* 同源榜单包优先（网页版），其次原生桥/直连 */
    const b=await chartBundleLoad(force);
    const bc=chartBundleCharts(b, chartSrcId);
    const hit=bc?bc.filter(function(c){ return String(c.id)===String(id); })[0]:null;
    if(hit&&hit.songs&&hit.songs.length){
      songs=hit.songs;
    }else{
      const j=await chartHttp(src.songsUrl(id));
      if(tok!==chartReq) return;                /* 等待期间用户已切走 */
      songs=j?src.parseSongs(j):[];
    }
    if(songs.length) chartCachePut(key,songs);
  }
  if(tok!==chartReq) return;
  chartSongs=songs||[];
  const c=chartCharts.filter(function(x){ return x.id===id; })[0]||{};
  const sub=$('chartSub'); if(sub) sub.textContent=(c.name?c.name+' · ':'')+chartSongs.length+' 首';
  renderChartSongs();
  chartStatus(chartSongs.length
    ? '取到 '+chartSongs.length+' 首：点行末「＋」单首加入，或直接「全部加入歌单」'
    : '榜单暂时不可用，稍后再试或点「↻ 刷新」重试');
  chartSyncAddAll();
}
/* 加入当前歌单：去重按「歌名|歌手」；只存元数据，播放时现搜链接（见 loadTrack） */
function addChartSongs(arr){
  const pl=currentPl(); if(!pl) return 0;
  const list=(arr||[]).filter(function(t){ return t&&t.name; });
  if(!list.length){ toast('没有可加入的歌曲'); return 0; }
  const have={};
  pl.tracks.forEach(function(t){ have[(t.name||'')+'|'+(t.art||'')]=1; });
  const add=[];
  list.forEach(function(t){
    const k=(t.name||'')+'|'+(t.art||'');
    if(have[k]) return; have[k]=1;
    add.push({name:t.name,art:t.art||'',url:'',kind:'online',from:'榜单'});
  });
  if(!add.length){ toast('这些歌都已在「'+pl.name+'」里，没有重复添加'); return 0; }
  pl.tracks=pl.tracks.concat(add);
  savePrefs(); renderPl(); updateDisplay();
  toast('已加入 '+add.length+' 首到「'+pl.name+'」'+(add.length<list.length?'（'+(list.length-add.length)+' 首重复已跳过）':''),'ok');
  return add.length;
}
/* 榜单/外来的「只有歌名」的曲目：播放前按名搜索补全链接与 meta（复用接口候选池） */
async function resolveTrackByName(tr, opts){
  opts=opts||{};
  const name=(tr.name||'').trim();
  if(!name) return false;
  const kw=name+(tr.art?' '+tr.art:'');
  /* v1.9.32：试听换源时按 12345 轮转取下一个源的结果（与「自动换源搜索」按钮同一游标），
     并跳过已判为试听的链；普通失效兜底仍走原来的 gdSearch → searchAll 顺序，行为不变。 */
  /* 桌面版普通换源：酷狗热门曲多为付费，QQ 搜索偶发风控，
     先按「歌名+歌手」走 QQ 母带 → 清羽，避免又绕回付费曲死路。
     rotated 路径必须保持 12345 严格轮转，不在此处插队。 */
  if(window.__desktopNet && !opts.rotated && typeof desktopResolveByName==='function'){
    try{
      const d=await desktopResolveByName(tr.name, tr.art);
      if(d&&d.url){
        tr.name=d.name||tr.name;
        if(!tr.art&&d.art) tr.art=d.art;
        tr.meta=d.meta||null;
        tr.url=d.url;
        tr.__desktopUrlReady=true;
        if(!tr.from) tr.from=d.from||'桌面换源';
        savePrefs();
        return true;
      }
    }catch(e){}
  }
  let list=[];
  if(opts.rotated && typeof searchAllRotated==='function'){
    try{ const r=await withTimeout(searchAllRotated(kw), 15000, null); if(r&&r.list&&r.list.length) list=r.list; }catch(e){}
  }
  if(!list.length){
    /* v1.9.3：原来的 6 秒超时太短 —— 这个接口单次就要 2~4 秒，
       碰到 503 还要退避重试（内部预算 13 秒），6 秒必然被掐断，
       于是「榜单里的歌点了说没找到，手动搜索却明明有」。
       现在按接口自身的重试预算给足时间，并且「歌名+歌手」搜不到时
       退回「只按歌名」再搜一次（歌手名带斜杠、英文名、括号版本都会让组合搜索落空）。 */
    try{ list=await withTimeout(gdSearch(kw), 12000, null) || []; }catch(e){}
    if(!list.length && kw!==name){
      try{ list=await withTimeout(gdSearch(name), 12000, null) || []; }catch(e){}
    }
  }
  if(!list.length){
    /* 还不行就走「和手动搜索完全同一条」的候选池：逐个接口试，试到能用的就记住它。
       这一步是给「当前接口挂了/被限流」准备的 —— 手动搜得到、榜单点播却说没有，
       以前就差在这里。 */
    try{ const r=await withTimeout(searchAll(kw), 15000, null); if(r&&r.list&&r.list.length) list=r.list; }catch(e){}
  }
  const ex=opts.excludeUrls||[];
  if(ex.length) list=list.filter(function(x){ return !(x&&x.url&&ex.indexOf(x.url)>=0); });
  /* v1.9.35：按「平台+曲目 ID」剔除本轮已判为试听的链。
     同一首 VIP 曲从同一个源再取一次，URL 的签名/时间戳会变，只按 URL 去重拦不住，
     结果每轮都拿回同一条 30 秒试听链，看着就像「换源换了个寂寞」。 */
  const tried=opts.triedKeys||tr.__triedKeys||[];
  if(tried.length && typeof chainKey==='function'){
    list=list.filter(function(x){
      const k=chainKey((x&&x.meta)||{}, (x&&x.url)||'');
      return tried.indexOf(k)<0;
    });
  }
  if(!list.length){
    if(!opts.silent) toast('没找到「'+name+'」的可播资源（接口没响应，可稍后重试或手动搜索）','err');
    return false;
  }
  const norm=s=>String(s||'').replace(/[（(【\[].*$/,'').replace(/[\s·\-_~]/g,'').toLowerCase();
  const base=norm(tr.name);
  const hit=list.find(x=>x.name&&norm(x.name)===base)||list[0];
  const prevMeta=tr.meta, prevUrl=tr.url;
  const newMeta=hit.meta||null;
  let newUrl=hit.url||'';
  if(!newUrl && newMeta && newMeta.id){
    /* v1.9.35：桌面端源（QQ mid / 酷狗 hash）搜索结果本身不带直链，
       以前这里直接把空 url 赋给曲目，autoRelink 见 tr.url 为空就判「没找到完整版」，
       等于换源白跑一趟、继续停在 30 秒试听上。现在按 ID 走原生取链拿真链。 */
    try{
      const tmp={name:hit.name||tr.name, art:hit.art||tr.art||'', kind:'online', meta:newMeta, url:''};
      const r=await withTimeout(resolveOnlineUrl(tmp), 12000, null);
      if(r&&r.url) newUrl=r.url;
    }catch(e){}
    if(!newUrl){
      tr.meta=prevMeta; tr.url=prevUrl;
      if(!opts.silent) toast('换到的源没给出可播链接，继续试下一个','warn');
      return false;
    }
  }
  if(hit.name) tr.name=hit.name;
  if(!tr.art&&hit.art) tr.art=hit.art;
  tr.meta=newMeta;
  tr.url=newUrl;
  if(!tr.from) tr.from='榜单';
  savePrefs();
  return true;
}
function openChart(){
  const mk=$('chartMask'); if(!mk) return;
  mk.classList.add('show');
  try{ mk.querySelector('.modal').scrollTop=0; }catch(e){}
  chartSyncAddAll();
  if(!chartCharts.length&&!chartLoading) chartLoadCharts();   /* 失败过的榜单，重开弹窗会自动再试一次 */
}
let chartLoading=false;
$('btnChart').addEventListener('click',openChart);
$('btnCloseChart').addEventListener('click',()=>$('chartMask').classList.remove('show'));
$('chartMask').addEventListener('click',e=>{ if(e.target===$('chartMask')) $('chartMask').classList.remove('show'); });
$('chartSrcSel').addEventListener('change',e=>{
  chartSrcId=e.target.value; chartCur=''; chartSongs=[]; chartReq++;
  $('chartList').innerHTML=''; $('chartSub').textContent='';
  renderChartTabs(); chartSyncAddAll();
  chartLoadCharts();
});
$('btnChartRefresh').addEventListener('click',async function(){
  const b=$('btnChartRefresh');
  if(b&&b.disabled) return;
  chartCur=''; chartSongs=[]; chartReq++;
  $('chartList').innerHTML=''; $('chartSub').textContent='';
  chartSyncAddAll();
  chartRefreshBusy(true);
  try{ await chartLoadCharts(true); }
  finally{ chartRefreshBusy(false); }     /* 无论成功失败都恢复：按钮不能一直卡在「刷新中…」 */
});
$('btnChartAddAll').addEventListener('click',function(){
  if(!chartSongs.length){ toast('当前榜单还没有可用曲目','warn'); return; }
  addChartSongs(chartSongs);
});

window.__wm={
  $:$, diskKey:diskKey, diskPut:diskPut, diskGet:diskGet, diskClear:diskClear,
  diskStat:diskStat, diskLimitBytes:diskLimitBytes, diskEvictOldest:diskEvictOldest,
  renderCacheUI:renderCacheUI, loadTrack:loadTrack, cacheGet:cacheGet, cachePut:cachePut,
  resolveOnlineUrlForTest:resolveOnlineUrl, withTimeout:withTimeout,
  get state(){ return state; }, get store(){ return store; }, get audioO(){ return audioO; },
  get audioB(){ return audioB; }, get activeEl(){ return activeEl; }, get actx(){ return actx; },
  get cacheInfo(){ return {url:cacheUrl, got:cacheGot, total:cacheTotal, auto:pendingAutoPlay}; },
  getFreq:function(){ return getFreq(); }, getWave:function(){ return getWave(); },
  fallbackToStream:fallbackToStream,
  get opStage(){ return opStage; }, renderPl:renderPl,
  openRowMenu:openRowMenu, closeRowMenu:closeRowMenu,
  /* 仅供测试：更新通道（v1.8.20） */
  __updChannel:updChannel, __setUpdChannel:setUpdChannel, __paintUpdChannel:paintUpdChannel,
  __fetchUpdateInfo:fetchUpdateInfo, __fetchBetaUpdate:fetchBetaUpdate, verCmp:verCmp,
  get APP_CODE(){ return APP_CODE; }, get APP_VER(){ return APP_VER; },
  /* 仅供测试：缓存到手后的切换决策 */
  adoptDecision:adoptDecision, playbackStarved:playbackStarved,
  __setAud:function(el,pos){ audEl=el; audPos=pos; },
  /* 仅供测试：歌词持久化（v1.8.14） */
  lyricKey:lyricKey, lyricPut:lyricPut, lyricGet:lyricGet, migrateLyrics:migrateLyrics,
  /* 仅供测试：排行榜（v1.8.15） */  chartHttp:chartHttp, chartLoadCharts:chartLoadCharts, chartSelect:chartSelect,
  /* 仅供测试：同源榜单包（v1.9.1） */
  chartBundleLoad:chartBundleLoad,
  __chartBundle:function(){ return chartBundle; },
  __resetChartBundle:function(){ chartBundle=null; chartBundleTried=false; },
  addChartSongs:addChartSongs, resolveTrackByName:resolveTrackByName,
  desktopResolveByName:(typeof desktopResolveByName==='function')?desktopResolveByName:null,
  setSpMode:setSpMode, get spMode(){ return spMode; },
  __synth:function(){ return {e:synthE, f:Array.from(SYN_F.slice(0,12)), w:Array.from(SYN_W.filter(function(_,i){return i%32===0;}))}; },
  /* 仅供测试：lx 沙箱提炼结果（v1.9.23） */
  get lxMeta(){ return (typeof lxMeta!=='undefined')?lxMeta:null; },
  lxLoadScript:lxLoadScript, lxImportText:lxImportText,
  /* 仅供测试：lx 参与搜索（v1.9.27） */
  lxSearch:(typeof lxSearch==='function')?lxSearch:null,
  lxSearchSources:(typeof lxSearchSources==='function')?lxSearchSources:null,
  lxCall:(typeof lxCall==='function')?lxCall:null,
  /* 仅供测试：换源取链（v1.9.28） */
  relinkLxCurrent:(typeof relinkLxCurrent==='function')?relinkLxCurrent:null,
  /* 仅供测试：12345 轮转换源搜索（v1.9.29） */
  searchAllRotated:(typeof searchAllRotated==='function')?searchAllRotated:null,
  /* 仅供测试：搜索结果本地智能排序（v1.9.30） */
  rankSearchResults:(typeof rankSearchResults==='function')?rankSearchResults:null,
  autoRelinkOnError:(typeof autoRelinkOnError==='function')?autoRelinkOnError:null,
  /* 仅供测试：试听片段识别与拒收（v1.9.32） */
  trialClipDecision:(typeof trialClipDecision==='function')?trialClipDecision:null,
  chainKey:(typeof chainKey==='function')?chainKey:null,
  checkTrialClip:(typeof checkTrialClip==='function')?checkTrialClip:null,
  probeHeadBytes:(typeof probeHeadBytes==='function')?probeHeadBytes:null,
  get TRIAL_RELINK_MAX(){ return (typeof TRIAL_RELINK_MAX!=='undefined')?TRIAL_RELINK_MAX:0; },
  /* 仅供测试：桌面单文件版本地代理适配（休眠于网页版/APK） */
  desktopUrl:(typeof desktopUrl==='function')?desktopUrl:null,
  netFetch:(typeof netFetch==='function')?netFetch:null,
  get autoSrcCursor(){ return (typeof autoSrcCursor!=='undefined')?autoSrcCursor:-1; },
  get sourceList(){ return SOURCES.map(function(s){ return {id:s.id, name:s.name, kind:s.kind||'', alive:s.alive}; }); },
  get chartSongs(){ return chartSongs; }, get chartCharts(){ return chartCharts; },
  __chartState:function(){ return {src:chartSrcId, cur:chartCur, nCh:chartCharts.length, nSg:chartSongs.length}; },
  __chartCacheClear:function(){ try{ localStorage.removeItem(CHART_KEY); }catch(e){} },
  /* 仅供测试：静音守卫（v1.8.17） */
  __silentGuard:silentGuard, softRearm:softRearm,
  __reattachO:reattachO, __ensureOAttached:ensureOAttached,
  __rescueToNative:rescueToNative, __blobSwitch:blobSwitch, __rebuildFxChain:rebuildFxChain,
  __startOnlineForTest:startOnline,
  radioCandidates:(typeof radioCandidates==='function')?radioCandidates:null,
  radioFailover:(typeof radioFailover==='function')?radioFailover:null,
  radioReconnect:(typeof radioReconnect==='function')?radioReconnect:null,
  radioBufHit:(typeof radioBufHit==='function')?radioBufHit:null,
  get isMobile(){ return (typeof isMobile!=='undefined')?isMobile:false; },
  get drawSpectrum(){ return (typeof drawSpectrum==='function')?drawSpectrum:null; },
  get radioList(){ return (typeof radioList!=='undefined')?radioList:[]; },
  get opSrc(){ return (typeof opSrc!=='undefined')?opSrc:''; },
  get sourceO(){ return sourceO; }, get audioB(){ return audioB; },
  get activeEl(){ return activeEl; },
  get actx(){ return actx; }, get gainNode(){ return gainNode; },
  get filters(){ return filters; },
  __setActiveEl:function(el){ activeEl=el; },
  saveStore:saveStore, loadStore:loadStore, flushSave:flushSave,
  get plistsRaw(){ return plists(); },
  get diskOk(){ return diskOk; }
};
