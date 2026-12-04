/**
 * Reverse-practice arena, Host half.
 *
 * Owns the durable profile, exposes it to the browser through a Connection RPC
 * channel, and registers the `reverse_master` agent tool that makes the model
 * the problem author: it writes and compiles the program, registers it together
 * with one or more questions, hands out hints (each one permanently discounts
 * the reward) and grades a real submission. The page under `client.js` is a
 * view over exactly the same state, so the AI and the panel never disagree
 * about experience, level or the solve record.
 */
import path from 'node:path'
import { promises as fs } from 'node:fs'
import { spawn } from 'node:child_process'
import {
  CATEGORIES, DIFFICULTIES, LANGUAGES, categoryById, categoryLabel, languageById,
} from './catalog.js'
import {
  ArenaStore, CONFIG_KEYS, inspectPath, findExecutable, findExecutableDeep,
} from './state.js'

/** Stable Cordis plugin name. */
export const name = 'reverse-master'

/** The arena cannot do anything useful without the tool registry. */
export const inject = ['tools']

/** RPC channel the browser page calls. */
const CHANNEL = '/reverse-master'

/** Human-readable action list used in the tool description and in errors. */
const ACTIONS = [
  'get_profile', 'init_profile', 'check_env', 'create_program', 'create_problem',
  'hint', 'grade', 'save_config', 'launch',
]

const ACTION_HELP = `动作（action）取值：${ACTIONS.join(' / ')}`

/** The tool's full authoring protocol, shipped as its model-facing description. */
const TOOL_DESCRIPTION = `驱动「逆向练习场」：AI 出题、真实编译、真实审计、按难度与提示发放经验；这是档案、经验、题目、提示与工具链配置的唯一写入入口。

出题协议（严格遵守，不允许跳步）：
1. 先 action=get_profile 读取档案、等级、经验规则、待解题目、「出题建议」与「方向星级」——六个方向（ctf/crack/malware/pwn/apk_reverse/apk_crack）各有独立的当前星级与升星进度。必须按目标方向的星级出题，不要把某个方向（或历史最高）的星数套到其他方向：CTF 能做 4★ 不代表 pwn 也要出 4★。
2. 学生说「出一道题 / 练一练 / 做实战」时，按出题建议的方向与星级选题；没有明确方向时优先星级最低、练得最少的薄弱方向。难度曲线由工具计算（默认同一档约 2 次高分解题升 1 星，连续失败会降 1 星，可在配置里调），不要手动跳档或越级加难。
3. 学生自己指定方向或难度时：先用 action=get_profile category=<方向 id> difficulty=<1-5> 记录这次选择（一次性偏好，get_profile 会返回各方向星级），再用同样的 category/difficulty 调 create_problem。create_problem 省略 difficulty 时会自动取该方向当前星级或学生指定值。偏好在该题目登记后自动清除，之后回到自动曲线；学生说「恢复自动」时用 get_profile clearPreference=true。
4. **必须真实生产程序**：在配置的题目目录（get_profile 里的「程序输出」）写出可运行的完整程序——可以是一个有完整功能的工具软件，而不只是丢一个验证函数。语言从 get_profile 的 languages 里选（C/C++/Rust/Go/Zig/汇编/Python/JS/TS/Java/Kotlin/Scala/C#/F#/VB.NET/Pascal/D/Swift/Dart/Ruby/PHP/Perl/Lua/Haskell/OCaml/Elixir/Erlang/Clojure/Nim/Crystal/Fortran/COBOL/Ada/R/Julia/MATLAB/Prolog/Tcl/PowerShell/Bash/Batch/WASM/Solidity/Groovy 等），编译并运行通过后，用 create_program 登记（path 必须是真实存在的路径，工具会校验）。
5. **一个程序可以出多道题**：用 create_problem 为同一个 programId 登记 1~N 道题（不同角度：算法还原、协议、补丁点、IOC、flag…）。每道题写清 title、brief、category、difficulty(1-5)、goals、targetPath；登记成功后把程序路径、目标、验收标准与提交格式交给学生。学生明确要 5★ 等高难度时尊重其选择，但要讲清这与该方向当前星级的差距。
6. 环境规则：malware 题必须先用 save_config 配置恶意样本信任区（trustDir），并把样本编译进该目录，工具会强制校验；pwn 题在 VMware 的 pwn-vm 虚拟机内运行（虚拟机路径与账号由用户在工具链页配置，用 launch app=vmware 启动），不要把漏洞靶标导出到宿主机执行；apk 题可用模拟器与 adb（launch app=emulator / adb）。**宿主没有的编译工具链放在虚拟机里用**：汇编（NASM）在 Kali 虚拟机内编译（launch app=kali，账号由配置提供），把 .asm 源码与编译命令交给用户在 Kali 里执行（nasm -f elf64 -o app.o main.asm && ld -o app app.o），产物留在虚拟机内或再取回宿主机；check_env 会把这类语言标成「虚拟机内可用」，不要再追问宿主路径。
7. 工具链缺失时（check_env 显示 ready=false 且不在「虚拟机内可用」里）：**向用户提问**要安装路径或让其安装，用户给出路径后用 save_config 保存到对应键（tc_<语言id> 或 idaPath/ghidraPath/x64dbgPath/apktoolPath/jadxPath/fridaPath 等），再 check_env 复验。
8. 提示：学生要提示时调用 action=hint（problemId + note），工具会记录次数并返回降低后的经验系数；**每多要一次提示，这题的经验都会变少**。把该次提示讲清楚，但不要一次给完整答案。
9. 评分：学生提交后必须真实审计——编译/运行其源码，或在虚拟机/模拟器里实际验证逆向结果，然后 action=grade（problemId、score 0-100、audit 写清验证过程、feedback 讲评），经验由工具按「难度价值 × 得分比例 × 提示系数」计算，**绝不在正文里自己算经验或宣布升级**。60 分及格；未及格可重交，工具只补差额经验。评分后按该方向的新星级继续，不要直接把其他方向也提高一档。
10. 只有学生档案、题目、经验能通过本工具写入；不要手工编辑 state.json。

${ACTION_HELP}。
永远用中文出题与讲评：先讲清题目目标与验收标准，再给可操作步骤。`

