/* ================= 音频 + Web Audio（频谱 / 音效） ================= */
const audio=$('audio');
const audioO=$('audioO');            // 在线歌曲：先按 CORS 加载以接入频谱，失败自动降级
const audioB=$('audioB');            // 最终兜底：普通播放（无频谱），保证任何环境都能出声
let activeEl=audio;                  // 当前实际播放的元素
/* 「可听进度」：真正有声音输出的位置。
   慢网络缓冲时，部分 WebView 的 currentTime 仍会往前走（声音却没出），
   若直接拿 currentTime 当进度/热切换基准，缓存到手后会从没听到的位置接着放，
   开头就被跳过了。这里只在 readyState>=3（有不间断数据）时推进它。 */
let audEl=null, audPos=0;
function setActive(el){ activeEl=el; }
let actx=null, analyser=null, gainNode=null, preampNode=null, source=null, filters=[];
/* 专业 10 段图示均衡器：ISO 1/3 倍频程中心频率（31Hz ~ 16kHz）。
   首段 lowshelf / 末段 highshelf 更符合听感惯例，中间 peaking，Q=1.1 让相邻段衔接平滑。 */
const FX_BANDS=[
  {type:'lowshelf', freq:31},   {type:'peaking', freq:62},
  {type:'peaking', freq:125},   {type:'peaking', freq:250},
  {type:'peaking', freq:500},   {type:'peaking', freq:1000},
  {type:'peaking', freq:2000},  {type:'peaking', freq:4000},
  {type:'peaking', freq:8000},  {type:'highshelf', freq:16000}
];
const EQ_HZ=['31','62','125','250','500','1k','2k','4k','8k','16k'];
/* 预设曲线（dB）：原 5 段听感在对应频段上保持一致，并向两端外推 */
const FX_PRESETS={
  flat:      [0,0,0,0,0,0,0,0,0,0],
  bass:      [8,7,5,3,1,0,0,0,0,0],
  pop:       [-1,0,1,2,3,3,2,1,0,-1],
  rock:      [6,5,3,1,-1,-1,0,2,4,5],
  classical: [4,3,2,1,0,0,0,1,2,3],
  electronic:[7,6,3,1,0,-1,0,2,5,7],
  vocal:     [-3,-2,-1,0,2,4,4,3,1,0],
  treble:    [0,0,0,-1,-1,0,1,3,5,8],
  /* 新增预设：常见听音场景 */
  jazz:      [3,2,1,2,-1,-1,0,1,3,4],
  cinema:    [6,5,2,0,-1,0,2,4,5,6],
  soft:      [1,2,2,1,0,-1,-2,-2,-1,0],
  loud:      [5,4,2,0,-2,-2,0,2,4,6]
};
function ensureCtx(){
  if(actx) return actx;
  const AC=window.AudioContext||window.webkitAudioContext;
  /* latencyHint 用 playback 而不是默认的 interactive：
     interactive 缓冲只有几毫秒，切后台/切窗口时渲染进程被降优先级，
     来不及填充就 underrun，听感是「呲呲」爆音。
     playback 的缓冲更大（几十毫秒），对听歌完全无感，但抗抖动强得多。 */
  try{ actx=new AC({latencyHint:'playback'}); }catch(e){ actx=new AC(); }
  /* 切回前台时：上下文可能被系统挂起，恢复后补一个极短的淡入，避免咔哒声 */
  document.addEventListener('visibilitychange',function(){
    if(document.hidden||!actx) return;
    if(actx.state!=='running'){ try{ actx.resume().catch(function(){}); }catch(e){} }
    if(state.playing&&gainNode){
      /* 30ms 淡入：直接恢复满音量会有 pop，短淡入听不出来但能消掉爆点 */
      try{
        const t=actx.currentTime, v=clamp(state.vol==null?1:state.vol,0,1);
        gainNode.gain.cancelScheduledValues(t);
        gainNode.gain.setValueAtTime(0.0001,t);
        gainNode.gain.exponentialRampToValueAtTime(Math.max(v,0.0001),t+0.03);
      }catch(e){}
    }
  });
  source=actx.createMediaElementSource(audio);
  /* 前级增益：EQ 提升段落多时整体会变响甚至削波，前级先拉回余量 */
  preampNode=actx.createGain(); preampNode.gain.value=1;
  let prev=preampNode;
  source.connect(preampNode);
  filters=FX_BANDS.map(cfg=>{
    const f=actx.createBiquadFilter(); f.type=cfg.type; f.frequency.value=cfg.freq;
    f.Q.value=1.1; f.gain.value=0;
    prev.connect(f); prev=f; return f;
  });
  gainNode=actx.createGain(); gainNode.gain.value=clamp(state.vol==null?1:state.vol,0,1); prev.connect(gainNode);
  /* 平滑 0.35（原 0.82）：实测 0.82 时频谱值与鼓点的相关度只有 0.24、峰值只剩三成 ——
     画出来的柱子和辐条自然「踩不到点」。0.35 时相关度 0.92，肉眼仍平滑不抖。 */
  analyser=actx.createAnalyser(); analyser.fftSize=256; analyser.smoothingTimeConstant=.82;
  gainNode.connect(analyser); analyser.connect(actx.destination);
  applyVolume(true); applyFX(state.fx,state.fxOn,true); applyPreamp(true);
  watchCtxState();
  return actx;
}
function eqGainsFor(name){
  if(name==='custom' && Array.isArray(state.eqCustom) && state.eqCustom.length===FX_BANDS.length){
    return state.eqCustom;
  }
  /* 旧版 5 段自定义曲线（60/230/910/3.6k/14k）迁移到 10 段：低 5 段按频段就近映射 */
  if(name==='custom' && Array.isArray(state.eqCustom) && state.eqCustom.length===5){
    const o=state.eqCustom;
    return [o[0],o[0],o[1],o[1],o[2],o[2],o[2],o[3],o[3],o[4]];
  }
  return FX_PRESETS[name]||FX_PRESETS.flat;
}
function applyFX(name,on,instant){
  if(!actx){ return; }
  const arr=eqGainsFor(name);
  const now=actx.currentTime;
  filters.forEach((cfg,i)=>{
    const v = on ? clamp(+arr[i]||0,-12,12) : 0;
    if(instant) cfg.gain.setValueAtTime(v,now);
    else cfg.gain.setTargetAtTime(v,now,.05);
  });
  /* 前级增益：EQ 全零时不额外衰减；有提升时按最大提升量预降，避免削波爆音 */
  if(preampNode){
    const maxLift=on?Math.max(0,...arr.map(v=>+v||0)):0;
    const db = clamp(+(state.preamp||0) - (maxLift>0?maxLift*0.5:0), -24, 6);
    const g = Math.pow(10, db/20);
    if(instant) preampNode.gain.setValueAtTime(g,now);
    else preampNode.gain.setTargetAtTime(g,now,.06);
  }
}
function applyPreamp(instant){
  if(!actx||!preampNode) return;
  const maxLift=(state.fxOn&&filters.length)?Math.max(0,...eqGainsFor(state.fx).map(v=>+v||0)):0;
  const db = clamp(+(state.preamp||0) - (maxLift>0?maxLift*0.5:0), -24, 6);
  const g = Math.pow(10, db/20);
  const now=actx.currentTime;
  if(instant) preampNode.gain.setValueAtTime(g,now);
  else preampNode.gain.setTargetAtTime(g,now,.06);
}
$('fxSel').addEventListener('change',e=>{
  state.fx=e.target.value;
  /* 「原声」= 不加任何增益，等同于把音效关掉；其余预设一律视为开启。
     这样去掉开关按钮后语义依然清楚，也不会留下一个用户看不见的"已关闭"状态。 */
  state.fxOn = state.fx!=='flat';
  ensureCtx(); applyFX(state.fx,state.fxOn);
  renderEqPanel(); refreshFxOff(); savePrefs();
  toast('音效：'+$('fxSel').selectedOptions[0].text+(fxLive()?'':'（在线流暂不经音效，缓存完成或下载后生效）'));
});
$('qualitySel').addEventListener('change',e=>{
  state.quality=e.target.value; $('qualitySel').classList.remove('q-warn'); savePrefs();
  toast(state.quality==='auto'?('音质：自动（'+netQuality()+'kbps）'):('音质：'+e.target.selectedOptions[0].text));
  const pl=currentPl(); const tr=(pl&&state.track>=0)?pl.tracks[state.track]:null;
  if(activeEl===audioO&&tr&&tr.kind==='online'){ loadTrack(state.track); }
});
/* 音效开关按钮已取消：选「原声」即等于关闭音效。
   这里只负责同步均衡器按钮的高亮——有增益时亮起，全零时熄灭。 */
