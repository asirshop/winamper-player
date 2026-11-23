/* ================= 歌词（默认只显示当前 5 行，可展开全部） ================= */
let lrc=[], curLrc=-1, lrcExpand=false;
function setLrc(raw){
  lrc=[]; curLrc=-1; lrcExpand=false;
  if(raw&&raw.trim()){ lrc=parseLrc(raw); }
  $('lrcMeta').textContent=lrc.length? (lrc.length+' 行'):'';
  renderLrc();
}
function parseLrc(txt){
  const out=[];
  txt.split(/\r?\n/).forEach(line=>{
    const m=line.match(/\[(\d+):(\d+(?:\.\d+)?)\](.*)/);
    if(m) out.push({t:(+m[1])*60+(+m[2]),text:m[3].trim()});
  });
  out.sort((a,b)=>a.t-b.t);
  return out;
}
function updateLrc(t){
  if(!lrc.length) return;
  let idx=-1;
  for(let i=lrc.length-1;i>=0;i--){ if(t>=lrc[i].t){ idx=i; break; } }
  if(idx!==curLrc){ curLrc=idx; renderLrc(); }
}
function renderLrc(){
  const box=$('lyricBox'), empty=$('lyricEmpty'), btn=$('btnLrcExpand');
  if(!lrc.length){ box.innerHTML=''; empty.style.display='flex'; box.style.display='none'; if(btn) btn.style.display='none'; box.classList.remove('full'); return; }
  empty.style.display='none'; box.style.display='flex';
  if(btn){ btn.style.display=''; btn.textContent = lrcExpand ? '收起 ▴' : '展开 ▾'; }
  const idx=curLrc;
  const expanded = lrcExpand || maxMode==='lrc';      /* 全屏时强制全量渲染，不受收起状态影响 */
  if(!expanded){
    box.classList.remove('full');
    let html='';
    for(let k=-2;k<=2;k++){ const i=idx+k; html+= (i>=0&&i<lrc.length) ? ('<div class="lyric'+(i===idx?' cur':'')+'">'+esc(lrc[i].text||'♪')+'</div>') : '<div class="lyric"></div>'; }
    box.innerHTML=html;
  } else {
    box.classList.add('full');
    let html='';
    for(let i=0;i<lrc.length;i++){ html+='<div class="lyric li-jump'+(i===idx?' cur':'')+'" data-li="'+i+'">'+esc(lrc[i].text||'♪')+'</div>'; }
    box.innerHTML=html;
    const cur=box.querySelector('.lyric.cur');
    if(cur&&!maxDragging){
      const br=box.getBoundingClientRect(), cr=cur.getBoundingClientRect();
      box.scrollTop += (cr.top+cr.height/2)-(br.top+br.height/2);
    }
  }
}

