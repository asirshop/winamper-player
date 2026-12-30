/* ================= 播放列表 UI ================= */
const dlSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"></path></svg>';
let plExpand=false;
const PAGE_SIZE=10;      /* 折叠态每页 10 首 */
let plPage=0;            /* 当前页（0 起） */
function plPages(){ return Math.max(1,Math.ceil(currentPl().tracks.length/PAGE_SIZE)); }
function followCurrentPage(){
  /* 切歌时让列表跟着走到当前曲所在的那一页；展开态不分页，不用管 */
  if(plExpand) return;
  if(!(state.track>=0)) return;
  const p=Math.min(Math.floor(state.track/PAGE_SIZE), plPages()-1);
  if(p!==plPage) plPage=p;
}
function plListTop(){ const l=$('plList'); if(l) l.scrollTop=0; }
function renderPl(){
  if(plView!=='pl'){ renderVirtualList(); return; }
  const pl=currentPl(), list=$('plList'), empty=$('plEmpty'), btn=$('btnPlExpand');
  $('plCount').textContent=pl.tracks.length+' 首';
  if(!pl.tracks.length){ list.innerHTML=''; empty.style.display='block'; if(btn) btn.style.display='none';
    const pg0=$('plPager'); if(pg0) pg0.classList.remove('on'); return; }
  empty.style.display='none';
  if(btn){ btn.style.display = pl.tracks.length>10 ? '' : 'none'; btn.textContent = plExpand ? '收起 ▴' : '全部 ▾'; }
  const rowHtml=(tr,i)=>{
    const cur=i===state.track?' cur':'';
    const isRadio=tr.kind==='radio';
    const tag=isRadio?'<span class="pl-badge-radio">电台</span>':(tr.kind==='local'?'<span class="pl-badge-local">本地</span>':'<span class="pl-tag">在线</span>');
    return '<div class="pl-row'+cur+'" data-i="'+i+'" title="点一下播放 · 长按出菜单（播放 / 下载 / 移除）"><span class="pl-idx">'+(i+1)+'</span>'+tag
      +'<span class="pl-name">'+esc(tr.name)+'</span><span class="pl-art">'+esc(tr.art||'')+'</span>'
      +'<span class="pl-time">'+esc(tr.time||'')+'</span>'+favBtnHtml(tr)+(isRadio?'':'<button class="dl-btn" data-dl="'+i+'" title="下载到本地">'+dlSvg+'</button>')+'</div>';
  };
  const total=pl.tracks.length, pages=Math.max(1,Math.ceil(total/PAGE_SIZE));
  if(plPage>pages-1) plPage=pages-1;
  if(plPage<0) plPage=0;
  const paged = !plExpand && total>PAGE_SIZE;
  const start = paged ? plPage*PAGE_SIZE : 0;
  const end   = paged ? Math.min(total, start+PAGE_SIZE) : total;
  let html='';
  for(let i=start;i<end;i++) html+=rowHtml(pl.tracks[i], i);      /* data-i 用真实序号，分页后点歌/长按都对得上 */
  list.innerHTML = html;   /* 翻页提示条已去掉：页码信息翻页条上本来就有，重复说明没有信息量 */
  const pg=$('plPager');
  if(pg){
    pg.classList.toggle('on', paged);
    if(paged){
      $('plPageInfo').textContent=(plPage+1)+' / '+pages+' 页';
      $('plPrevPg').disabled = plPage<=0;
      $('plNextPg').disabled = plPage>=pages-1;
    }
  }
  refreshUndoBar();
  refreshViewTabs();
}

/* ---------- 收藏 / 最近播放 ---------- */
let plView='pl';                       /* pl | fav | recent */