/** Build the single tool definition. */
function toolDefinition(store, logger) {
  return {
    name: 'reverse_master',
    description: TOOL_DESCRIPTION,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ACTIONS, description: '要执行的动作。' },
        name: { type: 'string', description: '学习者昵称（init_profile）。' },
        programId: { type: 'string', description: '程序 id（create_problem 复用已有程序时填写）。' },
        title: { type: 'string', description: '程序标题（create_program）或题目标题（create_problem）。' },
        path: { type: 'string', description: '程序或工程在磁盘上的真实路径（create_program）。' },
        language: { type: 'string', description: '程序语言 id，见 get_profile 的 languages；如 c、cpp、rust、go、python、java、csharp，汇编用 asm（在 Kali 虚拟机内编译）。' },
        buildCommand: { type: 'string', description: '你实际用过的编译/打包命令（create_program）。' },
        runCommand: { type: 'string', description: '运行方式（create_program）。' },
        description: { type: 'string', description: '程序功能说明（create_program）。' },
        tags: { type: 'array', items: { type: 'string' }, description: '程序标签（create_program）。' },
        category: {
          type: 'string',
          enum: CATEGORIES.map(item => item.id),
          description: '题目方向 id：create_problem 选题方向；get_profile 时若学生指定方向，传入即记录一次性偏好（ctf/crack/malware/pwn/apk_reverse/apk_crack）。',
        },
        difficulty: { type: 'integer', minimum: 1, maximum: 5, description: '难度 1-5 星：create_problem 用该文；get_profile 时若学生指定星级，传入即记录一次性偏好。省略 create_problem 的 difficulty 时工具自动取该方向当前星级。' },
        clearPreference: { type: 'boolean', description: 'get_profile：学生说「恢复自动 / 不要指定」时传 true，清除已指定的方向与难度，出题回到按方向星级自动推荐。' },
        brief: { type: 'string', description: '题目简介，会写进解题记录（create_problem）。' },
        goals: { type: 'array', items: { type: 'string' }, description: '分步目标与验收标准（create_problem）。' },
        targetPath: { type: 'string', description: '题目指向的程序/APK 路径（create_problem；给了 programId 可省略）。' },
        problemId: { type: 'string', description: '题目 id（hint / grade）。' },
        note: { type: 'string', description: '这次提示覆盖的内容（hint）。' },
        score: { type: 'integer', minimum: 0, maximum: 100, description: '0-100 分（grade）。' },
        audit: { type: 'string', description: '你如何真实验证这次提交：编译/运行/调试/反编译结论（grade，必填）。' },
        feedback: { type: 'string', description: '讲评与改进建议（grade）。' },
        sourcePath: { type: 'string', description: '学生提交的源码或补丁路径（grade）。' },
        answer: { type: 'string', description: '学生提交的答案/flag/要点（grade）。' },
        config: {
          type: 'object',
          additionalProperties: true,
          description: '要保存的配置键值（save_config）：trustDir、sampleDir、workDir、vmwarePath、vmwareVmx、vmName、vmUser、vmPass、kaliVmx、kaliName、kaliUser、kaliPass、emulatorPath、adbPath、apktoolPath、jadxPath、fridaPath、idaPath、ghidraPath、x64dbgPath、radare2Path、binwalkPath、pythonPath、gdbPath、tc_<语言id>、defaultDifficulty 等，见 get_profile 的 configKeys。',
        },
        app: {
          type: 'string',
          enum: ['vmware', 'kali', 'emulator', 'adb'],
          description: '要启动/探测的本地工具（launch）：vmware=pwn-vm，kali=Kali（NASM 汇编），emulator=安卓模拟器，adb=adb devices。',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'action', 'message'],
        properties: {
          ok: { type: 'boolean' },
          action: { type: 'string' },
          message: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: String(value?.message ?? '') }],
    },
    presentCall: args => ({
      card: 'generic',
      title: `逆向练习场 · ${String(args?.action ?? '')}`,
      kind: 'other',
      rawInput: args ?? {},
    }),
    async execute(args, exec) {
      if (exec?.signal?.aborted) throw new Error('已取消。')
      const result = await runAction(store, args, logger)
      return { ok: true, action: String(args.action), message: result }
    },
  }
}