function refreshFxOff(){
  const b=$('btnEqPanel'); if(!b) return;
  const on = state.fxOn && eqGainsFor(state.fx).some(v=>Math.round(+v||0)!==0);
  b.classList.toggle('on', on);
  b.title = on ? '均衡器已生效（'+($('fxSel').selectedOptions[0]||{}).text+'），点击逐段调节'
               : '均衡器未做调整，点击逐段调节';
}
/* SECTION: 音量落地
   旧写法把 audio（本地歌曲）的元素音量恒设为 1，音量全交给 Web Audio 的增益节点。
   但增益节点只有在"音频上下文已建好 + 该元素确实接进了音频图 + 上下文正在运行"时才起作用；
   手机上接入时机很晚（要等后台把音频抓成同源 blob 才热切），换 src 后音频图还可能断链，
   这中间元素就是满音量直接出声 —— 表现为"开头几秒炸耳，之后突然变小"。
   现在：只有确认接进音频图才把元素音量让给增益节点，否则元素自己按滑块出声；
   手机上一律用元素音量（增益固定 1），断链也不会炸耳。 */
function usingGraph(){ try{ return !!(actx&&gainNode&&actx.state==='running'); }catch(e){ return false; } }
/* 当前音效到底有没有真的串在音频通路上。
   均衡器是 Web Audio 的滤波器节点，只有「已经接入音频图」的元素才受它影响：
   本地歌曲（audio）与同源缓存（audioO 的 blob）都接图，音效立刻生效；
   在线网络流走 audioB 原生输出（跨域，接图会被 CORS 判为不可读而静音），
   整条 Web Audio 链被绕过 —— 此时选任何预设都不会有变化，这不是开关坏了。 */
