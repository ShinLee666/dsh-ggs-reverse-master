/**
 * Static catalog and progression math for the reverse-practice arena.
 *
 * Everything here is pure data plus pure functions: the six practice
 * directions, the five difficulty tiers and their base experience, the
 * supported programming languages with their build/run recipes and toolchain
 * probes, the level-title ladder, and the experience rules (difficulty value,
 * hint decay, level requirement). `state.js` owns persistence; this module owns
 * the numbers so the Host, the browser page and the agent tool cannot drift.
 */

/** Schema version of the persisted document. */
export const STATE_VERSION = 1

/**
 * The six practice directions the arena hands out.
 *
 * `id` is the stable key stored in profiles and passed to the tool; `label` is
 * the Chinese display name; `tip` tells the model what the direction means;
 * `tools` names catalog tools that a task of this kind usually needs;
 * `environment` carries the placement rule the tool enforces.
 */
export const CATEGORIES = [
  {
    id: 'ctf',
    label: 'CTF 逆向',
    en: 'CTF reversing',
    tip: '在给定的二进制、字节码、固件或脚本中还原校验逻辑，找出 flag 或关键输入。',
    tools: ['ida', 'ghidra', 'x64dbg', 'radare2'],
    environment: '程序由 AI 生成到题目目录，学生本地分析；可用 IDA / Ghidra / x64dbg / radare2。',
  },
  {
    id: 'crack',
    label: '软件破解',
    en: 'Software cracking',
    tip: '定位注册、授权、试用期或功能开关的校验，写出注册机/补丁并解释算法。',
    tools: ['x64dbg', 'ida', 'ghidra'],
    environment: '程序由 AI 生成到题目目录，学生用调试器动态分析；允许提交补丁与注册机源码。',
  },
  {
    id: 'malware',
    label: '恶意代码分析',
    en: 'Malware analysis',
    tip: '对样本做静态与动态分析，给出行为链、持久化、C2 与 IOC，并说明危害等级。',
    tools: ['ida', 'ghidra', 'x64dbg', 'binwalk'],
    environment: '样本编译后必须放进配置的恶意样本信任区（trustDir），只做静态/沙箱分析，禁止在宿主机直接运行。',
  },
  {
    id: 'pwn',
    label: '二进制漏洞挖掘',
    en: 'Binary exploitation',
    tip: '在 pwn-vm 中分析目标二进制、定位内存破坏点、构造利用并拿到 shell 或 flag。',
    tools: ['gdb', 'radare2', 'python'],
    environment: '题目在 VMware 的 pwn-vm 虚拟机内运行与调试（虚拟机路径与账号在工具链页配置），不导出到宿主机执行。',
  },
  {
    id: 'apk_reverse',
    label: 'APK 逆向',
    en: 'APK reversing',
    tip: '反编译 APK、还原 Java/Kotlin/so 层的算法与协议，回答指定问题或还原 flag。',
    tools: ['jadx', 'apktool', 'frida', 'adb'],
    environment: 'APK 由 AI 生成到题目目录，学生用 jadx / apktool / Frida 分析，可配合配置的安卓模拟器与 adb。',
  },
  {
    id: 'apk_crack',
    label: 'APK 破解',
    en: 'APK cracking',
    tip: '绕过校验、去除付费/试用限制并重打包签名，说明改动点与验证方式。',
    tools: ['apktool', 'jadx', 'frida', 'adb'],
    environment: '学生在题目目录内的 APK 副本上操作，允许反编译重打包；安装到模拟器验证。',
  },
]

/** Look one direction up by id. */
export function categoryById(id) {
  return CATEGORIES.find(item => item.id === id)
}

/** Human label for a direction id, tolerating unknown ids. */
export function categoryLabel(id) {
  return categoryById(id)?.label ?? String(id)
}

/**
 * Difficulty tiers. `worth` is the full experience for a 100-point, hint-free
 * solve; every tier above 入门 exists to keep the reward growing faster than
 * the score dilution from hints.
 */
export const DIFFICULTIES = [
  { stars: 1, label: '入门', en: 'Intro', multiplier: 1 },
  { stars: 2, label: '基础', en: 'Basic', multiplier: 2.5 },
  { stars: 3, label: '进阶', en: 'Advanced', multiplier: 5 },
  { stars: 4, label: '困难', en: 'Hard', multiplier: 9 },
  { stars: 5, label: '地狱', en: 'Nightmare', multiplier: 15 },
]

