/* ================= 版本号与更新说明 =================
   APP_VER 是唯一版本来源：发布新版只改这两行 + 往 CHANGELOG 顶部加一条，
   标题栏徽标、页脚和"检查更新"比较全从这里取，不会出现三处对不上的情况。 */
const APP_VER  = '1.9.41';
const APP_CODE = 132;                       /* 对应 android/app/build.gradle 的 versionCode，必须同步加 1 */
const CHANGELOG = [
  { v:'1.9.41', code:132, date:'2026-12-30', notes:[
    '修正手机端电台卡顿的真正原因（不是频谱）：v1.9.40 的「手机网络抖动先同线路重连」存在状态机缺陷 —— 重连/换线后没有清掉「已起播」标记和停顿计时，新连接刚建立就被旧的停顿看门狗当成「又卡了」，约 5.6 秒再掐断重连，在手机弱网下变成「重连→缓冲→再重连」的死循环；电脑宽带起播快、几乎不触发，所以只有手机卡。',
    '现在每条新连接都重新计起播：起播最多等 15 秒（不再因为 readyState≥1 就无限等），出声后停顿放宽到约 10.5 秒才判卡；同线路只重连 1 次，仍卡就直接换备用线路或降 24k，坏线路不会被反复重连。',
    '上一版的频谱降帧/去阴影属于纯性能优化，保留但并非卡顿原因；频谱只在出声后绘制，不参与找源和缓冲。'
  ]},
  { v:'1.9.40', code:131, date:'2026-12-30', notes:[
    '手机端电台更流畅：直播流播放时把主线程/GPU 让给音频 —— 频谱动效在手机降到 25fps（电台直播降到约 6fps 的装饰动画），关闭 Canvas 阴影模糊，画布像素预算减半；手机网页界面和音频管线不再互相抢资源。',
    '电台播放中途卡顿时先「同线路原位重连」：手机网络瞬断一两秒很常见，重连同一线路恢复比反复换域名快；连续两次仍无进展才切换备用线路。',
    '电台频繁缓冲（30 秒内 4 次欠载）会自动降到 24k 低码率线路，优先保证连续出声；网络好时仍在 64k。'
  ]},
  { v:'1.9.39', code:130, date:'2026-12-30', notes:[
    '修复电台「点了就一直缓冲中、还反复提示线路不稳」：直播流不再经过本地/原生代理，改为直连蜻蜓 https 直播地址。原先代理要攒满缓冲才吐出响应头，桌面端还是单线程串行转发，一路直播流会把整个本地服务占死；转发客户端 30 秒总超时也会把直播流拦腰掐断。',
    '修复换线误判：起播阶段本来就在缓冲，旧逻辑 8 秒没出声就当成卡死并切线路，把慢启动的台反复掐断重连。现在只有真的出过声才开始算「卡住」，起播最多等 15 秒；所有候选线路都试过仍不通就停下来明确提示，不再无限轮播。',
    '桌面版本地服务改为每个请求独立线程，代理转发去掉整请求总超时（只保留连接超时），换台、保存数据、搜索不会再被一路音频流堵住；大文件也不会下到一半被 30 秒超时切断。'
  ]},
  { v:'1.9.38', code:129, date:'2026-12-30', notes:[
    '补齐蜻蜓 FM「网络台」分类：接入两广之声音乐台、怀集音乐之声、清晨音乐台、AsiaFM 亚洲系列、动听音乐台、星河音乐、云梦音乐台等 45 个互联网电台，单独成「网络台」分组，内置兜底与在线清单同步收录。',
    '修复点「刷新清单」会把网络台等非分类接口里的台冲掉的问题：实时目录合并时现在会保留旧清单中未出现的台（按台 ID 与台名判重）。'
  ]},
  { v:'1.9.37', code:128, date:'2026-12-30', notes:[
    '电台大扩容：接入蜻蜓 FM 公开目录，按音乐/资讯/交通/经济/文艺/都市/体育/双语/综合/生活/旅游/曲艺/方言 13 个分类收录热门前 30 名，内置 120+ 个、在线清单 280+ 个电台；点「刷新清单」还会合并蜻蜓实时目录，不用等发版就能看到新台。',
    '电台信号增强：每个蜻蜓台内置 3 个官方线路 + 24k 降码率兜底，某条线路连不上、10 秒起不来或播放中途卡住约 8 秒，都会自动切到下一条线路继续播，不再直接停在「播放失败」。',
    '电台弹窗新增搜索框，可按台名或分类快速筛选；电台清单与内置兜底列表已全部更新为多线路格式。'
  ]},
  { v:'1.9.36', code:127, date:'2026-12-30', notes:[
    '修复「完整版唱了几句突然跳到 30 秒试听源」的误判：完整版实际时长已超过试听区间（>36 秒）时，不再被体积/扩展名判据推翻；此前后台缓存下载完成那一刻会把标了 flac、实际码率偏低的完整版误判成试听并触发换源。',
    '体积判据只在拿不到真实时长时兜底并留足安全余量，同时不再信任搜索结果里的 flac 标记与 HEAD 探测体积，避免把完整版误杀。',
    '播到一半网络瞬断（媒体错误 2）先原链接原位重试一次，不再立刻当作失效源换到别的源；确需换源时排除当前链接，减少中途跳源。'
  ]},
  { v:'1.9.35', code:126, date:'2026-12-30', notes:[
    '修复「牡丹亭」「挽红纱」这类 VIP 曲只能播 30 秒、唱完又反复原地重播的问题：试听换源改为按「平台+曲目 ID」去重（网易签名链每次都不一样，旧的按 URL 去重拦不住，会反复拿回同一条试听链），并把全部源（QQ 原唱母带、酷狗原唱、清羽以及导入的 lx 音源）依次轮完。',
    '桌面/手机原生源搜索命中后现在会真正按 ID 取到直链，不再因为结果里没有 url 就直接判「换源失败」而停留在 30 秒试听上。',
    '所有源都只有试听片段时标记为试听耗尽：自动续播不再重置计数，单曲循环也不会再把 30 秒片段循环重播（改为按列表走下一首或停下并说明原因）。'
  ]},
  { v:'1.9.34', code:125, date:'2026-12-30', notes:[
    '修复搜索「青花瓷」等歌曲时原唱被翻唱/现场版挤出列表：QQ 搜索被限流返回空时自动改用联想接口兜底，周杰伦《青花瓷》稳定排在第一条。',
    '酷狗搜索结果不再因「付费」标记把原唱压到翻唱后面，原唱顺序与相关度保持一致；手机 APK 与桌面版同步生效。'
  ]},
  { v:'1.9.33', code:124, date:'2026-12-30', notes:[
    '手机端音源大升级：APK 新增原生代理层（在 WebView 同源路径拦截），把桌面版验证过的 QQ 官方搜索 + mid 聚合真 FLAC、酷狗原唱链路搬进手机，绕开跨域与混合内容限制；无损完整版可直接播放与拖动进度，不再只靠常规源兜底。',
    '新增整机数据备份与恢复：资料页「数据备份与恢复」可一键导出全部用户的歌单、收藏、最近播放、界面设置与自定义音源为 JSON，换手机、卸载重装前导出，导入后自动刷新还原。',
    '同步修复桌面单文件版数据不保存：本地服务改为固定端口、数据目录随 exe 走，并增加本地快照，重启后收藏与设置不再丢失。'
  ]},
  { v:'1.9.32', code:123, date:'2026-12-30', notes:[
    '新增「试听片段识别与拒收」（借鉴 LenoMusic 的判据并适配网页端）：30 秒预览、VIP 6 秒提示音这类能正常出声、不报错误的假完整歌，现在会在拿到真实时长/体积时当场判出，不再被当成完整曲播到一半就跳下一首。',
    '命中试听后自动按源列表 12345 轮转换源，跳过已拒收的链，最多轮转 5 次找完整版本；试听链一律不写入缓存和落盘，避免下次点同一首又从缓存命中 30 秒版。',
    '新增 HEAD 探真实体积交叉印证（跨域无 CORS 时静默跳过，不阻塞出声）；所有换源失败均保留当前可播链接，不会把歌弄没了。'
  ]},
  { v:'1.9.31', code:122, date:'2026-12-24', notes:[
    '网络电台清单大幅扩充与加固：13 个 → 40 个，分成「音乐 / 综合 / 曲艺故事 / 特色」四组，全部为 HTTPS 的 MP3/AAC 直链，实测可播放。',
    '剔除已 404 的星空电台；服务商从蜻蜓一家分散到 17 家（新增 891线上音乐台、听云音乐台、Big B Radio、Bridge Radio、德云社相声、中国古典音乐、爵士乐、上海丽都复古等），不再因单一 CDN 波动导致「全都放不出」。',
    '线上清单（radios.json）与断网内置兜底同步更新；电台弹窗点「刷新清单」即可拉取全部 40 个台。'
  ]},
  { v:'1.9.30', code:121, date:'2026-12-02', notes:[
    '清理已失效的祈杰接口（api.qijieya.cn，实测搜索返回 0 条、连接超时）——它原先排第一位，每次搜索都先撞它白等超时。现在内置只留实测可用的清羽，搜索更快更稳；已添加的自定义源不受影响。',
    '搜索结果智能排序：把「歌手名正好等于你搜的词」的单人原唱排到最前，合作曲 / Live / 翻唱 / 伴奏自动降权。比如搜「周杰伦」，能播的原唱会冒到列表前面，不再埋在一堆合唱、Live 版里。只重排、不删结果。'
  ]},
  { v:'1.9.29', code:120, date:'2026-12-01', notes:[
    '「自动换源搜索」改为真正轮转：每点一次切换到下一个接口（1→2→3…→再回到 1，有几个轮几个），不再每次都用排第一的清羽。轮到星海这类仅取链的 lx 音源时，用常规接口搜出歌名、再用该 lx 音源重新取链，结果就标成星海——搜周杰伦点几下就能轮流看到不同来源。',
    '播放清单里链接失效、所有接口用原 ID 都取不到链的歌，播放时会自动按「歌名+歌手」换源搜索，搜到能播的版本就地续播并提示；搜不到则保留原链接，不影响播放。'
  ]},
  { v:'1.9.28', code:119, date:'2026-12-01', notes:[
    '新增「换源取链」按钮（播放器第二排功能区）：正在播在线歌时点一下，会强制用已导入的 lx 音源（如星海）重新取链，成功后从原播放位置续播——不再只能等清羽失效才轮到星海。日常播放仍走常规源，不受影响。',
    '取链失败时明确提示原因（源失效 / 未授信）并保持原来的播放不变，不会中断当前歌曲；本地文件、电台、无曲目 ID 的歌会提示无需换源。',
    '装载 / 解析 lx 音源后即实测其有效性：用一首固定真实曲目走该源试取链，拿到链标「可用」、拿不到标「失效」，并回填到源状态列表与 lx 状态框，和常规接口一样一眼可见；启动时恢复的 lx 源也会自动实测。'
  ]},
  { v:'1.9.27', code:118, date:'2026-12-01', notes:[
    'lx 音源现可参与搜索：导入的脚本若在沙箱里跑起来且声明了 search 能力，搜索时会自动调用它、把结果并入列表并显示「lx·平台」标签，点播走对应平台取链。',
    '无 search 能力的脚本（如星海）行为完全不变，仍只负责取链；它排在常规源之后、只在常规接口都失效或被自动换源搜索轮到时才用到搜索，不抢正常搜索、不误判失效。',
    '沙箱环境补齐 lx 官方 API：utils.crypto 的 md5/aesEncrypt/randomBytes/rsaEncrypt、utils.zlib 的 inflate/deflate、lx.version、lx.currentScriptInfo、env 兼容对象、request 三参回调与取消函数，并注入 console。依赖签名加密的复杂音源脚本现在能在沙箱里真正跑起来取链（此前只认得基础全局，稍复杂的脚本会跑不起来只退回静态提炼）。',
    '更正 lx 音源状态说明：源状态面板与 lx 状态框明确写出「播放器已支持 lx 参与搜索；当前脚本未声明 search 故仅取链，换支持搜索的脚本即可一并搜索」，不再用容易被误读成「播放器不支持」的「不参与搜索」表述。'
  ]},
  { v:'1.9.26', code:117, date:'2026-12-01', notes:[
    'API 源面板按操作顺序重排：① 导入 lx 音源（装载并提炼）→ ② 接口地址 / 添加并探测 → ③ 订阅清单，依次往下操作。',
    '修复 lx 音源「探测到可用但换源搜索不显示、没用到」：装载成功后正式登记进源池，源状态列表会显示「仅取链｜lx 音源」，取链时按候选顺序真正用到它（lx 后端只取链、不搜索，故搜索阶段自动跳过、不会误判失效）。清除 lx 时会同步从源池移除。',
    '「清空自定义」改为「清除无效源」：只移除探测确认失效的自定义接口，保留可用的；没有失效源时给出提示，不再一刀切全删。'
  ]},
  { v:'1.9.25', code:116, date:'2026-12-01', notes:[
    '修复部分手机 / 浏览器提示「脚本未能跑起」：改为「静态提炼为主、沙箱执行为辅」——即使环境不允许运行脚本，也能从脚本文本直接读出音源名称、平台、音质与能力，不再只回退到后端地址。',
    '沙箱能跑时仍会真实装载脚本、用它的取链函数；跑不起来时明确标注「静态提炼」，取链自动走内置源 / 后端兜底，功能不中断。'
  ]},
  { v:'1.9.24', code:115, date:'2026-12-01', notes:[
    '修复 lx 音源「贴脚本内容装载」识别不了：输入框从单行改为多行文本框，脚本文本里的换行不再被压掉（此前 999 行被挤成一行，// 注释会吞掉后续代码，导致脚本跑不起来只回退到后端地址）。',
    '选本地 .js 文件装载改用文件原文，不再经输入框中转；贴内容与选文件两种方式现在都能正确提炼音源能力。'
  ]},
  { v:'1.9.23', code:114, date:'2026-11-30', notes:[
    'lx 音源导入升级为「装载并提炼」：可直接选本地 .js 文件，播放器在隔离沙箱里装载脚本，自动提炼音源名称、版本、平台、音质与支持的能力（取链/歌词/封面），并在取链时优先调用脚本自己的取链函数。',
    '沙箱与主线程隔离，脚本碰不到歌单、账号和本机文件；跑不起来时自动退回「只读后端地址」兜底，取不到链再回退内置源，导入坏脚本不影响播放。',
    'file:// 等不支持沙箱的环境自动降级为解析式导入，功能不退化。'
  ]},
  { v:'1.9.22', code:113, date:'2026-11-29', notes:[
    '网络电台改为独立的「网络电台」歌单：点播电台自动加入并切到该清单，和歌曲歌单完全分开；同一电台不重复收录，上一首/下一首只在电台间切换。电台行显示「电台」标签、不显示下载按钮，该清单不可删除。',
    '更正说明：电台播放时频谱照样随节奏跳动（反应式频谱动画），删掉原来「不接频谱」的错误提示。'
  ]},
  { v:'1.9.21', code:112, date:'2026-11-29', notes:[
    '新增「导入 lx 音源」：在 API源面板贴星海等 lx 音源 .js 的网址或内容，播放器只读取后端地址，绝不执行脚本代码；导入的后端仅作取链兜底，常规接口取不到歌时才用它换直链。'
  ]},
  { v:'1.9.20', code:111, date:'2026-11-28', notes:[
    '界面微调：「电台」键改名为「网络电台」并自动撑满第三排剩余宽度，整行铺满、更美观；其他按钮位置不变。'
  ]},
  { v:'1.9.19', code:110, date:'2026-11-28', notes:[
    '新增「网络电台」：内置 13 个实测可用的 MP3 直播台（央广/音乐台/新闻台），点开即播；直播流直连出声、不缓存、频谱随节奏跳动、无进度条，不受音乐接口失效影响。电台清单走 Gitee 内容 API，可一键刷新。',
    '修复失效音乐源：GDstudio 已下线，换成「祈杰 + 清羽」两个实测可用源，搜索/取链/歌词/封面全部适配，失效自动切换。',
    '界面：退出键移到标题栏右上角（与语言、帮助并排），空出的位置放网络电台键；横竖屏切换位置保持。'
  ]},
  { v:'1.9.18', code:109, date:'2026-11-28', notes:[
    'GitHub 账号封禁后，反馈、下载、检查更新、社区源清单与榜单兜底地址全部迁至 Gitee：APK 更新改走 Gitee 公开 API，浏览器端文件走 Gitee 内容 API（自带跨域）。',
    '社区源巡检与榜单抓取的 Gitee Go 流水线配置已备好，实名开通流水线后即可定时自动更新。'
  ]},
  { v:'1.9.17', code:108, date:'2026-11-28', notes:[
    '粘贴自定义接口地址时，若地址里带 ? 参数会当场弹出提示：只需填到 .php 或域名根，删掉 ? 及后面的参数，避免拼参出错却搜不到歌。'
  ]},
  { v:'1.9.16', code:107, date:'2026-11-23', notes:[
    '界面：歌词匹配弹窗的歌名搜索框改为独占一行，三个按钮（搜索歌词/用回歌名/LRCLIB 搜）下移均分一行，窄屏不再把输入框挤到只剩一个字。',
  ]},
  { v:'1.9.15', code:106, date:'2026-11-23', notes:[
    '歌词：在线匹配弹窗新增「LRCLIB 搜」可选备用源 —— 原接口与自动匹配不变，点一下才走 LRCLIB。',
    '- LRCLIB 免费公开、无需登录，返回自带时间轴的歌词；搜到的结果和原接口混在同一列表里，带 LRCLIB 标记，点选即可套用',
    '- 原有「搜索歌词」按钮、点歌自动匹配、播放和频谱逻辑一行未动；LRCLIB 连不上或搜不到时直接提示，可照旧用原接口或加载本地 .lrc',
  ]},
  { v:'1.9.14', code:105, date:'2026-11-21', notes:[
    '手机版：竖屏主页恢复显示系统信息栏（时间/电量/信号那条），不再隐藏；横屏全屏看频谱时仍隐藏，互不干扰。',
    '界面：频谱全屏、歌词全屏顶部「双击退出／单击切换」那串提示语已去掉，只留简洁标题，退出按钮照常可用。',
  ]},
  { v:'1.9.13', code:104, date:'2026-11-08', notes:[
    '修复：网页版/安卓「音效选了没反应」—— 均衡器面板里第一次点预设不生效，要再点一次才好',
    '- 根因：套用预设时先调应用函数、后改「音效已开启」标记，从「原声」切到任意预设的第一次，增益被写成全零。已改为先算标记再应用（预设按钮、拖滑块、归零三处同修）',
    '- 另说明：在线网络流走浏览器原生输出、不经过音频图，此时选音效不会有变化，缓存完成或下载后立即生效；现在会明确提示，不再让人以为开关坏了',
  ]},
  { v:'1.9.12', code:103, date:'2026-11-08', notes:[
    '回退：频谱观感整体恢复为 v1.3.43 经典算法 —— 老版的样子原样找回',
    '- 五种效果（霓虹/极光/星环/烈焰/星粒）的绘制公式、频率映射、分析器平滑（0.82）、极光的行波丝带与节拍脉冲，全部与 v1.3.43 逐字节一致',
    '- 仅保留两项与观感无关的优化：高分屏渲染清晰度、在线歌曲缓存到手自动接频谱',
    '- 起因：v1.9.8~1.9.11 连续调整分频/增益/节拍算法，实际观感不如老版耐看，按反馈整体回退',
  ]},
  { v:'1.9.11', code:102, date:'2026-11-08', notes:[
    '修复：频谱「跟着放但没节奏感」—— 对照老版 v1.3.43，画面匀速抖动、鼓点打不出「一下一下」',
    '- 根因：极光每帧按当帧峰值做波形增益，拍与拍的强弱被抹平，成了匀速毛毛线；节拍脉冲幅度也太小（0.72~1.12）。现改为按慢峰值增益（保留拍间强弱），节拍改用低频「起音」包络：慢基线做差、快起慢落，每一下鼓点都把画面顶起来',
    '- 极光找回老版灵魂：正弦行波包络沿横轴滚动，把波形顶起/压下，丝带像在鼓胀前行；四层分频与波形主导保持不变',
    '- 其余四种同步核查加强：星环鼓点整圈外扩（对比度 1.08→1.26）、烈焰火苗随鼓窜高、星粒随鼓炸开（1.11→1.25）、霓虹本就跟随（1.52）不动',
    '- 量化：注入 120bpm 鼓点测「鼓点帧/余量帧」视觉对比度，五个模式全部肉眼可辨；无真实数据（缓冲/跨域）时用合成包络顶上，等待期也有节奏',
  ]},
  { v:'1.9.10', code:101, date:'2026-11-08', notes:[
    '修复：频谱「节奏感不对、峰值发飘」—— 柱子和光带踩不到鼓点',
    '- 主因一：音频分析器的平滑系数 0.82 太高，实测频谱值与鼓点的相关度只剩 0.24、峰值被削掉近七成。降到 0.35 后相关度 0.92，另加峰值补偿把被平滑吃掉的峰顶补回来',
    '- 主因二：柱子的频率分箱用线性映射，0~750Hz 整个低频段挤进第一根柱子，鼓点只能推动一两根。改成对数分箱（按倍频程切段），低频占到前 1/3，底鼓、贝斯、人声各有自己的柱子',
    '- 极光：删掉人工假鼓点（约 57bpm 的正弦脉冲，与音乐无关），节拍脉冲改为真实低频 4 个 bin 的能量；光带形状由波形主导，正弦只做轻摆',
    '- 星粒：脉动原来取 375~562Hz，改为真实低频；星环辐条伸缩幅度加大',
    '- 量化验证：注入 120bpm 鼓点实测，五种模式与节奏的相关度从 0.03~0.22 提升到 0.41~0.55，峰值延迟从约 130ms 降到 16~42ms',
  ]},
  { v:'1.9.9', code:100, date:'2026-11-08', notes:[
    '修复：「极光」四条光带永远平行，看起来像没分频',
    '- 根因：四条线读的是同一段波形、只做整体上下平移，形状当然一样。现在每条光带只取自己那一段频带（低→高）的能量驱动，并配独立的波数与相位；横向再分 5 点做包络，同一层内也有粗细变化，四条线互相穿插、层次分明',
    '- 其余四种模式（霓虹/星环/烈焰/星粒）逐一核查，均为逐频段驱动，无此问题',
  ]},
  { v:'1.9.8', code:99, date:'2026-11-08', notes:[
    '修复：手机版频谱整体发糊、且「极光」几乎只剩一条线',
    '- 模糊的根因：渲染分辨率被一律封顶 1.5 倍，而手机屏通常是 3 倍 —— 画布只渲染了一半像素再拉伸，必然糊。现改为「物理像素预算」：画布小（手机）就用满屏分辨率，画布大（4K 全屏）自动降级，低端设备照样不因分辨率掉帧；实测手机渲染像素从 16 万提到 33 万，帧率仍满帧',
    '- 极光只有一条线的根因：真实音乐很少把波形摆满（通常只有满幅两三成），手机画布又矮。现在每帧按实际摆幅自动增益（上限 3.5 倍防爆屏），四条光带起伏明显、彼此错开',
    '- 网页版与 APP 共用同一份绘制代码，两端的清晰度和极光效果同步修复',
  ]},
  { v:'1.9.7', code:98, date:'2026-11-07', notes:[
    '修复：用户档案页「缓存管理」里，已缓存大小和缓存上限都显示成 0 B',
    '- 根因：大小换算用 |0 取整，而它是 32 位截断——字节数一到 2GB 的整数倍（2/3/4/8/20GB）就溢出归零，5.5GB 还会错报成 1.5GB；缓存的文件本身一直都在，只是显示错了',
    '- 顺带把缓存总量记录的同一处截断也修掉，避免缓存超过 2GB 的设备下次启动时统计直接错乱',
  ]},
  { v:'1.9.6', code:97, date:'2026-11-07', notes:[
    '修复：手机版切到某些在线歌会卡住——封面都出来了，却一直没声音、进度停在 0，切走再切回来才正常',
    '- 根因一：网络流和缓存文件共用同一个播放元素，而这个元素一旦被音频引擎接管过，跨域流经它必然静音、把引擎断开则彻底没有输出；现在两类音源彻底分家，网络流用专用元素（永不接引擎，任何来源都出声），本地缓存用另一个（接引擎出频谱），互不污染',
    '- 根因二：缓存明明已经下完，但「正卡着就先别切」的判定把唯一完整的本地文件晾在一边，于是那首永远卡在 0；现在卡着的时候更要切，切过去必然能播',
    '改进：网络慢、播放迟迟起不来时，不再假装「播放中」',
    '- 状态栏如实显示「缓存中 45% · 1.9MB」并把带宽全让给缓存，下完自动接上；以前这种情况一律显示「播放中」，用户没法判断是在缓冲还是坏了',
    '- 缓存文件播到一半卡死（无报错、进度不动）时，4 秒内自动切回在线播放，不用手动切歌',
    '- 用户主动按暂停后，缓存完成不会再自己响起来',
    '修复：主界面进度条偶发停在不走（锁屏那边的进度条却正常）',
    '- 原因是进度是否可信只看「后头数据够不够」，部分机型明明在正常出声也会被判为不可信，于是主界面进度被钳住；现在只要时间轴确实在前进就照常显示',
  ]},
  { v:'1.9.4', code:95, date:'2026-11-07', notes:[
    '修复：网页版「极光」「星环」两种频谱没有效果（其余三种正常）',
    '- 根因：判断「有没有波形数据」的函数是给频域数据写的，而时域波形静音时恒为 128 不是 0 —— 于是缓存还没到手时，这两个模式拿到一条恒为 128 的死波形，画出来就是一条不动的直线。霓虹/烈焰/星粒用的是频域数据，所以不受影响',
    '- 顺带：极光/星环在没有真实分析数据时改用合成鼓点驱动，起伏明显加大，不再忽隐忽现',
    '改进：手机版在线歌曲边播边缓存时，信息窗现在会显示「播放中 · 缓存 N% · 大小」',
    '- 以前播放中一律只显示「播放中」，慢网下一首都不知道缓存到了多少；现在缓存进度实时可见，缓存完成后自动归位「播放中」',
  ]},
  { v:'1.9.3', code:94, date:'2026-11-07', notes:[
    '修复：榜单/歌单里「只有歌名」的歌曲点播动不动就报「没找到可播资源」',
    '- 根因是补全播放链接的等待时间只有 6 秒，而这个接口单次就要 2~4 秒、遇到限流还要退避重试，经常没等出结果就判了「没有」；手动搜索用的是另一条不限时的链路，所以同一首歌手动搜就有。现在按接口的重试预算放宽，并且「歌名+歌手」搜不到时会退回「只按歌名」再搜一次',
    '修复：手机版自动切歌偶发卡住、缓存好了却提示「无法播放」，切走再切回来又能播',
    '- 原因是缓存文件的加载判定太急：低端机读十几兆的缓存本来就慢，2.5 秒没读出元数据就被当成坏文件、退回到可能已过期的网络链接。现在只在浏览器明确放弃该文件时才回退，单纯「读得慢」继续等',
    '- 顺带：连续切歌时上一首的延迟回调不会再改到当前这首（之前会造成位置回跳、进度卡住）',
  ]},
  { v:'1.9.2', code:93, date:'2026-11-07', notes:[
    '网页版在线音乐修复：音质选择真正生效，不再每首都拉无损大文件',
    '- 修复：音质参数名写错（接口只认 br，代码传的是 bitrate），选 128 也照样给 FLAC —— 单曲 40~50MB、码率 1.4Mbps，网页里边下边播很容易卡在「播放中、进度不动」；现在按所选码率取 MP3，默认 320k 约 10MB',
    '- 修复：PC/网页端不再把跨域网络流接进音频滤波器。部分 CDN 不给跨域头，接管后浏览器按规则直接输出静音（界面正常、就是没声）；现在网络流走原生出声，同源缓存到手后再接频谱，宁可晚几秒出频谱也不冒险静音',
    '- 顺带：播放失败提示会带上媒体错误码，便于定位是链接失效还是解码不支持',
  ]},
  { v:'1.9.1', code:92, date:'2026-11-07', notes:[
    '网页版修复：排行榜恢复 + 在线音乐不再「点了不播」',
    '- 修复：网页版排行榜用不了——两家榜单接口都不给跨域头，原先兜底的公共代理已全部停服；现改由机器人每天抓取、存成同源数据，网页直接读，不再依赖任何第三方代理',
    '- 修复：网页版在线音乐偶发播不了——接口 503（限流）时代码直接放弃，还转头去等已停服的代理，每次白卡十几秒；现在会自动重试，已死代理也从链路里摘除',
    '- 顺带：连续切歌不再因为几个卡住的请求把连接池占满（这正是「点哪首都不播」的成因）',
    '- APP 端榜单仍走原生直连更实时；本地音乐、歌单、音效、外观均不受影响',
    '- 本版同时包含 1.9.0-beta1 的源码架构重构（拆成 24 个模块，行为与 1.8.22 完全一致）'
  ]},
  { v:'1.9.0-beta1', code:90, date:'2026-11-07', notes:[
    '内部结构重构（这一版没有任何功能变化）',
    '· 把 7300 行的单文件拆成 23 个按职责划分的源码模块，改功能时不用再全文搜索',
    '· 构建时自动拼回单文件，产物与上一版逐字节一致——外观、播放、歌单、设置全部照旧',
    '· 新增架构守卫测试：结构完整性、构建可复现、JS 语法、单一版本号来源',
    '· 为什么值得发：以后修 bug 和加功能更快，也不会改到 A 处弄坏 B 处'
  ]},
  { v:'1.8.22', code:88, date:'2026-11-07', notes:[
    '横屏布局再平衡：左宽右窄、语言键归队',
    '- 横屏左列往右扩约 19mm（窄屏自动收敛），右列歌单不再占那么宽，两侧比例更匀称',
    '- 横屏时「语言选择」移入左列工具条，排在排行榜和帮助之间；顶栏第一排只剩 品牌·徽标·皮肤·用户·退出，更清爽',
    '- 音效/音质两个下拉按内容长短分配宽度，横屏下「自动（默认）」不再被截断',
    '- 竖屏布局不受影响：语言键仍在顶栏帮助键左边，皮肤键仍在第三排'
  ]},
  { v:'1.8.21', code:87, date:'2026-11-07', notes:[
    '横屏顶栏与工具条布局再优化',
    '- 横屏时「帮助」键从顶栏移到左列工具条末位（打开音乐 / 在线搜索 / 排行榜 / 帮助），顶栏少一个挤位、功能入口排在一起更顺',
    '- 窄屏横屏（≤620px 宽）工具条自动收成无图标紧凑样式，四个键仍是一行，歌词区不会被挤矮',
    '- 皮肤下拉保持在顶栏第一排右端不变；竖屏布局不受影响'
  ]},
  { v:'1.8.20', code:86, date:'2026-11-07', notes:[
    '横屏适配修补 + 播放状态更诚实',
    '- 修复：横屏时左右两栏结合处按键被遮挡（窄横屏下工具条放不下整行溢出，现自动换行，任何宽度都完整可见）',
    '- 修复：歌曲信息窗的封面图超出边框（转屏后尺寸没跟着重算；现在横屏一律按窗高自适应，竖屏转屏后也会自动重算）',
    '- 改进：切歌后「显示播放中但进度不动」分不清没源还是在缓存——现在会实时显示「缓冲中 N%」，缓存有没有在涨一眼可辨；链接真失效仍会弹错误提示',
    '- 改进：横屏顶栏恢复「金玉版」徽标；皮肤下拉搬到顶栏第一排右端，左列工具条只剩三个键，歌词区不再被挤矮',
    '- 补充：播放中/已暂停/缓冲中等状态文字补齐英文词条'
  ]},
  { v:'1.8.20-beta1', code:84, date:'2026-11-07', notes:[
    '更新通道分流：测试版与正式版分开走',
    '- 版本弹窗新增「更新通道」切换：正式版 / 测试版，随时可来回切',
    '- 测试版更新更早，但可能不稳定；稳定后提升为正式版，测试版用户会收到升级提示',
    '- 测试版发布用预发布（prerelease）标记，正式版用户不会误收到测试版推送',
    '- 音效/音质下拉的展开列表补了字号与行高（此前用系统默认大字号）',
    '- 版本弹窗「检查更新/复制下载链接」补主题配色（此前是白底默认样式）'
  ]},
  { v:'1.8.19', code:83, date:'2026-11-07', notes:[
    '排行榜界面多语言补全',
    '- 排行榜弹窗的状态提示、toast、按钮动态文案（刷新中/取到N首/已加入N首等）补齐英文词条',
    '- 含数字与歌单名的动态组合文案用句式正则翻译：榜单名、歌名保留原文（接口数据不硬编码翻译）',
    '- 英文模式下动态写入的提示由实时翻译机制自动生效；中↔英来回切换均正确还原'
  ]},
  { v:'1.8.18', code:82, date:'2026-11-07', notes:[
    '- 修复：连续点几首在线歌后彻底没声音，界面与封面都正常，之后切哪首都不播',
    '- 根因一：第一首缓存完成后切到了本地播放，声音被接到音频处理链上；切下一首改回网络流时这条链没断开，跨域网络流被浏览器按跨域规则判为不可读，直接输出静音',
    '- 根因二：自愈代码试图重建音频链，但同一个播放元素只能接入一次，重建必然失败且先把唯一通路断开，等于把声音彻底掐死、无法恢复',
    '- 根因三：切换到本地文件时只等一个「加载完成」事件，事件不来就永远僵住，后面切什么都救不回',
    '- 根因四：解析播放链接时逐源重试没有时间上限，也不理会「用户已切歌」，连点几首就叠出一串慢请求，把带宽和连接数吃光',
    '- 对策：网络流一律不进音频处理链（只有本地文件才接）、换源与切歌都先摘链、所有等待都加超时与回退',
    '- 兜底：万一链路确实救不回来，自动改用原生输出续播同一首——宁可少个频谱动画，也不能没声音'
  ]},
  { v:'1.8.17', code:81, date:'2026-11-07', notes:[
    '修复连续切歌几次后「进度在走但没声音」',
    '- 现象：连续快速切歌后，进度条照常前进却完全没声音；点一下暂停再播放，缓存完就恢复',
    '- 原因：切歌时把增益淡到 0 再拉回，快速连切时音频上下文会被系统挂起（suspended），媒体元素仍在解码走时间轴，但声音链路不再处理 → 静音；旧代码只重试恢复一次，失败后只能等用户下一次点按',
    '- 对策：新增常驻「静音守卫」，每 1.5 秒核对一次——上下文没运行就拉回、增益与音量滑块不一致就对齐、元素被系统悄悄暂停就续播；频谱连续全零则重挂输出链，仍无声就自动做一次「暂停→播放」（你自己验证有效的那个动作）',
    '- 播放失败不再直接报错：快速连切时 play() 常被新的加载打断，现在会自动重试一次，避免留下半死状态',
    '- 用户主动暂停不会被守卫抢着播，只修「UI 认为在播却没声」的情况'
  ]},
  { v:'1.8.16', code:80, date:'2026-11-07', notes:[
    '排行榜按钮配色与状态优化',
    '- 「刷新」「全部加入歌单」此前是浏览器默认白底，现改为跟面板一致的主题样式：「全部加入歌单」为主题色主按钮、「刷新」为常规按钮，悬停/按下都有反馈',
    '- 榜单没有可用曲目时「全部加入歌单」自动置灰，不再「点了没反应」',
    '- 点「刷新」后按钮显示「刷新中…」并临时禁用，完成（或失败）后自动恢复',
    '- 榜单列表取不到时同步清空曲目与按钮状态，避免残留上一份可点击的「全部加入」'
  ]},
  { v:'1.8.15', code:79, date:'2026-11-07', notes:[
    '新增「排行榜」：权威榜单一键加入歌单',
    '- 第三排新增「排行榜」按键（打开音乐/在线搜索/排行榜/外观/退出 五键一排）',
    '- 弹窗可选榜单来源：网易云、酷狗（均取官方榜单接口），含热歌/新歌/飙升等几十个榜',
    '- 榜单可单首加入或全部加入歌单，重复的歌自动跳过',
    '- 加入的歌只有歌名和歌手，点歌播放时会自动搜索这首歌，接上现有播放/缓存/歌词链路',
    '- 榜单数据按天缓存，同一天内不重复请求；APK 内走原生通道直连，不受浏览器跨域限制',
    '- 「清空缓存」等原有功能不受影响'
  ]},
  { v:'1.8.14', code:78, date:'2026-11-07', notes:[
    '- 加固：歌词改存 IndexedDB 独立空间，不再挤占歌单/设置共用的 localStorage 配额',
    '- 收藏几百上千首的歌词也不会再撑爆存储、连累歌单和设置保存失效',
    '- 老用户升级时自动把已存的歌词搬进新空间，无感知、不需任何操作',
    '- 「清空缓存」只清歌曲文件，歌词保留'
  ]},
  { v:'1.8.13', code:77, date:'2026-11-06', notes:[
    '- 回滚 v1.8.12 的播放改动：该版为避免「开头被吞」而在蓝牙/前 8 秒不做本地缓存热切，结果在线歌曲全程改走流式，连续切歌时容易卡住不上声',
    '- 播放行为恢复到 v1.8.11（缓存下完即原位接续），在线歌单切歌恢复正常',
    '- 「切歌后从四五秒处开始」的问题本轮暂不处理，后续用不影响播放的方式单独验证'
  ]},
  { v:'1.8.11', code:75, date:'2026-11-06', notes:[
    '- 长按菜单歌名只显示五六个字，四个按钮始终保持同一排且完整在屏幕内'
  ]},
  { v:'1.8.10', code:74, date:'2026-11-06', notes:[
    '- 修复：歌名很长时长按菜单被挤出屏幕、「移除」键点不到',
    '- 菜单宽度限制在屏幕内（歌名自动压缩截断），极窄屏兜底再钳制一次'
  ]},
  { v:'1.8.9', code:73, date:'2026-11-06', notes:[
    '- 版本弹窗操作区置顶：「检查更新」「复制下载链接」移到更新记录上方，重开自动回顶部',
    '- 帮助页「检查更新」恢复原位（上一版误移）'
  ]},
  { v:'1.8.8', code:72, date:'2026-11-06', notes:[
    '- 帮助页「检查更新」移到最顶部（原来在最底部，要滚很久）',
    '- 每次打开帮助页自动回到顶部'
  ]},
  { v:'1.8.7', code:71, date:'2026-11-06', notes:[
    '- 新增：缓存管理顶部提示——升级请直接覆盖安装，卸载或清除数据会连缓存歌曲一起删掉',
    '- 固定 APK 签名，确保任何版本都能覆盖安装（覆盖安装不删数据目录，已缓存歌曲自动保留）'
  ]},
  { v:'1.8.6', code:70, date:'2026-11-06', notes:[
    '- 修复：帮助页「检查更新」恢复为应用内一键更新（v1.7.2 误改成复制直链，导致只能跳浏览器）',
    '- 版本弹窗新增「复制下载链接」作为备用入口'
  ]},
  { v:'1.8.5', code:69, date:'2026-11-06', notes:[
    '- 暂停时缓存全速下载（不再为播放让路），并显示缓存百分比'
  ]},
  { v:'1.8.4', code:68, date:'2026-11-06', notes:[
    '- 修复：慢网下缓存和播放抢同一条带宽互相拖死（缓存下载改为给播放让路）',
    '- 修复：缓存到手热切换时位置往回退、听着像重了一段',
    '- 缓存下载超时改为「无进展」判定，无损大文件不再 5 秒判死'
  ]},
  { v:'1.7.2', code:63, date:'2026-11-05', notes:[
    '- 新增：手机/平板在帮助页点「检查更新」可直接复制 APK 下载直链（老浏览器打不开下载页时更省事）',
    '- 发版流程自动化：上传到 GitHub 时统一使用纯英文文件名，直链更稳'
  ]},
  { v:'1.7.1', code:62, date:'2026-11-05', notes:[
    '- 修复：语言在中↔英之间来回切换时，搜索框提示语等文案卡在英文不还原',
    '- 补齐「在线搜索」按钮英文提示'
  ]},
  { v:'1.7.0', code:61, date:'2026-11-05', notes:[
    '- 新增：蓝牙耳机/音箱断开自动暂停、重新连上继续播放（可在用户页开关）',
    '- 修复：锁屏进度条单位换算'
  ]},
  { v:'1.6.4', code:60, date:'2026-11-05', notes:[
    '- 修复锁屏/通知栏进度条不走的单位换算 bug（秒→毫秒）'
  ]},
  { v:'1.6.3', code:59, date:'2026-11-05', notes:[
    'API源面板新增「启用社区源」一键按钮：接口清单托管在 GitHub 仓库，机器人定期巡检，死源自动标记、可用源优先——接口全挂时不用再自己找地址。',
    '搜索全部失败时的提示里也会引导一键启用社区源。'
  ]},
  { v:'1.6.2', code:58, date:'2026-11-05', notes:[
    '修复：帮助页「检查更新」点了没反应的问题（更新弹窗没有弹出）。现在点击后会直接弹出更新窗口并开始检查。'
  ]},
  { v:'1.6.1', code:57, date:'2026-11-05', notes:[
    '帮助弹窗里新增「检查更新」按钮：不用再找版本号入口，打开帮助页直接就能检查和升级（当前版本号显示在按钮上）。'
  ]},
  { v:'1.6.0', code:56, date:'2026-11-05', notes:[
    '新增「一键更新」：帮助弹窗里的「检查更新」现在直接联网查询最新版本（无需配置清单地址），发现新版点「立即更新」即可应用内下载并自动拉起安装器，覆盖安装保留全部数据。',
    '新版本发布后会自动提醒（每 6 小时静默检查一次）。'
  ]},
  { v:'1.5.3', code:55, date:'2026-11-05', notes:[
    '修复：首次播放「已缓存歌曲」时频谱（极光/星环等）不动的问题 —— 缓存直播路径漏了把音频接进频谱链路，现在与在线播放同一条链路。',
    '锁屏进度条优化：播放中每秒同步一次进度；锁屏进度条现在支持拖动定位，拖完立即跳转。'
  ]},
  { v:'1.5.2', code:54, date:'2026-11-05', notes:[
    '修复锁屏媒体控制不显示的问题：原生插件注册时机不对（须在系统初始化之前），导致播放页面根本连不上原生服务。'
  ]},
  { v:'1.5.1', code:53, date:'2026-11-05', notes:[
    '缓存上限新增「8 GB」「20 GB」两档（最高 20 GB）：高清/无损歌曲一首 30~80MB，重度听众可以放心多存。'
  ]},
  { v:'1.5.0', code:52, date:'2026-11-05', notes:[
    '新增「锁屏 / 通知栏播放控制」（安卓 App）：锁屏界面显示歌名、歌手与进度，可直接播放、暂停、切上一首/下一首。',
    '后台稳定播放：改用原生前台媒体服务撑住播放进程，回桌面、锁屏后音乐不再被系统冻结。',
    '退出播放器时自动收起媒体通知；网页版行为完全不变（此功能仅 APK 内生效）。'
  ]},
  { v:'1.4.0', code:51, date:'2026-11-04', notes:[
    '新增「听过的歌自动缓存」：首次在线听完的歌存进本机（IndexedDB 持久化，关掉 App 也不丢），以后再听直接从本地取，不再花流量。',
    '缓存键按「歌名+歌手+音质」记录，不再依赖接口给的有时效链接；同一首歌换接口、换链接都能命中。',
    '用户档案页底部新增「缓存管理」：显示已缓存占用与条数，可设 200MB～20GB 上限（默认 500MB），可一键清空；超出上限自动删除最久没听的歌，不影响歌单和设置。'
  ]},
  { v:'1.3.43', code:50, date:'2026-11-04', notes:[
    '修复竖屏顶栏布局：恢复「品牌行 / 用户行 / 按钮行」三排各自独占整行的原结构（简体、繁体、英文一致），保留窄屏下按钮行内部自动换行防溢出。'
  ]},
  { v:'1.3.31', code:38, date:'2026-11-03', notes:[
    '英文翻译补全：均衡器面板（10 段/频响曲线/前级增益/全部预设）、频谱风格名、API 源状态、播放列表、帮助与关于页等 50 余处漏翻文字补齐；修复英文下「音质」标签竖排折行。窄屏英文界面防溢出：顶栏按钮自动换行，Exit 不再被挤出屏幕。'
  ]},
  { v:'1.3.31', code:37, date:'2026-11-03', notes:[
    '英文翻译补全：均衡器（10 段面板、频响曲线、前级增益、全部预设）、频谱风格名、API 源状态、播放列表、帮助与关于页等 50 余处此前漏翻的界面文字补齐；修复英文下「音质」标签竖排折行的问题。'
  ]},
  { v:'1.3.30', code:36, date:'2026-11-03', notes:[
    '频谱性能优化：暂停时自动降帧、切后台停绘，修复星粒/星环/烈焰三种频谱在低端设备（车机、电视盒子）上严重掉帧的问题，画面观感不变。均衡器升级为 10 段专业版（31Hz~16kHz）：新增实时频响曲线图、前级增益（自动防削波）、爵士/影院/柔和/响度四个新预设，旧的自定义曲线自动迁移。'
  ]},
  { v:'1.3.29', code:35, date:'2026-11-03', notes:[
    '歌曲信息窗右侧新增专辑封面位：在线歌曲自动拉取封面，本地文件读取音频内嵌封面（MP3/FLAC），没有封面时完全不占位。修复封面在竖屏下不展开、FLAC 内嵌图解析错位、封面位置在左侧等问题。'
  ]},
  { v:'1.3.28', code:34, date:'2026-11-03', notes:[
    '修复横屏用户名显示不全：放宽头像名字按键宽度上限（108px→200px），长名字可完整显示；竖屏本就自适应，无需改动。'
  ]},
  { v:'1.3.27', code:33, date:'2026-11-03', notes:[
    '修复竖屏顶部约8mm空白：竖屏窗口不再铺到状态栏区域，页面顶部留白收紧到2px，内容紧贴状态栏下沿。'
  ]},
  { v:'1.3.26', code:32, date:'2026-11-03', notes:[
    '横屏顶栏精简：只留品牌、语言、帮助、用户、退出，退出键固定在最右；打开音乐/在线搜索/皮肤移到左列工具条。',
    '竖屏去掉顶部大块空白：内容改为紧贴状态栏下方开始。'
  ]},
  { v:'1.3.22', code:28, date:'2026-11-03', notes:[
    '横屏顶栏右侧新增「退出」按钮，不用再退回竖屏找退出。',
    '横屏时「上一曲/播放/下一曲」与「收藏/定时/随机/循环」合并为一排，省出的高度全部给歌词栏，歌词区高度接近翻倍。',
    '歌曲信息窗右侧新增封面位：在线歌曲自动显示专辑封面，本地文件读取音频内嵌封面；没有封面时不占任何空间。'
  ]},
];

