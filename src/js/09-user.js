/* ================= 用户档案 ================= */
$('btnUser').addEventListener('click',()=>{ renderProfileSel(); refreshRenameName(); $('userMask').classList.add('show'); updateFsUi(); renderCacheUI(); refreshCacheUIAsync(); });
$('btnCloseUser').addEventListener('click',()=>$('userMask').classList.remove('show'));
$('userMask').addEventListener('click',e=>{ if(e.target===$('userMask')) $('userMask').classList.remove('show'); });

/* ================= 定时关闭（睡眠定时） ================= */
let sleepTimer=null, sleepEndAt=0, sleepTickTimer=null, sleepAfterTrack=false;

function sleepClear(){
  if(sleepTimer){ clearTimeout(sleepTimer); sleepTimer=null; }
  if(sleepTickTimer){ clearInterval(sleepTickTimer); sleepTickTimer=null; }
  sleepEndAt=0; sleepAfterTrack=false;
  const el=$('sleepLeft'); if(el) el.textContent='';
  const b=$('btnSleep'); if(b) b.classList.remove('on');
}
function sleepSet(min){
  sleepClear();
  if(!min) { toast('定时关闭已取消'); return; }
  sleepEndAt=Date.now()+min*60000;
  const b=$('btnSleep'); if(b) b.classList.add('on');
  const tick=function(){
    const left=Math.max(0, sleepEndAt-Date.now());
    const m=Math.floor(left/60000), s=Math.floor(left%60000/1000);
    const el=$('sleepLeft');
    if(el) el.textContent = left>0 ? (m>0? m+'′' : s+'″') : '';
    if(left<=0){ sleepClear(); sleepFadeOut(); }
  };
  tick();
  sleepTickTimer=setInterval(tick, 1000);
  sleepTimer=setTimeout(function(){ sleepClear(); sleepFadeOut(); }, min*60000);
  toast('将在 '+min+' 分钟后停止播放','ok');
}
/* 停止前先渐弱到 0 再暂停，避免睡梦中被"啪"地静音 */
function sleepFadeOut(){
  const ctl=audioO||audio;
  const from=state.vol==null?1:state.vol;
  const t0=Date.now(), DUR=2500;
  toast('定时时间到，正在停止播放…','warn');
  const step=function(){
    const k=Math.min(1,(Date.now()-t0)/DUR);
    const v=from*(1-k);
    try{
      if(actx&&gainNode) gainNode.gain.setTargetAtTime(v,actx.currentTime,.05);
      else ctl.volume=v;
    }catch(e){}
    if(k<1) requestAnimationFrame(step);
    else{
      try{ audio.pause(); audioO.pause(); audioB.pause(); }catch(e){}
      state.playing=false;
      applyVolume(true);
      updateDisplay();
      toast('已停止播放','ok');
    }
  };
  requestAnimationFrame(step);
}
if($('btnSleep')){
  $('btnSleep').addEventListener('click',function(){
    const cur=sleepEndAt? Math.max(1,Math.round((sleepEndAt-Date.now())/60000)) : 0;
    const items=[
      {t:'取消定时', on:!sleepEndAt&&!sleepAfterTrack, fn:function(){ sleepSet(0); }},
      {t:'15 分钟后停止', fn:function(){ sleepSet(15); }},
      {t:'30 分钟后停止', fn:function(){ sleepSet(30); }},
      {t:'60 分钟后停止', fn:function(){ sleepSet(60); }},
      {t:'90 分钟后停止', fn:function(){ sleepSet(90); }},
      {t:'播完当前这首后停止', on:sleepAfterTrack, fn:function(){
        sleepClear(); sleepAfterTrack=true;
        $('btnSleep').classList.add('on'); $('sleepLeft').textContent='末';
        toast('将在当前曲目播完后停止');
      }}
    ];
    sleepMenu(items, cur>0 ? ('还剩约 '+cur+' 分钟') : '');
  });
}
function sleepMenu(items, sub){
  closeSleepMenu();
  const mask=document.createElement('div'); mask.className='menu-mask'; mask.id='sleepMask';
  const menu=document.createElement('div'); menu.className='row-menu';
  if(sub){ const h=document.createElement('span'); h.className='rm-name'; h.textContent=sub; menu.appendChild(h); }
  items.forEach(it=>{
    const b=document.createElement('button'); b.textContent=it.t;
    if(it.on) b.style.color='var(--accent-hi)';
    b.addEventListener('click',ev=>{ ev.stopPropagation(); closeSleepMenu(); it.fn(); });
    menu.appendChild(b);
  });
  document.body.appendChild(mask); document.body.appendChild(menu);
  const r=$('btnSleep').getBoundingClientRect(), mr=menu.getBoundingClientRect();
  let top=r.top-mr.height-6; if(top<8) top=r.bottom+6;
  let left=Math.min(Math.max(8,r.left-20), Math.max(8, window.innerWidth-mr.width-8));
  menu.style.top=Math.round(top)+'px'; menu.style.left=Math.round(left)+'px';
  /* 兜底：极窄屏下按钮换行后位置可能仍越界，按实际渲染结果再压回可视区一次 */
  const after=menu.getBoundingClientRect();
  if(after.right>window.innerWidth-8) menu.style.left=Math.max(8, window.innerWidth-after.width-8)+'px';
  if(after.bottom>window.innerHeight-8) menu.style.top=Math.max(8, window.innerHeight-after.height-8)+'px';
  const dismiss=function(ev){ if(ev.target===mask) closeSleepMenu(); };
  mask.addEventListener('click',dismiss);
}
function closeSleepMenu(){
  const m=$('sleepMask'); if(m&&m.parentNode) m.parentNode.removeChild(m);
  const menus=document.querySelectorAll('body > .row-menu');
  menus.forEach(function(x){
    if(x.querySelector('button')&&/停止|取消定时/.test(x.textContent)) x.parentNode.removeChild(x);
  });
}
if($('btnFavNow')){
  $('btnFavNow').addEventListener('click',function(){
    const pl=currentPl();
    const tr=(state.track>=0&&pl)?pl.tracks[state.track]:null;
    if(!tr){ toast('还没有正在播放的歌曲','warn'); return; }
    toggleFav(tr);
    updateDisplay();
  });
}
/* 曲目结束时若设了"播完停止"，就在这里停下 */
document.addEventListener('puremtrackended', function(){
  if(sleepAfterTrack){ sleepClear(); toast('当前曲目已播完，按设定停止播放','ok'); audio.pause(); state.playing=false; updateDisplay(); }
});

