# Security Policy

## Supported versions

Security fixes are applied to the latest published `dsh-autonomy` release. The README names the DeepSeek Harness version against which that release was verified.

## Reporting a vulnerability

Please do not publish exploit details in a regular GitHub issue.

Use the repository's private **Report a vulnerability** form when it is available. If the form is not visible, contact the maintainer through the public GitHub profile and ask for a private reporting channel without including sensitive details in the initial message.

A useful report includes:

- affected plugin and DSH versions;
- operating system and active profile;
- a minimal reproduction;
- expected and actual policy behavior;
- whether the issue crosses a session, tool, process, or browser boundary;
- any known workaround.

Particularly relevant findings include exposing tools outside the Chat allowlist, executing a guarded tool, affecting another session's mode, loading unexpected browser code, reading workspace data, contacting the network, or accessing credentials contrary to the documented boundary.

## Scope reminder

Starting with 0.2.0, Chat allows tools named `web_search` and `web_fetch`, including in saved sessions. Earlier releases blocked all tools in Chat. DSH controls the implementations, credentials and network destinations. Only install trusted plugins and providers. The allowlist checks tool names and cannot verify what a replacement implementation does.

DSH plugins run inside the DSH process. This plugin can restrict calls passing through the DSH tool runtime, but it is not an operating-system sandbox and cannot undo work that already started. Reports about the upstream sandbox or provider behavior should be filed with the corresponding upstream project unless `dsh-autonomy` changes that behavior.
