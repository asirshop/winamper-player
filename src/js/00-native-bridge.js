/* ==== 原生持久化加固（Capacitor Preferences）====
   APK 里 WebView 的 localStorage 万一被系统回收，可从原生 SharedPreferences 恢复；
   每次写入同时镜像一份到原生层，双保险。 */
(function(){
  try{
    var cap=window.Capacitor;
    if(!(cap&&cap.isNativePlatform&&cap.isNativePlatform())) return;
    var P=cap.Plugins&&cap.Plugins.Preferences; if(!P) return;
    var KEYS=['winamp_profiles_v1','winamp_api_src_v2','winamp_api_list_v2','winamp_api_sub_v1','winamper_lang'];
    /* 启动恢复：localStorage 为空但原生有备份 → 写回并刷新一次（sessionStorage 防循环） */
    P.get({key:'winamp_profiles_v1'}).then(function(r){
      if(r&&r.value){
        try{
          if(!localStorage.getItem('winamp_profiles_v1')&&!sessionStorage.getItem('__capRestored')){
            localStorage.setItem('winamp_profiles_v1',r.value);
            sessionStorage.setItem('__capRestored','1');
            location.reload();
          }
        }catch(e){}
      }
    }).catch(function(){});
    /* 写入镜像：核心 key 的 setItem 同步镜像到原生层 */
    var oset=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      oset.call(this,k,v);
      if(KEYS.indexOf(String(k))>=0){ try{ P.set({key:String(k),value:String(v)}); }catch(e){} }
    };
  }catch(e){}
})();