/** Base experience of a one-star problem; every tier is a multiple of it. */
export const BASE_PROBLEM_XP = 10

/** Look a difficulty tier up by star count, clamped into 1..5. */
export function difficultyByStars(stars) {
  const clamped = Math.max(1, Math.min(5, Math.round(Number(stars) || 1)))
  return DIFFICULTIES.find(item => item.stars === clamped) ?? DIFFICULTIES[0]
}

/**
 * Full experience a problem is worth before scoring and hints.
 * @param {number} stars - 1..5.
 * @param {number} [baseXp] - configured base value (default 10).
 * @returns {number} rounded experience.
 */
export function problemWorth(stars, baseXp) {
  const tier = difficultyByStars(stars)
  const base = Number(baseXp) > 0 ? Number(baseXp) : BASE_PROBLEM_XP
  return Math.max(1, Math.round(base * tier.multiplier))
}

/**
 * Experience multiplier after asking for hints. Each hint costs a constant
 * fraction of the reward, and the product never drops below the floor, so a
 * hard problem solved with hints still pays something.
 * @param {number} hints - number of hints requested for this problem.
 * @param {{hintDecay?: number, hintFloor?: number}} [rule] - tunables.
 * @returns {number} multiplier in [floor, 1].
 */
export function hintMultiplier(hints, rule = {}) {
  const count = Math.max(0, Math.floor(Number(hints) || 0))
  const decay = Number(rule.hintDecay) > 0 && Number(rule.hintDecay) < 1 ? Number(rule.hintDecay) : 0.78
  const floor = Number(rule.hintFloor) > 0 && Number(rule.hintFloor) <= 1 ? Number(rule.hintFloor) : 0.15
  return Math.max(floor, Math.pow(decay, count))
}

/**
 * Experience actually granted for one graded attempt.
 * @param {object} input - worth, score (0..100), hints and rule tunables.
 * @returns {number} integer experience, 0 for a zero score.
 */
export function awardedXp(input) {
  const worth = Math.max(0, Math.round(Number(input.worth) || 0))
  const score = Math.max(0, Math.min(100, Math.round(Number(input.score) || 0)))
  if (worth === 0 || score === 0) return 0
  const factor = hintMultiplier(input.hints, input.rule ?? {})
  return Math.max(1, Math.round(worth * (score / 100) * factor))
}

/**
 * Defaults for the per-direction difficulty curve.
 *
 * `promoteNeed` is how many full-quality solves at the current star level are
 * needed to earn the next star; `demoteNeed` is how many failed attempts it
 * takes to lose one. Both are configurable from the page.
 */
export const CURVE_DEFAULTS = { promoteNeed: 2, demoteNeed: 2 }

/** Quality of one graded solve: full credit at 90+, less as the score drops. */
function solveQuality(score) {
  const value = Math.max(0, Math.min(100, Math.round(Number(score) || 0)))
  if (value >= 90) return 1
  if (value >= 80) return 0.82
  if (value >= 70) return 0.6
  if (value >= 60) return 0.35
  return 0
}

/** Hint use makes a solve count less toward promotion, down to half value. */
function hintDamping(hints) {
  const count = Math.max(0, Math.floor(Number(hints) || 0))
  return Math.max(0.5, 1 - 0.12 * count)
}