/** Launch a detached GUI process, reporting a spawn failure instead of hanging. */
function launchDetached(exe, args, cwd) {
  return new Promise((resolve) => {
    let settled = false
    const child = spawn(exe, args, { cwd, detached: true, stdio: 'ignore', windowsHide: false })
    child.once('error', (error) => {
      if (settled) return
      settled = true
      resolve({ started: false, message: `启动失败：${error.message}` })
    })
    child.once('spawn', () => {
      if (settled) return
      settled = true
      const pid = child.pid
      child.unref()
      resolve({ started: true, pid, message: `已启动 ${exe}` })
    })
    setTimeout(() => {
      if (settled) return
      settled = true
      child.unref()
      resolve({ started: true, pid: child.pid, message: `已提交启动：${exe}` })
    }, 4000).unref?.()
  })
}

/** Run a command briefly and capture its output. */
function runCaptured(exe, args, timeoutMs = 20000) {
  return new Promise((resolve) => {
    let out = ''
    let err = ''
    let settled = false
    const finish = (code) => {
      if (settled) return
      settled = true
      resolve({ code, out: out.trim(), err: err.trim() })
    }
    let child
    try {
      child = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
    } catch (error) {
      resolve({ code: -1, out: '', err: String(error?.message ?? error) })
      return
    }
    child.stdout?.on('data', (chunk) => { out += String(chunk) })
    child.stderr?.on('data', (chunk) => { err += String(chunk) })
    child.once('error', () => finish(-1))
    child.once('close', code => finish(code ?? 0))
    setTimeout(() => { try { child.kill() } catch { /* ignore */ } finish(-2) }, timeoutMs).unref?.()
  })
}

/** Run `adb devices` and return its output. */
async function adbDevices(adbExe) {
  const result = await runCaptured(adbExe, ['devices'], 15000)
  if (result.code === 0) return { ok: true, message: `adb devices：\n${result.out || '(无设备)'}` }
  return { ok: false, message: `adb 退出码 ${String(result.code)}：${result.err || result.out || '无法执行 adb'}` }
}

