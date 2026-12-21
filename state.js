/**
 * Durable state for the reverse-practice arena.
 *
 * One JSON document under the DSH home keeps the learner profile, lifetime
 * experience, the ledger, the generated programs, the questions derived from
 * them, every hint request and every graded attempt, plus the toolchain
 * configuration. Writes are serialized and published atomically, and every
 * consumer (agent tool, browser page) goes through the same methods, so the AI
 * and the panel can never disagree about the learner's level or records.
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {
  BASE_PROBLEM_XP, CATEGORIES, CURVE_DEFAULTS, DIFFICULTIES, EXTRA_TOOLS, LANGUAGES, LEVEL_RULE, MAX_LEVEL, MIN_LEVEL,
  STATE_VERSION, awardedXp, categoryById, categoryLabel, categoryRatings, difficultyByStars,
  hintMultiplier, languageById, levelAt, levelLadder, levelNeed, problemWorth, titleOf,
} from './catalog.js'

/** Bounds that keep the document small and the page responsive. */
const PROBLEM_LIMIT = 400
const PROGRAM_LIMIT = 200
const HISTORY_LIMIT = 400
const LEDGER_LIMIT = 400
const SNAPSHOT_HISTORY = 60

/** Resolve the DSH home directory the same way the harness does. */
function dshHome() {
  const configured = process.env.DSH_HOME
  if (typeof configured === 'string' && configured.trim() !== '') return configured.trim()
  return path.join(os.homedir(), '.dsh')
}

/** @returns {string} default data directory. */
export function defaultDataRoot() {
  return path.join(dshHome(), 'reverse-master')
}

/** Default toolchain/placement configuration, matched to this machine. */
export const CONFIG_DEFAULTS = {
  // Placement directories.
  trustDir: '',
  sampleDir: '',
  workDir: '',
  // Virtual machine used by binary-exploitation tasks. Every machine-specific
  // path and credential starts empty: users configure their own from the page.
  vmwarePath: '',
  vmwareVmx: '',
  vmName: 'pwn-vm',
  vmUser: '',
  vmPass: '',
  gdbPath: '',
  // Kali guest that owns toolchains the host does not have (currently NASM).
  kaliVmx: '',
  kaliName: 'kali',
  kaliUser: '',
  kaliPass: '',
  // Android.
  emulatorPath: '',
  adbPath: '',
  apktoolPath: '',
  jadxPath: '',
  fridaPath: '',
  // Reversing tools.
  idaPath: '',
  ghidraPath: '',
  x64dbgPath: '',
  radare2Path: '',
  binwalkPath: '',
  pythonPath: '',
  // Experience rules.
  defaultDifficulty: '2',
  baseProblemXp: String(BASE_PROBLEM_XP),
  baseLevelXp: String(LEVEL_RULE.baseLevelXp),
  growth: String(LEVEL_RULE.growth),
  hintDecay: '0.78',
  hintFloor: '0.15',
  // Per-direction difficulty curve.
  promoteNeed: String(CURVE_DEFAULTS.promoteNeed),
  demoteNeed: String(CURVE_DEFAULTS.demoteNeed),
}

/** One configurable toolchain path per supported language (`tc_<language id>`). */
export function toolchainKey(languageId) {
  return `tc_${languageId}`
}

/** Every config key the store accepts, including per-language toolchain keys. */
export const CONFIG_KEYS = [
  ...Object.keys(CONFIG_DEFAULTS),
  ...LANGUAGES.map(item => toolchainKey(item.id)),
]

const NUMBER_KEYS = new Set(['defaultDifficulty', 'baseProblemXp', 'baseLevelXp', 'growth', 'hintDecay', 'hintFloor', 'promoteNeed', 'demoteNeed'])

/**
 * Configuration form description for the browser page. The page renders these
 * groups verbatim, so adding a field here is enough to make it editable.
 */
