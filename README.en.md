<p align="center">
  <b>English</b> ｜ <a href="README.md">简体中文</a>
</p>

<p align="center">
  <img src="docs/assets/speedcoding-banner.jpg" alt="SPEEDCoding digital forensics" width="100%">
</p>

<h1 align="center">Reverse Master · 逆向练习场</h1>

<p align="center">
  The AI writes and compiles a real program for every problem; you break it, and the AI audits your work before paying experience.<br>
  Six directions · 40+ languages · levels Lv.1–Lv.999 · a per-direction difficulty curve · bilingual UI
</p>

<p align="center">
  <a href="https://github.com/ShinLee666/dsh-ggs-reverse-master/stargazers"><img src="https://img.shields.io/github/stars/ShinLee666/dsh-ggs-reverse-master?style=social" alt="GitHub stars"></a>
  <a href="https://github.com/ShinLee666/dsh-ggs-reverse-master/releases"><img src="https://img.shields.io/github/v/release/ShinLee666/dsh-ggs-reverse-master?sort=semver" alt="Release"></a>
  <a href="https://github.com/ShinLee666/dsh-ggs-reverse-master/blob/main/LICENSE"><img src="https://img.shields.io/github/license/ShinLee666/dsh-ggs-reverse-master" alt="License"></a>
  <img src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.4-4f46e5" alt="DSH version">
  <img src="https://img.shields.io/badge/platform-Web-0ea5e9" alt="Platform">
  <img src="https://img.shields.io/badge/i18n-%E4%B8%AD%E6%96%87%20%2F%20English-0ea5e9" alt="i18n">
  <a href="https://shinlee666.github.io/dsh-ggs-reverse-master/index.json"><img src="https://img.shields.io/badge/index-Live-22c55e" alt="Plugin index"></a>
</p>

---

## The problem

Reverse-engineering practice has one real bottleneck: **there are no problems**. CTF challenges end with the event, crackme sites are old and narrow, and building your own lab costs days.

This plugin hands that work to the AI — and makes it impossible for the model to cheat:

- **It must actually write and compile**: every problem maps to a runnable program on disk, and `create_program` verifies the path exists.
- **No audit, no experience**: your source is compiled, run and reproduced; `grade` must carry real verification notes, and "trust me, I solved it" counts for nothing.
- **Every direction is rated on its own**: being a 4★ CTF reverser does not start pwn at 4★. Each direction has its own stars and promotion progress; repeated high scores at that tier earn one star, slip-ups cost one, so the curve stays smooth instead of jumping a tier.
- **Or pick the tier yourself**: choose a direction and 1–5★ (or "Suggested") on the Overview card; the AI records that choice for one problem and the automatic curve resumes afterwards.
- **Hints cost you**: every hint multiplies the reward by 0.78 (floor 0.15). Want the full payout? Solve it yourself.
- **Experience is host-side**: the plugin keeps the ledger, the page and the chat share one state, and nothing in the transcript can fake a number.
- **Bilingual UI**: one click in the header, Chinese by default, remembered locally.

## Screenshots

> Demo data is used below so each tab is readable.

| Overview: profile, rules and progress | Problems: filter by direction / status, ask for hints, submit |
| :---: | :---: |
| ![Overview](docs/screenshots/en/01-overview.png) | ![Problems](docs/screenshots/en/02-problems.png) |
| **Programs**: one program can carry several problems | **Toolchain**: probe compilers and reversing tools, fill the gaps |
| ![Programs](docs/screenshots/en/03-programs.png) | ![Toolchain](docs/screenshots/en/04-tools.png) |

<sub>Chinese screenshots live in the [中文 README](README.md).</sub>

## Quick start

Requires DeepSeek Harness `^0.3.0-rc.4` and an available AI session (the model in the current session writes, hints and grades).

**Option 1 — install from the plugin index (recommended)**

Open **Plugins → Discover → Add index source** in the Web UI and paste:

```text
https://shinlee666.github.io/dsh-ggs-reverse-master/index.json
```

Pick "Reverse Master" → Install → confirm the version.

**Option 2 — install from GitHub**

```sh
dsh plugin --profile <profile> add github:ShinLee666/dsh-ggs-reverse-master
```

**Option 3 — install from a local checkout**

```sh
dsh plugin --profile <profile> add /path/to/dsh-ggs-reverse-master
```

Restart or refresh the page afterwards; the **Reverse practice** entry appears in the sidebar.

## Usage

1. On first open choose "Let the AI create it", or ask the AI to create the profile.
2. Choose "New problem" or say "give me a reversing problem": the AI picks a direction and that direction's current tier, writes and compiles the program, registers the problem, then hands you the objective, acceptance criteria and submission format. You can also pick the direction and star level yourself on the Overview card.
3. Stuck? Ask for a hint — the AI records it and the problem's reward is discounted.
4. When done, submit the answer or a source path: the AI reproduces it in the problem folder / VM / emulator before paying experience.
5. Fill the missing toolchains on the Toolchain tab so the AI can hand out problems in those languages.
6. `EN / 中文` in the header switches the interface at any time; Chinese is the default.

## Features

### Six directions

