/* ================= 网络电台（v1.9.19） =================
   直播流：MP3 直链，原生 audio 直接播，不缓存、无进度条。
   频谱：电台播放时 state.playing=true，drawSpectrum 的 updateSynth 会生成
         带 ~100bpm 鼓点包络的反应式频谱驱动画面，所以频谱照样随节奏跳动。
   清单托管 Gitee（radios.json），启动时拉取；断网用内置电台。
   电台统一进固定的「网络电台」歌单（isRadio），和用户的歌曲歌单分开。 */
/* 清单走 Gitee Contents API（raw 直链不回 ACAO，网页版会被 CORS 拦；Contents API 带 ACAO:*） */
var RADIO_FEED='https://gitee.com/api/v5/repos/siwey/winamper-player/contents/radios.json';
/* 内置兜底电台（v1.9.31：清单拉不到时用，40 个 HTTPS MP3/AAC 直链，分散多家服务商） */
var RADIO_BUILTIN=[
  {"name": "两广之声音乐台", "url": "https://lhttp.qtfm.cn/live/20500149/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500149/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500149/64k.mp3", "https://lhttp.qtfm.cn/live/20500149/24k.mp3"]},
  {"name": "怀集音乐之声", "url": "https://lhttp.qtfm.cn/live/4804/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/4804/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4804/64k.mp3", "https://lhttp.qtfm.cn/live/4804/24k.mp3"]},
  {"name": "清晨音乐台", "url": "https://lhttp.qtfm.cn/live/4915/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/4915/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4915/64k.mp3", "https://lhttp.qtfm.cn/live/4915/24k.mp3"]},
  {"name": "AsiaFM 亚洲粤语台", "url": "https://lhttp.qtfm.cn/live/15318569/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/15318569/64k.mp3", "https://lhttp-hw.qtfm.cn/live/15318569/64k.mp3", "https://lhttp.qtfm.cn/live/15318569/24k.mp3"]},
  {"name": "国际新闻", "url": "https://lhttp.qtfm.cn/live/20500172/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500172/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500172/64k.mp3", "https://lhttp.qtfm.cn/live/20500172/24k.mp3"]},
  {"name": "顺德音乐之声", "url": "https://lhttp.qtfm.cn/live/20500150/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500150/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500150/64k.mp3", "https://lhttp.qtfm.cn/live/20500150/24k.mp3"]},
  {"name": "动听音乐台", "url": "https://lhttp.qtfm.cn/live/5022107/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/5022107/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022107/64k.mp3", "https://lhttp.qtfm.cn/live/5022107/24k.mp3"]},
  {"name": "AsiaFM HD音乐台", "url": "https://lhttp.qtfm.cn/live/15318341/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/15318341/64k.mp3", "https://lhttp-hw.qtfm.cn/live/15318341/64k.mp3", "https://lhttp.qtfm.cn/live/15318341/24k.mp3"]},
  {"name": "星河音乐", "url": "https://lhttp.qtfm.cn/live/20210755/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20210755/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20210755/64k.mp3", "https://lhttp.qtfm.cn/live/20210755/24k.mp3"]},
  {"name": "AsiaFM 亚洲经典台", "url": "https://lhttp.qtfm.cn/live/5021912/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/5021912/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5021912/64k.mp3", "https://lhttp.qtfm.cn/live/5021912/24k.mp3"]},
  {"name": "云梦音乐台", "url": "https://lhttp.qtfm.cn/live/20500187/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500187/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500187/64k.mp3", "https://lhttp.qtfm.cn/live/20500187/24k.mp3"]},
  {"name": "AsiaFM 亚洲天空台", "url": "https://lhttp.qtfm.cn/live/20071/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20071/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20071/64k.mp3", "https://lhttp.qtfm.cn/live/20071/24k.mp3"]},
  {"name": "新闻听天下", "url": "https://lhttp.qtfm.cn/live/20500169/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500169/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500169/64k.mp3", "https://lhttp.qtfm.cn/live/20500169/24k.mp3"]},
  {"name": "AsiaFM 亚洲音乐台", "url": "https://lhttp.qtfm.cn/live/5022405/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/5022405/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022405/64k.mp3", "https://lhttp.qtfm.cn/live/5022405/24k.mp3"]},
  {"name": "海上财经", "url": "https://lhttp.qtfm.cn/live/20500170/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500170/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500170/64k.mp3", "https://lhttp.qtfm.cn/live/20500170/24k.mp3"]},
  {"name": "AsiaFM 亚洲热歌台", "url": "https://lhttp.qtfm.cn/live/20500208/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500208/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500208/64k.mp3", "https://lhttp.qtfm.cn/live/20500208/24k.mp3"]},
  {"name": "891线上音乐台", "url": "https://lhttp.qtfm.cn/live/20500215/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500215/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500215/64k.mp3", "https://lhttp.qtfm.cn/live/20500215/24k.mp3"]},
  {"name": "湾区音乐台", "url": "https://lhttp.qtfm.cn/live/20500163/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500163/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500163/64k.mp3", "https://lhttp.qtfm.cn/live/20500163/24k.mp3"]},
  {"name": "CityFM城市音乐台", "url": "https://lhttp.qtfm.cn/live/20500153/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500153/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500153/64k.mp3", "https://lhttp.qtfm.cn/live/20500153/24k.mp3"]},
  {"name": "体坛速听", "url": "https://lhttp.qtfm.cn/live/20500171/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500171/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500171/64k.mp3", "https://lhttp.qtfm.cn/live/20500171/24k.mp3"]},
  {"name": "西江之声", "url": "https://lhttp.qtfm.cn/live/5022379/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/5022379/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022379/64k.mp3", "https://lhttp.qtfm.cn/live/5022379/24k.mp3"]},
  {"name": "中国校园之声", "url": "https://lhttp.qtfm.cn/live/20091/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20091/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20091/64k.mp3", "https://lhttp.qtfm.cn/live/20091/24k.mp3"]},
  {"name": "阿基米德故事会", "url": "https://lhttp.qtfm.cn/live/20500182/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500182/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500182/64k.mp3", "https://lhttp.qtfm.cn/live/20500182/24k.mp3"]},
  {"name": "郁南音乐台", "url": "https://lhttp.qtfm.cn/live/20026/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20026/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20026/64k.mp3", "https://lhttp.qtfm.cn/live/20026/24k.mp3"]},
  {"name": "听·越剧", "url": "https://lhttp.qtfm.cn/live/20500178/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500178/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500178/64k.mp3", "https://lhttp.qtfm.cn/live/20500178/24k.mp3"]},
  {"name": "古典音乐厅", "url": "https://lhttp.qtfm.cn/live/20500181/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500181/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500181/64k.mp3", "https://lhttp.qtfm.cn/live/20500181/24k.mp3"]},
  {"name": "中国交通网络应急广播", "url": "https://lhttp.qtfm.cn/live/20212320/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20212320/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20212320/64k.mp3", "https://lhttp.qtfm.cn/live/20212320/24k.mp3"]},
  {"name": "科技情报站", "url": "https://lhttp.qtfm.cn/live/20500175/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500175/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500175/64k.mp3", "https://lhttp.qtfm.cn/live/20500175/24k.mp3"]},
  {"name": "乐享音乐", "url": "https://lhttp.qtfm.cn/live/4913/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/4913/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4913/64k.mp3", "https://lhttp.qtfm.cn/live/4913/24k.mp3"]},
  {"name": "Radio Impetus 心动电台", "url": "https://lhttp.qtfm.cn/live/20500161/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500161/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500161/64k.mp3", "https://lhttp.qtfm.cn/live/20500161/24k.mp3"]},
  {"name": "听梦想FM", "url": "https://lhttp.qtfm.cn/live/4917/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/4917/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4917/64k.mp3", "https://lhttp.qtfm.cn/live/4917/24k.mp3"]},
  {"name": "健康电台", "url": "https://lhttp.qtfm.cn/live/20500232/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500232/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500232/64k.mp3", "https://lhttp.qtfm.cn/live/20500232/24k.mp3"]},
  {"name": "卷卷猫电台", "url": "https://lhttp.qtfm.cn/live/20500038/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500038/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500038/64k.mp3", "https://lhttp.qtfm.cn/live/20500038/24k.mp3"]},
  {"name": "520电台-520星恋情感电台", "url": "https://lhttp.qtfm.cn/live/15318191/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/15318191/64k.mp3", "https://lhttp-hw.qtfm.cn/live/15318191/64k.mp3", "https://lhttp.qtfm.cn/live/15318191/24k.mp3"]},
  {"name": "Tiktok网络电台", "url": "https://lhttp.qtfm.cn/live/5062/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/5062/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5062/64k.mp3", "https://lhttp.qtfm.cn/live/5062/24k.mp3"]},
  {"name": "上海天气台", "url": "https://lhttp.qtfm.cn/live/20500176/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500176/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500176/64k.mp3", "https://lhttp.qtfm.cn/live/20500176/24k.mp3"]},
  {"name": "萤火虫网络电台", "url": "https://lhttp.qtfm.cn/live/4998/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/4998/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4998/64k.mp3", "https://lhttp.qtfm.cn/live/4998/24k.mp3"]},
  {"name": "声音控电台", "url": "https://lhttp.qtfm.cn/live/15318519/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/15318519/64k.mp3", "https://lhttp-hw.qtfm.cn/live/15318519/64k.mp3", "https://lhttp.qtfm.cn/live/15318519/24k.mp3"]},
  {"name": "麻辣966", "url": "https://lhttp.qtfm.cn/live/20212393/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20212393/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20212393/64k.mp3", "https://lhttp.qtfm.cn/live/20212393/24k.mp3"]},
  {"name": "鱼佬音乐坊", "url": "https://lhttp.qtfm.cn/live/20500158/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500158/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500158/64k.mp3", "https://lhttp.qtfm.cn/live/20500158/24k.mp3"]},
  {"name": "海浪电台", "url": "https://lhttp.qtfm.cn/live/20500180/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500180/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500180/64k.mp3", "https://lhttp.qtfm.cn/live/20500180/24k.mp3"]},
  {"name": "自强之声", "url": "https://lhttp.qtfm.cn/live/5021905/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/5021905/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5021905/64k.mp3", "https://lhttp.qtfm.cn/live/5021905/24k.mp3"]},
  {"name": "芒果5G（原和鸣）", "url": "https://lhttp.qtfm.cn/live/20211693/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20211693/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20211693/64k.mp3", "https://lhttp.qtfm.cn/live/20211693/24k.mp3"]},
  {"name": "自强健康", "url": "https://lhttp.qtfm.cn/live/5022491/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/5022491/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022491/64k.mp3", "https://lhttp.qtfm.cn/live/5022491/24k.mp3"]},
  {"name": "晋小爱公益之声", "url": "https://lhttp.qtfm.cn/live/20500021/64k.mp3", "group": "网络台", "alt": ["https://lhttp.qingting.fm/live/20500021/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20500021/64k.mp3", "https://lhttp.qtfm.cn/live/20500021/24k.mp3"]},
  {"name": "河北新闻广播", "url": "https://lhttp.qtfm.cn/live/1644/64k.mp3", "group": "资讯", "alt": ["https://lhttp.qingting.fm/live/1644/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1644/64k.mp3", "https://lhttp.qtfm.cn/live/1644/24k.mp3"]},
  {"name": "北京新闻广播", "url": "https://lhttp.qtfm.cn/live/339/64k.mp3", "group": "资讯", "alt": ["https://lhttp.qingting.fm/live/339/64k.mp3", "https://lhttp-hw.qtfm.cn/live/339/64k.mp3", "https://lhttp.qtfm.cn/live/339/24k.mp3"]},
  {"name": "江苏新闻广播", "url": "https://lhttp.qtfm.cn/live/4944/64k.mp3", "group": "资讯", "alt": ["https://lhttp.qingting.fm/live/4944/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4944/64k.mp3", "https://lhttp.qtfm.cn/live/4944/24k.mp3"]},
  {"name": "上海新闻广播", "url": "https://lhttp.qtfm.cn/live/270/64k.mp3", "group": "资讯", "alt": ["https://lhttp.qingting.fm/live/270/64k.mp3", "https://lhttp-hw.qtfm.cn/live/270/64k.mp3", "https://lhttp.qtfm.cn/live/270/24k.mp3"]},
  {"name": "深圳先锋898", "url": "https://lhttp.qtfm.cn/live/1270/64k.mp3", "group": "资讯", "alt": ["https://lhttp.qingting.fm/live/1270/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1270/64k.mp3", "https://lhttp.qtfm.cn/live/1270/24k.mp3"]},
  {"name": "济南新闻广播", "url": "https://lhttp.qtfm.cn/live/1667/64k.mp3", "group": "资讯", "alt": ["https://lhttp.qingting.fm/live/1667/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1667/64k.mp3", "https://lhttp.qtfm.cn/live/1667/24k.mp3"]},
  {"name": "沈阳之声", "url": "https://lhttp.qtfm.cn/live/20024/64k.mp3", "group": "资讯", "alt": ["https://lhttp.qingting.fm/live/20024/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20024/64k.mp3", "https://lhttp.qtfm.cn/live/20024/24k.mp3"]},
  {"name": "广州新闻电台", "url": "https://lhttp.qtfm.cn/live/4848/64k.mp3", "group": "资讯", "alt": ["https://lhttp.qingting.fm/live/4848/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4848/64k.mp3", "https://lhttp.qtfm.cn/live/4848/24k.mp3"]},
  {"name": "吉林新闻综合广播", "url": "https://lhttp.qtfm.cn/live/4953/64k.mp3", "group": "资讯", "alt": ["https://lhttp.qingting.fm/live/4953/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4953/64k.mp3", "https://lhttp.qtfm.cn/live/4953/24k.mp3"]},
  {"name": "湖北之声", "url": "https://lhttp.qtfm.cn/live/1303/64k.mp3", "group": "资讯", "alt": ["https://lhttp.qingting.fm/live/1303/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1303/64k.mp3", "https://lhttp.qtfm.cn/live/1303/24k.mp3"]},
  {"name": "河北音乐广播", "url": "https://lhttp.qtfm.cn/live/1649/64k.mp3", "group": "音乐", "alt": ["https://lhttp.qingting.fm/live/1649/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1649/64k.mp3", "https://lhttp.qtfm.cn/live/1649/24k.mp3"]},
  {"name": "江苏经典流行音乐", "url": "https://lhttp.qtfm.cn/live/4938/64k.mp3", "group": "音乐", "alt": ["https://lhttp.qingting.fm/live/4938/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4938/64k.mp3", "https://lhttp.qtfm.cn/live/4938/24k.mp3"]},
  {"name": "广东音乐之声", "url": "https://lhttp.qtfm.cn/live/1260/64k.mp3", "group": "音乐", "alt": ["https://lhttp.qingting.fm/live/1260/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1260/64k.mp3", "https://lhttp.qtfm.cn/live/1260/24k.mp3"]},
  {"name": "上海流行音乐LoveRadio", "url": "https://lhttp.qtfm.cn/live/273/64k.mp3", "group": "音乐", "alt": ["https://lhttp.qingting.fm/live/273/64k.mp3", "https://lhttp-hw.qtfm.cn/live/273/64k.mp3", "https://lhttp.qtfm.cn/live/273/24k.mp3"]},
  {"name": "哈尔滨音乐广播", "url": "https://lhttp.qtfm.cn/live/839/64k.mp3", "group": "音乐", "alt": ["https://lhttp.qingting.fm/live/839/64k.mp3", "https://lhttp-hw.qtfm.cn/live/839/64k.mp3", "https://lhttp.qtfm.cn/live/839/24k.mp3"]},
  {"name": "苏州音乐广播", "url": "https://lhttp.qtfm.cn/live/2803/64k.mp3", "group": "音乐", "alt": ["https://lhttp.qingting.fm/live/2803/64k.mp3", "https://lhttp-hw.qtfm.cn/live/2803/64k.mp3", "https://lhttp.qtfm.cn/live/2803/24k.mp3"]},
  {"name": "上海动感101", "url": "https://lhttp.qtfm.cn/live/274/64k.mp3", "group": "音乐", "alt": ["https://lhttp.qingting.fm/live/274/64k.mp3", "https://lhttp-hw.qtfm.cn/live/274/64k.mp3", "https://lhttp.qtfm.cn/live/274/24k.mp3"]},
  {"name": "959年代音乐怀旧好声音", "url": "https://lhttp.qtfm.cn/live/5021381/64k.mp3", "group": "音乐", "alt": ["https://lhttp.qingting.fm/live/5021381/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5021381/64k.mp3", "https://lhttp.qtfm.cn/live/5021381/24k.mp3"]},
  {"name": "南京音乐广播", "url": "https://lhttp.qtfm.cn/live/4963/64k.mp3", "group": "音乐", "alt": ["https://lhttp.qingting.fm/live/4963/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4963/64k.mp3", "https://lhttp.qtfm.cn/live/4963/24k.mp3"]},
  {"name": "山西音乐广播", "url": "https://lhttp.qtfm.cn/live/4932/64k.mp3", "group": "音乐", "alt": ["https://lhttp.qingting.fm/live/4932/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4932/64k.mp3", "https://lhttp.qtfm.cn/live/4932/24k.mp3"]},
  {"name": "北京交通广播", "url": "https://lhttp.qtfm.cn/live/336/64k.mp3", "group": "交通", "alt": ["https://lhttp.qingting.fm/live/336/64k.mp3", "https://lhttp-hw.qtfm.cn/live/336/64k.mp3", "https://lhttp.qtfm.cn/live/336/24k.mp3"]},
  {"name": "河北交通广播", "url": "https://lhttp.qtfm.cn/live/1646/64k.mp3", "group": "交通", "alt": ["https://lhttp.qingting.fm/live/1646/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1646/64k.mp3", "https://lhttp.qtfm.cn/live/1646/24k.mp3"]},
  {"name": "广东交通之声", "url": "https://lhttp.qtfm.cn/live/1262/64k.mp3", "group": "交通", "alt": ["https://lhttp.qingting.fm/live/1262/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1262/64k.mp3", "https://lhttp.qtfm.cn/live/1262/24k.mp3"]},
  {"name": "FM93浙江交通之声", "url": "https://lhttp.qtfm.cn/live/4522/64k.mp3", "group": "交通", "alt": ["https://lhttp.qingting.fm/live/4522/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4522/64k.mp3", "https://lhttp.qtfm.cn/live/4522/24k.mp3"]},
  {"name": "黑龙江交通广播", "url": "https://lhttp.qtfm.cn/live/4973/64k.mp3", "group": "交通", "alt": ["https://lhttp.qingting.fm/live/4973/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4973/64k.mp3", "https://lhttp.qtfm.cn/live/4973/24k.mp3"]},
  {"name": "杭州交通91.8电台", "url": "https://lhttp.qtfm.cn/live/1133/64k.mp3", "group": "交通", "alt": ["https://lhttp.qingting.fm/live/1133/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1133/64k.mp3", "https://lhttp.qtfm.cn/live/1133/24k.mp3"]},
  {"name": "江苏交通广播", "url": "https://lhttp.qtfm.cn/live/4054/64k.mp3", "group": "交通", "alt": ["https://lhttp.qingting.fm/live/4054/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4054/64k.mp3", "https://lhttp.qtfm.cn/live/4054/24k.mp3"]},
  {"name": "辽宁交通广播FM97.5", "url": "https://lhttp.qtfm.cn/live/20025/64k.mp3", "group": "交通", "alt": ["https://lhttp.qingting.fm/live/20025/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20025/64k.mp3", "https://lhttp.qtfm.cn/live/20025/24k.mp3"]},
  {"name": "广州交通广播", "url": "https://lhttp.qtfm.cn/live/4955/64k.mp3", "group": "交通", "alt": ["https://lhttp.qingting.fm/live/4955/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4955/64k.mp3", "https://lhttp.qtfm.cn/live/4955/24k.mp3"]},
  {"name": "长春交通之声", "url": "https://lhttp.qtfm.cn/live/4967/64k.mp3", "group": "交通", "alt": ["https://lhttp.qingting.fm/live/4967/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4967/64k.mp3", "https://lhttp.qtfm.cn/live/4967/24k.mp3"]},
  {"name": "广东珠江经济电台", "url": "https://lhttp.qtfm.cn/live/1259/64k.mp3", "group": "经济", "alt": ["https://lhttp.qingting.fm/live/1259/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1259/64k.mp3", "https://lhttp.qtfm.cn/live/1259/24k.mp3"]},
  {"name": "投资传媒（股市广播）", "url": "https://lhttp.qtfm.cn/live/4847/64k.mp3", "group": "经济", "alt": ["https://lhttp.qingting.fm/live/4847/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4847/64k.mp3", "https://lhttp.qtfm.cn/live/4847/24k.mp3"]},
  {"name": "第一财经广播", "url": "https://lhttp.qtfm.cn/live/276/64k.mp3", "group": "经济", "alt": ["https://lhttp.qingting.fm/live/276/64k.mp3", "https://lhttp-hw.qtfm.cn/live/276/64k.mp3", "https://lhttp.qtfm.cn/live/276/24k.mp3"]},
  {"name": "济南经济广播", "url": "https://lhttp.qtfm.cn/live/1668/64k.mp3", "group": "经济", "alt": ["https://lhttp.qingting.fm/live/1668/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1668/64k.mp3", "https://lhttp.qtfm.cn/live/1668/24k.mp3"]},
  {"name": "山东经济广播", "url": "https://lhttp.qtfm.cn/live/20236/64k.mp3", "group": "经济", "alt": ["https://lhttp.qingting.fm/live/20236/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20236/64k.mp3", "https://lhttp.qtfm.cn/live/20236/24k.mp3"]},
  {"name": "浙江经济广播", "url": "https://lhttp.qtfm.cn/live/4519/64k.mp3", "group": "经济", "alt": ["https://lhttp.qingting.fm/live/4519/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4519/64k.mp3", "https://lhttp.qtfm.cn/live/4519/24k.mp3"]},
  {"name": "武汉经济广播", "url": "https://lhttp.qtfm.cn/live/20200/64k.mp3", "group": "经济", "alt": ["https://lhttp.qingting.fm/live/20200/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20200/64k.mp3", "https://lhttp.qtfm.cn/live/20200/24k.mp3"]},
  {"name": "辽宁经济广播", "url": "https://lhttp.qtfm.cn/live/20019/64k.mp3", "group": "经济", "alt": ["https://lhttp.qingting.fm/live/20019/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20019/64k.mp3", "https://lhttp.qtfm.cn/live/20019/24k.mp3"]},
  {"name": "958电台山西经济广播", "url": "https://lhttp.qtfm.cn/live/20501/64k.mp3", "group": "经济", "alt": ["https://lhttp.qingting.fm/live/20501/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20501/64k.mp3", "https://lhttp.qtfm.cn/live/20501/24k.mp3"]},
  {"name": "成都经济广播", "url": "https://lhttp.qtfm.cn/live/1121/64k.mp3", "group": "经济", "alt": ["https://lhttp.qingting.fm/live/1121/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1121/64k.mp3", "https://lhttp.qtfm.cn/live/1121/24k.mp3"]},
  {"name": "北京文艺广播", "url": "https://lhttp.qtfm.cn/live/333/64k.mp3", "group": "文艺", "alt": ["https://lhttp.qingting.fm/live/333/64k.mp3", "https://lhttp-hw.qtfm.cn/live/333/64k.mp3", "https://lhttp.qtfm.cn/live/333/24k.mp3"]},
  {"name": "哈尔滨文艺广播", "url": "https://lhttp.qtfm.cn/live/20083/64k.mp3", "group": "文艺", "alt": ["https://lhttp.qingting.fm/live/20083/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20083/64k.mp3", "https://lhttp.qtfm.cn/live/20083/24k.mp3"]},
  {"name": "新疆电台维语交通文艺广播", "url": "https://lhttp.qtfm.cn/live/20639/64k.mp3", "group": "文艺", "alt": ["https://lhttp.qingting.fm/live/20639/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20639/64k.mp3", "https://lhttp.qtfm.cn/live/20639/24k.mp3"]},
  {"name": "济南故事广播", "url": "https://lhttp.qtfm.cn/live/1672/64k.mp3", "group": "文艺", "alt": ["https://lhttp.qingting.fm/live/1672/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1672/64k.mp3", "https://lhttp.qtfm.cn/live/1672/24k.mp3"]},
  {"name": "FM101.5山西文艺广播", "url": "https://lhttp.qtfm.cn/live/20485/64k.mp3", "group": "文艺", "alt": ["https://lhttp.qingting.fm/live/20485/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20485/64k.mp3", "https://lhttp.qtfm.cn/live/20485/24k.mp3"]},
  {"name": "辽阳交通文艺广播", "url": "https://lhttp.qtfm.cn/live/5022030/64k.mp3", "group": "文艺", "alt": ["https://lhttp.qingting.fm/live/5022030/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022030/64k.mp3", "https://lhttp.qtfm.cn/live/5022030/24k.mp3"]},
  {"name": "辽宁经典音乐广播", "url": "https://lhttp.qtfm.cn/live/20021/64k.mp3", "group": "文艺", "alt": ["https://lhttp.qingting.fm/live/20021/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20021/64k.mp3", "https://lhttp.qtfm.cn/live/20021/24k.mp3"]},
  {"name": "成都电台FM946", "url": "https://lhttp.qtfm.cn/live/4892/64k.mp3", "group": "文艺", "alt": ["https://lhttp.qingting.fm/live/4892/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4892/64k.mp3", "https://lhttp.qtfm.cn/live/4892/24k.mp3"]},
  {"name": "江苏故事广播", "url": "https://lhttp.qtfm.cn/live/20012/64k.mp3", "group": "文艺", "alt": ["https://lhttp.qingting.fm/live/20012/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20012/64k.mp3", "https://lhttp.qtfm.cn/live/20012/24k.mp3"]},
  {"name": "包头交通广播", "url": "https://lhttp.qtfm.cn/live/1890/64k.mp3", "group": "文艺", "alt": ["https://lhttp.qingting.fm/live/1890/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1890/64k.mp3", "https://lhttp.qtfm.cn/live/1890/24k.mp3"]},
  {"name": "都市101经济广播", "url": "https://lhttp.qtfm.cn/live/3995/64k.mp3", "group": "都市", "alt": ["https://lhttp.qingting.fm/live/3995/64k.mp3", "https://lhttp-hw.qtfm.cn/live/3995/64k.mp3", "https://lhttp.qtfm.cn/live/3995/24k.mp3"]},
  {"name": "经典音乐 FM90.5", "url": "https://lhttp.qtfm.cn/live/20212269/64k.mp3", "group": "都市", "alt": ["https://lhttp.qingting.fm/live/20212269/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20212269/64k.mp3", "https://lhttp.qtfm.cn/live/20212269/24k.mp3"]},
  {"name": "沈阳都市广播", "url": "https://lhttp.qtfm.cn/live/1099/64k.mp3", "group": "都市", "alt": ["https://lhttp.qingting.fm/live/1099/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1099/64k.mp3", "https://lhttp.qtfm.cn/live/1099/24k.mp3"]},
  {"name": "龙广都市女性台", "url": "https://lhttp.qtfm.cn/live/4968/64k.mp3", "group": "都市", "alt": ["https://lhttp.qingting.fm/live/4968/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4968/64k.mp3", "https://lhttp.qtfm.cn/live/4968/24k.mp3"]},
  {"name": "938重庆私家车广播", "url": "https://lhttp.qtfm.cn/live/1502/64k.mp3", "group": "都市", "alt": ["https://lhttp.qingting.fm/live/1502/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1502/64k.mp3", "https://lhttp.qtfm.cn/live/1502/24k.mp3"]},
  {"name": "北京城市广播", "url": "https://lhttp.qtfm.cn/live/345/64k.mp3", "group": "都市", "alt": ["https://lhttp.qingting.fm/live/345/64k.mp3", "https://lhttp-hw.qtfm.cn/live/345/64k.mp3", "https://lhttp.qtfm.cn/live/345/24k.mp3"]},
  {"name": "宿州交通音乐广播", "url": "https://lhttp.qtfm.cn/live/5022400/64k.mp3", "group": "都市", "alt": ["https://lhttp.qingting.fm/live/5022400/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022400/64k.mp3", "https://lhttp.qtfm.cn/live/5022400/24k.mp3"]},
  {"name": "新疆929文化旅游广播", "url": "https://lhttp.qtfm.cn/live/1909/64k.mp3", "group": "都市", "alt": ["https://lhttp.qingting.fm/live/1909/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1909/64k.mp3", "https://lhttp.qtfm.cn/live/1909/24k.mp3"]},
  {"name": "上海沸点100音乐广播", "url": "https://lhttp.qtfm.cn/live/5022341/64k.mp3", "group": "都市", "alt": ["https://lhttp.qingting.fm/live/5022341/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022341/64k.mp3", "https://lhttp.qtfm.cn/live/5022341/24k.mp3"]},
  {"name": "东阳城市广播", "url": "https://lhttp.qtfm.cn/live/21181/64k.mp3", "group": "都市", "alt": ["https://lhttp.qingting.fm/live/21181/64k.mp3", "https://lhttp-hw.qtfm.cn/live/21181/64k.mp3", "https://lhttp.qtfm.cn/live/21181/24k.mp3"]},
  {"name": "大连体育广播", "url": "https://lhttp.qtfm.cn/live/1085/64k.mp3", "group": "体育", "alt": ["https://lhttp.qingting.fm/live/1085/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1085/64k.mp3", "https://lhttp.qtfm.cn/live/1085/24k.mp3"]},
  {"name": "广东广播电视台文体广播", "url": "https://lhttp.qtfm.cn/live/471/64k.mp3", "group": "体育", "alt": ["https://lhttp.qingting.fm/live/471/64k.mp3", "https://lhttp-hw.qtfm.cn/live/471/64k.mp3", "https://lhttp.qtfm.cn/live/471/24k.mp3"]},
  {"name": "欧美音乐88.7", "url": "https://lhttp.qtfm.cn/live/15318703/64k.mp3", "group": "双语", "alt": ["https://lhttp.qingting.fm/live/15318703/64k.mp3", "https://lhttp-hw.qtfm.cn/live/15318703/64k.mp3", "https://lhttp.qtfm.cn/live/15318703/24k.mp3"]},
  {"name": "广东城市之声", "url": "https://lhttp.qtfm.cn/live/469/64k.mp3", "group": "综合", "alt": ["https://lhttp.qingting.fm/live/469/64k.mp3", "https://lhttp-hw.qtfm.cn/live/469/64k.mp3", "https://lhttp.qtfm.cn/live/469/24k.mp3"]},
  {"name": "鹤山电台", "url": "https://lhttp.qtfm.cn/live/1286/64k.mp3", "group": "综合", "alt": ["https://lhttp.qingting.fm/live/1286/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1286/64k.mp3", "https://lhttp.qtfm.cn/live/1286/24k.mp3"]},
  {"name": "中山电台快乐888", "url": "https://lhttp.qtfm.cn/live/1278/64k.mp3", "group": "综合", "alt": ["https://lhttp.qingting.fm/live/1278/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1278/64k.mp3", "https://lhttp.qtfm.cn/live/1278/24k.mp3"]},
  {"name": "西湖之声", "url": "https://lhttp.qtfm.cn/live/1163/64k.mp3", "group": "综合", "alt": ["https://lhttp.qingting.fm/live/1163/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1163/64k.mp3", "https://lhttp.qtfm.cn/live/1163/24k.mp3"]},
  {"name": "吉林资讯广播", "url": "https://lhttp.qtfm.cn/live/3978/64k.mp3", "group": "综合", "alt": ["https://lhttp.qingting.fm/live/3978/64k.mp3", "https://lhttp-hw.qtfm.cn/live/3978/64k.mp3", "https://lhttp.qtfm.cn/live/3978/24k.mp3"]},
  {"name": "珠海斗门电台", "url": "https://lhttp.qtfm.cn/live/15318432/64k.mp3", "group": "综合", "alt": ["https://lhttp.qingting.fm/live/15318432/64k.mp3", "https://lhttp-hw.qtfm.cn/live/15318432/64k.mp3", "https://lhttp.qtfm.cn/live/15318432/24k.mp3"]},
  {"name": "广州GZFM88.0", "url": "https://lhttp.qtfm.cn/live/20194/64k.mp3", "group": "综合", "alt": ["https://lhttp.qingting.fm/live/20194/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20194/64k.mp3", "https://lhttp.qtfm.cn/live/20194/24k.mp3"]},
  {"name": "新疆新闻广播FM96.1", "url": "https://lhttp.qtfm.cn/live/1902/64k.mp3", "group": "综合", "alt": ["https://lhttp.qingting.fm/live/1902/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1902/64k.mp3", "https://lhttp.qtfm.cn/live/1902/24k.mp3"]},
  {"name": "山西综合广播FM904", "url": "https://lhttp.qtfm.cn/live/20491/64k.mp3", "group": "综合", "alt": ["https://lhttp.qingting.fm/live/20491/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20491/64k.mp3", "https://lhttp.qtfm.cn/live/20491/24k.mp3"]},
  {"name": "花都广播电台", "url": "https://lhttp.qtfm.cn/live/1263/64k.mp3", "group": "综合", "alt": ["https://lhttp.qingting.fm/live/1263/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1263/64k.mp3", "https://lhttp.qtfm.cn/live/1263/24k.mp3"]},
  {"name": "浙江FM99.6", "url": "https://lhttp.qtfm.cn/live/4521/64k.mp3", "group": "生活", "alt": ["https://lhttp.qingting.fm/live/4521/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4521/64k.mp3", "https://lhttp.qtfm.cn/live/4521/24k.mp3"]},
  {"name": "广东南方生活广播", "url": "https://lhttp.qtfm.cn/live/468/64k.mp3", "group": "生活", "alt": ["https://lhttp.qingting.fm/live/468/64k.mp3", "https://lhttp-hw.qtfm.cn/live/468/64k.mp3", "https://lhttp.qtfm.cn/live/468/24k.mp3"]},
  {"name": "沈阳生活广播", "url": "https://lhttp.qtfm.cn/live/1102/64k.mp3", "group": "生活", "alt": ["https://lhttp.qingting.fm/live/1102/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1102/64k.mp3", "https://lhttp.qtfm.cn/live/1102/24k.mp3"]},
  {"name": "辽宁乡村广播", "url": "https://lhttp.qtfm.cn/live/20018/64k.mp3", "group": "生活", "alt": ["https://lhttp.qingting.fm/live/20018/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20018/64k.mp3", "https://lhttp.qtfm.cn/live/20018/24k.mp3"]},
  {"name": "山西健康之声", "url": "https://lhttp.qtfm.cn/live/20470/64k.mp3", "group": "生活", "alt": ["https://lhttp.qingting.fm/live/20470/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20470/64k.mp3", "https://lhttp.qtfm.cn/live/20470/24k.mp3"]},
  {"name": "黑龙江老年少儿广播", "url": "https://lhttp.qtfm.cn/live/4972/64k.mp3", "group": "生活", "alt": ["https://lhttp.qingting.fm/live/4972/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4972/64k.mp3", "https://lhttp.qtfm.cn/live/4972/24k.mp3"]},
  {"name": "海南民生广播", "url": "https://lhttp.qtfm.cn/live/21243/64k.mp3", "group": "生活", "alt": ["https://lhttp.qingting.fm/live/21243/64k.mp3", "https://lhttp-hw.qtfm.cn/live/21243/64k.mp3", "https://lhttp.qtfm.cn/live/21243/24k.mp3"]},
  {"name": "安徽生活广播", "url": "https://lhttp.qtfm.cn/live/1948/64k.mp3", "group": "生活", "alt": ["https://lhttp.qingting.fm/live/1948/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1948/64k.mp3", "https://lhttp.qtfm.cn/live/1948/24k.mp3"]},
  {"name": "苏州生活广播", "url": "https://lhttp.qtfm.cn/live/2801/64k.mp3", "group": "生活", "alt": ["https://lhttp.qingting.fm/live/2801/64k.mp3", "https://lhttp-hw.qtfm.cn/live/2801/64k.mp3", "https://lhttp.qtfm.cn/live/2801/24k.mp3"]},
  {"name": "深圳生活广播", "url": "https://lhttp.qtfm.cn/live/1273/64k.mp3", "group": "生活", "alt": ["https://lhttp.qingting.fm/live/1273/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1273/64k.mp3", "https://lhttp.qtfm.cn/live/1273/24k.mp3"]},
  {"name": "FM904台山人民广播电台", "url": "https://lhttp.qtfm.cn/live/5022062/64k.mp3", "group": "旅游", "alt": ["https://lhttp.qingting.fm/live/5022062/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022062/64k.mp3", "https://lhttp.qtfm.cn/live/5022062/24k.mp3"]},
  {"name": "河北旅游文化广播", "url": "https://lhttp.qtfm.cn/live/1651/64k.mp3", "group": "旅游", "alt": ["https://lhttp.qingting.fm/live/1651/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1651/64k.mp3", "https://lhttp.qtfm.cn/live/1651/24k.mp3"]},
  {"name": "吉林旅游广播", "url": "https://lhttp.qtfm.cn/live/20487/64k.mp3", "group": "旅游", "alt": ["https://lhttp.qingting.fm/live/20487/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20487/64k.mp3", "https://lhttp.qtfm.cn/live/20487/24k.mp3"]},
  {"name": "三亚之声", "url": "https://lhttp.qtfm.cn/live/15318203/64k.mp3", "group": "旅游", "alt": ["https://lhttp.qingting.fm/live/15318203/64k.mp3", "https://lhttp-hw.qtfm.cn/live/15318203/64k.mp3", "https://lhttp.qtfm.cn/live/15318203/24k.mp3"]},
  {"name": "江西旅游广播FM97.4", "url": "https://lhttp.qtfm.cn/live/20133/64k.mp3", "group": "旅游", "alt": ["https://lhttp.qingting.fm/live/20133/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20133/64k.mp3", "https://lhttp.qtfm.cn/live/20133/24k.mp3"]},
  {"name": "宝鸡交通旅游", "url": "https://lhttp.qtfm.cn/live/15318128/64k.mp3", "group": "旅游", "alt": ["https://lhttp.qingting.fm/live/15318128/64k.mp3", "https://lhttp-hw.qtfm.cn/live/15318128/64k.mp3", "https://lhttp.qtfm.cn/live/15318128/24k.mp3"]},
  {"name": "桐乡之声", "url": "https://lhttp.qtfm.cn/live/5021791/64k.mp3", "group": "旅游", "alt": ["https://lhttp.qingting.fm/live/5021791/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5021791/64k.mp3", "https://lhttp.qtfm.cn/live/5021791/24k.mp3"]},
  {"name": "开封私家车音乐广播", "url": "https://lhttp.qtfm.cn/live/4569/64k.mp3", "group": "旅游", "alt": ["https://lhttp.qingting.fm/live/4569/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4569/64k.mp3", "https://lhttp.qtfm.cn/live/4569/24k.mp3"]},
  {"name": "承德旅游生活广播", "url": "https://lhttp.qtfm.cn/live/15318158/64k.mp3", "group": "旅游", "alt": ["https://lhttp.qingting.fm/live/15318158/64k.mp3", "https://lhttp-hw.qtfm.cn/live/15318158/64k.mp3", "https://lhttp.qtfm.cn/live/15318158/24k.mp3"]},
  {"name": "经典916", "url": "https://lhttp.qtfm.cn/live/20207782/64k.mp3", "group": "旅游", "alt": ["https://lhttp.qingting.fm/live/20207782/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20207782/64k.mp3", "https://lhttp.qtfm.cn/live/20207782/24k.mp3"]},
  {"name": "潮州戏曲广播", "url": "https://lhttp.qtfm.cn/live/4595/64k.mp3", "group": "曲艺故事", "alt": ["https://lhttp.qingting.fm/live/4595/64k.mp3", "https://lhttp-hw.qtfm.cn/live/4595/64k.mp3", "https://lhttp.qtfm.cn/live/4595/24k.mp3"]},
  {"name": "上海戏曲广播", "url": "https://lhttp.qtfm.cn/live/269/64k.mp3", "group": "曲艺故事", "alt": ["https://lhttp.qingting.fm/live/269/64k.mp3", "https://lhttp-hw.qtfm.cn/live/269/64k.mp3", "https://lhttp.qtfm.cn/live/269/24k.mp3"]},
  {"name": "安徽戏曲广播", "url": "https://lhttp.qtfm.cn/live/1952/64k.mp3", "group": "曲艺故事", "alt": ["https://lhttp.qingting.fm/live/1952/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1952/64k.mp3", "https://lhttp.qtfm.cn/live/1952/24k.mp3"]},
  {"name": "苏州戏曲广播", "url": "https://lhttp.qtfm.cn/live/20211622/64k.mp3", "group": "曲艺故事", "alt": ["https://lhttp.qingting.fm/live/20211622/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20211622/64k.mp3", "https://lhttp.qtfm.cn/live/20211622/24k.mp3"]},
  {"name": "泉州刺桐之声", "url": "https://lhttp.qtfm.cn/live/5022360/64k.mp3", "group": "方言", "alt": ["https://lhttp.qingting.fm/live/5022360/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022360/64k.mp3", "https://lhttp.qtfm.cn/live/5022360/24k.mp3"]},
  {"name": "乌鲁木齐维吾尔语广播", "url": "https://lhttp.qtfm.cn/live/1923/64k.mp3", "group": "方言", "alt": ["https://lhttp.qingting.fm/live/1923/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1923/64k.mp3", "https://lhttp.qtfm.cn/live/1923/24k.mp3"]},
  {"name": "新疆哈萨克语广播", "url": "https://lhttp.qtfm.cn/live/1908/64k.mp3", "group": "方言", "alt": ["https://lhttp.qingting.fm/live/1908/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1908/64k.mp3", "https://lhttp.qtfm.cn/live/1908/24k.mp3"]},
  {"name": "福州人民广播电台左海之声", "url": "https://lhttp.qtfm.cn/live/3937/64k.mp3", "group": "方言", "alt": ["https://lhttp.qingting.fm/live/3937/64k.mp3", "https://lhttp-hw.qtfm.cn/live/3937/64k.mp3", "https://lhttp.qtfm.cn/live/3937/24k.mp3"]},
  {"name": "延边广播朝鲜语综合频率", "url": "https://lhttp.qtfm.cn/live/20324/64k.mp3", "group": "方言", "alt": ["https://lhttp.qingting.fm/live/20324/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20324/64k.mp3", "https://lhttp.qtfm.cn/live/20324/24k.mp3"]},
  {"name": "延吉综合广播（朝鲜语）", "url": "https://lhttp.qtfm.cn/live/5022144/64k.mp3", "group": "方言", "alt": ["https://lhttp.qingting.fm/live/5022144/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022144/64k.mp3", "https://lhttp.qtfm.cn/live/5022144/24k.mp3"]},
  {"name": "内蒙古草原之声广播", "url": "https://lhttp.qtfm.cn/live/20973/64k.mp3", "group": "方言", "alt": ["https://lhttp.qingting.fm/live/20973/64k.mp3", "https://lhttp-hw.qtfm.cn/live/20973/64k.mp3", "https://lhttp.qtfm.cn/live/20973/24k.mp3"]},
  {"name": "琼海人民广播电台", "url": "https://lhttp.qtfm.cn/live/5022287/64k.mp3", "group": "方言", "alt": ["https://lhttp.qingting.fm/live/5022287/64k.mp3", "https://lhttp-hw.qtfm.cn/live/5022287/64k.mp3", "https://lhttp.qtfm.cn/live/5022287/24k.mp3"]},
  {"name": "广西北部湾之声", "url": "https://lhttp.qtfm.cn/live/1757/64k.mp3", "group": "方言", "alt": ["https://lhttp.qingting.fm/live/1757/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1757/64k.mp3", "https://lhttp.qtfm.cn/live/1757/24k.mp3"]},
  {"name": "新疆蒙古语广播", "url": "https://lhttp.qtfm.cn/live/1903/64k.mp3", "group": "方言", "alt": ["https://lhttp.qingting.fm/live/1903/64k.mp3", "https://lhttp-hw.qtfm.cn/live/1903/64k.mp3", "https://lhttp.qtfm.cn/live/1903/24k.mp3"]},
  {"name": "891线上音乐台 高清", "url": "https://live.fm891.net/192k.aac", "group": "音乐"},
  {"name": "听云音乐台", "url": "https://m.tyradio.uk/radio.mp3", "group": "音乐"},
  {"name": "Big B Radio 华语流行", "url": "https://antares.dribbcast.com/proxy/cpop?mp=/s", "group": "音乐"},
  {"name": "Bridge Radio 华语HITS", "url": "https://das-edge11-live365-dal03.cdnstream.com/a57743_2", "group": "音乐"},
  {"name": "中国古典音乐", "url": "https://radio.chinesemusicworld.com/chinesemusic.mp3", "group": "音乐"},
  {"name": "爵士乐", "url": "https://ec3.yesstreaming.net:3455/stream", "group": "音乐"},
  {"name": "上海丽都复古电台", "url": "https://radio.nitro-server.uk/listen/1940sshanghaioldtimesmusicradio/radio.mp3", "group": "音乐"},
  {"name": "Phate 动漫电台", "url": "https://phate.io/listen", "group": "音乐"},
  {"name": "HardBestFM", "url": "https://fm.hardbest.cn/listen/hardcore/radio.mp3", "group": "音乐"},
  {"name": "REPLAY NEWS 中文", "url": "https://replaynewszh.ice.infomaniak.ch/replaynewszh-128.mp3", "group": "综合"},
  {"name": "德云社相声合集", "url": "https://proxy.breezeradio.com.cn/proxy/audio?url=https%3A%2F%2Fstream.zeno.fm%2Fyqawwmweq8mtv", "group": "曲艺故事"},
  {"name": "蒙古之声", "url": "https://api.xmgspace.me/api/vom-latest/", "group": "特色"},
  {"name": "机场休息室轻音乐", "url": "https://az1.mediacp.eu/listen/airport-lounge-radio/radio.mp3", "group": "特色"},
  {"name": "中華衛視 Radio", "url": "https://breezeradio.com.cn/proxy/audio?url=https%3A%2F%2Fstream.zeno.fm%2Fmqk26vrxshstv", "group": "特色"}
];
var RADIO_CACHE_KEY='winamp_radio_list_v2';
var radioList=RADIO_BUILTIN.slice();
var radioTab='';
var radioKw='';
var radioLoading=false;

