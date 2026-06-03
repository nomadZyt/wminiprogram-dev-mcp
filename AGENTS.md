# AGENTS.md

本文件为在仓库内协作的 AI / 开发者提供项目上下文。

## 项目概述

**miniprogram-devtools MCP Server**（npm 包名 `wminiprogram-dev-mcp`）：基于 [Model Context Protocol](https://modelcontextprotocol.io) 的 Stdio Server，通过 `miniprogram-automator` 连接微信开发者工具，向 AI 客户端暴露 32 个 Tool（连接、页面感知、交互、导航、evaluate、抓包、自动化测试、真机调试）。

## 构建与开发

```bash
npm install
npm run build    # tsc → dist/
npm start        # node dist/index.js
npm run dev      # tsx src/index.ts，免编译
```

- **模块**：ESM（`package.json` 中 `"type": "module"`）
- **入口**：`src/index.ts` → `dist/index.js`
- **测试**：`npm test` 仍为占位，无正式单测套件

## 目录结构

```
src/
  index.ts                 # MCP Server 入口，注册各 register*Tools
  connection.ts            # ConnectionManager 单例
  test-session.ts          # TestSessionManager（会话、截图、快照、报告）
  device-remote.ts         # 真机调试
  types.ts
  tools/
    connect.ts             # ping 在 index.ts；connect / disconnect
    screenshot.ts
    page-info.ts           # get_page_stack / get_page_info / get_page_data / get_wxml
    snapshot.ts
    interact.ts            # tap / input / select / get_elements
    navigate.ts
    evaluate.ts
    network.ts
    test-runner.ts         # run_test_case、validate_test_case、get_test_run_log、continue_test_after_manual
    test-session-tools.ts  # start_test_session / get_test_progress / reset_test_session
    device-connect.ts
docs/
  README.md                # 文档索引
  test-cases.md            # 测试 JSON 指南
  test-progress-logging.md
  screenshots-vs-snapshots.md
  tools/                   # 每个 Tool 一篇
  changePlans/             # 已实施方案记录
```

## 架构要点

```
AI 客户端 ── JSON-RPC / stdio ──► McpServer (dist/index.js)
                                      │
                                      ▼
                              miniprogram-automator
                                      │
                                      ▼
                              微信开发者工具 CLI → 小程序运行时
```

- **传输**：`StdioServerTransport`；禁止向 stdout 打日志，使用 `console.error`
- **连接**：`ConnectionManager` 单项目单连接
- **测试**：`run_test_case` 解析 JSON 步骤；进度写 `logs/run.log`；报告含 `reports/` 与 `artifacts/`

## 文档

| 路径 | 用途 |
|------|------|
| [README.md](./README.md) | 用户向完整说明 |
| [MCP_USAGE.md](./MCP_USAGE.md) | MCP 配置与 Tool 索引 |
| [docs/README.md](./docs/README.md) | 文档目录索引 |
| [docs/tools/](./docs/tools/) | Tool 参考 |
| [docs/changePlans/](./docs/changePlans/) | 设计决策与实现记录 |

修改 Tool 行为时，同步更新对应 `docs/tools/<name>.md` 及 README 工具表（如有参数变更）。

## 开发约定

1. 新 Tool 在 `src/tools/` 中实现，并在 `src/index.ts` 中 `register*Tools(server)`
2. 参数校验使用 SDK 自带的 zod schema（与现有 tools 一致）
3. 错误与诊断信息走 stderr
4. 测试用例 JSON 的 action 与 MCP Tool 名对齐，逻辑集中在 `test-runner.ts` 的 `executeStep`
