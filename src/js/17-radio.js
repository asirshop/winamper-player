/* ================= 网络电台（v1.9.19） =================
   直播流：MP3 直链，原生 audio 直接播，不缓存、不接频谱、无进度条。
   清单托管 Gitee（radios.json），启动时拉取；断网用内置电台。
   电台作为歌单里 kind:'radio' 的曲目，复用现有的播放/音量/切歌/锁屏链路。 */
/* 清单走 Gitee Contents API（raw 直链不回 ACAO，网页版会被 CORS 拦；Contents API 带 ACAO:*） */
var RADIO_FEED='https://gitee.com/api/v5/repos/siwey/winamper-player/contents/radios.json';
/* 内置兜底电台（清单拉不到时用，均为实测可用的 MP3 直链） */
var RADIO_BUILTIN=[
  {name:'怀集音乐之声',   url:'https://lhttp.qingting.fm/live/4804/64k.mp3', group:'音乐'},
  {name:'清晨音乐台',     url:'https://lhttp.qingting.fm/live/4915/64k.mp3', group:'音乐'},
  {name:'上海动感101',    url:'https://lhttp.qingting.fm/live/274/64k.mp3',  group:'音乐'},
  {name:'江苏经典流行音乐',url:'https://lhttp.qtfm.cn/live/4938/64k.mp3',     group:'音乐'},
  {name:'AsiaFM亚洲经典', url:'https://lhttp.qingting.fm/live/5021912/64k.mp3',group:'音乐'},
  {name:'动听音乐台',     url:'https://lhttp-hw.qtfm.cn/live/5022107/64k.mp3',group:'音乐'},
  {name:'两广之声音乐台', url:'https://lhttp.qtfm.cn/live/20500149/64k.mp3',  group:'音乐'},
  {name:'星空电台',       url:'https://lhttp-hw.qtfm.cn/live/5022379/64k.mp3',group:'音乐'},
  {name:'SDBA Classics 94.7',url:'https://lhttp.qingting.fm/live/267/64k.mp3',group:'音乐'},
  {name:'CNR中国之声',    url:'https://lhttp.qtfm.cn/live/15318317/64k.mp3', group:'综合'},
  {name:'北京新闻广播',   url:'https://lhttp.qtfm.cn/live/339/64k.mp3',      group:'综合'},
  {name:'广东珠江经济台', url:'https://lhttp.qtfm.cn/live/1259/64k.mp3',     group:'综合'},
  {name:'安徽小说评书',   url:'https://lhttp.qtfm.cn/live/1951/64k.mp3',     group:'综合'}
];
var RADIO_CACHE_KEY='winamp_radio_list_v1';
var radioList=RADIO_BUILTIN.slice();
var radioTab='';
var radioLoading=false;

/* 打开/关闭弹窗 */
(function(){
  var b=$('btnRadio'), mask=$('radioMask');
  if(!b||!mask) return;
  b.addEventListener('click',function(){ mask.classList.add('show'); loadRadioList(false); });
  $('btnCloseRadio').addEventListener('click',function(){ mask.classList.remove('show'); });
  mask.addEventListener('click',function(e){ if(e.target===mask) mask.classList.remove('show'); });
  $('btnRadioRefresh').addEventListener('click',function(){ loadRadioList(true); });
  /* ESC 关闭电台弹窗（不干扰其它弹窗的 ESC 处理） */
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&mask.classList.contains('show')) mask.classList.remove('show');
  });
})();

/* 拉取清单：优先本地缓存 → Gitee 在线 → 内置 */
async function loadRadioList(force){
  if(radioLoading) return;
  radioLoading=true;
  var st=$('radioStatus');
  try{
    if(!force){
      var raw=localStorage.getItem(RADIO_CACHE_KEY);
      if(raw){
        var c=JSON.parse(raw);
        if(c&&c.radios&&c.radios.length){ applyRadioList(c.radios); if(st) st.textContent=c.radios.length+' 个电台'; }
      }
    }
  }catch(e){}
  /* 在线拉取：走 Gitee Contents API，giteeFileText 会解 base64 成 UTF-8 文本 */
  if(force&&st) st.textContent='正在拉取清单…';
  try{
    var txt=await giteeFileText(RADIO_FEED,9000);
    if(txt){
      var d=JSON.parse(txt);
      if(d&&d.radios&&d.radios.length){
        applyRadioList(d.radios);
        try{ localStorage.setItem(RADIO_CACHE_KEY,JSON.stringify(d)); }catch(e){}
        if(st) st.textContent=d.radios.length+' 个电台（Gitee）';
      }
    }
  }catch(e){}
  renderRadioList();
  radioLoading=false;
}
function applyRadioList(list){
  radioList=(list||[]).filter(function(x){ return x&&x.name&&x.url; }).map(function(x){
    return {name:String(x.name).slice(0,40), url:String(x.url), group:x.group||'综合'};
  });
  if(!radioList.length) radioList=RADIO_BUILTIN.slice();
}
function renderRadioList(){
  var tabs=$('radioTabs'), list=$('radioList');
  if(!tabs||!list) return;
  var groups=[];
  radioList.forEach(function(x){ if(groups.indexOf(x.group)<0) groups.push(x.group); });
  if(!radioTab||groups.indexOf(radioTab)<0) radioTab=groups[0]||'';
  tabs.innerHTML=groups.map(function(g){ return '<button class="chart-tab'+(g===radioTab?' on':'')+'" data-g="'+g+'">'+g+'</button>'; }).join('');
  Array.prototype.forEach.call(tabs.querySelectorAll('.chart-tab'),function(btn){
    btn.addEventListener('click',function(){ radioTab=btn.getAttribute('data-g'); renderRadioList(); });
  });
  var shown=radioList.filter(function(x){ return x.group===radioTab; });
  list.innerHTML=shown.map(function(x,i){
    return '<div class="chart-row" data-i="'+radioList.indexOf(x)+'">'
         + '<span class="chart-rank">◉</span>'
         + '<span class="chart-name">'+escHtml(x.name)+'</span>'
         + '<button class="chart-btn primary chart-play">播放</button></div>';
  }).join('') || '<div class="chart-empty">暂无电台</div>';
  Array.prototype.forEach.call(list.querySelectorAll('.chart-row'),function(row){
    var x=radioList[parseInt(row.getAttribute('data-i'),10)];
    row.addEventListener('click',function(){ playRadio(x); });
  });
}
function escHtml(s){ return String(s||'').replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

/* 播放电台：作为 kind:'radio' 加入当前歌单并立即播放 */
function playRadio(x){
  if(!x||!x.url) return;
  var pl=currentPl();
  if(!pl) return;
  var tr={name:x.name, art:'网络电台', url:x.url, kind:'radio',
          meta:{}, from:x.group||'电台'};
  pl.tracks.push(tr);
  try{ flushSave(); }catch(e){}
  var idx=pl.tracks.length-1;
  try{ $('radioMask').classList.remove('show'); }catch(e){}
  toast('正在播放电台：'+x.name);
  renderPl();
  loadTrack(idx);
}

/* 语言切换后重绘电台标签与列表（动态文本 i18n 不会自动覆盖） */
(function(){
  var prev=window.__wmAfterLang;
  window.__wmAfterLang=function(){
    if(typeof prev==='function'){ try{ prev(); }catch(e){} }
    try{ renderRadioList(); }catch(e){}
  };
})();