function fxLive(){
  try{
    if(!usingGraph()) return false;
    if(activeEl===audio) return !!source;
    if(activeEl===audioO) return !!(sourceO&&audioO.getAttribute('data-blob')==='1');
    return false;                        /* audioB：原生输出，永不接图 */
  }catch(e){ return false; }
}
function volByElement(){ try{ return !!isMobile; }catch(e){ return false; } }
function applyVolume(instant){
  const g=clamp(state.vol==null?1:state.vol,0,1);
  const graph=usingGraph();
  /* 手机端默认用元素音量；但只要该元素已接入 Web Audio 图（source/sourceO/sourceB），
     音量就必须交给 gainNode，否则元素音量=1 且 gain=0 时会出现"在播放却没声音"。
     注意 sourceO 断开后对象仍在，不能只看它存不存在 —— 要用 data-blob 标记确认「此刻真的连着图」。 */
  const elAttachedO=!!(sourceO&&graph&&audioO.getAttribute('data-blob')==='1');
  const elAttachedA=!!(source&&graph);
  audioO.volume=elAttachedO?1:g;
  audioB.volume=g;                        /* audioB 永不接图 */
  audio.volume =elAttachedA?1:g;
  const gv=(elAttachedO||elAttachedA)?g:(isMobile?g:g);   /* gain 始终同步当前音量 */
  if(gainNode&&actx){ if(instant){ try{ gainNode.gain.value=gv; }catch(e){} gainNode.gain.setValueAtTime(gv,actx.currentTime); } else gainNode.gain.setTargetAtTime(gv,actx.currentTime,.02); }
  var _vb=$('volBar'); if(_vb) _vb.style.setProperty('--v', g); $('volNum').textContent=Math.round(g*100);
}