export const CONFIG_SECTIONS = [
  {
    id: 'dirs',
    title: '目录与信任区',
    description: '题目程序的落盘位置、学生提交源码的位置，以及恶意样本唯一允许存放的信任区。',
    titleEn: 'Folders and trust',
    descriptionEn: 'Where problem programs land, where source submissions live, and the only folder malware samples may be compiled into.',
    fields: [
      { key: 'trustDir', label: '恶意样本信任区', kind: 'path', hint: '恶意代码分析题的样本编译后只放在这里，禁止在宿主机执行。留空则恶意题无法登记。', labelEn: 'Malware trust folder', hintEn: 'Malware-analysis samples compile only here and never run on the host. Leave it blank and malware problems cannot be registered.' },
      { key: 'sampleDir', label: '题目程序目录', kind: 'path', hint: 'AI 生成的程序、APK、源码默认输出到这里；留空则用数据目录下的 samples。', labelEn: 'Problem program folder', hintEn: 'Generated programs, APKs and sources land here by default; blank uses samples/ under the data folder.' },
      { key: 'workDir', label: '源码提交目录', kind: 'path', hint: '学生提交源码的根目录；留空则用数据目录下的 workspace。', labelEn: 'Source submission folder', hintEn: 'Root folder for source submissions; blank uses workspace/ under the data folder.' },
    ],
  },
  {
    id: 'vm',
    title: '虚拟机（漏洞挖掘 / 汇编）',
    description: 'pwn 类题目只在 pwn-vm 内运行与调试；主机没有的编译工具链（如 NASM）在 Kali 虚拟机内使用。',
    titleEn: 'Virtual machines (pwn / assembly)',
    descriptionEn: 'pwn problems run and get debugged only inside pwn-vm; toolchains the host lacks (such as NASM) are used inside the Kali guest.',
    fields: [
      { key: 'vmwarePath', label: 'VMware 目录', kind: 'path', hint: 'VMware Workstation/Player 安装目录，用于启动虚拟机与 vmrun。', labelEn: 'VMware folder', hintEn: 'VMware Workstation/Player install folder, used to start the VM and vmrun.' },
      { key: 'vmwareVmx', label: 'pwn 虚拟机 .vmx', kind: 'path', hint: '漏洞挖掘题使用的虚拟机配置文件。', labelEn: 'pwn VM .vmx', hintEn: 'Virtual-machine configuration used by binary-exploitation problems.' },
      { key: 'vmName', label: 'pwn 虚拟机名称', kind: 'text', hint: '仅用于展示。', labelEn: 'pwn VM name', hintEn: 'Display only.' },
      { key: 'vmUser', label: 'pwn 虚拟机账号', kind: 'text', labelEn: 'pwn VM account' },
      { key: 'vmPass', label: 'pwn 虚拟机密码', kind: 'secret', labelEn: 'pwn VM password' },
      { key: 'gdbPath', label: 'gdb / pwndbg 路径', kind: 'path', hint: '虚拟机内的 gdb 路径；留空则使用虚拟机自带。', labelEn: 'gdb / pwndbg path', hintEn: 'gdb path inside the guest; blank uses the guest default.' },
      { key: 'kaliVmx', label: 'Kali 虚拟机 .vmx', kind: 'path', hint: '宿主没有的编译工具链（NASM 汇编）在这里编译运行。', labelEn: 'Kali .vmx', hintEn: 'Toolchains the host lacks (NASM assembly) build and run here.' },
      { key: 'kaliName', label: 'Kali 虚拟机名称', kind: 'text', labelEn: 'Kali VM name' },
      { key: 'kaliUser', label: 'Kali 账号', kind: 'text', labelEn: 'Kali account' },
      { key: 'kaliPass', label: 'Kali 密码', kind: 'secret', labelEn: 'Kali password' },
    ],
  },
  {
    id: 'android',
    title: '安卓（APK 逆向与破解）',
    titleEn: 'Android (APK reversing and cracking)',
    fields: [
      { key: 'emulatorPath', label: '模拟器目录', kind: 'path', labelEn: 'Emulator folder' },
      { key: 'adbPath', label: 'adb', kind: 'path', hint: '留空则在 PATH 中查找。', labelEn: 'adb', hintEn: 'Blank probes PATH.' },
      { key: 'apktoolPath', label: 'apktool', kind: 'path', labelEn: 'apktool' },
      { key: 'jadxPath', label: 'jadx', kind: 'path', labelEn: 'jadx' },
      { key: 'fridaPath', label: 'frida', kind: 'path', labelEn: 'frida' },
    ],
  },
  {
    id: 'tools',
    title: '逆向工具',
    titleEn: 'Reversing tools',
    fields: [
      { key: 'idaPath', label: 'IDA Pro', kind: 'path', labelEn: 'IDA Pro' },
      { key: 'ghidraPath', label: 'Ghidra', kind: 'path', labelEn: 'Ghidra' },
      { key: 'x64dbgPath', label: 'x64dbg', kind: 'path', labelEn: 'x64dbg' },
      { key: 'radare2Path', label: 'radare2', kind: 'path', labelEn: 'radare2' },
      { key: 'binwalkPath', label: 'binwalk', kind: 'path', labelEn: 'binwalk' },
      { key: 'pythonPath', label: 'Python（pwntools）', kind: 'path', hint: '留空则在 PATH 中查找。', labelEn: 'Python (pwntools)', hintEn: 'Blank probes PATH.' },
    ],
  },
  {
    id: 'curve',
    title: '难度曲线（按方向独立）',
    description: '每个方向单独维护当前星级：在某一档连续拿到高分才升一星，连续失败会降一星；CTF 强不代表 pwn 也强，AI 出题按各自方向的星级定档。',
    titleEn: 'Difficulty curve (per direction)',
    descriptionEn: 'Each direction keeps its own star level: repeated high scores promote one star, repeated failures demote one. Strength in CTF never inflates pwn, and the AI picks each problem from its own direction\'s rating.',
    fields: [
      { key: 'promoteNeed', label: '升一星所需达标解题数', kind: 'number', min: 1, max: 6, step: 0.5, hint: '分数越高越算数：90 分以上记 1 次，80-89 记 0.82 次，70-79 记 0.6 次，60-69 记 0.35 次；默认 2 次。', labelEn: 'Good solves per star', hintEn: 'Higher scores count more: 90+ counts 1, 80-89 counts 0.82, 70-79 counts 0.6, 60-69 counts 0.35. Default 2.' },
      { key: 'demoteNeed', label: '降一星所需失败次数', kind: 'number', min: 1, max: 6, step: 0.5, hint: '当前星级下失败（或低分通过）累计到该值才降一星，避免一次失手就掉档；默认 2 次。', labelEn: 'Failures per lost star', hintEn: 'Failures (and low passes) at the current tier must accumulate to this value before a star is lost. Default 2.' },
    ],
  },
  {
    id: 'rules',
    title: '经验与等级规则',
    titleEn: 'Experience and level rules',
    fields: [
      { key: 'defaultDifficulty', label: '各方向起始星级', kind: 'number', min: 1, max: 5, hint: '每个方向评级的起点，也是还没有解题记录时的出题难度。', labelEn: 'Starting stars per direction', hintEn: 'Where every direction\'s rating starts, and the tier used before any solve record exists.' },
      { key: 'baseProblemXp', label: '基础经验（1★）', kind: 'number', min: 1, max: 1000, hint: '其余难度按 2.5 / 5 / 9 / 15 倍上涨。', labelEn: 'Base experience (1★)', hintEn: 'Higher tiers pay 2.5 / 5 / 9 / 15 times.' },
      { key: 'baseLevelXp', label: '1 级所需经验', kind: 'number', min: 1, max: 100000, labelEn: 'XP for level 1' },
      { key: 'growth', label: '每级增长比例', kind: 'number', min: 1.01, max: 3, step: 0.01, hint: '升级需求 = 基础 × 比例^(等级-1)；等级范围为 Lv.1 至 Lv.999，满级后经验仍会累计。', labelEn: 'Growth per level', hintEn: 'Requirement = base × ratio^(level-1). Levels span Lv.1 to Lv.999; lifetime experience still accumulates at the cap.' },
      { key: 'hintDecay', label: '每次提示经验系数', kind: 'number', min: 0.1, max: 0.99, step: 0.01, labelEn: 'Hint factor per hint' },
      { key: 'hintFloor', label: '提示后经验下限', kind: 'number', min: 0.01, max: 1, step: 0.01, labelEn: 'Hinted reward floor' },
    ],
  },
]

function now() {
  return new Date().toISOString()
}

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

function clampScore(value) {
  const score = Number(value)
  if (!Number.isFinite(score)) return 0
  return Math.max(0, Math.min(100, Math.round(score)))
}

function clampStars(value) {
  const stars = Math.round(Number(value) || 0)
  return Math.max(1, Math.min(5, stars || 1))
}

function mean(values) {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

/** Is `child` the same path as, or inside, `parent`? */
function isInside(parent, child) {
  if (typeof parent !== 'string' || parent.trim() === '') return false
  if (typeof child !== 'string' || child.trim() === '') return false
  const base = path.resolve(parent).toLowerCase()
  const target = path.resolve(child).toLowerCase()
  if (base === target) return true
  return target.startsWith(base.endsWith(path.sep) ? base : `${base}${path.sep}`)
}

/** Read a configured path's state without throwing on a missing one. */
export async function inspectPath(candidate) {
  if (typeof candidate !== 'string' || candidate.trim() === '') {
    return { configured: false, exists: false, resolved: '', kind: 'unset' }
  }
  const resolved = path.resolve(candidate.trim())
  try {
    const stat = await fs.stat(resolved)
    return { configured: true, exists: true, resolved, kind: stat.isDirectory() ? 'directory' : 'file' }
  } catch {
    return { configured: true, exists: false, resolved, kind: 'missing' }
  }
}

/** Executable names a probe may resolve to on this platform. */
function executableNames(name) {
  if (process.platform !== 'win32') return [name]
  return [`${name}.exe`, `${name}.cmd`, `${name}.bat`, `${name}.com`, name]
}

/**
 * Index every executable name visible on PATH once, so probing dozens of
 * languages does not stat thousands of paths.
 * @returns {Promise<Map<string, string>>} lower-case basename → full path.
 */
async function buildPathIndex() {
  const index = new Map()
  const dirs = String(process.env.PATH ?? '').split(path.delimiter).filter(entry => entry.trim() !== '')
  for (const dir of dirs) {
    let entries
    try {
      entries = await fs.readdir(dir)
    } catch {
      continue
    }
    for (const entry of entries) {
      const key = entry.toLowerCase().replace(/\.(exe|cmd|bat|com|ps1)$/, '')
      if (!index.has(key)) index.set(key, path.join(dir, entry))
    }
  }
  return index
}

/** Find the first configured executable among candidates under a root. */
export async function findExecutable(root, names) {
  const inspected = await inspectPath(root)
  if (!inspected.exists) {
    return { ok: false, message: `路径不存在：${inspected.resolved || '(未配置)'}。请把安装目录或可执行文件路径配置到工具链里。` }
  }
  if (inspected.kind === 'file') return { ok: true, exe: inspected.resolved }
  for (const candidate of names) {
    for (const name of executableNames(candidate)) {
      const full = path.join(inspected.resolved, name)
      try {
        await fs.access(full)
        return { ok: true, exe: full }
      } catch { /* try next */ }
    }
  }
  return { ok: false, message: `目录 ${inspected.resolved} 下找不到 ${names.join(' / ')}。` }
}

/**
 * Find an executable under a root, then in its first `depth` directory levels.
 * Emulators and IDE bundles nest the launcher one or two folders down, so a
 * flat lookup is not enough for a user-configured install directory.
 * @param {string} root - configured directory or executable.
 * @param {string[]} names - executable basenames to look for.
 * @param {number} [depth] - directory levels below the root.
 * @returns {Promise<{ok: boolean, exe?: string, message?: string}>} lookup result.
 */
export async function findExecutableDeep(root, names, depth = 2) {
  const direct = await findExecutable(root, names)
  if (direct.ok) return direct
  const inspected = await inspectPath(root)
  if (!inspected.exists || inspected.kind !== 'directory') return direct
  const wanted = new Set(names.map(entry => entry.toLowerCase()))
  const queue = [{ dir: inspected.resolved, level: 0 }]
  while (queue.length > 0) {
    const { dir, level } = queue.shift()
    if (level >= depth) continue
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        queue.push({ dir: full, level: level + 1 })
        continue
      }
      if (wanted.has(entry.name.toLowerCase())) return { ok: true, exe: full }
    }
  }
  return direct
}

