/* ================= 拖拽本地音乐 ================= */
const winampEl=document.querySelector('.winamp');
winampEl.addEventListener('dragover',e=>e.preventDefault());
winampEl.addEventListener('drop',e=>{ e.preventDefault(); const files=e.dataTransfer&&e.dataTransfer.files; if(files&&files.length) addLocalFiles(files); });

/* ---- 横屏歌词归位 ----
   v1.3.21 起横屏布局改为「左列 = 控制区 + 歌词（贴底）｜右列 = 整列播放列表」，
   歌词不再搬到右列。这里保留这段逻辑只为兼容旧结构（万一右列残留 .lyrics-land 容器，
   统一清掉，把歌词归还给左列），避免历史 DOM 残留导致歌词整块消失。 */
(function(){
  function placeLyrics(){
    const left=document.querySelector('.main > .left');
    const right=document.querySelector('.main > .right');
    if(!left||!right) return;
    const land=right.querySelector('.lyrics-land');
    if(land){
      const lyr=land.querySelector('.lyrics');
      if(lyr && lyr.parentElement!==left) left.appendChild(lyr);
      if(!land.firstChild) land.remove();
    }
    /* 兜底：歌词若因任何原因不在左列，重新挂回去（挂在 .ctl 之后，保持贴底） */
    const lyr=document.querySelector('.lyrics');
    if(lyr && lyr.parentElement!==left) left.appendChild(lyr);
  }
  const run=function(){ placeLyrics(); };
  window.addEventListener('orientationchange',function(){ setTimeout(run,160); });
  setTimeout(run,0);
})();

/* ---- 横屏播放按钮合并成一排 ----
   横屏高度紧张，「上一曲/播放/下一曲」和「收藏/定时/随机/循环」两排要占 70px。
   横屏时把后四个按钮搬进 .transport 里（靠 CSS order 排在播放键之后），
   竖屏时原样搬回 .trow2。DOM 位置换了但事件监听是绑在按钮本身上的，功能不受影响。 */