/* 打开/关闭弹窗 */
(function(){
  var b=$('btnRadio'), mask=$('radioMask');
  if(!b||!mask) return;
  b.addEventListener('click',function(){ mask.classList.add('show'); loadRadioList(false); });
  var sr=$('radioSearch');
  if(sr) sr.addEventListener('input',function(){ radioKw=sr.value||''; renderRadioList(); });
  $('btnCloseRadio').addEventListener('click',function(){ mask.classList.remove('show'); });
  mask.addEventListener('click',function(e){ if(e.target===mask) mask.classList.remove('show'); });
  $('btnRadioRefresh').addEventListener('click',function(){ loadRadioList(true); });
  /* ESC 关闭电台弹窗（不干扰其它弹窗的 ESC 处理） */
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&mask.classList.contains('show')) mask.classList.remove('show');
  });
})();

/* ---- 蜻蜓 FM 实时目录（v1.9.37）----
   分类 id 取自 https://rapi.qingting.fm/categories；每类取热门前 N 个，生成
   lhttp.qtfm.cn / lhttp.qingting.fm / lhttp-hw.qtfm.cn（以及 24k 降码率）多线路备用流。
   只在用户点「刷新清单」时拉取，失败不影响已有清单。 */
var QT_CATS={433:'资讯',442:'音乐',429:'交通',439:'经济',432:'文艺',441:'都市',430:'体育',431:'双语',440:'综合',438:'生活',435:'旅游',436:'曲艺故事',434:'方言'};
function qtStreams(id){
  return ['https://lhttp.qtfm.cn/live/'+id+'/64k.mp3',
          'https://lhttp.qingting.fm/live/'+id+'/64k.mp3',
          'https://lhttp-hw.qtfm.cn/live/'+id+'/64k.mp3',
          'https://lhttp.qtfm.cn/live/'+id+'/24k.mp3'];
}
function qtFetchJson(u,ms){
  var fn=(typeof netFetch==='function')?netFetch:fetch;
  return withTimeout(fn(u).then(function(r){ return r.ok?r.json():null; }), ms, null);
}
async function fetchQingtingCatalog(){
  var out=[], seen={}, seenName={};
  var catIds=Object.keys(QT_CATS);
  /* 3 个一组并发，避免一次打 13 个请求把弱网占满 */
  for(var i=0;i<catIds.length;i+=3){
    var batch=catIds.slice(i,i+3);
    var rs=await Promise.all(batch.map(function(cid){
      return qtFetchJson('https://rapi.qingting.fm/categories/'+cid+'/channels?page=1&pagesize=60', 8000).catch(function(){ return null; });
    }));
    for(var j=0;j<batch.length;j++){
      var arr=(rs[j]&&rs[j].Data)||[]; var g=QT_CATS[batch[j]]||'综合'; var n=0;
      for(var k=0;k<arr.length&&n<30;k++){
        var it=arr[k]||{}; var qid=it.content_id; var nm=String(it.title||'').trim();
        if(!qid||!nm||seen[qid]) continue;
        var nk=nm.replace(/[\s·\-_（）()【】\[\]]/g,'').toLowerCase();
        if(seenName[nk]) continue;
        seen[qid]=1; seenName[nk]=1; out.push(normRadio({name:nm,url:qtStreams(qid)[0],alt:qtStreams(qid).slice(1),group:g,qid:qid}));
        n++;
      }
    }
  }
  return out;
}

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
  /* v1.9.37：点「刷新清单」时再拉一次蜻蜓实时目录（公开接口支持 CORS，桌面/APK 走原生代理），
     成功就与现有清单合并，之后新开的台不用等发版也能看到；失败静默保留现有清单。 */
  if(force){
    try{
      var live=await fetchQingtingCatalog();
      if(live&&live.length>=20){
        /* v1.9.38：实时目录只按分类抓，不含「网络台」和尾部的特色台；
           合并时必须保留旧清单里实时目录没有的台（按 qid/名称判重），否则刷新一次网络台全没了。 */
        var liveQid={}, liveName={};
        live.forEach(function(y){ if(y.qid) liveQid[y.qid]=1; liveName[y.name]=1; });
        var extra=radioList.filter(function(x){
          if(x.qid && liveQid[x.qid]) return false;
          if(liveName[x.name]) return false;
          return true;
        });
        applyRadioList(live.concat(extra));
        try{ localStorage.setItem(RADIO_CACHE_KEY,JSON.stringify({radios:radioList,at:Date.now()})); }catch(e){}
        if(st) st.textContent=radioList.length+' 个电台（含蜻蜓实时目录 '+live.length+'）';
      }
    }catch(e){}
  }
  renderRadioList();
  radioLoading=false;
}
function normRadio(x){
  var alt=[];
  (Array.isArray(x.alt)?x.alt:[]).forEach(function(u){ u=String(u||''); if(u&&u!==String(x.url)&&alt.indexOf(u)<0) alt.push(u); });
  return {name:String(x.name).slice(0,40), url:String(x.url), alt:alt, group:x.group||'综合', qid:x.qid||0};
}
function applyRadioList(list){
  radioList=(list||[]).filter(function(x){ return x&&x.name&&x.url; }).map(normRadio);
  if(!radioList.length) radioList=RADIO_BUILTIN.slice();
}
function renderRadioList(){
  var tabs=$('radioTabs'), list=$('radioList');
  if(!tabs||!list) return;
  var kw=String(radioKw||'').trim().toLowerCase();
  var pool=radioList;
  if(kw){ pool=radioList.filter(function(x){ return (x.name+' '+x.group).toLowerCase().indexOf(kw)>=0; }); }
  var groups=[];
  pool.forEach(function(x){ if(groups.indexOf(x.group)<0) groups.push(x.group); });
  if(!radioTab||groups.indexOf(radioTab)<0) radioTab=groups[0]||'';
  tabs.innerHTML=groups.map(function(g){ return '<button class="chart-tab'+(g===radioTab?' on':'')+'" data-g="'+escHtml(g)+'">'+escHtml(g)+'</button>'; }).join('');
  Array.prototype.forEach.call(tabs.querySelectorAll('.chart-tab'),function(btn){
    btn.addEventListener('click',function(){ radioTab=btn.getAttribute('data-g'); renderRadioList(); });
  });
  var shown=kw?pool.filter(function(x){ return x.group===radioTab; }):pool.filter(function(x){ return x.group===radioTab; });
  list.innerHTML=shown.map(function(x,i){
    return '<div class="chart-row" data-i="'+radioList.indexOf(x)+'">'
         + '<span class="chart-rank">◉</span>'
         + '<span class="chart-name">'+escHtml(x.name)+'</span>'
         + '<button class="chart-btn primary chart-play">播放</button></div>';
  }).join('') || '<div class="chart-empty">'+(kw?'没找到匹配的电台':'暂无电台')+'</div>';
  Array.prototype.forEach.call(list.querySelectorAll('.chart-row'),function(row){
    var x=radioList[parseInt(row.getAttribute('data-i'),10)];
    if(x) row.addEventListener('click',function(){ playRadio(x); });
  });
}
function escHtml(s){ return String(s||'').replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

/* 找到（或懒创建）固定的「网络电台」歌单：电台全进这里，和用户的歌曲歌单分开 */
function radioPlaylist(){
  var ps=plists(), idx=-1;
  for(var i=0;i<ps.length;i++){ if(ps[i]&&ps[i].isRadio){ idx=i; break; } }
  if(idx<0){ ps.push({name:'网络电台',isRadio:true,tracks:[]}); idx=ps.length-1; }
  return {pl:ps[idx], idx:idx};
}
/* 播放电台：加入独立的「网络电台」歌单（同一台不重复加）并切过去播放 */
function playRadio(x){
  if(!x||!x.url) return;
  var rp=radioPlaylist(), pl=rp.pl, idx=-1;
  for(var i=0;i<pl.tracks.length;i++){
    var t=pl.tracks[i];
    if(t&&t.kind==='radio'&&(t.url===x.url||t.name===x.name)){ idx=i; break; }
  }
  if(idx<0){
    pl.tracks.push({name:x.name, art:'网络电台', url:x.url, alt:(x.alt||[]).slice(), kind:'radio',
                    meta:{}, from:x.group||'电台'});
    idx=pl.tracks.length-1;
  }else{
    var et=pl.tracks[idx];
    if(et){ et.url=x.url; et.alt=(x.alt||[]).slice(); et.__radioIdx=0; et.__radioFails=0; et.__radioStarted=false; }
  }
  if(pl.tracks[idx]){ pl.tracks[idx].__radioIdx=0; pl.tracks[idx].__radioFails=0; pl.tracks[idx].__radioStarted=false; }
  state.pl=rp.idx;                              /* 切到电台歌单：上一首/下一首都在这组电台里 */
  try{ flushSave(); }catch(e){}
  try{ $('radioMask').classList.remove('show'); }catch(e){}
  toast('正在播放电台：'+x.name);
  try{ renderPlSwitch(); }catch(e){}
  loadTrack(idx);                               /* loadTrack 内部会 renderPl/updateDisplay */
}

/* 语言切换后重绘电台标签与列表（动态文本 i18n 不会自动覆盖） */
(function(){
  var prev=window.__wmAfterLang;
  window.__wmAfterLang=function(){
    if(typeof prev==='function'){ try{ prev(); }catch(e){} }
    try{ renderRadioList(); }catch(e){}
  };
})();