function emptyState(overrides) {
  const config = { ...CONFIG_DEFAULTS, ...(overrides ?? {}) }
  for (const key of Object.keys(config)) {
    if (config[key] === undefined || config[key] === null) delete config[key]
  }
  return {
    version: STATE_VERSION,
    profile: null,
    config,
    // A one-shot target the learner asked for: which direction and/or which
    // star level the next problem should use. Cleared when that problem is
    // registered, so the automatic curve resumes afterwards.
    preference: null,
    programs: [],
    problems: [],
    history: [],
    ledger: [],
    stats: { createdAt: now(), lastActiveAt: now(), activations: 0 },
  }
}

/** Normalize a document read from disk, tolerating older or partial files. */
function normalize(raw, overrides) {
  const base = emptyState(overrides)
  if (raw === null || typeof raw !== 'object') return base
  const state = {
    ...base,
    ...raw,
    version: STATE_VERSION,
    config: { ...base.config, ...(raw.config ?? {}) },
    programs: Array.isArray(raw.programs) ? raw.programs.slice(0, PROGRAM_LIMIT) : [],
    problems: Array.isArray(raw.problems) ? raw.problems.slice(0, PROBLEM_LIMIT) : [],
    history: Array.isArray(raw.history) ? raw.history.slice(0, HISTORY_LIMIT) : [],
    ledger: Array.isArray(raw.ledger) ? raw.ledger.slice(-LEDGER_LIMIT) : [],
    stats: { ...base.stats, ...(raw.stats ?? {}) },
  }
  if (state.profile !== null && typeof state.profile === 'object') {
    state.profile = {
      name: typeof state.profile.name === 'string' && state.profile.name.trim() !== '' ? state.profile.name : '逆向新手',
      createdAt: typeof state.profile.createdAt === 'string' ? state.profile.createdAt : now(),
      xp: Math.max(0, Math.round(Number(state.profile.xp) || 0)),
      hintTotal: Math.max(0, Math.round(Number(state.profile.hintTotal) || 0)),
    }
  } else {
    state.profile = null
  }
  const preference = state.preference
  if (preference !== null && typeof preference === 'object') {
    const category = typeof preference.category === 'string' && categoryById(preference.category) !== undefined ? preference.category : ''
    const stars = Math.round(Number(preference.difficulty) || 0)
    const difficulty = stars >= 1 && stars <= 5 ? stars : 0
    state.preference = category !== '' || difficulty > 0
      ? { category, difficulty, setAt: typeof preference.setAt === 'string' ? preference.setAt : now() }
      : null
  } else {
    state.preference = null
  }
  for (const key of Object.keys(state.config)) {
    if (NUMBER_KEYS.has(key)) state.config[key] = String(state.config[key])
    else if (typeof state.config[key] !== 'string') state.config[key] = String(state.config[key] ?? '')
  }
  return state
}

/** The arena store. One instance per plugin activation. */
export class ArenaStore {
  /**
   * @param {{dataRoot?: string, config?: object}} [options] - data directory and config defaults.
   */
  constructor(options = {}) {
    this.dataRoot = typeof options.dataRoot === 'string' && options.dataRoot.trim() !== '' ? options.dataRoot : defaultDataRoot()
    this.stateFile = path.join(this.dataRoot, 'state.json')
    this.overrides = { ...(options.config ?? {}) }
    this.state = emptyState(this.overrides)
    this.loaded = false
    this.writeChain = Promise.resolve()
    this.pathIndexCache = { at: 0, value: new Map() }
  }

  /** Create the data directory and load the document. */
  async load() {
    await fs.mkdir(this.dataRoot, { recursive: true })
    try {
      const text = await fs.readFile(this.stateFile, 'utf8')
      this.state = normalize(JSON.parse(text), this.overrides)
    } catch (error) {
      if (error && error.code !== 'ENOENT') {
        // Keep a malformed document beside the fresh one instead of deleting it.
        try {
          await fs.copyFile(this.stateFile, `${this.stateFile}.corrupt-${Date.now()}`)
        } catch { /* best effort */ }
      }
      this.state = emptyState(this.overrides)
    }
    this.loaded = true
    this.state.stats.activations = Math.max(0, Number(this.state.stats.activations) || 0) + 1
    this.state.stats.lastActiveAt = now()
    // The arena always owns a place to write generated programs and one for the
    // learner's submissions, so the first problem never fails on a missing folder.
    for (const directory of [this.dirs.sampleDir, this.dirs.workDir]) {
      try {
        await fs.mkdir(directory, { recursive: true })
      } catch { /* a read-only location still reports through check_env */ }
    }
    await this.save()
    return this
  }

  /** Persist atomically, serialized against other writes. */
  save() {
    const payload = `${JSON.stringify(this.state, null, 2)}\n`
    const tmp = `${this.stateFile}.tmp-${process.pid}-${Date.now()}`
    const write = async () => {
      await fs.mkdir(this.dataRoot, { recursive: true })
      await fs.writeFile(tmp, payload, 'utf8')
      await fs.rename(tmp, this.stateFile)
    }
    this.writeChain = this.writeChain.then(write, write)
    return this.writeChain
  }

  touch() {
    this.state.stats.lastActiveAt = now()
  }

  /** Resolved directories, falling back under the data root. */
  get dirs() {
    const resolve = (value, fallback) => (typeof value === 'string' && value.trim() !== '' ? path.resolve(value.trim()) : path.join(this.dataRoot, fallback))
    return {
      trustDir: this.state.config.trustDir?.trim() ? path.resolve(this.state.config.trustDir.trim()) : '',
      sampleDir: resolve(this.state.config.sampleDir, 'samples'),
      workDir: resolve(this.state.config.workDir, 'workspace'),
    }
  }

