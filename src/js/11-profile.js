/* ================= 缓存管理（用户资料页） ================= */
function renderCacheUI(){
  const used=$('cacheUsed'), bar=$('cacheBar'), lim=$('cacheLimit'), sel=$('cacheLimitSel');
  if(!used) return;
  const st=diskStat();
  const limBytes=st.limit;
  if(sel) sel.value=String(Math.round(limBytes/1024/1024));
  if(lim) lim.textContent=fmtSize(limBytes);
  if(!st.ok){
    used.textContent='不可用';
    if(bar) bar.style.width='0%';
    used.title='浏览器不支持本地存储或被隐私模式限制';
    const w0=$('cacheWarn'); if(w0) w0.style.display='none';
    return;
  }
  if(!st.count){ used.textContent=_L('暂无缓存'); }
  else{ used.textContent=fmtSize(st.bytes)+' · '+st.count+' '+_L('首'); }
  /* 没缓存就不必提醒卸载风险，留着只是噪音 */
  const cw=$('cacheWarn'); if(cw) cw.style.display=(st.count>0)?'':'none';
  const pct=limBytes>0?Math.min(100,Math.round(st.bytes/limBytes*100)):0;
  if(bar) bar.style.width=pct+'%';
}
async function refreshCacheUIAsync(){
  /* 首次打开资料页时真实统计一次：meta 可能因异常退出而落后 */
  try{
    await diskOpen();
    if(diskDb){
      const os=diskTx('readonly');
      if(os){
        const all=await new Promise(function(res){
          let req; try{ req=os.getAll(); }catch(e){ res(null); return; }
          req.onsuccess=function(){ res(req.result||[]); }; req.onerror=function(){ res(null); };
        });
        if(all){
          let b=0; for(const r of all) b+=(r&&r.b&&r.b.size)||0;
          diskBytes=b; diskCount=all.length; diskSaveMeta();
        }
      }
    }
  }catch(e){}
  renderCacheUI();
}
(function bindCacheUI(){
  const clear=$('btnCacheClear'), sel=$('cacheLimitSel');
  window.__wmAfterLang=function(){ try{ renderCacheUI(); }catch(e){} };
  if(sel) sel.addEventListener('change',function(){
    try{ localStorage.setItem('winamper_cache_mb',sel.value); }catch(e){}
    renderCacheUI();
    toast(_L('缓存上限已设为 ')+fmtSize(diskLimitBytes()));
    /* 立刻把多余的清掉，别等到下次写入 */
    (async function(){ while(diskStat().bytes>diskLimitBytes()){ if(!await diskEvictOldest()) break; } renderCacheUI(); })();
  });
  if(clear) clear.addEventListener('click',async function(){
    const st=diskStat();
    if(!st.count){ toast(_L('当前没有缓存'),'warn'); return; }
    if(!confirm(_L('清空所有已缓存的音频（')+fmtSize(st.bytes)+' · '+st.count+' '+_L('首')+_L('）？\n歌单、用户和设置不受影响，只是下次听歌会重新走网络。'))) return;
    clear.disabled=true;
    const ok=await diskClear();
    clear.disabled=false;
    renderCacheUI();
    toast(ok?_L('缓存已清空'):_L('清空失败，请稍后再试'), ok?'ok':'err');
  });
})();

/* 蓝牙开关（v1.7.0）：仅原生端显示；网页版整块隐藏 */
(function bindBtUI(){
  const box=$('btBox'), pc=$('btPauseChk'), rc=$('btResumeChk');
  if(!box||!pc||!rc) return;
  const native=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  if(!native) return;                  /* 网页版没有蓝牙路由判断，不显示，避免误导 */
  box.style.display='';
  pc.checked=btOpt.pause; rc.checked=btOpt.resume;
  pc.addEventListener('change',function(){ btOpt.pause=pc.checked; btSaveOpt(); if(!btOpt.pause) __btAutoPaused=false; });
  rc.addEventListener('change',function(){ btOpt.resume=rc.checked; btSaveOpt(); });
})();

