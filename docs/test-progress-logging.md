# 测试进度实时查看

`run_test_case` 执行期间，进度会写入输出目录的 **`run.log`**，并可通过 **`get_test_run_log`** 由 AI 读取。这样不依赖 MCP 客户端是否展示 stderr。

## 日志位置

默认输出目录为项目下的 `.test-runs/<用例名>-<YYYYMMDD-HHmmss>/`，例如：

```
/path/to/miniprogram/.test-runs/login-20260519-123000/
  reports/
    report.md
    report.json
  logs/
    run.log
    progress.json
  artifacts/
    screenshots/
    snapshots/
    network/network.json
```

也可通过 `run_test_case` 的 `outputDir` 参数自定义。

## 日志格式示例

```
=== 测试执行日志: 登录功能测试 ===
[2026-04-24T11:30:22.123Z] [run_test_case] 共 2 个用例，合计 15 个进度单元（步骤+断言）
[2026-04-24T11:30:22.345Z] [run_test_case] ▶ 用例 1/2「正常登录」步骤 1/5 id=1 开始: navigate_to — 导航到登录页 (0/15)
[2026-04-24T11:30:23.456Z] [run_test_case] ✓ 用例 1/2「正常登录」步骤 1/5 id=1 navigate_to — 完成 342ms (1/15)
[2026-04-24T11:30:24.000Z] [run_test_case] ⏸ 等待人工确认 — 步骤 id=6 action=tap (5/15)
```

符号含义：`▶` 步骤开始，`✓` 步骤完成，`⏸` 等待人工操作；括号内为 `(当前进度/总进度)`。

## 三种查看方式

### 1. 终端 `tail -f`（最实时）

```bash
tail -f /path/to/miniprogram/.test-runs/login-20260519-123000/logs/run.log
```

适合长时间用例、排查卡在哪一步。

### 2. AI 调用 `get_test_run_log`（最方便）

在对话中询问执行进度，AI 可调用：

```json
{ "lines": 20 }
```

返回日志路径、总行数及最后 N 行内容。详见 [get_test_run_log](./tools/get_test_run_log.md)。

如果当前正在等待人工操作，返回内容会额外显示等待步骤、提示文案，以及继续方式。

### 3. 执行结束后查看（最完整）

`run_test_case` 返回的报告末尾会包含 `run.log` 路径；也可直接打开 `report.md` 中的「执行日志」链接。

## 相关 Tool

| Tool | 说明 |
|------|------|
| [run_test_case](./tools/run_test_case.md) | 执行用例并写入 `run.log` |
| [get_test_run_log](./tools/get_test_run_log.md) | 读取最近一次执行的日志尾部 |
| [continue_test_after_manual](./tools/continue_test_after_manual.md) | 授权/弹窗等人工操作完成后继续测试 |

`start_test_session` 手动录制模式使用 [get_test_progress](./tools/get_test_progress.md)，不写 `run.log`。

## 故障排查

| 现象 | 处理 |
|------|------|
| 看不到 stderr 进度 | 正常；请用 `tail -f run.log` 或 `get_test_run_log` |
| `get_test_run_log` 无内容 | 确认 `run_test_case` 正在或刚结束执行 |
| 日志被覆盖 | 默认每次运行写入独立 `.test-runs/<名称>-<时间>/logs/run.log`；只有自定义同一 `outputDir` 时才会覆盖 |
| 等待授权后不继续 | 调用 `continue_test_after_manual`，或按日志提示 `touch` 放行文件 |

实现细节与设计决策见 [changePlan-test-progress-logging](./changePlans/changePlan-test-progress-logging.md)。
