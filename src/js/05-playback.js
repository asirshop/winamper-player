/* ---- 性能：缓存 canvas 尺寸/CSS 变量/渐变对象，避免每帧重复重排与分配 ----
   频谱是常驻动画，低端盒子（车机、电视盒子）每秒 60 帧都跑这段，
   任何"每帧重新获取一次"的东西都会直接变成掉帧。 */
const __spCache={ w:0, h:0, dpr:0, theme:'', sp1:'#00d15a', sp2:'#3f9bff', grads:{}, refls:{} };
function __spTheme(){
  /* getComputedStyle 每帧调用会触发样式重算，改为只在主题类名变化时读 */
  const key=document.body.className+'|'+(document.documentElement.dataset.skin||'');
  if(key!==__spCache.theme){
    const cs=getComputedStyle(document.body);
    __spCache.sp1=(cs.getPropertyValue('--sp-1')||'#00d15a').trim();
    __spCache.sp2=(cs.getPropertyValue('--sp-2')||'#3f9bff').trim();
    __spCache.theme=key;
    __spCache.grads={};        /* 换肤后颜色变了，渐变缓存作废 */
    __spCache.refls={};
  }
}
function drawSpectrum(){
  /* v1.9.40：手机端大幅降低频谱负载，把主线程/GPU 让给音频播放。
     · 手机 25fps（电台 6fps，直播本来就没有真实频谱数据，只是装饰动画）；
     · 手机端关闭 Canvas 阴影（shadowBlur 在移动 WebView 软件光栅下极贵，霓虹 26 根柱×每帧 26 次模糊）；
     · 画布像素预算减半并封顶 1.5 倍，减少填充率。 */
  const mob=(typeof isMobile!=='undefined')&&!!isMobile;
  const trNow=(typeof currentPl==='function'&&currentPl()&&state.track>=0)?currentPl().tracks[state.track]:null;
  const radioNow=!!(trNow&&trNow.kind==='radio');
  const gap=mob?(radioNow?150:40):26;
  const __now=performance.now(); if(__now-__lastFrame<gap) return; __lastFrame=__now;
  const SB8=mob?0:8, SB10=mob?0:10, SB6=mob?0:6, SB5=mob?0:5;
  const c=$('eqCanvas'); if(!c) return;
  const ctx=c.getContext('2d');
  const W=c.clientWidth, H=c.clientHeight;
  /* 渲染分辨率：不再一律封顶 1.5x —— 手机 dpr 3 时画布只有物理分辨率的一半，
     拉伸后整体发糊。改成「物理像素预算」：画布小（手机）就用满 dpr 变清晰，
     画布大（4K 盒子全屏）自动按预算降级，低端设备照样不因分辨率掉帧。 */
  const dpr=(function(){
    const raw=window.devicePixelRatio||1, area=W*H;
    if(area<=0) return Math.min(raw,2);
    if(mob) return Math.max(1,Math.min(raw,1.5,Math.sqrt(220000/Math.max(area,1))));
    const fit=Math.sqrt(450000/area);          /* ≈1.5x@1280×158 的老预算，向下兼容 */
    return Math.max(1,Math.min(raw,fit));
  })();
  if(c.width!==Math.round(W*dpr)||c.height!==Math.round(H*dpr)){
    c.width=Math.round(W*dpr); c.height=Math.round(H*dpr);
    __spCache.grads={}; __spCache.refls={};
  }
  ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
  __spTheme();
  const sp1=__spCache.sp1, sp2=__spCache.sp2;
  const t=performance.now()/1000;
  const fq=getFreq(), wv=getWave();
  const hasF=alive(fq), hasW=aliveW(wv);
  updateSynth(t, state.playing);
  const useF=hasF?fq:(synthE>0.05?SYN_F:null);
  const hasDS=!!useF;
  const useW=hasW?wv:(synthE>0.05?SYN_W:null);
  const hasDW=!!useW;
  if(hasF||hasW||synthE>0.05){ spFade=Math.min(1,spFade+0.05); } else if(!state.playing){ spFade=Math.max(0,spFade-0.08); }
  c.style.opacity=(0.45+0.55*spFade).toFixed(3);
  /* 频谱全零只在「真在播、上下文也在跑」时才算异常；阈值放宽到约 3 秒，
     否则间奏、弱起小节这种正常的低频段就会被误判，进而频繁重连音频链。 */
  if(activeEl===audioO&&state.playing&&!hasF&&!hasW){
    if(blobReady){ if(++specDead>30) adoptBlob(); }
    else if(audioO.getAttribute('data-blob')&&audioO.readyState>=2&&audioO.currentTime>0&&!audioO.paused&&actx&&actx.state==='running'){
      if(++specDead>180){ specDead=0; reattachO(); }
    }
  } else specDead=0;
  const idle=(i,sp)=>0.10+0.07*Math.abs(Math.sin(t*1.7+i*sp));
  /* ---- 霓虹：彩虹渐变柱 + 辉光 + 峰值帽 + 底部倒影 ---- */
  if(spMode==='neon'){
    const n=26, bw=W/n;
    for(let i=0;i<n;i++){
      const v=hasDS?specAt(useF,n,i):idle(i,0.55);
      const h=Math.max(3,v*(H-3));
      const hue=hueAt(t,i,n)|0;
      const x=i*bw+bw*0.14, w=bw*0.72;
      /* 渐变对象本身创建开销不大（真正贵的是下面的 shadowBlur），
         这里做了实测对比：加 clip/scale 反而更慢，故保持直接创建，仅缓存倒影渐变。 */
      const g=ctx.createLinearGradient(0,H,0,H-h);
      g.addColorStop(0,'hsla('+hue+',100%,34%,.95)');
      g.addColorStop(.65,'hsla('+hue+',100%,58%,.98)');
      g.addColorStop(1,'hsla('+((hue+45)%360)+',100%,74%,1)');
      ctx.fillStyle=g; ctx.shadowColor='hsla('+hue+',100%,60%,.9)'; ctx.shadowBlur=SB8;
      ctx.fillRect(x,H-h,w,h);
      ctx.shadowBlur=0;
      const pk=PEAKS[i]=Math.max(v,PEAKS[i]*0.972);
      const py=H-Math.max(4,pk*(H-3));
      ctx.fillStyle='hsla('+((hue+60)%360)+',100%,88%,.95)';
      ctx.fillRect(x,py-2.5,w,2.5);
      let refl=__spCache.refls[hue];
      if(!refl){
        refl=ctx.createLinearGradient(0,H-3,0,H);
        refl.addColorStop(0,'hsla('+hue+',100%,70%,.5)'); refl.addColorStop(1,'hsla('+hue+',100%,70%,0)');
        if(Object.keys(__spCache.refls).length>400) __spCache.refls={};
        __spCache.refls[hue]=refl;
      }
      ctx.fillStyle=refl; ctx.fillRect(x,H-3,w,3);
    }
    ctx.shadowBlur=0; return;
  }
  /* ---- 极光：多层波浪丝带·播放时钟直驱 + 节拍脉冲·色相流转 ---- */
  if(spMode==='silk'){
    /* 用音频播放时钟做相位驱动：UC/U4 即便节流 rAF，每帧也按真实播放时间重新算相位，播就动、停就收 */
    const clk=(state.playing&&activeEl&&isFinite(activeEl.currentTime))?activeEl.currentTime:t;
    /* 节拍脉冲：优先真实低频，取不到时用兜底鼓点能量，让光带随节奏鼓胀 */
    const lowE=hasDS?(specAt(useF,8,1)||0):(synthE>0.05?(SYN_F[2]||0)/255:0);
    const pulse=0.62+0.38*lowE+0.14*Math.sin(clk*6);
    ctx.globalCompositeOperation='lighter'; ctx.lineCap='round';
    for(let l=0;l<4;l++){
      ctx.beginPath(); ctx.lineWidth=2.4;
      ctx.strokeStyle='hsla('+((clk*135+l*48)%360)+',100%,'+(63+l*4)+'%,'+(0.95-l*0.15)+')';
      const ph=clk*(5.2+l*1.3)+l*1.9;
      for(let x=0;x<=W;x+=2){
        const seg=x/Math.max(1,W);
        let y;
        if(hasDW){ const idx=Math.min(useW.length-1,Math.floor(seg*useW.length)); const vv=useW[idx]/128-1; y=H/2-vv*(H*0.44)*pulse*Math.sin(ph+seg*Math.PI)+(l-1.5)*3; }
        else { const w1=Math.sin(seg*Math.PI*3+ph), w2=Math.sin(seg*Math.PI*5-ph*1.3); y=H/2+(w1*0.7+w2*0.3)*H*0.27*pulse*Math.sin(ph*1.6)+(l-1.5)*3; }
        x===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
      }
      ctx.shadowColor=ctx.strokeStyle; ctx.shadowBlur=SB10; ctx.stroke();
    }
    ctx.shadowBlur=0; ctx.globalCompositeOperation='source-over'; return;
  }
  /* ---- 星环：旋转彩虹辐条 + 波形核 ---- */
  if(spMode==='ring'){
    const cx=W/2, cy=H/2, R=Math.min(W,H)*0.30, n=36, base=t*0.7;
    ctx.globalCompositeOperation='lighter';
    if(hasDW){
      ctx.strokeStyle=sp1; ctx.lineWidth=1.4; ctx.globalAlpha=.75; ctx.beginPath();
      const nn=useW.length;
      for(let k=0;k<=nn;k+=3){ const ang=k/nn*Math.PI*2-Math.PI/2+base; const r=R+(useW[Math.min(nn-1,k)]/128-1)*(R*0.42); const x=cx+Math.cos(ang)*r, y=cy+Math.sin(ang)*r; k===0?ctx.moveTo(x,y):ctx.lineTo(x,y); }
      ctx.closePath(); ctx.shadowColor=sp1; ctx.shadowBlur=SB6; ctx.stroke(); ctx.shadowBlur=0; ctx.globalAlpha=1;
    } else {
      ctx.strokeStyle=sp1; ctx.lineWidth=1; ctx.globalAlpha=.4;
      ctx.beginPath(); ctx.arc(cx,cy,R,0,Math.PI*2); ctx.stroke(); ctx.globalAlpha=1;
    }
    ctx.lineCap='round';
    /* 性能：原来 36 根线各自 shadowBlur+stroke，等于 36 次昂贵阴影渲染（低端设备只有 13fps）。
       现在把线按色相归并成一条路径批量描边，辉光靠"同路径再描一遍半透明粗线"模拟，
       视觉上仍是发光效果，绘制次数从 36 次降到 2 次。 */
    const segs=[];
    for(let i=0;i<n;i++){
      const v=hasDS?specAt(useF,n,i):idle(i,0.4);
      const len=Math.max(2,v*(Math.min(W,H)*0.18));
      const ang=i/n*Math.PI*2-Math.PI/2+base;
      segs.push({hue:(i/n*300+t*60)%360, x1:cx+Math.cos(ang)*(R+3), y1:cy+Math.sin(ang)*(R+3),
                 x2:cx+Math.cos(ang)*(R+3+len), y2:cy+Math.sin(ang)*(R+3+len)});
    }
    /* 辉光层：一次性粗线 + 半透明，代替逐线段阴影 */
    ctx.globalAlpha=.28; ctx.lineWidth=6;
    for(let g=0;g<segs.length;g+=6){
      const s0=segs[g];
      ctx.strokeStyle='hsl('+((s0.hue|0))+',100%,60%)';
      ctx.beginPath();
      for(let j=g;j<Math.min(g+6,segs.length);j++){ const s=segs[j]; ctx.moveTo(s.x1,s.y1); ctx.lineTo(s.x2,s.y2); }
      ctx.stroke();
    }
    ctx.globalAlpha=1; ctx.lineWidth=2.4;
    /* 本体层 */
    for(let g=0;g<segs.length;g+=6){
      const s0=segs[g];
      ctx.strokeStyle='hsl('+((s0.hue|0))+',100%,70%)';
      ctx.beginPath();
      for(let j=g;j<Math.min(g+6,segs.length);j++){ const s=segs[j]; ctx.moveTo(s.x1,s.y1); ctx.lineTo(s.x2,s.y2); }
      ctx.stroke();
    }
    ctx.shadowBlur=0; ctx.globalCompositeOperation='source-over'; return;
  }
  /* ---- 烈焰：火苗段格，由红到金，顶端闪跳 ---- */
  if(spMode==='fire'){
    const n=24, bw=W/n, bands=10, bh=H/bands;
    /* 性能：原来 240 个格子逐个 shadowBlur+fillRect（24fps）。
       现在把「点亮/熄灭」两类格子分别归并成两条路径批量绘制，
       绘制调用从 240 次降到约 20 次，格子的位置与颜色完全不变。 */
    const cw=bw*0.7, chh=bh-1.2;
    const on=[];                      /* on[b] = 该行点亮的列号 */
    for(let b=0;b<bands;b++) on.push([]);
    for(let i=0;i<n;i++){
      const v=hasDS?specAt(useF,n,i):idle(i,0.5);
      const lit=v*bands;
      for(let b=0;b<bands;b++){
        const isOn=b<lit-0.25 || (b<lit+0.5 && Math.sin(t*22+i*3+b)>0.2);
        if(isOn) on[b].push(i);
      }
    }
    /* 熄灭层（无阴影，一条路径） */
    ctx.fillStyle='hsla(0,100%,11%,.28)';
    ctx.beginPath();
    for(let b=0;b<bands;b++){
      const y=H-(b+1)*bh+0.6, set=on[b];
      let k=0;
      for(let i=0;i<n;i++){
        if(k<set.length&&set[k]===i){ k++; continue; }
        ctx.rect(i*bw+bw*0.15, y, cw, chh);
      }
    }
    ctx.fill();
    /* 点亮层（按行批量，每行设一次阴影） */
    for(let b=0;b<bands;b++){
      const set=on[b]; if(!set.length) continue;
      const hue=b/(bands-1)*55;
      const light=(38+(b/bands)*38)|0;
      ctx.fillStyle='hsla('+hue+',100%,'+light+'%,.95)';
      ctx.shadowColor='hsla('+hue+',100%,55%,.8)'; ctx.shadowBlur=SB5;
      const y=H-(b+1)*bh+0.6;
      ctx.beginPath();
      for(let k=0;k<set.length;k++) ctx.rect(set[k]*bw+bw*0.15, y, cw, chh);
      ctx.fill();
    }
    ctx.shadowBlur=0; return;
  }
  /* ---- 星粒：随节拍旋转收缩的彩色星尘 ---- */
  if(spMode==='star'){
    const cx=W/2, cy=H/2, maxR=Math.min(W,H)*0.48;
    ctx.globalCompositeOperation='lighter';
    const v0=hasDS?(useF[2]||0)/255:0;
    const beat=1+0.30*(hasF?v0:idle(0,2));
    /* 性能：原来每个粒子都 shadowBlur+arc，70 个粒子 = 70 次阴影渲染（8fps 的元凶）。
       改成"预渲染一张径向渐变光点贴图，之后只做 drawImage"，粒子的发光观感一致，
       但每帧成本从 70 次阴影降到 70 次位图拷贝（GPU 极快）。贴图按 24 档色相缓存。 */
    const SH=32;
    if(!__spCache.starTip){
      __spCache.starTip={};
      for(let h=0;h<24;h++){
        const cv=document.createElement('canvas'); cv.width=cv.height=SH;
        const g2=cv.getContext('2d');
        const rg=g2.createRadialGradient(SH/2,SH/2,0,SH/2,SH/2,SH/2);
        const hue=Math.round(h*360/24);
        rg.addColorStop(0,'hsla('+hue+',100%,86%,1)');
        rg.addColorStop(0.35,'hsla('+hue+',100%,72%,.85)');
        rg.addColorStop(1,'hsla('+hue+',100%,60%,0)');
        g2.fillStyle=rg; g2.fillRect(0,0,SH,SH);
        __spCache.starTip[h]=cv;
      }
    }
    for(const st of STARX){
      const ang=st.a+t*(0.85+(hasDS?(useF[2]||0)/255:0)*0.7);
      const r=st.r*maxR*beat;
      const tw=0.55+0.45*Math.sin(t*st.tw+st.ph);
      const hue=((st.a/Math.PI*180+t*140)%360+360)%360;
      const rad=Math.max(0.4,st.s*(1+v0*1.4)*tw)*2.6;   /* 贴图含外发光，尺寸放大 */
      const x=cx+Math.cos(ang)*r, y=cy+Math.sin(ang)*r;
      const tip=__spCache.starTip[((hue/15)|0)%24] || __spCache.starTip[0];
      ctx.globalAlpha=0.35+0.55*tw;
      ctx.drawImage(tip, x-rad, y-rad, rad*2, rad*2);
    }
    ctx.globalAlpha=1; ctx.shadowBlur=0; ctx.globalCompositeOperation='source-over'; return;
  }
  /* ---- 默认：霓虹 ---- */
  const n=26, bw=W/n;
  for(let i=0;i<n;i++){
    const v=hasDS?specAt(useF,n,i):idle(i,0.55);
    const h=Math.max(3,v*(H-3));
    const hue=hueAt(t,i,n);
    ctx.fillStyle='hsla('+hue+',100%,60%,.95)'; ctx.shadowColor='hsla('+hue+',100%,60%,.9)'; ctx.shadowBlur=SB8;
    ctx.fillRect(i*bw+bw*0.14,H-h,bw*0.72,h); ctx.shadowBlur=0;
  }
}
/* 单一渲染循环（原来 rAF + setInterval(40ms) 两套并存，等于双倍开销）。
   节流分三档：
     · 播放中     —— 按屏幕刷新率跑（drawSpectrum 内部已限到 ~38fps）
     · 暂停/空闲  —— 降到 12fps，只保留轻微的待机呼吸，几乎不占 CPU
     · 页面隐藏   —— 完全停掉，切后台不烧电 */