function verCmp(a,b){                      /* 返回 >0 表示 a 比 b 新（支持 1.8.20-beta2 形式） */
  function parse(v){
    v=String(v||'').trim().replace(/^v/i,'');
    const m=v.match(/^(\d+(?:\.\d+)*)(?:-beta\.?(\d+))?$/i);
    const nums=(m?m[1]:v).split('.').map(function(x){ return parseInt(x,10)||0; });
    /* 无 beta 后缀视为正式版：同号时正式版新于任何 beta（1.8.20 > 1.8.20-beta9） */
    const beta=m?(m[2]?parseInt(m[2],10):1e9):1e9;
    return {nums:nums, beta:beta};
  }
  const A=parse(a), B=parse(b);
  for(let i=0;i<Math.max(A.nums.length,B.nums.length);i++){
    const d=(A.nums[i]||0)-(B.nums[i]||0);
    if(d) return d;
  }
  return A.beta-B.beta;
}

/* 版本号唯一填充点：徽标、页脚、弹窗标题全部由 APP_VER 生成。
   以后发版只改最上面的 APP_VER / APP_CODE 两行，不会再出现"某处忘了改"。 */
function paintVersion(){
  const badge=$('verBadge'); if(badge) badge.textContent='v'+APP_VER;
  const foot=$('footVer');  if(foot)  foot.textContent='v'+APP_VER;
  const sub=$('verSub');    if(sub)   sub.textContent='当前 v'+APP_VER;
}
paintVersion();

