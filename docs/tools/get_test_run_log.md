# get_test_run_log

获取最近一次 `run_test_case` 的执行日志。测试执行期间可通过此工具查看实时进度。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `lines` | number | 否 | 返回最后 N 行日志，默认 50 |

## 返回

```
日志文件: /path/to/output/logs/run.log
总行数: 45，显示最后 20 行

当前状态: 等待人工操作完成
等待步骤: id=6 action=tap
提示: 点击授权登录；检测到该步骤可能涉及授权、系统弹窗等 automator 无法可靠监控的操作。
继续方式: 调用 continue_test_after_manual({ stepId: 6 })，或执行 touch "/path/to/project/.test-cases/.mcp-continue-step-6"

[2026-04-24T11:30:22.123Z] [run_test_case] ▶ 用例 1/2「正常登录」步骤 1/5 id=1 开始: navigate_to — 导航到登录页 (0/15)
[2026-04-24T11:30:23.456Z] [run_test_case] ✓ 用例 1/2「正常登录」步骤 1/5 id=1 navigate_to — 完成 342ms (1/15)
...
```

## 使用场景

- 测试执行期间查看当前进度
- 排查卡在哪一步
- 查看是否正在等待人工授权/系统弹窗，并获取继续命令
- 事后复盘执行过程

## 示例

```json
{ "lines": 20 }
```

## 注意事项

- 仅在 `run_test_case` 执行期间或刚结束后有效
- 如果测试已结束很久，日志文件可能已被新测试覆盖
- 也可直接在终端用 `tail -f output/logs/run.log` 实时查看
