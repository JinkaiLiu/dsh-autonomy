---
updated: 2026-12-17T10:33:27+01:00
agent: codex
phase: 收尾
---
## 目标
发布 dsh-autonomy 0.2.0，让用户可在同一 DSH 标准会话中切换联网讨论与执行，普通安装即可使用。

## 已完成
- PR #11、#13 解决旧版兼容和 DSH 0.3 安装限制。0.1.7 已发布并核验。
- PR #14 已合并，Chat 仅允许 DSH 提供的 web_search 和 web_fetch，官方聊天预设下隐藏切换按钮。
- PR #15 已合并，重写中英文 README，说明工具权限、模式区别和切换流程。
- 0.2.0 已同步更新两版 README、更新日志和安全说明，补充已有 Chat 会话的联网变化。
- 本地构建、打包和发布预演通过。在 DSH 0.3.0-rc.3 隔离配置中从 0.1.7 升级并验证工具权限。
- 用候选包通过 DSH 的 web_search 接入 Bing 搜索并用 web_fetch 读取结果链接。未使用 DeepSeek 付费接口。

## 进行中
- 准备 0.2.0 发布 PR，线上检查通过后合并并发布。

## 卡点 / 待我决定
- 已回复 Issue #12，请用户通过 Windows 桌面端插件管理器验证 0.1.7 的安装和模式切换，等待反馈。

## 下一步
1. 运行 `gh pr checks codex/release-020`，核对兼容性及安装测试后发布并校验 npm 和 GitHub 包。
2. 查看 GitHub Issue #12 的 Windows 桌面端反馈。
3. 上游升级时先验证 npm 现有包，纯 CI 问题通过 PR 处理。
