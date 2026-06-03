# 项目文档

本目录包含 miniprogram-devtools MCP Server 的使用说明、设计决策与 Tool 参考。

## 入门

| 文档 | 说明 |
|------|------|
| [项目 README](../README.md) | 功能概览、32 个 Tool 总表、安装配置、典型流程 |
| [MCP 使用指南](../MCP_USAGE.md) | MCP 客户端配置与 Tool 快速索引 |

## 使用指南

| 文档 | 说明 |
|------|------|
| [测试用例编写](./test-cases.md) | JSON 格式、步骤 action、断言类型、人工接管 |
| [测试进度实时查看](./test-progress-logging.md) | `run.log` 与 `get_test_run_log` 的三种查看方式 |
| [screenshots 与 snapshots 职责划分](./screenshots-vs-snapshots.md) | 测试输出目录中截图与 JSON 快照的用途 |

## Tool 参考

| 文档 | 说明 |
|------|------|
| [docs/tools/](./tools/) | 每个 MCP Tool 的独立说明（参数、返回、示例） |
| [docs/tools/README.md](./tools/README.md) | Tool 文档索引（按 8 类分组） |

## 设计决策（Change Plans）

已实施的技术方案与实现细节见 [docs/changePlans/](./changePlans/)：

| 文档 | 说明 | 状态 |
|------|------|------|
| [changePlan-test-progress-logging](./changePlans/changePlan-test-progress-logging.md) | 测试进度写入 `run.log` + `get_test_run_log` | 已实施 |
| [changePlan-screenshots-vs-snapshots](./changePlans/changePlan-screenshots-vs-snapshots.md) | `screenshots/` 与 `snapshots/` 目录职责 | 已实施 |
| [changePlan-manual-handoff-progress](./changePlans/changePlan-manual-handoff-progress.md) | 授权/弹窗等人工接管进度与继续机制 | 已实施 |
| [changePlan-stability-output-v2](./changePlans/changePlan-stability-output-v2.md) | 慢接口等待、预检和输出目录 v2 | 已实施 |

用户向说明见上表「使用指南」；Change Plan 保留背景、代码片段与设计取舍，供维护者查阅。

## 开发

| 文档 | 说明 |
|------|------|
| [CLAUDE.md](../CLAUDE.md) | 仓库结构、构建命令、架构与开发约定 |