/* ================= 用户头像 + 下载播放器 ================= */
function refreshUserUI(){
  try{ const n=$('dataNameTip'); if(n) n.textContent='当前备份文件名：'+dataBackupName(); }catch(e){}
  try{
    var un=$('unameBtn'); if(un) un.textContent=store.current;
    var av=curProf() && curProf().avatar || '';
    var ua=$('uAvatar');
    if(ua){ if(av){ ua.src=av; ua.classList.add('show'); } else { ua.classList.remove('show'); ua.removeAttribute('src'); } }
    var img=$('avatarImg'), ph=$('avatarPh');
    if(img){ if(av){ img.src=av; img.classList.add('show'); if(ph) ph.style.display='none'; } else { img.classList.remove('show'); img.removeAttribute('src'); if(ph) ph.style.display=''; } }
  }catch(e){}
}
function cropAvatarToCircle(dataUrl, cb){
  var im=new Image();
  im.onload=function(){
    var side=Math.min(im.naturalWidth, im.naturalHeight);
    var sx=(im.naturalWidth-side)/2, sy=(im.naturalHeight-side)/2;
    var out=160, cv=document.createElement('canvas'); cv.width=out; cv.height=out;
    var ctx=cv.getContext('2d');
    ctx.drawImage(im, sx, sy, side, side, 0, 0, out, out);
    var canvas2=document.createElement('canvas'); canvas2.width=out; canvas2.height=out;
    var c2=canvas2.getContext('2d');
    c2.save(); c2.beginPath(); c2.arc(out/2,out/2,out/2,0,Math.PI*2); c2.closePath(); c2.clip();
    c2.drawImage(cv,0,0); c2.restore();
    cb(canvas2.toDataURL('image/jpeg',0.82));
  };
  im.onerror=function(){ toast('图片读取失败','err'); };
  im.src=dataUrl;
}
$('avatarPick').addEventListener('click',function(){ $('fileAvatar').click(); });
$('btnChooseAvatar').addEventListener('click',function(){ $('fileAvatar').click(); });
$('fileAvatar').addEventListener('change',function(e){
  var f=e.target.files && e.target.files[0]; if(!f) return;
  var r=new FileReader();
  r.onload=function(){ cropOpen(r.result); };
  r.onerror=function(){ toast('图片读取失败','err'); };
  r.readAsDataURL(f); e.target.value='';
});