  /** Experience rule in numeric form, read from config so the page can tune it. */
  rule() {
    const number = (key, fallback) => {
      const value = Number(this.state.config[key])
      return Number.isFinite(value) ? value : fallback
    }
    return {
      baseProblemXp: Math.max(1, Math.round(number('baseProblemXp', BASE_PROBLEM_XP))),
      baseLevelXp: Math.max(1, Math.round(number('baseLevelXp', LEVEL_RULE.baseLevelXp))),
      growth: Math.min(3, Math.max(1.01, number('growth', LEVEL_RULE.growth))),
      hintDecay: Math.min(0.99, Math.max(0.1, number('hintDecay', 0.78))),
      hintFloor: Math.min(1, Math.max(0.01, number('hintFloor', 0.15))),
      defaultDifficulty: Math.max(1, Math.min(5, Math.round(number('defaultDifficulty', 2)))),
      promoteNeed: Math.min(6, Math.max(1, number('promoteNeed', CURVE_DEFAULTS.promoteNeed))),
      demoteNeed: Math.min(6, Math.max(1, number('demoteNeed', CURVE_DEFAULTS.demoteNeed))),
    }
  }

  /**
   * Current star rating of every direction, derived from the solve record.
   * @returns {Array<object>} one rating per direction, in catalog order.
   */
  ratings() {
    const rule = this.rule()
    return categoryRatings({
      problems: this.state.problems,
      defaultStars: rule.defaultDifficulty,
      promoteNeed: rule.promoteNeed,
      demoteNeed: rule.demoteNeed,
    })
  }

  /** Experience table for every difficulty tier under the current rule. */
  worthTable() {
    const rule = this.rule()
    return DIFFICULTIES.map(tier => ({ stars: tier.stars, label: tier.label, labelEn: tier.en, worth: problemWorth(tier.stars, rule.baseProblemXp) }))
  }

  /** @returns {object|null} the derived profile, or null before initialization. */
  profileView() {
    const profile = this.state.profile
    if (profile === null) return null
    const rule = this.rule()
    const level = levelAt(profile.xp, rule)
    const solved = this.state.problems.filter(problem => problem.status === 'solved')
    const solvedScores = solved.map(problem => problem.score)
    return {
      name: profile.name,
      createdAt: profile.createdAt,
      xp: profile.xp,
      hintTotal: profile.hintTotal,
      level: level.level,
      title: level.title,
      titleEn: level.titleEn,
      need: level.need,
      into: level.into,
      nextLevelAt: level.nextLevelAt,
      progress: level.progress,
      solved: solved.length,
      failed: this.state.problems.filter(problem => problem.status === 'failed').length,
      open: this.state.problems.filter(problem => problem.status !== 'solved').length,
      total: this.state.problems.length,
      avgScore: solvedScores.length > 0 ? Math.round(mean(solvedScores)) : 0,
    }
  }

  /**
   * Create the learner profile once.
   * @param {string} name - display nickname.
   * @returns {Promise<object>} derived profile.
   */
  async initProfile(name) {
    if (this.state.profile !== null) {
      throw new Error(`档案已存在（${this.state.profile.name}），无需重复初始化。`)
    }
    const trimmed = typeof name === 'string' ? name.trim().slice(0, 32) : ''
    this.state.profile = { name: trimmed === '' ? '逆向新手' : trimmed, createdAt: now(), xp: 0, hintTotal: 0 }
    this.touch()
    await this.save()
    return this.profileView()
  }

  /**
   * Record (or clear) the one-shot direction/difficulty the learner asked for.
   * `get_profile` calls this as soon as the learner names a direction or star
   * level, so the AI does not have to carry that choice between reading the
   * profile and registering the problem. Registering the matching problem
   * clears it and the automatic per-direction curve resumes.
   * @param {{category?: string, difficulty?: number, clear?: boolean}} [input] - requested target.
   * @returns {Promise<object|null>} the stored preference, or null when cleared.
   */
  async setPreference(input = {}) {
    if (this.state.profile === null) throw new Error('档案尚未创建，请先 init_profile。')
    if (input.clear === true) {
      this.state.preference = null
      this.touch()
      await this.save()
      return null
    }
    const category = typeof input.category === 'string' ? input.category.trim() : ''
    if (category !== '' && categoryById(category) === undefined) {
      throw new Error(`未知方向 ${category}；可用：${CATEGORIES.map(item => item.id).join(', ')}`)
    }
    const stars = Number(input.difficulty)
    const hasStars = Number.isInteger(stars) && stars >= 1 && stars <= 5
    if (category === '' && !hasStars) {
      throw new Error('get_profile 需要 category（方向 id）或 difficulty（1-5 星）才能记录出题目标。')
    }
    // Each call states the whole target, so "difficulty only" means "any
    // suggested direction at that tier" and "direction only" means "that
    // direction at its own rating".
    this.state.preference = {
      category: category,
      difficulty: hasStars ? stars : 0,
      setAt: now(),
    }
    this.touch()
    await this.save()
    return this.state.preference
  }

  /**
   * Register a program the AI has actually produced on disk.
   * @param {object} input - title, path, language, build/run commands, description, tags.
   * @returns {Promise<object>} the stored program.
   */
  async createProgram(input) {
    if (this.state.profile === null) throw new Error('档案尚未创建，请先 init_profile。')
    const title = String(input.title ?? '').trim()
    if (title === '') throw new Error('create_program 需要 title。')
    const targetPath = String(input.path ?? '').trim()
    if (targetPath === '') throw new Error('create_program 需要 path（程序或工程在磁盘上的真实路径）。')
    const inspected = await inspectPath(targetPath)
    if (!inspected.exists) {
      throw new Error(`程序路径不存在：${inspected.resolved}。请先真正写出并编译程序，再把它的路径登记进来。`)
    }
    const language = languageById(String(input.language ?? '')) ? String(input.language) : 'c'
    const program = {
      id: newId('prog'),
      title: title.slice(0, 120),
      path: inspected.resolved,
      kind: inspected.kind,
      language,
      languageLabel: languageById(language)?.label ?? language,
      buildCommand: String(input.buildCommand ?? '').slice(0, 500),
      runCommand: String(input.runCommand ?? '').slice(0, 500),
      description: String(input.description ?? '').slice(0, 4000),
      tags: (Array.isArray(input.tags) ? input.tags : []).slice(0, 12).map(tag => String(tag).slice(0, 40)),
      createdAt: now(),
    }
    this.state.programs.unshift(program)
    if (this.state.programs.length > PROGRAM_LIMIT) this.state.programs = this.state.programs.slice(0, PROGRAM_LIMIT)
    this.touch()
    await this.save()
    return program
  }