(function(){
  const mq=window.matchMedia('(orientation: landscape) and (max-height: 500px)');
  const IDS=['btnFavNow','btnSleep','btnShuffle','btnRepeat','btnRelinkLx'];
  function syncTransport(){
    const row=document.querySelector('.ctl > .trow2') || document.querySelector('.trow2');
    const trans=document.querySelector('.transport');
    if(!row||!trans) return;
    const btns=IDS.map(function(id){ return document.getElementById(id); }).filter(Boolean);
    if(!btns.length) return;
    if(mq.matches){
      btns.forEach(function(b){ if(b.parentElement!==trans) trans.appendChild(b); });
    }else{
      btns.forEach(function(b){ if(b.parentElement!==row) row.appendChild(b); });
    }
  }
  /* 顶栏精简（v1.8.22）：
     横屏时顶栏只保留「品牌 · 金玉版徽标 · 皮肤 · 用户 · 退出」，
     「打开音乐 / 在线搜索 / 排行榜 / 语言 / 帮助」搬到左列控制区顶部的工具条——
     语言选择夹在排行榜和帮助之间：左列变宽后这里正好放得下，
     顶栏第一排也终于不再挤。退出键搬到最后贴最右，位置固定好按；竖屏全部原样放回。 */
  const MOVE_IDS=['btnMusic','btnSearch','btnChart','btnRadio'];
  function syncHeader(){
    const bar=document.querySelector('.titlebar');
    const acts=document.querySelector('.titlebar .actions') || document.querySelector('.actions');
    const tools=document.getElementById('landTools');
    const exit=document.getElementById('btnExitApp');
    const help=document.getElementById('pgHelpBtn');
    const nav=document.getElementById('topNav');
    const lang=document.getElementById('langSel');
    /* 注意：不能写成 '.titlebar .skin-box' —— 被搬到工具条后就查不到了 */
    const skinBox=document.querySelector('.skin-box');
    if(!bar||!acts||!tools) return;

    if(mq.matches){
      /* 打开音乐 / 在线搜索 / 排行榜 / 电台 → 左列工具条 */
      MOVE_IDS.forEach(function(id){
        const el=document.getElementById(id);
        if(el&&el.parentElement!==tools) tools.appendChild(el);
      });
      /* 帮助键 → 工具条末位 */
      if(help&&help.parentElement!==tools) tools.appendChild(help);
      /* 语言选择键 → 排行榜与帮助之间（插在帮助前面，即排行榜后面） */
      if(lang&&lang.parentElement!==tools){
        if(help&&help.parentElement===tools) tools.insertBefore(lang, help);
        else tools.appendChild(lang);
      }
      /* 皮肤下拉 → 顶栏第一排右端：左列工具条不再放它，
         省出的 26px+ 还给歌词区；竖屏时原样放回操作组第三排。 */
      const brand=document.querySelector('.titlebar .tb-brand');
      if(skinBox&&brand&&nav&&skinBox.parentElement!==brand){
        if(nav.parentElement===brand) brand.insertBefore(skinBox, nav.nextSibling);
        else brand.appendChild(skinBox);
      }
      /* 退出键 → 顶栏最右（横屏仍在右上角） */
      if(exit&&exit.parentElement!==bar) bar.appendChild(exit);
      /* 操作组空了就藏起来，别留一条空白占位 */
      acts.style.display = acts.children.length ? '' : 'none';
    }else{
      /* 竖屏：功能键放回操作组，按原顺序：打开音乐 → 在线搜索 → 排行榜 → 皮肤 → 电台。
         退出键固定留在顶栏右上角（top-nav 内），不参与搬运。
         这里必须先取一次元素（skinBox 可能已被搬到工具条，再查询就查不到了）。 */
      var m=document.getElementById('btnMusic'), s2=document.getElementById('btnSearch'), c3=document.getElementById('btnChart'), r4=document.getElementById('btnRadio');
      if(m&&m.parentElement!==acts) acts.appendChild(m);
      if(s2&&s2.parentElement!==acts) acts.appendChild(s2);
      if(c3&&c3.parentElement!==acts) acts.appendChild(c3);
      if(skinBox&&skinBox.parentElement!==acts) acts.appendChild(skinBox);
      if(r4&&r4.parentElement!==acts) acts.appendChild(r4);
      /* 退出键 → 顶栏右上角 top-nav（帮助右边），竖屏也保持在那里 */
      if(exit&&nav&&exit.parentElement!==nav) nav.appendChild(exit);
      /* 语言选择键先回顶栏首位，帮助键再跟到它右边（退出键之后重建顺序） */
      if(lang&&nav&&lang.parentElement!==nav) nav.insertBefore(lang, nav.firstChild);
      if(help&&nav&&help.parentElement!==nav) nav.insertBefore(help, exit);
      acts.style.display='';
    }
  }
  function syncAll(){ syncTransport(); syncHeader(); }
  if(mq.addEventListener) mq.addEventListener('change',syncAll);
  else if(mq.addListener) mq.addListener(syncAll);
  window.addEventListener('orientationchange', function(){ setTimeout(syncAll,140); });
  window.addEventListener('resize', syncAll, {passive:true});   /* 兜底：部分 WebView 不派发 mq change */
  setTimeout(syncAll,0);
})();

/* ---- 横屏视口高度兜底 ----
   安卓 WebView 里 100% / 100vh 取的是「布局视口」，当状态栏或导航栏占位时，
   它比实际可见区域高，导致底部按钮被切掉。这里把 window.innerHeight（真正可见高度）
   写到 --vh100，横屏样式用它撑满，系统栏怎么变都不会切。
   同时暴露 --vbar：可见高度与布局视口的高度差，用来给 body 补底部内边距。 */
(function(){
  const root=document.documentElement;
  function syncVH(){
    const h=window.innerHeight;
    if(!h||h<120) return;                       /* 键盘弹出/首帧异常时忽略 */
    root.style.setProperty('--vh100', h+'px');
    const gap=Math.max(0, (window.outerHeight||h) - h);
    root.style.setProperty('--vbar', Math.min(gap,80)+'px');
  }
  syncVH();
  window.addEventListener('resize', syncVH, {passive:true});
  window.addEventListener('orientationchange', function(){ setTimeout(syncVH,60); setTimeout(syncVH,320); });
  if(window.visualViewport){
    window.visualViewport.addEventListener('resize', syncVH, {passive:true});
    window.visualViewport.addEventListener('scroll', syncVH, {passive:true});
  }
})();

