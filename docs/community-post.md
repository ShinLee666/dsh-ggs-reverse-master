# DSH｜逆向练习场 Reverse Master｜AI 现场编译程序出题、你破解、AI 真实审计后结算经验

> **非官方项目，由社区成员独立开发和维护。** 与 DeepSeek 官方无关，使用前请自行甄别。

**项目地址**

- GitHub：https://github.com/ShinLee666/dsh-ggs-reverse-master
- 插件索引（Discover 一键安装）：https://shinlee666.github.io/dsh-ggs-reverse-master/index.json

## 项目介绍

逆向练习最大的问题是**没有题**：CTF 赛题做完就没了，crackme 站点的题又老又窄，自己搭靶场成本极高。

「逆向练习场」把出题这件事交给 DSH 里的 AI，并且不给它偷懒的机会：

- **AI 必须真写、真编译**：每道题都对应磁盘上一个能跑的程序，`create_program` 会校验路径真实存在。
- **必须真审计才给分**：你提交的答案或源码会被编译、运行、复现（题目目录 / VMware / 模拟器），`grade` 必须附验证结论；对话里自称「我做出来了」不会生效。
- **难度跟着解题记录涨**：AI 读你的档案，按最近平均分、最高难度与薄弱方向决定下一题档位。
- **提示要付费**：每要一次提示，这题经验 ×0.78，下限 ×0.15；同一题重复提交只补差额，刷不了分。
- **六个方向**：CTF 逆向、软件破解、恶意代码分析、二进制漏洞挖掘、APK 逆向、APK 破解。
- **40+ 语言**工具链探测；宿主没有的（如 NASM）自动路由到 Kali 虚拟机；pwn 题只在 `pwn-vm` 里跑。
- **中英双语**界面，默认中文，可在页面右上角随时切换。

和 DSH 配合使用的方式很简单：装好后侧栏出现「逆向练习」入口，点「出题」或直接在对话里说「出一道逆向题」，当前会话的 AI 就会写程序、编译、登记题目；你做完点「提交评分」，AI 真实复现后结算经验。

## 截图

概览：档案、等级阶梯、经验规则与方向进度

![概览](https://shinlee666.github.io/dsh-ggs-reverse-master/docs/screenshots/zh/01-overview.png)

题目：按方向 / 状态筛选，支持要提示与提交评分

![题目](https://shinlee666.github.io/dsh-ggs-reverse-master/docs/screenshots/zh/02-problems.png)

程序：一个程序可以出多道题，记录语言与编译方式

![程序](https://shinlee666.github.io/dsh-ggs-reverse-master/docs/screenshots/zh/03-programs.png)

工具链：探测本机编译器与逆向工具，缺什么补什么

![工具链](https://shinlee666.github.io/dsh-ggs-reverse-master/docs/screenshots/zh/04-tools.png)

> 如果图片加载失败，可以直接看仓库里的 `docs/screenshots/` 目录，或运行后自行截图。

## 与 DSH 的集成方式

这是一个标准的 DSH bundle，而不是外挂脚本：

1. **Bundle 安装**：包内 `cordis.patch.yml` 向 profile 插入插件行，`dsh plugin add` 安装后进入 `dsh.profile.bundles`。
2. **Host 插件**：注册 `reverse_master` 工具（出题 / 提示 / 评分 / 工具链探测 / 启动虚拟机），并注册 `/reverse-master` RPC 通道给页面读取同一份状态。
3. **Client 页面**：注册侧栏面板入口与主区页面，使用 DSH 的 slot 与 locale 机制，中英字典随插件分发。
4. **状态持久化**：档案、经验账本、程序、题目、提示、提交记录与配置写到 `$DSH_HOME/reverse-master/state.json`（可用 `dataRoot` 改位置），原子写入并自动备份。
5. **插件市场索引**：仓库根目录的 `index.json` 遵循 DSH 插件索引格式（format 1），已通过 `@deepseek-ai/dsh-plugin-market-index` 校验，可在 **Plugins → Discover** 添加索引源后一键安装。

要求 DSH `>= 0.2.2-rc.5`（桌面版与 Web 版均可），以及一个可用的 AI 会话。

## 安装

**方式一：插件索引**

Plugins → Discover → Add index source，填入：

```text
https://shinlee666.github.io/dsh-ggs-reverse-master/index.json
```

选择「逆向练习场」→ Install → 确认版本。

**方式二：命令行**

```sh
dsh plugin --profile <profile> add github:ShinLee666/dsh-ggs-reverse-master
```

装好后重启或刷新页面，侧栏出现「逆向练习」。

## 一些说明

- 出题与评分依赖当前会话的模型能力；模型越强，题目越像样。
- 插件只探测路径、启动本机工具，**不代为安装**编译器或逆向工具。
- 恶意样本只允许编译进配置的「信任区」，不会在宿主机执行。
- 这是个人维护的开源项目（MIT），欢迎在仓库提 issue / 建议，也欢迎在 Discussions 的 **Show your solve** 贴出你的 write-up。

如果这个项目对你有帮助，能给个 Star 就太好了：https://github.com/ShinLee666/dsh-ggs-reverse-master