(function(){
  const IDLE_MS=84;          /* 暂停时约 12fps */
  let last=0, hidden=false;
  document.addEventListener('visibilitychange',function(){ hidden=document.hidden; last=0; });
  function loop(ts){
    requestAnimationFrame(loop);
    if(hidden) return;
    const playing=!!(state&&state.playing);
    if(!playing && ts-last < IDLE_MS) return;
    last=ts;
    drawSpectrum();
  }
  try{ requestAnimationFrame(loop); }catch(e){ setInterval(drawSpectrum, 60); }
})();
/* ---- 首次用户手势解锁音频上下文: UC/U4 等内核需在手势回调内 resume, 否则后台 resume 被拦 ---- */
(function(){
  let unlocked=false;
  function unlock(){
    if(unlocked) return; unlocked=true;
    try{ ensureCtx(); if(actx&&actx.state!=='running'){ actx.resume().catch(function(){}); } }catch(e){}
    if(activeEl===audioO&&blobReady){ try{ adoptBlob(); }catch(e){} }
  }
  ['pointerdown','touchstart','click'].forEach(ev=>window.addEventListener(ev,unlock,{once:false,passive:true}));
})();

/* ================= 播放控制 ================= */
const svgPlay='<path d="M8 5v14l11-7z"></path>';
const svgPause='<rect x="6" y="5" width="4" height="14" rx="1"></rect><rect x="14" y="5" width="4" height="14" rx="1"></rect>';
function setIcon(playing){ $('icPlay').innerHTML=playing?svgPause:svgPlay; }
const QUAL_CN={ auto:'自动', '128':'128k', '192':'192k', '320':'320k', sq:'SQ无损', hq:'HQ高品' };
function safeSec(v){ return (typeof v==='number'&&isFinite(v)&&v>0)?v:0; }
/* 实时进度：updateDisplay 与 seekRender 共用，拖动 / 播放时都能跟上 */
function renderProg(){
  const dp=$('dProg'); if(!dp) return;
  const pl=currentPl();
  const tr=(state.track>=0&&pl&&pl.tracks[state.track])?pl.tracks[state.track]:null;
  const dur=safeSec(state.dur);
  dp.textContent=fmtDur(state.cur)+' / '+(dur?fmtDur(dur):((tr&&tr.time)?tr.time:'0:00'));
}

