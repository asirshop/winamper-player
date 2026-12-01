/* ================= 初始化 ================= */
LS_OK=lsAvailable();
loadSources(); renderSrcState(); renderSubMeta();
/* v1.9.23：恢复上次装载的 lx 音源脚本到沙箱（异步，不阻塞首屏）；失败则退回后端地址兜底 */
try{ renderLxState(); if(typeof lxLoadSaved==='function') lxLoadSaved().then(function(m){ syncLxIntoPool(); renderLxState(); renderSrcState();
  /* v1.9.28：启动恢复 lx 源后实测有效性，回填「可用/失效」到状态框与源列表 */
  if(typeof probeLxAlive==='function'&&srcById(LX_SRC_ID)) probeLxAlive();
}); }catch(e){}
/* 启动后稍等再静默检查订阅更新：先让界面可交互，不抢首屏 */
setTimeout(function(){ try{ checkSubUpdate({silent:true}); }catch(e){} }, 4000);
loadFsDir().then(function(){ updateFsUi(); });
loadStore();
migrateLyrics();                       /* v1.8.14：把 localStorage 里的存量歌词搬进 IndexedDB，搬完即瘦身 */
refreshUserUI();                       /* 启动即刷新面板上的用户名与头像（此前只在档案操作后刷新，重启后一直显示静态的「访客」） */
const prof=curProf();
state.pl=clamp(prof.lastPl||0,0,Math.max(0,plists().length-1));   /* 先定好歌单位置，后面任何一次保存才不会把它写回 0 */
skin=prof.skin||'classic'; document.body.dataset.skin=skin; $('skinSel').value=skin;
state.vol=clamp(prof.vol==null?1:prof.vol,0,1); applyVolume(true);
state.shuffle=!!prof.shuffle; state.repeat=prof.repeat||0;
refreshShuffle(); refreshRepeat(true);
state.fx=prof.fx||'flat'; state.fxOn=prof.fxOn!==false; state.eqCustom=Array.isArray(prof.eqCustom)?prof.eqCustom.slice():null; state.preamp=+prof.preamp||0; $('fxSel').value=state.fx; refreshFxOff();
state.quality=prof.quality||'auto'; if($('qualitySel')) $('qualitySel').value=state.quality;
plExpand=!!prof.plExpand; lrcExpand=!!prof.lrcExpand;
setSpMode(prof.spMode||'neon');
plists().forEach(pl=>{ pl.tracks=pl.tracks.filter(t=>t.kind!=='local'); });
renderPlSwitch(); renderPl(); updateDisplay();
if(currentPl().tracks.length){ state.track=0; const tr=currentPl().tracks[0]; if(tr.kind==='online'&&tr.url){ startOnline(tr.url, tr); } else if(tr.kind==='local'&&tr.file){ audio.src=URL.createObjectURL(tr.file); setActive(audio); } updateDisplay(); renderPl(); }
if(!LS_OK){ warnLS(); }
/* 启动即接上磁盘缓存：先读 meta 让用量立刻有数，再异步开库（开库失败自动降级为纯内存缓存） */
diskLoadMeta();
diskOpen().then(function(db){ if(db){ renderCacheUI(); } }).catch(function(){});
setTimeout(autoCheckUpdate, 2500);        /* 静默检查更新：只在设置过清单地址时才会联网 */

/* 调试/自动化测试入口：把内部函数挂出去，冒烟脚本才能验证缓存等内部行为。
   只读挂载，不改变任何运行逻辑，普通用户不会感知。 */