function favKey(tr){
  if(!tr) return '';
  return tr.kind==='local' ? ('L:'+(tr.name||'')+'|'+(tr.art||'')) : ('O:'+(tr.url||tr.name||''));
}
function favList(){
  const p=curProf();
  if(!Array.isArray(p.favs)) p.favs=[];
  return p.favs;
}
function isFav(tr){
  const k=favKey(tr); if(!k) return false;
  return favList().some(t=>favKey(t)===k);
}
function toggleFav(tr){
  if(!tr){ return; }
  const p=curProf();
  if(!Array.isArray(p.favs)) p.favs=[];
  const k=favKey(tr), i=p.favs.findIndex(t=>favKey(t)===k);
  if(i>=0){ p.favs.splice(i,1); toast('已取消收藏「'+(tr.name||'')+'」'); }
  else{
    p.favs.unshift({name:tr.name,art:tr.art||'',url:tr.url||'',kind:tr.kind||'online',
                    time:tr.time||'',meta:tr.meta||null,lrc:tr.lrc||null});
    toast('已收藏「'+(tr.name||'')+'」','ok');
  }
  savePrefs();
  renderPl();
}
function pushRecent(tr){
  if(!tr) return;
  const p=curProf();
  if(!Array.isArray(p.recent)) p.recent=[];
  const k=favKey(tr);
  const i=p.recent.findIndex(t=>favKey(t)===k);
  if(i>=0) p.recent.splice(i,1);
  p.recent.unshift({name:tr.name,art:tr.art||'',url:tr.url||'',kind:tr.kind||'online',
                    time:tr.time||'',meta:tr.meta||null,lrc:tr.lrc||null});
  if(p.recent.length>50) p.recent.length=50;
  savePrefs();
}
function favBtnHtml(tr){
  const on=isFav(tr)?' on':'';
  return '<button class="fav-btn'+on+'" data-fav="1" title="'+(on?'取消收藏':'收藏')+'">'
    + '<svg viewBox="0 0 24 24" fill="'+(on?'currentColor':'none')+'" stroke="currentColor" stroke-width="2">'
    + '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"></path></svg></button>';
}
function renderVirtualList(){
  const list=$('plList'), empty=$('plEmpty'), btn=$('btnPlExpand');
  const p=curProf();
  const arr=(plView==='fav')?(p.favs||[]):(p.recent||[]);
  empty.style.display='none';
  if(btn) btn.style.display='none';
  const pg=$('plPager'); if(pg) pg.classList.remove('on');
  if(!arr.length){
    list.innerHTML='<div class="pl-empty-sm">'
      + (plView==='fav'
          ? '还没有收藏。<br>点歌单里任意一行右侧的 ♥ 即可收藏，或在播放器下方点心形按钮。'
          : '还没有播放记录。<br>播放过的歌会自动出现在这里。')
      + '</div>';
    refreshViewTabs();
    return;
  }
  /* 顶部工具行：收藏可一键「存为歌单」，最近播放可一键清空 */
  const tools = plView==='fav'
    ? '<div class="vlist-tools"><button id="vFavToPl">⤓ 存为歌单</button><span class="vt-hint">收藏只是快捷入口，歌曲本体不会重复占用；转成歌单后可自由增删排序</span></div>'
    : '<div class="vlist-tools"><button id="vRecentClear">清空记录</button><span class="vt-hint">仅清除播放记录，不影响歌单与收藏</span></div>';
  list.innerHTML = tools + arr.map((tr,i)=>{
    const tag=tr.kind==='radio'?'<span class="pl-badge-radio">电台</span>':(tr.kind==='local'?'<span class="pl-badge-local">本地</span>':'<span class="pl-tag">在线</span>');
    return '<div class="pl-row" data-vi="'+i+'" title="点一下播放 · 长按出菜单">'
      + '<span class="pl-idx">'+(i+1)+'</span>'+tag
      + '<span class="pl-name">'+esc(tr.name||'')+'</span><span class="pl-art">'+esc(tr.art||'')+'</span>'
      + '<span class="pl-time">'+esc(tr.time||'')+'</span>'+favBtnHtml(tr)+'</div>';
  }).join('');
  const toPl=$('vFavToPl');
  if(toPl) toPl.addEventListener('click',favToPlaylist);
  const rc=$('vRecentClear');
  if(rc) rc.addEventListener('click',function(){
    askConfirm('清空最近播放？','将删除全部播放记录（'+(p.recent||[]).length+' 条），歌单和收藏不受影响','清空',function(){
      curProf().recent=[];
      savePrefs(); renderPl();
      toast('播放记录已清空','ok');
    });
  });
  refreshViewTabs();
}
/* 收藏 → 新歌单：给"收藏"一个真实落点，转完自动切过去 */
function favToPlaylist(){
  const p=curProf(), src=p.favs||[];
  if(!src.length){ toast('收藏是空的','warn'); return; }
  const name='我的收藏';
  let pl=p.plists.find(x=>x.name===name);
  if(!pl){ pl={name:name,tracks:[]}; p.plists.push(pl); }
  pl.tracks=src.map(t=>({name:t.name,art:t.art||'',url:t.url||'',kind:t.kind||'online',
                         time:t.time||'',meta:t.meta||null,lrc:t.lrc||null}));
  state.pl=p.plists.length-1;
  plView='pl'; plPage=0;
  savePrefs(); renderPlSwitch(); renderPl(); updateDisplay();
  toast('已生成歌单「'+name+'」（'+pl.tracks.length+' 首），可正常增删管理','ok');
}
function virtualTracks(){
  const p=curProf();
  return (plView==='fav')?(p.favs||[]):(p.recent||[]);
}
function refreshViewTabs(){
  const p=curProf();
  const fc=$('favCount'), rc=$('recentCount');
  if(fc) fc.textContent=String((p.favs||[]).length);
  if(rc) rc.textContent=String((p.recent||[]).length);
  document.querySelectorAll('#plViewTabs button').forEach(b=>{
    b.classList.toggle('on', b.dataset.view===plView);
  });
}
if($('plViewTabs')){
  $('plViewTabs').addEventListener('click',function(e){
    const b=e.target.closest('button[data-view]'); if(!b) return;
    const v=b.dataset.view;
    if(v===plView) return;
    plView=v;
    plPage=0;
    renderPl();
  });
}
$('plPrevPg').addEventListener('click',function(){ if(plPage>0){ plPage--; renderPl(); plListTop(); } });
$('plNextPg').addEventListener('click',function(){ if(plPage<plPages()-1){ plPage++; renderPl(); plListTop(); } });
$('btnPlExpand').addEventListener('click',function(){
  plExpand=!plExpand;
  if(!plExpand) followCurrentPage();     /* 从「全部」收回分页时，直接停在正在播放那一页 */
  renderPl(); plListTop(); savePrefs();
});
/* SECTION: 点歌与长按菜单
   点一行 = 直接播放（最短路径）；长按一行 = 弹出小菜单：播放 / 下载 / 移除。
   移除不是终点：底部会有 6 秒撤销条，点「撤销」原样还原到原来的位置。 */