/* ================= 封面（信息窗右侧预留位） =================
   规则：有图才显示，没图就完全不占位（回到改造前的样子）。
   图片来源优先级：
     1. 本地文件——从音频内嵌 ID3/FLAC 图片里读（有就显示）；
     2. 在线歌曲——用搜索结果里的 pic_id 问接口要一张 300x300 缩略图。
   加载失败一律当作「没有图」，静默隐藏，不弹提示。 */
const coverCache={};          /* key -> url（成功才缓存，避免每次切歌都请求） */
let coverToken=0;             /* 防止快速切歌时旧请求把封面覆盖回来 */
function coverKeyOf(tr){
  if(!tr) return '';
  const pid=tr.meta&&tr.meta.picId;
  return pid?('p:'+pid):('n:'+((tr.name||'')+'|'+(tr.art||'')));
}
function clearCover(){
  const img=$('dCoverImg');
  const lcd=$('lcdDisplay');
  /* .has-pic 挂在 .display 容器上（CSS 是 .display.has-pic .d-cover），不是内层 .d-cover */
  if(lcd){ lcd.classList.remove('has-pic'); lcd.style.removeProperty('--cover-sz'); }
  if(img){ img.classList.add('hide'); img.removeAttribute('src'); }
}
/* 按信息窗当前尺寸算封面边长（上下贴内高、宽不超 1/3）。
   抽成独立函数：转屏/改窗口后旧尺寸会失配（比如竖屏算的 64px 塞进横屏 52px 高的窗），
   resize / orientationchange 时对已显示封面的窗重算一次。 */
