# MCP 使用指南

面向 **Claude Code、Cursor** 等 MCP 客户端的快速配置与 Tool 索引。完整说明见 [README.md](./README.md)。

## 前置条件

1. 已安装并打开 **微信开发者工具**
2. 设置 → 安全设置 → **开启服务端口**
3. 可运行的小程序项目路径
4. Node.js 18+

## 安装

```bash
git clone https://github.com/nomadZyt/wminiprogram-dev-mcp.git
cd wminiprogram-dev-mcp
npm install
npm run build
```

发布到 npm 后也可通过 npx 启动（包名 `wminiprogram-dev-mcp`）。

## 客户端配置

### Codex

```bash
codex mcp add miniprogram-devtools -- npx -y wminiprogram-dev-mcp@latest
```

或指向本地构建产物：

```bash
codex mcp add miniprogram-devtools -- node /absolute/path/to/wminiprogram-dev-mcp/dist/index.js
```

### Claude Code

```bash
claude mcp add --scope user miniprogram-devtools -- npx -y wminiprogram-dev-mcp@latest
```

### Cursor

在 Cursor `mcp.json` 中加入：

```json
{
  "mcpServers": {
    "miniprogram-devtools": {
      "command": "node",
      "args": ["/absolute/path/to/wminiprogram-dev-mcp/dist/index.js"]
    }
  }
}
```

已发布到 npm 时可将 `command` / `args` 改为：

```json
{
  "command": "npx",
  "args": ["-y", "wminiprogram-dev-mcp@latest"]
}
```

重启客户端后执行 **`ping`** 验证 Server 在线。

## 典型流程

```
ping → connect(projectPath) → … 调试/测试 … → disconnect
```

| 场景 | 流程要点 |
|------|----------|
| 基础调试 | `screenshot` / `tap` / `input` / `snapshot` |
| 接口验证 | `start_network_capture` → 操作 → `wait_network` / `get_network_log` → `stop_network_capture` |
| 自动化测试 | 按 [docs/test-cases.md](./docs/test-cases.md) 编写 JSON → `validate_test_case` 预检 → `run_test_case`；遇授权/弹窗用 `continue_test_after_manual` |
| 真机 | `enable_remote_debug` → `check_remote_connection` |

## Tool 快速索引（32 个）

详细参数与示例见 [docs/tools/](./docs/tools/)。

| 类别 | Tools |
|------|--------|
| 连接 | `ping`, `connect`, `disconnect` |
| 页面感知 | `screenshot`, `get_page_stack`, `get_page_info`, `get_page_data`, `wait_for_page_data`, `get_wxml`, `snapshot` |
| 交互 | `tap`, `input`, `select`, `get_elements`, `wait_for_element` |
| 导航 | `navigate_to` |
| 代码 | `evaluate` |
| 网络 | `start_network_capture`, `get_network_log`, `wait_network`, `stop_network_capture` |
| 测试 | `run_test_case`, `validate_test_case`, `start_test_session`, `get_test_progress`, `get_test_run_log`, `continue_test_after_manual`, `reset_test_session` |
| 真机 | `enable_remote_debug`, `check_remote_connection`, `disable_remote_debug`, `get_remote_debug_status` |

## 文档导航

| 文档 | 说明 |
|------|------|
| [README.md](./README.md) | 功能特点、输出格式、架构、故障排查 |
| [docs/README.md](./docs/README.md) | 文档总索引 |
| [docs/test-cases.md](./docs/test-cases.md) | 测试 JSON 编写 |
| [docs/test-progress-logging.md](./docs/test-progress-logging.md) | 测试进度与 `run.log` |
| [docs/screenshots-vs-snapshots.md](./docs/screenshots-vs-snapshots.md) | 测试输出目录说明 |
| [docs/tools/](./docs/tools/) | 每个 Tool 单独文档 |

## 注意事项

- **stdout 仅用于 MCP 协议**；Server 日志请走 stderr（`console.error`）
- 同一时间只连接一个小程序项目
- `reLaunch` 后需重新 `start_network_capture`
- 真机调试需 `miniprogram-automator` 2.7.3+
