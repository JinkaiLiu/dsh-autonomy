# dsh-autonomy

[![npm version](https://img.shields.io/npm/v/dsh-autonomy)](https://www.npmjs.com/package/dsh-autonomy)
[![CI](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml/badge.svg)](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml)

[English](README.md) | 简体中文

`dsh-autonomy` 给 DeepSeek Harness（DSH）的**标准模式**加了一个开关。你不必在对话开始前就决定，这次只是聊聊思路，还是要让 AI 动手改代码。讨论方案时，可以让 AI 联网查资料，同时禁止它读写项目文件、运行命令。方案确定后，再让它在同一段对话里改代码、跑测试。

## DSH 官方内置聊天模式和插件里的 Chat 有什么区别？

两者都能联网搜索、阅读网页，也都不能直接读写项目文件或运行命令。区别在于，**讨论到一半需要查看代码时，能不能继续用当前会话**。

- 在 DSH 0.3 中，如果选的是[内置聊天模式](https://deepseek-harness.github.io/deepseek-harness/guide/deepseek-chat-import#聊天模式)，发出第一条消息后就不能再切换到标准模式。要让 AI 查看项目代码，需要**另开一个标准模式会话**。
- 如果一开始选的是**标准模式**，点击插件的 **Chat** 只会限制 AI 能用的工具，DSH 的会话模式不变。需要查看代码时，**在原会话里切回 Agent** 即可。AI 仍然受 DSH 的权限设置约束。

### 以升级依赖为例

查阅迁移指南时，你发现新版移除了一个接口。接下来，你想确认项目里还有哪些地方在用它。

| 会话设置 | 查阅迁移指南时 | 需要检查项目代码时 |
| --- | --- | --- |
| 内置聊天模式 | 可以读网页，不能读项目文件 | 另开一个标准模式会话 |
| 标准模式 | 能否读取项目文件取决于 DSH 的权限设置 | 在当前会话中检查 |
| 标准模式 + 插件 | 选 **Chat**，只查资料，不读项目文件 | 切到 **Agent**，直接检查刚才提到的接口 |

检查完成后，可以切回 Chat，结合检查结果讨论升级方案。对话历史和未发送的草稿都会保留。

### 会话中的切换记录

支持自定义命令展示的 DSH 客户端会在对话中标出每次切换的位置。标记表示从这里开始限制或恢复工具访问，已经开始的操作仍可能继续。

![先用 Chat 读取网页标题，切到 Agent 修改本地链接文字，再切回 Chat 查看改动](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/v0.2.1/.github/assets/autonomy-demo.gif)

[观看 MP4（约 22 秒）](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/v0.2.1/.github/assets/autonomy-demo.mp4) · DSH Web 0.3.0-rc.4 实录。模型回复由脚本提供，网页读取和文件修改由 DSH 实际执行。

**0.2.1 更新**　修复了 0.2.0 在 DSH 标准模式下可能误拦截联网搜索和网页读取的问题，并在对话中标出模式切换的位置。使用下方命令即可从旧版升级。

[快速开始](#快速开始) · [配置](#配置) · [兼容性](#兼容性) · [故障排查](#故障排查)

## 快速开始

**从 0.1.x 升级**　自 `0.2.0` 起，Chat 允许使用 DSH 提供的搜索和网页读取工具，已保存的 Chat 会话也适用。搜索词和网址可能发送给外部服务。升级前请检查 DSH 的联网设置。

先配置好 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)，并确认 Node.js 版本符合[当前 DSH 的要求](#兼容性)。以下命令会在 Web profile 中安装或更新插件，然后启动 DSH Web。

```sh
npx @deepseek-ai/dsh plugin --profile web add dsh-autonomy@latest
npx @deepseek-ai/dsh web
```

无需全局安装 `dsh`。如果 DSH Web 已在运行，先用 `Ctrl+C` 停止，再执行上面的命令。

新建会话时，先在 DSH 里选择**标准模式**。插件默认选中 **Agent**。如果想先讨论方案，在发送第一条消息前点击输入框上方的 **Chat** 即可。也可以用下面两条命令切换。

```text
/autonomy chat
/autonomy agent
```

每个会话都会记住上次的选择。刷新页面、重启 DSH 或恢复会话后，这个选择仍然有效。派生会话（fork）沿用分叉时的选择。切换 Chat 和 Agent 不会更换模型或 DSH 预设。

切到 Chat 后，插件会拦截尚未通过执行检查的文件读写和命令执行请求。已经开始的操作可能继续执行，之前的修改也会保留。要中断当前任务，请使用 DSH 的 **Stop** 按钮。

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

插件要求 Node.js `^22.19.0 || >=24.0.0`。DSH 0.3 对 Node.js 的要求更高，请使用 24.22.3 及以上的 24.x 版本，或 26.13.1 及以上版本。`dsh-autonomy 0.2.1` 支持 DSH 0.3.0-rc.2、rc.3 和 rc.4。此前适配的 DSH 版本见[更新日志](CHANGELOG.md)。

在 DSH 的内置聊天模式下，插件会隐藏切换按钮。`/autonomy agent` 也无法将这个会话改为标准模式。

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
| Chat 无法搜索或读取链接 | 如果使用 0.2.0，请先升级到 0.2.1，再检查 DSH 的搜索和网页读取服务、凭据及预设。只提供代码执行工具的预设无法在 Chat 中联网。 |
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