function sizeCover(){
  const lcd=$('lcdDisplay');
  if(!lcd||!lcd.classList.contains('has-pic')) return;
  const cs=getComputedStyle(lcd);
  const padY=(parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0);
  const padX=(parseFloat(cs.paddingLeft)||0)+(parseFloat(cs.paddingRight)||0);
  const innerH=(lcd.clientHeight||94)-padY;          /* 内容区高度 */
  const innerW=(lcd.clientWidth||300)-padX;          /* 内容区宽度 */
  if(innerH<20||innerW<60) return;                   /* 布局尚未就绪/不可见，别乱写 */
  const byH=Math.round(innerH);                      /* 尽量贴着内高 */
  const byW=Math.round(innerW*0.34);                 /* 最多占内容宽 1/3 强 */
  const sz=Math.max(30, Math.min(byH, byW, 96));
  lcd.style.setProperty('--cover-sz', sz+'px');
}
function showCover(url,tr){
  const d=$('dCover'), img=$('dCoverImg'), lcd=$('lcdDisplay');
  if(!d||!img||!url){ clearCover(); return; }
  /* 尺寸：先按信息窗内高铺满（上下各留 8px），再按宽度占比收一档，
     保证文字区仍然有足够宽度显示歌名（约 60% 以上）。 */
  sizeCover();
  img.classList.remove('hide');
  img.onerror=function(){ clearCover(); };            /* 图挂了就当没有 */
  img.src=url;
  lcd.classList.add('has-pic');
}
/* 转屏/改窗口后重算封面尺寸（sizeCover 内部自己判 has-pic） */
window.addEventListener('resize', sizeCover, {passive:true});
window.addEventListener('orientationchange', function(){ setTimeout(sizeCover,180); });
/* 从本地音频文件里抠内嵌封面（ID3v2 APIC / FLAC PICTURE） */
async function readLocalCover(file){
  try{
    const head=await file.slice(0, 10).arrayBuffer();
    const u8=new Uint8Array(head);
    const isFlac = u8[0]===0x66&&u8[1]===0x4C&&u8[2]===0x61&&u8[3]===0x43;   /* fLaC */
    const isId3 = u8[0]===0x49&&u8[1]===0x44&&u8[2]===0x33;                   /* ID3 */
    const maxRead = isId3 ? Math.min(file.size, 1024*1024) : Math.min(file.size, 256*1024);
    const buf=await file.slice(0, maxRead).arrayBuffer();
    const b=new Uint8Array(buf);

    if(isFlac){
      /* 逐块扫描，找 type=6 (PICTURE) */
      let p=4;
      while(p+4<=b.length){
        const last=b[p]&0x80, type=b[p]&0x7f;
        const len=(b[p+1]<<16)|(b[p+2]<<8)|b[p+3];
        const body=b.subarray(p+4, p+4+len);
        if(type===6&&body.length>32){
          /* 结构：4B 图片类型 | 4B mime 长度 | mime | 4B 描述长度 | 描述 | 4B 宽 4B 高 4B 深 4B 色数 | 数据 */
          let q=4;                                   /* 跳过图片类型 */
          const mimeLen=((body[q]<<24)|(body[q+1]<<16)|(body[q+2]<<8)|body[q+3])>>>0; q+=4;
          const mime=String.fromCharCode.apply(null, body.subarray(q, q+Math.min(mimeLen,20))); q+=mimeLen;
          const descLen=((body[q]<<24)|(body[q+1]<<16)|(body[q+2]<<8)|body[q+3])>>>0; q+=4+descLen+16;
          if(q<body.length){
            /* 个别编码器（FFmpeg 等）会在图片数据前多写 4 字节长度前缀，
               导致 PNG/JPEG 魔数错位。这里对齐到真实图片起点再做 Blob。 */
            let st=q;
            const isPng=(o)=>body[o]===0x89&&body[o+1]===0x50&&body[o+2]===0x4E&&body[o+3]===0x47;
            const isJpg=(o)=>body[o]===0xFF&&body[o+1]===0xD8&&body[o+2]===0xFF;
            if(!isPng(st)&&!isJpg(st)){
              for(let k=q+1;k<Math.min(q+17, body.length-3);k++){
                if(isPng(k)||isJpg(k)){ st=k; break; }
              }
            }
            if(!isPng(st)&&!isJpg(st)){
              st=q;                                  /* 认不出格式就按原样交给浏览器 */
            }
            const t=(isPng(st)||mime.indexOf('png')>=0)?'image/png':'image/jpeg';
            return URL.createObjectURL(new Blob([body.subarray(st)], {type: t}));
          }
        }
        if(last) break;                              /* 最后一个块 */
        p+=4+len;
        if(len<=0) break;
      }
      return null;
    }

    if(isId3){
      /* ID3v2：跳过 10 字节头，逐帧找 APIC */
      const ver=b[3];
      const size=((b[6]&0x7f)<<21)|((b[7]&0x7f)<<14)|((b[8]&0x7f)<<7)|(b[9]&0x7f);
      const end=Math.min(b.length, 10+size);
      let p=10;
      while(p+10<end){
        const id=String.fromCharCode(b[p],b[p+1],b[p+2],b[p+3]);
        let fsz=0;
        if(ver===4){
          fsz=((b[p+4]&0x7f)<<21)|((b[p+5]&0x7f)<<14)|((b[p+6]&0x7f)<<7)|(b[p+7]&0x7f);
        }else{
          fsz=((b[p+4]<<24)|(b[p+5]<<16)|(b[p+6]<<8)|b[p+7])>>>0;
        }
        if(fsz<=0||p+10+fsz>end) break;
        if(id==='APIC'){
          let q=p+10;
          const enc=b[q]; q+=1;
          let mEnd=q;
          while(mEnd<end&&b[mEnd]!==0) mEnd++;
          const mime=String.fromCharCode.apply(null, b.subarray(q,mEnd)); q=mEnd+1;
          q+=1;                                    /* picture type */
          /* 描述：按编码结束（\0 或 \0\0） */
          if(enc===1||enc===2){ while(q+1<end&&!(b[q]===0&&b[q+1]===0)) q+=2; q+=2; }
          else { while(q<end&&b[q]!==0) q++; q++; }
          if(q<end){
            return URL.createObjectURL(new Blob([b.subarray(q, p+10+fsz)],
              {type: mime.indexOf('png')>=0?'image/png':'image/jpeg'}));
          }
        }
        if(/^[A-Z0-9]{4}$/.test(id)===false) break;
        p+=10+fsz;
      }
      return null;
    }
  }catch(e){}
  return null;
}
async function updateCover(tr){
  const my=++coverToken;
  if(!tr){ clearCover(); return; }

  /* 1. 曲目上已经带了图（本地解析出来的，或之前缓存过的） */
  if(tr.coverUrl){ if(my===coverToken) showCover(tr.coverUrl, tr); return; }

  const key=coverKeyOf(tr);
  if(coverCache[key]){ tr.coverUrl=coverCache[key]; if(my===coverToken) showCover(tr.coverUrl, tr); return; }

  /* 先清掉上一首的图，避免串图 */
  clearCover();

  let url=null;
  if(tr.kind==='local'&&tr.file){ url=await readLocalCover(tr.file); }
  else{
    const pid=tr.meta&&tr.meta.picId;
    if(pid){
      const order=orderedSources();
      for(let i=0;i<order.length&&!url;i++){ url=await srcCover(order[i], pid, 300); }
    }
  }
  if(my!==coverToken) return;                    /* 期间又切歌了，丢弃这次结果 */
  if(url){ coverCache[key]=url; tr.coverUrl=url; showCover(url, tr); }
  else { clearCover(); }
}

