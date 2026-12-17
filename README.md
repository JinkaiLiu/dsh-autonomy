# dsh-autonomy

[![npm version](https://img.shields.io/npm/v/dsh-autonomy)](https://www.npmjs.com/package/dsh-autonomy)
[![CI](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml/badge.svg)](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml)

English | [简体中文](README.zh.md)

**Research a change and implement it in the same conversation.**

Start in [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) **Standard mode**. Use **Chat** to search the web, read documentation and discuss an approach. Switch to **Agent** and say “Go ahead with that plan.” Switch back to Chat whenever you want to talk it over. No need to repeat the context.

> **Development preview** — The published npm package (0.1.7) still blocks all tools in Chat. This branch allows web access when needed, including in sessions already saved in Chat. Review your DSH web settings before installing.

![Switch from Chat to Agent and back in DSH Web while keeping the same draft](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/main/.github/assets/autonomy-demo.gif)

*Chat → Agent → Chat, in the same session. Your unsent draft stays in place.*

| Mode | Use it for | Behavior |
| --- | --- | --- |
| **Chat** | Questions, web research, reading links | Allows only DSH's available web search and fetch tools. Blocks file, terminal and other tool calls. |
| **Agent** | Investigation, file edits, commands | Uses DSH's normal tools and agent loop, subject to its existing permissions. |

[Quick start](#quick-start) · [Configuration](#configuration) · [Compatibility](#compatibility) · [Troubleshooting](#troubleshooting)

## Quick start

You need a working DeepSeek Harness setup and Node.js `^22.19.0 || >=24.0.0`. Install the plugin into the Web profile, then start DSH Web:

```sh
npx @deepseek-ai/dsh plugin --profile web add dsh-autonomy
npx @deepseek-ai/dsh web
```

These commands use the official CLI through `npx`; a global `dsh` installation is optional. The install command adds both the host plugin and its Web control to the profile.

If DSH Web is already running, stop it with `Ctrl+C` and start it again so it can load the plugin.

On DSH 0.3, start a session in **Standard mode** and click **Chat** or **Agent** above the input. You can also use slash commands:

```text
/autonomy chat
/autonomy agent
```

The default mode is **Agent**. Each session remembers its own selection across page refreshes, DSH restarts, and session resumes. A fork inherits the mode recorded in its session history. Switching keeps your model, preset, conversation history, and unsent draft.

You can switch during an active turn. The change applies immediately to tool calls that have not passed the execution check.

> **Already-running operations:** selecting Chat lets a tool that has already started finish; it cannot undo earlier changes. Use DSH's **Stop** control if you want to cancel the active turn.

<details>
<summary>Install from a local checkout</summary>

Requires pnpm `11.7.0`. Replace `/absolute/path/to/dsh-autonomy` with the path to your cloned directory.

```sh
git clone https://github.com/JinkaiLiu/dsh-autonomy.git
cd dsh-autonomy
pnpm install
pnpm run build
npx @deepseek-ai/dsh plugin --profile web add /absolute/path/to/dsh-autonomy
npx @deepseek-ai/dsh web
```

</details>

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

Use `dsh-autonomy 0.1.7` for DSH 0.3.0-rc.2 and rc.3. DSH 0.3 requires Node.js 24.22.3+ in the 24.x line or 26.13.1+. Earlier supported DSH versions are listed in the [changelog](CHANGELOG.md).

DSH 0.3's built-in **Chat preset** works well for conversation and research. A conversation started there cannot switch to Standard mode, so the plugin hides its switch. Slash commands cannot override the preset's permissions either.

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