/** Format the environment report the model reads from `check_env`. */
function environmentText(store, env) {
  const lines = []
  lines.push(`数据目录：${env.dataRoot}`)
  lines.push(`程序输出目录：${env.sampleDir}`)
  lines.push(`源码目录：${env.workDir}`)
  lines.push(`恶意样本信任区：${env.trustDir || '(未配置 → 恶意题无法登记，请向用户询问目录)'}`)
  lines.push('目录检查：')
  for (const item of env.directories) {
    let state
    if (item.required && !item.exists) state = '未配置（必填：恶意代码分析题无法登记）'
    else if (item.exists) state = `存在（${item.resolved}，${item.kind}）`
    else if (item.explicit) state = `已配置但不存在（${item.resolved}）`
    else state = `默认位置尚不存在（${item.resolved}）`
    lines.push(`- ${item.label}：${state}`)
  }
  const guests = env.guests ?? []
  if (guests.length > 0) {
    lines.push('虚拟机：')
    for (const guest of guests) {
      const state = guest.exists ? '就绪' : '未找到 .vmx'
      lines.push(`- ${guest.label}（${guest.role}）：${state} ｜ ${guest.vmx || '(未配置)'} ｜ 账号 ${guest.user || '(未配置)'} ｜ launch app=${guest.launchApp || guest.id}`)
    }
  }
  lines.push(`已可用的编译/运行工具链：${env.readyCount}/${env.languages.length}`)
  const ready = env.languages.filter(item => item.ready)
  const missing = env.missing
  const guestLanguages = env.guest ?? []
  if (ready.length > 0) {
    lines.push(`可用语言：${ready.map(item => `${item.label}${item.configured ? '(自定义)' : `(${item.onPath})`}`).join('、')}`)
  }
  if (guestLanguages.length > 0) {
    const byVm = (vm) => {
      const guestVm = guests.find(item => item.id === vm)
      return guestVm ? `${guestVm.label}（账号 ${guestVm.user || '(未配置)'}，launch app=${vm} 启动）` : vm
    }
    for (const item of guestLanguages) {
      lines.push(`虚拟机内可用：${item.label} → ${byVm(item.vm)}；把源码与编译命令交给用户在虚拟机内执行。`)
    }
  }
  if (missing.length > 0) {
    lines.push('缺失语言工具链（请向用户询问安装路径，用户给出后用 save_config 保存到对应键）：')
    for (const item of missing) {
      lines.push(`- ${item.label}：键 tc_${item.id}，期望命令 ${item.probes.join(' / ')}`)
    }
  }
  lines.push('逆向工具：')
  for (const item of env.tools) {
    const state = item.exists
      ? `就绪（${item.resolved}）`
      : item.onPath
        ? `就绪（在 PATH：${item.onPath}）`
        : `未安装或未配置${item.probes.length > 0 ? `（期望 ${item.probes.join(' / ')}）` : ''}`
    lines.push(`- ${item.label}：${state}`)
  }
  return lines.join('\n')
}

/** Resolve the launcher for the configured VMware installation. */
async function vmwareLauncher(config) {
  const names = process.platform === 'win32'
    ? ['vmrun.exe', 'vmware.exe', 'vmplayer.exe']
    : ['vmrun', 'vmware', 'vmplayer']
  const found = await findExecutable(config.vmwarePath, names)
  if (!found.ok) {
    const direct = await inspectPath(config.vmwarePath)
    if (direct.exists && direct.kind === 'file') return { ok: true, exe: direct.resolved }
    return found
  }
  return found
}

/**
 * Execute one arena action for the model.
 * @param {ArenaStore} store - loaded store.
 * @param {object} args - validated tool arguments.
 * @param {{warn?: Function, info?: Function}} logger - plugin logger.
 * @returns {Promise<string>} model-facing report.
 */
