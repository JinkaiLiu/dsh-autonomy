# dsh-autonomy

[![npm version](https://img.shields.io/npm/v/dsh-autonomy)](https://www.npmjs.com/package/dsh-autonomy)
[![CI](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml/badge.svg)](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml)

[English](README.md) | 简体中文

`dsh-autonomy` 是 DeepSeek Harness（DSH）的插件，用于在同一会话中调整模型的工具访问权限。在 DSH 标准模式下，可通过输入框上方的按钮或 `/autonomy` 命令在 **Chat** 和 **Agent** 之间切换。使用 Chat 讨论方案时，模型可按需搜索网页、阅读链接，插件会拦截新的文件读写和命令执行请求。切换到 Agent 后，模型可以在 DSH 原有权限范围内按讨论方案修改代码、运行测试。切换时保留对话历史和未发送的草稿，当前模型和会话预设保持不变。

## 与 DSH 内置模式的区别

在 DSH 0.3 中，会话开始后无法更改预设。[内置聊天模式](https://deepseek-harness.github.io/deepseek-harness/guide/deepseek-chat-import#聊天模式)适合对话和查阅资料。如果还需要在同一会话中修改代码或运行测试，可以选择标准模式，通过插件在讨论阶段限制工具访问，执行时再恢复。

| 功能 | 内置聊天模式 | 标准模式 | 标准模式 + 插件 |
| --- | --- | --- | --- |
| 联网搜索与网页读取 | 支持 | 支持 | Chat 和 Agent 均支持 |
| 文件读写与命令执行 | 禁用 | 受 DSH 权限限制 | Chat 禁用，Agent 沿用 DSH 权限 |
| 会话内切换 Chat 和 Agent | 不支持 | 不支持 | 支持，预设仍为标准模式 |

**从 0.1.x 升级**　自 `0.2.0` 起，Chat 允许使用 DSH 提供的搜索和网页读取工具，已保存的 Chat 会话也适用。搜索词和网址可能发送给外部服务。升级前请检查 DSH 的联网设置。

### 依赖升级示例

1. **Chat**　查阅依赖库的迁移指南，分析可能影响项目的变更。
2. **Agent**　检查受影响的调用点，修改代码并运行测试。
3. **Chat**　根据已有的测试结果评估升级风险。

![在 DSH Web 的同一会话中切换 Chat 与 Agent，输入框中的草稿始终保留](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/main/.github/assets/autonomy-demo.gif)

切换时保留对话历史和未发送的草稿。

[快速开始](#快速开始) · [配置](#配置) · [兼容性](#兼容性) · [故障排查](#故障排查)

## 快速开始

先配置好 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)，并确认 Node.js 版本符合[当前 DSH 的要求](#兼容性)。以下命令会在 Web profile 中安装或更新插件，然后启动 DSH Web。

```sh
npx @deepseek-ai/dsh plugin --profile web add dsh-autonomy@latest
npx @deepseek-ai/dsh web
```

无需全局安装 `dsh`。如果 DSH Web 已在运行，先用 `Ctrl+C` 停止，再执行上面的命令。

在 DSH 0.3 中，新建会话时选择**标准模式**。插件默认为 **Agent**。如需从 Chat 开始，在发送第一条消息前切换即可。输入框上方的按钮和以下命令作用相同。

```text
/autonomy chat
/autonomy agent
```

插件按会话保存模式。刷新页面、重启 DSH 或恢复会话后，已保存的模式仍然有效。派生会话（fork）继承其历史中记录的模式。切换时保持当前模型和 DSH 预设不变。

切换到 Chat 后，新的限制适用于尚未通过执行检查的工具调用。已开始的操作可能继续执行，已有修改不会回滚。如需取消当前回合，请使用 DSH 的 **Stop** 按钮。

<details>
<summary>从本地源码安装（可选）</summary>

需要 pnpm `11.7.0`。将 `/absolute/path/to/dsh-autonomy` 替换为克隆后的项目目录绝对路径。

```sh
git clone https://github.com/JinkaiLiu/dsh-autonomy.git
cd dsh-autonomy
pnpm install
pnpm run build
npx @deepseek-ai/dsh plugin --profile web add /absolute/path/to/dsh-autonomy
npx @deepseek-ai/dsh web
```

</details>

## 工作原理

Chat 仅允许 `web_search` 和 `web_fetch`。插件从模型请求中移除其他工具的定义，并在执行时拦截对这些工具的调用，包括 `run_code`。如果 DSH 未提供联网工具，模型仍可基于已有上下文回答。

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

插件要求 Node.js `^22.19.0 || >=24.0.0`。DSH 0.3 对 Node.js 的要求更高，请使用 24.22.3 及以上的 24.x 版本，或 26.13.1 及以上版本。`dsh-autonomy 0.2.0` 支持 DSH 0.3.0-rc.2 和 rc.3。此前适配的 DSH 版本见[更新日志](CHANGELOG.md)。

DSH 使用内置聊天模式时，插件会隐藏切换按钮，`/autonomy agent` 也无法启用工作区工具。如果会话已开始，需要新建标准模式会话才能使用这些工具。

<details>
<summary>DSH Web 两种预设下的界面</summary>

| 标准模式，显示切换按钮 | 内置聊天模式，隐藏切换按钮 |
| --- | --- |
| ![标准模式下选中 Chat](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/main/.github/assets/standard-chat.png) | ![内置聊天模式下的输入框](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/main/.github/assets/native-chat.png) |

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
| Chat 无法搜索或读取链接 | 确认插件版本为 0.2.0 或更高，并检查 DSH 的搜索和网页读取服务、凭据及预设。只提供代码执行工具的预设无法在 Chat 中联网。 |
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