| Direction | id | Environment rule |
| --- | --- | --- |
| CTF reversing | `ctf` | Program lands in the problem folder; analyse with IDA / Ghidra / x64dbg / radare2 |
| Software cracking | `crack` | Same, and patches or keygen source are accepted |
| Malware analysis | `malware` | Samples compile only into the configured **malware trust folder**; static / sandbox analysis only |
| Binary exploitation | `pwn` | Runs and gets debugged inside the VMware `pwn-vm` guest; never exported to the host |
| APK reversing | `apk_reverse` | jadx / apktool / Frida, optionally with the Android emulator and adb |
| APK cracking | `apk_crack` | Decompile, bypass the check, repackage and sign, verify in the emulator |

### Experience and levels

- Five difficulty tiers worth **10 / 25 / 50 / 90 / 150** experience.
- **The curve is per direction**: each starts at the default tier; roughly 2 qualifying solves at that tier (90+ counts 1, 80–89 counts 0.82, 70–79 counts 0.6, hinted solves count less) earn one star, and about 2 failures at the current tier cost one. Both counts are configurable under Toolchain → Difficulty curve.
- Payout = full reward × score ratio × hint factor (×0.78 per hint, floor ×0.15).
- Levels run from **Lv.1 to Lv.999**: level L needs `100 × 1.22^(L-1)` experience, Lv.999 is the cap, and lifetime experience still accumulates there. Titles follow cultivation realms, with each later realm spanning more levels: Qi Refining (Lv.1–9) → Foundation Establishment (Lv.10–29) → Golden Core (Lv.30–65) → Nascent Soul (Lv.66–120) → Spirit Transformation (Lv.121–200) → Void Refinement (Lv.201–310) → Body Integration (Lv.311–460) → Mahayana (Lv.461–680) → Tribulation Transcendence (Lv.681–999).
- Re-submitting the same problem only tops up the difference, so the score cannot be farmed.

### Languages and toolchain

- **40+ languages** including C / C++ / Rust / Go / Zig / Assembly / Python / JS / TS / Java / Kotlin / C# / Swift / Ruby / PHP / Lua / Haskell / COBOL / Solidity / WASM.
- "Check environment" really probes configured paths and `PATH`, lists what is missing, and lets the AI ask for and save the paths.
- Toolchains the host does not have (such as NASM) are routed into the Kali guest.
- One-click launch of VMware (`pwn-vm`), Kali, the Android emulator, or `adb devices`.

### Bilingual

- The page owns its switch and ignores the app locale: Chinese by default, remembered in local storage.
- UI strings, level titles, direction names, difficulty tiers, toolchain forms and the prompts sent to the AI all switch together.

## Layout

```text
dsh-ggs-reverse-master/
├── index.js            Host plugin: reverse_master tool, system prompt, /reverse-master RPC
├── state.js            Profile, experience ledger, programs, problems, hints, submissions, config, probes
├── catalog.js          Six directions, five tiers, per-direction curve math, 40+ languages, level and experience math
├── client.js           Browser page: sidebar entry and five tabs (zh/en switch)
├── cordis.patch.yml    Plugin row (dataRoot and default config)
├── index.json          Plugin market index read by the Discover tab
├── icons/  locale/  docs/
└── package.json
```

## Data and configuration

- State file: `$DSH_HOME/reverse-master/state.json` (override with `dataRoot`), atomic writes, corrupt files are backed up.
- Generated programs default to `samples/` under the data folder, sources to `workspace/`, plus `diagnostics.log`.
- Every machine-specific path (VMware, emulator, tools, compilers) defaults to empty and is configured on the Toolchain tab; the plugin only probes and launches, it never installs anything.

## AI protocol (summary)

1. `get_profile` reads the profile, experience rules, per-direction stars, open problems and the next-problem suggestion; pass `category=… difficulty=…` to record a one-shot choice (or `clearPreference=true` to return to automatic).
2. `check_env` probes the toolchain; missing entries are requested from the user and saved with `save_config`.
3. `create_program` registers a program that really exists (path is verified); `create_problem` attaches 1–N problems, and omitting `difficulty` uses that direction's current stars.
4. A hint request goes through `hint` (recorded once, returns the discounted factor).
5. A submission is audited for real and then graded with `grade` (the `audit` field is mandatory); the tool computes experience and only tops up on re-submits.

## Compatibility and limits

- Requires DSH `^0.3.0-rc.4` (adapted to the 0.3.0-rc.4 Connection RPC and Client session interfaces); works in the desktop and Web builds.
- Authoring and grading depend on the current session's model; a stronger model writes better problems.
- You install the compilers and reversing tools yourself; pwn problems need the VM, which the plugin can only start.
- Malware samples stay inside the trust folder and are never executed on the host.

## Development

```sh
git clone https://github.com/ShinLee666/dsh-ggs-reverse-master.git
cd dsh-ggs-reverse-master
dsh plugin --profile dev add .
```

Releasing: bump `version` in `package.json`, commit and push, update the commit SHA in [index.json](index.json), push again — the Discover tab then offers the new version.

## License

[MIT](LICENSE) © 2026 ShinLee666

---

<p align="center">
  <img src="docs/assets/wechat-qrcode.jpg" alt="SPEEDcoding WeChat account" width="160"><br>
  <sub>Scan for the WeChat account "SPEEDCoding 电子取证" — write-ups and release notes (Chinese)</sub>
</p>

<p align="center">
  <a href="https://github.com/ShinLee666/dsh-ggs-reverse-master/stargazers"><img src="https://api.star-history.com/svg?repos=shinlee666/dsh-ggs-reverse-master&amp;type=Date&amp;v=20261204" alt="Star History Chart" width="640"></a>
</p>