async function runAction(store, args, logger) {
  const action = String(args.action)
  switch (action) {
    case 'get_profile': {
      const wantedPreference = args.clearPreference === true
        || (typeof args.category === 'string' && args.category.trim() !== '')
        || Number.isInteger(args.difficulty)
      if (!wantedPreference) return store.summaryText()
      const preference = args.clearPreference === true
        ? await store.setPreference({ clear: true })
        : await store.setPreference({
          category: typeof args.category === 'string' ? args.category : '',
          difficulty: Number.isInteger(args.difficulty) ? args.difficulty : 0,
        })
      const lead = preference === null
        ? '已清除学生指定的方向/难度，出题回到按方向星级自动推荐。'
        : `已记录本轮出题目标（一次性）：${preference.category ? categoryLabel(preference.category) : '按建议方向'}${preference.difficulty >= 1 ? ` ${preference.difficulty}★` : '（按该方向当前星级）'}。登记对应题目后自动清除。`
      return `${lead}\n\n${store.summaryText()}`
    }

    case 'init_profile': {
      const profile = await store.initProfile(args.name ?? '')
      const suggestion = store.suggestion()
      return `档案已创建：${profile.name}，Lv.${profile.level}「${profile.title}」，经验 0/${profile.need}。\n下一步：用 check_env 看本机工具链，然后按出题建议（${suggestion.difficulty}★ ${categoryLabel(suggestion.category)}；各方向星级见 get_profile）出第一题。`
    }

    case 'check_env': {
      const env = await store.probeEnvironment()
      return environmentText(store, env)
    }

    case 'create_program': {
      const program = await store.createProgram({
        title: args.title,
        path: args.path,
        language: args.language,
        buildCommand: args.buildCommand,
        runCommand: args.runCommand,
        description: args.description,
        tags: args.tags,
      })
      return `已登记程序「${program.title}」（id=${program.id}，语言 ${program.languageLabel}，${program.kind}：${program.path}）。\n下一步：用 create_problem programId=${program.id} 为它登记 1~N 道不同角度的题目。`
    }

    case 'create_problem': {
      const created = await store.createProblem({
        title: args.title,
        brief: args.brief,
        category: args.category,
        difficulty: args.difficulty,
        programId: args.programId,
        targetPath: args.targetPath,
        goals: args.goals,
        language: args.language,
      })
      const problem = created.problem
      const definition = categoryById(problem.category)
      const rating = store.ratings().find(item => item.id === problem.category)
      const goals = problem.goals.length > 0 ? `\n分步目标：\n${problem.goals.map((goal, index) => `${index + 1}. ${goal}`).join('\n')}` : ''
      const preferenceLine = created.preference === null
        ? ''
        : `已用掉学生指定的出题目标（${created.preference.category ? categoryLabel(created.preference.category) : '按建议方向'}${created.preference.difficulty >= 1 ? ` ${created.preference.difficulty}★` : ''}），下一题回到自动曲线。${created.preference.difficulty >= 1 && created.preference.difficulty !== problem.difficulty ? `注意：学生指定 ${created.preference.difficulty}★，实际登记为 ${problem.difficulty}★。` : ''}`
      const ratingLine = rating === undefined
        ? ''
        : `该方向当前星级：${rating.stars}★（升星进度 ${Math.round(rating.progress * 100)}%，已解 ${rating.solved} 题 / 均 ${rating.avgScore} 分）。`
      return [
        `已出题「${problem.title}」（id=${problem.id} ｜ ${problem.difficultyLabel} ${problem.difficulty}★ ｜ ${problem.categoryLabel} ｜ 满分经验 ${problem.worth} XP）。`,
        `程序：${problem.targetPath}${problem.programId !== null ? `（programId=${problem.programId}）` : ''}`,
        `环境要求：${definition?.environment ?? problem.environment}`,
        `简介：${problem.brief}${goals}`,
        ratingLine,
        preferenceLine,
        '',
        `现在把题目目标、验收标准、提交格式（源码路径 / flag / 答案）交给学生；学生要提示时用 hint problemId=${problem.id}，提交后用 grade problemId=${problem.id} 评分。同一程序还可以继续用 create_problem 出更多题，难度按各自方向的星级来。`,
      ].filter(line => line !== '').join('\n')
    }

    case 'hint': {
      if (typeof args.problemId !== 'string') throw new Error('hint 需要 problemId。')
      const result = await store.requestHint(args.problemId, args.note ?? '')
      const problem = result.problem
      return [
        `已记录「${problem.title}」第 ${result.hints} 次提示（本题满分经验 ${problem.worth} XP）。`,
        `当前经验系数 ×${result.multiplier.toFixed(2)}：即便 100 分，这题最多还能拿 ${result.projectedXp} XP（已发放 ${problem.xpAwarded} XP）。`,
        `现在只讲这一条提示（范围：${String(args.note ?? '').trim() || '由你决定'}），不要直接给出完整答案。`,
      ].join('\n')
    }

    case 'grade': {
      if (typeof args.problemId !== 'string') throw new Error('grade 需要 problemId。')
      if (!Number.isInteger(args.score)) throw new Error('grade 需要 0-100 的整数 score。')
      const result = await store.grade({
        problemId: args.problemId,
        score: args.score,
        audit: args.audit,
        feedback: args.feedback,
        sourcePath: args.sourcePath,
        answer: args.answer,
      })
      const problem = result.problem
      const levelLine = result.leveledUp && result.after !== null
        ? `\n升级！Lv.${result.before.level}「${result.before.title}」→ Lv.${result.after.level}「${result.after.title}」。`
        : ''
      const hintLine = problem.hintCount > 0
        ? `本题索要提示 ${problem.hintCount} 次，经验系数 ×${result.multiplier.toFixed(2)}。`
        : '本题未索要提示，全额结算。'
      const rating = store.ratings().find(item => item.id === problem.category)
      const ratingLine = rating === undefined
        ? ''
        : `本题方向「${problem.categoryLabel}」当前 ${rating.stars}★（升星进度 ${Math.round(rating.progress * 100)}%${rating.failed > 0 ? `，失败 ${rating.failed} 次` : ''}）。`
      return [
        `评分完成：「${problem.title}」${result.score} 分，状态 ${problem.status === 'solved' ? '已解出' : '未通过（可重交）'}。`,
        `本次经验 +${result.delta} XP（满分 ${problem.worth}，按分数与提示折算后应得 ${result.xp}，已发放 ${problem.xpAwarded - result.delta}，补差额 ${result.delta}）。`,
        hintLine,
        result.after !== null ? `当前 Lv.${result.after.level}「${result.after.title}」｜ 经验 ${result.after.xp}（本级 ${result.after.into}/${result.after.need}）${levelLine}` : '',
        ratingLine,
        result.problem.status === 'solved'
          ? '这题已收进解题记录。下一步按各方向的星级继续；一个方向的高分或失手只影响这个方向。'
          : '讲评后可以让学生修改重交；同一题重复提交只补差额经验。',
      ].filter(line => line !== '').join('\n')
    }

    case 'save_config': {
      const patch = args.config ?? {}
      if (patch === null || typeof patch !== 'object' || Object.keys(patch).length === 0) {
        throw new Error(`save_config 需要 config；可用键见 get_profile 的 configKeys（${CONFIG_KEYS.length} 个，含 tc_<语言id>）。`)
      }
      const saved = await store.saveConfig(patch)
      const entries = Object.keys(patch).map(key => `${key}=${String(saved[key] ?? '')}`).join('；')
      return `配置已保存：${entries}\n建议再 check_env 复验，然后继续出题。`
    }

    case 'launch': {
      const app = String(args.app ?? '')
      const config = store.state.config
      /** Start one configured VMware guest, preferring vmrun and falling back to the GUI. */
      const startGuest = async (guest) => {
        const launcher = await vmwareLauncher(config)
        if (!launcher.ok) throw new Error(launcher.message)
        const exe = launcher.exe
        const account = guest.user || '(未配置)'
        const label = guest.label
        const vmx = guest.vmx
        if (path.basename(exe).toLowerCase().startsWith('vmrun') && vmx) {
          const started = await runCaptured(exe, ['-T', 'ws', 'start', vmx, 'nogui'], 30000)
          if (started.code === 0) {
            return `已通过 vmrun 启动 ${label}（${vmx}）。\n虚拟机账号 ${account}。`
          }
          // vmrun needs the VMware authorization service; fall back to the GUI
          // so a stopped service does not leave the learner with nothing.
          const gui = await findExecutable(config.vmwarePath, ['vmplayer.exe', 'vmware.exe'])
          if (gui.ok) {
            const opened = await launchDetached(gui.exe, [vmx], path.dirname(gui.exe))
            if (opened.started) {
              const reason = (started.err || started.out || '').split('\n')[0] || `退出码 ${String(started.code)}`
              return `vmrun 未能启动（${reason}），已改用 VMware 界面打开 ${label}。\n若长期失败，请在服务里启动 VMware 的 VMAuthdService。虚拟机账号 ${account}。`
            }
          }
          throw new Error(`无法启动 ${label}：vmrun 报错「${(started.err || started.out || '未知错误').split('\n')[0]}」。请确认 VMware 的 VMAuthdService 正在运行，或手动打开 ${vmx}（账号 ${account}）。`)
        }
        const gui = await findExecutable(config.vmwarePath, ['vmplayer.exe', 'vmware.exe'])
        const target = gui.ok ? gui.exe : exe
        const launchArgs = vmx ? [vmx] : []
        const started = await launchDetached(target, launchArgs, path.dirname(target))
        if (!started.started) throw new Error(started.message)
        return `${started.message}\n${vmx ? `已在 VMware 中打开 ${label}` : `请在 VMware 里打开 ${label} 虚拟机`}，账号 ${account}。`
      }
      if (app === 'vmware') {
        const label = config.vmName || (config.vmwareVmx ? path.basename(config.vmwareVmx) : '虚拟机')
        return await startGuest({ label, vmx: config.vmwareVmx, user: config.vmUser, pass: config.vmPass })
      }
      if (app === 'kali') {
        const label = config.kaliName || (config.kaliVmx ? path.basename(config.kaliVmx) : 'kali')
        const message = await startGuest({ label, vmx: config.kaliVmx, user: config.kaliUser, pass: config.kaliPass })
        return `${message}\nKali 里用 NASM 编译汇编题：nasm -f elf64 -o app.o main.asm && ld -o app app.o`
      }
      if (app === 'emulator') {
        const found = await findExecutableDeep(config.emulatorPath, ['dnplayer.exe', 'ldconsole.exe', 'MEmu.exe', 'MuMuPlayer.exe', 'HD-Player.exe'])
        if (!found.ok) throw new Error(found.message)
        const started = await launchDetached(found.exe, [], path.dirname(found.exe))
        if (!started.started) throw new Error(started.message)
        return started.message
      }
      if (app === 'adb') {
        const adb = String(config.adbPath ?? '').trim() === '' ? 'adb' : config.adbPath
        const result = await adbDevices(adb)
        return result.message
      }
      throw new Error('launch 需要 app=vmware|kali|emulator|adb。')
    }

    default:
      logger?.warn?.(`reverse-master: unknown action ${action}`)
      throw new Error(`未知动作 ${action}。${ACTION_HELP}`)
  }
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

/** Build the Host RPC handler over the arena store. */
function rpcHandler(store, logger) {
  return async (endpoint, payload) => {
    const body = payload !== null && typeof payload === 'object' ? payload : {}
    switch (endpoint) {
      case 'state':
        return { ok: true, value: store.snapshot() }

      case 'init': {
        try {
          const profile = await store.initProfile(body.name ?? '')
          return { ok: true, value: { profile, state: store.snapshot() } }
        } catch (error) {
          return { ok: false, error: { code: 'reverse-master/init-failed', message: errorMessage(error), details: {} } }
        }
      }

      case 'config': {
        try {
          const config = await store.saveConfig(body.config ?? {})
          return { ok: true, value: { config, state: store.snapshot() } }
        } catch (error) {
          return { ok: false, error: { code: 'reverse-master/config-failed', message: errorMessage(error), details: {} } }
        }
      }

      case 'env': {
        try {
          return { ok: true, value: await store.probeEnvironment() }
        } catch (error) {
          return { ok: false, error: { code: 'reverse-master/env-failed', message: errorMessage(error), details: {} } }
        }
      }

      case 'launch': {
        try {
          const message = await runAction(store, { action: 'launch', app: body.app }, logger)
          return { ok: true, value: { message } }
        } catch (error) {
          return { ok: false, error: { code: 'reverse-master/launch-failed', message: errorMessage(error), details: {} } }
        }
      }

      case 'reveal': {
        const target = typeof body.path === 'string' && body.path.trim() !== '' ? body.path : store.dirs.sampleDir
        const opened = await launchDetached('explorer.exe', [path.resolve(target)])
        if (!opened.started) {
          return { ok: false, error: { code: 'reverse-master/reveal-failed', message: opened.message, details: {} } }
        }
        return { ok: true, value: { message: opened.message } }
      }

      case 'reset': {
        if (body.confirm !== true) {
          return { ok: false, error: { code: 'reverse-master/confirm', message: '重置需要 confirm=true。', details: {} } }
        }
        try {
          const result = await store.reset()
          return { ok: true, value: { backup: result.backup, state: store.snapshot() } }
        } catch (error) {
          return { ok: false, error: { code: 'reverse-master/reset-failed', message: errorMessage(error), details: {} } }
        }
      }

      case 'log': {
        const message = typeof body.message === 'string' ? body.message : JSON.stringify(body)
        await diagnose(store, `[client] ${message.slice(0, 4000)}`)
        return { ok: true, value: { logged: true } }
      }

      default:
        return { ok: false, error: { code: 'reverse-master/not-found', message: `未知接口 ${endpoint}`, details: {} } }
    }
  }
}

/** Read a bounded JSON request body from a node:http request. */
function readRequestBody(request, limitBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > limitBytes) {
        reject(new Error('请求体过大'))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

/** Append one line to the arena diagnostic log, never throwing. */
async function diagnose(store, line) {
  try {
    await fs.appendFile(path.join(store.dataRoot, 'diagnostics.log'), `${new Date().toISOString()} ${line}\n`)
  } catch { /* diagnostics must never break activation */ }
}

/**
 * Activate the arena: load state, register the agent tool, the prompt section
 * and the browser RPC channel.
 * @param {import('@deepseek-ai/cordis').Context} ctx - host plugin context.
 * @param {object} [config] - row configuration (`dataRoot`, `config`).
 * @returns {Promise<void>} when the arena is ready.
 */
export async function apply(ctx, config) {
  const logger = ctx.logger ?? console
  const store = new ArenaStore({
    dataRoot: config?.dataRoot,
    config: config?.config,
  })
  await store.load()
  logger.info?.(`reverse-master: state at ${store.stateFile}`)

  ctx.effect(() => {
    const dispose = ctx.tools.register(toolDefinition(store, logger))
    return () => {
      if (typeof dispose === 'function') dispose()
    }
  }, 'reverse-master: agent tool')

  ctx.inject(['systemPrompt'], (promptCtx) => {
    promptCtx.effect(() => promptCtx.systemPrompt.section({
      name: 'reverse-master',
      order: 521,
      interpolate: false,
      text: [
        '## 逆向练习场',
        '本部署安装了「逆向练习场」插件：侧栏「逆向练习」页面展示学习者档案、等级称号、经验曲线、题目与解题记录、程序库与工具链配置，数据由 reverse_master 工具维护。',
        '当用户想练逆向、破解、恶意代码分析、漏洞挖掘、APK 逆向或破解时：先调用 reverse_master action=get_profile 读取档案、各方向当前星级与解题记录，再按工具描述出题——各方向独立评级，按目标方向的星级出题，真实写出并编译程序、登记程序与题目、按提示降权、真实审计后再评分。',
        '用户指定方向或难度时，用 action=get_profile category=<方向> difficulty=<1-5> 记录一次性偏好（用户说恢复自动则 clearPreference=true）；经验只能由 reverse_master 的 grade 发放，绝不在正文里自行编造经验、等级或升级；难度按方向平滑上涨，不要一次跳多档。',
        '恶意样本必须编译到配置的信任区目录；二进制漏洞挖掘题在 VMware 的 pwn-vm 虚拟机内进行；宿主没有的编译器（如 NASM 汇编）在 Kali 虚拟机内使用，用 launch app=kali 启动；缺工具链时先问用户要路径再用 save_config 保存。',
      ].join('\n'),
    }), 'reverse-master: prompt section')
  })

  // Own the browser transport instead of borrowing Connection's generic
  // channel registry: the page posts a client-request envelope to
  // `/reverse-master/<endpoint>` and receives a server-response envelope,
  // the same wire shape `ctx.connection.rpc.call()` produces.
  ctx.inject(['connection', 'webServer'], (webCtx) => {
    const handler = rpcHandler(store, logger)
    const route = {
      kind: 'prefix',
      path: CHANNEL,
      handler: async (request, response) => {
        const admission = webCtx.connection.admit(request)
        if ('rejection' in admission) {
          response.writeHead(admission.rejection)
          response.end(admission.rejection === 401 ? 'unauthorized' : 'forbidden')
          return
        }
        if (request.method !== 'POST') {
          response.writeHead(404)
          response.end('not found')
          return
        }
        let message
        try {
          message = JSON.parse(await readRequestBody(request))
        } catch (error) {
          response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' })
          response.end(`bad request: ${errorMessage(error)}`)
          return
        }
        const rpcId = typeof message?.rpcId === 'string' ? message.rpcId : 'invalid-request'
        const endpoint = typeof message?.method === 'string' ? message.method : ''
        let result
        try {
          result = await handler(endpoint, message?.payload ?? {}, request, admission.peer)
        } catch (error) {
          result = { ok: false, error: { code: 'reverse-master/internal', message: errorMessage(error), details: {} } }
        }
        const body = JSON.stringify({ type: 'server-response', rpcId, result })
        response.writeHead(200, {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        })
        response.end(body)
      },
    }
    webCtx.effect(() => {
      const dispose = webCtx.webServer.register(route)
      void diagnose(store, `route registered: ${CHANNEL}`)
      return dispose
    }, 'reverse-master: browser RPC channel')
  })
}

/** Re-exported for the page's static lists (kept out of the client bundle). */
export { CATEGORIES, DIFFICULTIES, LANGUAGES, categoryLabel, languageById }

/** Exported for host-side tests; the agent tool is the normal entry point. */
export { runAction }