let askCb=null;
function askConfirm(title, names, okText, cb){
  askCb=cb;
  $('askTitle').textContent=title;
  const list=$('askList'); list.innerHTML='';
  if(names&&names.length){
    list.style.display='';
    names.slice(0,8).forEach(function(n){ const d=document.createElement('div'); d.textContent=n; list.appendChild(d); });
    if(names.length>8){ const d=document.createElement('div'); d.className='cl-more'; d.textContent='…共 '+names.length+' 项'; list.appendChild(d); }
  } else list.style.display='none';
  $('askOk').textContent=okText;
  $('askMask').classList.add('show');
}
function askClose(){ const m=$('askMask'); if(m) m.classList.remove('show'); askCb=null; }
$('askOk').addEventListener('click',function(){ const cb=askCb; askClose(); if(cb) cb(); });
$('askNo').addEventListener('click',askClose);
$('askClose').addEventListener('click',askClose);
$('askMask').addEventListener('click',function(e){ if(e.target===this) askClose(); });

/* ---- 撤销：每次移除都留一份整表快照，6 秒内可原样还原 ---- */
let selUndo=null, selUndoTimer=null;
function curPlKey(){ return store.current+'#'+state.pl; }
function refreshUndoBar(){
  const bar=$('selBar'); if(!bar) return;
  if(selUndo && selUndo.key!==curPlKey()){ clearTimeout(selUndoTimer); selUndo=null; }
  if(!selUndo){ bar.classList.remove('on'); return; }
  bar.classList.add('on');
  $('sbInfo').textContent='已移除 '+selUndo.text+(selUndo.stopped?'，播放已停':'');
}
function armUndo(o){
  selUndo=o;
  clearTimeout(selUndoTimer);
  selUndoTimer=setTimeout(function(){ selUndo=null; refreshUndoBar(); },6000);
  refreshUndoBar();
}
function undoRemove(){
  if(!selUndo) return;
  const pl=currentPl();
  pl.tracks=selUndo.snapshot.slice();
  const p=selUndo.playing;
  state.track = p ? pl.tracks.indexOf(p) : -1;
  const stopped=selUndo.stopped;
  selUndo=null; clearTimeout(selUndoTimer);
  savePrefs(); renderPl(); updateDisplay();
  toast('已撤销'+(stopped?'，回到原来那首（按播放继续）':''));
}
$('sbUndo').addEventListener('click',undoRemove);
$('sbNo').addEventListener('click',function(){ selUndo=null; clearTimeout(selUndoTimer); refreshUndoBar(); });