function renderVerList(){
  const box=$('verBody'); if(!box) return;
  box.innerHTML=CHANGELOG.map(c=>{
    const cur = c.v===APP_VER;
    return '<div style="margin-bottom:10px">'
      + '<div style="font-size:12px;font-weight:700;color:'+(cur?'var(--accent-hi)':'var(--txt)')+'">'
      + c.v + (cur?' <span class="ver-tag">当前</span>':'') + ' <span style="font-weight:400;color:var(--txt-dim)">'+c.date+'</span></div>'
      + '<ul class="ver-list">' + c.notes.map(n=>'<li>'+n+'</li>').join('') + '</ul></div>';
  }).join('');
}

function openVerDlg(){
  paintVersion();
  renderVerList();
  $('verMask').classList.add('show');
  /* 每次打开都从顶部开始：操作按钮已置顶，不能因为上次看记录滚到底就又看不到 */
  try{ var vm=$('verMask').querySelector('.modal'); if(vm) vm.scrollTop=0; }catch(e){}
}
$('verBadge').addEventListener('click',openVerDlg);
$('btnCloseVer').addEventListener('click',()=>$('verMask').classList.remove('show'));
$('verMask').addEventListener('click',e=>{ if(e.target===$('verMask')) $('verMask').classList.remove('show'); });