$('btnLrcExpand').addEventListener('click',function(){ lrcExpand=!lrcExpand; renderLrc(); savePrefs(); });
/* 歌词行点击跳转的逻辑已移到「双击最大化」那一段（单击跳转 / 双击全屏共用一套判定） */
/* SECTION: 双击最大化（频谱 / 歌词），再双击任意处退出；ESC 与右上「退出全屏」也可退出 */
let maxMode=null, maxDragging=false, maxEqTimer=0, lrcExpandBefore=false, suppressMaxClick=false;
const DBL_MS=300;
function lyricAtCenter(){
  const box=$('lyricBox'); if(!box) return -1;
  const br=box.getBoundingClientRect(), cy=br.top+br.height/2;
  const rows=box.querySelectorAll('.lyric');
  let best=-1, bd=1e9;
  for(let k=0;k<rows.length;k++){ const r=rows[k].getBoundingClientRect(); const d=Math.abs(r.top+r.height/2-cy); if(d<bd){ bd=d; best=k; } }
  return best;
}
function maxCenterCur(){
  const box=$('lyricBox'); if(!box||maxMode!=='lrc'||maxDragging) return;
  const cur=box.querySelector('.lyric.cur'); if(!cur) return;
  const br=box.getBoundingClientRect(), cr=cur.getBoundingClientRect();
  box.scrollTop += (cr.top+cr.height/2)-(br.top+br.height/2);
  const i=lyricAtCenter();
  const t=$('maxTlTime'); if(t) t.textContent=(i>=0&&lrc[i])?fmtDur(lrc[i].t):fmtDur(state.cur||0);
}
function updateMaxEqLyric(){
  const a=$('maxL1'), b=$('maxL2'); if(!a||!b) return;
  if(!lrc.length){ a.textContent='暂无歌词'; b.textContent=''; return; }
  let i=curLrc>=0?curLrc:0;
  while(i<lrc.length && !(lrc[i].text||'').trim()) i++;      /* 跳过空行（不少歌词首行是空的） */
  if(i>=lrc.length) i=Math.max(0,curLrc);
  let j=i+1;
  while(j<lrc.length && !(lrc[j].text||'').trim()) j++;
  a.textContent=(lrc[i]&&lrc[i].text)||'';
  b.textContent=(lrc[j]&&lrc[j].text)||'';
}
function openMax(mode){
  if(mode==='lrc'&&!lrc.length){ toast('这首歌还没有歌词：先点「歌词」载入 .lrc，或用「在线匹配歌词」','warn'); return; }
  maxMode=mode;
  const mask=$('maxMask'); mask.dataset.mode=mode;
  if(mode==='eq'){
    $('maxTitle').textContent='频谱全屏 · '+SP_CN[spMode];
    const eq=document.querySelector('.eq'), cv=$('eqCanvas');
    $('maxEqWrap').appendChild(cv);
    updateMaxEqLyric();
    clearInterval(maxEqTimer);
    maxEqTimer=setInterval(updateMaxEqLyric,250);
  }else{
    $('maxTitle').textContent='歌词全屏';
    lrcExpandBefore=lrcExpand; lrcExpand=true;
    $('maxLrcWrap').appendChild($('lyricBox'));
    $('lyricBox').classList.add('in-max');
    renderLrc(); maxCenterCur();
    clearInterval(maxEqTimer);
    maxEqTimer=setInterval(function(){ if(!maxDragging) maxCenterCur(); },400);
  }
  mask.classList.add('show');
  document.body.classList.add('maxing');
}
function closeMax(){
  if(!maxMode) return;
  const mode=maxMode; maxMode=null;
  clearInterval(maxEqTimer); maxEqTimer=0;
  $('maxMask').classList.remove('show');
  if(mode==='eq'){
    const eq=document.querySelector('.eq'); eq.insertBefore($('eqCanvas'), eq.firstChild);
  }else{
    const box=$('lyricBox'); box.classList.remove('in-max');
    document.querySelector('.lyrics').insertBefore(box, $('lyricEmpty'));
    lrcExpand=lrcExpandBefore; renderLrc();
  }
  $('maxMask').dataset.mode='';
  document.body.classList.remove('maxing');
  const tl=$('maxTl'); if(tl) tl.classList.remove('drag');
}
$('maxExit').addEventListener('click',closeMax);
/* 频谱全屏：单击切风格，双击退出 */
let mxEqTap={t:0,timer:0};
$('maxEq').addEventListener('click',function(e){
  if(e.target.closest('button')) return;
  const now=Date.now();
  if(now-mxEqTap.t<=DBL_MS){ mxEqTap.t=0; clearTimeout(mxEqTap.timer); closeMax(); return; }
  mxEqTap.t=now;
  mxEqTap.timer=setTimeout(function(){
    setSpMode(SP_MODES[(SP_MODES.indexOf(spMode)+1)%SP_MODES.length]);
    $('maxTitle').textContent='频谱全屏 · '+SP_CN[spMode];
  }, DBL_MS+40);
});
/* 歌词全屏：单击某行跳到那句，双击退出，按住上下拖动定位进度 */
let mxLrcTap={t:0,timer:0}, mxDrag=null;
$('maxLrc').addEventListener('click',function(e){
  if(e.target.closest('button')||suppressMaxClick) return;
  const now=Date.now();
  if(now-mxLrcTap.t<=DBL_MS){ mxLrcTap.t=0; clearTimeout(mxLrcTap.timer); closeMax(); return; }
  mxLrcTap.t=now;
  const r=e.target.closest('[data-li]'); if(!r) return;
  const i=+r.dataset.li;
  mxLrcTap.timer=setTimeout(function(){ jumpLrc(i); }, DBL_MS+40);
});
function jumpLrc(i){
  const au=activeEl;
  if(au&&lrc[i]!=null){ try{ au.currentTime=Math.max(0,lrc[i].t+0.05); }catch(e){} }
  curLrc=i; renderLrc();
  if(maxMode==='lrc') maxCenterCur();
}
$('maxLrcWrap').addEventListener('touchmove',function(e){ if(mxDrag) e.preventDefault(); },{passive:false});
$('maxLrcWrap').addEventListener('pointerdown',function(e){
  if(maxMode!=='lrc') return;
  const box=$('lyricBox'); if(!box) return;
  mxDrag={id:e.pointerId, y0:e.clientY, top:box.scrollTop, moved:false, idx:-1};
  window.addEventListener('pointermove',mxMove,{passive:false});
  window.addEventListener('pointerup',mxUp);
  window.addEventListener('pointercancel',mxUp);
});
function mxMove(e){
  if(!mxDrag||e.pointerId!==mxDrag.id) return;
  const dy=e.clientY-mxDrag.y0;
  if(!mxDrag.moved&&Math.abs(dy)<=6) return;
  mxDrag.moved=true; maxDragging=true;
  const tl=$('maxTl'); if(tl) tl.classList.add('drag');
  if(e.cancelable) e.preventDefault();
  const box=$('lyricBox');
  box.scrollTop=Math.max(0, mxDrag.top-dy);
  const i=lyricAtCenter(); mxDrag.idx=i;
  const t=$('maxTlTime'); if(t) t.textContent=(i>=0&&lrc[i])?fmtDur(lrc[i].t):'--:--';
}
function mxUp(){
  window.removeEventListener('pointermove',mxMove);
  window.removeEventListener('pointerup',mxUp);
  window.removeEventListener('pointercancel',mxUp);
  const d=mxDrag; mxDrag=null; maxDragging=false;
  const tl0=$('maxTl'); if(tl0) tl0.classList.remove('drag');
  if(!d||!d.moved) return;
  suppressMaxClick=true; setTimeout(function(){ suppressMaxClick=false; },320);
  let i=d.idx>=0?d.idx:lyricAtCenter();
  if(i<0) return;
  const au=activeEl;
  if(au&&lrc[i]){ try{ au.currentTime=Math.max(0,lrc[i].t); }catch(e){} }
  curLrc=i; renderLrc(); maxCenterCur();
  toast('已定位到 '+fmtDur(lrc[i].t)+'：'+(lrc[i].text||'')+'（按播放继续）','ok');
}
/* 正常态：频谱单击切风格 / 双击全屏 */
let eqTap={t:0,timer:0};
document.querySelector('.eq').addEventListener('click',function(){
  const now=Date.now();
  if(now-eqTap.t<=DBL_MS){ eqTap.t=0; clearTimeout(eqTap.timer); openMax('eq'); return; }
  eqTap.t=now;
  eqTap.timer=setTimeout(function(){ setSpMode(SP_MODES[(SP_MODES.indexOf(spMode)+1)%SP_MODES.length]); toast('频谱风格：'+SP_CN[spMode]); }, DBL_MS+40);
});
/* 正常态：歌词单击某行跳转 / 双击全屏 */
let lrcTap={t:0,timer:0};
document.querySelector('.lyrics').addEventListener('click',function(e){
  if(e.target.closest('button')) return;
  const now=Date.now();
  if(now-lrcTap.t<=DBL_MS){ lrcTap.t=0; clearTimeout(lrcTap.timer); openMax('lrc'); return; }
  lrcTap.t=now;
  const r=e.target.closest('[data-li]'); if(!r||!lrcExpand) return;
  const i=+r.dataset.li;
  lrcTap.timer=setTimeout(function(){ jumpLrc(i); }, DBL_MS+40);
});

