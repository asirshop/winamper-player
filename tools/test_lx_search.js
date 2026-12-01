/* lxSearch 行为单测：验证增量不改变星海(仅取链)行为，且带 search 脚本能映射结果 */
const fs=require('fs'), vm=require('vm'), path=require('path');
const code=fs.readFileSync(path.join(__dirname,'..','src','js','18-lx-sandbox.js'),'utf8');

function ctx(){
  const sandbox={
    console, setTimeout, clearTimeout,
    localStorage:{ getItem(){return null;}, setItem(){}, removeItem(){} },
    Worker:function(){ throw new Error('no worker in node'); },
    URL:{ createObjectURL(){return 'blob:x';} },
    Blob:function(){}
  };
  sandbox.globalThis=sandbox; sandbox.self=sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code,sandbox);
  // 覆盖 lxCall（顶层 function 声明挂在 context 上）；用 __callResult 控制返回
  sandbox.__callResult=null;
  vm.runInContext("lxCall=function(a,src,i){ return Promise.resolve(__callResult); };",sandbox);
  return sandbox;
}
function setMeta(s,meta){ vm.runInContext('lxMeta='+JSON.stringify(meta)+';',s); }
function ok(cond,msg){ if(!cond){ console.error('✘ FAIL:',msg); process.exitCode=1; } else console.log('✔',msg); }

(async()=>{
  // 场景A：星海源（仅 musicUrl/lyric/pic，sandbox 跑起来）→ lxSearch 应返回 null
  {
    const s=ctx();
    setMeta(s,{ name:'星海', sandbox:true, actions:['musicUrl','lyric','pic'], platforms:['网易云音乐','QQ音乐'],
               sources:{ wy:{actions:['musicUrl','lyric','pic']}, tx:{actions:['musicUrl','lyric','pic']} } });
    const r=await s.lxSearch('周杰伦');
    ok(r===null,'星海(无search)时 lxSearch 返回 null，行为不变');
  }
  // 场景B：仅静态提炼(sandbox=false)但文本里误含 search → 不参与
  {
    const s=ctx();
    setMeta(s,{ name:'静态', sandbox:false, actions:['search'], platforms:[], sources:{} });
    const srcs=s.lxSearchSources();
    ok(srcs.length===0,'未跑起来的脚本(sandbox=false)即使声称 search 也不参与');
  }
  // 场景C：带 search 能力的脚本 → 调 lxCall 并映射
  {
    const s=ctx();
    setMeta(s,{ name:'测试源', sandbox:true, actions:['search','musicUrl'], platforms:['网易云音乐'],
               sources:{ wy:{name:'网易云音乐',actions:['search','musicUrl']} } });
    s.__callResult={ list:[
      {id:'123',name:'晴天',singer:'周杰伦',album:'叶惠美',duration:269000},
      {songmid:'456',title:'稻香',singers:[{name:'周杰伦'}],dt:'3:30'}
    ], isEnd:true };
    const r=await s.lxSearch('周杰伦');
    ok(Array.isArray(r)&&r.length===2,'带 search 脚本返回 2 条结果');
    ok(r&&r[0].name==='晴天'&&r[0].art==='周杰伦','映射 name/singer 正确');
    ok(r&&r[0].time==='4:29','duration 毫秒→分:秒 正确');
    ok(r&&r[0].meta.id==='123'&&r[0].meta.lxSource==='wy','meta.id 与 lxSource 正确');
    ok(r&&r[1].meta.id==='456'&&r[1].art==='周杰伦','songmid/title/singers 数组兼容');
    ok(r&&r[0].srcLabel==='lx·网易','srcLabel 显示 lx·网易');
  }
  // 场景D：search 返回空 → null
  {
    const s=ctx();
    setMeta(s,{ sandbox:true, actions:['search'], platforms:[], sources:{} });
    s.__callResult=[];
    const r=await s.lxSearch('不存在的歌xyz');
    ok(r===null,'search 无结果时返回 null，不误判失效');
  }
  console.log('\n完成。');
})();