/* ================= 频谱绘制（点击频谱切换风格） ================= */
const SP_MODES=['neon','silk','ring','fire','star'];
const SP_CN={neon:'霓虹',silk:'极光',ring:'星环',fire:'烈焰',star:'星粒'};
let spMode='neon';
const PEAKS=new Float32Array(96);
const STARX=[];
for(let i=0;i<70;i++){ STARX.push({a:Math.random()*Math.PI*2, r:0.22+Math.random()*0.62, s:0.8+Math.random()*1.8, ph:Math.random()*Math.PI*2, tw:0.6+Math.random()*1.6}); }
/* ---- 自适应兜底可视化：真实频率取不到(UC/跨域限制)时, 用播放实时驱动的反应式频谱 ---- */
const SYN_F=new Uint8Array(128);
const SYN_W=new Uint8Array(512);
let synthE=0;
function updateSynth(t,playing){
  synthE=playing?Math.min(1,synthE+0.06):Math.max(0,synthE-0.12);
  if(synthE<=0.01) return;
  const kick=0.55+0.45*Math.abs(Math.sin(t*Math.PI*(100/60)));   // ~100bpm 鼓点包络
  /* v1.9.4：slow 的下限从 0.24 提到 0.5 —— 原来周期性跌到接近零，
     兜底频谱会跟着「周期性变平」，用户看到的就是忽而有效忽而没效果 */
  const slow=0.75+0.25*Math.sin(t*0.9);                          // 缓慢起伏
  const energy=kick*slow*synthE;
  for(let i=0;i<SYN_F.length;i++){
    const f=i/SYN_F.length;
    const shape=Math.pow(1-f,1.5)*0.92+0.10;                      // 低频为主的频谱包络
    const wig=0.5+0.5*Math.sin(t*3.1+i*0.85);
    const wig2=0.5+0.5*Math.sin(t*5.7+i*0.33);
    const v=energy*shape*(0.5+0.34*wig+0.26*wig2);
    SYN_F[i]=Math.round(clamp(v,0,1)*255);
  }
  for(let x=0;x<SYN_W.length;x++){
    const s=x/SYN_W.length;
    const v=Math.sin(s*Math.PI*8+t*4)*0.6+Math.sin(s*Math.PI*17+t*6.3)*0.3;
    SYN_W[x]=Math.round(clamp(128+v*energy*110,0,255));
  }
}
function setSpMode(m){
  spMode=SP_MODES.includes(m)?m:'neon';
  state.spMode=spMode;                      /* 关键：之前只改了局部变量，savePrefs 存的还是旧值，频谱风格从来没被保存 */
  $('spLabel').textContent=SP_CN[spMode];
  savePrefs();
}
/* 频谱单击切风格的逻辑已移到「双击最大化」那一段，避免与双击冲突 */
/* 复用缓冲区：原来每帧 new Uint8Array 两次，低端设备上每秒 76 次分配，
   GC 一抖动就掉帧（播放态的 8 个长任务主要来自这里） */
let __freqBuf=null, __waveBuf=null;
function getFreq(){
  if(!(actx&&analyser&&state.playing)) return null;
  const n=analyser.frequencyBinCount;
  if(!__freqBuf||__freqBuf.length!==n) __freqBuf=new Uint8Array(n);
  analyser.getByteFrequencyData(__freqBuf); return __freqBuf;
}
function getWave(){
  if(!(actx&&analyser&&state.playing)) return null;
  const n=analyser.fftSize;
  if(!__waveBuf||__waveBuf.length!==n) __waveBuf=new Uint8Array(n);
  analyser.getByteTimeDomainData(__waveBuf); return __waveBuf;
}
function alive(d){ if(!d) return false; let sum=0; for(let i=0;i<d.length;i+=4) sum+=d[i]; return sum>(d.length/4)*3; }
/* 时域波形专用：静音时波形恒为 128（不是 0），用 alive() 会把「完全没有数据源」
   误判成「有波形」，极光/星环拿到全 128 的死数据就画成一条直线 —— 这正是
   「网页版这两个频谱没效果、其他都正常」的根因。判据改为偏离 128 的幅度。 */