/** Replay a direction's events chronologically: solve time, then last attempt. */
function eventTime(problem) {
  const submission = problem !== null && typeof problem === 'object' ? problem.lastSubmission : null
  const candidates = [
    problem?.solvedAt,
    submission !== null && typeof submission === 'object' ? submission.ts : '',
    problem?.createdAt,
  ]
  for (const value of candidates) {
    if (typeof value === 'string' && value !== '') {
      const parsed = Date.parse(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return 0
}

/**
 * Rate every practice direction independently.
 *
 * A single global "hardest solve" makes a CTF specialist look like a binary
 * exploitation expert, so each direction carries its own star level, promotion
 * progress and demotion pressure. Rating starts at `defaultStars`, goes up one
 * star whenever `promoteNeed` weighted high-quality solves accumulate, and goes
 * down one star after `demoteNeed` weighted failures — at most one star per
 * event, which keeps the curve smooth instead of jumping a whole tier after a
 * single good score. A solve above the current rating proves the learner is
 * ahead of the curve and pulls the rating up to what was actually solved.
 *
 * @param {object} input - problems, defaultStars and the curve tunables.
 * @param {Array<object>} [input.problems] - every stored problem.
 * @param {number} [input.defaultStars] - starting rating, normally the configured default.
 * @param {number} [input.promoteNeed] - weighted solves needed for one more star.
 * @param {number} [input.demoteNeed] - weighted failures needed to lose one star.
 * @returns {Array<object>} one rating per direction, in catalog order.
 */
export function categoryRatings(input = {}) {
  const problems = Array.isArray(input.problems) ? input.problems : []
  const promoteNeed = Math.min(6, Math.max(1, Number(input.promoteNeed) || CURVE_DEFAULTS.promoteNeed))
  const demoteNeed = Math.min(6, Math.max(1, Number(input.demoteNeed) || CURVE_DEFAULTS.demoteNeed))
  const startStars = Math.max(1, Math.min(5, Math.round(Number(input.defaultStars) || 2)))
  return CATEGORIES.map((category) => {
    const events = problems
      .filter(problem => problem !== null && typeof problem === 'object' && problem.category === category.id)
      .slice()
      .sort((left, right) => (
        eventTime(left) - eventTime(right)
        || String(left.createdAt ?? '').localeCompare(String(right.createdAt ?? ''))
      ))
    let stars = startStars
    let progress = 0
    let pressure = 0
    let solved = 0
    let failed = 0
    let scoreSum = 0
    let lastStars = 0
    let lastScore = 0
    let lastTs = ''
    for (const problem of events) {
      const score = Math.max(0, Math.min(100, Math.round(Number(problem.score) || 0)))
      const difficulty = Math.max(1, Math.min(5, Math.round(Number(problem.difficulty) || 1)))
      const hints = Math.max(0, Math.floor(Number(problem.hintCount) || 0))
      // An open problem has no graded attempt yet, so it is not evidence either way.
      if (problem.status !== 'solved' && problem.status !== 'failed') continue
      lastStars = difficulty
      lastScore = score
      if (typeof problem.solvedAt === 'string' && problem.solvedAt !== '') lastTs = problem.solvedAt
      else if (typeof problem.createdAt === 'string' && problem.createdAt !== '') lastTs = problem.createdAt
      if (problem.status !== 'solved' || score < 60) {
        // A failed attempt weighs more when it was at or above the current tier.
        failed += 1
        pressure += (difficulty >= stars ? 1 : 0.5) / demoteNeed
        if (pressure >= 1 && stars > 1) {
          stars -= 1
          progress = 0
          pressure = 0
        }
        continue
      }
      solved += 1
      scoreSum += score
      if (difficulty > stars) {
        // The learner solved above their rating: catch up to what they proved.
        if (score >= 85) {
          stars = difficulty
          progress = 0
          pressure = 0
        } else if (score >= 70) {
          stars = Math.min(5, stars + 1)
          progress = 0
          pressure = 0
        } else {
          pressure += 0.5 / demoteNeed
        }
        continue
      }
      const gain = (solveQuality(score) * hintDamping(hints)) / promoteNeed
      if (difficulty >= stars) {
        progress += gain
        if (score < 70) pressure += 0.5 / demoteNeed
        else if (score >= 85) pressure = Math.max(0, pressure - 0.5 / demoteNeed)
      } else {
        // Easy wins reinforce but can never carry the rating upward on their own.
        progress = Math.min(0.95, progress + gain * 0.35)
      }
      if (progress >= 1 && stars < 5) {
        stars += 1
        progress = 0
        pressure = 0
      }
    }
    return {
      id: category.id,
      label: category.label,
      en: category.en,
      stars,
      progress: Math.max(0, Math.min(1, progress)),
      pressure: Math.max(0, Math.min(1, pressure)),
      solved,
      failed,
      avgScore: solved > 0 ? Math.round(scoreSum / solved) : 0,
      lastStars,
      lastScore,
      lastTs,
    }
  })
}

/** Inclusive level range. Lv.999 is the terminal level. */
export const MIN_LEVEL = 1
export const MAX_LEVEL = 999

/**
 * Level-title ladder themed after cultivation realms. The progression starts
 * at 炼气期 (Lv.1), climbs through the mortal realms, and is capped at Lv.999
 * with 渡劫期 as the final title. Each successive realm spans more levels than
 * the previous one.
 */
export const TITLE_TIERS = [
  { min: 1, max: 9, title: '炼气期', en: 'Qi Refining' },
  { min: 10, max: 29, title: '筑基期', en: 'Foundation Establishment' },
  { min: 30, max: 65, title: '金丹期', en: 'Golden Core' },
  { min: 66, max: 120, title: '元婴期', en: 'Nascent Soul' },
  { min: 121, max: 200, title: '化神期', en: 'Spirit Transformation' },
  { min: 201, max: 310, title: '炼虚期', en: 'Void Refinement' },
  { min: 311, max: 460, title: '合体期', en: 'Body Integration' },
  { min: 461, max: 680, title: '大乘期', en: 'Mahayana' },
  { min: 681, max: MAX_LEVEL, title: '渡劫期', en: 'Tribulation Transcendence' },
]

/**
 * Title for one level.
 * @param {number} level - level number.
 * @param {'zh'|'en'} [lang] - display language.
 */
export function titleOf(level, lang = 'zh') {
  const requested = Number.isFinite(Number(level)) ? Math.round(Number(level)) : MIN_LEVEL
  const value = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, requested))
  const tier = TITLE_TIERS.find(item => value >= item.min && value <= item.max) ?? TITLE_TIERS[TITLE_TIERS.length - 1]
  return lang === 'en' ? tier.en : tier.title
}

/** Default progression rule: growth is the per-level ratio the user asked for. */
export const LEVEL_RULE = { baseLevelXp: 100, growth: 1.22 }

/** Experience required to leave `level` (i.e. the size of that level's bar). */
export function levelNeed(level, rule = LEVEL_RULE) {
  const base = Number(rule.baseLevelXp) > 0 ? Number(rule.baseLevelXp) : LEVEL_RULE.baseLevelXp
  const growth = Number(rule.growth) > 1.0001 ? Number(rule.growth) : LEVEL_RULE.growth
  const requested = Number.isFinite(Number(level)) ? Math.round(Number(level)) : MIN_LEVEL
  const index = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, requested)) - 1
  return Math.max(1, Math.round(base * Math.pow(growth, index)))
}