  /**
   * Register one question. A program may carry any number of questions.
   *
   * When the caller omits `difficulty`, the problem inherits the learner's
   * one-shot preference first and otherwise the direction's current star rating,
   * so a missing argument can never silently reset a strong direction to the
   * global default. Registering a problem in the preferred direction consumes
   * that preference.
   * @param {object} input - title, brief, category, difficulty, programId, targetPath, goals, language.
   * @returns {Promise<{problem: object, preference: object|null}>} stored problem and consumed preference.
   */
  async createProblem(input) {
    if (this.state.profile === null) throw new Error('档案尚未创建，请先 init_profile。')
    const title = String(input.title ?? '').trim()
    if (title === '') throw new Error('create_problem 需要 title。')
    const brief = String(input.brief ?? '').trim()
    if (brief === '') throw new Error('create_problem 需要 brief（题目简介，会写进解题记录）。')
    const category = String(input.category ?? '')
    if (categoryById(category) === undefined) {
      throw new Error(`未知方向 ${category || '(空)'}；可用：${CATEGORIES.map(item => item.id).join(', ')}`)
    }
    const preference = this.state.preference !== null && typeof this.state.preference === 'object' ? this.state.preference : null
    const preferenceCategory = preference !== null && typeof preference.category === 'string' ? preference.category : ''
    // The requested star level only applies to the requested direction (or to
    // any direction when the learner named no direction at all).
    const preferenceApplies = preference !== null && (preferenceCategory === '' || preferenceCategory === category)
    const preferredStars = preferenceApplies ? Math.round(Number(preference.difficulty) || 0) : 0
    const rating = this.ratings().find(item => item.id === category)
    const stars = clampStars(
      Number.isInteger(input.difficulty)
        ? input.difficulty
        : preferredStars >= 1 && preferredStars <= 5
          ? preferredStars
          : (rating?.stars ?? this.rule().defaultDifficulty),
    )
    const programId = typeof input.programId === 'string' && input.programId.trim() !== '' ? input.programId.trim() : null
    const program = programId === null ? null : this.state.programs.find(item => item.id === programId)
    if (programId !== null && program === undefined) throw new Error(`未知程序 ${programId}；请先 create_program。`)
    let targetPath = String(input.targetPath ?? '').trim()
    if (targetPath === '' && program !== null) targetPath = program.path
    const inspected = await inspectPath(targetPath)
    if (targetPath === '') {
      throw new Error('create_problem 需要 targetPath 或 programId：题目必须指向磁盘上真实存在的程序。')
    }
    if (!inspected.exists) {
      throw new Error(`题目目标不存在：${inspected.resolved}。请先把程序编译到该路径再登记题目。`)
    }
    const dirs = this.dirs
    if (category === 'malware') {
      if (dirs.trustDir === '') {
        throw new Error('恶意代码分析题需要先配置恶意样本信任区（config.trustDir）：请询问用户目录路径，再用 save_config 保存。')
      }
      if (!isInside(dirs.trustDir, inspected.resolved)) {
        throw new Error(`恶意样本必须放在信任区 ${dirs.trustDir} 内，当前为 ${inspected.resolved}。请把样本编译进信任区后重新登记。`)
      }
    }
    const worth = problemWorth(stars, this.rule().baseProblemXp)
    const definition = categoryById(category)
    const language = String(input.language ?? program?.language ?? 'c')
    const problem = {
      id: newId('prob'),
      programId,
      programTitle: program?.title ?? '',
      title: title.slice(0, 140),
      brief: brief.slice(0, 2000),
      category,
      categoryLabel: categoryLabel(category),
      difficulty: stars,
      difficultyLabel: difficultyByStars(stars).label,
      worth,
      hintCount: 0,
      hints: [],
      status: 'open',
      xpAwarded: 0,
      score: 0,
      attempts: 0,
      language: languageById(language) ? language : 'c',
      targetPath: inspected.resolved,
      goals: (Array.isArray(input.goals) ? input.goals : []).slice(0, 12).map(goal => String(goal).slice(0, 400)),
      environment: definition?.environment ?? '',
      createdAt: now(),
      solvedAt: null,
      lastSubmission: null,
    }
    this.state.problems.unshift(problem)
    if (this.state.problems.length > PROBLEM_LIMIT) this.state.problems = this.state.problems.slice(0, PROBLEM_LIMIT)
    let consumed = null
    if (preference !== null) {
      const wanted = typeof preference.category === 'string' && preference.category !== '' ? preference.category : category
      if (wanted === category) {
        consumed = { ...preference }
        this.state.preference = null
      }
    }
    this.touch()
    await this.save()
    return { problem, preference: consumed }
  }

  /**
   * Record one hint request on a problem and report what it costs.
   * @param {string} problemId - target question.
   * @param {string} [note] - what the hint covers.
   * @returns {Promise<object>} problem, multiplier and projected experience.
   */
  async requestHint(problemId, note) {
    const problem = this.state.problems.find(item => item.id === String(problemId ?? ''))
    if (problem === undefined) throw new Error(`未知题目 ${problemId}。先用 get_profile 查看题目 id，或 create_problem 登记新题。`)
    if (problem.status === 'solved') throw new Error(`题目「${problem.title}」已经解出，提示不再影响经验。`)
    problem.hintCount += 1
    problem.hints.push({ n: problem.hintCount, note: String(note ?? '').slice(0, 300), ts: now() })
    this.state.profile.hintTotal = (this.state.profile?.hintTotal ?? 0) + 1
    this.touch()
    await this.save()
    const rule = this.rule()
    return {
      problem,
      hints: problem.hintCount,
      multiplier: hintMultiplier(problem.hintCount, rule),
      projectedXp: awardedXp({ worth: problem.worth, score: 100, hints: problem.hintCount, rule }),
    }
  }

  /**
   * Grade one attempt. Only the difference between the new value and what the
   * same problem already paid is awarded, so re-submitting cannot farm experience.
   * @param {object} input - problemId, score, feedback, audit, sourcePath, answer.
   * @returns {Promise<object>} grading result with experience and level transition.
   */
  async grade(input) {
    if (this.state.profile === null) throw new Error('档案尚未创建，请先 init_profile。')
    const problem = this.state.problems.find(item => item.id === String(input.problemId ?? ''))
    if (problem === undefined) throw new Error(`未知题目 ${input.problemId}。`)
    const score = clampScore(input.score)
    const audit = String(input.audit ?? '').trim()
    if (audit === '') {
      throw new Error('grade 需要 audit：写清你如何真实验证这次提交（编译/运行/动态调试/反编译结果）。不允许凭空给分。')
    }
    const submission = {
      sourcePath: String(input.sourcePath ?? '').slice(0, 500),
      answer: String(input.answer ?? '').slice(0, 4000),
      audit: audit.slice(0, 4000),
      feedback: String(input.feedback ?? '').slice(0, 4000),
      score,
      ts: now(),
    }
    const rule = this.rule()
    const before = this.profileView()
    const xp = awardedXp({ worth: problem.worth, score, hints: problem.hintCount, rule })
    const delta = Math.max(0, xp - problem.xpAwarded)
    problem.xpAwarded += delta
    problem.score = Math.max(problem.score, score)
    problem.attempts += 1
    problem.lastSubmission = submission
    problem.status = score >= 60 || problem.status === 'solved' ? 'solved' : 'failed'
    if (problem.status === 'solved' && problem.solvedAt === null) problem.solvedAt = now()
    if (delta > 0) {
      this.state.profile.xp += delta
      this.state.ledger.push({
        ts: now(), delta, kind: 'problem',
        reason: `${problem.difficultyLabel}·${problem.categoryLabel}「${problem.title}」${score} 分${problem.hintCount > 0 ? `，${problem.hintCount} 次提示` : ''}`,
        ref: { problemId: problem.id, programId: problem.programId },
      })
      if (this.state.ledger.length > LEDGER_LIMIT) this.state.ledger = this.state.ledger.slice(-LEDGER_LIMIT)
    }
    this.state.history.unshift({
      id: newId('hist'),
      problemId: problem.id,
      title: problem.title,
      brief: problem.brief,
      category: problem.category,
      categoryLabel: problem.categoryLabel,
      categoryLabelEn: categoryById(problem.category)?.en ?? problem.categoryLabel,
      difficulty: problem.difficulty,
      worth: problem.worth,
      hints: problem.hintCount,
      score,
      xp: delta,
      solved: problem.status === 'solved',
      language: problem.language,
      programTitle: problem.programTitle,
      ts: now(),
    })
    if (this.state.history.length > HISTORY_LIMIT) this.state.history = this.state.history.slice(0, HISTORY_LIMIT)
    this.touch()
    await this.save()
    const after = this.profileView()
    return {
      problem,
      score,
      xp,
      delta,
      multiplier: hintMultiplier(problem.hintCount, rule),
      before,
      after,
      leveledUp: after !== null && before !== null && after.level > before.level,
    }
  }

