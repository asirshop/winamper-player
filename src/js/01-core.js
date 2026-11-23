/* ================= 工具 ================= */
const $ = id => document.getElementById(id);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const esc = s => String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fmtDur(sec){ sec=Math.max(0,Math.floor(sec||0)); return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'); }
let toastTimer=null, toastHoldUntil=0;
function toast(msg,type){
  /* 错误/警告优先，不被"已自动匹配歌词"之类的顺手提示盖掉；
     但用户主动操作的结果（type='ok'，如下载完成）任何时候都要显示，否则看着像点了没反应 */
  if(!type&&Date.now()<toastHoldUntil) return;
  const box=$('toastBox'); box.textContent=msg; box.className='box'+(type?' '+type:'');
  $('toast').classList.add('show');
  if(type==='err'||type==='warn') toastHoldUntil=Date.now()+2600;
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600);
}
function download(blobUrl,name){
  const a=document.createElement('a');
  if(typeof a.download==='undefined'){ window.open(blobUrl,'_blank'); return false; }
  a.href=blobUrl; a.download=name||'download'; a.rel='noopener';
  document.body.appendChild(a); a.click(); a.remove();
  if(String(blobUrl).indexOf('blob:')===0) setTimeout(()=>{ try{ URL.revokeObjectURL(blobUrl); }catch(e){} },60000);
  return true;
}
/* SECTION: 备份文件存取（保存位置直达 + 按用户名命名）
   思路：导出与导入都用同一个 id 的「上次位置」，再允许用户指定一个备份文件夹；
   指定过后导出直接写进该文件夹（不弹保存框），导入的选择框也直接开在同一个文件夹里。 */
const FS_ID='winamp-backup';
const FS_DIR_KEY='winamp_backup_dir_v1';
let fsDir=null;                                  /* FileSystemDirectoryHandle */

function fsCanSave(){ return typeof window.showSaveFilePicker==='function'; }
function fsCanOpen(){ return typeof window.showOpenFilePicker==='function'; }
function fsCanDir(){ return typeof window.showDirectoryPicker==='function'; }
function safeFileName(x){
  return String(x==null?'':x).replace(/[\\/:*?\"<>|\u0000-\u001f]/g,'').replace(/\s+/g,' ').trim().slice(0,40)||'访客';
}
/* 用户数据备份名按当前用户名命名，多个用户各一个文件，一眼分得清 */
function dataBackupName(){ return 'WINAMPER金玉版备份-'+safeFileName(store.current)+'.json'; }
function plBackupName(){ return '歌单-'+safeFileName(store.current)+'-'+safeFileName(currentPl().name)+'.json'; }

/* 备份文件夹句柄存 IndexedDB，关掉页面再打开还在（File/Blob 句柄可直接结构化克隆） */
function idbOpen(){
  return new Promise(function(res,rej){
    if(!window.indexedDB) return rej(new Error('no indexedDB'));
    let rq; try{ rq=indexedDB.open('winamp_fs',1); }catch(e){ return rej(e); }
    rq.onupgradeneeded=function(){ try{ if(!rq.result.objectStoreNames.contains('kv')) rq.result.createObjectStore('kv'); }catch(e){} };
    rq.onsuccess=function(){ res(rq.result); }; rq.onerror=function(){ rej(rq.error||new Error('idb open fail')); };
  });
}
function idbSet(k,v){
  return idbOpen().then(function(db){ return new Promise(function(res,rej){
    const tx=db.transaction('kv','readwrite'); tx.objectStore('kv').put(v,k);
    tx.oncomplete=function(){ res(1); }; tx.onerror=function(){ rej(tx.error); };
  }); });
}
function idbGet(k){
  return idbOpen().then(function(db){ return new Promise(function(res,rej){
    const tx=db.transaction('kv','readonly'); const rq=tx.objectStore('kv').get(k);
    rq.onsuccess=function(){ res(rq.result); }; rq.onerror=function(){ rej(rq.error); };
  }); });
}
function loadFsDir(){
  return idbGet(FS_DIR_KEY).then(function(h){ if(h&&h.kind==='directory') fsDir=h; return h||null; }).catch(function(){ return null; });
}
function setFsDir(h){
  fsDir=h||null;
  if(h){ return idbSet(FS_DIR_KEY,h).then(function(){ return h; },function(){ return h; }); }
  return idbSet(FS_DIR_KEY,null).catch(function(){});
}
function dirPerm(handle,write){
  const q=handle.queryPermission||handle.requestPermission;
  if(!q) return Promise.resolve('granted');
  return handle.queryPermission({mode:write?'readwrite':'read'}).then(function(st){
    if(st==='granted') return st;
    if(st==='prompt') return handle.requestPermission({mode:write?'readwrite':'read'});
    return st;
  }).catch(function(){ return 'granted'; });
}
function writeHandle(h,text){
  return h.createWritable().then(function(w){
    return w.write(new Blob([text],{type:'application/json'})).then(function(){ return w.close(); });
  });
}
/* 写入目标要在用户手势里先拿到：这样即使打包本地音乐要花几秒，
   也不会因为手势过期被浏览器拦掉下载（这是"点了没反应"的另一个常见成因）。 */
async function prepareSink(name){
  if(fsDir){
    try{ const st=await dirPerm(fsDir,true); if(st==='granted') return {kind:'dir'}; }catch(e){}
    toast('备份文件夹权限已失效，改用系统另存为','warn');
  }
  if(fsCanSave()){
    try{
      const h=await window.showSaveFilePicker({suggestedName:name,id:FS_ID,types:[{description:'JSON 备份',accept:{'application/json':['.json']}}]});
      return {kind:'handle', h:h};
    }catch(e){
      if(e&&e.name==='AbortError') return {kind:'cancel'};
      /* file:// 等非安全上下文不支持系统另存为：退回浏览器下载 */
    }
  }
  return {kind:'download'};
}
async function writeSink(sink, text, name){
  const blob=new Blob([text],{type:'application/json'});
  if(sink.kind==='dir'){
    try{
      const h=await fsDir.getFileHandle(name,{create:true});
      await writeHandle(h,text);
      return {mode:'dir', where:fsDir.name, name:name};
    }catch(e){ toast('写入备份文件夹失败：'+((e&&e.message)||e)+'，改用下载','warn'); }
  }
  if(sink.kind==='handle'&&sink.h){
    try{
      await writeHandle(sink.h,text);
      return {mode:'saved', name:(sink.h.name||name)};
    }catch(e){
      if(e&&e.name==='AbortError') return {mode:'cancel'};
      toast('写入文件失败：'+((e&&e.message)||e)+'，改用下载','warn');
    }
  }
  return {mode: download(URL.createObjectURL(blob),name)?'downloaded':'blocked', name:name};
}
/* 导入：选择框直接开在备份文件夹（或上次保存位置），支持时不再走隐藏 input */
function pickBackupFile(){
  if(fsCanOpen()){
    const opt={id:FS_ID,multiple:false,types:[{description:'JSON 备份',accept:{'application/json':['.json']}}]};
    if(fsDir) opt.startIn=fsDir;
    return window.showOpenFilePicker(opt).then(function(list){ return list[0]&&list[0].getFile?list[0].getFile():null; })
      .then(function(f){ return f?{file:f,name:f.name}:null; })
      .catch(function(e){
        if(e&&e.name==='AbortError') return {cancel:true};
        toast('选择文件失败：'+((e&&e.message)||e)+'，改用普通文件选择','warn');
        return null;
      });
  }
  return Promise.resolve(null);
}