/**
 * Resolve a lifetime experience total into level, title and progress.
 *
 * The returned level never exceeds Lv.999. At the cap `nextLevelAt` is null
 * and `progress` is 1; lifetime experience and the excess `into` are still
 * reported, but no level beyond 999 is derived.
 * @param {number} xp - lifetime experience.
 * @param {object} [rule] - baseLevelXp and growth ratio.
 * @returns {{level:number, title:string, into:number, need:number, nextLevelAt:number|null, progress:number}} derived level.
 */
export function levelAt(xp, rule = LEVEL_RULE) {
  const xpNumber = Number(xp)
  const total = xpNumber === Number.POSITIVE_INFINITY
    ? Number.MAX_VALUE
    : Number.isFinite(xpNumber) && xpNumber > 0 ? Math.floor(xpNumber) : 0
  const growth = Number(rule.growth) > 1.0001 ? Number(rule.growth) : LEVEL_RULE.growth
  const base = Number(rule.baseLevelXp) > 0 ? Number(rule.baseLevelXp) : LEVEL_RULE.baseLevelXp
  let level = 1
  let into = total
  let need = Math.max(1, Math.round(base))
  // The requirement grows geometrically, so the loop needs at most 998 steps
  // and never derives a level beyond the cap.
  while (level < MAX_LEVEL && into >= need) {
    into -= need
    level += 1
    need = Math.max(1, Math.round(base * Math.pow(growth, level - 1)))
  }
  const atMax = level === MAX_LEVEL
  return {
    level,
    title: titleOf(level),
    titleEn: titleOf(level, 'en'),
    into,
    need,
    nextLevelAt: atMax ? null : total + (need - into),
    progress: atMax ? 1 : need > 0 ? Math.min(1, into / need) : 0,
  }
}

/**
 * The next few levels, for the page's level ladder.
 * @param {object} rule - progression rule.
 * @param {number} from - first level to describe.
 * @param {number} [count] - how many rows.
 * @returns {Array<{level:number, title:string, titleEn:string, need:number, from:number}>} ladder rows.
 */
