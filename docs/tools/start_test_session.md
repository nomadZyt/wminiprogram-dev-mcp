# start_test_session

开启测试会话，传入测试用例 JSON 文件路径。之后所有 MCP 工具调用会自动记录进度、截图、接口数据，所有步骤完成或失败时自动生成测试报告。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `filePath` | string | **是** | 测试用例 JSON 文件的绝对路径 |
| `outputDir` | string | 否 | 报告输出目录，默认在项目 `.test-runs/<用例名>-<时间>/` 下创建独立运行目录 |

## 返回

会话信息摘要：
```
测试会话已开启
会话ID: 2026-04-24T11-30-22-123Z
测试名称: 登录功能测试
用例数: 2
总步骤数: 15
停止策略: smart
输出目录: /path/to/login-output

现在可以正常调用 MCP 工具执行测试，所有操作将自动记录。
所有步骤完成或失败时将自动生成测试报告。
```

## 停止策略

- `smart`（默认）— 页面操作失败（navigate/tap）则停止后续用例；非页面操作失败则继续
- `always` — 任何失败都停止所有后续用例
- `never` — 失败也继续执行

## 使用场景

- 手动执行测试（逐个调用 tool，而非一次性运行 JSON）
- 需要人工介入的测试场景
- 探索性测试

## 示例

```json
{
  "filePath": "/path/to/miniprogram/.test-cases/login.json",
  "outputDir": "/path/to/miniprogram/test-output"
}
```

## 与 run_test_case 的区别

| | start_test_session | run_test_case |
|--|-------------------|---------------|
| 执行方式 | 手动逐个调用 tool | 自动执行 JSON 中所有步骤 |
| 适用场景 | 探索性测试、人工介入 | 自动化回归测试 |
| 进度查看 | get_test_progress | get_test_run_log |

## 注意事项

- 已有活跃会话时无法再次启动，需先 `reset_test_session` 或等待结束
- 断开连接（`disconnect`）时会自动清除会话