/* ---- 长按一行 → 操作菜单（播放 / 下载 / 移除） ---- */
let lpPend=null, rowMenu=null, menuHold=0;
const HOLD_TOUCH=320, HOLD_MOUSE=400, SLOP_TOUCH=12, SLOP_MOUSE=7;
function lpOff(){
  window.removeEventListener('pointermove',lpMove);
  window.removeEventListener('pointerup',lpEnd);
  window.removeEventListener('pointercancel',lpEnd);
}
function closeRowMenu(){
  if(!rowMenu) return;
  const r=rowMenu; rowMenu=null;
  if(r.mask.parentNode) r.mask.parentNode.removeChild(r.mask);
  if(r.menu.parentNode) r.menu.parentNode.removeChild(r.menu);
}
function openRowMenu(row){
  closeRowMenu();
  const isVirtual = row.dataset.vi!=null;
  const tr = isVirtual ? virtualTracks()[+row.dataset.vi] : currentPl().tracks[+row.dataset.i];
  if(!tr) return;
  const mask=document.createElement('div'); mask.className='menu-mask';
  const menu=document.createElement('div'); menu.className='row-menu';
  const nm=document.createElement('span'); nm.className='rm-name'; nm.textContent=tr.name||'未命名';
  menu.appendChild(nm);
  const mk=function(txt,cls,fn){
    const btn=document.createElement('button'); if(cls) btn.className=cls; btn.textContent=txt;
    btn.addEventListener('click',function(ev){ ev.stopPropagation(); closeRowMenu(); fn(); });
    menu.appendChild(btn);
  };
  const favOn=isFav(tr);
  mk(favOn?'取消收藏':'收藏', favOn?'rm-fav on':'rm-fav', function(){ toggleFav(tr); });
  if(isVirtual){
    mk('播放','',function(){ playVirtual(tr); });
    if(tr.kind!=='radio') mk('下载','',function(){ downloadTrack(tr); });   /* 电台是直播流，不能下载 */
    mk('移除','rm-del',function(){
      const p=curProf();
      const arr = plView==='fav' ? p.favs : p.recent;
      const i=arr?arr.findIndex(t=>favKey(t)===favKey(tr)):-1;
      if(i>=0){ arr.splice(i,1); savePrefs(); renderPl(); toast('已从列表中移除'); }
    });
  }else{
    mk('播放','',function(){ const i=currentPl().tracks.indexOf(tr); if(i>=0) loadTrack(i, true); });
    if(tr.kind!=='radio') mk('下载','',function(){ downloadTrack(tr); });   /* 电台是直播流，不能下载 */
    mk('移除','rm-del',function(){ removeOne(tr); });
  }
  document.body.appendChild(mask); document.body.appendChild(menu);
  const r=row.getBoundingClientRect(), mr=menu.getBoundingClientRect();
  let top=r.bottom+4; if(top+mr.height>window.innerHeight-8) top=Math.max(8, r.top-mr.height-4);
  let left=Math.min(Math.max(8, r.left+10), Math.max(8, window.innerWidth-mr.width-8));
  menu.style.top=Math.round(top)+'px'; menu.style.left=Math.round(left)+'px';
  /* 兜底：极窄屏下按钮换行后位置可能仍越界，按实际渲染结果再压回可视区一次 */
  const after=menu.getBoundingClientRect();
  if(after.right>window.innerWidth-8) menu.style.left=Math.max(8, window.innerWidth-after.width-8)+'px';
  if(after.bottom>window.innerHeight-8) menu.style.top=Math.max(8, window.innerHeight-after.height-8)+'px';
  const openedAt=Date.now(); menuHold=openedAt+450;   /* 只用来吞掉长按松手补发的点歌 click */
  const dismiss=function(ev){                      /* 遮罩上的点击：只要不是同一手势补发的，就关闭菜单 */
    if(Date.now()-openedAt<150) return;
    ev.preventDefault(); closeRowMenu();
  };
  mask.addEventListener('click',dismiss);
  mask.addEventListener('touchstart',dismiss,{passive:false});
  rowMenu={mask:mask, menu:menu};
  if(navigator.vibrate){ try{ navigator.vibrate(8); }catch(e){} }
}
function removeOne(tr){
  const pl=currentPl(), i=pl.tracks.indexOf(tr); if(i<0) return;
  const snapshot=pl.tracks.slice();
  const playing=(state.track>=0)?pl.tracks[state.track]:null;
  const wasPlaying=playing===tr;
  pl.tracks.splice(i,1);
  if(wasPlaying){ state.track=-1; try{ audio.pause(); audioO.pause(); audioB.pause(); }catch(e){} }
  else if(playing){ const k=pl.tracks.indexOf(playing); state.track=k>=0?k:-1; }
  savePrefs(); renderPl(); updateDisplay();
  armUndo({snapshot:snapshot, text:'「'+(tr.name||'')+'」', playing:playing, stopped:wasPlaying, key:curPlKey()});
  toast('已移除「'+(tr.name||'')+'」'+(wasPlaying?'，播放已停':''));
}
$('plList').addEventListener('pointerdown',function(e){
  if(rowMenu) return;
  if(e.pointerType==='mouse'&&e.button!==0) return;
  const row=e.target.closest('.pl-row'); if(!row) return;
  if(e.target.closest('.dl-btn')) return;              /* 行末下载按钮：点一下就下载，不参与长按 */
  lpPend={ pid:e.pointerId, type:e.pointerType||'mouse', row:row, x0:e.clientX, y0:e.clientY, timer:null, opened:false };
  window.addEventListener('pointermove',lpMove,{passive:false});
  window.addEventListener('pointerup',lpEnd);
  window.addEventListener('pointercancel',lpEnd);
  lpPend.timer=setTimeout(function(){
    if(!lpPend||lpPend.opened) return;
    lpPend.opened=true; openRowMenu(lpPend.row);
  }, e.pointerType==='mouse'?HOLD_MOUSE:HOLD_TOUCH);
});
function lpMove(e){
  const p=lpPend; if(!p||e.pointerId!==p.pid||p.opened) return;
  const lim=p.type==='mouse'?SLOP_MOUSE:SLOP_TOUCH;
  if(Math.abs(e.clientY-p.y0)>lim||Math.abs(e.clientX-p.x0)>lim){  /* 是在滚动或点歌，取消长按 */
    clearTimeout(p.timer); p.timer=null; lpPend=null; lpOff();
  }
}
function lpEnd(){
  const p=lpPend;
  if(p&&p.timer){ clearTimeout(p.timer); p.timer=null; }
  lpPend=null; lpOff();
}
$('plList').addEventListener('click',function(e){
  const favBtn=e.target.closest('[data-fav]');
  if(favBtn){
    if(rowMenu || Date.now()<menuHold) return;
    const row=favBtn.closest('.pl-row'); if(!row) return;
    e.stopPropagation(); e.preventDefault();
    const tr = (row.dataset.vi!=null) ? virtualTracks()[+row.dataset.vi] : currentPl().tracks[+row.dataset.i];
    toggleFav(tr);
    return;
  }
  if(rowMenu) return;
  if(Date.now()<menuHold) return;
  const dl=e.target.closest('[data-dl]');
  const row=e.target.closest('.pl-row');
  if(!row) return;
  if(row.dataset.vi!=null){                          /* 收藏 / 最近播放视图：按曲目对象播放 */
    const tr=virtualTracks()[+row.dataset.vi]; if(!tr) return;
    playVirtual(tr);
    return;
  }
  const i=+row.dataset.i;
  if(dl){ const tr=currentPl().tracks[i]; e.stopPropagation(); downloadTrack(tr); return; }
  const tr=currentPl().tracks[i]; if(!tr) return;
  loadTrack(i, true);                                        /* 点一行 = 直接播放 */
});