/* ---------- 头像裁剪弹窗：可拖动位置 + 滚轮/双指/滑杆缩放 ---------- */
var cropState=null;
function cropClamp(){
  var st=cropState; if(!st) return;
  var S=st.size;
  var dw=st.nw*st.base*st.scale, dh=st.nh*st.base*st.scale;
  st.tx=Math.min(0, Math.max(S-dw, st.tx));
  st.ty=Math.min(0, Math.max(S-dh, st.ty));
  st.img.style.width=dw+'px'; st.img.style.height=dh+'px';
  st.img.style.transform='translate('+st.tx.toFixed(2)+'px,'+st.ty.toFixed(2)+'px)';
  var z=$('cropZoom'); if(z && document.activeElement!==z) z.value=Math.round(st.scale*100);
}
function cropOpen(dataUrl){
  var stage=$('cropStage'), img=$('cropImg');
  if(!stage||!img){ cropAvatarToCircle(dataUrl, function(u){ curProf().avatar=u; saveStore(); refreshUserUI(); toast('头像已更新'); }); return; }
  var im=new Image();
  im.onload=function(){
    var S=stage.clientWidth || 260;
    cropState={ im:im, src:dataUrl, nw:im.naturalWidth||S, nh:im.naturalHeight||S, size:S,
      base:S/Math.max(1,Math.min(im.naturalWidth||S, im.naturalHeight||S)), scale:1, tx:0, ty:0, stage:stage, img:img };
    img.src=dataUrl;
    var dw=cropState.nw*cropState.base, dh=cropState.nh*cropState.base;
    cropState.tx=(S-dw)/2; cropState.ty=(S-dh)/2;
    cropClamp();
    $('cropMask').classList.add('show');
  };
  im.onerror=function(){ toast('图片读取失败','err'); };
  im.src=dataUrl;
}
function cropClose(){ var m=$('cropMask'); if(m) m.classList.remove('show'); cropState=null; }
function cropConfirm(){
  var st=cropState; if(!st){ cropClose(); return; }
  var OUT=320, cv=document.createElement('canvas'); cv.width=OUT; cv.height=OUT;
  try{
    var k=st.base*st.scale, S=st.size;
    var sx=-st.tx/k, sy=-st.ty/k, ss=S/k;
    var c=cv.getContext('2d');
    c.save(); c.beginPath(); c.arc(OUT/2,OUT/2,OUT/2,0,Math.PI*2); c.closePath(); c.clip();
    c.drawImage(st.im, sx, sy, ss, ss, 0, 0, OUT, OUT); c.restore();
    curProf().avatar=cv.toDataURL('image/jpeg',0.85); saveStore(); refreshUserUI(); toast('头像已更新');
  }catch(e){
    cropAvatarToCircle(st.src, function(u){ curProf().avatar=u; saveStore(); refreshUserUI(); toast('已按默认方式取中间方形','warn'); });
  }
  cropClose();
}
function cropZoomBy(pt, factor){
  var st=cropState; if(!st) return;
  var old=st.scale, next=clamp(old*factor,1,4);
  if(next===old) return;
  st.scale=next;
  if(pt){
    var r=st.stage.getBoundingClientRect();
    var px=pt.x-r.left, py=pt.y-r.top;
    st.tx=px-(px-st.tx)*(next/old);
    st.ty=py-(py-st.ty)*(next/old);
  }
  cropClamp();
}
(function(){
  var stage=$('cropStage'); if(!stage) return;
  var ptrs={}, lastDist=0;
  function dist(){ var k=Object.keys(ptrs); if(k.length<2) return 0;
    var a=ptrs[k[0]], b=ptrs[k[1]]; return Math.sqrt((a.x-b.x)*(a.x-b.x)+(a.y-b.y)*(a.y-b.y)); }
  stage.addEventListener('pointerdown',function(e){
    if(!cropState) return;
    ptrs[e.pointerId]={x:e.clientX,y:e.clientY};
    try{ stage.setPointerCapture(e.pointerId); }catch(_){}
    stage.classList.add('dragging'); lastDist=dist(); e.preventDefault();
  });
  stage.addEventListener('pointermove',function(e){
    if(!cropState || !ptrs[e.pointerId]) return;
    var p=ptrs[e.pointerId], dx=e.clientX-p.x, dy=e.clientY-p.y;
    ptrs[e.pointerId]={x:e.clientX,y:e.clientY};
    if(Object.keys(ptrs).length>=2){
      var d=dist(); if(lastDist>0 && d>0) cropZoomBy(null, d/lastDist);
      lastDist=d;
    } else {
      cropState.tx+=dx; cropState.ty+=dy; cropClamp();
    }
    e.preventDefault();
  });
  function up(e){ delete ptrs[e.pointerId]; lastDist=0;
    if(!Object.keys(ptrs).length) stage.classList.remove('dragging'); }
  stage.addEventListener('pointerup',up);
  stage.addEventListener('pointercancel',up);
  stage.addEventListener('lostpointercapture',up);
  stage.addEventListener('wheel',function(e){
    if(!cropState) return; e.preventDefault();
    cropZoomBy({x:e.clientX,y:e.clientY}, e.deltaY<0?1.12:1/1.12);
  },{passive:false});
  stage.addEventListener('contextmenu',function(e){ if(cropState) e.preventDefault(); });
  var z=$('cropZoom');
  if(z) z.addEventListener('input',function(){ if(cropState){ cropState.scale=clamp(+z.value/100,1,4); cropClamp(); } });
})();
if($('btnCropOk')) $('btnCropOk').addEventListener('click',cropConfirm);
if($('btnCropCancel')) $('btnCropCancel').addEventListener('click',cropClose);
if($('btnCropClose')) $('btnCropClose').addEventListener('click',cropClose);
(function(){ var m=$('cropMask'); if(m) m.addEventListener('click',function(e){ if(e.target===m) cropClose(); }); })();
document.addEventListener('keydown',function(e){ if(e.key==='Escape'){ var m=$('cropMask'); if(m&&m.classList.contains('show')) cropClose(); } });
$('btnRemoveAvatar').addEventListener('click',function(){
  curProf().avatar=''; saveStore(); refreshUserUI(); toast('已移除头像');
});
function applyProfile(){
  const p=curProf();
  applying=true;                             /* 先读后写：整段套用完再统一保存 */
  try{
  state.pl=clamp(p.lastPl||0,0,Math.max(0,plists().length-1));
  state.track=-1; state.playing=false; audio.pause(); audioO.pause(); setActive(audio); setIcon(false);
  setSkin(p.skin||'classic');
  state.vol=clamp(p.vol==null?1:p.vol,0,1); applyVolume(true);
  state.shuffle=!!p.shuffle; state.repeat=p.repeat||0;
  refreshShuffle(); refreshRepeat();
  state.fx=p.fx||'flat'; state.fxOn=p.fxOn!==false; state.eqCustom=Array.isArray(p.eqCustom)?p.eqCustom.slice():null; state.preamp=+p.preamp||0; $('fxSel').value=state.fx; refreshFxOff();
  state.quality=p.quality||'auto'; if($('qualitySel')) $('qualitySel').value=state.quality;
  plExpand=!!p.plExpand; lrcExpand=!!p.lrcExpand;
  setSpMode(p.spMode||'neon');
  renderPlSwitch(); renderPl(); renderLrc(); updateDisplay();
    refreshUserUI(); refreshRenameName();
  }finally{ applying=false; }
  savePrefs();
}

