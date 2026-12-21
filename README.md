<p align="center">
  <a href="README.en.md">English</a> ｜ <b>简体中文</b>
</p>

<p align="center">
  <img src="docs/assets/speedcoding-banner.jpg" alt="SPEEDCoding 电子取证" width="100%">
</p>

<h1 align="center">逆向练习场 · Reverse Master</h1>

<p align="center">
  AI 现场写出并编译真实程序来出题，你攻破它，AI 真实审计后按难度与提示结算经验。<br>
  六个方向 · 四十多种语言 · 等级 Lv.1–Lv.999 · 每个方向独立评级的难度曲线 · 界面中英切换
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

## 它解决什么问题

逆向练习最大的问题是**没有题**：CTF 赛题做完就没了，crackme 站点的题又老又窄，自己写靶场成本极高。

这个插件把这件苦差事交给 AI，而且不给 AI 偷懒的机会：

- **AI 必须真写、真编译**：每道题都对应磁盘上一个能跑的程序，`create_program` 会校验路径真实存在。
- **必须真审计才给分**：你提交的源码会被编译、运行、复现，`grade` 必须附验证结论，正文里自称"我做出来了"不生效。
- **每个方向单独评级**：CTF 能做 4★，不代表 pwn 也要从 4★ 开始；各方向各有星级与升星进度，同一档连续拿高分才升一星，失手会降星，曲线平滑不跳档。
- **也可以自己点难度**：在「出题建议」里选方向和 1~5★（或「按建议」），AI 会先记录这次选择再出题，出完自动恢复。
- **提示是要付费的**：每要一次提示，这题经验 ×0.78，最低 ×0.15 —— 想拿高分就自己啃。
- **经验只由工具发放**：插件在 Host 端算账，页面和对话共享同一份状态，改不了数字。
- **中英双语**：页面右上角一键切换，默认中文，选择会记住。

## 界面预览

> 以下截图使用演示数据，方便看清各页结构。

| 概览：档案、经验规则与方向进度 | 题目：按方向 / 状态筛选，支持提示与提交 |
| :---: | :---: |
| ![概览](docs/screenshots/zh/01-overview.png) | ![题目](docs/screenshots/zh/02-problems.png) |
| **程序**：一个程序可以出多道题，记录语言与编译方式 | **工具链**：探测本机编译器与逆向工具，缺什么补什么 |
| ![程序](docs/screenshots/zh/03-programs.png) | ![工具链](docs/screenshots/zh/04-tools.png) |

<sub>英文界面截图见 [English README](README.en.md)。</sub>

## 快速开始

需要 DeepSeek Harness `^0.3.0-rc.4` 与一个可用的 AI 会话（出题、提示、评分都由当前会话的模型驱动）。

**方式一：从插件索引安装（推荐）**

Web 端打开 **Plugins → Discover → Add index source**，填入：

```text
https://shinlee666.github.io/dsh-ggs-reverse-master/index.json
```

选择「逆向练习场」→ Install → 确认版本即可。

**方式二：命令行从 GitHub 安装**

```sh
dsh plugin --profile <profile> add github:ShinLee666/dsh-ggs-reverse-master
```

**方式三：本地目录**

```sh
dsh plugin --profile <profile> add /path/to/dsh-ggs-reverse-master
```

装好后重启或刷新页面，侧栏出现 **逆向练习** 入口。

## 用法

1. 首次进入点「让 AI 帮我建档」，或直接对 AI 说「帮我建个逆向练习档案」。
2. 点「出题」或说「出一道逆向题」：AI 按各方向的星级选方向和难度，写程序、编译、登记题目，然后把目标、验收标准和提交格式交给你；也可以在「出题建议」里直接指定方向和星级。
3. 卡住了点「要提示」，AI 给一条线索（这题经验会打折）。
4. 做完点「提交评分」并附上答案或源码路径：AI 在题目目录 / 虚拟机 / 模拟器里真实复现，再结算经验。
5. 「工具链」页补齐缺失的编译器或逆向工具，之后就能出对应语言的题。
6. 右上角 `EN / 中文` 可随时切换界面语言，默认中文。

## 功能

### 六个方向

| 方向 | id | 环境规则 |
| --- | --- | --- |
| CTF 逆向 | `ctf` | 程序生成到题目目录，用 IDA / Ghidra / x64dbg / radare2 分析 |
| 软件破解 | `crack` | 同上，允许提交补丁与注册机源码 |
| 恶意代码分析 | `malware` | 样本只能编译进配置的**恶意样本信任区**，只做静态 / 沙箱分析 |
| 二进制漏洞挖掘 | `pwn` | 在 VMware 的 `pwn-vm` 虚拟机内运行与调试，不导出到宿主机 |
| APK 逆向 | `apk_reverse` | jadx / apktool / Frida 分析，可配合安卓模拟器与 adb |
| APK 破解 | `apk_crack` | 反编译、去校验、重打包签名，并在模拟器里验证 |

### 经验与等级

