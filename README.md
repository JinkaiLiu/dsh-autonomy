# dsh-autonomy

[![npm version](https://img.shields.io/npm/v/dsh-autonomy)](https://www.npmjs.com/package/dsh-autonomy)
[![CI](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml/badge.svg)](https://github.com/JinkaiLiu/dsh-autonomy/actions/workflows/ci.yml)

English | [简体中文](README.zh.md)

`dsh-autonomy` adds a **Chat**/**Agent** switch to Standard mode in DeepSeek Harness (DSH). You don’t have to decide up front whether a discussion will turn into a code change. In Chat, the assistant can search the web and read links without access to project files or the terminal. Switch to Agent when you’re ready to make changes and run tests in the same conversation.

## How Chat in dsh-autonomy differs from DSH’s built-in Chat mode

Both let the assistant search the web and read links. Neither allows it to read or edit project files or run commands. The difference is what happens when you need to check the code.

- **DSH’s [built-in Chat mode](https://deepseek-harness.github.io/deepseek-harness/en/guide/deepseek-chat-import#chat-mode)** is a session preset. DSH 0.3 locks the preset after your first message. To work with project files, **start a new Standard session**.
- **The plugin’s Chat switch** limits which tools the assistant can use in a Standard session. Switch back to **Agent** to work on the code **in the same session**. DSH’s usual permissions still apply.

### Upgrading a dependency

You’re reading a migration guide and notice that the next release drops a method. Does your code still call it?

| Session setup | While reading the guide | To find calls to that method |
| --- | --- | --- |
| Built-in Chat | Web access, no project files | Start a new Standard session |
| Standard | File access depends on DSH permissions | Check the project in this session |
| Standard with dsh-autonomy | Select **Chat** to keep project files off limits | Switch to **Agent** in the same session |

Switch back to Chat to discuss the findings. The results stay in the conversation, and any unsent text stays in the input box.

### Mode changes in the conversation

On clients that support custom command rendering, a marker shows where each switch took effect. A switch changes which tools can run next. It does not cancel work already in progress.

![Chat reads a page title, Agent updates the link text in a local file, then Chat reviews the change](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/v0.2.1/.github/assets/autonomy-demo.gif)

[Watch the MP4 (22 seconds)](https://raw.githubusercontent.com/JinkaiLiu/dsh-autonomy/v0.2.1/.github/assets/autonomy-demo.mp4) · Recorded in DSH Web 0.3.0-rc.4 with scripted model responses. DSH fetched the live page and edited the file in a sample workspace.

**Version 0.2.1** restores web search and link reading in Standard sessions where 0.2.0 hid those tools. It also marks mode changes in the conversation. Use the commands below to upgrade.

[Quick start](#quick-start) · [Configuration](#configuration) · [Compatibility](#compatibility) · [Troubleshooting](#troubleshooting)

## Quick start

**Upgrading from 0.1.x** — Starting with `0.2.0`, Chat can use the web search and fetch tools DSH provides, including in saved Chat sessions. Search terms and URLs may reach external services. Review DSH's web settings before upgrading.

Set up [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) and check [the Node.js requirements for your DSH version](#compatibility). These commands install or update the plugin in the Web profile and start DSH Web.

```sh
npx @deepseek-ai/dsh plugin --profile web add dsh-autonomy@latest
npx @deepseek-ai/dsh web
```

You don't need a global `dsh` installation. If DSH Web is running, stop it with `Ctrl+C` before running the commands above.

In DSH 0.3, start a **Standard** session. The plugin defaults to **Agent**. To begin in Chat, click **Chat** above the input before sending your first message. You can also switch with either of these commands.

```text
/autonomy chat
/autonomy agent
```

Each session remembers your selection across reloads and restarts. A fork inherits the selection at the point where it branches off. Switching between Chat and Agent leaves the model and DSH preset unchanged.

Switching to Chat blocks file operations and commands that haven’t passed the execution check. Work already in progress may continue, and earlier changes remain in place. To cancel the current turn, use **Stop** in DSH.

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

The plugin requires Node.js `^22.19.0 || >=24.0.0`. DSH 0.3 has stricter requirements, so use Node.js 24.22.3+ in the 24.x line or 26.13.1+. `dsh-autonomy 0.2.1` supports DSH 0.3.0-rc.2, rc.3 and rc.4. See the [changelog](CHANGELOG.md) for earlier releases.

The plugin hides the switch in DSH’s built-in Chat mode. Running `/autonomy agent` in that session cannot change its preset to Standard.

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
| Chat cannot search or read a link | If you use 0.2.0, upgrade to 0.2.1. Check DSH's search and fetch providers, credentials and preset. Presets that expose only code execution cannot browse in Chat. |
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
