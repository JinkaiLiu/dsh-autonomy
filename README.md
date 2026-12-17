# dsh-autonomy

[![npm version](https://img.shields.io/npm/v/dsh-autonomy)](https://www.npmjs.com/package/dsh-autonomy)
[![CI](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml/badge.svg)](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml)

English | [简体中文](README.zh.md)

`dsh-autonomy` is a DeepSeek Harness (DSH) plugin for controlling which tools the model can use within a session. In Standard mode, use the buttons above the input or the `/autonomy` command to switch between **Chat** and **Agent**. In Chat, the model can search the web and read links while you discuss a plan. The plugin blocks new requests to read or write files and run commands. Switching to Agent lets the model implement that plan and run tests within DSH's existing permissions. Switching preserves the conversation history, unsent draft, model and session preset.

## How the plugin works with DSH presets

In DSH 0.3, the preset cannot change after the session starts. The [built-in Chat preset](https://deepseek-harness.github.io/deepseek-harness/en/guide/deepseek-chat-import#chat-mode) supports conversation and web research. In a Standard session, the plugin can restrict tool access during discussion and restore it for code changes and tests.

| Capability | Built-in Chat | Standard | Standard with plugin |
| --- | --- | --- | --- |
| Web search and page retrieval | Supported | Supported | Available in Chat and Agent |
| File access and command execution | Disabled | Subject to DSH permissions | Disabled in Chat, subject to DSH permissions in Agent |
| Switch between Chat and Agent within a session | No | No | Yes, with the Standard preset unchanged |

**Upgrading from 0.1.x** — Starting with `0.2.0`, Chat can use the web search and fetch tools DSH provides, including in saved Chat sessions. Search terms and URLs may reach external services. Review DSH's web settings before upgrading.

### Dependency upgrade example

1. **Chat** — Read the linked migration guide and identify potentially breaking changes.
2. **Agent** — Check affected call sites, update the code and run the tests.
3. **Chat** — Assess the upgrade risk based on the test results already in the conversation.

![Switch from Chat to Agent and back in DSH Web while keeping the same draft](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/main/.github/assets/autonomy-demo.gif)

Switching preserves the conversation history and any unsent draft.

[Quick start](#quick-start) · [Configuration](#configuration) · [Compatibility](#compatibility) · [Troubleshooting](#troubleshooting)

## Quick start

Set up [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) and check [the Node.js requirements for your DSH version](#compatibility). These commands install or update the plugin in the Web profile and start DSH Web.

```sh
npx @deepseek-ai/dsh plugin --profile web add dsh-autonomy@latest
npx @deepseek-ai/dsh web
```

You don't need a global `dsh` installation. If DSH Web is running, stop it with `Ctrl+C` before running the commands above.

On DSH 0.3, start a session in **Standard mode**. The plugin defaults to **Agent**. To start in Chat, select it before sending the first message. The buttons above the input and the following commands are equivalent.

```text
/autonomy chat
/autonomy agent
```

The plugin saves the mode per session. The selection persists across page refreshes, DSH restarts and session resumes. A fork inherits the mode recorded in its history. Switching preserves the model and DSH preset.

Switching to Chat applies the new restrictions to tool calls that have yet to pass the execution check. Operations already underway may continue, and previous changes remain in place. Use **Stop** in DSH to cancel the current turn.

<details>
<summary>Optional installation from a local checkout</summary>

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

Chat allows only `web_search` and `web_fetch`. The plugin removes all other tool definitions from model requests and blocks calls to those tools at execution time, including calls to `run_code`. If DSH provides neither web tool, the model can still answer from existing context.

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

The plugin requires Node.js `^22.19.0 || >=24.0.0`. DSH 0.3 has stricter requirements, so use Node.js 24.22.3+ in the 24.x line or 26.13.1+. `dsh-autonomy 0.2.0` supports DSH 0.3.0-rc.2 and rc.3. See the [changelog](CHANGELOG.md) for earlier releases.

In DSH's built-in Chat preset, the plugin hides the switch and `/autonomy agent` cannot enable workspace tools. Once a Chat session has started, access to those tools requires a new Standard session.

<details>
<summary>DSH Web with each preset</summary>

| Standard preset with the switch | Built-in Chat preset without the switch |
| --- | --- |
| ![Chat selected in Standard mode](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/main/.github/assets/standard-chat.png) | ![Input in the built-in Chat preset](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/main/.github/assets/native-chat.png) |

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
| Chat cannot search or read a link | Check that you have version 0.2.0 or later and verify DSH's search and fetch providers, credentials and preset. Presets that expose only code execution cannot browse in Chat. |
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