function updateDisplay(){
  const pl=currentPl();
  const tr=(state.track>=0&&pl&&pl.tracks[state.track])?pl.tracks[state.track]:null;
  $('dTitle').textContent=tr?tr.name:'—';
  $('dStatus').textContent=state.playing?(tr?'播放中':'就绪'):(tr?'已暂停':'就绪');

  /* 歌手：原先挤在标题栏两排小字里，现在单独占信息窗一行 */
  const art=tr?String(tr.art||'').trim():'';
  $('dArt').textContent=art||'未知歌手';

  try{ nativeMusicSync(); }catch(e){}   /* 锁屏/通知栏媒体控制：状态一变就同步 */
  /* 收藏按钮状态跟随当前曲目 */
  const favB=$('btnFavNow');
  if(favB){
    const on=tr?isFav(tr):false;
    favB.classList.toggle('on',on);
    favB.title=on?'取消收藏':'收藏这首';
  }

  /* 底行：来源 · 第几首 · 音质/时长 · 音效 · 歌单 */
  const total=pl?pl.tracks.length:0;
  const bits=[];
  if(tr){
    bits.push(tr.kind==='local'?'本地':'在线');
    if(total>0) bits.push((state.track+1)+'/'+total);
    if(tr.kind==='online'){ const q=effQuality(); bits.push('音质 '+(QUAL_CN[q]||q)); }
    else if(tr.time){ bits.push('时长 '+tr.time); }
    const fxEl=$('fxSel');
    const fxName=(fxEl&&fxEl.selectedOptions[0])?fxEl.selectedOptions[0].text:'';
    if(fxName) bits.push('音效 '+fxName+(state.fxOn?'':'（关）'));
    if(pl&&pl.name) bits.push(pl.name);
  }
  $('dInfo').textContent=bits.length?bits.join(' · '):'WINAMPER 金玉版';

  /* 封面：有图才出现，没图保持原样（异步，不阻塞界面刷新） */
  try{ updateCover(tr); }catch(e){}

  renderProg();
}
function play(){
  if(!activeEl.src){ toast('当前歌曲不可播放','warn'); return; }
  if(activeEl===audio||activeEl===audioO){ ensureCtx(); if(actx&&actx.state!=='running'){ try{ actx.resume().catch(function(){}); }catch(e){} } }
  applyVolume(true);                     /* 切歌时增益被淡到 0：播放前先按滑块对齐 */
  let tried=0;
  (function attempt(){
    tried++;
    activeEl.play().then(()=>{ state.playing=true; setIcon(true); updateDisplay(); })
      .catch(()=>{
        /* 快速连切时 play() 常被「新的加载请求」打断（AbortError），不是文件坏了：
           400ms 后再试一次，别第一次失败就报错，也别留下「在走但没声」的半死状态 */
        if(tried<2){ setTimeout(function(){ if(activeEl&&activeEl.src) attempt(); },400); return; }
        /* v1.9.5：网络流起不来、但缓存还在下 —— 这不是「文件不可用」，别误报。
           转入「缓存完自动播」，省得用户连点几次还以为歌废了。 */
        if(typeof cacheUrl!=='undefined' && cacheUrl && activeEl===audioB){
          pendingAutoPlay=true;
          toast('网络较慢，正在缓存这首，完成后会自动播放','warn');
          return;
        }
        toast('播放失败，可能是文件不可用','err');
      });
  })();
}
function pause(){ if(typeof pendingAutoPlay!=='undefined') pendingAutoPlay=false;   /* 用户主动暂停：缓存完成后不许自己又响起来 */ activeEl.pause(); state.playing=false; setIcon(false); updateDisplay(); cachePaint(); }
function toggle(){ if(state.playing) pause(); else play(); }