export function levelLadder(rule, from, count = 8) {
  const rows = []
  const requested = Number.isFinite(Number(from)) ? Math.round(Number(from)) : MIN_LEVEL
  const start = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, requested))
  const wanted = Number.isFinite(Number(count)) ? Math.max(0, Math.floor(Number(count))) : 8
  let cumulative = 0
  for (let level = MIN_LEVEL; level < start; level += 1) cumulative += levelNeed(level, rule)
  for (let level = start; level <= MAX_LEVEL && rows.length < wanted; level += 1) {
    const need = levelNeed(level, rule)
    rows.push({ level, title: titleOf(level), titleEn: titleOf(level, 'en'), need, from: cumulative })
    cumulative += need
  }
  return rows
}

/**
 * Supported programming languages.
 *
 * `build` is the compile/link/package command template the model should adapt;
 * `run` is how the produced artifact is started; `probes` are the executables
 * searched on PATH when the user has not configured an explicit toolchain path;
 * `note` is the reversing-specific advice for that language's output.
 */
export const LANGUAGES = [
  { id: 'asm', label: '汇编（NASM/MASM）', en: 'Assembly', probes: ['nasm', 'yasm', 'ml64'], vm: 'kali', build: 'nasm -f elf64 -o app.o main.asm && ld -o app app.o', run: './app', note: '与源码一一对应，适合汇编级逆向训练。本机没有 NASM：在 Kali 虚拟机内编译（见工具链页的 Kali 配置）。' },
  { id: 'c', label: 'C', en: 'C', probes: ['gcc', 'clang', 'cc'], build: 'gcc -O0 -g -o app main.c', run: './app', note: '未剥离符号后最易读，也是 pwn 题的标准目标。' },
  { id: 'cpp', label: 'C++', en: 'C++', probes: ['g++', 'clang++'], build: 'g++ -O0 -g -std=c++20 -o app main.cpp', run: './app', note: '注意 STL 与异常展开对控制流的影响。' },
  { id: 'rust', label: 'Rust', en: 'Rust', probes: ['rustc', 'cargo'], build: 'rustc -C debuginfo=2 -o app main.rs', run: './app', note: '闭包与 trait 分派会让伪代码变长，注意 panic 路径。' },
  { id: 'go', label: 'Go', en: 'Go', probes: ['go'], build: 'go build -o app main.go', run: './app', note: 'CSP 调度与 pclntab 符号便于定位函数。' },
  { id: 'zig', label: 'Zig', en: 'Zig', probes: ['zig'], build: 'zig build-exe -O Debug main.zig', run: './main', note: '调试版保留清晰栈帧。' },
  { id: 'python', label: 'Python', en: 'Python', probes: ['python', 'py', 'python3'], build: 'pyinstaller --onefile --name app main.py', run: 'python main.py', note: '打包后用 pyinstxtractor + 反编译 pyc 还原。' },
  { id: 'javascript', label: 'JavaScript（Node.js）', en: 'JavaScript', probes: ['node'], build: 'pkg main.js --output app', run: 'node main.js', note: '字节码/打包产物可用 node 调试器与 AST 还原。' },
  { id: 'typescript', label: 'TypeScript', en: 'TypeScript', probes: ['tsc', 'node'], build: 'tsc main.ts --outDir dist', run: 'node dist/main.js', note: '先编译再分析输出 JS。' },
  { id: 'java', label: 'Java', en: 'Java', probes: ['javac', 'java'], build: 'javac -g Main.java && jar cfe app.jar Main Main.class', run: 'java -jar app.jar', note: '用 jd-cli / CFR / procyon 反编译 class。' },
  { id: 'kotlin', label: 'Kotlin', en: 'Kotlin', probes: ['kotlinc'], build: 'kotlinc main.kt -include-runtime -d app.jar', run: 'java -jar app.jar', note: 'Kotlin 元数据会影响还原后的名字。' },
  { id: 'scala', label: 'Scala', en: 'Scala', probes: ['scalac'], build: 'scalac main.scala && jar cfe app.jar Main Main.class', run: 'java -jar app.jar', note: '大量合成类，按调用关系收敛。' },
  { id: 'csharp', label: 'C#（.NET）', en: 'C#', probes: ['dotnet', 'csc'], build: 'dotnet build -c Debug', run: 'dotnet run', note: '用 dnSpy / ILSpy 直接还原 IL，常接近源码。' },
  { id: 'fsharp', label: 'F#（.NET）', en: 'F#', probes: ['dotnet'], build: 'dotnet build -c Debug', run: 'dotnet run', note: '模式匹配会展开成大量分支。' },
  { id: 'vbnet', label: 'Visual Basic .NET', en: 'VB.NET', probes: ['vbc', 'dotnet'], build: 'vbc -debug -out:app.exe Program.vb', run: 'app.exe', note: '同为 IL，可用 dnSpy。' },
  { id: 'pascal', label: 'Pascal（Delphi/Free Pascal）', en: 'Pascal', probes: ['fpc', 'dcc32'], build: 'fpc -g -O1 app.pas', run: './app', note: '老式桌面软件常见，注意编译器运行时库。' },
  { id: 'd', label: 'D', en: 'D', probes: ['ldc2', 'dmd'], build: 'ldc2 -g app.d', run: './app', note: '模板实例化符号可在调试版中定位。' },
  { id: 'swift', label: 'Swift', en: 'Swift', probes: ['swiftc'], build: 'swiftc -g main.swift -o app', run: './app', note: '注意 ARC 与 witness table。' },
  { id: 'dart', label: 'Dart', en: 'Dart', probes: ['dart'], build: 'dart compile exe main.dart -o app', run: './app', note: 'AOT 快照需要专门工具提取。' },
  { id: 'ruby', label: 'Ruby', en: 'Ruby', probes: ['ruby'], build: 'ocra main.rb --output app.exe', run: 'ruby main.rb', note: '脚本可读，重点在混淆与加载器。' },
  { id: 'php', label: 'PHP', en: 'PHP', probes: ['php'], build: 'php -d phar.readonly=0 pack.php', run: 'php main.php', note: 'PHAR 与 opcache 常见。' },
  { id: 'perl', label: 'Perl', en: 'Perl', probes: ['perl'], build: 'pp -o app main.pl', run: 'perl main.pl', note: '正则与字符串变换是主要目标。' },
  { id: 'lua', label: 'Lua', en: 'Lua', probes: ['lua', 'luajit'], build: 'luac -o app.luac main.lua', run: 'lua main.lua', note: 'LuaJIT 字节码需专用反编译器。' },
  { id: 'haskell', label: 'Haskell', en: 'Haskell', probes: ['ghc', 'stack'], build: 'ghc -O0 -g main.hs', run: './main', note: '惰性求值与 STG 中间层会让反编译不直观。' },
  { id: 'ocaml', label: 'OCaml', en: 'OCaml', probes: ['ocamlopt', 'ocaml'], build: 'ocamlfind ocamlopt -g -o app main.ml', run: './app', note: '闭包与变体类型会合成分支。' },
  { id: 'elixir', label: 'Elixir', en: 'Elixir', probes: ['mix', 'elixir'], build: 'mix escript.build', run: './app', note: 'BEAM 字节码可用 :beam_lib 读取。' },
  { id: 'erlang', label: 'Erlang', en: 'Erlang', probes: ['erlc', 'erl'], build: 'erlc main.erl', run: 'erl -noshell -s main start -s init stop', note: 'BIF 与热更新带来的分析点。' },
  { id: 'clojure', label: 'Clojure', en: 'Clojure', probes: ['clojure', 'clj', 'lein'], build: 'lein uberjar', run: 'java -jar target/uberjar.jar', note: 'JVM 字节码，但宏展开后信息量大。' },
  { id: 'nim', label: 'Nim', en: 'Nim', probes: ['nim'], build: 'nim c -d:debug --gc:arc main.nim', run: './main', note: '生成 C 后编译，调试版可读性好。' },
  { id: 'crystal', label: 'Crystal', en: 'Crystal', probes: ['crystal'], build: 'crystal build --debug main.cr', run: './main', note: 'LLVM 后端，符号较完整。' },
  { id: 'fortran', label: 'Fortran', en: 'Fortran', probes: ['gfortran'], build: 'gfortran -O0 -g -o app main.f90', run: './app', note: '科学计算软件常见，注意数组下标差异。' },
  { id: 'cobol', label: 'COBOL', en: 'COBOL', probes: ['cobc'], build: 'cobc -x -g main.cob', run: './main', note: '金融类老系统，数据布局是重点。' },
  { id: 'ada', label: 'Ada', en: 'Ada', probes: ['gnatmake', 'gprbuild'], build: 'gnatmake -g main.adb', run: './main', note: '运行时检查丰富，异常路径要跟踪。' },
  { id: 'r', label: 'R', en: 'R', probes: ['Rscript', 'R'], build: 'Rscript -e "utils:::.install_packages()"', run: 'Rscript main.R', note: 'R 字节码与 S3 分派是分析入口。' },
  { id: 'julia', label: 'Julia', en: 'Julia', probes: ['julia'], build: 'julia --compile=min main.jl', run: 'julia main.jl', note: '多重分派让调用图很宽。' },
  { id: 'matlab', label: 'MATLAB / Octave', en: 'MATLAB', probes: ['octave', 'matlab'], build: 'octave --no-gui -q main.m', run: 'octave main.m', note: 'p-code 有专门反编译工具。' },
  { id: 'prolog', label: 'Prolog', en: 'Prolog', probes: ['swipl'], build: 'swipl --toplevel=halt -o app -c main.pl', run: 'swipl main.pl', note: '逻辑程序重点在搜索策略。' },
  { id: 'tcl', label: 'Tcl', en: 'Tcl', probes: ['tclsh', 'wish'], build: 'tclsh main.tcl', run: 'tclsh main.tcl', note: '常作嵌入式脚本，注意与宿主交互。' },
  { id: 'powershell', label: 'PowerShell', en: 'PowerShell', probes: ['pwsh', 'powershell'], build: 'pwsh -NoProfile -File build.ps1', run: 'pwsh -NoProfile -File main.ps1', note: '混淆与 Base64 编码命令常见。' },
  { id: 'bash', label: 'Bash / Shell', en: 'Bash', probes: ['bash', 'sh'], build: 'bash -n main.sh', run: 'bash main.sh', note: '参数展开与 eval 是审计重点。' },
  { id: 'batch', label: 'Batch / CMD', en: 'Batch', probes: ['cmd'], build: 'rem 无需编译', run: 'main.bat', note: '注意延迟展开与管道行为。' },
  { id: 'wasm', label: 'WebAssembly', en: 'WebAssembly', probes: ['wat2wasm', 'wasm2wat', 'wasmtime'], build: 'wat2wasm main.wat -o app.wasm', run: 'wasmtime app.wasm', note: '.wasm 可转为 wat 后阅读。' },
  { id: 'solidity', label: 'Solidity', en: 'Solidity', probes: ['solc'], build: 'solc --bin --abi main.sol', run: 'solc main.sol', note: '字节码反编译用 panoramix / heimdall。' },
  { id: 'groovy', label: 'Groovy', en: 'Groovy', probes: ['groovy', 'groovyc'], build: 'groovyc main.groovy', run: 'groovy main.groovy', note: 'JVM 字节码，动态特性多。' },
  { id: 'objc', label: 'Objective-C / Swift (Apple)', en: 'Objective-C', probes: ['clang'], build: 'clang -g -o app main.m -framework Foundation', run: './app', note: 'ObjC 方法表可用 class-dump 还原。' },
  { id: 'nimscript', label: 'NimScript', en: 'NimScript', probes: ['nim'], build: 'nim e main.nims', run: 'nim e main.nims', note: '脚本形态，直接可读。' },
]

