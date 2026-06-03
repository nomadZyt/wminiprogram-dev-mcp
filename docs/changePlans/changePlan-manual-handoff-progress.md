# changePlan-manual-handoff-progress

## 背景

小程序测试中，用户授权、获取手机号、隐私弹窗、扫码、支付等操作常由微信系统层或真机侧处理，`miniprogram-automator` 无法可靠观测。如果测试继续执行，后续步骤容易在弹窗未处理时失败；如果只向 stderr 提示，很多 MCP 客户端又不会展示。

## 方案

在 `run_test_case` 中把人工接管作为可观测的测试状态：

- 人工等待提示同时写入 stderr、`run.log`，并在客户端提供 `progressToken` 时发送 `notifications/progress`
- 新增 `continue_test_after_manual` Tool，用于用户完成手动操作后通知 MCP 继续测试
- 保留放行文件机制，作为终端或不支持并发 tool 调用客户端的兜底方案
- `tap` 步骤文案命中授权、手机号、隐私、订阅消息、定位、相册、摄像头、扫码、支付等关键词时自动进入人工等待
- 可通过 `params.waitUserConfirm: false` 显式关闭自动等待

## 技术实现

- `waitForContinueMarker` 维护当前等待状态 `pendingManualWait`
- `get_test_run_log` 在存在等待状态时返回步骤 id、提示文案与继续方式
- `continue_test_after_manual` 创建与等待步骤一致的 marker 文件，触发原有 watcher 放行
- `run_test_case` 记录步骤时延后用例推进，避免步骤执行完后断言被写入下一个用例

## 设计决策

- 不向 stdout 输出进度，避免破坏 stdio JSON-RPC 协议
- 不依赖 MCP 客户端必须支持 progress notification；`run.log` 和 marker 文件仍是通用兜底
- 自动等待只在 `tap` 后触发，并允许 `waitUserConfirm: false` 关闭，降低误判对普通步骤的影响

## 用户向说明

- [测试用例 JSON 编写指南](../test-cases.md)
- [run_test_case](../tools/run_test_case.md)
- [continue_test_after_manual](../tools/continue_test_after_manual.md)
