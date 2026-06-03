# run_test_case

执行自动化测试用例 JSON 文件，支持单用例和多用例（`testCases` 数组）格式，按步骤调用 MCP 工具并验证断言，输出测试报告。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `filePath` | string | **是** | 测试用例 JSON 文件的绝对路径 |
| `outputDir` | string | 否 | 报告输出目录，默认在项目 `.test-runs/<用例名>-<时间>/` 下创建独立运行目录 |

## 返回

Markdown 格式的测试报告，包含：
- 步骤结果表（操作、描述、状态、耗时）
- 断言结果表（类型、状态、说明）
- 汇总信息
- 报告文件路径

## 测试用例 JSON 格式

```json
{
  "name": "登录功能测试",
  "description": "验证手机号+密码登录流程",
  "page": "/pages/login/login",
  "stopOnError": "smart",
  "testCases": [
    {
      "name": "正常登录",
      "steps": [
        { "id": 1, "action": "navigate_to", "params": { "url": "/pages/login/login" }, "description": "导航到登录页" },
        { "id": 2, "action": "start_network_capture", "params": { "clear": true }, "description": "开始抓包" },
        { "id": 3, "action": "screenshot", "params": { "waitFor": 2000 }, "description": "前置截图" },
        { "id": 4, "action": "input", "params": { "label": "手机号", "value": "13800138000" }, "description": "输入手机号" },
        { "id": 5, "action": "input", "params": { "label": "密码", "value": "Test@123456" }, "description": "输入密码" },
        { "id": 6, "action": "tap", "params": { "text": "登录" }, "description": "点击登录" },
        { "id": 7, "action": "screenshot", "params": { "waitFor": 3000 }, "description": "操作后截图" },
        { "id": 8, "action": "get_network_log", "params": { "url": "login" }, "description": "检查登录接口" },
        { "id": 9, "action": "get_page_info", "params": {}, "description": "验证页面跳转" },
        { "id": 10, "action": "get_page_data", "params": {}, "description": "验证页面数据" }
      ],
      "assertions": [
        { "stepId": 8, "type": "network", "expect": { "urlContains": "login", "status": 200 } },
        { "stepId": 9, "type": "page_path", "expect": { "path": "/pages/index/index" } },
        { "stepId": 10, "type": "page_data", "expect": { "fieldNotEmpty": "userInfo" } }
      ]
    }
  ]
}
```

## 断言类型

| type | expect 字段 | 说明 |
|------|-------------|------|
| `network` | `urlContains`, `method`, `status` | 验证网络请求 |
| `page_path` | `path` | 验证当前页面路径 |
| `page_data` | `fieldNotEmpty`, `fieldEquals` | 验证页面数据 |
| `element_exists` | `text`, `selector`, `minCount` | 验证元素存在 |
| `screenshot` | `description` | 人工检查点 |

## 人工接管机制

- 步骤 `description` 包含「【需要你操作】」或「人工接管」时：
  - `screenshot`/`snapshot` 截图前会阻塞
  - `tap` 点击成功后也会阻塞
  - 等待状态会写入 `run.log`，支持 MCP progress notification 的客户端也会收到进度通知
  - 用户完成手动操作后，调用 `continue_test_after_manual`，或在项目目录下创建放行文件（默认 `.test-cases/.mcp-continue-step-<步骤id>`）
- `tap` 文案涉及授权、手机号、隐私、订阅消息、定位、相册、摄像头、扫码、支付等不可可靠监控操作时，会自动提醒并等待人工确认
- 也可用独立 action `wait_user_confirm`，或 `params.waitUserConfirm`
- 可用 `params.waitUserConfirm: false` 关闭自动等待，用 `params.confirmMessage` 自定义提示，用 `params.maxWaitMs` 设置最长等待时间（`0` 表示不超时）
- 含「【二次提醒】」时仅 stderr 提示，不阻塞

## 查看执行进度

`run_test_case` 执行期间，进度实时写入 `logs/run.log`：

- **方式一：终端 `tail -f`**
  ```bash
  tail -f /path/to/output/logs/run.log
  ```

- **方式二：AI 轮询查询**
  ```
  用户: 帮我看看测试执行到哪了
  AI → get_test_run_log({ lines: 20 })
  ```

如果日志显示正在等待人工授权/系统弹窗：

```
AI → continue_test_after_manual({ stepId: 6 })
```

## 报告输出

执行后自动生成：
- `reports/<用例名>-report.json` — 结构化 JSON 报告
- `reports/report.md` — Markdown 完整报告
- `logs/run.log` — 实时执行日志（详见 [测试进度实时查看](../test-progress-logging.md)）
- `artifacts/screenshots/` — 自动截图
- `artifacts/snapshots/` — 页面状态 JSON 快照（详见 [screenshots 与 snapshots](../screenshots-vs-snapshots.md)）
- `artifacts/network/network.json` — 网络请求汇总

完整 JSON 格式与 action 列表见 [测试用例编写指南](../test-cases.md)。

## 示例

```json
{
  "filePath": "/path/to/miniprogram/.test-cases/login.json"
}
```