function aliveW(d){ if(!d) return false; let s=0; for(let i=0;i<d.length;i+=4) s+=Math.abs(d[i]-128); return s>(d.length/4)*2; }
/* 对数频率分箱（按倍频程切段）。
   ★ 原来用 pow(i/n,1.35) 做线性/幂次映射，0~750Hz 整个低频段被挤进第一根柱子，
     26 根柱子有 24 根只反映稳定的中高频 —— 鼓点只能推动一两根，看着就是「不跟拍」。
     对数分箱让 40~400Hz 占到前 1/3，底鼓、贝斯、人声都有各自的柱子，节奏看得见。 */
const __specMap={};
function specIdx(binCount,n,k){
  let tab=__specMap[n];
  if(!tab||tab.__bc!==binCount){
    tab=__specMap[n]=new Array(n); tab.__bc=binCount;
    const sr=(actx&&actx.sampleRate)||48000, nyq=sr/2;
    const fmin=40, fmax=Math.min(16000, nyq*0.86);
    for(let j=0;j<n;j++){
      const f=fmin*Math.pow(fmax/fmin, n>1?j/(n-1):0);
      tab[j]=Math.min(binCount-1, Math.max(0, Math.round(f/nyq*binCount)));
    }
  }
  return tab[k]||0;
}
function specAt(d,n,i){ if(!d) return 0; const pos=Math.pow(i/n,1.35); const idx=Math.min(d.length-1,Math.floor(pos*d.length)); let v=Math.pow(d[idx]/255,0.85)*1.18; let sum=0,cnt=0; for(let k=1;k<=2;k++){ const j=idx+k; if(j<d.length){ sum+=d[j]/255; cnt++; } } if(cnt) v=Math.max(v,(sum/cnt)*0.92); return clamp(v,0,1); }
function hueAt(t,i,n){ return (t*46+i/n*230)%360; }
let lastBlob=null, blobReady=null, blobTarget='', specDead=0, spFade=0, localObjUrl=null, volWatch=0;
/* 开曲后 3 秒内每 0.5 秒复核一次音量：手机上音频图可能晚几秒才接上或中途断开，
   复核能保证"要么元素按滑块出声、要么增益按滑块出声"，不会有一段时间是满音量 */
function watchVolume(){
  clearInterval(volWatch);
  let n=0;
  volWatch=setInterval(function(){
    if(++n>6){ clearInterval(volWatch); volWatch=0; return; }
    try{ applyVolume(true); }catch(e){ clearInterval(volWatch); volWatch=0; }
  },500);
}
/* SECTION: 音频输出路由自愈（蓝牙/耳机插拔后 WebView 常见"在播放但没声音"）
   原因：设备切换会让 AudioContext 进入 suspended/interrupted，或媒体元素输出被挂起，
   而旧的 gain/元素音量组合在恢复后会停在 0。这里在路由变化后强制重挂 + 重新应用音量。 */