/** Look a language up by id. */
export function languageById(id) {
  return LANGUAGES.find(item => item.id === id)
}

/** Convenience id list for tool descriptions. */
export const LANGUAGE_IDS = LANGUAGES.map(item => item.id)

/**
 * Tools the page and the agent tool can probe even when no language uses them
 * (debuggers, decompilers, packaging tools, virtualisation). `probes` are the
 * executable names searched on PATH when no explicit path is configured.
 */
export const EXTRA_TOOLS = [
  { key: 'idaPath', label: 'IDA Pro', probes: ['ida64', 'idat64', 'ida'] },
  { key: 'ghidraPath', label: 'Ghidra', probes: ['ghidraRun', 'analyzeHeadless'] },
  { key: 'x64dbgPath', label: 'x64dbg', probes: ['x64dbg', 'x32dbg'] },
  { key: 'radare2Path', label: 'radare2', probes: ['radare2', 'r2'] },
  { key: 'binwalkPath', label: 'binwalk', probes: ['binwalk'] },
  { key: 'apktoolPath', label: 'apktool', probes: ['apktool'] },
  { key: 'jadxPath', label: 'jadx', probes: ['jadx', 'jadx-gui'] },
  { key: 'fridaPath', label: 'Frida', probes: ['frida'] },
  { key: 'adbPath', label: 'adb', probes: ['adb'] },
  { key: 'gdbPath', label: 'gdb（pwn-vm）', probes: ['gdb'] },
  { key: 'pythonPath', label: 'Python（pwntools）', probes: ['python', 'py', 'python3'] },
]