/* ================= 修改昵称（行内编辑） ================= */
function refreshRenameName(){ var t=$('nickText'); if(t) t.textContent=store.current; showNickView(); }
function showNickView(){
  var t=$('nickText'),e=$('btnNickEdit'),i=$('nickInput'),ok=$('btnNickSave'),ca=$('btnNickCancel');
  if(!t) return; t.style.display=''; if(e)e.style.display='';
  if(i)i.style.display='none'; if(ok)ok.style.display='none'; if(ca)ca.style.display='none';
}
function showNickEdit(){
  var t=$('nickText'),e=$('btnNickEdit'),i=$('nickInput'),ok=$('btnNickSave'),ca=$('btnNickCancel');
  if(!i) return; t.style.display='none'; if(e)e.style.display='none';
  i.value=store.current; i.style.display=''; if(ok)ok.style.display=''; if(ca)ca.style.display='';
  try{ i.focus(); i.select(); }catch(_){}
}
function doRename(){
  var i=$('nickInput'); if(!i) return;
  var old=store.current; var nn=(i.value||'').trim();
  if(!nn){ toast('昵称不能为空，已保留原名','warn'); i.value=old; return; }
  if(nn===old){ showNickView(); return; }
  if(store.profiles[nn]){ toast('该昵称已存在','warn'); return; }
  store.profiles[nn]=store.profiles[old]; delete store.profiles[old]; store.current=nn;
  saveStore(); renderProfileSel(); refreshUserUI(); refreshRenameName();
  toast('已将昵称改为：'+nn);
}
function bindNickBtn(id,fn){ var b=$(id); if(!b) return; b.addEventListener('mousedown',function(e){ e.preventDefault(); }); b.addEventListener('click',fn); }
bindNickBtn('btnNickEdit',showNickEdit);
bindNickBtn('btnNickSave',doRename);
bindNickBtn('btnNickCancel',showNickView);
if($('nickInput')) $('nickInput').addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); doRename(); } else if(e.key==='Escape'){ e.preventDefault(); showNickView(); } });
if($('nickInput')) $('nickInput').addEventListener('blur',function(){ doRename(); });
if($('nickText')) $('nickText').addEventListener('dblclick', function(){ showNickEdit(); });
function resetToDefaultNick(){
  var old=store.current;
  if(old==='访客'){ toast('当前已是默认昵称'); return; }
  if(store.profiles['访客']){ toast('已存在名为「访客」的用户，无法重置','warn'); return; }
  store.profiles['访客']=store.profiles[old]; delete store.profiles[old]; store.current='访客';
  saveStore(); renderProfileSel(); refreshUserUI(); refreshRenameName(); toast('已重置为默认昵称：访客');
}
bindNickBtn('btnNickReset',resetToDefaultNick);

