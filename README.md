# dsh-reverse-master · 逆向练习场

AI 出题的逆向练习插件：侧栏一个页面，AI 现场写出并编译真实程序来出题，你攻破后由 AI 真实审计并按难度、得分与提示次数结算经验。等级无上限，解题记录驱动出题难度逐级上涨。

- 方向：CTF 逆向、软件破解、恶意代码分析、二进制漏洞挖掘、APK 逆向、APK 破解。
- 经验：难度 1~5 星 → 10 / 25 / 50 / 90 / 150，结算 = 满分 × 得分比例 × 提示系数（每次提示 ×0.78，下限 ×0.15）。
- 等级：升到 L 级需要 `100 × 1.22^(L-1)` 经验，无上限，称号随等级递进。
- 记录：题目名称、简介、方向、难度、满分与实得经验、提示次数、得分、提交时间。
- 工具链：探测 40 余种语言的编译器是否可用，缺失时由 AI 向用户索要路径并保存；支持启动 VMware（pwn-vm）/ 安卓模拟器 / adb。
- 位置规则：恶意样本必须编译进配置的信任区目录；漏洞挖掘题在 `pwn-vm` 虚拟机内进行。

## 安装

这是一个 DSH bundle，需要 DeepSeek Harness `>= 0.2.2-rc.5`。

从 Git 仓库安装：

```sh
dsh plugin --profile <profile> add github:ShinLee666/dsh-ggs-reverse-master
```

或在 Web 端 **Plugins → Discover** 里添加插件索引源，再一键安装：

```text
https://raw.githubusercontent.com/ShinLee666/dsh-ggs-reverse-master/main/index.json
```

安装后重启（或刷新页面），侧栏出现「逆向练习」入口。

## 结构

```
index.js           Host 插件：reverse_master 工具、系统提示、/reverse-master RPC
state.js           持久化：档案、经验账本、程序、题目、提示、提交记录、配置、环境探测
catalog.js         静态数据：六个方向、五档难度、40+ 语言、等级与经验公式
client.js          浏览器页面：侧栏入口与五个标签页
cordis.patch.yml   插件行（dataRoot 与默认配置）
locale/*.json      Plugin Manager 的标题与说明
docs/DETAIL.md     详情页文档
index.json         插件市场索引（Discover 页读取）
icons/             索引图标
icon.svg           插件图标
```

## 数据

`$DSH_HOME/reverse-master/state.json`（可用插件配置 `dataRoot` 覆盖），默认题目输出目录 `samples/`、源码目录 `workspace/`，数据目录下另有 `diagnostics.log`。

## 配置

页面「工具链」页可填写：恶意样本信任区、题目目录、源码目录、VMware 与 `.vmx`、虚拟机账号、gdb、安卓模拟器与 adb、apktool / jadx / frida、IDA / Ghidra / x64dbg / radare2 / binwalk / Python，以及每种语言的 `tc_<语言id>`。默认值全部留空，按自己的环境填写。

## AI 协议（摘要）

1. `get_profile` 读取档案、经验规则、待解题目、出题建议。
2. `check_env` 探测工具链；缺失则问用户要路径，`save_config` 保存。
3. `create_program` 登记真实存在的程序（会校验路径），`create_problem` 为它登记 1~N 道题。
4. 学生要提示 → `hint`（记录一次，返回降低后的经验系数）。
5. 学生提交 → 真实审计后 `grade`（必须写 `audit`），经验由工具计算，重复提交只补差额。

## 限制

- 需要本机已安装相应的编译器 / 逆向工具；插件只探测与启动，不代为安装。
- 出题与评分依赖当前会话的 AI。

## 许可证

MIT