/* ================= 锁屏/通知栏媒体控制（仅安卓 APK 内生效） ================= */
/* 原生侧 MusicPlugin 起前台服务 + MediaSession：锁屏显示歌名/歌手/进度，可播放/暂停/切歌；
   同时保证后台、锁屏时音频不被系统冻结。网页版打开时这些对象不存在，全部自动跳过。 */
let __nmPlugin=null, __nmLast=0, __nmMeta='';
try{
  if(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()&&Capacitor.Plugins&&Capacitor.Plugins.MusicPlugin){
    __nmPlugin=Capacitor.Plugins.MusicPlugin;
    __nmPlugin.addListener&&__nmPlugin.addListener('musicAction',function(e){
      const a=e&&(e.action||e.data&&e.data.action);
      const p=e&&((e.pos!=null?e.pos:e.data&&e.data.pos)||0);
      if(a==='play') play();
      else if(a==='pause') pause();
      else if(a==='next'){ const pl=currentPl(); if(pl&&pl.tracks.length) loadTrack((state.track+1)%pl.tracks.length, true); }
      else if(a==='prev'){ const pl=currentPl(); if(pl&&pl.tracks.length) loadTrack(state.track>0?state.track-1:pl.tracks.length-1, true); }
      else if(a==='seek'&&activeEl&&p>0){ try{ activeEl.currentTime=p/1000; state.cur=p/1000; seekRender(); updateLrc(state.cur); }catch(err){} }
    });
  }
}catch(e){}
function nativeMusicSync(force){
  if(!__nmPlugin) return;
  const pl=currentPl();
  const tr=(state.track>=0&&pl&&pl.tracks[state.track])?pl.tracks[state.track]:null;
  const title=tr?tr.name:'', artist=tr?String(tr.art||'').trim():'';
  /* 单位换算：JS 内 state.cur/state.dur 为秒，原生 MediaSession 需要毫秒 */
  const pos=Math.round((state.cur||0)*1000), dur=Math.round((state.dur||0)*1000);
  const metaKey=title+'|'+artist+'|'+state.playing;
  const now=Date.now();
  /* 元数据变了立刻同步；播放中进度 1 秒一推（锁屏进度条要能持续走）；暂停/停了只推一次 */
  if(metaKey!==__nmMeta||force){ __nmMeta=metaKey; __nmLast=now; }
  else if(!state.playing) return;
  else if(now-__nmLast<1000) return;
  else __nmLast=now;
  try{
    if(!tr&&!state.playing){ __nmPlugin.stop(); return; }
    __nmPlugin.update({title:title,artist:artist,playing:!!state.playing,pos:pos,dur:dur,art:''});
  }catch(e){}
}
function stop(){ if(typeof pendingAutoPlay!=='undefined') pendingAutoPlay=false; audio.pause(); audioO.pause(); audioB.pause(); audio.currentTime=0; audioO.currentTime=0; audioB.currentTime=0; state.playing=false; state.cur=0; setIcon(false); seekRender(); updateDisplay(); }