/* ================= 右上角全屏 / 帮助 ================= */
function isFullscreen(){ return !!(document.fullscreenElement||document.webkitFullscreenElement||document.mozFullScreenElement||document.msFullscreenElement); }
function syncFsBtn(){ var b=$('pgFsBtn'); if(!b) return; b.textContent=isFullscreen()?'退出':'全屏'; }
function toggleFullscreen(){
  if(isFullscreen()){
    var x=document.exitFullscreen||document.webkitExitFullscreen||document.mozCancelFullScreen||document.msExitFullscreen;
    if(x){ try{ x.call(document); }catch(e){} }
  } else {
    var el=document.documentElement;
    var r=el.requestFullscreen||el.webkitRequestFullscreen||el.mozRequestFullScreen||el.msRequestFullscreen;
    if(!r){ toast('当前浏览器不支持全屏，可尝试按 F11','warn'); return; }
    var pr=r.call(el); if(pr&&pr.catch){ pr.catch(function(){ toast('全屏被浏览器拦截，请尝试按 F11','warn'); }); }
  }
}
['fullscreenchange','webkitfullscreenchange','mozfullscreenchange','MSFullscreenChange'].forEach(function(ev){ document.addEventListener(ev,syncFsBtn); });
if($('pgHelpBtn')) $('pgHelpBtn').addEventListener('click',function(){
  var hm=$('helpMask'); hm.classList.add('show'); refreshFbLinks();
  /* 每次打开都回到顶部：更新按钮在最上面，不能因为上次滚到底部就又得找一遍 */
  try{ var hb=hm.querySelector('.modal'); if(hb) hb.scrollTop=0; }catch(e){}
  /* 检查更新按钮带上当前版本号；点了就打开版本弹窗并自动检查，
     APK 内会走应用内下载 + 系统安装器，不需要跳浏览器。 */
  var cu=$('btnHelpCheckUpd');
  if(cu){
    var isEn=(typeof window.__wmLang==='function')&&window.__wmLang()==='en';
    cu.textContent=isEn?('Check Updates (now v'+APP_VER+')'):('检查更新（当前 v'+APP_VER+'）');
    cu.onclick=function(){ $('helpMask').classList.remove('show'); openVerDlg(); checkUpdateManual(); };
  }
});
/* 反馈链接：指向 Gitee Issues 列表（Gitee 的 /issues/new 需登录且不支持 URL 预填参数，
   故统一跳列表页；设备与版本信息仍拼在 URL 上，方便手动粘贴到留言里） */
function refreshFbLinks(){
  var a=$('fbIssue'); if(!a) return;
  var isEn=(typeof window.__wmLang==='function')?window.__wmLang()==='en':false;
  try{ var l=localStorage.getItem('winamper_lang'); if(l) isEn=(l==='en'); }catch(e){}
  var v='';
  try{ v=(document.querySelector('.ver-badge')||{}).textContent||''; v=v.replace(/^v\s*/,''); }catch(e){}
  var ua=navigator.userAgent||'';
  if(isEn){
    var body='### What happened\n\n\n### What did you expect\n\n\n### Steps to reproduce\n1. \n2. \n\n### Environment\n- Player version: v'+v+'\n- Platform: '+(/Android/i.test(ua)?'Android':(/iPhone|iPad/i.test(ua)?'iOS':(/Mac/i.test(ua)?'macOS':(/Win/i.test(ua)?'Windows':'Other'))))+(/WinamperApp|Capacitor/i.test(ua)?' (APK)':' (Web)')+'\n- Browser: '+navigator.userAgent.replace(/\s+/g,' ').slice(0,120)+'\n';
    a.href='https://gitee.com/siwey/winamper-player/issues';
  }else{
    var body2='### 问题描述\n\n\n### 期望的效果\n\n\n### 复现步骤\n1. \n2. \n\n### 运行环境\n- 播放器版本：v'+v+'\n- 平台：'+(/Android/i.test(ua)?'Android':(/iPhone|iPad/i.test(ua)?'iOS':(/Mac/i.test(ua)?'macOS':(/Win/i.test(ua)?'Windows':'其他'))))+(/WinamperApp|Capacitor/i.test(ua)?'（APK 版）':'（网页版）')+'\n- 浏览器：'+navigator.userAgent.replace(/\s+/g,' ').slice(0,120)+'\n';
    a.href='https://gitee.com/siwey/winamper-player/issues';
  }
}
if(document.getElementById('helpMask')) refreshFbLinks();
if($('btnCheckUpd')) $('btnCheckUpd').addEventListener('click',function(){ checkUpdateManual(); });
/* 更新通道切换：切完立刻查一次，用户马上能看到这条通道有没有新版本 */
if($('verChSeg')) $('verChSeg').addEventListener('click',function(e){
  const b=e.target.closest?e.target.closest('button[data-ch]'):null;
  if(!b) return;
  const ch=b.getAttribute('data-ch')==='beta'?'beta':'stable';
  if(ch===updChannel()) return;
  setUpdChannel(ch);
  updInfo=null;
  toast(ch==='beta'?'已切到测试版通道（更新更早，可能不稳定）':'已切到正式版通道（更稳定）');
  setTimeout(function(){ checkUpdateManual(); }, 150);
});
paintUpdChannel();
/* 复制下载链接：给老浏览器打不开下载页、或想手动传给别的设备时用 */
if($('btnCopyLink')) $('btnCopyLink').addEventListener('click',function(){
  var isEn=(typeof window.__wmLang==='function')&&window.__wmLang()==='en';
  var v=(updInfo&&updInfo.version)?updInfo.version:APP_VER;
  var url='https://gitee.com/siwey/winamper-player/releases/download/v'+v+'/winamper-gold-v'+v+'.apk';
  var ok=function(){ toast(isEn?'Download link copied':'下载链接已复制，粘贴到浏览器地址栏即可下载','ok'); };
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(url).then(ok).catch(function(){ window.prompt('复制下面这条链接：',url); });
  }else{ window.prompt('复制下面这条链接：',url); }
});
if($('btnCloseHelp')) $('btnCloseHelp').addEventListener('click',function(){ $('helpMask').classList.remove('show'); });
(function(){ var hm=$('helpMask'); if(hm) hm.addEventListener('click',function(e){ if(e.target===hm) hm.classList.remove('show'); }); })();
document.addEventListener('keydown',function(e){
  if(e.key!=='Escape') return;
  var mx=$('maxMask'); if(mx&&mx.classList.contains('show')){ closeMax(); return; }
  var a=$('askMask'); if(a&&a.classList.contains('show')){ askClose(); return; }
  var hm=$('helpMask'); if(hm&&hm.classList.contains('show')) hm.classList.remove('show');
  var cm=$('chartMask'); if(cm&&cm.classList.contains('show')) cm.classList.remove('show');
});