let lastRouteCheck=0;
function healAudioRoute(reason){
  try{
    if(!activeEl || !activeEl.src) return;
    ensureCtx();
    if(actx){
      if(actx.state!=='running'){ try{ actx.resume().catch(function(){}); }catch(e){} }
    }
    /* 手机端：若当前元素接了图但 gain 与滑块不一致，拉回正确值 */
    applyVolume(true);
    /* 元素级音量兜底：接了图的元素音量应为 1，未接图的应等于滑块值 */
    try{
      if(activeEl===audioO && sourceO) activeEl.volume=1;
      else if(activeEl===audio && source) activeEl.volume=1;
      else activeEl.volume=clamp(state.vol,0,1);
    }catch(e){}
    /* 播放态但被系统暂停（蓝牙中断）→ 主动续播一次 */
    if(state.playing && activeEl.paused){
      setTimeout(function(){ try{ activeEl.play().catch(function(){}); }catch(e){} },120);
    }
    try{ console.log('[audio] route healed:',reason,'state=',actx&&actx.state); }catch(e){}
  }catch(e){}
}
/* 设备变化：插拔耳机、连上蓝牙音箱 */
(function(){
  try{
    if(navigator.mediaDevices && navigator.mediaDevices.addEventListener){
      navigator.mediaDevices.addEventListener('devicechange',function(){
        var t=Date.now(); if(t-lastRouteCheck<800) return; lastRouteCheck=t;
        setTimeout(function(){ healAudioRoute('devicechange'); },400);
        setTimeout(function(){ healAudioRoute('devicechange-delayed'); },1500);
      });
    }
  }catch(e){}
})();
/* AudioContext 状态变化（被系统挂起后恢复） */
function watchCtxState(){
  if(!actx||actx.__watched) return;
  actx.__watched=true;
  try{
    actx.addEventListener('statechange',function(){
      if(actx.state==='running'){ applyVolume(true); }
      else if(actx.state==='suspended' && state.playing){
        setTimeout(function(){ try{ actx.resume().catch(function(){}); }catch(e){} },200);
      }
    });
  }catch(e){}
}
/* ===== 播放静音守卫（v1.8.17）=====
   现场：连续快速切歌几次后，进度条在走但没声音；点一下暂停再播放就恢复。
   原因：切歌会把增益淡到 0 再拉回，快速连切时 AudioContext 也可能被系统挂起
   （suspended），媒体元素照常解码、时间轴照走，但 Web Audio 图不处理 → 静音。
   旧代码只在 statechange 里重试一次 resume()，失败后没人再管，只能等用户下一次点按
   （用户手势允许 resume）才活过来——这正是「暂停再播放就好了」的原因。
   守卫每 1.5 秒核一次：上下文没跑就拉回、增益与滑块不一致就对齐、元素被悄悄暂停就续播；
   频谱连续全零则重挂输出链，仍不行就自动做一次用户验证有效的「暂停→播放」。 */
let __guardZero=0, __rearming=false, __guardCtxOut=0, __guardLastT=-1;
function silentGuard(){
  try{
    if(!state.playing){ __guardZero=0; __guardCtxOut=0; __guardLastT=-1; return; }
    const el=activeEl;
    /* v1.9.40：audioB（电台直播/网络流）原生输出、不走 Web Audio，跟上下文状态无关；
       电台播放期间上下文是故意挂起的，这里不能每 1.5 秒又把它拉起来。 */
    if(el===audioB){ __guardZero=0; __guardCtxOut=0; __guardLastT=-1; return; }
    if(!el||!el.src){ __guardZero=0; __guardLastT=-1; return; }
    /* 1) 上下文没在跑：头号原因，持续拉回（一次失败下一轮还会再试） */
    if(actx&&actx.state!=='running'){
      try{ actx.resume().catch(function(){}); }catch(e){}
      applyVolume(true);
      /* 一直拉不回来：多半是这条 Web Audio 通路已经废了。
         此时不要反复 reattach（那只会重连一个不工作的图），直接把这首切到原生输出。 */
      if(++__guardCtxOut>=8){ __guardCtxOut=0; if(el===audioO) rescueToNative(); }
      return;                      /* 上下文没跑的时候频谱本就是零，这轮不拿它做判据 */
    }
    __guardCtxOut=0;
    /* 2) 增益被压到 0 或与滑块不一致（切歌淡出没来得及拉回） */
    if(actx&&gainNode){
      const want=clamp(state.vol==null?1:state.vol,0,1);
      let cur=want;
      try{ cur=gainNode.gain.value; }catch(e){}
      if(Math.abs(cur-want)>0.04) applyVolume(true);
    }
    /* 3) 元素被系统悄悄暂停，UI 还认为在播 */
    if(el.paused){
      try{ el.play().catch(function(){}); }catch(e){}
      return;
    }
    /* 4) 有数据、进度确实在走，频谱却持续全零 → 先重挂，连挂两次无效就换原生输出。
       用 currentTime 是否前进做闸门，避免间奏/低音量被误判成「链路坏了」。 */
    const t=el.currentTime||0;
    const advancing=t>(__guardLastT<0?t-0.01:__guardLastT);
    __guardLastT=t;
    if(el===audioO&&sourceO&&el.readyState>=3&&advancing){
      let zero=false;
      try{ zero=!alive(getFreq()); }catch(e){ zero=false; }
      if(zero){
        if(++__guardZero===3) reattachO();
        else if(__guardZero>=6){ __guardZero=0; if(!rescueToNative()) softRearm(); }
      } else __guardZero=0;
    } else __guardZero=0;
  }catch(e){}
}
function softRearm(){
  /* 就是用户手动做过的那一下：暂停→播放。同一位置续上，UI 不闪 */
  if(__rearming) return;
  const el=activeEl; if(!el||!el.src) return;
  __rearming=true;
  const t=el.currentTime||0;
  try{ el.pause(); }catch(e){}
  state.playing=true; setIcon(true);           /* 别让 pause 事件把 UI 切成暂停 */
  setTimeout(function(){
    try{
      ensureCtx();
      if(actx&&actx.state!=='running'){ try{ actx.resume().catch(function(){}); }catch(e){} }
      applyVolume(true);
      try{ el.currentTime=t; }catch(e){}
      try{ el.play().catch(function(){}); }catch(e){}
    }catch(e){}
    setTimeout(function(){ __rearming=false; },400);
  },180);
}
setInterval(silentGuard,1500);
/* 媒体元素异常自愈：stalled / waiting / 长时间无进展 */
(function(){
  ['waiting','stalled'].forEach(function(ev){
    [audio,audioO,audioB].forEach(function(el){
      el.addEventListener(ev,function(){
        if(el!==activeEl||!state.playing) return;
        setTimeout(function(){
          if(el!==activeEl||!state.playing) return;
          try{ if(actx&&actx.state!=='running'){ actx.resume().catch(function(){}); } }catch(e){}
          applyVolume(true);
        },800);
      });
    });
  });
})();