/* ---- 检查更新 ---- */
const UPD_KEY='winamper_update_feed';       /* 更新清单地址（可选，留空则不联网检查） */
const UPD_LAST='winamper_update_last';      /* 上次检查时间 */
const UPD_CH='winamper_update_channel';     /* 更新通道：stable / beta */
/* 测试版的「最新版本」清单：托管在 Gitee 仓库（GitHub 账号封禁后 Pages 已 404），APK 与网页版通用。
   Gitee 内容 API 带 ACAO:* 可跨域、正文 base64，用 giteeFileText 解开；带 versionCode，比较不受 beta 后缀影响。 */
const UPD_BETA_JSON='https://gitee.com/api/v5/repos/siwey/winamper-player/contents/update.json';
let updInfo=null;

function isBetaVer(v){ return /-beta\d*$/i.test(String(v||'')); }
/* 通道默认值：测试版包自动走测试版通道，正式版包走正式通道。
   用户手动选过就以选择为准（存本地）。 */
function updChannel(){
  let v=''; try{ v=localStorage.getItem(UPD_CH)||''; }catch(e){}
  if(v==='stable'||v==='beta') return v;
  return isBetaVer(APP_VER)?'beta':'stable';
}
function setUpdChannel(v){
  try{ localStorage.setItem(UPD_CH, v==='beta'?'beta':'stable'); }catch(e){}
  paintUpdChannel();
}
function paintUpdChannel(){
  const ch=updChannel(), seg=$('verChSeg'), hint=$('verChHint');
  if(seg) seg.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-ch')===ch); });
  if(hint) hint.textContent = ch==='beta'
    ? '测试版更新更早，可能不稳定；用一阵没问题再转正式版'
    : '正式版更稳；想尝鲜可以切到测试版';
}
function updFeedUrl(){
  try{ return (localStorage.getItem(UPD_KEY)||'').trim(); }catch(e){ return ''; }
}
function updUpdPlugin(){ const cap=window.Capacitor; return (cap&&cap.isNativePlatform&&cap.isNativePlatform()&&cap.Plugins&&cap.Plugins.UpdatePlugin)?cap.Plugins.UpdatePlugin:null; }

