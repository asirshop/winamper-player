/* ================= 在线搜索（接口源候选池 + 自动探测切换） ================= */
function syncSearchBtnOn(){
  const p=$('searchPanel'), b=$('btnSearch'); if(!p||!b) return;
  const on=p.classList.contains('open');
  b.classList.toggle('on',on);
  b.setAttribute('aria-expanded',on?'true':'false');
}
$('btnSearch').addEventListener('click',()=>{ $('searchPanel').classList.toggle('open'); syncSearchBtnOn(); });
/* 面板也可能被别处收起（如协助按钮、自适应逻辑），统一监听 class 变化保持按钮状态一致 */
(function(){
  const p=$('searchPanel'); if(!p||!window.MutationObserver) return;
  new MutationObserver(syncSearchBtnOn).observe(p,{attributes:true,attributeFilter:['class']});
  syncSearchBtnOn();
})();
$('btnCollapseSearch').addEventListener('click',()=>$('searchPanel').classList.toggle('collapsed'));
$('btnApiCfg').addEventListener('click',function(){ $('apiCfg').classList.toggle('open'); renderSrcState(); });
$('btnDoSearch').addEventListener('click',doSearch);
$('searchInput').addEventListener('keydown',e=>{ if(e.key==='Enter') doSearch(); });
function srcDot(mode){ const d=$('srcDot'); d.className='src-dot'+(mode==='ok'?' ok':mode==='busy'?' busy':''); }
/* 桌面单文件版：壳在页面注入 window.__desktopNet / __desktopProxy，
   所有请求改走本地 127.0.0.1 代理，彻底绕开浏览器 CORS 与混合内容限制；
   网页版与 APK 下这两个变量不存在，desktopUrl 原样返回，行为完全不变。 */
function desktopUrl(u){
  try{ return (window.__desktopNet && window.__desktopProxy && u && /^https?:/i.test(u))?window.__desktopProxy(u):u; }
  catch(e){ return u; }
}
async function netFetch(u,opt){
  const o=Object.assign({},opt||{});
  return fetch(desktopUrl(u),o);
}
/* 跨域回退：接口本身带 access-control-allow-origin:*，网页直连即可，不需要代理。
   原先兜底的公共代理已全部失效（allorigins 停服、codetabs 连不上、corsproxy 要 key、
   cors.lol 限流），留着只会让每次失败多等 4 秒、还占住连接池——
   连续切歌时几首叠在一起，正在播的那首也跟着抢不到带宽，表现为「点哪首都不播」。
   真正要治的是接口偶发 503（Cloudflare 限流）：隔几百毫秒重试一次基本就过。 */
async function apiOnce(url,ms){
  const c=new AbortController(); const t=setTimeout(function(){c.abort();},ms);
  try{
    const r=await netFetch(url,{mode:'cors',signal:c.signal});
    if(r.ok){ const j=await r.json(); return j?{ok:true,data:j}:{ok:false,retry:false}; }
    /* 429/5xx = 对方限流或过载，退避后重试通常能过；其余 4xx 是请求本身有问题，重试没意义 */
    return {ok:false, retry:(r.status===429||r.status>=500), status:r.status};
  }catch(e){
    return {ok:false, retry:true, status:0};      /* 网络抖动/超时：值得再试 */
  }finally{ clearTimeout(t); }
}
async function apiJson(url){
  /* 实测该接口 503 率约 15~20%、响应 2~4 秒，单次失败很常见。
     重试 4 次（退避递增）后成功率 ≥ 99.9%；同时设 13 秒总预算，
     避免切歌时几个请求叠在一起无限等——那正是「点哪首都不播」的元凶。 */
  const t0=Date.now();
  for(let i=0;i<4;i++){
    if(Date.now()-t0>13000) break;
    const r=await apiOnce(url, i===0?5500:4000);
    if(r.ok) return r.data;
    if(!r.retry) return null;
    if(i<3) await new Promise(function(res){ setTimeout(res, 320+i*480); });
  }
  return null;
}
/* meting2 的歌词接口返回的是纯文本 LRC，不是 JSON，单独走 text 通道 */
async function apiText(url,ms){
  ms=ms||8000;
  const c=new AbortController(); const t=setTimeout(function(){c.abort();},ms);
  try{
    const r=await netFetch(url,{mode:'cors',signal:c.signal});
    if(r.ok) return await r.text();
  }catch(e){} finally{ clearTimeout(t); }
  return null;
}

/* SECTION: 接口源注册表
   内置候选 + 用户粘贴的自定义地址；搜索/取播放地址/取歌词都先走"上次可用的那个"，
   失败就顺着候选池往下试，试到能用的就记住它，下次开机直接用，不用每次从死接口开始等超时。 */
const SRC_KEY='winamp_api_src_v2', SRC_LIST_KEY='winamp_api_list_v2';
/* v1.9.30：祈杰（api.qijieya.cn）实测已失效——搜索返回 0 条、连接超时，
   却每次都排在第一位被先撞、白等超时。移除之，只留实测可用的清羽。
   meting 变体：搜索用 id=关键词（不是 name=），歌词用 type=lrc，
   故统一标记为 meting2，由下面的适配分支处理。带 ACAO:*，网页可直连。 */
const BUILTIN_SOURCES=[
  {id:'liiiu', name:'清羽', base:'https://met.liiiu.cn/meting/api', kind:'meting2', origin:'builtin'}
];
let SOURCES=BUILTIN_SOURCES.map(function(s){ return Object.assign({},s); });
let curSrcId='';
function srcById(id){ return SOURCES.filter(function(s){ return s.id===id; })[0]||null; }
function curSrc(){ return srcById(curSrcId)||SOURCES[0]; }
function orderedSources(){ const c=curSrc(); return [c].concat(SOURCES.filter(function(s){ return s!==c; })); }
function setCurSrc(id,quiet){
  const _s=srcById(id); if(!_s || _s.kind==='lx') return;   /* lx 只取链，不能当当前搜索源 */
  curSrcId=id;
  try{ localStorage.setItem(SRC_KEY,id); }catch(e){}
  if(!quiet) renderSrcState();
}
/* origin: builtin=内置 / sub=订阅清单带来 / manual=用户手动粘贴
   saveCustom 只存 sub 与 manual，且带 origin 标记，同步时才能知道该删谁、该留谁 */
