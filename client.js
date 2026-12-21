/**
 * Reverse-practice arena, browser half.
 *
 * Registers the "逆向练习" entry in the sidebar's global panel list and the
 * matching page in the layout's keyed main slot. The page is a read-only view
 * over the Host state exposed on the `/reverse-master` Connection RPC channel;
 * every authoring action (write a program, register a problem, hand out a hint,
 * grade a real submission) is handed to the AI as a prompt in the conversation,
 * so the model stays the only author of programs, hints and experience.
 */
window.__ModuleLoader__.load({
  id: 'dsh-reverse-master',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'reverseMaster'
    const PANEL_ID = 'reverse-master'
    const CHANNEL = '/reverse-master'

    // ---------------------------------------------------------------- locale
    const zh = {
      panel: '逆向练习',
      'hero.title': '逆向练习场',
      'hero.subtitle': 'AI 现场写出并编译程序来出题，你负责攻破它：难度越高经验越多，提示要得越多经验越少。',
      'action.refresh': '刷新',
      'action.reveal': '打开题目目录',
      'action.review': 'AI 复盘',
      'action.reset': '重置',
      'action.retry': '重试',
      'action.close': '关闭',
      'action.choose': '选择目录',
      'action.cancel': '取消',
      'action.save': '保存',
      'action.expand': '展开详情',
      'action.collapse': '收起详情',
      'data.root': '数据目录',
      'state.loading': '正在加载练习场…',
      'notice.loadFailed': '加载练习场失败',
      'notice.reloadHint': '如果刚安装或更新过插件，请刷新页面（Ctrl+R）后重试。',
      'notice.stale': '同步失败，当前显示的是上次数据：{msg}',
      'notice.rpcFailed': '练习场接口调用失败',
      'notice.renderFailed': '这个标签页渲染失败',
      'notice.revealed': '已在资源管理器中打开',
      'notice.revealFailed': '打开目录失败：{msg}',
      'notice.copied': 'AI 暂时不可用，提示词已复制到剪贴板',
      'notice.sendFailed': '发送失败：{msg}',
      'notice.sendFailedReason': '发送给 AI 失败：{msg}',
      'notice.noSession': '没有可用的会话：请先在左侧新建或打开一个会话，AI 才能接收练习任务。',
      'notice.clipboardFailed': '无法发送给 AI，剪贴板复制也失败；请先手动打开一个会话。',
      'notice.navFailed': '任务已交给 AI，但页面无法自动切换对话；请点左侧会话查看。',
      'notice.sessionNotReady': '会话尚未就绪，无法投递任务',
      'notice.sessionNotOpen': '会话尚未打开，无法投递任务',
      'notice.sendUnknown': '未知的发送错误',
      'notice.sent': '已交给 AI，正在切换到对话…',
      'notice.created': '已新建练习会话并交给 AI，正在切换…',
      'notice.noSessionsYet': '还没有会话：点击任意 AI 按钮会自动新建一个练习会话。',
      'notice.pickerUnavailable': '目录选择器不可用',
      'notice.pickerFailed': '无法打开目录选择器：{msg}',
      'notice.saved': '配置已保存',
      'notice.saveFailed': '保存失败：{msg}',
      'notice.envFailed': '环境检查失败：{msg}',
      'notice.launchFailed': '启动失败：{msg}',
      'notice.launched': '已提交启动',
      'notice.initFailed': '创建档案失败：{msg}',
      'notice.welcome': '欢迎，{name}！Lv.{level}「{title}」',
      'notice.reset': '已重置练习场档案，备份在 {backup}',
      'notice.resetFailed': '重置失败：{msg}',
      'onboard.title': '创建你的逆向练习场档案',
      'onboard.desc': '初始化后即可开始 AI 出题实战：CTF 逆向、软件破解、恶意代码分析、漏洞挖掘、APK 逆向与破解。等级从 Lv.1 起步，最高 Lv.999，经验只由真实解题与审计发放。',
      'onboard.name': '你的昵称',
      'onboard.placeholder': '例如：逆向小林',
      'onboard.init': '创建档案',
      'onboard.ai': '让 AI 帮我建档',
      'onboard.defaultName': '逆向新手',
      'onboard.aiHint': '档案写入本机数据目录；你也可以让 AI 建档并顺便检查工具链、出第一道题。',
      'tabs.overview': '概览',
      'tabs.problems': '题目',
      'tabs.record': '记录',
      'tabs.programs': '程序',
      'tabs.toolchain': '工具链',
      'level.lv': 'Lv.{n}',
      'level.badge': 'Lv.{level}「{title}」',
      'level.total': '累计经验 {xp}',
      'level.into': '本级经验 {into}/{need}',
      'level.next': '距下一级还需 {need} 经验',
      'level.max': '已达最高等级 Lv.{level}，经验仍会累计',
      'stat.solved': '已解',
      'stat.avgScore': '平均分',
      'stat.hints': '提示次数',
      'stat.open': '待解',
      'overview.suggestion': '出题建议',
      'overview.stars': '{n}★',
      'overview.weak': '薄弱方向',
      'overview.none': '还没有数据。',
      'overview.create': '让 AI 出这道题',
      'overview.planCategory': '方向',
      'overview.planStars': '难度',
      'overview.planAuto': '按建议',
      'overview.planSend': '按选择出题',
      'overview.planClear': '恢复自动',
      'overview.planPreference': '已指定：{category} {stars}',
      'overview.planHint': '每个方向单独评星：同一档连续拿高分才升一星，失手会降星；「按建议」优先补星级最低或还没巩固的方向。也可以自己指定方向和难度，出完这题自动恢复。',
      'overview.catStars': '当前 {n}★',
      'overview.catProgress': '升星 {p}%',
      'overview.catFresh': '未练过',
      'overview.catRecommended': '建议',
      'overview.rules': '经验规则',
      'overview.ruleHint': '提示系数 ×{decay}，下限 ×{floor}',
      'overview.ruleNote': '基础经验 {base} XP（1★），更高难度按倍数上涨；各方向起始 {defaultStars}★，按方向独立升降。每索要一次提示，本题经验就会永久打折。',
      'overview.worthChip': '{stars}★ {label} {worth}XP',
      'overview.ladder': '等级阶梯',
      'overview.categories': '方向进度',
      'overview.categoryLine': '{solved}/{total} 题 ｜ 平均 {avg} 分',
      'table.lv': '等级',
      'table.title': '称号',
      'table.need': '本级所需经验',
      'table.from': '累计起点',
      'table.time': '时间',
      'table.problem': '题目',
      'table.category': '方向',
      'table.difficulty': '难度',
      'table.hints': '提示次数',
      'table.score': '得分',
      'table.xp': '经验',
      'filter.all': '全部',
      'filter.categoryAll': '全部方向',
      'filter.status': '状态',
      'filter.statusAll': '全部状态',
      'filter.unsolved': '待解',
      'filter.solved': '已解',
      'problems.create': '出题',
      'problems.empty': '还没有题目。点「出题」让 AI 现场写出并编译一个程序，再登记第一道题。',
      'problems.emptyFilter': '没有符合当前筛选条件的题目。',
      'problems.clearFilter': '清除筛选',
      'problems.stars': '{n}★',
      'problems.worth': '{n} XP',
      'problems.worthHinted': '上限 {n} XP（提示 ×{mult}）',
      'problems.hintNext': '再要 1 次提示 → 这题上限再 ×{mult}',
      'problems.gained': '获得 {n} XP',
      'problems.hints': '{n} 次提示',
      'problems.details': '题目简介',
      'problems.goals': '分步目标',
      'problems.environment': '环境要求',
      'problems.submission': '提交记录',
      'problems.start': '开始这题',
      'problems.hint': '要提示',
      'problems.grade': '提交评分',
      'problems.attempts': '已尝试 {n} 次',
      'problems.program': '程序：{title}',
      'problems.scoreLabel': '得分',
      'problems.scoreValue': '{n} 分',
      'problems.audit': '审计',
      'problems.feedback': '讲评',
      'problems.answer': '提交答案',
      'problems.sourcePath': '提交路径',
      'problems.createdAt': '出题 {time}',
      'problems.solvedAt': '解出 {time}',
      'problems.noGoals': '这道题没有分步目标。',
      'problems.noSubmission': '还没有提交记录。',
      'status.open': '待解',
      'status.failed': '未通过',
      'status.solved': '已解出',
      'record.history': '解题记录',
      'record.ledger': '经验流水',
      'record.emptyHistory': '还没有解题记录：解出第一题后就会出现在这里。',
      'record.emptyLedger': '还没有经验记录：真实解题或获得额外奖励后就会记在这里。',
      'record.xp': '+{n}',
      'programs.empty': '还没有程序。让 AI 先真实写出并编译一个程序，登记后就能从它出多道题。',
      'programs.emptyAction': '让 AI 写一个程序并出题',
      'programs.count': '{n} 题',
      'programs.build': '编译',
      'programs.run': '运行',
      'programs.more': '出更多题',
      'programs.open': '打开目录',
      'programs.path': '路径',
      'toolchain.dirs': '目录与环境',
      'toolchain.dirsDesc': '题目程序落盘位置、源码提交位置、恶意样本信任区，以及虚拟机与模拟器配置。保存时只提交改动过的键。',
      'toolchain.languages': '语言工具链',
      'toolchain.languagesDesc': '每种可出题语言都可以指定一个可执行文件或安装目录；留空则自动在 PATH 中查找。',
      'toolchain.env': '环境检查',
      'toolchain.check': '检查环境',
      'toolchain.checking': '检查中…',
      'toolchain.needCheck': '点「检查环境」探测本机工具链与目录。',
      'toolchain.launch': '启动',
      'toolchain.launchVmware': '启动 VMware',
      'toolchain.launchKali': '启动 Kali',
      'toolchain.launchEmulator': '启动模拟器',
      'toolchain.launchAdb': 'adb devices',
      'toolchain.vmName': '虚拟机',
      'toolchain.vmUser': '账号',
      'toolchain.vmPass': '密码',
      'toolchain.vmX': '.vmx',
      'toolchain.vmWarn': '二进制漏洞挖掘（pwn）题只在这台虚拟机里运行与调试，靶标不要导出到宿主机执行。',
      'toolchain.kaliName': 'Kali',
      'toolchain.kaliUser': 'Kali 账号',
      'toolchain.kaliPass': 'Kali 密码',
      'toolchain.kaliX': 'Kali .vmx',
      'toolchain.kaliWarn': '汇编（NASM）题在 Kali 里编译运行：把 .asm 源码交给我，编译命令 nasm -f elf64 -o app.o main.asm && ld -o app app.o。',
      'toolchain.trustWarn': '恶意样本信任区：{dir}。恶意代码题只做静态或沙箱分析，样本永远不在宿主机上运行。',
      'toolchain.trustUnset': '未配置（恶意代码题无法登记）',
      'toolchain.aiConfig': '让 AI 帮我配置',
      'toolchain.saveHint': '保存会一并提交下方语言工具链里改动过的路径。',
      'toolchain.unsaved': '{n} 项未保存',
      'toolchain.showing': '显示 {shown}/{total} 项',
      'toolchain.tcPlaceholder': '留空则在 PATH 中查找',
      'toolchain.build': '编译',
      'toolchain.run': '运行',
      'toolchain.empty': '没有可用的语言工具链。',
      'env.ready': '已就绪',
      'env.inVm': '虚拟机内（{vm}）',
      'env.missingPath': '已配置但缺失',
      'env.notInstalled': '未安装',
      'env.unchecked': '未检查',
      'env.ok': '存在',
      'env.absent': '缺失',
      'env.required': '必填',
      'env.summary': '已可用语言 {ready}/{total}',
      'env.directories': '目录',
      'env.missing': '缺失语言工具链',
      'env.allReady': '所有语言工具链都可用。',
      'env.missingHint': '把路径填到「语言工具链」里保存，或让 AI 用 save_config 保存。',
      'env.tools': '逆向工具',
      'env.probes': '期望命令 {list}',
      'reset.title': '重置练习场',
      'reset.desc': '会清空档案、经验、题目与解题记录，并在清空前备份 state.json。这个操作无法撤销。',
      'reset.confirm': '确认重置',
      'footer.hint': '页面每 5 秒同步一次；经验只由 AI 依据真实审计发放。',
      'footer.synced': '最后同步 {time}',
    }

    const en = {
      panel: 'Reverse practice',
      'hero.title': 'Reverse-practice arena',
      'hero.subtitle': 'The AI writes and compiles the target, then you break it: harder problems pay more, every hint pays less.',
      'action.refresh': 'Refresh',
      'action.reveal': 'Open problem folder',
      'action.review': 'AI review',
      'action.reset': 'Reset',
      'action.retry': 'Retry',
      'action.close': 'Close',
      'action.choose': 'Choose folder',
      'action.cancel': 'Cancel',
      'action.save': 'Save',
      'action.expand': 'Expand details',
      'action.collapse': 'Collapse details',
      'data.root': 'Data folder',
      'state.loading': 'Loading the arena…',
      'notice.loadFailed': 'Failed to load the arena',
      'notice.reloadHint': 'If the plugin was just installed or updated, refresh the page (Ctrl+R) and retry.',
      'notice.stale': 'Sync failed; showing the last data: {msg}',
      'notice.rpcFailed': 'Arena request failed',
      'notice.renderFailed': 'This tab failed to render',
      'notice.revealed': 'Opened in the file manager',
      'notice.revealFailed': 'Could not open the folder: {msg}',
      'notice.copied': 'AI unavailable; the prompt was copied to the clipboard',
      'notice.sendFailed': 'Send failed: {msg}',
      'notice.sendFailedReason': 'Could not send to the AI: {msg}',
      'notice.noSession': 'No session available. Create or open a conversation first so the AI can receive the task.',
      'notice.clipboardFailed': 'Could not reach the AI, and copying the prompt failed too. Open a conversation first.',
      'notice.navFailed': 'The task reached the AI, but the page could not switch to the conversation. Open a session on the left.',
      'notice.sessionNotReady': 'The session is not ready, so the task cannot be delivered',
      'notice.sessionNotOpen': 'The session is not open, so the task cannot be delivered',
      'notice.sendUnknown': 'Unknown send error',
      'notice.sent': 'Handed to the AI; switching to the conversation…',
      'notice.created': 'Created a practice session and handed the task to the AI…',
      'notice.noSessionsYet': 'No conversation yet. Any AI button creates one automatically.',
      'notice.pickerUnavailable': 'The folder picker is unavailable',
      'notice.pickerFailed': 'Could not open the folder picker: {msg}',
      'notice.saved': 'Configuration saved',
      'notice.saveFailed': 'Save failed: {msg}',
      'notice.envFailed': 'Environment check failed: {msg}',
      'notice.launchFailed': 'Launch failed: {msg}',
      'notice.launched': 'Launch submitted',
      'notice.initFailed': 'Could not create the profile: {msg}',
      'notice.welcome': 'Welcome, {name}! Lv.{level} "{title}"',
      'notice.reset': 'Profile reset; backup written to {backup}',
      'notice.resetFailed': 'Reset failed: {msg}',
      'onboard.title': 'Create your reverse-practice profile',
      'onboard.desc': 'Once initialised you can start AI-authored practical problems: CTF reversing, software cracking, malware analysis, binary exploitation, APK reversing and cracking. Levels run from Lv.1 to Lv.999; experience is only paid for real, audited work.',
      'onboard.name': 'Your nickname',
      'onboard.placeholder': 'e.g. Reverser Lin',
      'onboard.init': 'Create profile',
      'onboard.ai': 'Let the AI create it',
      'onboard.defaultName': 'Reverse novice',
      'onboard.aiHint': 'The profile is stored in the local data folder; you can also let the AI create it, check the toolchain and hand out the first problem.',
      'tabs.overview': 'Overview',
      'tabs.problems': 'Problems',
      'tabs.record': 'Record',
      'tabs.programs': 'Programs',
      'tabs.toolchain': 'Toolchain',
      'level.lv': 'Lv.{n}',
      'level.badge': 'Lv.{level} "{title}"',
      'level.total': '{xp} experience in total',
      'level.into': 'This level {into}/{need}',
      'level.next': '{need} experience to the next level',
      'level.max': 'Maximum level Lv.{level} reached; experience still accumulates',
      'stat.solved': 'Solved',
      'stat.avgScore': 'Average score',
      'stat.hints': 'Hints used',
      'stat.open': 'Open',
      'overview.suggestion': 'What to hand out next',
      'overview.stars': '{n}★',
      'overview.weak': 'Weak directions',
      'overview.none': 'No data yet.',
      'overview.create': 'Ask the AI for this problem',
      'overview.planCategory': 'Direction',
      'overview.planStars': 'Difficulty',
      'overview.planAuto': 'Suggested',
      'overview.planSend': 'Create with this choice',
      'overview.planClear': 'Back to automatic',
      'overview.planPreference': 'Chosen: {category} {stars}',
      'overview.planHint': 'Every direction rates on its own: repeated high scores earn a star, slip-ups cost one. "Suggested" prioritises the lowest-rated or least consolidated direction. You may also pick a direction and star level; the automatic curve resumes after this problem.',
      'overview.catStars': '{n}★ now',
      'overview.catProgress': '{p}% to next star',
      'overview.catFresh': 'not practised',
      'overview.catRecommended': 'suggested',
      'overview.rules': 'Experience rules',
      'overview.ruleHint': 'Hint factor ×{decay}, floor ×{floor}',
      'overview.ruleNote': 'Base reward {base} XP at 1★; higher tiers pay multiples. Every direction starts at {defaultStars}★ and rates independently. Every hint permanently discounts this problem.',
      'overview.worthChip': '{stars}★ {label} {worth} XP',
      'overview.ladder': 'Level ladder',
      'overview.categories': 'Progress by direction',
      'overview.categoryLine': '{solved}/{total} problems ｜ average {avg} pts',
      'table.lv': 'Level',
      'table.title': 'Title',
      'table.need': 'XP for this level',
      'table.from': 'Cumulative start',
      'table.time': 'Time',
      'table.problem': 'Problem',
      'table.category': 'Direction',
      'table.difficulty': 'Difficulty',
      'table.hints': 'Hints',
      'table.score': 'Score',
      'table.xp': 'XP',
      'filter.all': 'All',
      'filter.categoryAll': 'All directions',
      'filter.status': 'Status',
      'filter.statusAll': 'All statuses',
      'filter.unsolved': 'Open',
      'filter.solved': 'Solved',
      'problems.create': 'New problem',
      'problems.empty': 'No problems yet. Choose "New problem" so the AI writes and compiles a program, then registers the first problem.',
      'problems.emptyFilter': 'No problems match these filters.',
      'problems.clearFilter': 'Clear filters',
      'problems.stars': '{n}★',
      'problems.worth': '{n} XP',
      'problems.worthHinted': 'up to {n} XP (hinted ×{mult})',
      'problems.hintNext': 'One more hint → this problem caps at ×{mult}',
      'problems.gained': 'Earned {n} XP',
      'problems.hints': '{n} hints',
      'problems.details': 'Brief',
      'problems.goals': 'Goals',
      'problems.environment': 'Environment',
      'problems.submission': 'Submission',
      'problems.start': 'Start this problem',
      'problems.hint': 'Ask for a hint',
      'problems.grade': 'Submit for grading',
      'problems.attempts': '{n} attempts',
      'problems.program': 'Program: {title}',
      'problems.scoreLabel': 'Score',
      'problems.scoreValue': '{n} pts',
      'problems.audit': 'Audit',
      'problems.feedback': 'Review',
      'problems.answer': 'Answer',
      'problems.sourcePath': 'Path',
      'problems.createdAt': 'Created {time}',
      'problems.solvedAt': 'Solved {time}',
      'problems.noGoals': 'This problem has no step-by-step goals.',
      'problems.noSubmission': 'No submission yet.',
      'status.open': 'Open',
      'status.failed': 'Failed',
      'status.solved': 'Solved',
      'record.history': 'Solve record',
      'record.ledger': 'Experience ledger',
      'record.emptyHistory': 'No solve record yet. Solve the first problem and it appears here.',
      'record.emptyLedger': 'No experience yet. Real solves and bonuses are recorded here.',
      'record.xp': '+{n}',
      'programs.empty': 'No program yet. Let the AI actually write and compile one; once registered, it can carry several problems.',
      'programs.emptyAction': 'Ask the AI for a program and a problem',
      'programs.count': '{n} problems',
      'programs.build': 'Build',
      'programs.run': 'Run',
      'programs.more': 'More problems',
      'programs.open': 'Open folder',
      'programs.path': 'Path',
      'toolchain.dirs': 'Folders and environment',
      'toolchain.dirsDesc': 'Where generated programs land, where source submissions live, the malware trust folder, and the VM / emulator settings. Saving only submits the keys you changed.',
      'toolchain.languages': 'Language toolchains',
      'toolchain.languagesDesc': 'Every problem language can point at an executable or an install folder; leave it blank to probe PATH.',
      'toolchain.env': 'Environment check',
      'toolchain.check': 'Check environment',
      'toolchain.checking': 'Checking…',
      'toolchain.needCheck': 'Choose "Check environment" to probe the local toolchain and folders.',
      'toolchain.launch': 'Launch',
      'toolchain.launchVmware': 'Start VMware',
      'toolchain.launchKali': 'Start Kali',
      'toolchain.launchEmulator': 'Start emulator',
      'toolchain.launchAdb': 'adb devices',
      'toolchain.vmName': 'Virtual machine',
      'toolchain.vmUser': 'Account',
      'toolchain.vmPass': 'Password',
      'toolchain.vmX': '.vmx',
      'toolchain.vmWarn': 'Binary-exploitation (pwn) problems only run and get debugged inside this virtual machine; never export the target to the host.',
      'toolchain.kaliName': 'Kali',
      'toolchain.kaliUser': 'Kali account',
      'toolchain.kaliPass': 'Kali password',
      'toolchain.kaliX': 'Kali .vmx',
      'toolchain.kaliWarn': 'Assembly (NASM) problems build inside Kali: hand me the .asm source; the build command is nasm -f elf64 -o app.o main.asm && ld -o app app.o.',
      'toolchain.trustWarn': 'Malware trust folder: {dir}. Malware problems are analysed statically or in a sandbox; samples never run on the host.',
      'toolchain.trustUnset': 'not configured (malware problems cannot be registered)',
      'toolchain.aiConfig': 'Let the AI configure it',
      'toolchain.saveHint': 'Saving also submits the changed language toolchain paths below.',
      'toolchain.unsaved': '{n} unsaved change(s)',
      'toolchain.showing': 'Showing {shown}/{total}',
      'toolchain.tcPlaceholder': 'Blank probes PATH',
      'toolchain.build': 'Build',
      'toolchain.run': 'Run',
      'toolchain.empty': 'No language toolchain available.',
      'env.ready': 'Ready',
      'env.inVm': 'In guest VM ({vm})',
      'env.missingPath': 'Configured but missing',
      'env.notInstalled': 'Not installed',
      'env.unchecked': 'Not checked',
      'env.ok': 'Exists',
      'env.absent': 'Missing',
      'env.required': 'Required',
      'env.summary': 'Usable languages {ready}/{total}',
      'env.directories': 'Folders',
      'env.missing': 'Missing language toolchains',
      'env.allReady': 'Every language toolchain is usable.',
      'env.missingHint': 'Fill the path under "Language toolchains" and save, or let the AI save it with save_config.',
      'env.tools': 'Reverse-engineering tools',
      'env.probes': 'Expects {list}',
      'reset.title': 'Reset the arena',
      'reset.desc': 'This clears the profile, experience, programs and solve record, after backing up state.json. It cannot be undone.',
      'reset.confirm': 'Reset now',
      'footer.hint': 'The page syncs every 5 seconds; experience is only paid by the AI for real audited work.',
      'footer.synced': 'Last sync {time}',
    }

    // ------------------------------------------------------- runtime language
    // The page carries its own zh/en switch: it defaults to Chinese regardless of
    // the app locale, remembers the choice locally, and drives every string and
    // every prompt sent to the AI.
    const LANGUAGE_KEY = 'dsh.reverse-master.language'
    const language = { current: readStoredLanguage() }

    function readStoredLanguage() {
      try {
        return localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'zh'
      } catch {
        return 'zh'
      }
    }

    function rememberLanguage(next) {
      language.current = next === 'en' ? 'en' : 'zh'
      try { localStorage.setItem(LANGUAGE_KEY, language.current) } catch { /* storage may be unavailable */ }
      return language.current
    }

    /** Replace `{name}` placeholders without touching unknown ones. */
    function formatMessage(template, vars) {
      if (vars === undefined || vars === null) return String(template)
      return String(template).replace(/\{(\w+)\}/g, (match, key) => (
        vars[key] === undefined || vars[key] === null ? match : String(vars[key])
      ))
    }

    /** The page's translator; reads the live switch so a re-render re-translates. */
    function translate(key, vars) {
      const dictionary = language.current === 'en' ? en : zh
      const template = dictionary[key] ?? zh[key] ?? String(key)
      return formatMessage(template, vars)
    }

    /** Pick the text for the active language. */
    function say(chinese, english) {
      return language.current === 'en' ? english : chinese
    }

    /** Pick a Host-provided zh/en label pair, falling back to Chinese. */
    function localized(chinese, english) {
      return language.current === 'en' && english !== undefined && english !== null && english !== ''
        ? english
        : chinese
    }

    // ----------------------------------------------------------------- styles
    const STYLES = `
.rm-page{--rm-accent:var(--dsw-alias-brand-primary-new-colorprimary-new-color,#3b82f6);height:100%;overflow-y:auto;background:var(--dsw-alias-bg-base,#111318);color:var(--dsw-alias-label-primary,#e9edf5);font-family:var(--dsw-font-family,system-ui,-apple-system,'Segoe UI',sans-serif);box-sizing:border-box;padding:clamp(20px,3.4vw,40px) clamp(18px,4vw,48px) 72px}
.rm-inner{max-width:1080px;margin:0 auto;display:flex;flex-direction:column;gap:16px}
.rm-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}
.rm-title{margin:0;font-size:24px;line-height:32px;font-weight:650;letter-spacing:-.01em}
.rm-sub{margin:6px 0 0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary,#a7b0c0)}
.rm-toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.rm-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px;border-radius:var(--dsw-radius-sm,8px);font-size:12.5px;font-weight:500;cursor:pointer;border:0.5px solid var(--dsw-alias-border-l3,rgba(255,255,255,.16));background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.04));color:var(--dsw-alias-label-primary,#e9edf5);transition:background .15s ease,opacity .15s ease;white-space:nowrap;font-family:inherit}
.rm-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08))}
.rm-btn:focus-visible{outline:2px solid var(--rm-accent,#5b9dff);outline-offset:1px}
.rm-btn[disabled]{opacity:.45;cursor:not-allowed}
.rm-btn.primary{background:var(--dsw-alias-button-primary-fill,#3b82f6);border-color:transparent;color:var(--dsw-alias-label-primary-foreground,#fff)}
.rm-btn.primary:hover{background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-button-primary-fill,#3b82f6))}
.rm-btn.primary[disabled]{background:var(--dsw-alias-button-primary-dimmed,var(--dsw-alias-button-primary-fill,#3b82f6))}
.rm-btn.sm{height:26px;padding:0 9px;font-size:12px}
.rm-btn.danger{color:var(--dsw-alias-state-error-primary,#ff6b6b);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ff6b6b) 45%,transparent)}
.rm-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;line-height:18px;color:var(--dsw-alias-label-tertiary,#7d8798)}
.rm-status code{font-family:var(--ds-font-family-code,ui-monospace,'Cascadia Code',Consolas,monospace);font-size:11px;background:var(--dsw-alias-bg-layer-2,#191d25);padding:2px 6px;border-radius:5px;overflow-wrap:anywhere}
.rm-card{background:var(--dsw-alias-bg-layer-2,#191d25);border:0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.09));border-radius:var(--dsw-radius-md,12px);padding:16px}
.rm-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap}
.rm-card-title{font-size:13.5px;font-weight:650}
.rm-hero{display:flex;gap:20px;align-items:center;flex-wrap:wrap;background:linear-gradient(135deg,color-mix(in srgb,var(--rm-accent,#3b82f6) 16%,var(--dsw-alias-bg-layer-2,#191d25)),var(--dsw-alias-bg-layer-2,#191d25) 62%)}
.rm-avatar{width:58px;height:58px;border-radius:18px;display:grid;place-items:center;font-size:24px;font-weight:700;color:var(--dsw-alias-label-primary-foreground,#fff);background:color-mix(in srgb,var(--rm-accent,#3b82f6) 82%,var(--dsw-alias-bg-layer-3,#000));flex:none}
.rm-who{flex:1 1 260px;min-width:220px}
.rm-name{font-size:18px;font-weight:650;display:flex;align-items:center;gap:8px;flex-wrap:wrap;overflow-wrap:anywhere}
.rm-motto{font-size:12px;color:var(--dsw-alias-label-tertiary,#7d8798);margin-top:4px}
.rm-levelbig{text-align:right;min-width:120px}
.rm-levelbig b{display:block;font-size:26px;font-weight:700;letter-spacing:-.02em}
.rm-levelbig span{display:block;font-size:12px;color:var(--dsw-alias-label-secondary,#a7b0c0)}
.rm-progress{height:8px;border-radius:999px;background:var(--dsw-alias-bg-layer-3,rgba(255,255,255,.08));overflow:hidden;margin-top:10px}
.rm-progress i{display:block;height:100%;border-radius:999px;background:var(--rm-accent,#3b82f6);transition:width .3s ease}
.rm-hintline{font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-tertiary,#7d8798);margin-top:6px;overflow-wrap:anywhere}
.rm-stars{color:var(--dsw-alias-state-warn-primary,#e0a02a);letter-spacing:2px;font-size:13px}
.rm-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.rm-stat{background:var(--dsw-alias-bg-layer-2,#191d25);border:0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.09));border-radius:var(--dsw-radius-md,12px);padding:11px 13px}
.rm-stat b{display:block;font-size:20px;font-weight:650;font-variant-numeric:tabular-nums}
.rm-stat span{font-size:11.5px;color:var(--dsw-alias-label-tertiary,#7d8798)}
.rm-tabs{display:flex;gap:2px;border-bottom:0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.09));flex-wrap:wrap}
.rm-tab{position:relative;border:0;background:none;color:var(--dsw-alias-label-secondary,#a7b0c0);font-family:inherit;font-size:13px;padding:9px 12px;cursor:pointer;border-radius:8px 8px 0 0}
.rm-tab:hover{color:var(--dsw-alias-label-primary,#e9edf5);background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06))}
.rm-tab.active{color:var(--dsw-alias-label-primary,#e9edf5);font-weight:600}
.rm-tab.active::after{content:'';position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;background:var(--rm-accent,#3b82f6)}
.rm-chip{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 7px;border-radius:999px;font-size:11px;font-weight:500;white-space:nowrap;border:0.5px solid transparent}
.rm-chip.muted{color:var(--dsw-alias-label-secondary,#a7b0c0);background:var(--dsw-alias-bg-layer-3,rgba(255,255,255,.06));border-color:var(--dsw-alias-border-l4,rgba(255,255,255,.09))}
.rm-chip.info{color:var(--rm-accent,#5b9dff);background:color-mix(in srgb,var(--rm-accent,#3b82f6) 15%,transparent);border-color:color-mix(in srgb,var(--rm-accent,#3b82f6) 35%,transparent)}
.rm-chip.ok{color:var(--dsw-alias-state-success-primary,#3ecf8e);background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#3ecf8e) 13%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#3ecf8e) 32%,transparent)}
.rm-chip.warn{color:var(--dsw-alias-state-warn-primary,#e0a02a);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#e0a02a) 13%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#e0a02a) 32%,transparent)}
.rm-chip.bad{color:var(--dsw-alias-state-error-primary,#ff6b6b);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ff6b6b) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ff6b6b) 30%,transparent)}
.rm-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}
.rm-actions{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
.rm-list{display:flex;flex-direction:column}
.rm-empty{padding:30px 18px;text-align:center;color:var(--dsw-alias-label-secondary,#a7b0c0);font-size:12.5px;line-height:20px;overflow-wrap:anywhere}
.rm-empty b{display:block;font-size:14px;color:var(--dsw-alias-label-primary,#e9edf5);margin-bottom:6px}
.rm-form{display:flex;flex-direction:column;gap:11px}
.rm-label{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary,#a7b0c0)}
.rm-input{height:30px;padding:0 9px;border-radius:var(--dsw-radius-sm,8px);border:0.5px solid var(--dsw-alias-border-l3,rgba(255,255,255,.16));background:var(--dsw-alias-bg-layer-1,#151920);color:var(--dsw-alias-label-primary,#e9edf5);font-family:inherit;font-size:12.5px;min-width:0}
.rm-input:focus{outline:2px solid color-mix(in srgb,var(--rm-accent,#3b82f6) 55%,transparent);outline-offset:0;border-color:transparent}
.rm-input.mono{font-family:var(--ds-font-family-code,ui-monospace,'Cascadia Code',Consolas,monospace);font-size:12px}
.rm-inline{display:flex;gap:6px;align-items:center}
.rm-inline .rm-input{flex:1}
.rm-fieldrow{display:grid;grid-template-columns:190px minmax(0,1fr);gap:10px;align-items:start}
.rm-cfggroup{margin-top:14px}
.rm-cfggroup + .rm-cfggroup{padding-top:14px;border-top:0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.09))}
.rm-cfggroup-title{font-size:12.5px;font-weight:600;overflow-wrap:anywhere}
.rm-tcrow{display:grid;grid-template-columns:minmax(150px,220px) minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 0;border-bottom:0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.06))}
.rm-tcrow:last-child{border-bottom:0}
.rm-tcname{min-width:0}
.rm-tcname span{display:block;font-size:12px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rm-tcname code{font-family:var(--ds-font-family-code,ui-monospace,Consolas,monospace);font-size:10.5px;color:var(--dsw-alias-label-tertiary,#7d8798)}
.rm-tcbuild{grid-column:1 / -1;display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;font-size:11px;color:var(--dsw-alias-label-tertiary,#7d8798);margin-top:-4px;overflow-wrap:anywhere}
.rm-tcbuild code{font-family:var(--ds-font-family-code,ui-monospace,Consolas,monospace);font-size:11px;color:var(--dsw-alias-label-secondary,#a7b0c0);overflow-wrap:anywhere}
.rm-problem-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap}
.rm-problem-main{flex:1 1 320px;min-width:240px}
.rm-problem-title{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:13.5px;font-weight:600;overflow-wrap:anywhere}
.rm-problem.open{border-color:color-mix(in srgb,var(--rm-accent,#3b82f6) 40%,var(--dsw-alias-border-l4,rgba(255,255,255,.09)))}
.rm-problem-meta{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px;font-size:11.5px;color:var(--dsw-alias-label-tertiary,#7d8798)}
.rm-path{margin-top:8px;font-family:var(--ds-font-family-code,ui-monospace,Consolas,monospace);font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-secondary,#a7b0c0);background:var(--dsw-alias-bg-layer-1,#151920);border-radius:var(--dsw-radius-sm,8px);padding:6px 8px;overflow-wrap:anywhere;word-break:break-all}
.rm-detail{margin-top:10px;display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.09))}
.rm-detail-row{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#a7b0c0)}
.rm-detail-body{margin-top:3px;white-space:pre-wrap;overflow-wrap:anywhere}
.rm-goals{margin:4px 0 0;padding-left:18px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#a7b0c0)}
.rm-goals li{overflow-wrap:anywhere}
.rm-submission{margin-top:4px;padding:5px 8px;border-radius:0 6px 6px 0;border-left:2px solid var(--rm-accent,#3b82f6);background:var(--dsw-alias-bg-layer-1,#151920);font-size:11.5px;line-height:17px;color:var(--dsw-alias-label-secondary,#a7b0c0);white-space:pre-wrap;overflow-wrap:anywhere}
.rm-tablewrap{overflow-x:auto;margin-top:10px}
.rm-table{width:100%;border-collapse:collapse;font-size:12px}
.rm-table th{text-align:left;font-weight:500;color:var(--dsw-alias-label-tertiary,#7d8798);padding:6px 8px;border-bottom:0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.09));white-space:nowrap}
.rm-table td{padding:7px 8px;border-bottom:0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.06));color:var(--dsw-alias-label-secondary,#a7b0c0);vertical-align:top;overflow-wrap:anywhere}
.rm-table tr:last-child td{border-bottom:0}
.rm-table tr.current td{color:var(--dsw-alias-label-primary,#e9edf5);font-weight:600;background:color-mix(in srgb,var(--rm-accent,#5b9dff) 9%,transparent)}
.rm-table .rm-num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.rm-title-cell{color:var(--dsw-alias-label-primary,#e9edf5);font-weight:500}
.rm-ledger{display:flex;flex-direction:column}
.rm-ledger-row{display:flex;align-items:center;gap:10px;padding:8px 2px;border-bottom:0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.08));font-size:12px}
.rm-ledger-row:last-child{border-bottom:0}
.rm-ledger-row b{color:var(--dsw-alias-state-success-primary,#3ecf8e);font-variant-numeric:tabular-nums;min-width:56px}
.rm-ledger-row span{flex:1;color:var(--dsw-alias-label-secondary,#a7b0c0);overflow-wrap:anywhere}
.rm-ledger-row time{color:var(--dsw-alias-label-tertiary,#7d8798);font-size:11px;white-space:nowrap}
.rm-catrow{display:flex;align-items:center;gap:10px;justify-content:space-between;padding:8px 0;border-bottom:0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.06))}
.rm-catrow:last-child{border-bottom:0}
.rm-catname{min-width:0;flex:1}
.rm-catname > span:first-child{font-size:12.5px;font-weight:500}
.rm-mini{height:6px;border-radius:999px;background:var(--dsw-alias-bg-layer-3,rgba(255,255,255,.08));overflow:hidden;flex:none}
.rm-mini i{display:block;height:100%;background:var(--rm-accent,#3b82f6)}
.rm-checkline{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 9px;border-radius:7px;background:var(--dsw-alias-bg-layer-1,#151920);font-size:12px;margin-top:6px}
.rm-checkline .rm-strong{color:var(--dsw-alias-label-primary,#e9edf5);font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px}
.rm-checkline .rm-grow{flex:1;min-width:90px;color:var(--dsw-alias-label-secondary,#a7b0c0);overflow-wrap:anywhere}
.rm-checkline code{font-family:var(--ds-font-family-code,ui-monospace,Consolas,monospace);font-size:11px;color:var(--dsw-alias-label-tertiary,#7d8798);overflow-wrap:anywhere}
.rm-kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:9px;font-size:12px;color:var(--dsw-alias-label-secondary,#a7b0c0);margin-top:10px}
.rm-kv b{display:block;color:var(--dsw-alias-label-primary,#e9edf5);font-weight:500;margin-top:2px;overflow-wrap:anywhere}
.rm-notice{display:flex;align-items:flex-start;gap:8px;padding:9px 12px;border-radius:var(--dsw-radius-sm,8px);font-size:12px;line-height:18px;margin-top:12px;overflow-wrap:anywhere}
.rm-notice.info{background:color-mix(in srgb,var(--rm-accent,#3b82f6) 12%,transparent);color:var(--rm-accent,#5b9dff)}
.rm-notice.ok{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#3ecf8e) 12%,transparent);color:var(--dsw-alias-state-success-primary,#3ecf8e)}
.rm-notice.err{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ff6b6b) 12%,transparent);color:var(--dsw-alias-state-error-primary,#ff6b6b)}
.rm-banner{display:flex;align-items:center;gap:8px;padding:8px 12px;margin-top:12px;border-radius:var(--dsw-radius-sm,8px);font-size:11.5px;line-height:18px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#e0a02a) 12%,transparent);color:var(--dsw-alias-state-warn-primary,#e0a02a);overflow-wrap:anywhere}
.rm-modal-mask{position:fixed;inset:0;background:color-mix(in srgb,var(--dsw-alias-bg-overlay,#1c2029) 72%,transparent);display:grid;place-items:center;z-index:40;padding:20px}
.rm-modal{width:min(520px,100%);max-height:86vh;overflow:auto;background:var(--dsw-alias-bg-overlay,#1c2029);border:0.5px solid var(--dsw-alias-border-l3,rgba(255,255,255,.16));border-radius:var(--dsw-radius-lg,16px);padding:18px;box-shadow:0 18px 60px color-mix(in srgb,var(--dsw-alias-bg-base,#111318) 65%,transparent)}
.rm-modal h3{margin:0;font-size:15px;font-weight:650}
.rm-modal p{margin:6px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#a7b0c0)}
.rm-modal-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
.rm-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:50;width:min(620px,calc(100vw - 32px))}
.rm-toast .rm-notice{margin:0;box-shadow:0 12px 40px color-mix(in srgb,var(--dsw-alias-bg-base,#111318) 65%,transparent)}
.rm-loading{padding:64px 0;text-align:center;color:var(--dsw-alias-label-secondary,#a7b0c0);font-size:13px}
@media (max-width:760px){.rm-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.rm-fieldrow{grid-template-columns:1fr}.rm-tcrow{grid-template-columns:1fr auto}.rm-tcrow .rm-input{grid-column:1 / -1}}
`

    // --------------------------------------------------------------- helpers
    const cx = (...values) => values.filter(Boolean).join(' ')
    const asArray = value => (Array.isArray(value) ? value : [])
    const asObject = value => (value !== null && typeof value === 'object' ? value : {})
    const num = (value, fallback = 0) => {
      const result = Number(value)
      return Number.isFinite(result) ? result : fallback
    }
    const messageOf = error => (error instanceof Error ? error.message : String(error))
    const KNOWN_STATUS = ['open', 'failed', 'solved']
    const statusLabel = (t, status) => (KNOWN_STATUS.includes(status) ? t(`status.${status}`) : String(status ?? ''))
    const statusTone = status => ({ open: 'info', failed: 'bad', solved: 'ok' })[status] ?? 'muted'

    function fmtDate(iso) {
      if (typeof iso !== 'string' || iso === '') return ''
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      const pad = value => String(value).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    /** Render model-authored prose without leaking literal Markdown markers. */
    function plainText(value) {
      return String(value ?? '')
        .replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/^\s*>\s?/gm, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    }

    /** Parent folder of a program path, using plain string operations. */
    function dirnameOf(value) {
      const text = String(value ?? '').trim()
      if (text === '') return ''
      const index = Math.max(text.lastIndexOf('\\'), text.lastIndexOf('/'))
      if (index < 0) return text
      if (index === 0) return text.slice(0, 1)
      const head = text.slice(0, index)
      return /^[a-zA-Z]:$/.test(head) ? `${head}\\` : head
    }

    async function copyText(text) {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text)
          return true
        }
      } catch { /* fall through to the legacy path */ }
      try {
        const area = document.createElement('textarea')
        area.value = text
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const copied = document.execCommand('copy')
        document.body.removeChild(area)
        return copied === true
      } catch {
        return false
      }
    }

    /** View state that survives tab switches and the AI handoff that closes the panel. */
    const viewMemory = { tab: 'overview', category: 'all', status: 'all', open: {}, draft: null, draftDirty: false, showAllToolchain: false, planCategory: 'auto', planStars: 0 }

    // ------------------------------------------------------------ components
    function SidebarIcon({ size }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      },
        h('path', { d: 'M4 5.5h8.5l2.6 3H20' }),
        h('path', { d: 'M4 11.5h6.5' }),
        h('path', { d: 'M4 17.5h5' }),
        h('circle', { cx: 16.2, cy: 14.6, r: 3.4 }),
        h('path', { d: 'M18.7 17.1l2.3 2.4' }),
      )
    }

    function Chip({ tone, children, title }) {
      return h('span', { className: cx('rm-chip', tone ?? 'muted'), title }, children)
    }

    function Button({ children, onClick, variant, size, disabled, title, type, ...rest }) {
      return h('button', {
        type: type ?? 'button',
        className: cx('rm-btn', variant, size),
        onClick,
        disabled,
        title,
        ...rest,
      }, children)
    }

    function Progress({ value, className }) {
      const ratio = Math.max(0, Math.min(1, Number.isFinite(Number(value)) ? Number(value) : 0))
      return h('div', {
        className: cx('rm-progress', className),
        role: 'progressbar',
        'aria-valuenow': Math.round(ratio * 100),
        'aria-valuemin': 0,
        'aria-valuemax': 100,
      }, h('i', { style: { width: `${ratio * 100}%` } }))
    }

    function Notice({ notice, onDismiss, label }) {
      if (notice === null || notice === undefined) return null
      return h('div', { className: `rm-notice ${notice.kind ?? 'info'}`, role: 'status' },
        h('span', { style: { flex: 1 } }, String(notice.text ?? '')),
        h('button', {
          type: 'button', 'aria-label': label, onClick: onDismiss,
          style: { border: 0, background: 'none', color: 'inherit', cursor: 'pointer', fontSize: 14, lineHeight: '14px', padding: 0, opacity: .7 },
        }, '×'))
    }

    function StatTile({ value, label }) {
      return h('div', { className: 'rm-stat' }, h('b', null, String(value)), h('span', null, String(label)))
    }

    function Field({ label, children }) {
      return h('label', { className: 'rm-form', style: { gap: 4 } },
        h('span', { className: 'rm-label' }, label),
        children)
    }

    /** Keep one bad tab from taking the whole page down. */
    class Boundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      componentDidCatch(error) {
        try {
          this.props.onError?.(error)
        } catch { /* diagnostics must never break the page */ }
      }

      render() {
        if (this.state.error === null) return this.props.children
        const t = this.props.t
        return h('div', { className: 'rm-card rm-empty' },
          h('b', null, t('notice.renderFailed')),
          h('div', null, messageOf(this.state.error)),
          h('div', { style: { marginTop: 12, display: 'flex', justifyContent: 'center' } },
            h(Button, {
              onClick: () => {
                this.setState({ error: null })
                try {
                  this.props.onRetry?.()
                } catch { /* ignore */ }
              },
            }, t('action.retry'))))
      }
    }

    function Onboarding({ t, rt, onInit, busy }) {
      const [name, setName] = useState('')
      return h('div', { className: 'rm-card', style: { padding: 22 } },
        h('h2', { className: 'rm-title', style: { fontSize: 18 } }, t('onboard.title')),
        h('p', { className: 'rm-sub', style: { maxWidth: 640 } }, t('onboard.desc')),
        h('form', {
          className: 'rm-form',
          style: { marginTop: 16, maxWidth: 420 },
          onSubmit: event => {
            event.preventDefault()
            if (!busy) onInit(name)
          },
        },
          h(Field, { label: t('onboard.name') },
            h('input', {
              className: 'rm-input', value: name, maxLength: 32,
              placeholder: t('onboard.placeholder'),
              onChange: event => setName(event.target.value),
            })),
          h('div', { className: 'rm-actions' },
            h(Button, { variant: 'primary', type: 'submit', disabled: busy }, t('onboard.init')),
            h(Button, {
              disabled: busy,
              onClick: () => {
                const nickname = name.trim() === '' ? t('onboard.defaultName') : name.trim()
                void rt.sendPrompt(prompts.init(nickname))
              },
            }, t('onboard.ai')))),
        h('div', { className: 'rm-hintline' }, t('onboard.aiHint')))
    }

    function LevelCard({ t, profile, maxLevel = 999 }) {
      const need = num(profile.need)
      const into = num(profile.into)
      const xp = num(profile.xp)
      const level = num(profile.level, 1)
      const atMax = level >= maxLevel
      const ratio = atMax ? 1 : need > 0 ? into / need : 0
      const name = String(profile.name ?? '')
      const initial = name.trim().slice(0, 1).toUpperCase() || '?'
      return h('div', { className: 'rm-card rm-hero' },
        h('div', { className: 'rm-avatar', 'aria-hidden': true }, initial),
        h('div', { className: 'rm-who' },
          h('div', { className: 'rm-name' },
            name,
            h(Chip, { tone: 'info' }, t('level.badge', { level, title: String(localized(profile.title, profile.titleEn) ?? '') }))),
          h('div', { className: 'rm-motto' }, t('level.total', { xp })),
          h(Progress, { value: ratio }),
          h('div', { className: 'rm-hintline' },
            atMax
              ? t('level.max', { level: maxLevel })
              : `${t('level.into', { into, need })} ｜ ${t('level.next', { need: Math.max(0, need - into) })}`)),
        h('div', { className: 'rm-levelbig' },
          h('b', null, t('level.lv', { n: level })),
          h('span', null, String(localized(profile.title, profile.titleEn) ?? ''))))
    }

    function OverviewTab({ t, data, rt }) {
      const profile = asObject(data.profile)
      const stats = asObject(data.stats)
      const suggestion = asObject(data.suggestion)
      const rule = asObject(data.rule)
      const levels = asObject(data.levels)
      const maxLevel = Math.max(1, Math.round(num(levels.maxLevel, 999)))
      const categories = asArray(data.categories)
      const difficulties = asArray(data.difficulties)
      const ladder = asArray(levels.ladder)
      const byCategory = asArray(stats.byCategory)
      const stars = Math.max(1, Math.min(5, Math.round(num(suggestion.difficulty, 1))))
      const weak = asArray(suggestion.categories)
        .map(id => {
          const item = categories.find(entry => String(entry?.id) === String(id))
          return item === undefined ? String(id) : localized(item.label, item.labelEn)
        })
        .filter(label => label !== '')
      const suggestedCategory = categories.find(entry => String(entry?.id) === String(suggestion.category))
      const preference = suggestion.preference !== null && typeof suggestion.preference === 'object' ? suggestion.preference : null
      const preferenceCategory = preference !== null && typeof preference.category === 'string' ? preference.category : ''
      const preferenceStars = preference === null ? 0 : Math.max(0, Math.min(5, Math.round(num(preference.difficulty))))
      const hasPreference = preference !== null && (preferenceCategory !== '' || preferenceStars > 0)
      const categoryLabelOf = (id) => {
        const item = categories.find(entry => String(entry?.id) === String(id))
        return item === undefined ? String(id ?? '') : String(localized(item?.label, item?.labelEn) ?? '')
      }
      const [planCategory, setPlanCategoryState] = useState(() => viewMemory.planCategory ?? 'auto')
      const [planStars, setPlanStarsState] = useState(() => viewMemory.planStars ?? 0)
      const setPlanCategory = value => { viewMemory.planCategory = value; setPlanCategoryState(value) }
      const setPlanStars = value => { viewMemory.planStars = value; setPlanStarsState(value) }
      const planChoice = planCategory === 'auto' && planStars === 0
        ? null
        : {
          category: planCategory === 'auto' ? '' : planCategory,
          stars: planStars,
          label: planCategory === 'auto' ? '' : categoryLabelOf(planCategory),
        }

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 16 } },
        h(LevelCard, { t, profile, maxLevel }),
        h('div', { className: 'rm-stats' },
          h(StatTile, { value: String(num(stats.solved)), label: t('stat.solved') }),
          h(StatTile, { value: String(num(stats.avgScore)), label: t('stat.avgScore') }),
          h(StatTile, { value: String(num(stats.hints)), label: t('stat.hints') }),
          h(StatTile, { value: String(num(stats.open)), label: t('stat.open') })),
        h('div', { className: 'rm-grid2' },
          h('section', { className: 'rm-card' },
            h('div', { className: 'rm-card-title' }, t('overview.suggestion')),
            h('div', { className: 'rm-actions', style: { marginTop: 8 } },
              h(Chip, { tone: 'warn' }, t('overview.stars', { n: stars })),
              suggestedCategory === undefined ? null : h(Chip, { tone: 'info' }, String(localized(suggestedCategory?.label, suggestedCategory?.labelEn) ?? '')),
              h('span', { className: 'rm-stars', 'aria-hidden': true }, '★'.repeat(stars))),
            h('p', { className: 'rm-sub' }, String(localized(suggestion.reason, suggestion.reasonEn) ?? '')),
            weak.length > 0
              ? h('div', { className: 'rm-actions', style: { marginTop: 10 } },
                h('span', { className: 'rm-label' }, t('overview.weak')),
                weak.map(label => h(Chip, { key: label, tone: 'muted' }, label)))
              : null,
            h('div', { style: { marginTop: 14, paddingTop: 12, borderTop: '0.5px solid var(--dsw-alias-border-l4,rgba(255,255,255,.09))' } },
              h('div', { className: 'rm-actions' },
                h('span', { className: 'rm-label' }, t('overview.planCategory')),
                h(Button, { size: 'sm', variant: planCategory === 'auto' ? 'primary' : undefined, disabled: rt.sending === true, onClick: () => setPlanCategory('auto') }, t('overview.planAuto')),
                categories.map(item => h(Button, {
                  key: String(item?.id ?? ''),
                  size: 'sm',
                  variant: planCategory === String(item?.id ?? '') ? 'primary' : undefined,
                  disabled: rt.sending === true,
                  onClick: () => setPlanCategory(String(item?.id ?? '')),
                }, String(localized(item?.label, item?.labelEn) ?? '')))),
              h('div', { className: 'rm-actions', style: { marginTop: 8 } },
                h('span', { className: 'rm-label' }, t('overview.planStars')),
                h(Button, { size: 'sm', variant: planStars === 0 ? 'primary' : undefined, disabled: rt.sending === true, onClick: () => setPlanStars(0) }, t('overview.planAuto')),
                [1, 2, 3, 4, 5].map(n => h(Button, {
                  key: String(n),
                  size: 'sm',
                  variant: planStars === n ? 'primary' : undefined,
                  disabled: rt.sending === true,
                  onClick: () => setPlanStars(n),
                }, t('problems.stars', { n })))),
              h('div', { className: 'rm-actions', style: { marginTop: 10 } },
                h(Button, { size: 'sm', variant: 'primary', disabled: rt.sending === true, onClick: () => { void rt.sendPrompt(prompts.practice(planChoice)) } }, planChoice === null ? t('overview.create') : t('overview.planSend')),
                hasPreference ? h(Button, { size: 'sm', disabled: rt.sending === true, onClick: () => { void rt.sendPrompt(prompts.clearPreference()) } }, t('overview.planClear')) : null,
                hasPreference ? h(Chip, { tone: 'info' }, t('overview.planPreference', {
                  category: preferenceCategory !== '' ? categoryLabelOf(preferenceCategory) : t('overview.planAuto'),
                  stars: preferenceStars > 0 ? t('problems.stars', { n: preferenceStars }) : '',
                })) : null),
              h('div', { className: 'rm-hintline' }, t('overview.planHint')))),
          h('section', { className: 'rm-card' },
            h('div', { className: 'rm-card-title' }, t('overview.rules')),
            h('div', { className: 'rm-actions', style: { marginTop: 8 } },
              difficulties.map(item => h(Chip, { key: String(item?.stars ?? ''), tone: 'muted' },
                t('overview.worthChip', {
                  stars: num(item?.stars, 1),
                  label: String(localized(item?.label, item?.labelEn) ?? ''),
                  worth: num(item?.worth),
                })))),
            h('div', { className: 'rm-actions', style: { marginTop: 8 } },
              h(Chip, { tone: 'info' }, t('overview.ruleHint', { decay: num(rule.hintDecay), floor: num(rule.hintFloor) }))),
            h('div', { className: 'rm-hintline' },
              t('overview.ruleNote', { base: num(rule.baseProblemXp), defaultStars: num(rule.defaultDifficulty, 1) })))),
        h('div', { className: 'rm-grid2' },
          h('section', { className: 'rm-card' },
            h('div', { className: 'rm-card-title' }, t('overview.ladder')),
            ladder.length === 0
              ? h('div', { className: 'rm-empty', style: { padding: '16px 0' } }, t('overview.none'))
              : h('div', { className: 'rm-tablewrap' },
                h('table', { className: 'rm-table' },
                  h('thead', null, h('tr', null,
                    h('th', null, t('table.lv')),
                    h('th', null, t('table.title')),
                    h('th', { className: 'rm-num' }, t('table.need')),
                    h('th', { className: 'rm-num' }, t('table.from')))),
                  h('tbody', null, ladder.map(row => h('tr', {
                    key: String(row?.level ?? ''),
                    className: num(row?.level) === num(profile.level) ? 'current' : undefined,
                  },
                    h('td', null, t('level.lv', { n: num(row?.level, 1) })),
                    h('td', null, String(localized(row?.title, row?.titleEn) ?? '')),
                    h('td', { className: 'rm-num' }, String(num(row?.need))),
                    h('td', { className: 'rm-num' }, String(num(row?.from))))))))),
          h('section', { className: 'rm-card' },
            h('div', { className: 'rm-card-title' }, t('overview.categories')),
            byCategory.length === 0
              ? h('div', { className: 'rm-empty', style: { padding: '16px 0' } }, t('overview.none'))
              : h('div', { className: 'rm-list' }, byCategory.map(item => {
                const total = num(item?.total)
                const solved = num(item?.solved)
                const avg = num(item?.avgScore)
                const itemStars = Math.max(1, Math.min(5, Math.round(num(item?.stars, 1))))
                const progress = Math.max(0, Math.min(1, num(item?.progress)))
                return h('div', { className: 'rm-catrow', key: String(item?.id ?? '') },
                  h('div', { className: 'rm-catname' },
                    h('div', { className: 'rm-actions' },
                      h('span', { style: { fontSize: 12.5, fontWeight: 500 } }, String(localized(item?.label, item?.labelEn) ?? '')),
                      h(Chip, { tone: 'warn' }, t('overview.catStars', { n: itemStars })),
                      item?.recommended === true ? h(Chip, { tone: 'info' }, t('overview.catRecommended')) : null),
                    h('div', { className: 'rm-hintline' },
                      t('overview.categoryLine', { solved, total, avg }),
                      ' ｜ ',
                      solved > 0 ? t('overview.catProgress', { p: Math.round(progress * 100) }) : t('overview.catFresh'))),
                  h('div', { className: 'rm-mini', style: { width: 96 }, 'aria-hidden': true },
                    h('i', { style: { width: `${Math.round(progress * 100)}%` } })))
              })))))
    }

    function ProblemCard({ t, problem, open, onToggle, rt, rule }) {
      const status = String(problem.status ?? 'open')
      const submission = problem.lastSubmission !== null && typeof problem.lastSubmission === 'object' ? problem.lastSubmission : null
      const goals = asArray(problem.goals)
      const path = String(problem.targetPath ?? '')
      const programTitle = String(problem.programTitle ?? '')
      const sending = rt.sending === true
      const send = text => { void rt.sendPrompt(text) }
      // The card must show what this problem can still pay, not its face value:
      // every hint permanently discounts the reward, so an un-annotated "25 XP"
      // after two hints would be a wrong number.
      const hintCount = num(problem.hintCount)
      const decay = num(rule?.hintDecay, 0.78)
      const floor = num(rule?.hintFloor, 0.15)
      const multiplier = Math.max(floor, Math.pow(decay, hintCount))
      const capped = Math.round(num(problem.worth) * multiplier)
      const nextMultiplier = Math.max(floor, multiplier * decay)
      const worthChip = hintCount > 0
        ? h(Chip, { tone: 'warn' }, t('problems.worthHinted', { n: capped, mult: multiplier.toFixed(2) }))
        : h(Chip, { tone: 'info' }, t('problems.worth', { n: num(problem.worth) }))
      return h('article', { className: cx('rm-card', 'rm-problem', open && 'open') },
        h('div', { className: 'rm-problem-head' },
          h('div', { className: 'rm-problem-main' },
            h('div', { className: 'rm-problem-title' },
              String(problem.title ?? ''),
              h(Chip, { tone: 'warn' }, t('problems.stars', { n: num(problem.difficulty, 1) })),
              h(Chip, { tone: 'muted' }, String(localized(problem.categoryLabel, problem.categoryLabelEn) ?? '')),
              worthChip,
              hintCount > 0 ? h(Chip, { tone: 'muted' }, t('problems.hints', { n: hintCount })) : null,
              status === 'solved' ? h(Chip, { tone: 'ok' }, t('problems.gained', { n: num(problem.xpAwarded) })) : null,
              h(Chip, { tone: statusTone(status) }, statusLabel(t, status))),
            h('div', { className: 'rm-problem-meta' },
              programTitle !== '' ? h('span', null, t('problems.program', { title: programTitle })) : null,
              problem.createdAt ? h('span', null, t('problems.createdAt', { time: fmtDate(problem.createdAt) })) : null,
              num(problem.attempts) > 0 ? h('span', null, t('problems.attempts', { n: num(problem.attempts) })) : null,
              problem.solvedAt ? h('span', null, t('problems.solvedAt', { time: fmtDate(problem.solvedAt) })) : null),
            path !== '' ? h('div', { className: 'rm-path' }, path) : null,
            status !== 'solved' && hintCount > 0
              ? h('div', { className: 'rm-hintline', style: { marginTop: 6 } },
                t('problems.hintNext', { mult: nextMultiplier.toFixed(2) }))
              : null),
          h('div', { className: 'rm-actions' },
            h(Button, { size: 'sm', disabled: sending, onClick: () => send(prompts.start(problem)) }, t('problems.start')),
            h(Button, { size: 'sm', disabled: sending, onClick: () => send(prompts.hint(problem)) }, t('problems.hint')),
            h(Button, { size: 'sm', variant: 'primary', disabled: sending, onClick: () => send(prompts.grade(problem)) }, t('problems.grade')))),
        h('div', { className: 'rm-actions', style: { marginTop: 8 } },
          h(Button, { size: 'sm', onClick: onToggle }, open ? t('action.collapse') : t('action.expand'))),
        open
          ? h('div', { className: 'rm-detail' },
            h('div', { className: 'rm-detail-row' },
              h('span', { className: 'rm-label' }, t('problems.details')),
              h('div', { className: 'rm-detail-body' }, plainText(problem.brief) || '—')),
            h('div', { className: 'rm-detail-row' },
              h('span', { className: 'rm-label' }, t('problems.goals')),
              goals.length === 0
                ? h('div', { className: 'rm-hintline' }, t('problems.noGoals'))
                : h('ul', { className: 'rm-goals' }, goals.map((goal, index) => h('li', { key: index }, String(goal))))),
            String(problem.environment ?? '') !== ''
              ? h('div', { className: 'rm-detail-row' },
                h('span', { className: 'rm-label' }, t('problems.environment')),
                h('div', { className: 'rm-detail-body' }, plainText(problem.environment)))
              : null,
            h('div', { className: 'rm-detail-row' },
              h('span', { className: 'rm-label' }, t('problems.submission')),
              submission === null
                ? h('div', { className: 'rm-hintline' }, t('problems.noSubmission'))
                : h('div', null,
                  h('div', { className: 'rm-checkline' },
                    h('span', { className: 'rm-strong' }, t('problems.scoreLabel')),
                    h('span', { className: 'rm-grow' }, t('problems.scoreValue', { n: num(submission.score) }))),
                  String(submission.sourcePath ?? '') !== ''
                    ? h('div', { className: 'rm-checkline' },
                      h('span', { className: 'rm-strong' }, t('problems.sourcePath')),
                      h('span', { className: 'rm-grow' }, h('code', null, String(submission.sourcePath))))
                    : null,
                  String(submission.answer ?? '') !== ''
                    ? h('div', { className: 'rm-detail-row' },
                      h('span', { className: 'rm-label' }, t('problems.answer')),
                      h('div', { className: 'rm-detail-body' }, plainText(submission.answer)))
                    : null,
                  String(submission.audit ?? '') !== ''
                    ? h('div', { className: 'rm-detail-row' },
                      h('span', { className: 'rm-label' }, t('problems.audit')),
                      h('div', { className: 'rm-submission' }, plainText(submission.audit)))
                    : null,
                  String(submission.feedback ?? '') !== ''
                    ? h('div', { className: 'rm-detail-row' },
                      h('span', { className: 'rm-label' }, t('problems.feedback')),
                      h('div', { className: 'rm-detail-body' }, plainText(submission.feedback)))
                    : null))) : null)
    }

    function ProblemsTab({ t, data, rt }) {
      const [category, setCategoryState] = useState(() => viewMemory.category)
      const [status, setStatusState] = useState(() => viewMemory.status)
      const [open, setOpen] = useState(() => viewMemory.open)
      const setCategory = value => { viewMemory.category = value; setCategoryState(value) }
      const setStatus = value => { viewMemory.status = value; setStatusState(value) }
      const toggle = (id) => {
        setOpen((previous) => {
          const next = { ...previous, [id]: !previous[id] }
          viewMemory.open = next
          return next
        })
      }
      const categories = asArray(data.categories)
      const problems = asArray(data.problems)
        .filter(problem => problem !== null && typeof problem === 'object')
        .sort((left, right) => String(right?.createdAt ?? '').localeCompare(String(left?.createdAt ?? '')))
      const visible = problems.filter(problem => {
        const matchesCategory = category === 'all' || String(problem?.category ?? '') === category
        const matchesStatus = status === 'all'
          || (status === 'solved' && problem?.status === 'solved')
          || (status === 'unsolved' && problem?.status !== 'solved')
        return matchesCategory && matchesStatus
      })
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
        h('div', { className: 'rm-actions' },
          h('Button', {
            size: 'sm',
            variant: category === 'all' ? 'primary' : undefined,
            'aria-label': t('filter.categoryAll'),
            onClick: () => setCategory('all'),
          }, t('filter.all')),
          categories.map(item => h(Button, {
            key: String(item?.id ?? ''),
            size: 'sm',
            variant: category === String(item?.id ?? '') ? 'primary' : undefined,
            onClick: () => setCategory(String(item?.id ?? '')),
          }, String(localized(item?.label, item?.labelEn) ?? ''))),
          h('span', { style: { flex: 1 } }),
          h('span', { className: 'rm-label' }, t('filter.status')),
          h(Button, {
            size: 'sm',
            variant: status === 'all' ? 'primary' : undefined,
            'aria-label': t('filter.statusAll'),
            onClick: () => setStatus('all'),
          }, t('filter.all')),
          h(Button, { size: 'sm', variant: status === 'unsolved' ? 'primary' : undefined, onClick: () => setStatus('unsolved') }, t('filter.unsolved')),
          h(Button, { size: 'sm', variant: status === 'solved' ? 'primary' : undefined, onClick: () => setStatus('solved') }, t('filter.solved')),
          h(Button, { size: 'sm', variant: 'primary', disabled: rt.sending === true, onClick: () => { void rt.sendPrompt(prompts.practice()) } }, t('problems.create'))),
        visible.length === 0
          ? h('div', { className: 'rm-card rm-empty' },
            h('b', null, t('tabs.problems')),
            problems.length === 0 ? t('problems.empty') : t('problems.emptyFilter'),
            problems.length === 0
              ? null
              : h('div', { style: { marginTop: 12, display: 'flex', justifyContent: 'center' } },
                h(Button, {
                  onClick: () => { setCategory('all'); setStatus('all') },
                }, t('problems.clearFilter'))))
          : h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
            visible.map(problem => h(ProblemCard, {
              key: String(problem?.id ?? ''),
              t,
              problem,
              rt,
              rule: data.rule,
              open: open[String(problem?.id ?? '')] === true,
              onToggle: () => toggle(String(problem?.id ?? '')),
            }))))
    }

    function RecordTab({ t, data }) {
      const history = asArray(data.history)
      const ledger = asArray(data.ledger)
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 16 } },
        h('section', { className: 'rm-card' },
          h('div', { className: 'rm-card-title' }, t('record.history')),
          history.length === 0
            ? h('div', { className: 'rm-empty' }, t('record.emptyHistory'))
            : h('div', { className: 'rm-tablewrap' },
              h('table', { className: 'rm-table' },
                h('thead', null, h('tr', null,
                  h('th', null, t('table.time')),
                  h('th', null, t('table.problem')),
                  h('th', null, t('table.category')),
                  h('th', null, t('table.difficulty')),
                  h('th', { className: 'rm-num' }, t('table.hints')),
                  h('th', { className: 'rm-num' }, t('table.score')),
                  h('th', { className: 'rm-num' }, t('table.xp')))),
                h('tbody', null, history.map((entry, index) => h('tr', { key: String(entry?.id ?? index) },
                  h('td', null, fmtDate(entry?.ts)),
                  h('td', null,
                    h('span', { className: 'rm-title-cell', title: String(entry?.brief ?? '') }, String(entry?.title ?? '')),
                    String(entry?.brief ?? '').trim() !== ''
                      ? h('div', { className: 'rm-hintline' }, plainText(entry.brief))
                      : null),
                  h('td', null, String(localized(entry?.categoryLabel, entry?.categoryLabelEn) ?? '')),
                  h('td', null, t('problems.stars', { n: num(entry?.difficulty, 1) })),
                  h('td', { className: 'rm-num' }, String(num(entry?.hints))),
                  h('td', { className: 'rm-num' }, String(num(entry?.score))),
                  h('td', { className: 'rm-num' }, t('record.xp', { n: num(entry?.xp) })))))))),
        h('section', { className: 'rm-card' },
          h('div', { className: 'rm-card-title' }, t('record.ledger')),
          ledger.length === 0
            ? h('div', { className: 'rm-empty' }, t('record.emptyLedger'))
            : h('div', { className: 'rm-ledger' }, ledger.map((entry, index) => h('div', {
              className: 'rm-ledger-row',
              key: `${String(entry?.ts ?? '')}-${index}`,
            },
              h('b', null, t('record.xp', { n: num(entry?.delta) })),
              h('span', null, String(entry?.reason ?? '')),
              h('time', null, fmtDate(entry?.ts)))))))
    }

    function ProgramsTab({ t, data, rt, onReveal }) {
      const programs = asArray(data.programs)
      const send = text => { void rt.sendPrompt(text) }
      const sending = rt.sending === true
      if (programs.length === 0) {
        return h('div', { className: 'rm-card rm-empty' },
          h('b', null, t('tabs.programs')),
          t('programs.empty'),
          h('div', { style: { marginTop: 12, display: 'flex', justifyContent: 'center' } },
            h(Button, { disabled: sending, onClick: () => send(prompts.practice()) }, t('programs.emptyAction'))))
      }
      return h('div', { className: 'rm-grid2' }, programs.map(program => {
        const path = String(program?.path ?? '')
        const target = program?.kind === 'directory' ? path : (dirnameOf(path) || path)
        const tags = asArray(program?.tags)
        return h('article', { className: 'rm-card', key: String(program?.id ?? '') },
          h('div', { className: 'rm-problem-title' },
            String(program?.title ?? ''),
            h(Chip, { tone: 'info' }, String(program?.languageLabel ?? program?.language ?? '')),
            h(Chip, { tone: 'muted' }, t('programs.count', { n: num(program?.problemCount) }))),
          h('div', { className: 'rm-hintline' }, t('programs.path')),
          h('div', { className: 'rm-path' }, path || '—'),
          String(program?.buildCommand ?? '') !== ''
            ? h('div', { className: 'rm-checkline' },
              h('span', { className: 'rm-strong' }, t('programs.build')),
              h('code', { className: 'rm-grow' }, String(program.buildCommand)))
            : null,
          String(program?.runCommand ?? '') !== ''
            ? h('div', { className: 'rm-checkline' },
              h('span', { className: 'rm-strong' }, t('programs.run')),
              h('code', { className: 'rm-grow' }, String(program.runCommand)))
            : null,
          tags.length > 0
            ? h('div', { className: 'rm-actions', style: { marginTop: 8 } },
              tags.map(tag => h(Chip, { key: String(tag), tone: 'muted' }, String(tag))))
            : null,
          h('div', { className: 'rm-actions', style: { marginTop: 10 } },
            h(Button, { size: 'sm', disabled: sending, onClick: () => send(prompts.moreProblems(program)) }, t('programs.more')),
            h(Button, { size: 'sm', onClick: () => onReveal(target) }, t('programs.open'))))
      }))
    }

    function ToolchainTab({ t, data, rt, onSaved }) {
      const config = asObject(data.config)
      const sections = asArray(data.configSections)
      const toolchain = asArray(data.toolchain)
      const [draft, setDraftState] = useState(() => ({ ...asObject(viewMemory.draft ?? config) }))
      const [dirty, setDirtyState] = useState(() => viewMemory.draftDirty === true)
      const [env, setEnv] = useState(null)
      const [envBusy, setEnvBusy] = useState(false)
      const [saveBusy, setSaveBusy] = useState(false)
      const [launchBusy, setLaunchBusy] = useState(null)
      const [message, setMessage] = useState(null)
      const [launchMessage, setLaunchMessage] = useState(null)
      const [showAll, setShowAllState] = useState(() => viewMemory.showAllToolchain === true)

      const setDraft = next => { viewMemory.draft = next; setDraftState(next) }
      const setDirty = next => { viewMemory.draftDirty = next; setDirtyState(next) }

      // Follow the Host document while the form is clean, never while it is dirty.
      useEffect(() => {
        if (!dirty) setDraft({ ...config })
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [config, dirty])

      const set = (key, value) => {
        viewMemory.draftDirty = true
        setDirtyState(true)
        setDraftState((previous) => {
          const next = { ...previous, [key]: value }
          viewMemory.draft = next
          return next
        })
      }

      const changed = useMemo(() => {
        const patch = {}
        for (const [key, value] of Object.entries(draft)) {
          if (String(config[key] ?? '') !== String(value ?? '')) patch[key] = String(value ?? '')
        }
        return patch
      }, [draft, config])
      const changedCount = Object.keys(changed).length

      const check = useCallback(async () => {
        setEnvBusy(true)
        try {
          const report = await rt.api.env()
          setEnv(asObject(report))
        } catch (error) {
          setMessage({ kind: 'err', text: t('notice.envFailed', { msg: messageOf(error) }) })
        } finally {
          setEnvBusy(false)
        }
      }, [rt, t])

      useEffect(() => { void check() }, [check])

      const save = async () => {
        if (changedCount === 0) return
        setSaveBusy(true)
        try {
          const result = await rt.api.saveConfig(changed)
          setDraft({ ...asObject(result?.config ?? config) })
          setDirty(false)
          setMessage({ kind: 'ok', text: t('notice.saved') })
          await onSaved?.()
        } catch (error) {
          setMessage({ kind: 'err', text: t('notice.saveFailed', { msg: messageOf(error) }) })
        } finally {
          setSaveBusy(false)
        }
      }

      const pick = async (key) => {
        try {
          const chosen = await rt.api.pickDirectory()
          if (typeof chosen === 'string' && chosen !== '') set(key, chosen)
        } catch (error) {
          setMessage({ kind: 'err', text: t('notice.pickerFailed', { msg: messageOf(error) }) })
        }
      }

      const launch = async (app) => {
        setLaunchBusy(app)
        try {
          const result = await rt.api.launch(app)
          setLaunchMessage({ kind: 'ok', text: String(result?.message ?? t('notice.launched')) })
        } catch (error) {
          setLaunchMessage({ kind: 'err', text: t('notice.launchFailed', { msg: messageOf(error) }) })
        } finally {
          setLaunchBusy(null)
        }
      }

      const fieldRow = (field) => {
        const key = String(field?.key ?? '')
        if (key === '') return null
        const id = `rm-cfg-${key}`
        const value = draft[key] ?? ''
        const label = String(localized(field?.label, field?.labelEn) ?? key)
        const control = field?.kind === 'number'
          ? h('input', {
            id,
            className: 'rm-input',
            type: 'number',
            min: field?.min,
            max: field?.max,
            step: field?.step,
            value,
            'aria-label': label,
            onChange: event => set(key, event.target.value),
          })
          : h('div', { className: 'rm-inline' },
            h('input', {
              id,
              className: 'rm-input mono',
              type: field?.kind === 'secret' ? 'password' : 'text',
              autoComplete: field?.kind === 'secret' ? 'off' : undefined,
              value,
              'aria-label': label,
              onChange: event => set(key, event.target.value),
            }),
            field?.kind === 'path'
              ? h(Button, { size: 'sm', onClick: () => { void pick(key) } }, t('action.choose'))
              : null)
        return h('div', { className: 'rm-fieldrow', key },
          h('label', { className: 'rm-label', htmlFor: id }, label),
          h('div', null,
            control,
            String(localized(field?.hint, field?.hintEn) ?? '') !== '' ? h('div', { className: 'rm-hintline' }, String(localized(field?.hint, field?.hintEn))) : null))
      }

      const envLanguages = asArray(env === null ? null : env.languages)
      const readyMap = new Map(envLanguages.map(item => [String(item?.id ?? ''), item]))
      const LIMIT = 12
      const shown = showAll ? toolchain : toolchain.slice(0, LIMIT)

      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 16 } },
        h(Notice, { notice: message, onDismiss: () => setMessage(null), label: t('action.close') }),

        h('section', { className: 'rm-card' },
          h('div', { className: 'rm-card-head' },
            h('div', null,
              h('div', { className: 'rm-card-title' }, t('toolchain.dirs')),
              h('p', { className: 'rm-sub' }, t('toolchain.dirsDesc'))),
            h('div', { className: 'rm-actions' },
              changedCount > 0 ? h('span', { className: 'rm-hintline' }, t('toolchain.unsaved', { n: changedCount })) : null,
              h(Button, { size: 'sm', disabled: rt.sending === true, onClick: () => { void rt.sendPrompt(prompts.config()) } }, t('toolchain.aiConfig')),
              h(Button, {
                size: 'sm',
                variant: 'primary',
                disabled: saveBusy || changedCount === 0,
                onClick: () => { void save() },
              }, t('action.save')))),
          h('div', { className: 'rm-hintline' }, t('toolchain.saveHint')),
          h('div', { className: 'rm-form' },
            sections.map(section => h('div', { className: 'rm-cfggroup', key: String(section?.id ?? '') },
              h('div', { className: 'rm-cfggroup-title' }, String(localized(section?.title, section?.titleEn) ?? '')),
              String(localized(section?.description, section?.descriptionEn) ?? '') !== ''
                ? h('div', { className: 'rm-hintline' }, String(localized(section?.description, section?.descriptionEn)))
                : null,
              h('div', { className: 'rm-form', style: { marginTop: 8 } },
                asArray(section?.fields).map(fieldRow))))),
          h('div', { className: 'rm-banner' },
            t('toolchain.trustWarn', { dir: String(config.trustDir ?? '') || t('toolchain.trustUnset') }))),

        h('section', { className: 'rm-card' },
          h('div', { className: 'rm-card-head' },
            h('div', null,
              h('div', { className: 'rm-card-title' }, t('toolchain.languages')),
              h('p', { className: 'rm-sub' }, t('toolchain.languagesDesc'))),
            toolchain.length > LIMIT
              ? h('div', { className: 'rm-actions' },
                h(Button, {
                  size: 'sm',
                  onClick: () => {
                    const next = !showAll
                    viewMemory.showAllToolchain = next
                    setShowAllState(next)
                  },
                }, showAll ? t('action.collapse') : t('action.expand')))
              : null),
          toolchain.length === 0
            ? h('div', { className: 'rm-empty' }, t('toolchain.empty'))
            : h('div', { className: 'rm-list' }, shown.map(item => {
              const itemKey = String(item?.key ?? '')
              const languageId = String(item?.id ?? '')
              const report = readyMap.get(languageId)
              const guestLabel = report?.vm === 'kali' ? (String(config.kaliName ?? '') || 'Kali') : String(report?.vm ?? '')
              const inGuest = report !== undefined && report.vm !== null && report.vm !== undefined && report.ready !== true
              const tone = report === undefined ? 'muted' : report.ready ? 'ok' : inGuest ? 'info' : report.configured ? 'warn' : 'bad'
              const badge = report === undefined
                ? t('env.unchecked')
                : report.ready
                  ? t('env.ready')
                  : inGuest
                    ? t('env.inVm', { vm: guestLabel })
                    : report.configured ? t('env.missingPath') : t('env.notInstalled')
              return h('div', { className: 'rm-tcrow', key: itemKey || languageId },
                h('div', { className: 'rm-tcname' },
                  h('span', { title: String(item?.note ?? '') }, String(localized(item?.label, item?.labelEn) ?? '')),
                  h('code', null, itemKey)),
                h('input', {
                  className: 'rm-input mono',
                  value: draft[itemKey] ?? '',
                  placeholder: t('toolchain.tcPlaceholder'),
                  'aria-label': String(item?.label ?? itemKey),
                  onChange: event => set(itemKey, event.target.value),
                }),
                h(Chip, { tone }, badge),
                h('div', { className: 'rm-tcbuild' },
                  h('span', null, t('toolchain.build')),
                  h('code', null, String(item?.build ?? '—')),
                  h('span', null, t('toolchain.run')),
                  h('code', null, String(item?.run ?? '—'))))
            })),
          toolchain.length > LIMIT
            ? h('div', { className: 'rm-hintline' }, t('toolchain.showing', { shown: shown.length, total: toolchain.length }))
            : null),

        h('section', { className: 'rm-card' },
          h('div', { className: 'rm-card-head' },
            h('div', { className: 'rm-card-title' }, t('toolchain.env')),
            h('div', { className: 'rm-actions' },
              h(Button, { size: 'sm', disabled: envBusy, onClick: () => { void check() } },
                envBusy ? t('toolchain.checking') : t('toolchain.check')))),
          env === null
            ? h('div', { className: 'rm-hintline' }, t('toolchain.needCheck'))
            : h('div', null,
              h('div', { className: 'rm-hintline' }, t('env.summary', {
                ready: num(env.readyCount),
                total: asArray(env.languages).length,
              })),
              h('div', { className: 'rm-cfggroup-title', style: { marginTop: 12 } }, t('env.directories')),
              asArray(env.directories).map(item => h('div', { className: 'rm-checkline', key: String(item?.key ?? '') },
                h('span', { className: 'rm-strong', title: String(item?.resolved ?? '') }, String(localized(item?.label, item?.labelEn) ?? '')),
                h('span', { className: 'rm-grow' }, String(item?.resolved ?? '') || '—'),
                h(Chip, { tone: item?.exists ? 'ok' : item?.configured ? 'bad' : 'muted' },
                  item?.exists ? t('env.ok') : t('env.absent')),
                item?.required ? h(Chip, { tone: 'warn' }, t('env.required')) : null)),
              h('div', { className: 'rm-cfggroup-title', style: { marginTop: 12 } }, t('env.missing')),
              asArray(env.missing).length === 0
                ? h('div', { className: 'rm-hintline' }, t('env.allReady'))
                : h('div', null,
                  asArray(env.missing).map(item => h('div', { className: 'rm-checkline', key: String(item?.id ?? '') },
                    h('span', { className: 'rm-strong' }, String(localized(item?.label, item?.labelEn) ?? '')),
                    h('code', null, `tc_${String(item?.id ?? '')}`),
                    h('span', { className: 'rm-grow' }, t('env.probes', { list: asArray(item?.probes).join(' / ') })))),
                  h('div', { className: 'rm-hintline' }, t('env.missingHint'))),
              h('div', { className: 'rm-cfggroup-title', style: { marginTop: 12 } }, t('env.tools')),
              asArray(env.tools).map(item => h('div', { className: 'rm-checkline', key: String(item?.key ?? '') },
                h('span', { className: 'rm-strong' }, String(localized(item?.label, item?.labelEn) ?? '')),
                h('span', { className: 'rm-grow' }, String(item?.resolved ?? item?.value ?? '') || '—'),
                h(Chip, { tone: item?.exists || item?.onPath ? 'ok' : item?.configured ? 'bad' : 'muted' },
                  item?.exists || item?.onPath ? t('env.ok') : item?.configured ? t('env.missingPath') : t('env.notInstalled')))))),

        h('section', { className: 'rm-card' },
          h('div', { className: 'rm-card-title' }, t('toolchain.launch')),
          h('div', { className: 'rm-actions', style: { marginTop: 10 } },
            h(Button, { disabled: launchBusy !== null, onClick: () => { void launch('vmware') } }, t('toolchain.launchVmware')),
            h(Button, { disabled: launchBusy !== null, onClick: () => { void launch('kali') } }, t('toolchain.launchKali')),
            h(Button, { disabled: launchBusy !== null, onClick: () => { void launch('emulator') } }, t('toolchain.launchEmulator')),
            h(Button, { disabled: launchBusy !== null, onClick: () => { void launch('adb') } }, t('toolchain.launchAdb'))),
          h(Notice, { notice: launchMessage, onDismiss: () => setLaunchMessage(null), label: t('action.close') }),
          h('div', { className: 'rm-kv' },
            h('div', null, t('toolchain.vmName'), h('b', null, String(config.vmName ?? '') || '—')),
            h('div', null, t('toolchain.vmUser'), h('b', null, String(config.vmUser ?? '') || '—')),
            h('div', null, t('toolchain.vmPass'), h('b', null, String(config.vmPass ?? '') !== '' ? '••••••' : '—')),
            h('div', null, t('toolchain.vmX'), h('b', null, String(config.vmwareVmx ?? '') || '—'))),
          h('div', { className: 'rm-banner' }, t('toolchain.vmWarn')),
          h('div', { className: 'rm-kv', style: { marginTop: 8 } },
            h('div', null, t('toolchain.kaliName'), h('b', null, String(config.kaliName ?? '') || '—')),
            h('div', null, t('toolchain.kaliUser'), h('b', null, String(config.kaliUser ?? '') || '—')),
            h('div', null, t('toolchain.kaliPass'), h('b', null, String(config.kaliPass ?? '') !== '' ? '••••••' : '—')),
            h('div', null, t('toolchain.kaliX'), h('b', null, String(config.kaliVmx ?? '') || '—'))),
          h('div', { className: 'rm-banner' }, t('toolchain.kaliWarn'))))
    }

    function ResetDialog({ t, busy, onCancel, onConfirm }) {
      const cancelRef = useRef(null)
      const dialogRef = useRef(null)
      const cancelLatest = useRef(onCancel)
      cancelLatest.current = onCancel
      // Focus once, on the safe control, and keep it off the destructive button:
      // the page re-renders every poll, so a focus() inside a changing effect
      // would yank focus back to 确认重置 while the user is tabbing.
      useEffect(() => {
        const opener = typeof document !== 'undefined' ? document.activeElement : null
        try { cancelRef.current?.focus?.() } catch { /* ignore */ }
        const onKey = (event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            cancelLatest.current()
            return
          }
          if (event.key !== 'Tab' || dialogRef.current === null) return
          const focusables = dialogRef.current.querySelectorAll('button:not([disabled]),[tabindex]:not([tabindex="-1"])')
          if (focusables.length === 0) return
          const first = focusables[0]
          const last = focusables[focusables.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('keydown', onKey, true)
          try { opener?.focus?.() } catch { /* ignore */ }
        }
      }, [])
      return h('div', {
        className: 'rm-modal-mask',
        role: 'presentation',
        onMouseDown: event => { if (event.target === event.currentTarget) onCancel() },
      },
        h('div', {
          ref: dialogRef,
          className: 'rm-modal',
          role: 'dialog',
          'aria-modal': true,
          'aria-label': t('reset.title'),
          'aria-describedby': 'rm-reset-desc',
        },
          h('h3', null, t('reset.title')),
          h('p', { id: 'rm-reset-desc' }, t('reset.desc')),
          h('div', { className: 'rm-modal-foot' },
            h('button', {
              ref: cancelRef,
              type: 'button',
              className: 'rm-btn',
              disabled: busy,
              onClick: onCancel,
            }, t('action.cancel')),
            h('button', {
              type: 'button',
              className: 'rm-btn danger',
              disabled: busy,
              onClick: onConfirm,
            }, t('reset.confirm')))))
    }

    // ------------------------------------------------------------------- api
    function createApi(ctx, t) {
      const call = async (endpoint, payload) => {
        const result = await ctx.connection.rpc.call(CHANNEL, endpoint, payload ?? {})
        if (!result || result.ok !== true) throw new Error(result?.error?.message ?? t('notice.rpcFailed'))
        return result.value
      }
      const logRpc = message => call('log', { message }).catch(() => undefined)
      const listSnapshot = () => {
        const sessions = ctx.get?.('sessions')
        if (!sessions) return undefined
        const snapshot = sessions.list?.getSnapshot?.()
        const byId = snapshot?.byId ?? {}
        const ids = Array.isArray(snapshot?.ids) ? snapshot.ids : Object.keys(byId)
        return { sessions, byId, ids }
      }
      const activeSessionId = () => {
        const list = listSnapshot()
        if (list === undefined) return undefined
        const visible = list.ids.find(id => (list.byId[id]?.retainedBy?.mainView ?? 0) > 0)
        if (visible !== undefined) return visible
        const recent = [...list.ids].sort((a, b) => (list.byId[b]?.updatedAt ?? 0) - (list.byId[a]?.updatedAt ?? 0))
        return recent[0]
      }
      /** Show the conversation for `id`, preferring the workspace surface that also retains it. */
      const navigate = (id) => {
        try {
          const workspace = ctx.get?.('uiWorkspace')
          if (workspace !== undefined && typeof workspace.openSession === 'function') {
            workspace.openSession(id)
            return 'openSession'
          }
        } catch { /* fall through to the layout */ }
        try {
          const layout = ctx.get?.('layout') ?? ctx.layout
          if (layout !== undefined && typeof layout.selectPanel === 'function') {
            layout.selectPanel(null)
            return 'selectPanel'
          }
        } catch { /* ignore */ }
        return 'none'
      }
      return {
        state: () => call('state', {}),
        init: name => call('init', { name }),
        saveConfig: config => call('config', { config }),
        env: () => call('env', {}),
        launch: app => call('launch', { app }),
        reveal: path => call('reveal', { path }),
        reset: () => call('reset', { confirm: true }),
        log(message) {
          return logRpc(message)
        },
        async pickDirectory() {
          try {
            const workspace = ctx.get?.('uiWorkspace')
            if (!workspace || typeof workspace.pickDirectory !== 'function') throw new Error(t('notice.pickerUnavailable'))
            return await workspace.pickDirectory()
          } catch (error) {
            throw new Error(messageOf(error))
          }
        },
        sessionInfo() {
          const list = listSnapshot()
          if (list === undefined) return { available: false, total: 0, visible: false }
          const visible = list.ids.some(id => (list.byId[id]?.retainedBy?.mainView ?? 0) > 0)
          return { available: true, total: list.ids.length, visible }
        },
        async sendPrompt(text) {
          const list = listSnapshot()
          const log = message => { void logRpc(`sendPrompt: ${message}`) }
          log(`start sessions=${list === undefined ? 'unavailable' : list.ids.length}`)
          if (list === undefined) {
            const copied = await copyText(text)
            log(`sessions service unavailable, copied=${copied}`)
            return { delivered: false, copied }
          }
          let created = false
          try {
            let id = activeSessionId()
            log(`using=${typeof list.sessions?.using} create=${typeof list.sessions?.create} ids=${list.ids.length}`)
            if (id === undefined) {
              id = await list.sessions.create()
              created = true
              log(`created session ${id}`)
            } else {
              log(`target session ${id}`)
            }
            let result
            if (typeof list.sessions.using === 'function') {
              result = await list.sessions.using(id, { source: 'controllerOperation' }, reference => {
                // `SessionReference` exposes `binding`; the callable face lives on
                // `binding.session`. Older shapes may put it directly on the reference.
                const session = reference.binding?.session ?? reference.session
                if (session === undefined) throw new Error(t('notice.sessionNotReady'))
                return session.prompt([{ type: 'text', text }], 'queue')
              })
            } else {
              const binding = list.sessions.binding?.(id)
              if (binding === undefined) throw new Error(t('notice.sessionNotOpen'))
              result = await binding.session.prompt([{ type: 'text', text }], 'queue')
            }
            log(`prompt settled ok=${result?.ok}`)
            if (result && result.ok === false) throw new Error(result.error?.message ?? t('notice.sendUnknown'))
            const nav = navigate(id)
            log(`navigate=${nav}`)
            return { delivered: true, created, nav }
          } catch (caught) {
            const message = messageOf(caught)
            log(`failed: ${message}`)
            const copied = await copyText(text)
            return { delivered: false, copied, message }
          }
        },
        openChat() {
          try { ctx.layout?.selectPanel?.(null) } catch { /* ignore */ }
        },
      }
    }

    // --------------------------------------------------------------- prompts
    const PROMPT_SUFFIX = {
      zh: '（请使用 reverse_master 工具读写练习场状态并发放经验。）',
      en: '(Use the reverse_master tool to read and write the arena state and to award experience.)',
    }

    function p(text) {
      return `${text}\n\n${PROMPT_SUFFIX[language.current] ?? PROMPT_SUFFIX.zh}`
    }

    const prompts = {
      init: name => p(say(
        `请帮我创建逆向练习场档案，昵称是「${name}」，然后用 reverse_master check_env 检查本机工具链，并按出题建议出第一道题。`,
        `Create my reverse-practice profile with the nickname "${name}", then run reverse_master check_env to probe the local toolchain and hand out the first problem according to the current suggestion.`,
      )),
      start: problem => p(say(
        `我开始练这道题：「${problem.title}」（id=${problem.id}，${problem.difficulty}★，${localized(problem.categoryLabel, problem.categoryLabelEn)}，满分经验 ${problem.worth} XP）。请给出题目目标、验收标准、程序路径与提交格式；需要环境就先帮我启动/确认环境。`,
        `I am starting the problem "${problem.title}" (id=${problem.id}, ${problem.difficulty}★, ${localized(problem.categoryLabel, problem.categoryLabelEn)}, worth ${problem.worth} XP). Give me the objectives, acceptance criteria, program path and submission format; if the environment is missing, check or start it first.`,
      )),
      hint: problem => p(say(
        `我想要这道题的提示：「${problem.title}」（id=${problem.id}），当前已提示 ${problem.hintCount} 次。请先用 reverse_master action=hint 记录，再给我这一条提示，不要直接给答案。`,
        `I would like a hint for "${problem.title}" (id=${problem.id}), already hinted ${problem.hintCount} time(s). Record it with reverse_master action=hint first, then give me that one hint without revealing the answer.`,
      )),
      grade: problem => p(say(
        `我来提交「${problem.title}」（id=${problem.id}）的答案，请真实审计并验证后评分。`,
        `I am submitting my answer for "${problem.title}" (id=${problem.id}). Verify it for real and then grade it.`,
      )),
      moreProblems: program => p(say(
        `请基于程序「${program.title}」（id=${program.id}，${program.languageLabel}）再出 2~3 道不同角度的题，按该方向当前星级出题（不要手动跳档），并用 reverse_master create_problem 登记。`,
        `Based on the program "${program.title}" (id=${program.id}, ${program.languageLabel}), create 2-3 more problems from different angles at that direction's current star level (do not jump tiers manually), and register them with reverse_master create_problem.`,
      )),
      practice: (choice) => {
        const category = choice !== null && typeof choice === 'object' && typeof choice.category === 'string' ? choice.category : ''
        const stars = choice !== null && typeof choice === 'object' ? Math.max(0, Math.min(5, Math.round(Number(choice.stars) || 0))) : 0
        const label = choice !== null && typeof choice === 'object' && typeof choice.label === 'string' ? choice.label : ''
        if (category === '' && stars === 0) {
          return p(say(
            '请按我当前的解题记录与出题建议，出一道新的实战题：真实写出并编译程序到题目目录，再登记程序与题目，然后把目标、提交格式与验收标准交给我。',
            'Following my current solve record and the per-direction suggestion, create a new practical problem: actually write and compile a program into the problem folder, register both the program and the problem, then hand me the objectives, submission format and acceptance criteria.',
          ))
        }
        const target = category !== '' ? `方向【${label || category}】` : '方向按建议'
        const level = stars >= 1 ? `${stars}★ 难度` : '难度按该方向当前星级'
        const record = [
          category !== '' ? `category=${category}` : '',
          stars >= 1 ? `difficulty=${stars}` : '',
        ].filter(Boolean).join(' ')
        return p(say(
          `请出一道${target}、${level}的实战题：先用 reverse_master action=get_profile${record !== '' ? ` ${record}` : ''} 记录我的选择（一次性偏好），再真实写出并编译程序到题目目录、登记程序与题目，然后把目标、提交格式与验收标准交给我。如果我指定的难度高于该方向当前星级，也按我的选择出，但请先说明差距。`,
          `Create a practical problem for ${category !== '' ? `direction "${label || category}"` : 'the suggested direction'} at ${stars >= 1 ? `${stars}★` : "that direction's current star level"}: first record my choice with reverse_master action=get_profile${record !== '' ? ` ${record}` : ''} (one-shot preference), then actually write and compile a program into the problem folder, register both, and hand me the objectives, submission format and acceptance criteria.`,
        ))
      },
      clearPreference: () => p(say(
        '请清除我指定的出题方向与难度，回到按各方向星级自动推荐的曲线：先用 reverse_master action=get_profile clearPreference=true 清除，再告诉我各方向当前星级与下一题建议。',
        'Clear my chosen direction and difficulty and go back to the automatic per-direction curve: call reverse_master action=get_profile clearPreference=true, then show each direction\'s current stars and the next suggestion.',
      )),
      review: () => p(say(
        '请读取逆向练习场状态，分析我的等级、各方向当前星级与升星进度、薄弱方向与提示使用情况，给出下一步最值得做的 3 件事。',
        'Read the arena state, analyse my level, each direction\'s current stars and promotion progress, weak directions and hint usage, then give me the three most valuable next steps.',
      )),
      config: () => p(say(
        '我的工具链路径变了，请用 reverse_master check_env 重新检查，缺什么就问我，我把路径发你后请用 save_config 保存。',
        'My toolchain paths changed. Re-check them with reverse_master check_env, ask me for whatever is missing, and save the paths I give you with save_config.',
      )),
    }

    // ------------------------------------------------------------------ page
    function Page(props) {
      const rt = props.rt
      const t = translate
      const [state, setState] = useState({ status: 'loading', data: null, error: null, syncedAt: null, session: null })
      const [tab, setTabState] = useState(() => viewMemory.tab)
      const [notice, setNotice] = useState(null)
      const [busy, setBusy] = useState(false)
      const [dialog, setDialog] = useState(null)
      const [sending, setSending] = useState(false)
      const [languageNow, setLanguageNow] = useState(language.current)
      const toggleLanguage = () => {
        const next = rememberLanguage(languageNow === 'en' ? 'zh' : 'en')
        setLanguageNow(next)
        setNotice({ kind: 'info', text: next === 'en' ? 'English interface enabled.' : '已切换为中文界面。' })
      }
      const alive = useRef(true)
      const inflight = useRef(false)
      const sendingRef = useRef(false)
      const setTab = value => { viewMemory.tab = value; setTabState(value) }

      const load = useCallback(async (silent) => {
        if (inflight.current) return
        inflight.current = true
        try {
          const data = await rt.api.state()
          if (!alive.current) return
          setState({ status: 'ready', data: asObject(data), error: null, syncedAt: Date.now(), session: rt.api.sessionInfo() })
        } catch (error) {
          if (!alive.current) return
          const message = messageOf(error)
          void rt.api.log?.(`state load failed: ${message}`)
          setState(previous => (previous.data
            ? { ...previous, error: message, session: rt.api.sessionInfo() }
            : { status: 'error', data: null, error: message, syncedAt: null, session: null }))
        } finally {
          inflight.current = false
        }
      }, [rt])

      useEffect(() => {
        alive.current = true
        void load(false)
        const timer = setInterval(() => {
          if (document.visibilityState !== 'hidden') void load(true)
        }, 5000)
        return () => {
          alive.current = false
          clearInterval(timer)
        }
      }, [load])

      const report = useCallback((result) => {
        if (result?.delivered === false) {
          const reason = result.message
            ? t('notice.sendFailedReason', { msg: result.message })
            : t('notice.noSession')
          setNotice({
            kind: result.copied ? 'info' : 'err',
            text: result.copied ? `${reason}（${t('notice.copied')}）` : `${reason}；${t('notice.clipboardFailed')}`,
          })
        } else if (result?.delivered) {
          if (result.nav === 'none') {
            setNotice({ kind: 'err', text: t('notice.navFailed') })
          } else {
            setNotice({ kind: 'ok', text: result.created ? t('notice.created') : t('notice.sent') })
          }
        }
      }, [t])

      const send = useCallback(async (text) => {
        // One handoff at a time: prompts are queued into the session, so a double
        // click on 要提示 would ask the model twice and discount the reward twice.
        if (sendingRef.current) return { delivered: false, copied: false, busy: true }
        sendingRef.current = true
        setSending(true)
        try {
          const result = await rt.api.sendPrompt(text)
          report(result)
          return result
        } catch (error) {
          setNotice({ kind: 'err', text: t('notice.sendFailed', { msg: messageOf(error) }) })
          return { delivered: false, copied: false }
        } finally {
          sendingRef.current = false
          setSending(false)
        }
      }, [report, rt, t])

      const richRt = useMemo(() => ({ ...rt, report, sendPrompt: send, sending }), [rt, report, send, sending])

      const init = async (name) => {
        setBusy(true)
        try {
          const result = await rt.api.init(name)
          const next = asObject(result?.state)
          setState({ status: 'ready', data: next, error: null, syncedAt: Date.now(), session: rt.api.sessionInfo() })
          viewMemory.draft = null
          viewMemory.draftDirty = false
          const profile = asObject(next.profile)
          setNotice({
            kind: 'ok',
            text: t('notice.welcome', {
              name: String(profile.name ?? ''),
              level: num(profile.level, 1),
              title: String(localized(profile.title, profile.titleEn) ?? ''),
            }),
          })
        } catch (error) {
          setNotice({ kind: 'err', text: t('notice.initFailed', { msg: messageOf(error) }) })
        } finally {
          setBusy(false)
        }
      }

      const reveal = async (target) => {
        try {
          const result = await rt.api.reveal(target)
          setNotice({ kind: 'ok', text: String(result?.message ?? t('notice.revealed')) })
        } catch (error) {
          setNotice({ kind: 'err', text: t('notice.revealFailed', { msg: messageOf(error) }) })
        }
      }

      const confirmReset = async () => {
        setBusy(true)
        try {
          const result = await rt.api.reset()
          setState({ status: 'ready', data: asObject(result?.state), error: null, syncedAt: Date.now(), session: rt.api.sessionInfo() })
          viewMemory.draft = null
          viewMemory.draftDirty = false
          viewMemory.tab = 'overview'
          viewMemory.category = 'all'
          viewMemory.status = 'all'
          viewMemory.open = {}
          viewMemory.planCategory = 'auto'
          viewMemory.planStars = 0
          setTab('overview')
          setDialog(null)
          setNotice({ kind: 'ok', text: t('notice.reset', { backup: String(result?.backup ?? '—') }) })
        } catch (error) {
          setNotice({ kind: 'err', text: t('notice.resetFailed', { msg: messageOf(error) }) })
        } finally {
          setBusy(false)
        }
      }

      if (state.status === 'loading') {
        return h('div', { className: 'rm-page', style: { colorScheme: rt.themeScheme?.() ?? 'dark' } },
          h('style', null, STYLES),
          h('div', { className: 'rm-inner' }, h('div', { className: 'rm-loading' }, t('state.loading'))))
      }

      if (state.status === 'error') {
        return h('div', { className: 'rm-page', style: { colorScheme: rt.themeScheme?.() ?? 'dark' } },
          h('style', null, STYLES),
          h('div', { className: 'rm-inner' },
            h('div', { className: 'rm-card rm-empty' },
              h('b', null, t('notice.loadFailed')),
              h('div', null, String(state.error ?? '')),
              h('div', { className: 'rm-hintline' }, t('notice.reloadHint')),
              h('div', { style: { marginTop: 12, display: 'flex', justifyContent: 'center' } },
                h(Button, { onClick: () => { void load(false) } }, t('action.retry'))))))
      }

      const data = asObject(state.data)
      const profile = data.profile !== null && typeof data.profile === 'object' ? data.profile : null
      const config = asObject(data.config)
      // An empty reveal target makes the Host resolve the real program directory;
      // falling back to dataRoot here would open the wrong folder.
      const revealTarget = String(config.sampleDir ?? '').trim()
      const tabs = [
        { id: 'overview', label: t('tabs.overview') },
        { id: 'problems', label: t('tabs.problems') },
        { id: 'record', label: t('tabs.record') },
        { id: 'programs', label: t('tabs.programs') },
        { id: 'toolchain', label: t('tabs.toolchain') },
      ]

      const tabPanel = tab === 'overview'
        ? h(OverviewTab, { t, data, rt: richRt })
        : tab === 'problems'
          ? h(ProblemsTab, { t, data, rt: richRt })
          : tab === 'record'
            ? h(RecordTab, { t, data })
            : tab === 'programs'
              ? h(ProgramsTab, { t, data, rt: richRt, onReveal: target => { void reveal(target) } })
              : h(ToolchainTab, { t, data, rt: richRt, onSaved: async () => { await load(true) } })

      return h('div', { className: 'rm-page', style: { colorScheme: rt.themeScheme?.() ?? 'dark' } },
        h('style', null, STYLES),
        h('div', { className: 'rm-inner' },
          h('header', { className: 'rm-header' },
            h('div', null,
              h('h1', { className: 'rm-title' }, t('hero.title')),
              h('p', { className: 'rm-sub' }, t('hero.subtitle'))),
            h('div', { className: 'rm-toolbar' },
              h(Button, {
                size: 'sm',
                onClick: toggleLanguage,
                title: languageNow === 'en' ? '切换到中文' : 'Switch to English',
                'aria-label': languageNow === 'en' ? '切换到中文' : 'Switch to English',
                'data-rm-language': languageNow,
              }, languageNow === 'en' ? '中文' : 'EN'),
              h(Button, { onClick: () => { void load(false) } }, t('action.refresh')),
              h(Button, { onClick: () => { void reveal(revealTarget) } }, t('action.reveal')),
              profile === null ? null : h(Button, { disabled: sending, onClick: () => { void send(prompts.review()) } }, t('action.review')),
              profile === null ? null : h(Button, { variant: 'danger', onClick: () => setDialog({ kind: 'reset' }) }, t('action.reset')))),
          h('div', { className: 'rm-status' },
            h('span', null, t('data.root')),
            h('code', null, String(data.dataRoot ?? '—')),
            h('span', { style: { flex: 1 } }),
            h('span', null, t('footer.synced', { time: state.syncedAt ? new Date(state.syncedAt).toLocaleTimeString() : '—' })),
            h('span', null, t('footer.hint'))),
          state.error
            ? h('div', { className: 'rm-banner' },
              h('span', { style: { flex: 1 } }, t('notice.stale', { msg: state.error })),
              h(Button, { size: 'sm', onClick: () => { void load(false) } }, t('action.retry')))
            : null,
          state.session?.available === true && state.session.total === 0
            ? h('div', { className: 'rm-banner' }, t('notice.noSessionsYet'))
            : null,
          profile === null
            ? h(Onboarding, { t, rt: richRt, onInit: init, busy })
            : h('div', { style: { display: 'flex', flexDirection: 'column', gap: 16 } },
              h('nav', { className: 'rm-tabs', role: 'tablist' },
                tabs.map(item => h('button', {
                  key: item.id,
                  id: `rm-tab-${item.id}`,
                  type: 'button',
                  role: 'tab',
                  'aria-selected': tab === item.id,
                  'aria-controls': `rm-panel-${item.id}`,
                  className: cx('rm-tab', tab === item.id && 'active'),
                  onClick: () => setTab(item.id),
                }, item.label))),
              h('div', { role: 'tabpanel', id: `rm-panel-${tab}`, 'aria-labelledby': `rm-tab-${tab}` },
                h(Boundary, {
                  key: tab,
                  t,
                  onRetry: () => { void load(false) },
                  onError: error => { void rt.api.log?.(`render failed: ${messageOf(error)}`) },
                }, tabPanel))),
          notice === null ? null : h('div', { className: 'rm-toast' },
            h(Notice, { notice, onDismiss: () => setNotice(null), label: t('action.close') })),
          dialog === null ? null : h(ResetDialog, {
            t,
            busy,
            onCancel: () => setDialog(null),
            onConfirm: () => { void confirmReset() },
          })))
    }

    return {
      inject: ['slots', 'locale', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'reverse-master: dictionaries')
        // The page owns its zh/en switch, so every string goes through `translate`
        // instead of the app-bound locale; the dictionaries stay registered for the
        // Plugin Manager metadata and the sidebar entry.
        const t = translate
        const api = createApi(ctx, t)
        let colorScheme = 'dark'
        try {
          colorScheme = ctx.get?.('theme')?.getTheme?.()?.active?.colorScheme ?? 'dark'
        } catch { /* theme is optional */ }
        ctx.on?.('theme/change', (snapshot) => {
          const next = snapshot?.active?.colorScheme
          if (next === 'light' || next === 'dark') colorScheme = next
        })
        const rt = {
          api,
          t,
          sendPrompt: text => api.sendPrompt(text),
          themeScheme: () => colorScheme,
        }
        ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_ID, locale: NS, inject: () => ({ rt }),
        }, Page)), 'reverse-master: main panel')
        ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 3, label: () => t('panel'), locale: NS,
        }, SidebarIcon)), 'reverse-master: sidebar entry')
      },
    }
  },
})