  /**
   * Merge edited configuration. Only known keys are accepted; numbers are kept
   * as strings so the document round-trips exactly what the user typed.
   * @param {object} patch - subset of CONFIG_KEYS.
   * @returns {Promise<object>} the saved configuration.
   */
  async saveConfig(patch) {
    if (patch === null || typeof patch !== 'object') throw new Error('save_config 需要 config 对象。')
    let recognized = 0
    for (const [key, value] of Object.entries(patch)) {
      if (!CONFIG_KEYS.includes(key)) continue
      recognized += 1
      if (NUMBER_KEYS.has(key)) {
        const raw = typeof value === 'string' ? value.trim() : value
        // An emptied number input means "leave this rule alone", not zero.
        if (raw === '' || raw === null || raw === undefined) continue
        const number = Number(raw)
        if (!Number.isFinite(number)) throw new Error(`配置 ${key} 需要数字，收到「${String(value)}」。`)
        this.state.config[key] = String(number)
      } else {
        this.state.config[key] = String(value ?? '').slice(0, 800)
      }
    }
    if (recognized === 0) {
      throw new Error(`save_config 没有可识别的字段。可用键：${CONFIG_KEYS.slice(0, 24).join(', ')} …（另含 tc_<语言 id>）`)
    }
    this.touch()
    await this.save()
    return this.state.config
  }

  /** Delete the document after keeping a backup copy. */
  async reset() {
    const backup = `${this.stateFile}.backup-${Date.now()}`
    try {
      await fs.copyFile(this.stateFile, backup)
    } catch { /* nothing to back up */ }
    this.state = emptyState(this.overrides)
    this.touch()
    await this.save()
    return { backup }
  }

  /**
   * Probe the machine: configured toolchain paths, PATH fallbacks and the
   * placement directories, so the model can ask the user only for what is
   * genuinely missing.
   * @returns {Promise<object>} environment report.
   */
  async probeEnvironment() {
    if (Date.now() - this.pathIndexCache.at > 60_000) {
      this.pathIndexCache = { at: Date.now(), value: await buildPathIndex() }
    }
    const pathIndex = this.pathIndexCache.value
    const config = this.state.config
    const languages = []
    for (const language of LANGUAGES) {
      const key = toolchainKey(language.id)
      const configured = await inspectPath(config[key])
      let onPath = ''
      if (!configured.exists) {
        for (const probe of language.probes) {
          const found = pathIndex.get(probe.toLowerCase())
          if (found !== undefined) {
            onPath = found
            break
          }
        }
      }
      languages.push({
        id: language.id,
        label: language.label,
        labelEn: language.en ?? language.label,
        key,
        value: config[key],
        probes: language.probes,
        configured: configured.configured,
        exists: configured.exists,
        onPath,
        ready: configured.exists || onPath !== '',
        resolved: configured.exists ? configured.resolved : onPath,
        // A host-missing language that lives in a guest VM is not "missing";
        // it is compiled and run inside that VM instead.
        vm: configured.exists || onPath !== '' ? null : (language.vm ?? null),
      })
    }
    const tools = []
    for (const tool of EXTRA_TOOLS) {
      const configured = await inspectPath(config[tool.key])
      let onPath = ''
      if (!configured.exists) {
        for (const probe of tool.probes ?? []) {
          const found = pathIndex.get(probe.toLowerCase())
          if (found !== undefined) {
            onPath = found
            break
          }
        }
      }
      tools.push({
        key: tool.key,
        label: tool.label,
        value: config[tool.key],
        probes: tool.probes ?? [],
        configured: configured.configured,
        exists: configured.exists,
        resolved: configured.exists ? configured.resolved : onPath,
        onPath,
        ready: configured.exists || onPath !== '',
      })
    }
    const dirs = this.dirs
    const directoryChecks = [
      { key: 'trustDir', label: '恶意样本信任区', labelEn: 'Malware trust folder', path: dirs.trustDir, required: true, explicit: String(config.trustDir ?? '').trim() !== '' },
      { key: 'sampleDir', label: '题目程序目录', labelEn: 'Problem program folder', path: dirs.sampleDir, required: false, explicit: String(config.sampleDir ?? '').trim() !== '' },
      { key: 'workDir', label: '源码提交目录', labelEn: 'Source submission folder', path: dirs.workDir, required: false, explicit: String(config.workDir ?? '').trim() !== '' },
      { key: 'vmwarePath', label: 'VMware 目录', labelEn: 'VMware folder', path: config.vmwarePath, required: false, explicit: String(config.vmwarePath ?? '').trim() !== '' },
      { key: 'vmwareVmx', label: 'pwn 虚拟机 .vmx', labelEn: 'pwn VM .vmx', path: config.vmwareVmx, required: false, explicit: String(config.vmwareVmx ?? '').trim() !== '' },
      { key: 'kaliVmx', label: 'Kali 虚拟机 .vmx', labelEn: 'Kali .vmx', path: config.kaliVmx, required: false, explicit: String(config.kaliVmx ?? '').trim() !== '' },
      { key: 'emulatorPath', label: '安卓模拟器目录', labelEn: 'Android emulator folder', path: config.emulatorPath, required: false, explicit: String(config.emulatorPath ?? '').trim() !== '' },
    ]
    const directories = []
    for (const check of directoryChecks) {
      directories.push({
        key: check.key,
        label: check.label,
        labelEn: check.labelEn,
        required: check.required,
        explicit: check.explicit,
        ...(await inspectPath(check.path)),
      })
    }
    const guestList = [
      {
        id: 'pwn',
        launchApp: 'vmware',
        label: config.vmName || 'pwn-vm',
        role: '二进制漏洞挖掘',
        vmx: config.vmwareVmx,
        user: config.vmUser,
        pass: config.vmPass,
        ...(await inspectPath(config.vmwareVmx)),
      },
      {
        id: 'kali',
        launchApp: 'kali',
        label: config.kaliName || 'kali',
        role: '汇编（NASM）等宿主没有的工具链',
        vmx: config.kaliVmx,
        user: config.kaliUser,
        pass: config.kaliPass,
        ...(await inspectPath(config.kaliVmx)),
      },
    ]
    return {
      dataRoot: this.dataRoot,
      sampleDir: dirs.sampleDir,
      workDir: dirs.workDir,
      trustDir: dirs.trustDir,
      languages,
      tools,
      directories,
      guests: guestList,
      guest: languages.filter(item => item.vm !== null && !item.ready).map(item => ({ id: item.id, label: item.label, vm: item.vm })),
      missing: languages.filter(item => !item.ready && item.vm === null).map(item => ({ id: item.id, label: item.label, probes: item.probes })),
      readyCount: languages.filter(item => item.ready).length,
      guestCount: languages.filter(item => !item.ready && item.vm !== null).length,
    }
  }

