/* ================= 外观（皮肤） ================= */
const SKINS=['classic','mecha','punk','autumn','pink'];
const SKIN_CN={classic:'经典蓝',mecha:'极客绿',punk:'暗夜紫',autumn:'暖阳橙',pink:'樱花粉'};
let skin='classic';
function setSkin(name){
  skin=SKINS.includes(name)?name:'classic';
  document.body.dataset.skin=skin;
  $('skinSel').value=skin;
  savePrefs();
}
$('skinSel').addEventListener('change',e=>setSkin(e.target.value));

/* ================= 状态与持久化（按用户档案） ================= */
const KEY='winamp_profiles_v1';
let LS_OK=true, LS_WARNED=false;
function lsAvailable(){ try{ const k='__ls_test__'; localStorage.setItem(k,'1'); const v=localStorage.getItem(k); localStorage.removeItem(k); return v==='1'; }catch(e){ return false; } }
function warnLS(){ if(LS_WARNED) return; LS_WARNED=true; toast('当前环境不支持自动保存，数据可能无法保留','warn'); }
let store={profiles:{},current:'访客'};
let state={pl:0,track:-1,playing:false,cur:0,dur:0,vol:1,shuffle:true,repeat:1,fx:'flat',fxOn:true,eqCustom:null,preamp:0,spMode:'neon',opRetry:false,opSrc:'',quality:'auto'};

function defaultProfile(){
  return {plists:[{name:'默认歌单',tracks:[]}],lastPl:0,skin:'classic',vol:1,shuffle:true,repeat:1,
          fx:'flat',fxOn:true,eqCustom:null,preamp:0,favs:[],recent:[],sleepMin:0,spMode:'neon',avatar:''};
}
function ensureProfiles(){
  if(!store.profiles) store.profiles={};
  if(!Object.keys(store.profiles).length) store.profiles['访客']=defaultProfile();
  if(!store.profiles[store.current]) store.current=Object.keys(store.profiles)[0];
}
function loadStore(){
  try{ const raw=localStorage.getItem(KEY); if(raw){ const p=JSON.parse(raw); if(p&&p.profiles) store=p; } }catch(e){}
  ensureProfiles();
}
function saveStore(){
  if(!LS_OK){ warnLS(); return; }
  try{
    const copy=JSON.parse(JSON.stringify(store));
    for(const k in copy.profiles){
      /* v1.8.14：歌词不再进 localStorage（挪去 IndexedDB），歌单/收藏/最近播放落盘时统一摘掉 lrc */
      copy.profiles[k].plists=(copy.profiles[k].plists||[]).map(pl=>({name:pl.name,tracks:stripLrcList((pl.tracks||[]).filter(t=>t.kind!=='local'))}));
      copy.profiles[k].favs=stripLrcList(copy.profiles[k].favs);
      copy.profiles[k].recent=stripLrcList(copy.profiles[k].recent);
    }
    localStorage.setItem(KEY,JSON.stringify(copy));
    if(localStorage.getItem(KEY)===null){ LS_OK=false; warnLS(); }
  }catch(e){ LS_OK=false; warnLS(); }
}
function curProf(){ return store.profiles[store.current]; }
let applying=false;
let saveTimer=null;
function queueSave(){                       /* 交互频繁时合并写盘，避免每次点击都同步序列化整档 */
  if(saveTimer) return;
  saveTimer=setTimeout(function(){ saveTimer=null; saveStore(); },300);
}
function flushSave(){ if(saveTimer){ clearTimeout(saveTimer); saveTimer=null; } saveStore(); }
window.addEventListener('pagehide',flushSave);
window.addEventListener('beforeunload',flushSave);
document.addEventListener('visibilitychange',function(){ if(document.hidden) flushSave(); });
function savePrefs(){
  if(applying) return;                       /* 正在套用档案时不回写：否则 setSkin/setSpMode 内部的保存会把还没读取的设置项覆盖成当前默认值 */
  const p=curProf();
  p.skin=skin; p.vol=state.vol; p.shuffle=state.shuffle; p.repeat=state.repeat; p.fx=state.fx; p.fxOn=state.fxOn; p.eqCustom=state.eqCustom; p.preamp=state.preamp||0; p.spMode=state.spMode; p.lastPl=state.pl; p.quality=state.quality;
  p.plExpand=plExpand; p.lrcExpand=lrcExpand;   /* 列表「全部」与歌词展开也一并记住 */
  queueSave();
}
function plists(){ return curProf().plists; }

