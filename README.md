# dsh-autonomy

[![npm version](https://img.shields.io/npm/v/dsh-autonomy)](https://www.npmjs.com/package/dsh-autonomy)
[![CI](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml/badge.svg)](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml)

English | [简体中文](README.zh.md)

**Switch between talking through a plan and putting it into action, all in one conversation.**

## DSH already has Chat. Why install a plugin?

If you just want to ask questions and look things up, [the built-in Chat mode in DeepSeek Harness (DSH)](https://deepseek-harness.github.io/deepseek-harness/en/guide/deepseek-chat-import#chat-mode) is enough. What if halfway through that conversation you're ready to say “Go ahead and make those changes”?

DSH 0.3 locks in your preset once the conversation starts. In Chat, the assistant can't edit your code. In Standard, it may read files or run commands within your permissions while you're still weighing your options.

**With `dsh-autonomy`, you decide when the assistant can work on your project.** Start in Standard mode. Click **Chat** to block new file operations and commands. Click **Agent** to restore the tools DSH permits. Switch back to Chat to discuss the results without losing the conversation.

| What you want to do | Built-in Chat | Standard | Standard + plugin |
| --- | --- | --- | --- |
| Search the web and read links | Yes | Yes | Chat and Agent (development build) |
| Block file access and commands while you talk | Already blocked | Depends on permissions | Click **Chat** |
| Edit code and run tests after the discussion | Start a new Standard session | Within your permissions | Click **Agent** in the same session |

> **Version note** — The **0.1.7** npm release includes the switch but blocks all tools in Chat. To browse in Chat, [install the development build](#install-the-development-build). It also hides the switch in DSH's built-in Chat preset. Review DSH's web settings before upgrading, since saved Chat sessions also gain access to available web tools.

## Try it in one conversation

1. **Chat** — “Read this library's migration guide. Which changes might affect us?”
2. **Agent** — “Check the project against that guide, fix any incompatibilities and run the tests.”
3. **Chat** — “Based on those results, what are the risks of shipping today versus next week?”

![Switch from Chat to Agent and back in DSH Web while keeping the same draft](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/main/.github/assets/autonomy-demo.gif)

*Chat → Agent → Chat. Even your unsent draft stays in place.*

[Quick start](#quick-start) · [Configuration](#configuration) · [Compatibility](#compatibility) · [Troubleshooting](#troubleshooting)

## Quick start

Set up [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) and check [the Node.js requirements for your DSH version](#compatibility). These commands install the **npm release** into the Web profile and start DSH Web.

```sh
npx @deepseek-ai/dsh plugin --profile web add dsh-autonomy
npx @deepseek-ai/dsh web
```

You don't need a global `dsh` installation. If DSH Web is running, stop it with `Ctrl+C` before running the commands above.

On DSH 0.3, start a session in **Standard mode**. The plugin defaults to **Agent**, so click **Chat** above the input before sending your first message if you want to discuss the plan first. You can also use slash commands.

```text
/autonomy chat
/autonomy agent
```

Each session remembers its selection across page refreshes, DSH restarts and session resumes. A fork inherits the selection recorded in its history. Switching keeps your model and DSH preset in place.

> **Use Stop to cancel the active turn.** Switching to Chat blocks non-web tool calls that haven't passed the execution check. Operations already underway can finish, and earlier changes stay in place.

### Install the development build

Requires pnpm `11.7.0`. Replace `/absolute/path/to/dsh-autonomy` with the path to your cloned directory.

```sh
git clone https://github.com/JinkaiLiu/dsh-autonomy.git
cd dsh-autonomy
pnpm install
pnpm run build
npx @deepseek-ai/dsh plugin --profile web add /absolute/path/to/dsh-autonomy
npx @deepseek-ai/dsh web
```

## How it works

Chat keeps only `web_search` and `web_fetch` when DSH offers them. It hides other tools from the model and blocks their execution. If neither web tool is available, Chat can still answer from existing context. It never enables code execution (`run_code`) to reach the web.

Agent mode restores DSH's usual tool access and agent loop. DSH's sandbox and permission policies continue to apply in both modes.

Every successful switch is saved through DSH's built-in session command log. The Web control and host behavior use that same record to recover the selected mode.

Searching and reading pages can add tokens or provider charges. The plugin sets no usage or spending limit.

## Configuration

No configuration is needed. To start sessions in Chat mode when they have no saved selection, update the installed `autonomy` entry in your Web profile's `cordis.patch.yml`:

```yaml
- id: autonomy
  config:
    defaultMode: chat
```

| Option | Default | Purpose |
| --- | --- | --- |
| `defaultMode` | `agent` | Mode used when the session has no saved selection. Accepts `chat` or `agent`. |
| `chatGuidance` | Built-in Chat instruction | System instruction added in Chat mode. |
| `denyMessage` | Built-in tool denial message | Error returned when a tool call is blocked in Chat mode. |

Changing `defaultMode` keeps existing sessions' saved selections. Customizing the messages does not change the tool restrictions.

## Compatibility

The plugin requires Node.js `^22.19.0 || >=24.0.0`. DSH 0.3 has stricter requirements, so use Node.js 24.22.3+ in the 24.x line or 26.13.1+. Both `dsh-autonomy 0.1.7` and the development build support DSH 0.3.0-rc.2 and rc.3. See the [changelog](CHANGELOG.md) for earlier releases.

If you already sent a message in DSH's built-in Chat preset, even `/autonomy agent` cannot give that session workspace tools. Start a new Standard session.

<details>
<summary>Compare the two presets in DSH Web</summary>

| Standard preset with the switch | Native Chat preset without the switch |
| --- | --- |
| ![Chat selected in Standard mode](.github/assets/standard-chat.png) | ![Native Chat without duplicate controls](.github/assets/native-chat.png) |

</details>

<details>
<summary>Earlier DSH releases covered by CI</summary>

- `0.1.0-rc.6` and `0.1.0-rc.7`
- `0.1.1-rc.2`
- `0.1.2-rc.1`
- `0.1.7-alpha.2` and `0.1.7-rc.2`

</details>

Scheduled CI also checks the exact versions published under DSH's `latest`, `next`, and `alpha` tags. This plugin is an MVP for DSH's developer preview; upstream changes may require plugin updates.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The switch is missing | Check that you are in Standard mode and installed into the `web` profile. Restart DSH Web and refresh the browser. |
| Chat cannot search or read a link | Check the plugin version and DSH's search and fetch providers, credentials and preset. Presets that expose only code execution cannot browse in Chat. |
| `unknown command: /autonomy` | The browser control loaded but the host plugin did not. Stop old DSH processes and restart the same profile. |
| The default port is occupied | Stop the older process or use `npx @deepseek-ai/dsh web --port 3081`. |
| A GitHub-source install asks for build approval | Allow the package's `prepare` script in that profile, or install the prebuilt npm release. |

If the issue persists, [open an issue](https://github.com/JinkaiLiu/dsh-autonomy/issues) with the DSH and plugin versions, install command, active profile, operating system, and first relevant host error. For security reports, follow [SECURITY.md](SECURITY.md).

## Uninstall

Remove the plugin from the profile where you installed it, then restart DSH Web:

```sh
npx @deepseek-ai/dsh plugin --profile web remove dsh-autonomy
npx @deepseek-ai/dsh web
```

Historical `/autonomy` commands remain in the session log and have no effect after removal.

## Permissions and data

DSH can send search terms and URLs to providers or websites in Chat. Some fetch providers can also reach localhost and intranet addresses. Keep secrets out of queries and links. Switching modes retains earlier context, including file contents already in the conversation.

The plugin records mode changes in DSH's existing session log and creates no separate database or configuration directory. The host plugin does not make network requests, collect telemetry, access provider credentials, or read or write workspace files. The browser control sends mode commands to the local DSH command service; each command affects only its selected session.

Like other Cordis plugins, it runs with the privileges of the DSH host process. Review the source before installing it in an environment with sensitive data.

## Contributing

From a local checkout, run:

```sh
pnpm install
pnpm run check
pnpm run pack:check
```

`check` runs type checking, host and client tests, and a production build. CI also validates package contents and exercises installation, Web loading, and removal in an isolated profile. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and compatibility checks.

This plugin grew out of the workflow proposed in [DeepSeek Harness Discussion #1644](https://github.com/deepseek-ai/deepseek-harness/discussions/1644).

## License

[MIT](LICENSE).