  /**
   * Direction and star level to hand out next.
   *
   * Ratings are per direction: someone at 4★ in CTF still starts pwn at its own
   * level. The automatic pick first shores up a practised direction that fell
   * below the default tier, then consolidates a direction still sitting at the
   * default tier, then explores an untouched direction — so a strong direction
   * never drags an unpractised one upward. A learner-supplied preference
   * overrides the direction and/or the star level for exactly one problem.
   * @returns {object} recommendation with every direction's rating.
   */
  suggestion() {
    const rule = this.rule()
    const ratings = this.ratings()
    const byId = new Map(ratings.map(item => [item.id, item]))
    const preference = this.state.preference !== null && typeof this.state.preference === 'object' ? this.state.preference : null
    const preferredCategory = preference !== null && typeof preference.category === 'string' && byId.has(preference.category) ? preference.category : ''
    const preferredStars = preference === null ? 0 : Math.round(Number(preference.difficulty) || 0)
    const hasPreferredStars = preferredStars >= 1 && preferredStars <= 5
    const order = CATEGORIES.map(item => item.id)
    const compareRatings = (left, right) => (
      left.stars - right.stars
      || left.solved - right.solved
      || (left.solved > 0 && right.solved > 0 ? left.avgScore - right.avgScore : 0)
      || order.indexOf(left.id) - order.indexOf(right.id)
    )
    const practiced = ratings.filter(item => item.solved > 0 || item.failed > 0)
    const untouched = ratings.filter(item => !practiced.includes(item))
    const weakestPracticed = [...practiced].sort(compareRatings)[0]
    const settling = practiced.filter(item => item.stars === rule.defaultDifficulty).sort(compareRatings)
    // Automatic direction: shore up a genuinely weak practised direction first,
    // then consolidate one that is still at the default tier, then explore an
    // untouched direction — never let a strong direction drag others upward.
    const auto = (weakestPracticed !== undefined && weakestPracticed.stars < rule.defaultDifficulty)
      ? weakestPracticed
      : (settling[0] ?? untouched[0] ?? weakestPracticed ?? ratings[0])
    const autoHint = auto === weakestPracticed && auto.stars < rule.defaultDifficulty
      ? '该方向星级最低，优先补短板'
      : auto === settling[0]
        ? `该方向还在当前档位巩固，升星进度 ${Math.round(auto.progress * 100)}%`
        : untouched.includes(auto)
          ? '该方向还没练过，按默认档起步'
          : '各方向都练过，选星级最低的继续'
    const autoHintEn = auto === weakestPracticed && auto.stars < rule.defaultDifficulty
      ? 'lowest-rated direction first'
      : auto === settling[0]
        ? `still consolidating this tier (${Math.round(auto.progress * 100)}% to the next star)`
        : untouched.includes(auto)
          ? 'not practised yet — starting at the default tier'
          : 'every direction has history; picking the lowest rating'
    const categoryId = preferredCategory !== '' ? preferredCategory : auto.id
    const target = byId.get(categoryId) ?? auto
    const difficulty = hasPreferredStars ? preferredStars : target.stars
    const chosen = preferredCategory !== '' || hasPreferredStars
    const solvedTotal = ratings.reduce((sum, item) => sum + item.solved, 0)
    const weak = [...ratings]
      .sort((left, right) => left.stars - right.stars || left.solved - right.solved || left.avgScore - right.avgScore)
      .slice(0, 3)
      .map(item => item.id)
    const choiceParts = []
    const choicePartsEn = []
    if (preferredCategory !== '') {
      choiceParts.push(`方向【${categoryLabel(preferredCategory)}】`)
      choicePartsEn.push(`direction ${byId.get(preferredCategory)?.en ?? preferredCategory}`)
    }
    if (hasPreferredStars) {
      choiceParts.push(`难度 ${preferredStars}★`)
      choicePartsEn.push(`${preferredStars}★ difficulty`)
    }
    const reason = chosen
      ? `你指定了${choiceParts.join('、')}，这一题按你的选择出（一次性，出题后恢复自动曲线）。`
      : solvedTotal === 0
        ? `还没有解题记录，先按默认 ${rule.defaultDifficulty}★ 起步；每个方向独立评级，之后各自升星。`
        : `已解 ${solvedTotal} 题；${autoHint}。`
    const reasonEn = chosen
      ? `You asked for ${choicePartsEn.join(' and ')}; this problem follows that choice (one-shot, then the automatic curve resumes).`
      : solvedTotal === 0
        ? 'No solve record yet — starting at the default tier; every direction rates independently.'
        : `${solvedTotal} solved; ${autoHintEn}.`
    return {
      difficulty,
      category: categoryId,
      chosen,
      reason,
      reasonEn,
      categories: weak,
      byCategory: ratings.map(item => ({ ...item, recommended: item.id === categoryId })),
      preference: preference === null
        ? null
        : { category: preferredCategory, difficulty: hasPreferredStars ? preferredStars : 0 },
    }
  }

  /** @returns {object} the document the browser page renders. */
  snapshot() {
    const profile = this.profileView()
    const rule = this.rule()
    const levels = profile === null ? levelLadder(rule, 1, 8) : levelLadder(rule, Math.max(1, profile.level), 8)
    const suggestion = this.suggestion()
    const ratingById = new Map(suggestion.byCategory.map(item => [item.id, item]))
    const byCategory = CATEGORIES.map((category) => {
      const items = this.state.problems.filter(problem => problem.category === category.id)
      const solved = items.filter(problem => problem.status === 'solved')
      const rating = ratingById.get(category.id)
      return {
        id: category.id,
        label: category.label,
        labelEn: category.en,
        total: items.length,
        solved: rating?.solved ?? solved.length,
        failed: rating?.failed ?? 0,
        avgScore: rating?.avgScore ?? (solved.length > 0 ? Math.round(mean(solved.map(problem => problem.score))) : 0),
        stars: rating?.stars ?? rule.defaultDifficulty,
        progress: rating?.progress ?? 0,
        recommended: suggestion.category === category.id,
      }
    })
    const solvedProblems = this.state.problems.filter(problem => problem.status === 'solved')
    return {
      version: this.state.version,
      profile,
      levels: {
        minLevel: MIN_LEVEL,
        maxLevel: MAX_LEVEL,
        baseLevelXp: rule.baseLevelXp,
        growth: rule.growth,
        ladder: levels,
      },
      config: this.state.config,
      configSections: CONFIG_SECTIONS,
      configKeys: CONFIG_KEYS,
      toolchain: LANGUAGES.map(language => ({
        id: language.id,
        label: language.label,
        key: toolchainKey(language.id),
        value: this.state.config[toolchainKey(language.id)] ?? '',
        probes: language.probes,
        build: language.build,
        run: language.run,
        note: language.note,
      })),
      categories: CATEGORIES.map(item => ({ ...item, labelEn: item.en ?? item.label })),
      difficulties: this.worthTable(),
      rule: {
        baseProblemXp: rule.baseProblemXp,
        hintDecay: rule.hintDecay,
        hintFloor: rule.hintFloor,
        defaultDifficulty: rule.defaultDifficulty,
        promoteNeed: rule.promoteNeed,
        demoteNeed: rule.demoteNeed,
      },
      programs: this.state.programs.map(program => ({
        ...program,
        problemCount: this.state.problems.filter(problem => problem.programId === program.id).length,
      })),
      problems: this.state.problems.map(problem => ({
        id: problem.id,
        programId: problem.programId,
        programTitle: problem.programTitle,
        title: problem.title,
        brief: problem.brief,
        category: problem.category,
        categoryLabel: problem.categoryLabel,
        categoryLabelEn: categoryById(problem.category)?.en ?? problem.categoryLabel,
        difficulty: problem.difficulty,
        difficultyLabel: problem.difficultyLabel,
        difficultyLabelEn: difficultyByStars(problem.difficulty).en ?? problem.difficultyLabel,
        worth: problem.worth,
        hintCount: problem.hintCount,
        hints: problem.hints,
        status: problem.status,
        xpAwarded: problem.xpAwarded,
        score: problem.score,
        attempts: problem.attempts,
        language: problem.language,
        targetPath: problem.targetPath,
        goals: problem.goals,
        environment: problem.environment,
        createdAt: problem.createdAt,
        solvedAt: problem.solvedAt,
        lastSubmission: problem.lastSubmission,
      })),
      history: this.state.history.slice(0, SNAPSHOT_HISTORY),
      ledger: this.state.ledger.slice(-40).reverse(),
      stats: {
        total: this.state.problems.length,
        open: this.state.problems.filter(problem => problem.status !== 'solved').length,
        solved: solvedProblems.length,
        failed: this.state.problems.filter(problem => problem.status === 'failed').length,
        avgScore: solvedProblems.length > 0 ? Math.round(mean(solvedProblems.map(problem => problem.score))) : 0,
        xpFromProblems: this.state.ledger.filter(entry => entry.kind === 'problem').reduce((sum, entry) => sum + entry.delta, 0),
        xpFromBonus: this.state.ledger.filter(entry => entry.kind === 'bonus').reduce((sum, entry) => sum + entry.delta, 0),
        hints: this.state.profile?.hintTotal ?? 0,
        byCategory,
        firstSolveAt: solvedProblems.reduce((earliest, problem) => (earliest === '' || (problem.solvedAt ?? '') < earliest ? problem.solvedAt ?? '' : earliest), ''),
        lastSolveAt: solvedProblems.reduce((latest, problem) => ((problem.solvedAt ?? '') > latest ? problem.solvedAt ?? '' : latest), ''),
      },
      suggestion,
      preference: this.state.preference,
      dataRoot: this.dataRoot,
      updatedAt: now(),
    }
  }