/* 测试版通道：读随测试版网页部署的 update.json（带 versionCode，比较基于 code，
   不受 "-beta1" 这类后缀影响；正式版提升后这里的 code 更大，测试版用户会被引导升级到正式版）。 */
async function fetchBetaUpdate(manual){
  let j=null;
  try{
    const txt=await giteeFileText(UPD_BETA_JSON,9000);
    if(txt) j=JSON.parse(txt);
  }catch(e){}
  if(!j || !j.url){
    if(manual) showUpdResult('检查更新失败','无法连接测试版更新服务器。\n稍后再试，或把更新通道切回「正式版」。');
    return null;
  }
  const remote=String(j.version||'').trim();
  const code=Number(j.code||0);
  const newer = code ? (code>APP_CODE) : (verCmp(remote,APP_VER)>0);
  if(!newer){
    if(manual) showUpdResult('已是最新版本 v'+APP_VER, '当前没有更新的测试版。');
    return null;
  }
  try{ localStorage.setItem(UPD_LAST,String(Date.now())); }catch(e){}
  updInfo={version:remote||('code '+code), code:code, url:String(j.url),
           notes:Array.isArray(j.notes)?j.notes.filter(function(x){return x&&String(x).trim();}).slice(0,6):[]};
  return updInfo;
}