/* ================= 均衡器面板 ================= */
const EQ_PRESET_LIST=[
  ['flat','原声'],['bass','低音增强'],['pop','流行'],['rock','摇滚'],
  ['classical','古典'],['electronic','电子'],['vocal','人声清晰'],['treble','高音增强'],
  ['jazz','爵士'],['cinema','影院'],['soft','柔和'],['loud','响度'],['custom','自定义']
];
/* ---- 频响曲线：用真实 Biquad 滤波器的 getFrequencyResponse 叠加 10 段增益 ---- */
let __eqCalcCtx=null, __eqCalcNodes=null;
function eqCurveNodes(){
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC) return null;
  if(!__eqCalcCtx){ try{ __eqCalcCtx=new AC(); }catch(e){ return null; } }
  if(!__eqCalcNodes){
    __eqCalcNodes=FX_BANDS.map(cfg=>{
      const f=__eqCalcCtx.createBiquadFilter();
      f.type=cfg.type; f.frequency.value=cfg.freq; f.Q.value=1.1;
      return f;
    });
  }
  return __eqCalcNodes;
}
function drawEqCurve(){
  const cv=$('eqCurve'); if(!cv) return;
  const W=cv.clientWidth||500, H=90, dpr=Math.min(window.devicePixelRatio||1,2);
  if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){ cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr); }
  const ctx=cv.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,W,H);
  const gains=eqGainsFor(state.fx).map(v=>state.fxOn?(+v||0):0);
  /* 频轴：20Hz ~ 20kHz 对数刻度，100 个采样点 */
  const NF=100, fMin=20, fMax=20000;
  const freqArr=new Float32Array(NF);
  for(let k=0;k<NF;k++) freqArr[k]=fMin*Math.pow(fMax/fMin, k/(NF-1));
  const nodes=eqCurveNodes();
  const total=new Float32Array(NF);
  if(nodes){
    const mag=new Float32Array(NF), ph=new Float32Array(NF);
    nodes.forEach((f,i)=>{
      f.gain.value=gains[i]||0;
      f.getFrequencyResponse(freqArr,mag,ph);
      for(let k=0;k<NF;k++) total[k]+=(gains[i]||0)===0?0:(20*Math.log10(Math.max(mag[k],1e-6)));
    });
  }
  /* 坐标：±14dB 满量程；y=中线上正上负下 */
  const y0=H/2, scale=(H/2-6)/14;
  const X=k=>k/(NF-1)*(W-8)+4;
  const Y=db=>y0-clamp(db,-14,14)*scale;
  /* 0dB 基线 + ±6/12 参考线 */
  ctx.strokeStyle='rgba(255,255,255,.12)'; ctx.lineWidth=1;
  [0,6,-6,12,-12].forEach(db=>{
    ctx.beginPath(); ctx.moveTo(4,Y(db)); ctx.lineTo(W-4,Y(db)); ctx.stroke();
  });
  /* 曲线：填充 + 描边 */
  ctx.beginPath();
  for(let k=0;k<NF;k++){ const x=X(k), y=Y(total[k]); k===0?ctx.moveTo(x,y):ctx.lineTo(x,y); }
  ctx.lineTo(W-4,y0); ctx.lineTo(4,y0); ctx.closePath();
  ctx.fillStyle=getComputedStyle(document.body).getPropertyValue('--accent-soft').trim()||'rgba(80,160,255,.18)';
  ctx.fill();
  ctx.beginPath();
  for(let k=0;k<NF;k++){ const x=X(k), y=Y(total[k]); k===0?ctx.moveTo(x,y):ctx.lineTo(x,y); }
  ctx.strokeStyle=getComputedStyle(document.body).getPropertyValue('--accent-hi').trim()||'#4fa0ff';
  ctx.lineWidth=2; ctx.stroke();
  /* 段落标记点 */
  nodes && gains.forEach((g,i)=>{
    const fx=FX_BANDS[i].freq;
    const k=Math.round(Math.log(fx/fMin)/Math.log(fMax/fMin)*(NF-1));
    ctx.beginPath(); ctx.arc(X(k),Y(total[k]),2.6,0,Math.PI*2);
    ctx.fillStyle=g>0?'#5fe08a':(g<0?'#ff8a7a':'rgba(255,255,255,.55)');
    ctx.fill();
  });
}
function syncEqPreampUI(){
  const inp=$('eqPreamp'), val=$('eqPreampVal');
  if(inp) inp.value=Math.round(+state.preamp||0);
  if(val) val.textContent=(state.preamp>0?'+':'')+Math.round(+state.preamp||0)+' dB';
}
function buildEqPanel(){
  const wrap=$('eqBands'); if(!wrap||wrap.dataset.built) return;
  wrap.dataset.built='1';
  wrap.innerHTML=EQ_HZ.map((hz,i)=>
    '<div class="eq-band">'
    + '<span class="eq-val" data-eqv="'+i+'">0</span>'
    + '<input class="eq-slider" type="range" min="-12" max="12" step="1" value="0" data-eq="'+i+'" aria-label="'+hz+'Hz">'
    + '<span class="eq-hz">'+hz+'</span>'
    + '</div>'
  ).join('');
  wrap.querySelectorAll('input[data-eq]').forEach(inp=>{
    inp.addEventListener('input',function(){
      const i=+this.dataset.eq, v=+this.value;
      if(!Array.isArray(state.eqCustom)||state.eqCustom.length!==FX_BANDS.length){
        state.eqCustom=eqGainsFor(state.fx).slice();
      }
      state.eqCustom[i]=v;
      state.fx='custom';
      const lab=wrap.querySelector('[data-eqv="'+i+'"]'); if(lab) lab.textContent=(v>0?'+':'')+v;
      markEqPreset('custom');
      if($('fxSel')) $('fxSel').value='custom';
      ensureCtx(); state.fxOn=true; applyFX('custom',true); refreshFxOff();
      drawEqCurve();
    });
  });
  /* 前级增益滑块（只绑一次） */
  const pa=$('eqPreamp');
  if(pa&&!pa.dataset.built){
    pa.dataset.built='1';
    pa.addEventListener('input',function(){
      state.preamp=+this.value;
      syncEqPreampUI();
      ensureCtx(); applyPreamp(false);
      savePrefs();
    });
  }
}
function markEqPreset(name){
  document.querySelectorAll('#eqPresets button').forEach(b=>{
    b.classList.toggle('on', b.dataset.p===name);
  });
}
function renderEqPanel(){
  const wrap=$('eqPresets'); if(!wrap) return;
  if(!wrap.dataset.built){
    wrap.dataset.built='1';
    wrap.innerHTML=EQ_PRESET_LIST.map(([k,t])=>
      '<button data-p="'+k+'">'+t+'</button>').join('');
    wrap.querySelectorAll('button').forEach(b=>{
      b.addEventListener('click',function(){
        const k=this.dataset.p;
        if(k==='custom'){
          if(!Array.isArray(state.eqCustom)||state.eqCustom.length!==FX_BANDS.length){
            toast('先拖动任意滑块，就会自动生成自定义曲线','warn'); return;
          }
        }
        state.fx=k;
        /* ★ 顺序不能反：先算 fxOn 再 applyFX。
           旧写法把 applyFX 放在前面，用的还是上一次的 fxOn ——
           从「原声」切到任意预设时 on=false，增益被全部写成 0，
           表现就是「点了预设没反应，再点一次才生效」。 */
        state.fxOn=(k!=='flat');
        if($('fxSel')) $('fxSel').value=k;
        ensureCtx(); applyFX(k,state.fxOn); refreshFxOff();
        /* 在线流走原生输出，整条 Web Audio 链被绕过：这里如实说一句，
           否则「点了预设没变化」会被当成功能坏了 */
        if(!fxLive()) toast('在线流暂不经均衡器，缓存完成或下载后生效');
        syncEqSliders();
        requestAnimationFrame(drawEqCurve);
        savePrefs();
      });
    });
  }
  buildEqPanel();
  syncEqSliders();
  syncEqPreampUI();
  requestAnimationFrame(drawEqCurve);
}
function syncEqSliders(){
  const arr=eqGainsFor(state.fx);
  document.querySelectorAll('#eqBands input[data-eq]').forEach(inp=>{
    const i=+inp.dataset.eq, v=Math.round(+arr[i]||0);
    inp.value=v;
    const lab=document.querySelector('[data-eqv="'+i+'"]');
    if(lab) lab.textContent=(v>0?'+':'')+v;
  });
  markEqPreset(state.fx);
  if(document.getElementById('eqMask')&&document.getElementById('eqMask').classList.contains('show')) requestAnimationFrame(drawEqCurve);
}
if($('btnEqPanel')) $('btnEqPanel').addEventListener('click',function(){
  renderEqPanel();
  $('eqMask').classList.add('show');
  requestAnimationFrame(drawEqCurve);
});
window.addEventListener('resize',function(){
  if($('eqMask')&&$('eqMask').classList.contains('show')) requestAnimationFrame(drawEqCurve);
},{passive:true});
if($('btnCloseEq')) $('btnCloseEq').addEventListener('click',()=>$('eqMask').classList.remove('show'));
if($('eqMask')) $('eqMask').addEventListener('click',e=>{ if(e.target===$('eqMask')) $('eqMask').classList.remove('show'); });
if($('eqReset')){
  $('eqReset').addEventListener('click',function(){
    state.eqCustom=new Array(FX_BANDS.length).fill(0);
    state.fx='custom';
    if($('fxSel')) $('fxSel').value='custom';
    ensureCtx(); state.fxOn=true; applyFX('custom',true); refreshFxOff();
    syncEqSliders(); savePrefs();
    toast('已全部归零');
  });
}
if($('eqSaveCustom')){
  $('eqSaveCustom').addEventListener('click',function(){
    if(!Array.isArray(state.eqCustom)) state.eqCustom=eqGainsFor(state.fx).slice();
    state.fx='custom';
    savePrefs();
    toast('自定义曲线已保存','ok');
    $('eqMask').classList.remove('show');
  });
}