  /**
   * Compact model-facing summary: who the learner is, where they are, what to
   * hand out next, which questions are still open and what the machine has.
   * @returns {string} multi-line report.
   */
  summaryText() {
    const view = this.snapshot()
    const lines = []
    if (view.profile === null) {
      lines.push('档案：未创建（先执行 action=init_profile，昵称由用户提供）。')
    } else {
      const profile = view.profile
      const progress = profile.nextLevelAt === null
        ? `已达最高等级 Lv.${view.levels.maxLevel}，经验仍会累计`
        : `本级 ${profile.into}/${profile.need}，距下一级 ${profile.need - profile.into}`
      lines.push(`档案：${profile.name} ｜ Lv.${profile.level}「${profile.title}」 ｜ 经验 ${profile.xp}（${progress}）`)
      lines.push(`解题：已解 ${profile.solved} 题 ｜ 待解 ${profile.open} 题（其中未通过 ${profile.failed} 题可重交）｜ 平均 ${profile.avgScore} 分 ｜ 累计提示 ${profile.hintTotal} 次`)
    }
    const worths = view.difficulties.map(item => `${item.stars}★=${item.worth}`).join(' ')
    lines.push(`经验规则：难度经验 ${worths}；每索要 1 次提示经验 ×${view.rule.hintDecay}（下限 ×${view.rule.hintFloor}）；等级需求 = ${view.levels.baseLevelXp} × ${view.levels.growth}^(等级-1)，等级范围 Lv.${view.levels.minLevel}–Lv.${view.levels.maxLevel}。`)
    const suggestion = view.suggestion
    lines.push(`出题建议：${suggestion.difficulty}★ ${categoryLabel(suggestion.category)}（${suggestion.reason}${suggestion.categories.length > 0 ? ` 薄弱方向：${suggestion.categories.map(id => categoryLabel(id)).join('、')}` : ''}）`)
    const ratingLine = suggestion.byCategory.map(item => (
      `${item.label} ${item.stars}★${item.solved > 0 ? `（升星 ${Math.round(item.progress * 100)}%，均 ${item.avgScore} 分）` : '（未练）'}`
    )).join(' ｜ ')
    lines.push(`方向星级（各自独立）：${ratingLine}`)
    lines.push(`难度曲线：每个方向升 1 星约需 ${view.rule.promoteNeed} 次达标解题（90+ 记 1 次、80-89 记 0.82 次、70-79 记 0.6 次），降 1 星约需 ${view.rule.demoteNeed} 次失败；按目标方向的星级出题，不要把某个方向的高星套到其他方向。`)
    if (view.preference !== null && typeof view.preference === 'object') {
      const prefLabel = view.preference.category ? categoryLabel(view.preference.category) : '按建议方向'
      lines.push(`学生指定（一次性）：${prefLabel}${view.preference.difficulty >= 1 ? ` ${view.preference.difficulty}★` : '（按该方向当前星级）'}；登记对应题目后自动清除，回到自动曲线。`)
    }
    const open = view.problems.filter(problem => problem.status !== 'solved').slice(0, 8)
    if (open.length > 0) {
      lines.push('待解题目（id ｜ 难度 ｜ 方向 ｜ 标题 ｜ 提示次数）：')
      for (const problem of open) {
        lines.push(`- ${problem.id} ｜ ${problem.difficulty}★ ｜ ${problem.categoryLabel} ｜ ${problem.title} ｜ ${problem.hintCount} 次提示 ｜ ${problem.targetPath}`)
      }
    }
    if (view.programs.length > 0) {
      lines.push('已登记程序（id ｜ 语言 ｜ 标题 ｜ 题目数）：')
      for (const program of view.programs.slice(0, 6)) {
        lines.push(`- ${program.id} ｜ ${program.language} ｜ ${program.title} ｜ ${program.problemCount} 题`)
      }
    }
    const recent = view.history.slice(0, 6)
    if (recent.length > 0) {
      lines.push(`最近解题记录（新→旧）：`)
      for (const entry of recent) {
        lines.push(`- ${entry.difficulty}★「${entry.title}」${entry.score} 分，提示 ${entry.hints} 次，+${entry.xp} XP，${entry.categoryLabel}${entry.solved ? '' : '（未通过）'}`)
      }
    }
    lines.push(`数据：${this.dataRoot} ｜ 程序输出 ${this.dirs.sampleDir} ｜ 源码 ${this.dirs.workDir} ｜ 恶意样本信任区 ${this.dirs.trustDir || '(未配置，恶意题无法登记)'}`)
    lines.push(`工具链：VMware=${view.config.vmwarePath || '(未配置)'} ｜ VM=${view.config.vmName || '(未配置)'}(${view.config.vmUser}/${view.config.vmPass}) ｜ VMX=${view.config.vmwareVmx || '(未配置)'} ｜ 模拟器=${view.config.emulatorPath || '(未配置)'} ｜ adb=${view.config.adbPath || '(PATH)'} ｜ IDA=${view.config.idaPath || '(未配置)'} ｜ Ghidra=${view.config.ghidraPath || '(未配置)'} ｜ x64dbg=${view.config.x64dbgPath || '(未配置)'}`)
    return lines.join('\n')
  }
}