/* ============ 蓝牙耳机/音箱场景（v1.7.0） ============
   断开即暂停、重连续播。只判断「音频路线」，不碰设备内容。
   规则：断开时只有在播才暂停，并记住当时进度；重新连上时，如果这首没换过、且是系统自动暂停的，
   就自动续播（用户自己手动按的暂停不会被强行续上）。 */
let __btPlugin=null, __btAutoPaused=false, __btSavedTrack=-1, __btSavedPos=0;
const BT_KEY='winamper.btPauseResume';
let btOpt={pause:true,resume:true};
try{ const o=JSON.parse(localStorage.getItem(BT_KEY)||'{}'); if(o&&typeof o==='object') btOpt={pause:o.pause!==false,resume:o.resume!==false}; }catch(e){}
function btSaveOpt(){ try{ localStorage.setItem(BT_KEY,JSON.stringify(btOpt)); }catch(e){} }
function btReady(){
  if(__btPlugin) return;
  try{
    if(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()
       &&Capacitor.Plugins&&Capacitor.Plugins.BluetoothPlugin){
      __btPlugin=Capacitor.Plugins.BluetoothPlugin;
      __btPlugin.addListener('bluetoothEvent',function(e){
        const t=e&&(e.type||e.data&&e.data.type);
        if(t==='disconnected') btOnLost();
        else if(t==='connected') btOnBack(e&&(e.name||e.data&&e.data.name));
      });
    }
  }catch(e){}
}
function btOnLost(){
  if(!btOpt.pause) return;
  if(!state.playing) return;
  __btAutoPaused=true; __btSavedTrack=state.track;
  try{ __btSavedPos=activeEl?activeEl.currentTime||0:state.cur||0; }catch(e){ __btSavedPos=state.cur||0; }
  pause();
  toast('音频设备已断开，已暂停','warn');
}
function btOnBack(name){
  if(!__btAutoPaused) return;
  __btAutoPaused=false;
  if(!btOpt.resume) return;
  if(state.track!==__btSavedTrack) return;         /* 断开后换歌了，不强行续播 */
  if(state.playing) return;                        /* 已经在放（锁屏/手动恢复过），不重复 */
  if(!activeEl||!activeEl.src) return;
  try{ if(__btSavedPos>0.5) activeEl.currentTime=__btSavedPos; }catch(e){}
  play();
  toast(name?('已连接 '+name+'，继续播放'):'蓝牙已连接，继续播放','ok');
}
try{ btReady(); }catch(e){}
