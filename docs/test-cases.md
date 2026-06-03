# 测试用例 JSON 编写指南

通过 **`run_test_case`** 或 **`start_test_session`** 驱动自动化测试。本文说明 JSON 结构与约定；单 Tool 行为见 [docs/tools/](./tools/)。

## 文件结构

### 多用例（推荐）

```json
{
  "name": "登录功能测试",
  "description": "可选说明",
  "page": "/pages/login/login",
  "stopOnError": "smart",
  "testCases": [
    {
      "name": "正常登录",
      "steps": [ /* ... */ ],
      "assertions": [ /* ... */ ]
    }
  ]
}
```

### 单用例简写

顶层直接写 `steps`，可选写 `assertions`，无需 `testCases` 数组。

## 顶层字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `name` | string | 测试名称，用于报告与 `run.log` 标题 |
| `description` | string | 可选描述 |
| `page` | string | 可选，默认起始页面路径 |
| `stopOnError` | string | `smart`（默认）/ `always` / `never` |
| `environment` | string | 可选，`devtools` / `device` |
| `requiresDevice` | boolean | 是否依赖真机能力 |
| `manualOnly` | boolean | 是否声明为人工辅助用例 |
| `testCases` | array | 子用例列表 |
| `steps` | array | 单用例时的步骤列表 |
| `assertions` | array | 单用例时的断言列表，可选 |

### stopOnError

| 值 | 行为 |
|----|------|
| `smart` | 页面类操作（如 `navigate_to`、`tap`）失败则停止后续用例；其他失败可继续 |
| `always` | 任一步失败即停止 |
| `never` | 失败也继续 |

## 步骤（steps）

每个步骤：

```json
{
  "id": 1,
  "action": "navigate_to",
  "params": { "url": "/pages/login/login" },
  "description": "导航到登录页"
}
```

| 字段 | 必填 | 说明 |
|------|------|------|
| `id` | 是 | 唯一编号，断言通过 `stepId` 引用 |
| `action` | 是 | 见下表 |
| `params` | 否 | 与对应 MCP Tool 参数一致 |
| `description` | 否 | 报告展示；含人工接管关键字时触发阻塞 |

### 支持的 action

| action | 说明 | params 要点 |
|--------|------|-------------|
| `navigate_to` | 页面导航 | `url`, `method?` |
| `tap` | 点击 | `text?` 或 `selector?` |
| `input` | 输入 | `label?` 或 `selector?`, `value` |
| `select` | 下拉 | `label?` 或 `selector?`, `value`（选项索引） |
| `screenshot` | 截图 | `waitFor?` |
| `snapshot` | 保存页面快照 | `waitFor?` |
| `get_page_info` | 页面信息 | — |
| `get_page_data` | 页面 data | `dataPath?` |
| `wait_for_page_data` | 等待页面 data | `dataPath?`, `notEmpty?`, `equals?`, `contains?`, `timeoutMs?` |
| `get_page_stack` | 页面栈 | — |
| `get_wxml` | WXML | `selector?` |
| `get_elements` | 查找元素 | `text?` 或 `selector?` |
| `wait_for_element` | 等待元素出现 | `text?`, `textContains?`, `selector?`, `timeoutMs?` |
| `evaluate` | 执行 JS | `code`（函数体字符串） |
| `start_network_capture` | 开始抓包 | `clear?` |
| `get_network_log` | 读取抓包 | `url?`, `clear?` |
| `wait_network` | 等待接口返回 | `url?`, `method?`, `timeoutMs?`, `expectStatus?`, `required?` |
| `stop_network_capture` | 停止抓包 | — |
| `wait_user_confirm` | 等待人工确认 | `message?` |

## 断言（assertions）

```json
{
  "stepId": 8,
  "type": "network",
  "expect": { "urlContains": "login", "status": 200 }
}
```

| type | expect 常用字段 | 说明 |
|------|-----------------|------|
| `network` | `urlContains`, `method?`, `status?` | 校验 `get_network_log` 步骤结果 |
| `page_path` | `path` | 当前页面路径 |
| `page_data` | `fieldNotEmpty`, `fieldEquals` | 页面 data 字段 |
| `element_exists` | `text?`, `selector?`, `minCount?` | 元素是否存在 |
| `screenshot` | `description?` | 人工检查点，不自动判失败 |

## 人工接管

当步骤 `description` 包含 **「【需要你操作】」** 或 **「人工接管」** 时：

- `screenshot` / `snapshot`：截图前阻塞
- `tap`：点击成功后阻塞
- 等待状态会写入 `run.log`，并通过 MCP progress notification 发送给支持的客户端
- 用户完成手动操作后，调用 `continue_test_after_manual({ "stepId": <步骤id> })`，或在项目目录创建放行文件：`.test-cases/.mcp-continue-step-<步骤id>`

对于 `tap` 步骤，如果 `description`、`params.text` 或 `params.label` 涉及授权、手机号、隐私、订阅消息、定位、相册、摄像头、扫码、支付等 automator 无法可靠监控的操作，也会自动进入人工等待。可通过 `params.waitUserConfirm: false` 显式关闭。

也可使用 action **`wait_user_confirm`**，或在 `params` 中设置 `waitUserConfirm` / `confirmMessage` / `maxWaitMs`。

含 **「【二次提醒】」** 时仅 stderr 提示，不阻塞。

## 输出产物

执行 `run_test_case` 后，默认输出到 `<项目>/.test-runs/<用例名>-<YYYYMMDD-HHmmss>/`：

| 路径 | 说明 |
|------|------|
| `reports/report.md` | Markdown 完整报告 |
| `reports/report.json` | 会话 JSON 报告 |
| `reports/<用例名>-report.json` | run_test_case 结构化报告 |
| `logs/run.log` | 实时进度，见 [test-progress-logging](./test-progress-logging.md) |
| `logs/progress.json` | 当前进度 |
| `artifacts/screenshots/` | PNG，见 [screenshots-vs-snapshots](./screenshots-vs-snapshots.md) |
| `artifacts/snapshots/` | JSON 页面快照 |
| `artifacts/network/network.json` | 网络请求汇总 |

## 完整示例

见 [run_test_case](./tools/run_test_case.md) 与 [项目 README §3.5](../README.md#35-测试用例-json-示例)。

## 相关 Tool

- [run_test_case](./tools/run_test_case.md) — 一次性执行 JSON
- [start_test_session](./tools/start_test_session.md) — 手动逐步执行并录制
- [get_test_run_log](./tools/get_test_run_log.md) — 查看 `run.log`