async function fetchUpdateInfo(manual){
  /* 桌面单文件版不走 APK 更新通道，避免误提示下载安卓安装包 */
  if(window.__desktopMode){
    if(manual) toast('桌面版不走 APK 更新通道：替换 index.html 后重新打包 exe 即可','warn');
    return null;
  }
  /* 测试版通道优先：它可能是 beta，也可能是已提升的正式版（同一个地址） */
  if(updChannel()==='beta'){
    const b=await fetchBetaUpdate(manual);
    if(b||manual) return b;
    /* 静默检查时测试版清单取不到，退回正式通道再试一次，别让用户完全收不到更新 */
  }
  const feed=updFeedUrl();
  const up=updUpdPlugin();
  /* APK 内：优先直接问 Gitee 最新 Release，无需用户配置清单 */
  if(up){
    try{
      const r=await up.checkLatest();
      const remote=String((r&&r.version)||'').trim();
      if(remote&&verCmp(remote,APP_VER)>0){
        try{ localStorage.setItem(UPD_LAST,String(Date.now())); }catch(e){}
        const notes=[];
        try{
          String((r&&r.notes)||'').split(/\r?\n/).forEach(function(l){
            l=l.replace(/^[-*]\s*/,'').replace(/^#+\s*/,'').trim();
            if(l&&l.length>6&&l.length<200) notes.push(l);
          });
        }catch(e){}
        updInfo={version:remote,code:0,url:String((r&&r.url)||''),notes:notes.slice(0,6)};
        return updInfo;
      }
      updInfo=null;
      if(manual) showUpdResult('已是最新版本 v'+APP_VER,'当前没有可用的更新。');
      return null;
    }catch(e){
      /* Gitee 不通时回退到用户配置的清单地址；都没有再报错 */
      if(!feed){
        if(manual) showUpdResult('检查更新失败','无法连接更新服务器：'+((e&&e.message)||e)+'\n稍后再试，或继续用当前版本。');
        return null;
      }
    }
  }
  if(!feed){
    if(manual){
      const box=$('verUpdateBox'), msg=$('verUpdateMsg'), btn=$('btnDoUpdate');
      box.style.display='';
      msg.innerHTML='<b style="color:var(--txt)">当前版本 v'+esc(APP_VER)+'</b><br>'
        +'还没有设置更新清单地址，所以不会联网检查。<br>'
        +'把一行 <code>https://你的空间/winamper.json</code> 填进下面，就能自动提示新版本。'
        +'<input id="updFeedInput" placeholder="https://example.com/winamper.json" '
        +'style="width:100%;box-sizing:border-box;margin-top:6px;font-family:inherit;font-size:12px;padding:5px 7px;'
        +'background:var(--lcd);border:1px solid var(--chrome-edge);border-radius:4px;color:var(--lcd-text)">';
      btn.style.display='none';
      $('btnLaterUpdate').textContent='保存地址';
    }
    return null;
  }
  try{
    const sep = feed.indexOf('?')>=0 ? '&' : '?';
    const r = await fetch(feed+sep+'t='+Date.now(), {cache:'no-store'});
    if(!r.ok) throw new Error('HTTP '+r.status);
    const j = await r.json();
    /* 清单格式：{"version":"1.2","code":3,"url":"https://.../app.apk","notes":["..."]} */
    const remote = String(j.version||j.v||'').trim();
    const code = Number(j.code||j.versionCode||0);
    if(!remote && !code){ throw new Error('清单格式不对'); }
    const newer = code ? (code>APP_CODE) : (verCmp(remote,APP_VER)>0);
    try{ localStorage.setItem(UPD_LAST, String(Date.now())); }catch(e){}
    if(newer){
      updInfo={version:remote,code:code,url:String(j.url||j.apk||''),notes:(j.notes||j.changelog||[]).slice(0,8)};
      return updInfo;
    }
    updInfo=null;
    if(manual) showUpdResult('已是最新版本 v'+APP_VER, '当前没有可用的更新。');
    return null;
  }catch(e){
    if(manual) showUpdResult('检查更新失败', '无法读取更新清单：'+((e&&e.message)||e));
    return null;
  }
}
function showUpdResult(title,detail){
  const box=$('verUpdateBox'), msg=$('verUpdateMsg'), btn=$('btnDoUpdate');
  box.style.display='';
  msg.innerHTML='<b style="color:var(--txt)">'+esc(title)+'</b><br>'+esc(detail||'');
  btn.style.display='none';
  $('btnLaterUpdate').textContent='知道了';
}

/* 下载并安装：Android 端交给系统浏览器/下载管理器，
   同签名的 APK 覆盖安装会保留应用数据（歌单、用户、设置都在），属于原地升级。 */
async function doUpdate(){
  if(!updInfo||!updInfo.url){ toast('没有可用的下载地址','warn'); return; }
  const url=updInfo.url;
  const up=updUpdPlugin();
  /* APK 内：应用内下载（带进度），完成后自动拉起系统安装器 */
  if(up){
    const msg=$('verUpdateMsg'), btn=$('btnDoUpdate');
    btn.disabled=true; btn.textContent='下载中…';
    let progCb=null, doneCb=null, errCb=null;
    const setMsg=function(t){ if(msg) msg.innerHTML='<b style="color:var(--accent-hi)">正在更新到 v'+esc(updInfo.version||'')+'</b><br>'+t; };
    try{
      progCb=await up.addListener('progress',function(e){
        const p=(e&&(e.percent!=null?e.percent:e.data&&e.data.percent))||0;
        setMsg('已下载 '+p+'%'+(p<100?'（请保持网络畅通）':'，正在准备安装…'));
      });
      doneCb=await up.addListener('done',function(){
        setMsg('下载完成，正在打开安装器…<br><span style="color:var(--txt-dim)">系统可能会询问「允许安装」，同意后点安装即可覆盖更新，数据全部保留。</span>');
        btn.textContent='已打开安装器';
        toast('下载完成，请在弹出的安装器里点「安装」','ok');
      });
      errCb=await up.addListener('error',function(e){
        const m=(e&&(e.message!=null?e.message:e.data&&e.data.message))||'未知错误';
        setMsg('更新失败：'+esc(String(m))+'<br>可稍后重试，或到 Gitee 仓库下载。');
        btn.disabled=false; btn.textContent='重试更新';
      });
      setMsg('已下载 0%');
      await up.downloadAndInstall({url:url});
    }catch(e){
      setMsg('更新失败：'+esc(String((e&&e.message)||e)));
      btn.disabled=false; btn.textContent='重试更新';
    }
    return;
  }
  /* 网页版：打开浏览器下载 */
  try{
    const cap=window.Capacitor;
    if(cap&&cap.isNativePlatform&&cap.isNativePlatform()&&cap.Plugins&&cap.Plugins.Browser){
      await cap.Plugins.Browser.open({url:url});
      return;
    }
  }catch(e){}
  try{
    const a=document.createElement('a'); a.href=url; a.target='_blank'; a.rel='noopener';
    document.body.appendChild(a); a.click(); a.remove();
    toast('已打开下载页，下载完成后点击安装即可覆盖更新','ok');
  }catch(e){ toast('打开下载页失败：'+((e&&e.message)||e),'err'); }
}
$('btnDoUpdate').addEventListener('click',doUpdate);
$('btnLaterUpdate').addEventListener('click',function(){
  const inp=$('updFeedInput');
  if(inp){                                   /* 这一支是"保存更新清单地址" */
    const v=(inp.value||'').trim();
    try{ localStorage.setItem(UPD_KEY, v); }catch(e){}
    $('verUpdateBox').style.display='none';
    toast(v?'更新清单已保存，之后会自动检查新版本':'已清空更新清单地址','ok');
    if(v) fetchUpdateInfo(true);
    return;
  }
  $('verMask').classList.remove('show');
});

function checkUpdateManual(){
  const box=$('verUpdateBox'), msg=$('verUpdateMsg'), btn=$('btnDoUpdate');
  box.style.display='';
  msg.innerHTML='正在检查…';
  btn.style.display='none';
  $('btnLaterUpdate').textContent='关闭';
  fetchUpdateInfo(true).then(info=>{ if(info) showUpdateBanner(info); });
}

/* 启动后自动静默检查一次（APK 内直接问 Gitee；网页版需设置过清单地址；距上次检查超过 6 小时才联网） */
function autoCheckUpdate(){
  if(!updUpdPlugin()&&!updFeedUrl()) return;
  let last=0;
  try{ last=+localStorage.getItem(UPD_LAST)||0; }catch(e){}
  if(Date.now()-last < 6*3600*1000) return;
  fetchUpdateInfo(false).then(info=>{ if(info) showUpdateBanner(info); }).catch(function(){});
}
function showUpdateBanner(info){
  const box=$('verUpdateBox'), msg=$('verUpdateMsg'), btn=$('btnDoUpdate');
  box.style.display='';
  msg.innerHTML='<b style="color:var(--accent-hi)">发现新版本 v'+esc(info.version||'')+'</b><br>'
    + (info.notes&&info.notes.length ? esc(info.notes.join('；')) : '建议更新以获得最新修复。')
    + '<br><span style="color:var(--txt-dim)">覆盖安装会保留歌单、用户和设置。</span>';
  btn.style.display='';
  $('btnLaterUpdate').textContent='稍后';
  const badge=$('verBadge');
  if(badge){ badge.textContent='v'+APP_VER+' ↗'; badge.style.borderColor='var(--accent-hi)'; badge.title='有新版本 v'+(info.version||''); }
  toast('发现新版本 v'+(info.version||'')+'，点左上角版本号查看','ok');
}

function renderProfileSel(){ const sel=$('profileSel'); sel.innerHTML=''; Object.keys(store.profiles).forEach(n=>{ const o=document.createElement('option'); o.value=n; o.textContent=n+(n===store.current?'（当前）':''); sel.appendChild(o); }); sel.value=store.current; }
$('btnSwitchProfile').addEventListener('click',()=>{ const n=$('profileSel').value; if(!store.profiles[n]) return; store.current=n; saveStore(); applyProfile(); toast('已切换用户：'+n); $('userMask').classList.remove('show'); });
$('btnCreateProfile').addEventListener('click',()=>{
  const n=$('newProfileName').value.trim();
  if(!n){ toast('请输入昵称','warn'); return; }
  if(store.profiles[n]){ toast('该用户已存在','warn'); return; }
  store.profiles[n]=defaultProfile(); store.current=n; saveStore(); $('newProfileName').value='';
  applyProfile(); renderProfileSel(); toast('已创建并切换到：'+n);
});
$('btnDeleteProfile').addEventListener('click',()=>{
  const n=$('profileSel').value;
  if(!n || !store.profiles[n]){ toast('请先选择要删除的用户','warn'); return; }
  if(Object.keys(store.profiles).length<=1){ toast('至少需要保留一个用户','warn'); return; }
  if(!confirm('确定删除用户「'+n+'」？该用户的歌单、头像与设置将一并删除，且不可恢复。')) return;
  delete store.profiles[n];
  if(store.current===n){ store.current=Object.keys(store.profiles)[0]||'访客'; if(!store.profiles[store.current]) store.profiles[store.current]=defaultProfile(); }
  saveStore(); applyProfile(); renderProfileSel();
  toast('已删除用户：'+n);
});