/* ===== LRCLIB：可选的备用歌词源（不动原接口，也不动自动匹配） =====
   LRCLIB 免费、无需 key、Access-Control-Allow-Origin:*，syncedLyrics 自带时间轴。
   只有用户主动点弹窗里的「LRCLIB 搜」才会走这里；原「搜索歌词」按钮与
   点歌自动匹配仍走原接口，一行没改。结果塞进同一个候选列表，带 LRCLIB 标记，
   点选时直接用随结果返回的歌词文本，不再发第二次请求。 */
async function lrclibSearch(){
  const inp=$('lrcKw'), tip=$('lyricPickTip'), list=$('lyricPickList');
  const kw=String((inp&&inp.value)||'').trim();
  if(!kw){ toast('先输入歌名或歌手','warn'); return; }
  if(typeof lrcSearching!=='undefined' && lrcSearching){ toast('正在搜索，请稍候','warn'); return; }
  tip.textContent='正在从 LRCLIB 搜「'+kw+'」…';
  list.innerHTML='<div class="lyric-pick-row" style="cursor:default">加载中…</div>';
  list._cand=[];
  try{
    const r=await fetch('https://lrclib.net/api/search?track_name='+encodeURIComponent(kw),{mode:'cors'});
    if(!r.ok) throw new Error('HTTP '+r.status);
    const arr=await r.json();
    const cands=(Array.isArray(arr)?arr:[]).filter(x=>x&&(x.syncedLyrics||x.plainLyrics)).map(x=>({
      name:x.trackName||x.name||'', art:x.artistName||'', src:'lrclib',
      lrcTxt:x.syncedLyrics||x.plainLyrics
    }));
    if(!cands.length){
      tip.textContent='LRCLIB 没找到「'+kw+'」。可改关键词，或用「搜索歌词」走原接口。';
      list.innerHTML='<div class="lyric-pick-row" style="cursor:default">无结果 —— LRCLIB 暂无这首歌词</div>';
      return;
    }
    tip.textContent='LRCLIB：「'+kw+'」共 '+cands.length+' 个候选，点击选择：';
    list.innerHTML=cands.map(function(c,i){
      return '<div class="lyric-pick-row" data-i="'+i+'"><span class="s-no">'+(i+1)+'</span><span class="lp-name">'+esc(c.name)+'</span><span class="lp-art">'+esc(c.art)+'</span><span class="s-badge">LRCLIB</span></div>';
    }).join('');
    list._cand=cands;
  }catch(e){
    tip.textContent='LRCLIB 连接失败（'+(e&&e.message||'网络错误')+'），可改用「搜索歌词」。';
    list.innerHTML='<div class="lyric-pick-row" style="cursor:default">连接失败</div>';
  }
}
const lrclibBtn=$('lrcLRCLIB'); if(lrclibBtn) lrclibBtn.addEventListener('click',lrclibSearch);


