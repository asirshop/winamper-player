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
/* ==== APK 原生代理层（v1.9.33）====
   MainActivity 用 NativeProxyClient 拦截同源 /proxy、/kugou/*、/qq/*，
   原生侧 HttpURLConnection 直连，绕开 WebView 的 CORS / 混合内容限制。
   这里只置标志，具体解析链路与桌面版共用（__desktopNet），
   刻意不设 __desktopMode，以免屏蔽 APK 的一键更新提示。 */
(function(){
  try{
    var cap=window.Capacitor;
    if(!(cap&&cap.isNativePlatform&&cap.isNativePlatform())) return;
    /* 用绝对地址：blob Worker 里相对路径无法解析，lx 沙箱取链也要走原生代理 */
    var base=(location&&location.origin)||'https://localhost';
    window.__desktopNet=true;
    window.__desktopProxyPrefix=base+'/proxy?url=';
    window.__desktopProxy=function(u){return base+'/proxy?url='+encodeURIComponent(u);};
    window.__desktopKugou=true;
    window.__desktopQQ=true;
  }catch(e){}
})();