/* 数据备份：整个流程包在 try/catch 里，任何一步失败都会给出明确提示，不再"点了没反应" */
/* 资料页的「选择文件夹」入口已下线（安卓 WebView 不支持 showDirectoryPicker，点了没反应）。
   导出/导入歌单会自动走系统另存为与文件选择器，底层 fsDir 相关能力保留以兼容桌面浏览器。 */
function fsDirSupported(){ return fsCanDir()&&!!window.showDirectoryPicker; }
function updateFsUi(){
  const name=$('dataNameTip');
  if(name) name.textContent='当前备份文件名：'+dataBackupName();
}
function applyImportData(text, fname){
  try{
    const p=JSON.parse(text);
    if(!p||!p.profiles) throw 0;
    for(const k in p.profiles){
      p.profiles[k].plists=(p.profiles[k].plists||[]).map(pl=>{
        const o={name:pl.name,tracks:hydrateTracks(pl.tracks)};
        if(pl.isRadio) o.isRadio=true;
        return o;
      });
    }
    const had=Object.keys(store.profiles||{});
    store=p; ensureProfiles(); saveStore(); applyProfile(); renderPl(); renderProfileSel(); refreshUserUI();
    const added=Object.keys(p.profiles).filter(n=>had.indexOf(n)<0);
    toast('已导入'+(fname?('「'+fname+'」'):'')+'：'+Object.keys(p.profiles).length+' 个用户'+(added.length?('，新增 '+added.join('、')):''));
  }catch(err){ toast('导入失败：文件格式不对'+(fname?('（'+fname+'）'):''),'err'); }
}

/* ================= 退出按钮 ================= */
$('btnExitApp').addEventListener('click',async ()=>{
  flushSave();                                  /* 退出前把所有待写数据落盘 */
  try{ if(__nmPlugin){ __nmMeta=''; await __nmPlugin.stop(); } }catch(e){}   /* 收起锁屏媒体通知 */
  try{
    const cap=window.Capacitor;
    if(cap&&cap.isNativePlatform&&cap.isNativePlatform()&&cap.Plugins&&cap.Plugins.App){
      await cap.Plugins.App.exitApp();          /* 原生：直接退出 App */
      return;
    }
  }catch(e){}
  try{ window.close(); }catch(e){}              /* 网页：尝试关闭窗口 */
  toast('数据已保存，可以直接关闭了','ok');
});


/* ================= 整机数据备份 / 恢复（v1.9.33） =================
   换手机、卸载重装、清应用数据前先导出；备份是普通 JSON 文件，
   APK 走系统「保存/分享」面板，网页与桌面版走浏览器下载。
   包含 localStorage 里全部用户数据（歌单、收藏、最近播放、设置、自定义源）。 */