/* ---- 运行环境识别：APP 内全屏，顶部留白收窄 ----
   APP（Capacitor）里窗口是全屏的，没有系统状态栏占位，原来的 52px 顶留白会显得空。
   浏览器里打开时保留原留白。判断依据：Capacitor 注入的全局对象或自定义协议。 */
(function(){
  var isApp = false;
  try{
    isApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  }catch(e){}
  if(!isApp){ isApp = /^https?:\/\/localhost(:\d+)?$/.test(location.origin) && /Android/i.test(navigator.userAgent) && !!window.Capacitor; }
  /* APP 内窗口铺满整屏，顶部只需一点呼吸感，状态栏高度由 --safe-top 负责 */
  if(isApp){
    /* APP 内竖屏窗口从状态栏下沿开始，不需要额外大留白，留 2px 防止描边贴死 */
    document.documentElement.style.setProperty('--top-pad','2px');
    document.documentElement.style.setProperty('--top-pad-sm','2px');
  }
})();

/* ---- 安全区（打孔屏/刘海屏）兜底 ----
   问题：竖屏全屏后，顶部/侧边挖孔会压住内容。CSS 的 env(safe-area-inset-*) 在部分
   安卓 WebView 上恒为 0（系统没上报 displayCutout），只靠 CSS 不可靠。
   做法：
     1. 先读 CSS env() 的值（iOS/WKWebView、较新 Chrome 能正确给出）；
     2. 若读到 0，用 JS 探测真实挖孔：借助 screen.orientation/窗口尺寸差推算
        顶部被系统占用的大致高度，并给一个最小安全边距；
     3. 结果写进 --safe-top/--safe-right/--safe-bottom/--safe-left，
        body 的 padding 与横屏布局都读这四个变量，一处生效全局跟随。 */
(function(){
  const root=document.documentElement;
  const cs=getComputedStyle(root);
  function envPx(name){
    const v=parseFloat((cs.getPropertyValue(name)||'').trim());
    return isFinite(v)&&v>0 ? v : 0;
  }
  function syncSafe(){
    let top=envPx('--e-top'), right=envPx('--e-right'),
        bottom=envPx('--e-bottom'), left=envPx('--e-left');

    /* JS 兜底：横竖屏切换后再读一次，部分 WebView 首帧给 0、旋转后才正确 */
    if(!top && !left && !right && !bottom){
      const so=screen.orientation||{};
      const isLand = (so.type||'').indexOf('landscape')===0 || window.innerWidth>window.innerHeight;
      /* 屏幕物理尺寸与可用窗口的差，等于系统栏 + 挖孔总占用 */
      const sw=screen.width||0, sh=screen.height||0;
      const dw=Math.max(0, sw-window.innerWidth), dh=Math.max(0, sh-window.innerHeight);
      if(isLand){
        /* 横屏：挖孔一般在左/右侧，系统栏吃掉的是短边宽度 */
        left = dw>0 ? Math.min(dw, 48) : 0;
        right = dw>0 ? Math.min(dw, 48) : 0;
      }else{
        /* 竖屏：不要再额外加顶边距。
           原生层竖屏没有开启全屏，状态栏本来就在窗口之外占位，
           WebView 的视口从状态栏下沿开始 —— 这里再补一个 24px 就会多出一条空白
           （用户看到的「顶部约 8mm 空白」就是这么来的）。
           只有系统真的上报了挖孔（env() 有值）才用那个值。 */
        top = 0;
        bottom = 0;
      }
    }
    root.style.setProperty('--safe-top', Math.round(top)+'px');
    root.style.setProperty('--safe-right', Math.round(right)+'px');
    root.style.setProperty('--safe-bottom', Math.round(bottom)+'px');
    root.style.setProperty('--safe-left', Math.round(left)+'px');
    root.classList.toggle('has-notch', (top+left+right+bottom)>0);
  }
  syncSafe();
  window.addEventListener('resize', syncSafe, {passive:true});
  window.addEventListener('orientationchange', function(){ setTimeout(syncSafe,80); setTimeout(syncSafe,360); });
  if(window.visualViewport) window.visualViewport.addEventListener('resize', syncSafe, {passive:true});
})();

