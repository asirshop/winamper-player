/* 验证补全后的 lx shim：在模拟 Worker 上下文里跑 lxWorkerFactory，检查 utils.crypto 等 */
const fs=require('fs'), vm=require('vm'), path=require('path');
const code=fs.readFileSync(path.join(__dirname,'..','src','js','18-lx-sandbox.js'),'utf8');

// 造一个模拟 Worker self 上下文，执行 lxWorkerFactory()
function makeWorkerCtx(){
  const messages=[];
  const self={
    postMessage:function(m){ messages.push(m); },
    addEventListener:function(){}, removeEventListener:function(){},
    crypto:{
      subtle:{
        importKey:async()=>({}), encrypt:async(_a,_k,data)=>new Uint8Array(data).buffer
      },
      getRandomValues:function(a){ for(let i=0;i<a.length;i++) a[i]=i; return a; }
    },
    console:{log(){},warn(){},error(){}}
  };
  self.self=self; self.globalThis=self;
  const ctx={self:self,globalThis:self,AbortController:AbortController,fetch:fetch,
    setTimeout:setTimeout,clearTimeout:clearTimeout,atob:atob,btoa:btoa,
    TextEncoder:TextEncoder,TextDecoder:TextDecoder,Uint8Array:Uint8Array,
    Array:Array,Object:Object,String:String,Math:Math,Date:Date,Promise:Promise,
    Response:typeof Response!=='undefined'?Response:undefined,
    CompressionStream:undefined,DecompressionStream:undefined,
    crypto:self.crypto, console:self.console,
  };
  vm.createContext(ctx);
  // 提取 lxWorkerFactory 函数源码并在 ctx 里定义
  const m=code.match(/function lxWorkerFactory\(\)\{[\s\S]*?\n\}/);
  vm.runInContext(m[0],ctx);
  vm.runInContext('lxWorkerFactory()',ctx); // 执行后 self.lx / self.onmessage 被设置
  return {self, ctx, messages};
}
function ok(c,m){ if(!c){console.error('✘ FAIL:',m);process.exitCode=1;} else console.log('✔',m); }

(async()=>{
  const w=makeWorkerCtx();
  const lx=w.self.lx;
  ok(!!lx,'lx 全局已注入');
  ok(lx.version==='2.0.0','lx.version=2.0.0');
  ok(String(lx.env)==='desktop','env 当字符串用是 desktop');
  ok(lx.env.platform==='linux','env.platform 可用（兼容星海）');
  ok(typeof lx.utils.crypto.md5==='function','utils.crypto.md5 存在');
  ok(lx.utils.crypto.md5('abc')==='900150983cd24fb0d6963f7d28e17f72','md5("abc") 值正确');
  ok(lx.utils.crypto.md5('')==='d41d8cd98f00b204e9800998ecf8427e','md5("") 值正确');
  ok(typeof lx.utils.crypto.aesEncrypt==='function','aesEncrypt 存在');
  ok(typeof lx.utils.crypto.rsaEncrypt==='function','rsaEncrypt 存在');
  ok(typeof lx.utils.crypto.randomBytes==='function','randomBytes 存在');
  ok(lx.utils.crypto.randomBytes(8).length===8,'randomBytes(8) 返回 8 字节');
  ok(typeof lx.utils.zlib.inflate==='function'&&typeof lx.utils.zlib.deflate==='function','zlib inflate/deflate 存在');
  ok(!!lx.currentScriptInfo&&lx.currentScriptInfo.rawScript==='','currentScriptInfo 存在');
  // 测 request 返回 cancel 函数 + 三参回调
  const cancel=lx.request('http://x',{},function(err,resp,body){});
  ok(typeof cancel==='function','request 返回 cancel 函数');
  // 测 load 时注入 currentScriptInfo：发一个带头部的脚本
  var mockCode='/**'+String.fromCharCode(10)+' * @name 测试源'+String.fromCharCode(10)+' * @version 1.2.3'+String.fromCharCode(10)+' */'+String.fromCharCode(10)+'send(EVENT_NAMES.inited,{sources:{}})';
  w.self.onmessage({data:{cmd:'load',code:mockCode}});
  await new Promise(r=>setTimeout(r,50));
  ok(lx.currentScriptInfo.name==='测试源','load 注入 currentScriptInfo.name');
  ok(lx.currentScriptInfo.version==='1.2.3','load 注入 currentScriptInfo.version');
  console.log('\n完成。');
})();