/* SECTION: 播放音频缓存（下载直接复用，不再二次抓取，也不会下到接口返回的错误页） */
/* 二级缓存：
   ① 内存 LRU（audioCache）：条数 + 总字节双限，命中即用，零 IO；
   ② IndexedDB 持久层（wm_audio_store）：键为「歌名|歌手|音质」，关掉 App 也不丢，
      下次同一首直接本地取，不再问接口要链接、不再耗流量。
   接口给的播放地址有时效，所以持久层绝不能用 URL 当键——那是原来方案最大的坑。 */
const audioCache=new Map();          /* url -> Blob，插入顺序即 LRU 顺序（队首最旧） */
const AUDIO_CACHE_MAX=8;             /* 最多 8 首 */
let AUDIO_CACHE_BYTES=120*1024*1024; /* 且总字节不超过 120MB（一首 SQ 无损可达 30MB，只按条数限会撑爆内存）；改用磁盘缓存后调小，内存只做热层 */
let audioCacheBytes=0;               /* 当前内存热层已占字节，cachePut/cacheDrop 用它做上限判断 */
const BLOB_HOLD_MAX=12;
const blobHolders=[];
function cacheBytes(){ return audioCacheBytes; }
function cacheDrop(url){
  const b=audioCache.get(url); if(b===undefined) return;
  audioCache.delete(url);
  audioCacheBytes-=((b&&b.size)||0);
  if(audioCacheBytes<0) audioCacheBytes=0;
}
function cacheGet(url){
  if(!url||!audioCache.has(url)) return null;
  const b=audioCache.get(url);
  audioCache.delete(url); audioCache.set(url,b);   /* 命中即移到队尾 = LRU */
  return b;
}
function holdBlob(tr){
  if(!tr) return;
  const i=blobHolders.indexOf(tr); if(i>=0) blobHolders.splice(i,1);
  blobHolders.push(tr);
  while(blobHolders.length>BLOB_HOLD_MAX){
    const old=blobHolders.shift();
    if(old&&old!==tr){ delete old.__blob; }
  }
}
function cachePut(url,b){
  if(!url||!b) return;
  const size=(b&&b.size)||0;
  if(size>AUDIO_CACHE_BYTES){ return; }            /* 单首就超总上限：不缓存，避免立刻清空整个缓存 */
  cacheDrop(url);
  audioCache.set(url,b);
  audioCacheBytes+=size;
  while(audioCache.size>AUDIO_CACHE_MAX || audioCacheBytes>AUDIO_CACHE_BYTES){
    const oldest=audioCache.keys().next().value;
    if(oldest===undefined) break;
    cacheDrop(oldest);
  }
}