- 难度 1~5 星，满分 **10 / 25 / 50 / 90 / 150** 经验。
- **难度曲线按方向独立**：每个方向从默认档起步，同一档约 2 次达标解题（90+ 记 1 次，80-89 记 0.82 次，70-79 记 0.6 次，提示会打折）升 1 星；当前档位连续失败约 2 次降 1 星。升星/降星所需次数可在「工具链 → 难度曲线」里调。
- 实际结算 = 满分 × 得分比例 × 提示系数（每次提示 ×0.78，下限 ×0.15）。
- 等级范围 **Lv.1–Lv.999**：升到 L 级需要 `100 × 1.22^(L-1)` 经验，Lv.999 封顶且满级后经验仍会累计。称号按修仙境界递进，越往后等级跨度越大：炼气期（Lv.1–9）→ 筑基期（Lv.10–29）→ 金丹期（Lv.30–65）→ 元婴期（Lv.66–120）→ 化神期（Lv.121–200）→ 炼虚期（Lv.201–310）→ 合体期（Lv.311–460）→ 大乘期（Lv.461–680）→ 渡劫期（Lv.681–999）。
- 同一题重复提交只补差额，刷不了分。

### 语言与工具链

- 覆盖 C / C++ / Rust / Go / Zig / 汇编 / Python / JS / TS / Java / Kotlin / C# / Swift / Ruby / PHP / Lua / Haskell / COBOL / Solidity / WASM 等 **40 余种**。
- 「检查环境」会真实探测路径与 `PATH`，缺什么就列出来；AI 会向你要路径并保存。
- 汇编（NASM）这类宿主没有的工具链，自动归到 Kali 虚拟机内编译。
- 一键启动 VMware（`pwn-vm`）、Kali、安卓模拟器，或执行 `adb devices`。

### 中英双语

- 页面内独立开关，不跟随系统语言，默认中文，选择写入本机 `localStorage`。
- 界面文案、等级称号、方向名、难度档位、工具链表单、发给 AI 的提示词都会同步切换。

## 结构

```text
dsh-ggs-reverse-master/
├── index.js            Host 插件：reverse_master 工具、系统提示、/reverse-master RPC
├── state.js            持久化：档案、经验账本、程序、题目、提示、提交记录、配置、环境探测
├── catalog.js          静态数据：六个方向、五档难度、按方向评级的曲线、40+ 语言、等级与经验公式
├── client.js           浏览器页面：侧栏入口与五个标签页（中英切换）
├── cordis.patch.yml    插件行（dataRoot 与默认配置）
├── index.json          插件市场索引（Discover 页读取）
├── icons/  locale/  docs/
└── package.json
```

## 数据与配置

- 状态文件：`$DSH_HOME/reverse-master/state.json`（可用插件配置 `dataRoot` 改写位置），原子写入，损坏自动备份。
- 题目程序默认落在数据目录的 `samples/`，源码在 `workspace/`，另有 `diagnostics.log`。
- 所有机器相关路径（VMware、模拟器、各工具、编译器）默认留空，由使用者在「工具链」页配置，插件只探测与启动，不代为安装。

## AI 协议（摘要）

1. `get_profile` 读取档案、经验规则、各方向星级、待解题目与「出题建议」；学生指定方向/难度时用 `get_profile category=… difficulty=…` 记录一次性偏好（`clearPreference=true` 恢复自动）。
2. `check_env` 探测工具链；缺失则问用户要路径，`save_config` 保存后复验。
3. `create_program` 登记真实存在的程序（校验路径），`create_problem` 为它登记 1~N 道题；省略 `difficulty` 时自动取该方向当前星级。
4. 学生要提示 → `hint`（记一次，返回降权后的系数）。
5. 学生提交 → 真实审计后 `grade`（必须写 `audit`），经验由工具计算，重复提交只补差额。

## 兼容性与限制

- 需要 DSH `^0.3.0-rc.4`（已适配 0.3.0-rc.4 的 Connection RPC 与 Client 会话接口）；桌面版与 Web 版都可运行。
- 出题与评分依赖当前会话的模型能力；模型越强，题目质量越高。
- 本机需要自行安装编译器 / 逆向工具；pwn 题依赖虚拟机，插件只负责启动与提示账号。
- 恶意样本只允许落在信任区，插件不会在宿主机执行它。

## 开发

```sh
git clone https://github.com/ShinLee666/dsh-ggs-reverse-master.git
cd dsh-ggs-reverse-master
dsh plugin --profile dev add .
```

发新版本：改 `package.json` 的 `version` → 提交并推送 → 用新的 commit SHA 更新 [index.json](index.json) 里的 `versions` → 推送，Discover 页即可看到更新。

## 许可证

[MIT](LICENSE) © 2026 ShinLee666

---

<p align="center">
  <img src="docs/assets/wechat-qrcode.jpg" alt="SPEEDcoding 公众号" width="160"><br>
  <sub>扫码关注公众号「SPEEDCoding 电子取证」，获取逆向题解与插件更新</sub>
</p>

<p align="center">
  <a href="https://github.com/ShinLee666/dsh-ggs-reverse-master/stargazers"><img src="https://api.star-history.com/svg?repos=shinlee666/dsh-ggs-reverse-master&amp;type=Date&amp;v=20261204" alt="Star History Chart" width="640"></a>
</p>
