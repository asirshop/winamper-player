/* ---- 播放健康巡检（v1.9.5）----
   放在独立文件里纯粹是为了让 06-online.js 不超 650 行的模块上限；
   运行时与它共享同一个 IIFE 闭包，cacheUrl / pendingAutoPlay 等变量都可见。 */
/* ---- 播放健康巡检（v1.9.5 重写）----
   每 700ms 看一次，做三件事：
   ① 状态栏诚实：currentTime 真的在推进才写「播放中」，否则写「缓存中 N%」；
      以前只按 readyState 判，元素明明卡在 0 秒也一直显示「播放中」，用户没法判断；
   ② 起播门：网络流 6 秒还没起来，就停手把带宽全让给缓存，缓存完成自动接上 ——
      这就是「缓存的时候就停播等待、显示正在缓存」的做法，比假装在播诚实得多；
   ③ 停顿看门狗：blob 播到一半 currentTime 连续 4 秒不动 → 自动退回原生播放。 */
let __stallT=-1, __stallN=0, __waitSince=0, __radioStall=0;
function cachePctText(){
  if(!cacheUrl) return '';
  const mb=cacheGot>0?(' · '+(cacheGot/1048576).toFixed(1)+'MB'):'';
  return cacheTotal>0 ? (Math.min(99,Math.round(cacheGot*100/cacheTotal))+'%'+mb) : ('…'+mb);
}
setInterval(function(){
  const d=$('dStatus');
  /* 为缓存让路停播（pendingAutoPlay）期间也要报进度：这时 state.playing 已经是 false，
     若不特殊处理，界面会停在「已暂停/缓冲中…」，用户根本看不出它在缓存、更不知道缓存到哪了。 */
  if(pendingAutoPlay && cacheUrl && d && !state.playing){
    d.textContent='缓存中'+cachePctText();
    return;
  }
  if(!state.playing||!activeEl){ __stallT=-1; __stallN=0; __waitSince=0; return; }
  const el=activeEl; if(!el||!d) return;
  const t=el.currentTime||0;
  const advanced = __stallT<0 ? true : (t>__stallT+0.05);
  __stallT=t;
  __stallN = advanced ? 0 : __stallN+1;

  /* ①-b 电台停顿看门狗（v1.9.37）：直播流中途断流/卡死约 8 秒无进展，自动切备用线路 */
  if(el===audioB){
    const _rpl=currentPl(); const _rtr=_rpl&&state.track>=0?_rpl.tracks[state.track]:null;
    if(_rtr&&_rtr.kind==='radio'){
      /* v1.9.39：只有真的出过声（currentTime 往前走）才谈得上「中途卡住」。
         起播阶段本来就在缓冲，以前这里 8 秒就判卡住并换线，把慢启动的台反复掐断，
         表现成「一直缓冲中 + 不停提示线路不稳」，而蜻蜓官方 App 多等几秒就能播。 */
      if(advanced && t>0.05 && Date.now()-(_rtr.__radioAt||0)>1200){ _rtr.__radioStarted=true; _rtr.__radioFails=0; }
      if(_rtr.__radioStarted){
        /* v1.9.41：手机弱网下缓冲停顿 5.6 秒太敏感（正常抖动也会被当成卡死），
           放宽到 10.5 秒；同线路只给 1 次重连机会，仍卡就换线路。
           恢复播放后不再清零重连计数，否则坏线路会永远「重连—再卡—再重连」不换线。 */
        if(advanced) __radioStall=0; else __radioStall++;
        if(__radioStall>=15&&typeof radioFailover==='function'){
          __radioStall=0;
          if((_rtr.__radioReconnects||0)<1&&typeof radioReconnect==='function') radioReconnect(_rtr);
          else radioFailover(_rtr,'stall');
          return;
        }
      }else __radioStall=0;
    }else __radioStall=0;
  }else __radioStall=0;

  /* ② 起播门 */
  if(el===audioB && t<0.05 && (el.readyState||0)<2){
    if(!__waitSince) __waitSince=Date.now();
    else if(Date.now()-__waitSince>6000 && cacheUrl){
      __waitSince=0;
      pendingAutoPlay=true;
      state.playing=false;
      try{ el.pause(); }catch(e){}
      try{ setIcon(false); }catch(e){}
      d.textContent='缓存中'+cachePctText();
      toast('网络较慢，正在缓存这首，完成后会自动播放','warn');
      return;
    }
  } else __waitSince=0;

  /* ③ 停顿看门狗 */
  if(__stallN>=4){
    __stallN=0;
    if(el===audioO && el.getAttribute('data-blob')==='1' && opSrc){
      if(fallbackToStream('音源播放中断，已自动切回在线播放')) return;
    }
  }

  /* ① 状态栏 */
  const cur=d.textContent||'';
  const inBuf=(cur==='播放中'||cur==='Playing'||cur==='缓冲中…'||cur==='Buffering…'||/^缓冲中/.test(cur)||/^Buffering/.test(cur)||/^缓存中/.test(cur));
  if(el.readyState>=3){
    if(inBuf&&cur!=='播放中'&&advanced&&t>=0.05) d.textContent='播放中';
    /* 有数据但一秒多都没推进（play() 刚发出去、解码器还没吐第一帧）：别急着说「播放中」，
       先按实际能看到的进度如实报。这正是用户那句「显示播放中、进度一直是 0」的正面修法。 */
    if(cur==='播放中'&&(t<0.05||!advanced)&&__stallN>=2) d.textContent = cacheUrl?('缓存中'+cachePctText()):'缓冲中…';
    return;
  }
  if(!inBuf) return;
  if(cacheUrl){ d.textContent='缓存中'+cachePctText(); return; }
  let pct='';
  try{
    const b=el.buffered, du=el.duration;
    if(b&&b.length&&du&&isFinite(du)&&du>0){
      const e=b.end(b.length-1);
      if(e>0) pct=' '+Math.min(99,Math.round(e*100/du))+'%';
    }
  }catch(_){}
  d.textContent='缓冲中'+(pct||'…');
},700);
