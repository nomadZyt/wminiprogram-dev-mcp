# 测试进度实时查看方案

> 用户向说明：[docs/test-progress-logging.md](../test-progress-logging.md)

## 背景

`run_test_case` 执行期间的进度信息原本通过 `console.error` 输出到 stderr，但 **Claude Code CLI** 和 **Cursor IDE** 等 MCP 客户端通常不展示 stderr 内容，导致用户在测试执行期间完全看不到进度，只能干等最终结果。

## 解决方案

采用**"进度日志文件 + 独立查询 Tool"**的方案，兼顾实时性和兼容性。

---

## 核心机制

### 1. 进度实时写入日志文件

`run_test_case` 执行时，每步进度同时追加到输出目录的 `run.log` 文件：

```
output/
  ├── run.log              # 实时执行日志（新增）
  ├── report.md            # Markdown 测试报告
  ├── report.json          # JSON 测试报告
  ├── screenshots/         # 自动截图
  └── snapshots/           # 页面状态快照
```

**日志格式示例：**

```
=== 测试执行日志: 登录功能测试 ===
[2026-04-24T11:30:22.123Z] [run_test_case] 共 2 个用例，合计 15 个进度单元（步骤+断言）
[2026-04-24T11:30:22.234Z] [run_test_case] —— 开始用例 1/2: 正常登录（5 步, 3 条断言）——
[2026-04-24T11:30:22.345Z] [run_test_case] ▶ 用例 1/2「正常登录」步骤 1/5 id=1 开始: navigate_to — 导航到登录页 (0/15)
[2026-04-24T11:30:23.456Z] [run_test_case] ✓ 用例 1/2「正常登录」步骤 1/5 id=1 navigate_to — 完成 342ms (1/15)
[2026-04-24T11:30:23.567Z] [run_test_case] ▶ 用例 1/2「正常登录」步骤 2/5 id=2 开始: input — 输入手机号 (1/15)
[2026-04-24T11:30:24.678Z] [run_test_case] ✓ 用例 1/2「正常登录」步骤 2/5 id=2 input — 完成 156ms (2/15)
...
```

### 2. 新增 `get_test_run_log` Tool

| 属性 | 说明 |
|------|------|
| **Tool 名称** | `get_test_run_log` |
| **功能** | 读取最近一次 `run_test_case` 的执行日志 |
| **参数** | `lines?: number` — 返回最后 N 行，默认 50 |
| **返回** | 日志文件路径、总行数、指定行数的日志内容 |

**使用示例：**

```json
// 请求
{ "lines": 20 }

// 返回
日志文件: /path/to/output/run.log
总行数: 45，显示最后 20 行

[2026-04-24T11:30:22.345Z] [run_test_case] ▶ 用例 1/2「正常登录」步骤 1/5 id=1 开始: navigate_to — 导航到登录页 (0/15)
[2026-04-24T11:30:23.456Z] [run_test_case] ✓ 用例 1/2「正常登录」步骤 1/5 id=1 navigate_to — 完成 342ms (1/15)
...
```

---

## 三种查看进度的方式

### 方式一：终端 `tail -f`（最实时）

在另一个终端窗口执行：

```bash
tail -f /path/to/miniprogram/.test-cases/login-output/run.log
```

测试执行期间，新日志会实时追加显示。

**适用场景：**
- 测试执行时间较长（>30 秒）
- 需要观察每一步的耗时和结果
- 排查卡在哪一步

---

### 方式二：AI 轮询查询（最方便）

在 AI 对话中直接询问：

```
用户: 帮我看看测试执行到哪了
AI  → get_test_run_log({ lines: 20 })
AI  ← 返回最近 20 行进度
```

**适用场景：**
- 不想开多个终端
- 快速了解当前进度
- 执行结束后回顾完整过程

---

### 方式三：执行完后查看（最完整）

`run_test_case` 返回的报告末尾会包含日志路径：

```markdown
## 测试报告 — 登录功能测试
...

报告已保存: /path/to/login-output/login-report.json
测试会话报告: /path/to/login-output/report.md
执行日志: /path/to/login-output/run.log    ← 新增
```

**适用场景：**
- 事后复盘
- 排查失败原因
- 保存测试证据

---

## 技术实现

### 文件：`src/tools/test-runner.ts`

**新增全局变量：**

```typescript
let currentRunLogPath: string | null = null;
```

**新增日志追加函数：**

```typescript
async function appendRunLog(line: string): Promise<void> {
  if (!currentRunLogPath) return;
  try {
    await fs.appendFile(currentRunLogPath, line + "\n", "utf-8");
  } catch {
    // 静默忽略写入失败，避免影响测试执行
  }
}
```

**修改 `emitTestRunProgress`：**

```typescript
async function emitTestRunProgress(
  extra: RunTestCaseHandlerExtra,
  progress: number,
  total: number,
  message: string
): Promise<void> {
  const line = `[${new Date().toISOString()}] [run_test_case] ${message} (${progress}/${total})`;
  console.error(line);           // 保留 stderr 输出（兼容其他客户端）
  await appendRunLog(line);      // 新增：写入日志文件
  // ... progress notification 逻辑保持不变
}
```

**修改 `run_test_case` handler：**

```typescript
// 初始化进度日志
const outputDir = customOutputDir ?? path.join(
  path.dirname(filePath),
  path.basename(filePath, ".json") + "-output"
);
currentRunLogPath = path.join(outputDir, "run.log");
await fs.mkdir(outputDir, { recursive: true });
await fs.writeFile(currentRunLogPath, `=== 测试执行日志: ${sessionName} ===\n`, "utf-8");
```

**新增 `get_test_run_log` tool：**

```typescript
server.tool(
  "get_test_run_log",
  "获取最近一次 run_test_case 的执行日志...",
  {
    lines: z.number().optional().describe("返回最后 N 行日志，默认 50"),
  },
  async ({ lines }) => {
    // 读取 run.log 最后 N 行返回
  }
);
```

---

## 设计决策

### 为什么不用 SSE / 流式推送？

MCP SDK 支持 `SSEServerTransport` 做 Server-Sent Events 流式推送，但需要：
1. 将传输层从 stdio 改为 HTTP
2. 客户端也要支持 SSE 接收
3. 改动量大，破坏现有架构

而当前方案只需增加一个文件写入和读取，改动最小，兼容性最好。

### 为什么不用 `notifications/progress`？

MCP 协议有 `notifications/progress` 机制，但要求客户端在调用 tool 时传入 `progressToken`。目前 **Claude Code CLI** 和 **Cursor IDE** 都不支持这个字段，所以此机制无法使用。

### 为什么保留 `console.error`？

虽然当前客户端不展示 stderr，但：
1. 其他 MCP 客户端（如 Inspector、自定义客户端）可能会展示
2. 保留 stderr 作为备用输出渠道，不破坏现有行为
3. 日志文件和 stderr 双写，互不冲突

---

## 后续优化方向

1. **AI 主动轮询**：在 `run_test_case` 的 tool 描述中增加提示，引导 AI 在执行长测试时主动调用 `get_test_run_log` 展示进度
2. **WebSocket 推送**：如果未来需要更实时的进度，可以考虑在独立端口启动 WebSocket 服务推送进度
3. **进度可视化**：在 `report.md` 中增加进度时间轴图表