function backupCollect(){
  const o={};
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(!k||k==='__ls_test__') continue;
      o[k]=localStorage.getItem(k);
    }
  }catch(e){}
  return {app:'winamper-gold',type:'winamper-backup',ver:(typeof APP_VER!=='undefined'?APP_VER:''),at:new Date().toISOString(),local:o};
}
function backupStamp(){
  const d=new Date(), p=function(n){ return String(n).padStart(2,'0'); };
  return ''+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes());
}
async function backupExport(){
  let json;
  try{ json=JSON.stringify(backupCollect()); }catch(e){ toast('导出失败：数据读取异常','err'); return; }
  const name='WINAMPER用户数据-'+backupStamp()+'.json';
  const cap=window.Capacitor;
  try{
    if(cap&&cap.isNativePlatform&&cap.isNativePlatform()&&cap.Plugins&&cap.Plugins.Filesystem){
      const FS=cap.Plugins.Filesystem;
      const dir=(FS.Directory&&FS.Directory.Cache)||'CACHE';
      const enc=(FS.Encoding&&FS.Encoding.UTF8)||'utf8';
      await FS.writeFile({path:name,data:json,directory:dir,encoding:enc});
      if(cap.Plugins.Share){
        const u=await FS.getUri({path:name,directory:dir});
        await cap.Plugins.Share.share({title:'WINAMPER 用户数据备份',text:'备份文件：'+name,url:(u&&u.uri)||'',dialogTitle:'保存或发送备份文件'});
        toast('备份已生成，请在系统面板里保存到文件或网盘','ok');
        return;
      }
      toast('备份已生成：'+name,'ok');
      return;
    }
  }catch(e){}
  try{
    const blob=new Blob([json],{type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob); a.download=name;
    document.body.appendChild(a); a.click();
    setTimeout(function(){ try{ URL.revokeObjectURL(a.href); a.remove(); }catch(e){} }, 1500);
    toast('备份文件已开始下载：'+name,'ok');
  }catch(e){
    try{
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(json).then(function(){ toast('当前环境不能下载，已把备份内容复制到剪贴板','ok'); });
        return;
      }
    }catch(e2){}
    toast('导出失败：当前环境不支持下载或剪贴板','err');
  }
}
function backupApply(text){
  let p;
  try{ p=JSON.parse(text); }catch(e){ toast('导入失败：备份文件不是有效的 JSON','err'); return false; }
  if(!p||p.type!=='winamper-backup'||!p.local||typeof p.local!=='object'){ toast('导入失败：这不是 WINAMPER 的备份文件','err'); return false; }
  const keys=Object.keys(p.local);
  if(!keys.length){ toast('导入失败：备份里没有任何用户数据','err'); return false; }
  try{
    let lang=null; try{ lang=localStorage.getItem('winamper_lang'); }catch(e){}
    localStorage.clear();
    keys.forEach(function(k){ try{ localStorage.setItem(k,String(p.local[k])); }catch(e){} });
    if(lang!=null&&!(('winamper_lang') in p.local)){ try{ localStorage.setItem('winamper_lang',lang); }catch(e){} }
  }catch(e){ toast('导入失败：写入本机存储出错','err'); return false; }
  return true;
}
(function(){
  const b=$('btnDataBackup'), r=$('btnDataRestore'), f=$('dataRestoreFile');
  if(b) b.addEventListener('click',function(){ backupExport(); });
  if(r&&f) r.addEventListener('click',function(){ f.value=''; f.click(); });
  if(f) f.addEventListener('change',function(){
    const file=f.files&&f.files[0]; if(!file) return;
    const rd=new FileReader();
    rd.onload=function(){
      const text=String(rd.result||'');
      let p; try{ p=JSON.parse(text); }catch(e){ toast('导入失败：备份文件不是有效的 JSON','err'); return; }
      if(!p||p.type!=='winamper-backup'||!p.local||typeof p.local!=='object'){ toast('导入失败：这不是 WINAMPER 的备份文件','err'); return; }
      const n=Object.keys(p.local).length;
      askConfirm('恢复数据备份？',['将覆盖当前所有用户（共 '+n+' 项数据）：歌单、收藏、设置、自定义音源','恢复完成后播放器会自动刷新，正在播放的歌曲会停止'],'恢复并刷新',function(){
        if(backupApply(text)){ toast('已恢复，正在刷新…','ok'); setTimeout(function(){ try{ location.reload(); }catch(e){} }, 450); }
      });
    };
    rd.onerror=function(){ toast('读取备份文件失败','err'); };
    rd.readAsText(file,'utf-8');
  });
})();
