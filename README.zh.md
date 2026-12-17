# dsh-autonomy

[![npm version](https://img.shields.io/npm/v/dsh-autonomy)](https://www.npmjs.com/package/dsh-autonomy)
[![CI](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml/badge.svg)](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml)

[English](README.md) | 简体中文

**想聊就聊，想动手就动手。随时切换，不用另开会话。**

## 官方已经有聊天模式了，为什么还要装这个插件？

如果只想聊天、查资料，用 DeepSeek Harness（DSH）的[官方聊天模式](https://deepseek-harness.github.io/deepseek-harness/guide/deepseek-chat-import#聊天模式)就够了。可要是聊到一半，你想说「就按这个方案改吧」呢？

DSH 0.3 在对话开始后就固定了模式。选了聊天模式，AI 没法接着改代码。选了标准模式，哪怕你还在讨论方案，AI 也可能在现有权限下读取文件、运行命令。

**装上 `dsh-autonomy`，你就能决定什么时候让 AI 动手。** 用标准模式开始会话。点 **Chat**，AI 就不能再用工具读写文件、运行命令。点 **Agent**，恢复 DSH 允许的工具。切回 Chat，刚才的讨论和工作结果都还在。

| 你想做什么 | 官方聊天模式 | 官方标准模式 | 标准模式 + 插件 |
| --- | --- | --- | --- |
| 查文档、读链接 | 可以 | 可以 | Chat 和 Agent 都可以（开发版） |
| 讨论时禁止 AI 读写文件、运行命令 | 已禁止 | 取决于权限设置 | 点 **Chat** |
| 聊完直接改代码、跑测试 | 需要另开标准会话 | 在权限范围内执行 | 点 **Agent**，继续当前会话 |

> **版本提示**　npm 上的 **0.1.7** 已支持切换，但 Chat 会禁用所有工具。要在 Chat 中联网，请[从源码安装开发版](#从源码安装开发版)。开发版还会在官方聊天模式下隐藏按钮。升级前请检查 DSH 的联网设置，已保存的 Chat 会话也会获得可用的联网工具。

## 在同一段对话里试试

1. **Chat**　「读一下这个库的升级指南，哪些改动可能影响我们？」
2. **Agent**　「对照刚才的指南检查项目，改掉不兼容的地方，再跑测试。」
3. **Chat**　「根据刚才的测试结果，帮我权衡一下现在上线和下周上线的风险。」

![在 DSH Web 的同一会话中切换 Chat 与 Agent，输入框中的草稿始终保留](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/main/.github/assets/autonomy-demo.gif)

*Chat → Agent → Chat，连输入框里没发出去的草稿都会保留。*

[快速开始](#快速开始) · [配置](#配置) · [兼容性](#兼容性) · [故障排查](#故障排查)

## 快速开始

先配置好 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)，并确认 Node.js 版本符合[当前 DSH 的要求](#兼容性)。以下命令会将 **npm 发布版**安装到 Web profile，然后启动 DSH Web。

```sh
npx @deepseek-ai/dsh plugin --profile web add dsh-autonomy
npx @deepseek-ai/dsh web
```

无需全局安装 `dsh`。如果 DSH Web 已在运行，先用 `Ctrl+C` 停止，再执行上面的命令。

在 DSH 0.3 的新会话中先选**标准模式**。插件默认选中 **Agent**，如果想先讨论，请在发送第一条消息前点击输入框上方的 **Chat**。也可以使用斜杠命令。

```text
/autonomy chat
/autonomy agent
```

每个会话都会记住自己的选择，刷新页面、重启 DSH 或恢复会话后仍然有效。通过 fork 派生的会话会继承其历史中记录的选择。切换按钮不会更换模型或 DSH 预设。

> **想中断当前任务，请点 Stop。** 切到 Chat 会拦截尚未通过执行检查的非联网工具调用。已经开始的操作仍可完成，之前的修改也不会回滚。

### 从源码安装开发版

需要 pnpm `11.7.0`。将 `/absolute/path/to/dsh-autonomy` 替换为克隆后的项目目录绝对路径。

```sh
git clone https://github.com/JinkaiLiu/dsh-autonomy.git
cd dsh-autonomy
pnpm install
pnpm run build
npx @deepseek-ai/dsh plugin --profile web add /absolute/path/to/dsh-autonomy
npx @deepseek-ai/dsh web
```

## 工作原理

Chat 只保留 DSH 已提供的 `web_search` 和 `web_fetch`。模型只能看到可用的这两项工具，调用其他工具时也会被拦截。如果两项都不可用，Chat 仍能用已有信息回答。插件不会为了联网而打开代码执行工具（`run_code`）。

Agent 模式恢复 DSH 原有的工具访问和自动执行流程。两种模式都遵循 DSH 现有的沙箱和权限策略。

每次成功切换都会写入 DSH 内置的会话命令日志。Web 控件和服务端逻辑通过同一份记录恢复模式。

联网搜索和阅读网页可能增加 token 用量或产生服务商费用。插件不设置用量或费用上限。

## 配置

安装后无需额外配置。如果希望尚未选择过模式的会话默认使用 Chat，可以修改 Web profile 的 `cordis.patch.yml` 中已有的 `autonomy` 条目：

```yaml
- id: autonomy
  config:
    defaultMode: chat
```

| 选项 | 默认值 | 用途 |
| --- | --- | --- |
| `defaultMode` | `agent` | 会话尚未保存模式时的默认值，可选 `chat` 或 `agent`。 |
| `chatGuidance` | 内置 Chat 指令 | Chat 模式下添加的系统指令。 |
| `denyMessage` | 内置工具拒绝提示 | Chat 模式拦截工具调用时返回的错误信息。 |

修改 `defaultMode` 不会覆盖已有会话保存的选择。自定义提示文字也不会改变工具限制。

## 兼容性

插件要求 Node.js `^22.19.0 || >=24.0.0`。DSH 0.3 对 Node.js 的要求更高，请使用 24.22.3 及以上的 24.x 版本，或 26.13.1 及以上版本。`dsh-autonomy 0.1.7` 和开发版均支持 DSH 0.3.0-rc.2 和 rc.3。此前适配的 DSH 版本见[更新日志](CHANGELOG.md)。

如果已经在官方聊天模式中发送了第一条消息，`/autonomy agent` 也无法让这个会话获得工作区工具。请新建标准模式会话。

<details>
<summary>查看标准模式和官方聊天模式下的按钮位置</summary>

| 标准模式，显示切换按钮 | 官方聊天模式，隐藏切换按钮 |
| --- | --- |
| ![标准模式下选中 Chat](.github/assets/standard-chat.png) | ![官方聊天模式下没有重复的按钮](.github/assets/native-chat.png) |

</details>

<details>
<summary>CI 覆盖的早期 DSH 版本</summary>

- `0.1.0-rc.6` 和 `0.1.0-rc.7`
- `0.1.1-rc.2`
- `0.1.2-rc.1`
- `0.1.7-alpha.2` 和 `0.1.7-rc.2`

</details>

定时 CI 还会检查 DSH 的 `latest`、`next` 和 `alpha` 标签当前对应的精确版本。插件目前仍是面向 DSH 开发预览版的早期版本，上游变更可能需要插件同步更新。

## 故障排查

| 现象 | 排查方法 |
| --- | --- |
| 没有出现切换控件 | 确认使用的是标准模式，且插件已安装到 `web` profile。重启 DSH Web 后刷新浏览器。 |
| Chat 无法搜索或读取链接 | 确认已使用支持联网的插件版本，检查 DSH 的搜索和网页读取服务、凭据及预设。只提供代码执行工具的预设无法在 Chat 中联网。 |
| `unknown command: /autonomy` | 浏览器控件已加载，但服务端插件未加载。停止旧 DSH 进程，再用相同 profile 启动。 |
| 默认端口被占用 | 停止旧进程，或使用 `npx @deepseek-ai/dsh web --port 3081` 更换端口。 |
| 从 GitHub 源码安装时要求构建授权 | 在对应 profile 中允许本包的 `prepare` 脚本，或改用已构建好的 npm 版本。 |

如果问题仍然存在，请[提交 issue](https://github.com/JinkaiLiu/dsh-autonomy/issues)，附上 DSH 和插件版本、安装命令、使用的 profile、操作系统，以及首条相关服务端错误。安全问题请按 [SECURITY.md](SECURITY.md) 的说明报告。

## 卸载

从安装时使用的 profile 中移除插件，然后重启 DSH Web：

```sh
npx @deepseek-ai/dsh plugin --profile web remove dsh-autonomy
npx @deepseek-ai/dsh web
```

历史 `/autonomy` 命令仍会保留在会话日志中，卸载后不再产生作用。

## 权限与数据

Chat 可以通过 DSH 把搜索词、网址发送给服务商或目标网站。部分网页读取服务还可以访问本机和内网地址。请勿在查询或链接中放入密钥等敏感信息。切换模式会保留已有上下文，包括之前读过的文件内容。

插件只通过 DSH 现有的会话日志保存模式，不创建额外的数据库或配置目录。服务端插件不发起网络请求、不收集遥测、不访问服务商凭据，也不读写工作区文件。浏览器控件向本地 DSH 命令服务发送模式切换命令，每条命令只影响选中的会话。

与其他 Cordis 插件一样，它以 DSH 服务端进程的权限运行。在包含敏感数据的环境中安装前，请先检查源码。

## 参与开发

在本地项目目录运行：

```sh
pnpm install
pnpm run check
pnpm run pack:check
```

`check` 会执行类型检查、服务端与客户端测试，以及生产构建。CI 还会检查打包内容，并在隔离 profile 中验证安装、Web 加载和卸载。开发环境与兼容性检查的详细说明见 [CONTRIBUTING.md](CONTRIBUTING.md)。

插件源于 [DeepSeek Harness Discussion #1644](https://github.com/deepseek-ai/deepseek-harness/discussions/1644) 中提出的协作方式。

## 许可证

[MIT](LICENSE)。
