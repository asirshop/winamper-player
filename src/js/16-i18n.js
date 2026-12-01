/* ================= 多语言（简体中文 / 繁體中文 / English） ================= */
(function(){
  var S2T={"与":"與","丝":"絲","丢":"丟","两":"兩","个":"個","为":"爲","么":"麼","义":"義","乐":"樂","于":"於","仅":"僅","从":"從","仓":"倉","优":"優","会":"會","传":"傳","伦":"倫","体":"體","侧":"側","关":"關","内":"內","册":"冊","写":"寫","冲":"衝","决":"決","准":"準","几":"幾","击":"擊","则":"則","刚":"剛","创":"創","删":"刪","别":"別","办":"辦","务":"務","动":"動","势":"勢","区":"區","单":"單","占":"佔","历":"歷","压":"壓","参":"參","双":"雙","发":"發","变":"變","叠":"疊","台":"臺","号":"號","后":"後","吗":"嗎","听":"聽","启":"啓","响":"響","图":"圖","圆":"圓","块":"塊","声":"聲","处":"處","备":"備","复":"復","头":"頭","夹":"夾","实":"實","宽":"寬","对":"對","导":"導","将":"將","尘":"塵","尝":"嘗","尽":"盡","层":"層","峰":"峯","带":"帶","帧":"幀","帮":"幫","干":"幹","并":"並","库":"庫","应":"應","开":"開","异":"異","弃":"棄","弹":"彈","强":"強","当":"當","录":"錄","径":"徑","态":"態","恒":"恆","悬":"懸","户":"戶","执":"執","扩":"擴","扰":"擾","抛":"拋","报":"報","拦":"攔","择":"擇","挂":"掛","挡":"擋","挤":"擠","损":"損","换":"換","据":"據","摇":"搖","撑":"撐","数":"數","断":"斷","无":"無","旧":"舊","时":"時","昵":"暱","显":"顯","暂":"暫","机":"機","权":"權","条":"條","来":"來","杰":"傑","极":"極","构":"構","标":"標","栏":"欄","样":"樣","档":"檔","检":"檢","横":"橫","樱":"櫻","没":"沒","测":"測","浏":"瀏","涨":"漲","渐":"漸","滚":"滾","满":"滿","点":"點","热":"熱","状":"狀","独":"獨","环":"環","现":"現","电":"電","画":"畫","盖":"蓋","盘":"盤","码":"碼","确":"確","离":"離","种":"種","称":"稱","类":"類","紧":"緊","红":"紅","约":"約","级":"級","线":"線","组":"組","细":"細","终":"終","经":"經","结":"結","绘":"繪","给":"給","络":"絡","绝":"絕","统":"統","继":"繼","绪":"緒","续":"續","绿":"綠","缀":"綴","缓":"緩","编":"編","缝":"縫","缩":"縮","网":"網","联":"聯","肤":"膚","胀":"脹","脉":"脈","脑":"腦","脚":"腳","脸":"臉","节":"節","荐":"薦","获":"獲","蓝":"藍","虑":"慮","补":"補","装":"裝","见":"見","观":"觀","视":"視","览":"覽","觉":"覺","触":"觸","订":"訂","认":"認","让":"讓","记":"記","许":"許","设":"設","访":"訪","证":"證","识":"識","词":"詞","试":"試","该":"該","误":"誤","请":"請","读":"讀","谁":"誰","调":"調","谱":"譜","贝":"貝","败":"敗","质":"質","贴":"貼","费":"費","赖":"賴","车":"車","转":"轉","轮":"輪","载":"載","较":"較","辉":"輝","辐":"輻","辑":"輯","输":"輸","边":"邊","达":"達","过":"過","运":"運","还":"還","这":"這","进":"進","连":"連","适":"適","选":"選","逻":"邏","释":"釋","里":"裏","钉":"釘","钟":"鍾","钮":"鈕","铺":"鋪","链":"鏈","销":"銷","锁":"鎖","错":"錯","键":"鍵","长":"長","闪":"閃","闭":"閉","问":"問","间":"間","阅":"閱","阳":"陽","际":"際","险":"險","随":"隨","隐":"隱","静":"靜","页":"頁","顶":"頂","项":"項","顺":"順","须":"須","预":"預","频":"頻","颗":"顆","题":"題","额":"額","风":"風","驱":"驅","验":"驗","齐":"齊"};
  var EN={"WINAMPER 金玉版":"WINAMPER Gold","金玉版":"Gold","全屏":"Fullscreen","帮助":"Help","访客":"Guest","外观":"Skin","经典蓝":"Classic","极客绿":"Geek","暗夜紫":"Midnight","暖阳橙":"Sunset","樱花粉":"Sakura","打开音乐":"Open Music","在线搜索":"Search Online","保存并退出":"Save & Exit","退出":"Exit","免登录 · 直连公开接口":"No login · Public API","搜索":"Search","接口地址：":"API URL:","（失效会自动跳到下一个可用接口）":"(Failed sources auto-skip to the next)","添加并探测":"Add & Probe","探测全部接口":"Probe All","清空自定义":"Clear Dead","清除无效源":"Clear Dead","只移除探测为失效的自定义源，保留可用的":"Remove only custom sources probed dead; keep working ones","拉取订阅":"Fetch Feed","导出清单":"Export List","订阅清单只认「接口地址」，不会加载或执行清单里的 .js 插件脚本（避免执行来路不明的代码）。":"The feed only imports API URLs; .js plugin scripts inside it are never loaded or executed (for safety).","在线搜索依赖公开第三方接口，歌词不保证匹配、播放链接有时效；搜索失败可点「自动换源」，无法联网时请改用本地播放。":"Online search relies on public third-party APIs. Lyrics may not match and play URLs expire. If search fails, try \"Auto Switch Source\"; use local playback when offline.","未知歌手":"Unknown Artist","就绪":"Ready","播放中":"Playing","已暂停":"Paused","缓冲中…":"Buffering…",
"蓝牙 / 耳机":"Bluetooth / Headset","断开自动暂停":"Pause on disconnect","重新连上继续播放":"Resume on reconnect","音效":"FX","原声":"Original","低音增强":"Bass Boost","流行":"Pop","摇滚":"Rock","古典":"Classical","电子":"Electronic","人声清晰":"Vocal Clarity","高音增强":"Treble Boost","音质":"Quality","自动（默认）":"Auto (Default)","SQ 无损":"SQ Lossless","HQ 高品":"HQ High","柱状":"Bars","歌词":"Lyrics","展开 ▾":"Expand ▾","收起 ▴":"Collapse ▴","在线匹配歌词":"Match Lyrics Online","暂无歌词":"No lyrics","打开 .lrc 歌词文件":"Open .lrc lyrics file","播放列表":"Playlist","1 首":"1 track","全部 ▾":"All ▾","默认歌单":"Default Playlist","+ 新建":"+ New","重命名":"Rename","删除":"Delete","+ 添加本地音乐":"+ Add Local Music","清空":"Clear","导出歌单":"Export Playlist","导入歌单":"Import Playlist","拖到此":"Drag here,","，或点「添加本地音乐」":"or click \"Add Local Music\"","◀ 上一页":"◀ Prev","下一页 ▶":"Next ▶","撤销":"Undo","收起":"Collapse","本机保存·无需密码":"Saved locally · no password","头像（点击圆形选择图片，可拖动位置并缩放后裁成圆形）":"Avatar (click the circle to pick an image; drag and zoom, then crop to a circle)","换头像":"Change Avatar","选择图片":"Choose Image","移除头像":"Remove Avatar","仅在本机保存，跟随当前用户。":"Saved on this device only, per user.","昵称（点击右侧 ✏️ 或直接双击名字可修改当前用户的名字）":"Nickname (click ✏️ or double-click the name to rename)","改名后歌单、头像等设置均不受影响；昵称不可为空、不可与已有用户重复。":"Renaming keeps playlists, avatar and settings. The name cannot be empty or duplicate an existing user.","切换用户（在下拉框选择用户后，可点「删除」移除该用户）":"Switch User (pick a user, then Delete to remove)","切换":"Switch","新建用户（昵称）":"New User (Nickname)","创建":"Create","数据备份（文件名带当前用户名，多人不混）":"Data Backup (filename includes the current user)","清除":"Clear","网页播放器文件":"Player File","下载当前网页播放器（.html），保存到本机即可离线使用。":"Download this player (.html) and keep it for offline use.","快速上手":"Quick Start","点右上角「全屏」可让播放器铺满整块屏幕，再点一次或按 ESC 退出。":"Click \"Fullscreen\" (top right) to fill the screen; click again or press ESC to exit.","点标题栏「用户」打开档案页，输入昵称即可「新建用户」，多人互不干扰。":"Open the profile page via the \"User\" button; type a nickname and \"Create\" a new user. Each user keeps separate data.","点圆形头像区可换头像，弹窗里可拖动位置、滚轮或双指缩放，再确认裁剪成圆形；「修改昵称」可给当前用户改名，「删除」可移除某用户。":"Click the round avatar to change it: drag, wheel/pinch to zoom, then confirm the circular crop. You can also rename or remove users there.","昵称行点右侧 ✏️ 或直接双击名字即可改名；点 ↺ 可将当前用户重置为默认昵称「访客」。":"Click ✏️ (or double-click the name) to rename; tap ↺ to reset the current user to the default name \"Guest\".","拖拽本地音乐或 .lrc 歌词到列表即可播放。":"Drag local music or .lrc lyrics onto the list to play. Use \"Download this player file\" to export an offline copy.","下载在线歌曲：长按那一行选「下载」，或点行末的下载小按钮。播放过的歌直接用播放时的缓存出文件；没播过的会重新取链接，抓到的一定是真音频（不是音频就报错，不会存下打不开的假文件）。":"Downloading online songs: long-press the row and choose \"Download\", or use the small download button. Played songs reuse the playback cache; unplayed songs fetch a fresh link and are verified as real audio.","点歌单里的一行就直接播放。想处理某一首歌：在它那行上按住不放约 0.3 秒（电脑约 0.4 秒），会弹出小菜单，里面有「播放」「下载」「移除」三个键，点「移除」即删掉这首歌，底部 6 秒内还能点「撤销」原样还原。菜单外面随便点一下、按 ESC 或滚动列表都会收起菜单。":"Double-click a row to play. Long-press a row (~0.3s) for a small menu with Play / Download / Remove. Removed songs can be restored via \"Undo\" within 6 seconds. Click outside, press ESC or scroll to dismiss the menu.","「清空」会先弹出确认框列出整单歌曲，清空后同样 6 秒内可撤销。行末的下载小按钮（鼠标悬停出现）点一下就下载，不参与长按。":"\"Clear\" first shows a confirmation listing all songs; clearing can also be undone within 6 seconds. The hover download button downloads instantly and does not trigger the long-press menu.","常见问题":"FAQ","关于":"About","数据存在哪里？":"Where is my data stored?","全部自动保存在本机，不上传网络；用户、歌单与设置退出后原样恢复。":"Everything is saved automatically on this device, nothing is uploaded. Users, playlists and settings are restored as-is after restart.","如何换头像 / 改名？":"How to change avatar / rename?","都在「用户」档案页里完成：选图后可拖动位置、滚轮或双指缩放，点金色 ✓ 圆形按钮确认裁圆；改名不影响已有歌单。":"All in the \"User\" profile page: pick an image, drag and zoom, then confirm the circular crop with the golden ✓ button. Renaming does not affect playlists.","如何删除用户？":"How to delete a user?","在「切换用户」下拉里选中该用户，再点红色「删除」按钮，会连同其歌单与设置一并清除。":"Select the user in the \"Switch User\" dropdown, then click the red \"Delete\" button; their playlists and settings are removed too.","如何快速改名 / 重置昵称？":"How to quickly rename / reset nickname?","昵称行点右侧 ✏️ 或直接双击名字即可修改；点 ↺ 可把当前用户重置为默认昵称「访客」。":"Click ✏️ (or double-click the name) to edit; tap ↺ to reset to the default name \"Guest\".","想把歌词或频谱放大看？":"Want a bigger lyrics / spectrum view?","在频谱窗上双击 → 频谱全屏，底部会同时显示当前这句和下一句歌词（单击可切换频谱风格）；在歌词区双击 → 歌词全屏，整屏滚动显示尽量多的行，屏幕正中有一条时间线：按住歌词上下拖动即可定位，松手就跳到那句的时间，播放中会自动跟随并把当前句停在时间线上。两种全屏都可以再双击任意处退出，也可以按 ESC 退出。":"Double-click the spectrum for fullscreen spectrum (current and next lyric line at the bottom; click to cycle styles). Double-click the lyrics for fullscreen lyrics with a center timeline: drag up/down to seek, release to jump to that line. Double-click anywhere, press ESC or use \"Exit Fullscreen\" to leave.","歌词搜不到怎么办？":"Lyrics not found?","点「在线匹配歌词」，弹窗最上面就是关键词输入框，已预填歌名（自动去掉了「(Live)」「【…】」这类尾巴）。搜不到就直接改：只留歌名、或写成「歌名 歌手」、或换成原唱名，改完点「搜索歌词」或按回车重搜；想还原点「用回歌名」。搜不到时提示会把光标放回输入框并选中文字，直接打字就能覆盖。搜索走接口候选池，某个接口失效会自动换下一个。实在没有，仍可用「打开 .lrc 歌词文件」挂本地歌词。":"Click \"Match Lyrics Online\": the keyword box at the top is pre-filled with the song title. If nothing is found, edit the keywords (title only, \"title artist\", or the original singer) and search again; \"Use Song Title\" restores it. Search goes through the source pool and auto-switches when one fails. You can always load local lyrics via \"Open .lrc lyrics file\".","歌单很长，怎么翻到后面？":"The playlist is long — how to page through it?","列表默认每页 10 首，底部有「◀ 上一页 / 下一页 ▶」翻页条，中间显示当前第几页；切歌时列表会自动跳到正在播放那一页，所以播到第 30 首也能一眼看到它。想看全部就点列表右上的「全部」，展开时翻页条自动隐藏，点「收起」又回到分页并停在当前曲那一页。分页只是显示方式，行号仍是真实序号，点歌、长按菜单、移除都照常。":"The list shows 10 tracks per page with a ◀ Prev / Next ▶ bar below. Switching songs auto-jumps to the playing page. Click \"All ▾\" to expand everything; \"Collapse\" returns to paging at the current track. Paging is display-only — row numbers stay real and all actions work as usual.","怎么删除某一首歌？":"How to remove a single song?","在那一行上按住约 0.3 秒（电脑约 0.4 秒）弹出小菜单，点红色的「移除」。按住了但手指/鼠标只要移动超过一点点，就还是正常滚动或点歌，不会误弹菜单。":"Long-press the row (~0.3s, ~0.4s on desktop) to open the menu and tap the red \"Remove\". If your finger moves more than a little, it stays normal scrolling — no accidental menu.","删歌会不会手滑删掉？":"Can I remove a song by accident?","不容易。移除后底部会出现「已移除「歌名」· 6 秒内可撤销」，点「撤销」整首原样回到原来的位置；如果删的正好是正在播放的那首，会自动停止播放，撤销后高亮也回到它身上（不会自己出声）。「清空」另有确认框，列出整单歌名，确认后同样 6 秒内可撤销。":"Unlikely. After removal a bar shows \"Removed … · undo within 6s\"; \"Undo\" restores it in place. If it was playing, playback stops and the highlight returns after undo. \"Clear\" has its own confirmation and is also undoable for 6 seconds.","哪些设置会被记住？":"Which settings are remembered?","皮肤外观、音量、随机播放、循环模式、音效预设与开关、频谱风格（霓虹/极光/星环/烈焰/星粒）、在线音质、当前歌单与列表位置，以及歌单「全部」和歌词「展开」这两个开关，都会按用户分别自动保存。注意：自动保存只存设置与在线曲目，本地音乐本体不进自动保存（刷新后需重新挂载）。":"Skin, volume, shuffle, loop mode, FX preset and switch, spectrum style, online quality, current playlist and position, plus the \"All\" and \"Expand\" toggles — all saved per user and included in the \"Export all data\" backup. Browser auto-save keeps settings and online tracks only (local files must be re-mounted after refresh); \"Export all data\" embeds local music into the backup for a full restore.","下载在线歌曲得到的是打不开的文件？":"Downloaded online songs won't open?","已经不会再出现了。播放器在放歌时就会把真实音频抓在手里（放歌需要它接频谱），点「下载」直接用这份缓存出文件，不额外耗流量；没播过的歌会先按当前音质换一个新链接再抓，并且会校验抓回来的确实是音频 —— 接口返回的错误页（HTML/JSON）会被判为假数据直接拒存，并提示你先播放一次再下载。":"This no longer happens. Played songs download straight from the playback cache; unplayed ones fetch a fresh link by current quality and the result is verified as real audio — error pages (HTML/JSON) are rejected and you are asked to play once first.","以后接口地址变了怎么办？":"What if API URLs change?","不用手动一个个试。播放器内置了接口候选池，搜索或取播放地址失败时会自动往下一个接口试，试到能用的就记住，下次打开直接用；点「自动换源搜索」可立刻逐个探测。要是全部失效，点右上「API源」，把新地址（一行一个，可一次贴多个）粘进去点「Add & Probe」，可用的会自动加入并记住；探测后想清掉挂掉的地址，点「清除无效源」只移除失效的自定义源，可用的会保留。":"You don't need to test manually. The built-in source pool auto-tries the next API on failure and remembers working ones. If all fail, open \"API Sources\" (top right), paste new URLs (one per line) and click \"Add & Probe\"; use \"Clear Dead\" to remove only failed custom sources and keep working ones. The panel shows each source as \"in use / standby\" and \"ok / dead\".","接口全挂了，能自动更新吗？":"All sources dead — can they be updated automatically?","能。点右上「API源」，在\"订阅清单地址\"里填一个 .json 直链，点「拉取订阅」：播放器会把清单里的接口地址全部导入、逐个探测，能用的自动记住并切过去，下次开机直接用。清单文件哪来的？点旁边的「导出清单」就能生成一份当前清单（JSON），你把它放到网盘直链、代码仓库或自己的站点上即可；以后谁更新了那份文件，你这边点一下就同步。出于安全考虑，清单里如果混着 .js 插件脚本，会被直接跳过——播放器不会加载执行来路不明的代码。":"Yes. Open \"API Sources\", enter a direct .json feed URL and click \"Fetch Feed\": all URLs are imported and probed, working ones remembered. Click \"Export List\" to generate your own feed (JSON) to host anywhere; re-fetching syncs updates. For safety, .js plugin scripts inside a feed are skipped — unknown code is never executed.","反馈与留言":"Feedback & Comments","遇到问题、想要新功能，或者想留句话？欢迎到 Gitee 仓库留言，作者和其他用户都能看到和回复。":"Found a bug, want a new feature, or just want to say hi? Leave a message on our Gitee repo — the author and other users can see and reply.","提个问题 / 留言":"Report an issue / Leave a message","看看别人说了什么":"See what others said","项目主页":"Project home","如何离线保存播放器？":"How to save the player offline?","档案页底部「下载这个播放器文件」可导出当前 .html，双击即可离线运行。":"Use \"Download this player file\" at the bottom of the profile page to export the .html; double-click it to run offline.","退出全屏":"Exit Fullscreen","确认":"Confirm","取消":"Cancel","搜索歌词":"Search Lyrics","用回歌名":"Use Song Title","正在搜索…":"Searching…","拖动移动 · 滚轮/双指缩放":"Drag to move · Wheel/pinch to zoom","缩小":"Zoom out","放大":"Zoom in","按住图片拖动可以把人脸对准圆形选区，滚轮、双指或下方滑杆可缩放；圆圈内即为最终头像。":"Drag the image to center the face in the circle; zoom with wheel, pinch or the slider below. Inside the circle is the final avatar.","已自动恢复本地数据":"Local data restored","本地":"Local","在线":"Online","加载中…":"Loading…","搜索中…":"Searching…","无结果 —— 改个关键词再搜，或用「打开 .lrc 歌词文件」":"No results — try other keywords, or \"Open .lrc lyrics file\"",
"排行榜":"Charts","音乐排行榜：把榜单歌曲加入歌单播放":"Music charts: add chart songs to a playlist","榜单来源":"Source","网易云（官方榜单）":"NetEase (official charts)","酷狗（官方榜单）":"Kugou (official charts)","↻ 刷新":"↻ Refresh","强制刷新（忽略当天缓存）":"Force refresh (ignore today's cache)","全部加入歌单":"Add All","把当前榜单全部歌曲加入当前歌单（自动跳过已有）":"Add every song of this chart to the current playlist (duplicates skipped)","加入当前歌单":"Add to current playlist","加入歌单后点歌即可播放：播放器会自动搜索这首歌，接上现有的播放、缓存、歌词链路；重复的歌会自动跳过。":"After adding, tap a song to play: the player searches for it automatically and reuses the usual playback, caching and lyrics pipeline; duplicates are skipped.",
"刷新中…":"Refreshing…","正在获取榜单列表…":"Fetching charts…","榜单暂时不可用，稍后再试或点「↻ 刷新」重试":"Charts unavailable right now — try again later or tap \"↻ Refresh\"","没有可加入的歌曲":"Nothing to add","当前榜单还没有可用曲目":"This chart has no songs yet",
/* v1.9.19 网络电台 */
"电台":"Radio","网络电台":"Internet Radio","直播流 · 直连播放":"Live stream · direct play","刷新清单":"Refresh list","正在拉取清单…":"Fetching list…","个电台":"stations","个电台（Gitee）":"stations (Gitee)","播放":"Play","暂无电台":"No stations","正在播放电台：":"Playing station: ","直播":"LIVE","◉":"◉",
/* ---- v1.8.20 更新通道（正式版 / 测试版） ---- */
"更新通道":"Channel","正式版":"Stable","测试版":"Beta",
"测试版更新更早，可能不稳定；用一阵没问题再转正式版":"Beta builds arrive earlier and may be unstable; switch back to Stable once they prove fine",
"正式版更稳；想尝鲜可以切到测试版":"Stable builds are safer; switch to Beta to try new features early",
"已切到测试版通道（更新更早，可能不稳定）":"Switched to Beta channel (earlier updates, possibly unstable)",
"已切到正式版通道（更稳定）":"Switched to Stable channel (safer)",
"已是最新版本 v":"Already up to date — v","当前没有更新的测试版。":"No newer beta build right now.",
"无法连接测试版更新服务器。":"Could not reach the beta update server.",
  /* ---- v1.3.30 新增：均衡器/界面补漏 ---- */
  "自定义":"Custom","均衡":"EQ","均衡器":"Equalizer","拖动滑块实时生效":"Sliders apply in real time",
  "前级增益":"Preamp","全部归零":"Reset All","保存为自定义":"Save as Custom",
  "10 段专业均衡器（31Hz ~ 16kHz），范围 −12 ~ +12 dB。曲线为实时频响示意；预设按钮立刻套用，拖动任意滑块自动切到「自定义」。EQ 提升较多时前级会自动预降，避免爆音。":"10-band EQ (31Hz ~ 16kHz), ±12 dB. The curve is a live response preview; presets apply instantly, and dragging any slider switches to \"Custom\". Preamp auto-dips on large boosts to avoid clipping.",
  "爵士":"Jazz","影院":"Cinema","柔和":"Soft","响度":"Loudness",
  "霓虹":"Neon","极光":"Aurora","星环":"Ring","烈焰":"Flame","星粒":"Stardust",
  "自动换源搜索":"Auto Switch Source","API源":"API Sources","检查更新":"Check Updates",
  /* v1.9.21 lx 音源导入（只解析后端地址，不执行脚本） */
  "导入 lx 音源":"Import lx source","清除 lx":"Clear lx","解析中…":"Parsing…","检查有没有新版本；发现新版可一键下载安装，歌单和数据都会保留。":"Check for a newer version. If found, download and install it in one tap — playlists and data are kept.",
  "订阅：未设置（填地址后可自动检查更新）":"Feed: not set (add a URL to auto-update)",
  "展开歌词 ▾":"Expand Lyrics ▾","在线搜索匹配歌词":"Search Lyrics Online",
  "歌单":"Playlist","❤ 收藏":"♥ Favs","最近播放":"Recent",
  "把本地音乐":"Drop local music","支持 mp3 / flac / wav / m4a / ogg":"Supports mp3 / flac / wav / m4a / ogg",
  "WINAMPER（金玉版）音乐播放器 ·":"WINAMPER (Gold) Music Player ·",
  "用爱发电 · 免费无广告 · By Siwey":"Free · No ads · Made with love · By Siwey",
  "版本与更新":"Version & Updates","立即更新":"Update Now","知道了":"Got it",
  "用户档案":"User Profile","使用帮助":"Help",
  "WINAMPER 金玉版 · 本地音乐播放器":"WINAMPER Gold · Local Music Player",
  "音质":"Quality","支持在线与本地":"Online & local files",
  "移除":"Remove","播放":"Play","下载":"Download",
    "输入歌名 / 歌手，如：周杰伦 晴天":"Song or artist, e.g. Adele Hello",
  "在线搜索并播放歌曲（点击展开/收起）":"Search and play songs online (tap to expand/collapse)",
  "一次粘贴多个接口地址，一行一个，然后点「添加并探测」；能用的会自动记住，下次开机直接用":"Paste multiple API URLs, one per line, then click \"Add & Probe\". Working ones are remembered for next launch.",
  "选择要匹配的歌词":"Pick Matching Lyrics","调整头像位置":"Adjust Avatar",
  "作者：Siwey（QQ：851709795）":"Author: Siwey (QQ: 851709795)",
  "开源许可：AGPL-3.0（可自由使用、学习、修改；分发修改版须同样开源，禁止闭源套壳与改名商用）":"License: AGPL-3.0 — free to use, study and modify; redistributed forks must stay open source under the same license. Closed-source rebranding is not allowed.",
  "查看完整许可证":"Read the full license",
  "当前 ":"Now v","已移除":"Removed",
  "不容易。移除后底部会出现「已移除「歌名」· 6 秒内可撤销」，点「撤销」整首原样回到原来的位置；如果删的正好是正在播放的那首，会自动停止播放，撤销后高亮也回到它身上（不会自己出声）。「清空」另有确认框，列出整单歌名，确认后同样 6 秒可撤销。":"Unlikely. After removal a bar shows \"Removed … · undo within 6s\"; \"Undo\" restores it in place. If it was playing, playback stops and the highlight returns after undo. \"Clear\" has its own confirmation and is also undoable for 6 seconds.",
  "不用手动一个个试。播放器内置了接口候选池，搜索或取播放地址失败时会自动往下一个接口试，试到能用的就记住，下次打开直接用；点「自动换源搜索」可立刻逐个探测。要是全部失效，点右上「API源」，把新地址（一行一个，可一次贴多个）粘进去点「添加并探测」，可用的会自动加入并记住，「清空自定义」可恢复成内置那几个。面板里会列出每个接口是\"正在用/备用\"和\"可用/失效\"。":"You don't need to test manually. The built-in source pool auto-tries the next API on failure and remembers working ones. If all fail, open \"API Sources\" (top right), paste new URLs (one per line) and click \"Add & Probe\"; \"Clear Custom\" restores the built-ins. The panel shows each source as \"in use / standby\" and \"ok / dead\".",
  /* ---- v1.4.0 缓存管理 ---- */
  "缓存管理（听过的歌自动存在本机，再听不耗流量）":"Cache (played songs are stored on this device — replays use no data)",
  "已缓存":"Cached","统计中…":"Counting…","暂无缓存":"Nothing cached yet","不可用":"Unavailable",
  "最多占用":"Up to","，超了自动删最久没听的":" least recently played removed when full",
  "清空缓存":"Clear Cache","缓存上限：超出后自动删除最久没听的歌":"Cache limit — least recently played songs are removed when exceeded",
  "缓存只存音频文件本身，删除不会影响歌单、用户和设置。浏览器隐私模式下可能无法缓存。":"Audio files only; clearing never touches playlists, users or settings. Caching may be unavailable in private browsing.",
  "升级请直接覆盖安装，不要先卸载。卸载或清除数据会连同这些缓存的歌曲一起删掉，重装后要重新下载。":"To upgrade, install over the current version - do not uninstall first. Uninstalling or clearing app data deletes all cached songs, and they will have to be downloaded again.",
  "缓存上限已设为 ":"Cache limit set to ","缓存已清空":"Cache cleared","清空失败，请稍后再试":"Clear failed, please try again",
  "当前没有缓存":"Nothing is cached yet","首歌":"tracks"};

  var LANG_KEY='winamper_lang';
  /* 暴露给主逻辑：动态拼接的文案（缓存用量等）也能按当前语言渲染 */
  window.__wmTr=tr; window.__wmS2T=convT; window.__wmLang=function(){ return lang; };
  var lang='zh-CN';
  try{ lang=localStorage.getItem(LANG_KEY)||'zh-CN'; }catch(e){}
  var origMap=new WeakMap(), attrOrig=new WeakMap();
  /* 反向词典：英文译名 → 原始中文。英文模式下页面里存的是英文，
     切回中文时要靠它把源文案找回来，否则「英文→中文」会没词可查。 */
  var REV={};
  Object.keys(EN).forEach(function(k){ if(!Object.prototype.hasOwnProperty.call(REV,EN[k])) REV[EN[k]]=k; });
  var CJK=/[\u4e00-\u9fff]/;

  function convT(s){ return s.replace(/[\u4e00-\u9fff]/g,function(c){ return S2T[c]||c; }); }
  function tr(s){
    if(lang==='zh-CN') return s;
    if(lang==='zh-TW') return convT(s);
    var m=s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    var core=m?m[2]:s;
    if(m && Object.prototype.hasOwnProperty.call(EN,core)) return m[1]+EN[core]+m[3];
    /* 动态组合文案：「N 首」「第 N 页 / 共 M 页」 */
    var mm=core.match(/^(\d+) 首$/);
    if(mm) return mm[1]+(mm[1]==='1'?' track':' tracks');
    /* 缓冲百分比：「缓冲中 43%」（巡检实时写入，v1.8.20-beta2） */
    var mbf=core.match(/^缓冲中(?:…| (\d+)%)$/);
    if(mbf) return mbf[1]===undefined?'Buffering…':'Buffering '+mbf[1]+'%';
    /* 排行榜（v1.8.19）：榜单名/歌名是接口返回的数据，保留原文，只翻句式 */
    var mc=core.match(/^取到 (\d+) 首：点行末「＋」单首加入，或直接「全部加入歌单」$/);
    if(mc) return mc[1]+' songs loaded: tap "＋" on a row to add one, or "Add All"';
    var ma=core.match(/^已加入 (\d+) 首到「([\s\S]+)」（(\d+) 首重复已跳过）$/);
    if(ma) return 'Added '+ma[1]+' to "'+ma[2]+'" ('+ma[3]+' duplicate'+(ma[3]==='1'?'':'s')+' skipped)';
    var ma2=core.match(/^已加入 (\d+) 首到「([\s\S]+)」$/);
    if(ma2) return 'Added '+ma2[1]+' to "'+ma2[2]+'"';
    var md=core.match(/^这些歌都已在「([\s\S]+)」里，没有重复添加$/);
    if(md) return 'All of these are already in "'+md[1]+'" — nothing added';
    var mn=core.match(/^没找到「([\s\S]+)」的可播资源（接口没响应，可稍后重试或手动搜索）$/);
    if(mn) return 'No playable source found for "'+mn[1]+'" (API not responding — retry later or search manually)';
    var mt=core.match(/^把当前榜单全部 (\d+) 首加入当前歌单（自动跳过已有）$/);
    if(mt) return 'Add all '+mt[1]+' songs of this chart to the current playlist (duplicates skipped)';
    var ms2=core.match(/^([\s\S]+) · (\d+) 首$/);
    if(ms2 && CJK.test(ms2[1])) return ms2[1]+' · '+ms2[2]+' track'+(ms2[2]==='1'?'':'s');
    var mp=core.match(/^第 (\d+) 页 \/ 共 (\d+) 页$/);
    if(mp) return 'Page '+mp[1]+' / '+mp[2];
    var ms=core.match(/^第 (\d+) 页$/);
    if(ms) return 'Page '+ms[1];
    if(/^当前 v/.test(core)) return core.replace(/^当前 /,'Current ');
    /* 「已是最新版本 v1.8.20-beta1」——带版本号，按前缀翻 */
    if(/^已是最新版本 v/.test(core)) return core.replace(/^已是最新版本 v/,'Already up to date — v');
    /* 缓存用量：「12.3 MB · 8 首」/「清空所有已缓存的音频（12.3 MB · 8 首）？…」 */
    if(/\d+\s?(KB|MB|GB|B) · \d+ 首/.test(core)){
      return core
        .replace(/(\d[\d.]*)\s?(KB|MB|GB|B) · (\d+) 首/g,function(_,n,u,c){ return n+' '+u+' · '+c+' track'+(c==='1'?'':'s'); })
        .replace(/已缓存的音频/g,'cached audio')
        .replace(/歌单、用户和设置不受影响，只是下次听歌会重新走网络。/g,'Playlists, users and settings are untouched; the next play will use the network again.');
    }
    /* API 源状态面板：动态组合文案按片段替换 */
    if(core.indexOf('｜')>=0 && core.indexOf('接口')>=0){
      return core
        .replace(/共 (\d+) 个接口，失效会自动跳到下一个（lx 音源只取链，不参与搜索）。/g,'$1 source(s) total; dead ones auto-skip (lx source: URL only, not for search).')
        .replace(/共 (\d+) 个接口，失效会自动跳到下一个。/g,'$1 source(s) in total; dead ones auto-skip.')
        .replace(/说明：播放器已支持 lx 音源参与搜索与取链。/g,'Note: the player supports lx sources for both search and URL resolution.')
        .replace(/当前 lx 脚本声明了 search 能力，搜索时会被优先调用。/g,'The loaded lx script declares search support and is tried first when searching.')
        .replace(/当前 lx 脚本只声明了取链能力（没有 search），所以只用于取链——换用支持搜索的 lx 脚本即可一并搜索。/g,'The loaded lx script declares URL-only support (no search), so it is used for links only — use a script with search support to search too.')
        .replace(/尚未装载 lx 脚本：在上方「装载并提炼」导入 .js 后，若脚本带 search 能力即可参与搜索。/g,'No lx script loaded: import a .js above; if it declares search support it will join search.')
        .replace(/正在用/g,'IN USE').replace(/未探测/g,'NOT PROBED')
        .replace(/可用(?!\/)/g,'OK').replace(/失效/g,'DEAD')
        .replace(/备用/g,'standby')
        .replace(/取链\+搜索/g,'URL+search').replace(/仅取链/g,'URL only').replace(/lx 音源/g,'lx source');
    }
    return null; /* 无词条则保持原文 */
  }
  function txNode(n){
    if(n.nodeType!==3) return;
    var o=origMap.get(n);
    if(o===undefined){
      o=n.nodeValue;
      if(CJK.test(o)) origMap.set(n,o);
      else if(lang!=='zh-CN' && Object.prototype.hasOwnProperty.call(REV,o)) origMap.set(n,REV[o]); /* 英文状态下重新拿到源文案 */
      else { origMap.set(n,null); return; }
    }
    if(o===null) return;
    var out=tr(o);
    /* 切回中文时 tr() 原样返回；英文时查不到词条会返回 null（保持原文）。
       两种情况都要把节点写成「期望值」，否则 中→英→中 会卡在英文。 */
    var want=(out===null)?o:out;
    if(want!==n.nodeValue) n.nodeValue=want;
  }
  function txAttrs(el){
    if(el.nodeType!==1) return;
    var rec=attrOrig.get(el);
    ['title','placeholder','aria-label'].forEach(function(a){
      if(rec&&rec[a]!==undefined){
        /* 已记过原文：切换语言时无条件按原文重算，才能中文→英文→中文来回切都正确 */
        var out2=tr(rec[a]);
        var want=(out2===null)?rec[a]:out2;
        if(want!==el.getAttribute(a)) el.setAttribute(a,want);
        return;
      }
      var v=el.getAttribute(a);
      if(v===null) return;
      /* 没记过原文：含中文是标准源文案；英文模式下页面已是英文，用反向词典找回原文 */
      var src=null;
      if(CJK.test(v)) src=v;
      else if(lang!=='zh-CN' && Object.prototype.hasOwnProperty.call(REV,v)) src=REV[v];
      if(src===null) return;
      if(!rec){ rec={}; attrOrig.set(el,rec); }
      rec[a]=src;
      var out=tr(src);
      var want0=(out===null)?src:out;
      if(want0!==v) el.setAttribute(a,want0);
    });
  }
  function walk(root){
    if(root.nodeType===3){ txNode(root); return; }
    if(root.nodeType!==1) return;
    var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null);
    while(w.nextNode()) txNode(w.currentNode);
    txAttrs(root);
    root.querySelectorAll&&root.querySelectorAll('*').forEach(txAttrs);
  }
  function apply(){
    walk(document.body);
    var t=document.title;
    if(CJK.test(t)){ var o=tr(t); if(o) document.title=o; }
  }
  /* 动态插入的文本（播放状态、搜索结果、提示等）也实时翻译 */
  var mo=new MutationObserver(function(ms){
    ms.forEach(function(m){
      if(m.type==='characterData') txNode(m.target);
      m.addedNodes&&m.addedNodes.forEach(walk);
      if(m.type==='attributes') txAttrs(m.target);
    });
  });
  function start(){
    var sel=document.getElementById('langSel');
    if(sel){
      sel.value=lang;
      sel.addEventListener('change',function(){
        lang=sel.value;
        try{ localStorage.setItem(LANG_KEY,lang); }catch(e){}
        apply();
        try{ if(typeof window.__wmAfterLang==='function') window.__wmAfterLang(); }catch(e){}   /* 让主逻辑重绘动态文案 */
      });
    }
    mo.observe(document.body,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['title','placeholder','aria-label']});
    apply();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
})();