/* ---- 本地音乐内嵌备份：File 对象不能进 JSON，转成 base64 才能跨重启恢复 ---- */
function readFile(file){ return new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>res(fr.result); fr.onerror=rej; fr.readAsDataURL(file); }); }
function dataURLtoBlob(dataURL){
  const i=dataURL.indexOf(','), head=dataURL.slice(0,i);
  const mime=(head.match(/data:(.*?);/)||[])[1]||'audio/mpeg';
  const bin=atob(dataURL.slice(i+1)), u8=new Uint8Array(bin.length);
  for(let k=0;k<bin.length;k++) u8[k]=bin.charCodeAt(k);
  return new Blob([u8],{type:mime});
}
function hydrateTracks(tracks){
  return (tracks||[]).map(t=>{
    const name=String(t.name||''), art=String(t.artist||t.art||''), time=String(t.time||'');
    const kind=t.kind==='local'?'local':'online';
    if(kind==='local'&&t.url&&t.url.indexOf('data:')===0){
      return {name,art,time,kind:'local',file:dataURLtoBlob(t.url),url:'',__b64:t.url};
    }
    return {name,art,time,kind,url:String(t.url||''),meta:t.meta||null,from:t.from||'在线'};
  }).filter(t=>t.name);
}
async function exportStore(){
  /* 关键：备份的骨架必须从「原始 store」逐字段重建。
     之前用 JSON.parse(JSON.stringify(store)) 深拷贝，会把本地音乐的 File/Blob
     压成空对象 {}（仍然为真值），readFile({}) 随即抛错 → 整个导出中断 → 按钮点了没反应。
     所以这里遍历原对象拿真实文件句柄，只把可序列化的字段写进副本。 */
  const copy={current:store.current, profiles:{}};
  const jobs=[];
  for(const k in store.profiles){
    const src=store.profiles[k]||{};
    const dst={};
    for(const key in src){
      if(key==='plists') continue;
      const v=src[key];
      if(v&&typeof v==='object') continue;   /* File/Blob 等对象一律不进备份 */
      dst[key]=v;
    }
    dst.plists=(src.plists||[]).map(pl=>({
      name:pl.name,
      tracks:(pl.tracks||[]).map(t=>{
        const o={name:String(t.name||''),artist:String(t.art||t.artist||''),time:String(t.time||''),
                 kind:t.kind==='local'?'local':'online',url:String(t.url||''),meta:t.meta||null,
                 lrc:t.lrc?String(t.lrc):''};
        if(o.kind==='local'){
          if(typeof t.__b64==='string'){ o.url=t.__b64; }
          else if(t.file instanceof Blob){
            jobs.push(readFile(t.file).then(d=>{ o.url=d; t.__b64=d; }, ()=>{ o.__bad=true; }));
          } else if(!o.url){ o.__bad=true; }
        }
        return o;
      })
    }));
    copy.profiles[k]=dst;
  }
  let done=0; const total=jobs.length;
  if(total>1) toast('正在打包本地音乐 0/'+total+'…');
  await Promise.all(jobs.map(function(j){
    return j.then(function(){ done++; if(total>1) toast('正在打包本地音乐 '+done+'/'+total+'…'); });
  }));
  /* 原文件已失效（选完又删了/移动了）的本地曲目直接剔除，避免导入后留下播不了的死条目 */
  let dropped=0;
  for(const k in copy.profiles){
    (copy.profiles[k].plists||[]).forEach(pl=>{
      const bad=pl.tracks.filter(t=>t.__bad);
      dropped+=bad.length;
      pl.tracks=pl.tracks.filter(t=>!t.__bad);
    });
  }
  if(dropped) copy.lostLocal=dropped;
  return copy;
}

/* ================= 播放列表 ================= */
function currentPl(){ return plists()[state.pl]; }