function pushCustom(url,origin){
  url=String(url||'').trim();
  if(!/^https?:\/\/[^\s]+$/i.test(url)) return null;
  url=url.replace(/\/+$/,'');
  const dup=SOURCES.filter(function(s){ return s.base===url; })[0];
  if(dup){
    /* 已存在：订阅带来的源升级为 sub，避免被下次同步误删 */
    if(origin==='sub'&&dup.origin!=='builtin') dup.origin='sub';
    return null;
  }
  const host=url.replace(/^https?:\/\//i,'').split('/')[0];
  const s={ id:'c'+SOURCES.length+'_'+host.replace(/[^a-z0-9]/gi,'').slice(0,10),
            name:host.length>20?host.slice(0,20)+'…':host, base:url, kind:'auto', custom:true,
            origin:origin||'manual' };
  SOURCES.push(s); return s;
}
function saveCustom(){
  try{
    /* lx 源不走这里持久化：它由 lxBase(LX_KEY)+脚本(LX_SCRIPT_KEY)单独保管，
       否则重启后会被 pushCustom 当普通 auto 源恢复、探测成失效。 */
    const list=SOURCES.filter(function(s){ return s.custom&&s.origin!=='builtin'&&s.origin!=='lx'; })
      .map(function(s){ return {url:s.base, origin:s.origin||'manual', name:s.name}; });
    localStorage.setItem(SRC_LIST_KEY, JSON.stringify(list));
  }catch(e){}
}
function loadSources(){
  SOURCES=BUILTIN_SOURCES.map(function(s){ return Object.assign({},s); });
  /* 桌面单文件版：原生代理无 CORS 限制，酷狗原唱搜索排在清羽之前（单人原唱多、带真实时长/体积）；
     热门付费曲取链失败时 resolveOnlineUrl 会自动顺延到清羽，不用用户操作。 */
  if(window.__desktopNet && window.__desktopKugou){
    SOURCES.unshift({id:'desktop_kugou', name:'酷狗·原唱', base:'/kugou/search', kind:'desktop-kugou', origin:'desktop', alive:true});
  }
  if(window.__desktopNet && window.__desktopQQ){
    SOURCES.unshift({id:'desktop_qq', name:'QQ·原唱母带', base:'/qq/search', kind:'desktop-qq', origin:'desktop', alive:true});
  }
  try{
    const raw=localStorage.getItem(SRC_LIST_KEY);
    if(raw){
      (JSON.parse(raw)||[]).forEach(function(it){
        /* 兼容旧版：以前只存纯地址字符串，统一视为用户手动添加 */
        if(typeof it==='string'){ pushCustom(it,'manual'); return; }
        if(it&&it.url){ const s2=pushCustom(it.url, it.origin==='sub'?'sub':'manual'); if(s2&&it.name) s2.name=String(it.name).slice(0,20); }
      });
    }
  }catch(e){}
  try{ const v=localStorage.getItem(SRC_KEY); if(v&&srcById(v)) curSrcId=v; }catch(e){}
  if(!curSrcId) curSrcId=SOURCES[0].id;
  try{ const u=localStorage.getItem(SUB_KEY); if(u&&$('apiSubUrl')) $('apiSubUrl').value=u; }catch(e){}
  loadLx(); syncLxIntoPool(); renderLxState();
}
/* 把导入的 lx 后端登记成候选池里的一员（kind:'lx'）。取链时按候选顺序参与、源状态列表里也能看到。
   搜索方面：脚本声明了 search 能力时 srcSearch 会调沙箱参与搜索，否则跳过（星海这类只取链的脚本行为不变）。
   origin:'lx' + custom:true 但不写进 SRC_LIST_KEY，重启靠 loadLx 恢复。 */
const LX_SRC_ID='__lx_imported__';
function syncLxIntoPool(){
  /* 先记下旧 lx 源的探测状态，再摘掉它，避免重复或残留、并保留有效性结果 */
  const prev=SOURCES.filter(function(s){ return s.id===LX_SRC_ID; })[0];
  SOURCES=SOURCES.filter(function(s){ return s.id!==LX_SRC_ID; });
  if(lxBase){
    const meta=(typeof lxMeta!=='undefined')?lxMeta:null;
    const nm=(meta&&meta.name)?String(meta.name).slice(0,16):'lx 音源';
    /* alive 继承旧值（探测过就保留），否则 undefined=未探测 */
    SOURCES.push({id:LX_SRC_ID, name:nm, base:lxBase, kind:'lx', custom:true,
                  origin:'lx', searchable:false, alive:prev?prev.alive:undefined});
  }
  /* 当前源若被摘掉，回落到第一个可用源 */
  if(!srcById(curSrcId)) curSrcId=SOURCES[0].id;
}
function renderSrcState(){
  const box=$('apiSrcState'); if(!box) return;
  const cur=curSrc();
  let lxCanSearch=false, lxLoaded=false;
  try{
    lxLoaded=!!(typeof lxMeta!=='undefined' && lxMeta);
    lxCanSearch=(typeof lxSearchSources==='function') && lxSearchSources().length>0;
  }catch(e){}
  box.textContent=SOURCES.map(function(s){
    const st=s.alive===undefined?'未探测':(s.alive?'可用':'失效');
    if(s.kind==='lx') return '　备用｜'+s.name+'｜'+st+'｜'+(lxCanSearch?'取链+搜索':'仅取链')+'｜lx 音源';
    const mark=s.id===cur.id?'▶ 正在用':'　备用';
    return mark+'｜'+s.name+'｜'+st+(s.custom?'｜自定义':'');
  }).join('\n')
    +'\n共 '+SOURCES.length+' 个接口，失效会自动跳到下一个。'
    +'\n说明：播放器已支持 lx 音源参与搜索与取链。'
    +(lxLoaded
        ? (lxCanSearch
            ? '\n当前 lx 脚本声明了 search 能力，搜索时会被优先调用。'
            : '\n当前 lx 脚本只声明了取链能力（没有 search），所以只用于取链——换用支持搜索的 lx 脚本即可一并搜索。')
        : '\n尚未装载 lx 脚本：在上方「装载并提炼」导入 .js 后，若脚本带 search 能力即可参与搜索。');
}

/* ---- 两种接口形态的适配（gd 风格 / meting 风格），自定义地址自动识别 ---- */
function mapGd(d,srcName){
  return (d||[]).map(function(it){
    return { name:it.name||it.title||'', art:(Array.isArray(it.artist)?it.artist.join('/'):it.artist)||it.author||'',
             url:it.url||'',
             meta:{ id:it.url_id||it.id||'', lyricId:it.lyric_id||it.lrc_id||it.url_id||it.id||'',
                    picId:it.pic_id||it.pic||'' }, from:srcName };
  }).filter(function(x){ return x.name; });
}
function mapMeting(d,srcName){
  return (d||[]).map(function(it){
    const u=String(it.url||'');
    const mid=it.url_id||it.id||(u.match(/[?&]id=(\w+)/)||[])[1]||'';
    return { name:it.name||it.title||'', art:(Array.isArray(it.artist)?it.artist.join('/'):it.artist)||it.author||'',
             url:u, meta:{ id:mid, lyricId:it.lyric_id||it.lrc_id||mid, picId:it.pic_id||it.pic||'' }, from:srcName };
  }).filter(function(x){ return x.name&&(x.url||x.meta.id); });
}
async function srcSearch(s,kw){
  /* 桌面单文件版专用：QQ 官方搜索（无 CORS），返回单人原唱 mid + 真实时长/无损体积 */
  if(s.kind==='desktop-qq'){
    let d=null;
    try{
      const r=await netFetch('/qq/search?keyword='+encodeURIComponent(kw));
      if(r.ok) d=await r.json();
    }catch(e){}
    if(d&&Array.isArray(d.list)){
      s.alive=true;
      return d.list.map(function(it){
        const dur=Number(it.duration)||0;
        const time=dur>0?Math.floor(dur/60)+':'+String(dur%60).padStart(2,'0'):'';
        return { name:it.name||'', art:it.art||'', url:'', time:time,
                 meta:{ id:it.mid||'', lyricId:it.mid||'', picId:'', duration:dur,
                        size:it.size||0, ext:it.ext||'', qqmid:true, paid:!!it.paid },
                 from:s.name };
      }).filter(function(x){ return x.name&&x.meta.id; });
    }
    s.alive=false;
    return [];
  }
  /* 桌面单文件版专用：酷狗移动端搜索（无 CORS、http），返回单人原唱 + 真实时长/体积 */
  if(s.kind==='desktop-kugou'){
    let d=null;
    try{
      const r=await netFetch('/kugou/search?keyword='+encodeURIComponent(kw));
      if(r.ok) d=await r.json();
    }catch(e){}
    if(d&&Array.isArray(d.list)){
      s.alive=true;
      return d.list.map(function(it){
        const dur=Number(it.duration)||0;
        const time=dur>0?Math.floor(dur/60)+':'+String(dur%60).padStart(2,'0'):'';
        return { name:it.name||'', art:it.art||'', url:'', time:time,
                 meta:{ id:it.hash||'', lyricId:it.hash||'', picId:'', duration:dur,
                        size:it.size||0, ext:it.ext||'', kugou:true },
                 from:s.name };
      }).filter(function(x){ return x.name&&x.meta.id; });
    }
    s.alive=false;
    return [];
  }
  /* lx 源：v1.9.27 起，若导入的脚本真的声明了 search 能力且在沙箱里跑起来，
     就调沙箱 search 参与搜索；否则返回空 —— 星海这类仅取链的脚本行为不变。 */
  if(s.kind==='lx'){
    if(typeof lxSearch==='function'){
      try{ return (await lxSearch(kw))||[]; }catch(e){ return []; }
    }
    return [];
  }
  if(s.kind==='gd'||s.kind==='auto'){
    const d=await apiJson(s.base+'?types=search&source=netease&name='+encodeURIComponent(kw)+'&count=20');
    const list=mapGd(d,s.name);
    if(list.length){ s.kind='gd'; return list; }
  }
  if(s.kind==='meting'||s.kind==='auto'){
    const d=await apiJson(s.base+'?server=netease&type=search&name='+encodeURIComponent(kw));
    const list=mapMeting(d,s.name);
    if(list.length){ s.kind='meting'; return list; }
  }
  /* meting2：清羽这类，搜索关键词走 id= 而非 name= */
  if(s.kind==='meting2'||s.kind==='auto'){
    const d=await apiJson(s.base+'?server=netease&type=search&id='+encodeURIComponent(kw)+'&limit=20');
    const list=mapMeting(d,s.name);
    if(list.length){ s.kind='meting2'; return list; }
  }
  return [];
}
async function srcPlay(s,id,q){
  if(!id) return null;
  /* 桌面单文件版专用：QQ mid → 聚合真 FLAC 直链（本地代理原生转发，绕过 CORS/混合内容） */
  if(s.kind==='desktop-qq'){
    let d=null;
    try{
      const r=await netFetch('/qq/url?mid='+encodeURIComponent(id));
      if(r.ok) d=await r.json();
    }catch(e){}
    if(d&&d.url) return {url:d.url, exact:true, size:d.size||0, ext:d.ext||''};
    return null;
  }
  /* 桌面单文件版专用：酷狗 trackercdn 按 hash 取直链（Python 侧算 md5 并原生转发），
     付费曲返回 status=2 → 返回 null，由 resolveOnlineUrl 自动顺延到下一个源。 */
  if(s.kind==='desktop-kugou'){
    let d=null;
    try{
      const r=await netFetch('/kugou/url?hash='+encodeURIComponent(id));
      if(r.ok) d=await r.json();
    }catch(e){}
    if(d&&d.url) return {url:d.url, exact:true, size:d.size||0, ext:d.ext||''};
    return null;
  }
  const br=QUALITY_MAP[q]||'';
  if(s.kind==='gd'||s.kind==='auto'){
    /* v1.9.2 修：参数名原来写成 bitrate，而该接口只认 br ——
       等于音质选择从来没生效过，不管你选 128 还是 320，一律返回最高音质的 FLAC：
       单曲 40~50MB、码率 1.4Mbps，网页里边下边播极容易卡在缓冲；
       更糟的是部分 CDN 把 FLAC 谎报成 audio/mpeg，个别浏览器按 MP3 解，直接不出声。
       这正是「缓冲完显示播放中、进度条不动、没声音」的根因。 */
    const mk=function(b){ return s.base+'?types=url&source=netease&id='+encodeURIComponent(id)+(b?('&br='+b):''); };
    const j=await apiJson(mk(br));
    if(j&&j.url) return {url:j.url, exact: br?String(j.br||'')===String(br):false};
    /* 该码率确实没有源（老歌常见）：退一档到 320，别让整首直接失败 */
    if(br&&br!=='320'){
      const j2=await apiJson(mk('320'));
      if(j2&&j2.url) return {url:j2.url, exact:false};
    }
  }
  if(s.kind==='meting'||s.kind==='auto'){
    const j=await apiJson(s.base+'?server=netease&type=url&id='+id);
    const u=j&&(j.url||(Array.isArray(j)&&j[0]&&j[0].url));
    if(u) return {url:u, exact:false};
  }
  /* meting2 的 type=url 是 302 跳到真实音频。直接把接口地址交给 audio 元素，
     由它原生跟随 302 —— 不受 CORS 限制、不额外下载整首到内存，最稳。
     注意：这类直播式直链不做 blob 缓存（见 primeBlob 的 radio/live 判断）。 */
  if(s.kind==='meting2'||s.kind==='auto'){
    /* 清羽 meting2 的 id 必须是网易数字歌曲 ID；把 QQ mid / 酷狗 hash 拼进去会
       得到一条「接口返回 200 但音频解码失败」的假链，宁可返回 null 让候选池继续。 */
    if(!/^\d+$/.test(String(id))) return null;
    const u=s.base+'?server=netease&type=url&id='+encodeURIComponent(id)+(br?('&br='+br):'');
    return {url:u, exact:false};
  }
  return null;
}
/* 桌面单文件版：按「歌名 + 歌手」找一条真正可播的链。
   酷狗搜索结果里热门原唱多为付费曲（trackercdn status=2），QQ 搜索又偶发 IP 风控，
   若只在酷狗内部打转就会点哪首都是「未取到播放链接」。这里按
   QQ 母带（真 FLAC）→ 清羽（302 音频）顺序兜底，保证桌面版点播能出声。 */
async function desktopResolveByName(name, art){
  if(!window.__desktopNet || !name) return null;
  const kw=String(name)+(art?' '+art:'');
  const norm=s=>String(s||'').replace(/[（(【\[].*$/,'').replace(/[\s·\-_~]/g,'').toLowerCase();
  const base=norm(name);
  /* 1) QQ 官方搜索拿 songmid → 聚合真 FLAC */
  try{
    const r=await withTimeout(netFetch('/qq/search?keyword='+encodeURIComponent(kw)), 12000, null);
    if(r&&r.ok){
      const d=await r.json(); const list=(d&&d.list)||[];
      const same=list.filter(function(x){ return !art || String(x.art||'').indexOf(String(art))>=0; });
      const pool=same.length?same:list;
      const hit=pool.find(function(x){ return norm(x.name)===base && !/\//.test(x.art||''); })
             ||pool.find(function(x){ return norm(x.name)===base; })||pool[0];
      if(hit&&hit.mid){
        const u=await withTimeout(netFetch('/qq/url?mid='+encodeURIComponent(hit.mid)), 20000, null);
        if(u&&u.ok){
          const j=await u.json();
          if(j&&j.url) return {url:j.url, name:hit.name||name, art:hit.art||art||'',
            meta:{id:hit.mid, qqmid:true, duration:hit.duration||0, size:j.size||0, ext:j.ext||''},
            from:'QQ·原唱母带'};
        }
      }
    }
  }catch(e){}
  /* 2) 清羽 meting2：搜索拿网易 ID，type=url 是 302 直出音频 */
  try{
    const liiiu=SOURCES.find(function(s){ return s.id==='liiiu'; })||{base:'https://met.liiiu.cn/meting/api',kind:'meting2',name:'清羽'};
    const j=await withTimeout(apiJson(liiiu.base+'?server=netease&type=search&id='+encodeURIComponent(kw)+'&limit=20'), 12000, null);
    const list=mapMeting(j, liiiu.name||'清羽')||[];
    const hit=list.find(function(x){ return norm(x.name)===base; })||list[0];
    if(hit&&hit.meta&&hit.meta.id){
      const r=await srcPlay(liiiu, hit.meta.id, effQuality());
      if(r&&r.url) return {url:r.url, name:hit.name||name, art:hit.art||art||'',
        meta:hit.meta, from:liiiu.name||'清羽'};
    }
  }catch(e){}
  return null;
}

/* 封面：问接口要一张正方形缩略图（不带 pic 时接口不会返回封面地址，所以单独请求） */
async function srcCover(s,picId,size){
  if(!picId) return null;
  /* 清羽搜索结果里的 pic 已是完整图片 URL，直接返回；再拼到 type=pic&id= 会得到 500 */
  if(/^https?:\/\//i.test(String(picId))) return String(picId);
  const sz=size||300;
  try{
    if(s.kind==='gd'||s.kind==='auto'){
      const j=await apiJson(s.base+'?types=pic&source=netease&id='+encodeURIComponent(picId)+'&size='+sz);
      if(j&&j.url) return j.url;
    }
    if(s.kind==='meting'||s.kind==='auto'){
      const j=await apiJson(s.base+'?server=netease&type=pic&id='+encodeURIComponent(picId));
      const u=j&&(j.url||(Array.isArray(j)&&j[0]&&j[0].url));
      if(u) return u;
    }
    if(s.kind==='meting2'||s.kind==='auto'){
      /* type=pic 302 跳图片，img 元素能原生跟随，直接给接口地址 */
      return s.base+'?server=netease&type=pic&id='+encodeURIComponent(picId)+'&cover='+sz;
    }
  }catch(e){}
  return null;
}
async function srcLyric(s,id){
  if(!id) return null;
  if(s.kind==='gd'||s.kind==='auto'){
    const j=await apiJson(s.base+'?types=lyric&source=netease&id='+id);
    if(j&&j.lyric) return j.lyric;
  }
  if(s.kind==='meting'||s.kind==='auto'){
    const j=await apiJson(s.base+'?server=netease&type=lyric&id='+id);
    if(j&&j.lyric) return j.lyric;
  }
  if(s.kind==='meting2'||s.kind==='auto'){
    const txt=await apiText(s.base+'?server=netease&type=lrc&id='+encodeURIComponent(id));
    if(txt&&txt.indexOf('[')>=0) return txt;   // 纯 LRC 文本
  }
  return null;
}
/* 兼容旧调用名 */
async function gdSearch(kw){ return srcSearch(curSrc(),kw); }
async function gdPlay(id){ const r=await srcPlay(curSrc(),id,effQuality()); return r?r.url:null; }
/* v1.9.43：歌词兜底。
   桌面版/APK 的 QQ、酷狗原生源没有歌词接口，候选带的 lyricId 是 QQ mid / 酷狗 hash，
   以前拿这个非网易 ID 去问清羽，网易不认 → 所有候选都「该候选无歌词」。
   现在 id 不是纯数字（或按 id 取不到）时，用「歌名 歌手」到清羽的网易搜索里找一条同名结果，
   再取它的歌词。纯数字的网易 ID 仍走原来的直取，行为不变。 */
async function gdLyric(id, name, art){
  const order=orderedSources();
  const sid=String(id||'').trim();
  if(sid&&/^\d+$/.test(sid)){
    for(let i=0;i<order.length;i++){ const l=await srcLyric(order[i],sid); if(l&&l.trim()) return l; }
  }
  const nm=String(name||'').trim();
  if(!nm) return null;
  const s=order.find(function(x){ return x.id==='liiiu'; })
        ||order.find(function(x){ return x.kind==='meting2'; });
  if(!s) return null;
  const norm=function(v){ return String(v||'').replace(/[（(【\[].*$/,'').replace(/\s+/g,'').toLowerCase(); };
  const want=norm(nm);
  const kw=nm+(art?(' '+String(art).trim()):'');
  let list=[];
  try{
    const d=await apiJson(s.base+'?server=netease&type=search&id='+encodeURIComponent(kw)+'&limit=10');
    list=Array.isArray(d)?d:[];
  }catch(e){ list=[]; }
  if(!list.length) return null;
  const artN=norm(art);
  const hit=list.find(function(x){ return norm(x.name||x.title)===want && (!artN || norm(x.author||x.artist).indexOf(artN)>=0); })
          ||list.find(function(x){ return norm(x.name||x.title)===want; })
          ||list.find(function(x){ return !!artN && norm(x.author||x.artist).indexOf(artN)>=0; })
          ||list[0];
  let txt=null;
  try{ if(hit.lrc||hit.lyric) txt=await apiText(hit.lrc||hit.lyric); }catch(e){}
  if((!txt||txt.indexOf('[')<0)){
    const lid=((String(hit.url||hit.lrc||'')).match(/[?&]id=(\d+)/)||[])[1];
    if(lid){ try{ txt=await srcLyric(s,lid); }catch(e){} }
  }
  return (txt&&txt.trim())?txt:null;
}

/* ===== 音质选择 ===== */
/* 音质档位 → 接口的 br 参数。128/192/320 是 MP3；740/999 才是 FLAC。
   以前写成 lossless / exhigh（那是另一套 API 的叫法），接口不认、静默返回 FLAC，
   于是「选 128 省流量」实际每首仍要下 40MB 以上。 */
const QUALITY_MAP={ auto:'', '128':'128', '192':'192', '320':'320', sq:'999', hq:'740' };
function netQuality(){ try{ const c=navigator.connection; if(c){ const et=(c.effectiveType||'').toLowerCase(); if(c.saveData) return '128'; if(/2g|3g/.test(et)) return '128'; if(et==='4g') return '320'; } }catch(e){} return '320'; }
function effQuality(){ return (state.quality&&state.quality!=='auto')?state.quality:netQuality(); }
async function gdPlayQ(id,q){ const r=await srcPlay(curSrc(),id,q); return r?r.url:null; }
/* ===== lx-music 音源（解析式导入，不执行 .js 代码） =====
   用户导入星海这类 lx 音源脚本，我们只从文本里「读」出后端域名，绝不用 eval/new Function
   执行来路不明的代码。导入的后端仅在常规接口取链失败时兜底：把歌名/歌手/songmid 交给
   后端 /lx/api/ 换一个直链。后端 CORS 全开、简单请求即可，不带自定义头（带 X-Token 会
   触发预检 405，浏览器直接挂）。 */
const LX_KEY='winamp_lx_api_v1';
let lxBase='';
function loadLx(){
  try{ lxBase=localStorage.getItem(LX_KEY)||''; }catch(e){ lxBase=''; }
}
function saveLx(){
  try{ if(lxBase) localStorage.setItem(LX_KEY,lxBase); else localStorage.removeItem(LX_KEY); }catch(e){}
}
/* 从 .js 脚本文本或 URL 里提取后端根地址。只做字符串解析。
   星海脚本里形如 domains.primary:'yy.zddyr.top' 与 paths.backend:'/lx/api/'，
   这里兼容几种常见写法；提不出就返回 null，让上层提示。 */
function parseLxBase(txt){
  txt=String(txt||'');
  let host='', path='/lx/api/';
  /* 优先：明写的域名+路径配置 */
  let m=txt.match(/primary\s*:\s*['"]([\w.-]+)['"]/i) || txt.match(/domain\s*:\s*['"]([\w.-]+)['"]/i)
       || txt.match(/api(?:Host|Domain)?\s*[:=]\s*['"](https?:\/\/[\w.-]+)/i);
  if(m) host=m[1];
  if(!host){
    /* 退而求其次：文本里出现的第一个 lx 后端域名 */
    m=txt.match(/(?:https?:\/\/)?([\w-]+\.[\w.-]+)\/lx\/api/i);
    if(m) host=m[1];
  }
  if(!host) return null;
  const pm=txt.match(/backend\s*:\s*['"]([^'"]*\/lx\/api\/?[^'"]*)['"]/i);
  if(pm) path=pm[1];
  host=host.replace(/^https?:\/\//i,'').replace(/\/.*$/,'');
  if(!/^[\w.-]+\.[a-z]{2,}$/i.test(host)) return null;
  path='/'+String(path).replace(/^\/+/,'');
  if(!/\/lx\/api\/?$/.test(path)) path='/lx/api/';
  return 'https://'+host+path;
}
/* 用 lx 后端把一首歌换成直链；name/art/songmid 都从 track 上来。
   quality 不写死 high：实测未授信时一律降 320k，写 flac/master 也拿不到，反而显慢。 */
async function lxResolve(tr, want){
  if(!tr||!tr.meta||!tr.meta.id) return null;
  const qMap={ auto:'320k','128':'128k','192':'192k','320':'320k', sq:'flac', hq:'320k' };
  const q=qMap[want]||'320k';
  /* 轨道1：沙箱里跑提炼出的取链函数（可能返回母带/FLAC，取决于音源与授信）。
     星海这类脚本 info 格式是 { musicInfo:{id/songmid/hash,name,singer,...}, type }。 */
  if(typeof lxMeta!=='undefined' && lxMeta && typeof lxCall==='function'){
    const mi={id:tr.meta.id, songmid:tr.meta.id, name:tr.name||'', singer:tr.art||'',
              hash:tr.meta.hash||'', albumName:tr.meta.album||'', interval:tr.meta.interval||''};
    /* 用搜索结果带来的真实平台；无标记（常规源歌曲兜底）时退回 wy。 */
    const lxSrc=tr.meta.lxSource||'wy';
    try{
      const r=await lxCall('musicUrl',lxSrc,{musicInfo:mi,type:q});
      const u=r && (r.url||r.source_url);
      if(u) return {url:u, exact:false};
    }catch(e){}
  }
  /* 轨道2：没有沙箱结果时，直接用后端简单请求兜底（不依赖自定义头/CORS 授信）。 */
  if(!lxBase) return null;
  const lxSrc2=tr.meta.lxSource||'wy';
  const params='source='+encodeURIComponent(lxSrc2)+'&name='+encodeURIComponent(tr.name||'')
    +'&singer='+encodeURIComponent(tr.art||'')
    +'&songmid='+encodeURIComponent(tr.meta.id)
    +'&quality='+encodeURIComponent(q);
  const j=await apiJson(lxBase+'?'+params);
  if(j&&j.code===200&&j.url) return {url:j.url, exact:false};
  return null;
}
/* ---- lx 源有效性探测（v1.9.28）：用一首固定真实曲目走 lxResolve 试取链 ----
   星海后端不带歌曲 ID 会返回「缺少歌曲 ID」(code 400)，那是参数问题、不是源失效，
   所以必须用真实 ID 探测；拿到 url 才算可用。探测结果只影响源状态显示，
   不影响实际取链——resolveOnlineUrl 里 lx 源照样会被尝试。 */
const LX_PROBE_TRACK={name:'晴天', art:'周杰伦', meta:{id:'2668397359'}};
async function doProbeLx(){
  let ok=false;
  try{
    const r=await withTimeout(lxResolve(LX_PROBE_TRACK,'320k'), 13000, null);
    ok=!!(r&&r.url);
  }catch(e){}
  return ok;
}
async function probeLxAlive(){
  const s=srcById(LX_SRC_ID);
  if(!s) return false;
  s.alive=undefined; renderSrcState(); renderLxState();   /* 探测中 */
  const ok=await doProbeLx();
  s.alive=ok; renderSrcState(); renderLxState();
  return ok;
}
function renderLxState(){
  const box=$('lxState'); if(!box) return;
  const meta=(typeof lxMeta!=='undefined')?lxMeta:null;
  const metaTxt=(typeof lxMetaText==='function')?lxMetaText():'';
  const s=srcById(LX_SRC_ID);
  const valid=s?(s.alive===undefined?'源有效性：未探测':(s.alive?'源有效性：可用（实测能取到链）':'源有效性：失效（实测取不到链，取链时仍会尝试）')):'';
  if(metaTxt){
    box.textContent=metaTxt+(valid?'\n'+valid:'')+(lxBase?'\n后端兜底：'+lxBase:'')
      +(meta&&meta.sandbox?'\n（沙箱隔离运行；取链失败自动回退内置源）':'');
  }else if(lxBase){
    box.textContent='已导入 lx 后端：'+lxBase+(valid?'\n'+valid:'')+'\n（未装载脚本，仅在常规接口取链失败时按后端取链兜底）';
  }else{
    box.textContent='未导入 lx 音源。';
  }
}
/* 统一装载入口：吃进脚本文本 → 沙箱提炼 + 后端解析双轨，任一成功即导入。 */
async function lxImportText(txt,label){
  txt=String(txt||'').trim();
  const base=parseLxBase(txt);                       /* 轨道1：只读解析后端地址（永远先做，最稳） */
  if(base){ lxBase=base; saveLx(); }
  /* 轨道2：沙箱装载并提炼（可能失败，失败不影响轨道1） */
  let meta=null;
  try{ meta=await lxLoadScript(txt); }catch(e){}
  syncLxIntoPool();          /* 导入成功后立即登记进候选池：源状态列表可见、换源取链按序用到 */
  renderLxState(); renderSrcState();
  if(meta||base){
    /* v1.9.28：解析装载成功后即实测源有效性（用固定真实曲目试取链），把「可用/失效」回填到状态框与源列表。
       异步进行、不阻塞导入提示；探测中先显示「未探测」。 */
    probeLxAlive();
  }
  if(meta) toast((meta.sandbox?'已装载并提炼：':'已识别：')+meta.name+(meta.version?' '+meta.version:'')+(meta.sandbox?'':'（静态提炼）')+'，正在实测有效性…','ok');
  else if(base) toast('已导入 lx 后端：'+base+'，正在实测有效性…','ok');
  else toast('没能识别这段内容：既读不出后端地址，也读不出音源信息。请确认是 lx 音源 .js 或含 /lx/api/ 的地址','err');
  return !!(meta||base);
}
/* 导入按钮：网址→抓文本；后端地址→直接采用；脚本文本→交给统一入口。 */
$('btnLxImport').addEventListener('click',async function(){
  const inp=$('lxImport'); const raw=String((inp&&inp.value)||'').trim();
  if(!raw){ toast('请先选 .js 文件，或粘贴网址 / 脚本内容','warn'); return; }
  const btn=this, old=btn.disabled; btn.disabled=true; btn.textContent='装载中…';
  let txt=raw;
  if(/^https?:\/\/\S+$/i.test(raw)){
    const direct=raw.replace(/\/+$/,'');
    if(/\/lx\/api/i.test(direct)){
      /* 直接给后端地址：没有脚本可提炼，只存后端 */
      lxBase=direct+'/'; saveLx();
      try{ lxKillWorker(); }catch(e){}
      btn.disabled=old; btn.textContent='装载并提炼';
      syncLxIntoPool(); renderLxState(); renderSrcState(); toast('已导入 lx 后端并加入源池：'+lxBase,'ok');
      if(inp) inp.value=''; return;
    }
    const got=await fetchText(raw);
    if(got) txt=got;
    else { btn.disabled=old; btn.textContent='装载并提炼'; toast('抓不到该网址的内容，请检查地址','err'); return; }
  }
  await lxImportText(txt);
  btn.disabled=old; btn.textContent='装载并提炼';
  if(inp) inp.value='';
});
/* 选本地 .js 文件：读成文本塞进输入框并自动装载。 */
if($('lxFile')) $('lxFile').addEventListener('change',async function(){
  const f=this.files&&this.files[0]; if(!f) return;
  toast('正在装载 '+f.name+' …');
  try{
    const txt=await f.text();
    /* 直接用文件原文装载，不塞回输入框（避免任何单行控件破坏换行）；
       只在输入框为空时顺手回填一份纯文本预览，方便用户看清选了什么。 */
    const inp=$('lxImport'); if(inp && !inp.value.trim()) inp.value=txt.slice(0,2000);
    await lxImportText(txt);
  }catch(e){ toast('读取文件失败：'+(e&&e.message||e),'err'); }
  this.value='';
});
$('btnLxClear').addEventListener('click',function(){
  lxBase=''; saveLx();
  try{ lxKillWorker(); }catch(e){}
  try{ localStorage.removeItem(LX_SCRIPT_KEY); }catch(e){}
  if($('lxFile')) $('lxFile').value='';
  syncLxIntoPool(); renderLxState(); renderSrcState(); toast('已清除导入的 lx 音源（已从源池移除）');
});

async function resolveOnlineUrl(tr, cancelled){
  const id=tr&&tr.meta&&tr.meta.id; const want=effQuality(); const url0=(tr&&tr.url)||'';
  /* 桌面版已按平台专属端点取到真链（QQ mid / 酷狗 hash / 清羽网易 ID），
     别再拿这个 id 去遍历常规源候选池，否则会把真链覆盖成错平台的假链。 */
  if(window.__desktopNet && tr && tr.__desktopUrlReady && url0) return {url:url0, hit:true, got:true};
  if(!id) return {url:url0, hit:true, got:false};
  /* lx 搜索来的曲目：其 id 是 lx 平台专属，常规接口用这个 id 取链只会失败并拖慢切歌。
     优先直接走 lx 取链（用 meta.lxSource），失败再回落到下面的常规候选池流程。 */
  if(tr.meta && tr.meta.lxSource && typeof lxResolve==='function'){
    try{
      const lr=await lxResolve(tr,want);
      if(lr&&lr.url){ tr.url=lr.url; return {url:lr.url, hit:true}; }
    }catch(e){}
  }
  /* 桌面 QQ 原唱曲：mid 只在 QQ 聚合接口有效，先直连取真 FLAC，失败再走候选池 */
  if(window.__desktopNet && tr.meta && tr.meta.qqmid && id){
    try{
      const r=await netFetch('/qq/url?mid='+encodeURIComponent(id));
      if(r.ok){ const d=await r.json(); if(d&&d.url){ tr.url=d.url; return {url:d.url, hit:true, got:true}; } }
    }catch(e){}
  }
  const order=orderedSources();
  for(let i=0;i<order.length;i++){
    /* 用户已经切到别的歌：立刻收手，别再往后面的源发请求。
       旧实现不管这个，连点五首就有五条链同时在试源，请求叠积把带宽和连接池吃光。 */
    if(cancelled && cancelled()) return {url:url0, hit:true, got:false};
    const s=order[i];
    try{
      let r=null;
      if(s.kind==='lx'){
        /* lx 源在候选池里按位置参与取链（歌名/歌手/songmid 交给后端），
           不再只在末尾兜底——探测到的 lx 源换源时确实会被用到。 */
        r=await lxResolve(tr,want);
        if(r&&r.url) toast('已用 lx 音源取链：'+s.name);
      }else{
        r=await srcPlay(s,id,want);
      }
      if(r&&r.url){
        if(s.id!==curSrcId && s.kind!=='lx'){ setCurSrc(s.id,true); toast('接口已自动切到 '+s.name); }
        tr.url=r.url;
        return {url:r.url, hit: r.exact || !(want&&want!=='auto'), got:true};
      }
    }catch(e){}
  }
  /* 常规接口 + 池内 lx 源都没给出直链时，若用户曾导入 lx 后端但源不在池中（旧存档），再兜底一次。 */
  if(!SOURCES.some(function(s){ return s.id===LX_SRC_ID; }) && lxBase){
    try{
      const r=await lxResolve(tr,want);
      if(r&&r.url) return {url:r.url, hit:true, got:true};
    }catch(e){}
  }
  return {url:url0, hit:true, got:false};
}

async function searchAll(kw){
  const base=orderedSources();
  /* v1.9.27：若导入的 lx 脚本真有 search 能力，把它提到搜索候选前列——
     否则它排在池尾、常规源一有结果就轮不到，等于「参与了却从没被用到」。
     没有 search 能力时 lxSearch 立即返回 null、几乎零开销，行为与旧版一致。 */
  let lxSearchable=false;
  try{ lxSearchable=(typeof lxSearchSources==='function') && lxSearchSources().length>0; }catch(e){}
  const lxSrc=lxSearchable ? base.filter(function(s){ return s.kind==='lx'; }) : [];
  const order=lxSrc.concat(base.filter(function(s){ return s.kind!=='lx'; }));
  for(let i=0;i<order.length;i++){
    const s=order[i];
    let list=[];
    try{ list=await srcSearch(s,kw); }catch(e){ list=[]; }
    if(list&&list.length){
      s.alive=true;
      /* lx 源即便能搜索，也不把它设为「当前搜索源」——它只在候选池里按序参与 */
      if(s.kind!=='lx' && s.id!==curSrcId){ setCurSrc(s.id); toast('原接口无响应，已自动切到 '+s.name); }
      return {list:list, src:s.name};
    }
    /* lx 无 search 能力属正常，不标失效（它仍承担取链）；常规源无结果才标失效 */
    if(s.kind!=='lx') s.alive=false;
  }
  return null;
}
/* v1.9.29：「自动换源搜索」按钮专用——真正 12345 轮转。
   每点一次游标前进一位，从该源开始搜；轮到 lx 源（星海这类无 search 能力）时，
   先用常规源搜出歌名、再用 lx 源为这些歌重新取链，结果照样标成星海——
   这样星海才真正出现在搜索结果里，点播走的就是星海的链。搜不到的源自动跳到下一个。 */
let autoSrcCursor=-1;
async function searchAllRotated(kw, deps){
  deps=deps||{};
  const order=deps.order||orderedSources();
  const _search=deps.srcSearch||srcSearch;
  const _lxResolve=deps.lxResolve||lxResolve;
  const _eff=deps.effQuality||effQuality;
  const _setCur=deps.setCurSrc||setCurSrc;
  const hasLx=deps.hasLx!==undefined?deps.hasLx:(((typeof lxMeta!=='undefined')&&lxMeta)||((typeof lxBase!=='undefined')&&lxBase));
  const lxName=deps.lxName||((typeof lxMeta!=='undefined'&&lxMeta&&lxMeta.name)||'lx 音源');
  if(!order.length) return null;
  /* 游标无条件 +1：保证 0→1→2…→再回 0，每个源都轮得到（含排在中间/末尾的 lx） */
  autoSrcCursor=((autoSrcCursor+1)%order.length+order.length)%order.length;
  const target=order[autoSrcCursor];
  /* ① 目标源能直接搜：用它自己的结果 */
  let list=[]; try{ list=await _search(target,kw); }catch(e){}
  if(list&&list.length){
    target.alive=true;
    if(target.id!==curSrcId) _setCur(target.id);
    list.forEach(function(t){ t.srcLabel=target.name; });
    return {list:list, src:target.name};
  }
  /* ② 目标源是 lx 且搜不了：借常规源搜歌名 + lx 重新取链，标成星海 */
  if(target.kind==='lx' && typeof _lxResolve==='function' && hasLx){
    let base=null, baseName='';
    for(const s of order){ if(s.kind==='lx') continue; let l=[]; try{ l=await _search(s,kw); }catch(e){} if(l&&l.length){ base=l; baseName=s.name; break; } }
    if(base){
      const linked=[];
      for(const t of base.slice(0,8)){
        if(!(t.meta&&t.meta.id)) continue;
        try{ const r=await withTimeout(_lxResolve(t,_eff()),6000,null); if(r&&r.url) linked.push(Object.assign({},t,{url:r.url,srcLabel:target.name})); }catch(e){}
      }
      if(linked.length){ target.alive=true; return {list:linked, src:target.name}; }
      base.forEach(function(t){ t.srcLabel=baseName; }); return {list:base, src:baseName};
    }
  }
  /* ③ 目标源搜不到：借下一个能搜的源出结果，但游标停在目标位（下次继续 +1，不回退、不跳过 lx） */
  for(let k=1;k<order.length;k++){
    const s=order[(autoSrcCursor+k)%order.length];
    if(s.kind==='lx') continue;
    let l=[]; try{ l=await _search(s,kw); }catch(e){}
    if(l&&l.length){
      s.alive=true;
      if(s.id!==curSrcId) _setCur(s.id);
      l.forEach(function(t){ t.srcLabel=s.name; });
      return {list:l, src:s.name};
    }
  }
  return null;
}
const FAIL_HTML='<div class="s-empty">所有接口都没返回结果（共试了 {n} 个）。<br>可能原因：接口地址变了、断网、或被浏览器跨域拦截。<br>解决办法：点右上「API源」→ 点「启用社区源」一键换上机器人自动维护的新接口；或把新地址贴进去 →「添加并探测」；也可以直接用本地音乐。</div>';
async function doSearch(){
  const kw=$('searchInput').value.trim();
  if(!kw){ toast('请输入搜索关键词','warn'); return; }
  srcDot('busy'); $('searchRes').innerHTML='<div class="s-empty">搜索中…（正在试 '+SOURCES.length+' 个接口）</div>';
  const res=await searchAll(kw);
  if(res){ res.list.forEach(t=>t.srcLabel=res.src); renderSearch(rankSearchResults(res.list,kw)); srcDot('ok'); renderSrcState(); }
  else { srcDot(''); $('searchRes').innerHTML=FAIL_HTML.replace('{n}',SOURCES.length); renderSrcState(); }
}
$('btnAutoSrc').addEventListener('click',async ()=>{
  const kw=$('searchInput').value.trim();
  srcDot('busy');
  if(!kw){ $('searchRes').innerHTML='<div class="s-empty">先输入关键词，再点自动换源搜索。</div>'; toast('请先输入搜索关键词','warn'); return; }
  /* v1.9.29：真正 12345 轮转 —— 每点一次换下一个源，轮到 lx（星海）时用常规源搜歌名+lx 取链出结果 */
  $('searchRes').innerHTML='<div class="s-empty">正在轮流换源搜索（共 '+SOURCES.length+' 个接口）…</div>';
  const res=await searchAllRotated(kw);
  if(res){ res.list.forEach(t=>t.srcLabel=res.src); renderSearch(rankSearchResults(res.list,kw)); srcDot('ok'); toast('已轮换到接口 '+res.src+'，搜到 '+res.list.length+' 首（再点换下一个）'); }
  else { srcDot(''); $('searchRes').innerHTML=FAIL_HTML.replace('{n}',SOURCES.length); toast('所有接口都试过了，请到「API源」粘贴新地址','err'); }
  renderSrcState();
});
/* ---- API源面板：粘贴多个地址 → 自动探测 → 记住可用的 ---- */
async function probeSource(s){
  /* lx 源不能用搜索去探（它没有 search 能力），改用一首固定真实曲目试取链来判有效性 */
  if(s.kind==='lx'){ s.alive=undefined; renderSrcState(); const ok=await doProbeLx(); s.alive=ok; renderSrcState(); renderLxState(); return ok; }
  /* 探测比正常搜索更严格地限时：一个死域名若按 9s 超时再走代理，会拖住整轮同步很久 */
  let ok=false;
  try{
    const r=await Promise.race([
      srcSearch(s,'周杰伦'),
      new Promise(function(res){ setTimeout(function(){ res([]); }, 6500); })
    ]);
    ok=!!(r&&r.length);
  }catch(e){ ok=false; }
  s.alive=ok; renderSrcState(); return ok;
}
$('btnProbeApis').addEventListener('click',async function(){
  const btn=this, old=btn.disabled; btn.disabled=true; btn.textContent='探测中…';
  toast('正在探测 '+SOURCES.length+' 个接口…');
  let alive=0, first=null;
  for(let i=0;i<SOURCES.length;i++){ const ok=await probeSource(SOURCES[i]); if(ok){ alive++; if(!first) first=SOURCES[i]; } }
  btn.disabled=old; btn.textContent='探测全部接口';
  if(first&&first.id!==curSrcId) setCurSrc(first.id);
  renderSrcState();
  toast(alive?('探测完成：'+alive+'/'+SOURCES.length+' 个可用，当前用 '+curSrc().name):('探测完成：'+SOURCES.length+' 个接口全部失效，请粘贴新地址'),'warn');
});
$('btnAddApis').addEventListener('click',async function(){
  const ta=$('apiListImport'), base=$('apiBase');
  const lines=String((ta&&ta.value)||'').split(/[\n\r,;]+/).concat([String((base&&base.value)||'')])
    .map(function(x){ return x.trim(); }).filter(Boolean);
  /* v1.9.17：带 ? 的完整调用链接是最常见的填错方式——播放器会在地址后自动接 ?types=...，
     第二个 ? 会把参数拼坏（HTTP 仍 200 但返回的是网页不是数据）。当场点明错在哪。 */
  const badQ=lines.filter(function(u){ return /[?&]/.test(u); });
  if(badQ.length){
    toast('检测到 '+badQ.length+' 个地址带 ? 参数（如 '+badQ[0].slice(0,38)+'…）：请只填到 .php 或域名根，删掉 ? 及后面的参数，否则播放器拼参数时会出错、搜不到歌','warn');
  }
  const added=[];
  lines.forEach(function(u){ const s=pushCustom(u); if(s) added.push(s); });
  if(!added.length){ toast('没有可添加的新地址：需以 http(s):// 开头，且不能与已有接口重复','warn'); return; }
  saveCustom(); renderSrcState();
  const btn=this, old=btn.disabled; btn.disabled=true; btn.textContent='探测中…';
  toast('已添加 '+added.length+' 个地址，正在探测…');
  let alive=0, first=null;
  for(let i=0;i<added.length;i++){ const ok=await probeSource(added[i]); if(ok){ alive++; if(!first) first=added[i]; } }
  btn.disabled=old; btn.textContent='添加并探测';
  if(first){ setCurSrc(first.id); toast('新增 '+added.length+' 个，其中 '+alive+' 个可用，已切到 '+first.name); }
  else toast('新增 '+added.length+' 个地址都探测失败：确认地址完整、能公网访问','err');
  if(ta) ta.value='';
  saveCustom(); renderSrcState();
});
/* SECTION: 订阅清单（一个 JSON 地址 → 自动导入 + 探测 + 记住可用） */
const SUB_KEY='winamp_api_sub_v1';
const SUB_META_KEY='winamp_api_sub_meta_v1';   /* 订阅地址/上次同步时间/清单版本 */
let subChecker=null;
async function fetchText(url){
  /* 订阅清单常放在代码托管站的 raw 直链（国内容易连不上）。
     原来靠公共代理兜底，代理全失效后改为直连重试一次：调用方已备了 jsdelivr 镜像做备份地址。 */
  for(let i=0;i<2;i++){
    try{
      const c=new AbortController(); const t=setTimeout(function(){ c.abort(); }, i?5000:8000);
      const r=await fetch(url,{mode:'cors',signal:c.signal}); clearTimeout(t);
      if(r.ok) return await r.text();
    }catch(e){}
    if(i===0) await new Promise(function(res){ setTimeout(res, 400); });
  }
  return null;
}
function parseSubList(txt){
  const out=[], skipped=[];
  const add=function(u,n){
    u=String(u||'').trim(); if(!u) return;
    if(!/^https?:\/\/[^\s]+$/i.test(u)){ skipped.push(u); return; }
    if(/\.js(\?|#|$)/i.test(u)){ skipped.push(u); return; }        /* 插件脚本一律不加载 */
    out.push({url:u.replace(/\/+$/,''), name:String(n||'').trim()});
  };
  let j=null; try{ j=JSON.parse(txt); }catch(e){}
  const walk=function(x){
    if(typeof x==='string') return add(x);
    if(x&&typeof x==='object') return add(x.url||x.base||x.api||x.src, x.name||x.title);
  };
  if(j){
    if(Array.isArray(j)) j.forEach(walk);
    else ['sources','urls','apis','list','plugins','items'].some(function(k){
      if(Array.isArray(j[k])&&j[k].length){ j[k].forEach(walk); return true; }
      return false;
    });
  } else {
    String(txt).split(/[\n\r,;]+/).forEach(function(u){ add(u); });
  }
  const seen={}; const uniq=out.filter(function(o){ if(seen[o.url]) return false; seen[o.url]=1; return true; });
  return {list:uniq, skipped:skipped};
}
/* 按订阅清单同步：清单里有的保留/新增，清单里没有的旧订阅源删除（手动粘的不动） */
async function syncFromList(list, opts){
  opts=opts||{};
  const want={}; list.forEach(function(it){ want[it.url]=it; });
  const removed=[];
  SOURCES=SOURCES.filter(function(s){
    if(s.origin==='sub' && !want[s.base]){ removed.push(s); return false; }
    return true;
  });
  const added=[];
  list.forEach(function(it){
    const s=pushCustom(it.url,'sub');
    if(s){ if(it.name) s.name=it.name.slice(0,20); added.push(s); }
    else { const ex=SOURCES.filter(function(x){ return x.base===it.url; })[0]; if(ex&&ex.origin!=='builtin') ex.origin='sub'; }
  });
  saveCustom();
  if(!srcById(curSrcId)) curSrcId=SOURCES[0].id;
  renderSrcState();
  /* 只探测新增的；全部失效/首次同步时才全量探测 */
  let targets = added.slice();
  if(!targets.length && opts.probeAll) targets = SOURCES.slice();
  let alive=0, first=null;
  for(let i=0;i<targets.length;i++){
    const ok=await probeSource(targets[i]);
    if(ok){ alive++; if(!first) first=targets[i]; }
  }
  if(first) setCurSrc(first.id);
  else if(!curSrc() || !SOURCES.some(function(s){ return s.id===curSrcId&&s.alive!==false; })){
    const anyAlive=SOURCES.filter(function(s){ return s.alive===true; })[0];
    if(anyAlive) setCurSrc(anyAlive.id);
  }
  renderSrcState();
  return {added:added.length, removed:removed.length, alive:alive, targets:targets.length, first:first};
}
/* 社区源：清单托管在 Gitee 仓库（GitHub 账号封禁后 Actions 巡检停摆，已整体迁到 Gitee）。
   Gitee 内容 API 带 ACAO:* 可跨域，正文是 base64，统一走 giteeFileText 解开。 */
const COMMUNITY_FEEDS=[
  'https://gitee.com/api/v5/repos/siwey/winamper-player/contents/sources.json'
];
$('btnCommunitySrc').addEventListener('click',async function(){
  const btn=this, old=btn.disabled; btn.disabled=true; btn.textContent='启用中…';
  let txt=null, used='';
  for(const u of COMMUNITY_FEEDS){
    txt=await giteeFileText(u,9000);
    if(txt!=null){ used=u; break; }
  }
  btn.disabled=old; btn.textContent='启用社区源';
  if(txt==null){ toast('社区源暂时拉不到（网络原因），稍后再试','err'); return; }
  try{ localStorage.setItem(SUB_KEY,used); }catch(e){}
  if($('apiSubUrl')) $('apiSubUrl').value=used;
  const parsed=parseSubList(txt);
  if(!parsed.list.length){ toast('社区源清单是空的','warn'); return; }
  const r=await syncFromList(parsed.list,{probeAll:true});
  const sum=readSubMeta(txt);
  try{ localStorage.setItem(SUB_META_KEY, JSON.stringify({url:used, at:Date.now(), ver:sum.ver, count:parsed.list.length})); }catch(e){}
  renderSubMeta(); renderSrcState();
  toast('社区源已启用：导入 '+r.added+' 个接口（机器人自动巡检，死源会自动剔除）','ok');
});

$('btnPullSub').addEventListener('click',async function(){
  const inp=$('apiSubUrl'), url=String(inp.value||'').trim();
  if(!/^https?:\/\//i.test(url)){ toast('先填一个订阅清单地址（http(s):// 开头的 .json 直链）','warn'); return; }
  const btn=this, old=btn.disabled; btn.disabled=true; btn.textContent='拉取中…';
  try{ localStorage.setItem(SUB_KEY,url); }catch(e){}
  const txt=await fetchText(url);
  if(txt==null){ btn.disabled=old; btn.textContent='拉取订阅'; toast('订阅地址拉不下来：打不开、需要登录或被跨域拦截（换成可公开访问的直链再试）','err'); return; }
  const parsed=parseSubList(txt);
  if(!parsed.list.length){
    btn.disabled=old; btn.textContent='拉取订阅';
    toast(parsed.skipped.length?('清单里没有可直接调用的接口地址，已跳过 '+parsed.skipped.length+' 个（.js 插件脚本不会被加载）'):'清单是空的，或格式不认识（支持数组、sources/urls/apis 字段、或每行一个地址）','warn');
    return;
  }
  const r=await syncFromList(parsed.list,{probeAll:true});
  const sum=readSubMeta(txt);
  try{ localStorage.setItem(SUB_META_KEY, JSON.stringify({url:url, at:Date.now(), ver:sum.ver, count:parsed.list.length})); }catch(e){}
  btn.disabled=old; btn.textContent='拉取订阅';
  renderSubMeta();
  const extra=parsed.skipped.length?('，跳过 '+parsed.skipped.length+' 个非接口地址'):'';
  const del=r.removed?('，清理旧源 '+r.removed+' 个'):'';
  if(r.added) toast('订阅同步完成：新增 '+r.added+' 个、可用 '+r.alive+'/'+r.targets+del+extra+(r.first?('，已切到 '+r.first.name):''));
  else toast('订阅已是最新：'+parsed.list.length+' 个地址都在本地清单里'+del+extra);
});
/* 从清单里读出可选的版本/更新日期，用于「有没有新版本」判断 */
function readSubMeta(txt){
  try{
    const j=JSON.parse(txt);
    if(j&&typeof j==='object'){
      const v=j.version!=null?j.version:(j.ver!=null?j.ver:(j.updatedAt||j.updated||j.date));
      if(v!=null) return {ver:String(v)};
    }
  }catch(e){}
  /* 非 JSON（每行一个地址）时，用地址集合当指纹 */
  let h=0; const t=String(txt);
  for(let i=0;i<t.length;i++){ h=(h*31+t.charCodeAt(i))|0; }
  return {ver:'h'+(h>>>0)};
}
$('btnExportSub').addEventListener('click',function(){
  const data={
    desc:'WINAMPER 金玉版 · 音乐接口订阅清单。把本文件放到任意可公开访问的地址，在播放器「API源」面板填入该地址后点「拉取订阅」即可自动导入并探测。',
    updatedAt:new Date().toISOString().slice(0,10),
    sources:SOURCES.map(function(s){
      const o={name:s.name, url:s.base};
      if(s.kind&&s.kind!=='auto') o.kind=s.kind;
      if(!s.custom) o.builtin=true;
      if(s.alive!==undefined) o.alive=!!s.alive;
      return o;
    })
  };
  download(URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),'音乐接口清单.json');
  toast('已导出清单：把这个 .json 放到网盘直链 / 仓库 / 你自己的站点，就是订阅源');
});
/* ---- 订阅状态显示：上次同步时间 + 版本 + 手动「检查更新」 ---- */
function readSubMetaLocal(){
  try{ const raw=localStorage.getItem(SUB_META_KEY); return raw?JSON.parse(raw):null; }catch(e){ return null; }
}
function renderSubMeta(status){
  let el=$('subMeta');
  if(!el){
    el=document.createElement('span');
    el.id='subMeta';
    el.style.cssText='flex:1 1 100%;font-size:10px;line-height:1.5;color:var(--txt-dim)';
    const sub=$('apiSubUrl');
    if(sub&&sub.parentNode) sub.parentNode.insertBefore(el, sub.nextSibling.nextSibling||null);
  }
  if(!el) return;
  const m=readSubMetaLocal();
  if(!m){ el.textContent='订阅：未设置（填地址后可自动检查更新）'; return; }
  const d=new Date(m.at||Date.now());
  const pad=function(n){ return n<10?'0'+n:''+n; };
  const when=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes());
  let t='订阅：上次同步 '+when+(m.ver?('｜版本 '+m.ver):'')+(m.count?('｜共 '+m.count+' 个地址'):'');
  if(status==='checking') t='订阅：正在检查更新…';
  if(status==='new') t+='　⚑ 发现新版本，已自动应用';
  if(status==='same') t+='　（已是最新）';
  if(status==='fail') t+='　（检查失败，稍后再试）';
  el.textContent=t;
}
/* 静默检查：启动时若存在订阅地址、且距上次同步超过间隔，就拉一次比对版本；
   有变化才自动应用（只探测新增的），没有变化绝不动本地清单。 */
async function checkSubUpdate(opts){
  opts=opts||{};
  const silent=opts.silent!==false;
  let url='';
  try{ url=localStorage.getItem(SUB_KEY)||''; }catch(e){}
  if(!url) return;
  const meta=readSubMetaLocal();
  const IV=6*60*60*1000;   /* 6 小时内不重复检查，避免每次开机都请求 */
  if(silent && meta && meta.at && (Date.now()-meta.at)<IV) return;
  if(!silent) renderSubMeta('checking');
  const txt=await fetchText(url);
  if(txt==null){ if(!silent) renderSubMeta('fail'); return; }
  const parsed=parseSubList(txt);
  if(!parsed.list.length){ if(!silent) renderSubMeta('fail'); return; }
  const sum=readSubMeta(txt);
  const same = meta && meta.ver && sum.ver && meta.ver===sum.ver;
  if(same){ if(!silent) renderSubMeta('same'); return; }
  const r=await syncFromList(parsed.list,{probeAll:!meta});
  try{ localStorage.setItem(SUB_META_KEY, JSON.stringify({url:url, at:Date.now(), ver:sum.ver, count:parsed.list.length})); }catch(e){}
  renderSubMeta('new');
  if(!silent || r.added || r.removed){
    toast('接口订阅已更新：'+(r.added?('新增 '+r.added+' 个'):'无新增')+(r.removed?('、清理 '+r.removed+' 个'):'')+(r.first?('，当前用 '+r.first.name):''),'ok');
  }
}
$('btnCheckSub').addEventListener('click',async function(){
  const btn=this, old=btn.disabled; btn.disabled=true; btn.textContent='检查中…';
  try{ await checkSubUpdate({silent:false}); }
  finally{ btn.disabled=old; btn.textContent='检查更新'; }
});
$('btnClearApis').addEventListener('click',function(){
  /* v1.9.26：由「清空全部自定义」改为「只清失效的自定义源」，可用的保留。
     只删探测明确为失效(alive===false)的自定义接口；未探测的(undefined)不算失效，
     避免把只是没探过的源误删。内置源与 lx 音源都不动。 */
  const dead=SOURCES.filter(function(s){ return s.custom && s.alive===false; });
  if(!dead.length){
    const unprobed=SOURCES.filter(function(s){ return s.custom && s.alive===undefined; }).length;
    toast(unprobed?('没有已确认失效的自定义源（还有 '+unprobed+' 个未探测，可先点「探测全部接口」）'):'没有失效的自定义源，可用的都保留着','warn');
    return;
  }
  const keep=SOURCES.filter(function(s){ return s.custom && s.alive!==false; }).length;
  SOURCES=SOURCES.filter(function(s){ return !(s.custom && s.alive===false); });
  if(!srcById(curSrcId)) curSrcId=SOURCES[0].id;
  saveCustom(); renderSrcState();
  toast('已清除 '+dead.length+' 个失效自定义源'+(keep?'，保留 '+keep+' 个可用源':''),'ok');
});

/* v1.9.30：搜索结果本地智能排序 —— 不增不删，只重排。
   背景：免费接口（清羽/GDAPI）搜"周杰伦"返回的多是名字里含周杰伦的合作曲/Live，
   真正的单人原唱常被埋在后面。这里把「歌手精确命中搜索词」的排最前，
   合作曲/Live/翻唱/伴奏降权。原相对顺序作 tie-break，保证稳定、不丢结果。 */
function rankSearchResults(list, kw){
  if(!Array.isArray(list)) return list;
  const k=String(kw||'').trim().toLowerCase();
  if(!k) return list;                            /* 空关键词：原序返回，不做任何降权 */
  const seps=/[\/、,，&]/;                       /* 多歌手分隔符：合作曲特征 */
  const down=/\b(live|cover|inst|instrumental|remix|dj|demo|acoustic)\b|现场|演唱会|翻唱|合唱|伴奏|串烧|纯音乐|ktv/i;
  return list.map(function(t,i){
    const name=String(t.name||'').trim();
    const art=String(t.art||t.artist||'').trim();
    const nl=name.toLowerCase(), al=art.toLowerCase();
    let s=0;
    if(k){
      if(al===k) s+=100;                        /* 歌手精确命中：单人原唱，最想要 */
      else if(al.indexOf(k)>=0) s+=30;          /* 歌手含关键词：多半带合作 */
      if(nl===k) s+=20;                         /* 歌名精确命中 */
      else if(nl.indexOf(k)>=0) s+=10;          /* 歌名含关键词 */
    }
    if(down.test(name)) s-=30;                  /* Live/翻唱/伴奏等降权 */
    if(seps.test(art)) s-=15;                   /* 合作曲降权 */
    return {t:t, i:i, s:s};
  }).sort(function(a,b){ return b.s-a.s || a.i-b.i; }).map(function(x){ return x.t; });
}

function renderSearch(list){
  const box=$('searchRes'); box._list=list;
  box.innerHTML=list.map((t,i)=>'<div class="s-item" data-i="'+i+'"><span class="s-no">'+(i+1)+'</span><span class="s-name"><div class="n">'+esc(t.name)+'</div><div class="a">'+esc(t.art)+'</div></span><span class="s-len">'+esc(t.time||'')+'</span><span class="s-badge">'+esc(t.srcLabel||'在线')+'</span></div>').join('');
}
$('searchRes').addEventListener('click',async e=>{
  const item=e.target.closest('.s-item'); if(!item) return;
  const list=$('searchRes')._list||[]; const t=list[+item.dataset.i]; if(!t) return;
  item.classList.add('playing');
  let url=t.url, dMeta=null, dFrom='';
  if(!url&&t.meta&&t.meta.id){
    toast('获取播放链接…');
    /* lx 搜索结果带 lxSource：它的 id 是 lx 平台的 songmid/hash，必须走 lx 取链，
       交给常规 meting 源反而取错/取不到。 */
    if(t.meta.lxSource && typeof lxResolve==='function'){
      try{ const r=await lxResolve(t,effQuality()); url=r&&r.url; }catch(e){}
    }else{
      /* 桌面 QQ/酷狗结果：id 是各自平台的 mid/hash，必须走对应取链端点，
         不能拿去喂当前选中的清羽等网易源。 */
      if(window.__desktopNet && t.meta.qqmid){
        try{
          const r=await netFetch('/qq/url?mid='+encodeURIComponent(t.meta.id));
          if(r.ok){ const d=await r.json(); url=d&&d.url; }
        }catch(e){}
      }else if(window.__desktopNet && t.meta.kugou){
        try{
          const r=await netFetch('/kugou/url?hash='+encodeURIComponent(t.meta.id));
          if(r.ok){ const d=await r.json(); url=d&&d.url; }
        }catch(e){}
      }
      /* 桌面 QQ/酷狗的 mid/hash 与网易 ID 不通用，别拿去喂清羽/GDAPI 的 type=url */
      if(!url && !(window.__desktopNet && (t.meta.qqmid||t.meta.kugou))) url=await gdPlay(t.meta.id);
      /* 桌面付费曲取不到链：按「歌名+歌手」先找 QQ 真 FLAC 母带，再退清羽可播链 */
      if(!url && window.__desktopNet){
        try{
          const d=await desktopResolveByName(t.name,t.art);
          if(d&&d.url){ url=d.url; dMeta=d.meta||null; dFrom=d.from||''; toast('已自动换源到可播版本：'+(d.from||'在线'),'ok'); }
        }catch(e){}
      }
    }
  }
  if(!url){ toast('未取到播放链接（可能已失效）','warn'); item.classList.remove('playing'); return; }
  const pl=currentPl();
  pl.tracks.push({name:t.name,art:t.art,time:t.time||'',kind:'online',url:url,
    meta:dMeta||t.meta||null, from:dFrom||t.from||'在线',
    __desktopUrlReady:window.__desktopNet?true:undefined});
  savePrefs(); renderPl(); loadTrack(pl.tracks.length-1);
  document.querySelectorAll('.s-item').forEach(x=>x.classList.remove('playing'));
  toast('已加入并播放：'+t.name);
});

/* 在线匹配歌词（弹窗下拉选择） */
$('btnLrcOnline').addEventListener('click',openLyricPick);
$('btnLrcOnline2').addEventListener('click',openLyricPick);
$('btnCloseLyric').addEventListener('click',()=>$('lyricMask').classList.remove('show'));
$('lyricMask').addEventListener('click',e=>{ if(e.target===$('lyricMask')) $('lyricMask').classList.remove('show'); });
/* SECTION: 歌词匹配（关键词可手动修改）
   默认用歌名（自动去掉「(Live)」「【…】」这类尾巴）去搜；搜不到就在弹窗里自己改关键词重搜：
   改词后点「搜索歌词」或按回车都行，「用回歌名」一键还原。搜索走接口候选池，失效会自动换源。 */
let lrcDefaultKw='', lrcSearching=false;
function lrcKwOf(tr){
  const raw=String((tr&&tr.name)||'').replace(/[（(【\[].*$/,'').trim();
  return raw||String((tr&&tr.name)||'');
}
async function openLyricPick(){
  if(state.track<0){ toast('请先播放一首歌','warn'); return; }
  const tr=currentPl().tracks[state.track];
  lrcDefaultKw=lrcKwOf(tr);
  const inp=$('lrcKw'); if(inp) inp.value=lrcDefaultKw;
  $('lyricMask').classList.add('show');
  await lrcDoSearch(lrcDefaultKw, tr);
}
async function lrcDoSearch(kw, tr){
  if(lrcSearching) return;
  const tip=$('lyricPickTip'), list=$('lyricPickList'), btn=$('lrcSearch');
  if(!tr) tr=(state.track>=0?currentPl().tracks[state.track]:null);
  const inp=$('lrcKw');
  kw=String(kw==null?((inp&&inp.value)||''):kw).trim();
  if(!kw){ toast('先输入要搜的歌名或歌手','warn'); return; }
  if(inp&&inp.value!==kw) inp.value=kw;
  lrcSearching=true; if(btn) btn.disabled=true;
  tip.textContent='正在搜索「'+kw+'」的歌词…';
  list.innerHTML='<div class="lyric-pick-row" style="cursor:default">加载中…</div>';
  const candidates=[];
  if(tr&&tr.meta&&tr.meta.lyricId&&kw===lrcKwOf(tr)) candidates.push({name:tr.name,art:tr.art||'',id:tr.meta.lyricId,mark:'当前歌曲'});
  let res=null;
  try{ res=await searchAll(kw); }catch(e){ res=null; }
  if(res&&res.list) res.list.forEach(function(g){ if(g.meta&&g.meta.lyricId) candidates.push({name:g.name,art:g.art,id:g.meta.lyricId}); });
  const seen=new Set();
  const uniq=candidates.filter(function(c){ if(seen.has(c.id)) return false; seen.add(c.id); return true; });
  lrcSearching=false; if(btn) btn.disabled=false;
  if(!uniq.length){
    tip.textContent='没搜到「'+kw+'」的候选歌词。试试：去掉 (Live)/翻唱 等后缀只留歌名，或写成「歌名 歌手」，改完再点搜索。';
    list.innerHTML='<div class="lyric-pick-row" style="cursor:default">无结果 —— 改个关键词再搜，或用「打开 .lrc 歌词文件」</div>';
    list._cand=[];
    if(inp){ try{ inp.focus(); inp.select(); }catch(e){} }
    return;
  }
  tip.textContent='「'+kw+'」共 '+uniq.length+' 个候选，点击选择：';
  list.innerHTML=uniq.map(function(c,i){
    return '<div class="lyric-pick-row" data-i="'+i+'"><span class="s-no">'+(i+1)+'</span><span class="lp-name">'+esc(c.name)+'</span><span class="lp-art">'+esc(c.art)+'</span>'+(c.mark?'<span class="s-badge">'+c.mark+'</span>':'')+'</div>';
  }).join('');
  list._cand=uniq;
}
$('lrcSearch').addEventListener('click',function(){ lrcDoSearch($('lrcKw').value); });
$('lrcKw').addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); lrcDoSearch(this.value); } });
$('lrcKwReset').addEventListener('click',function(){
  if(!lrcDefaultKw){ const tr=state.track>=0?currentPl().tracks[state.track]:null; lrcDefaultKw=lrcKwOf(tr); }
  $('lrcKw').value=lrcDefaultKw; lrcDoSearch(lrcDefaultKw);
});
$('lyricPickList').addEventListener('click',async e=>{
  const row=e.target.closest('.lyric-pick-row'); if(!row) return;
  const cand=($('lyricPickList')._cand||[])[+row.dataset.i]; if(!cand) return;
  const tr=currentPl().tracks[state.track]; if(!tr) return;
  toast('正在加载歌词…');
  /* LRCLIB 候选自带歌词文本，直接用；原接口候选仍走 gdLyric，一行未改 */
  const lrcText = cand.src==='lrclib' ? cand.lrcTxt : await gdLyric(cand.id, cand.name, cand.art);
  if(!lrcText||!lrcText.trim()){ toast('该候选无歌词','warn'); return; }
  tr.lrc=lrcText; lyricPut(lyricKey(tr),lrcText); savePrefs(); setLrc(lrcText);
  $('lyricMask').classList.remove('show');
  toast('歌词已匹配：'+cand.name);
});