/* 从收藏/最近播放里点开一首：临时把这首歌送进当前歌单末尾再播，
   这样上一首/下一首、循环、随机等逻辑仍然可用，又不会污染用户自己的歌单。 */
function playVirtual(tr){
  if(!tr) return;
  /* 电台曲目一律走独立的「网络电台」歌单，绝不混进用户自己的歌曲歌单 */
  if(tr.kind==='radio'){ if(typeof radioPlaylist==='function') playRadio(tr); return; }
  const pl=currentPl();
  let idx=pl.tracks.findIndex(t=>favKey(t)===favKey(tr));
  if(idx<0){
    const copy={name:tr.name,art:tr.art||'',url:tr.url||'',kind:tr.kind||'online',
                time:tr.time||'',meta:tr.meta||null,lrc:tr.lrc||null};
    pl.tracks.push(copy);
    idx=pl.tracks.length-1;
    savePrefs();
    plView='pl';
    renderPl();
  }
  loadTrack(idx, true);
}
window.addEventListener('blur',closeRowMenu);
$('plList').addEventListener('scroll',function(){ if(rowMenu) closeRowMenu(); });
document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&rowMenu) closeRowMenu(); });

async function downloadTrack(tr){
  if(!tr){ toast('没有可下载的歌曲','warn'); return; }
  const base=String(tr.name||'歌曲').replace(/[\\/:*?"<>|]/g,'');

  /* 1) 本地曲目：内存里就是文件本体 */
  if(tr.kind==='local'&&tr.file){
    if(tr.__blob){ download(URL.createObjectURL(tr.__blob), base+extForType(tr.__blob.type)); toast('已下载「'+base+'」','ok'); return; }
    const data=tr.url||tr.__b64||await readFile(tr.file).catch(function(){ return ''; });
    if(!data){ toast('本地文件已失效，请重新添加','err'); return; }
    download(data, base+(/\.(mp3|flac|wav|m4a|ogg|aac|opus)$/i.test(tr.name||'')?'':'.mp3'));
    toast('已下载「'+base+'」','ok');
    return;
  }

  /* 2) 播放时已经缓存到的真实音频：零流量直接落盘 */
  let cached=tr.__blob||(tr.url&&cacheGet(tr.url));
  if(!cached){
    /* 2a) 正在播放这首、且播放源已经是同源 blob：直接从它取，零网络、必定命中 */
    const playingNow=state.track>=0&&currentPl().tracks[state.track]===tr;
    if(playingNow&&/^blob:/i.test(audioO.src||'')){
      try{ const bb=await (await fetch(audioO.src)).blob(); if(bb&&bb.size>1024&&looksLikeAudio(bb)){ cached=bb; tr.__blob=bb; holdBlob(tr); } }catch(e){}
    }
    /* 2b) 后台正在抓这首歌：等它抓完，不再重复抓一次 */
    if(!cached&&tr.__blobPending){
      toast('这首歌正在缓存中，稍等…');
      try{ const bb=await tr.__blobPending; if(bb&&looksLikeAudio(bb)){ cached=bb; tr.__blob=bb; holdBlob(tr); } }catch(e){}
    }
  }
  if(cached&&looksLikeAudio(cached)){
    download(URL.createObjectURL(cached), base+extForType(cached.type));
    toast('已下载「'+base+'」（用的是播放时缓存的音频）','ok');
    return;
  }

  /* 3) 没缓存：先按当前音质换一个新链接再抓；抓回来的必须是音频，否则明确报错，绝不存假文件 */
  toast('正在获取音频…');
  let url=tr.url||'';
  try{
    if(tr.meta&&tr.meta.id){ const r=await withTimeout(resolveOnlineUrl(tr), 12000, {url:url,hit:true}); if(r&&r.url) url=r.url; }
  }catch(e){}
  const b=await fetchAudioBlob(url, function(k,n){ if(k>0) toast('直连不通，正在换第 '+k+' 个通道（共 '+(n-1)+' 个）…'); });
  if(!b){
    toast('下载失败：接口没有返回音频（链接可能已失效或需 VIP）。先完整播放一次这首歌，播放器会缓存真实音频，再点下载即可','err');
    return;
  }
  tr.__blob=b; cachePut(url,b); diskPut(diskKey(tr, effQuality()), b);
  download(URL.createObjectURL(b), base+extForType(b.type));
  toast('已下载「'+base+'」（'+Math.round(b.size/1024)+' KB）','ok');
}
function renderPlSwitch(){
  const sel=$('plSwitch'); sel.innerHTML='';
  plists().forEach((p,i)=>{ const o=document.createElement('option'); o.value=i; o.textContent=p.name; sel.appendChild(o); });
  sel.value=state.pl;
}
$('plSwitch').addEventListener('change',e=>{ state.pl=+e.target.value; plPage=0; savePrefs(); renderPl(); renderPlSwitch(); updateDisplay(); });
$('plNew').addEventListener('click',()=>{
  let n=1,base='歌单';
  while(plists().some(p=>p.name===base+String(n).padStart(3,'0'))) n++;
  plists().push({name:base+String(n).padStart(3,'0'),tracks:[]});
  state.pl=plists().length-1; savePrefs(); renderPlSwitch(); renderPl(); toast('已新建歌单');
});
$('plRename').addEventListener('click',()=>{ const name=prompt('歌单名称',currentPl().name); if(name&&name.trim()){ currentPl().name=name.trim(); savePrefs(); renderPlSwitch(); toast('已重命名'); } });
$('plDelPl').addEventListener('click',()=>{
  if(currentPl()&&currentPl().isRadio){ toast('「网络电台」是固定清单，不能删除','warn'); return; }
  if(plists().length<=1){ toast('至少保留一个歌单','warn'); return; }
  if(!confirm('删除歌单「'+currentPl().name+'」？')) return;
  plists().splice(state.pl,1); if(state.pl>=plists().length) state.pl=0; state.track=-1;
  savePrefs(); renderPlSwitch(); renderPl(); updateDisplay();
});
$('plClear').addEventListener('click',function(){
  const pl=currentPl();
  if(!pl.tracks.length){ toast('当前歌单已经是空的','warn'); return; }
  const n=pl.tracks.length, snapshot=pl.tracks.slice();
  const playing=state.track>=0?pl.tracks[state.track]:null;
  askConfirm('清空歌单「'+pl.name+'」？（'+n+' 首）', pl.tracks.map(function(t){ return t.name||'未命名'; }),
    '清空 '+n+' 首', function(){
      pl.tracks=[]; state.track=-1;
      try{ audio.pause(); audioO.pause(); audioB.pause(); }catch(e){}
      savePrefs(); renderPl(); updateDisplay();
      armUndo({snapshot:snapshot, text:n+' 首（歌单已清空）', playing:playing, stopped:!!playing, key:curPlKey()});
      toast('已清空 '+n+' 首，6 秒内可撤销');
    });
});
/* SECTION: 歌单导出 / 导入（与用户数据同一套存取层） */
function applyImportPl(text, fname){
  try{
    const p=JSON.parse(text);
    const arr=Array.isArray(p)?p:(p&&Array.isArray(p.list)?p.list:null);
    if(!arr) throw 0;
    const tracks=hydrateTracks(arr);
    if(!tracks.length) throw 0;
    const pl=currentPl(); pl.tracks=pl.tracks.concat(tracks);
    savePrefs(); renderPl();
    toast('已导入 '+tracks.length+' 首到「'+pl.name+'」'+(fname?('（来自 '+fname+'）'):''));
  }catch(err){ toast('导入失败：歌单文件格式不对'+(fname?('（'+fname+'）'):''),'err'); }
}
$('plSave').addEventListener('click',async function(){
  const btn=this, old=btn.disabled; btn.disabled=true;
  try{
    const pl=currentPl();
    if(!pl.tracks.length){ toast('当前歌单是空的，先加几首歌','warn'); return; }
    const nm=plBackupName();
    const cap=window.Capacitor;
    const isNative=cap&&cap.isNativePlatform&&cap.isNativePlatform();
    const data=[];
    for(const t of pl.tracks){
      data.push(t.kind==='local'&&t.file ? {name:t.name,artist:t.art,time:t.time,kind:t.kind,url:await readFile(t.file)}
        : {name:t.name,artist:t.art,time:t.time,kind:t.kind,url:t.url||'',meta:t.meta||null});
    }
    const json=JSON.stringify({name:pl.name,owner:store.current,list:data},null,2);
    /* APK 原生导出：优先写 Documents，失败走分享面板 */
    if(cap&&cap.isNativePlatform&&cap.isNativePlatform()&&cap.Plugins&&cap.Plugins.Filesystem&&cap.Plugins.Share){
      const FS=cap.Plugins.Filesystem, SH=cap.Plugins.Share;
      /* 方案A：直接写公共 Documents 目录（Android 10 及以下 + 已开启旧版存储时可用） */
      try{
        await FS.writeFile({path:nm,data:json,directory:'DOCUMENTS',encoding:'utf8'});
        toast('歌单已保存到手机 Documents 目录：'+nm,'ok');
        return;
      }catch(e){ /* Android 11+ 受限，落到方案B */ }
      /* 方案B：写缓存后拉起系统分享面板 */
      let uri=null;
      try{
        await FS.writeFile({path:nm,data:json,directory:'CACHE',encoding:'utf8'});
        const u=await FS.getUri({path:nm,directory:'CACHE'});
        uri=u&&u.uri;
      }catch(e){
        toast('写入歌单文件失败：'+((e&&e.message)||e),'err');
        return;
      }
      if(uri){
        try{
          await SH.share({title:nm,url:uri,dialogTitle:'导出歌单：'+nm});
          toast('已调出分享面板，选择「保存到文件」即可存下 '+nm,'ok');
          return;
        }catch(e){
          const msg=String((e&&e.message)||e||'');
          if(/cancel/i.test(msg)||e.name==='AbortError'){
            toast('已生成歌单文件 '+nm+'，但保存面板被关闭；可再点一次导出','warn');
            return;
          }
          toast('分享失败：'+msg+'，改用浏览器方式导出','warn');
        }
      }
    }
    if(!isNative){
      const sink=await prepareSink(nm);
      if(sink.kind==='cancel'){ toast('已取消保存歌单','warn'); return; }
      const r=await writeSink(sink, json, nm);
      if(r.mode==='cancel'){ toast('已取消保存歌单','warn'); }
      else if(r.mode==='dir'){ toast('歌单已写入文件夹「'+r.where+'」：'+nm); }
      else if(r.mode==='saved'){ toast('歌单已保存：'+nm); }
      else if(r.mode==='downloaded'){ toast('歌单已导出到浏览器下载：'+nm); }
      else{ toast('浏览器拦住了自动下载：可先「选择备份文件夹」再导出','err'); }
    }
  }catch(e){ toast('导出歌单失败：'+((e&&e.message)||e),'err'); }
  finally{ btn.disabled=old; }
});
$('plImport').addEventListener('click',async function(){
  const btn=this, old=btn.disabled; btn.disabled=true;
  try{
    const pick=await pickBackupFile();
    if(pick&&pick.cancel){ toast('已取消选择文件','warn'); return; }
    if(pick){ applyImportPl(await pick.file.text(), pick.name); return; }
    $('filePlImport').click();                                   /* 不支持系统选择框时退回隐藏 input */
  }catch(e){ toast('导入失败：'+((e&&e.message)||e),'err'); }
  finally{ btn.disabled=old; }
});
$('filePlImport').addEventListener('change',function(e){
  const f=e.target.files&&e.target.files[0]; e.target.value=''; if(!f) return;
  const r=new FileReader(); r.onload=function(){ applyImportPl(String(r.result||''), f.name); }; r.onerror=function(){ toast('读取文件失败','err'); }; r.readAsText(f);
});

/* 添加本地音乐 */
$('btnMusic').addEventListener('click',()=>$('fileMusic').click());
$('plAdd').addEventListener('click',()=>$('fileMusic').click());
$('fileMusic').addEventListener('change',e=>{ addLocalFiles(e.target.files); e.target.value=''; });
function addLocalFiles(files){
  if(!files||!files.length) return;
  ensureCtx();
  const pl=currentPl();
  [...files].forEach(f=>{
    if(!/^audio\//.test(f.type)&&!/(mp3|flac|wav|m4a|ogg|aac|opus)$/i.test(f.name)){ toast('已跳过：'+f.name,'warn'); return; }
    const dur=0;
    const tr={name:f.name.replace(/\.[^.]+$/,''),art:'',time:'',kind:'local',file:f,url:''};
    pl.tracks.push(tr);
  });
  savePrefs(); renderPl();
  if(state.track<0){ loadTrack(0); } else toast('已添加 '+files.length+' 首本地音乐');
}
/* 歌词文件 */
$('btnLrc').addEventListener('click',()=>$('fileLrc').click());
$('btnLrc2').addEventListener('click',()=>$('fileLrc').click());
$('fileLrc').addEventListener('change',e=>{ const f=e.target.files[0]; if(!f) return; const r=new FileReader(); r.onload=()=>{ if(state.track>=0){ const tr=currentPl().tracks[state.track]; tr.lrc=r.result; lyricPut(lyricKey(tr),r.result); savePrefs(); } setLrc(r.result); toast('歌词已加载'); }; r.readAsText(f); e.target.value=''; });

