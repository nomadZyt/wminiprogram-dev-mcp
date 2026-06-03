# miniprogram-devtools MCP Server

微信小程序开发者工具的 MCP Server,让 AI 能连接、观察、操作微信小程序,完成页面调试、网络抓包、自动化测试等一系列开发工作。

---

## 一、特点

- **协议标准化** — 基于 [Model Context Protocol](https://modelcontextprotocol.io) 的 Stdio Server,任何支持 MCP 的客户端(Claude Code、Cursor 等)都能直接接入
- **全链路可观测** — 页面截图、页面栈、页面 data、WXML 结构、网络请求全部可读,一行命令即可固化快照
- **语义化元素定位** — 支持按 **文本内容**(如「登录」)或 **标签名**(如「手机号」)定位元素,无需知道 CSS 选择器即可完成点击、输入、下拉选择
- **运行时 JS 注入** — 通过 `evaluate` 在小程序 App 层执行任意函数体,例如读取全局 data、改写 storage、拦截 wx.request
- **网络抓包开箱即用** — 自动注入拦截器,请求发出即记录 `pending`,返回后更新状态,支持慢接口等待和失败诊断
- **自动化测试引擎** — 以 JSON 文件声明用例,自动执行步骤、运行断言、生成 Markdown 报告;支持智能停止策略、授权/弹窗等人工接管阻塞点
- **真机调试接入** — 一键开启/关闭真机调试模式,查询扫码连接状态
- **实时执行日志** — 测试执行期间日志写入 `run.log`,支持 `tail -f` 或 `get_test_run_log` 查询进度;人工等待状态也会写入日志

---

## 二、工具

共 32 个工具,分 8 个类别。

### 1. 连接管理

| Tool | 说明 | 关键参数 |
|------|------|---------|
| `ping` | 测试 Server 通信 | — |
| `connect` | 连接到开发者工具并打开项目 | `projectPath`(必填)、`cliPath?`、`port?` |
| `disconnect` | 断开连接 | — |

### 2. 页面感知

| Tool | 说明 | 关键参数 |
|------|------|---------|
| `screenshot` | 截取当前页面 PNG | `waitFor?` 默认 3000ms |
| `get_page_stack` | 获取页面栈 | — |
| `get_page_info` | 获取页面路径、query、尺寸、滚动位置 | — |
| `get_page_data` | 获取页面 data | `dataPath?` 如 `'list[0].name'` |
| `wait_for_page_data` | 等待页面 data 满足条件 | `dataPath?`、`notEmpty?`、`equals?`、`contains?` |
| `get_wxml` | 获取 WXML 结构 | `selector?` |
| `snapshot` | 一键保存截图 + 页面栈 + pageInfo + pageData + WXML | `waitFor?` |

### 3. 交互操作

| Tool | 说明 | 关键参数 |
|------|------|---------|
| `tap` | 点击元素 | `text?` / `textContains?` / `selector?`、`within?`、`index?` |
| `input` | 输入文本 | `label?` 或 `selector?`、`value` |
| `select` | 选择下拉项 | `label?` 或 `selector?`、`value`(索引) |
| `get_elements` | 获取匹配元素信息 | `text?` 或 `selector?` |
| `wait_for_element` | 等待元素出现 | `selector?`、`text?`、`textContains?`、`timeoutMs?` |

定位策略:`text` 匹配 view/button/text/navigator/label 的 innerText;`label` 先找含标签文本的容器,再在其内部查 input/picker。

### 4. 页面导航

| Tool | 说明 | 关键参数 |
|------|------|---------|
| `navigate_to` | 页面导航 | `url?`、`method?` |

`method` 可选:`navigateTo`(默认)/`redirectTo`/`switchTab`/`reLaunch`/`navigateBack`。

### 5. 自定义代码

| Tool | 说明 | 关键参数 |
|------|------|---------|
| `evaluate` | 在小程序 App 层执行 JS | `code`(函数体字符串) |

### 6. 网络抓包

| Tool | 说明 | 关键参数 |
|------|------|---------|
| `start_network_capture` | 开始抓包(注入 wx.request 拦截器) | `clear?` 默认 true |
| `get_network_log` | 读取抓包日志 | `url?` 正则、`clear?` |
| `wait_network` | 等待慢接口返回/失败/超时 | `url?`、`method?`、`timeoutMs?`、`expectStatus?` |
| `stop_network_capture` | 停止抓包,恢复原始 wx.request | — |

注意:`reLaunch` 或小程序重启会使拦截器失效,需重新调用 `start_network_capture`。

### 7. 自动化测试

| Tool | 说明 | 关键参数 |
|------|------|---------|
| `run_test_case` | 执行测试用例 JSON,生成报告 | `filePath`、`outputDir?` |
| `validate_test_case` | 预检测试 JSON | `filePath` |
| `start_test_session` | 开启测试会话,自动记录后续操作 | `filePath`、`outputDir?` |
| `get_test_progress` | 查询测试执行进度 | — |
| `get_test_run_log` | 读取测试实时日志 | `lines?` 默认 50 |
| `continue_test_after_manual` | 人工授权/弹窗完成后继续测试 | `stepId?`、`releaseFile?` |
| `reset_test_session` | 强制清理测试会话 | — |

停止策略(`stopOnError`):`smart`(默认,页面操作失败才停)/`always`/`never`。

### 8. 真机调试

| Tool | 说明 | 关键参数 |
|------|------|---------|
| `enable_remote_debug` | 启用真机调试(显示二维码) | `auto?` |
| `check_remote_connection` | 检查扫码连接状态 | — |
| `disable_remote_debug` | 关闭真机调试 | — |
| `get_remote_debug_status` | 获取状态 JSON | — |

---

## 三、如何使用

### 3.1 前置条件

1. 已安装并打开 **微信开发者工具**
2. 开发者工具 → 设置 → 安全设置 → **开启服务端口**
3. 已有一个可运行的小程序项目
4. Node.js 环境(建议 18+)

### 3.2 安装与启动

```bash
git clone https://github.com/nomadZyt/wminiprogram-dev-mcp.git
cd wminiprogram-dev-mcp
npm install
npm run build      # 编译 TypeScript → dist/
npm start          # 或 node dist/index.js
```

开发模式(免编译):
```bash
npm run dev        # tsx src/index.ts
```

### 3.3 客户端接入

在 Claude Code / Cursor 等客户端的 MCP 配置中加入:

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

重启客户端后通过 `/mcp` 确认 `miniprogram-devtools` 已上线。

### 3.4 典型流程

**基础调试**
```
ping → connect → screenshot → tap / input → get_page_info → snapshot → disconnect
```

**接口验证**
```
connect → navigate_to → start_network_capture → tap → get_network_log → stop_network_capture → disconnect
```

**自动化测试**
```
connect → run_test_case(filePath) → 期间可 get_test_run_log 查进度 → 遇人工授权时 continue_test_after_manual → 自动生成 report.md / report.json → disconnect
```

### 3.5 测试用例 JSON 示例

```json
{
  "name": "登录功能测试",
  "page": "/pages/login/login",
  "stopOnError": "smart",
  "testCases": [
    {
      "name": "正常登录",
      "steps": [
        { "id": 1, "action": "navigate_to", "params": { "url": "/pages/login/login" } },
        { "id": 2, "action": "start_network_capture", "params": { "clear": true } },
        { "id": 3, "action": "input", "params": { "label": "手机号", "value": "13800138000" } },
        { "id": 4, "action": "input", "params": { "label": "密码", "value": "Test@123456" } },
        { "id": 5, "action": "tap", "params": { "text": "登录" } },
        { "id": 6, "action": "screenshot", "params": { "waitFor": 3000 } },
        { "id": 7, "action": "get_network_log", "params": { "url": "login" } }
      ],
      "assertions": [
        { "stepId": 7, "type": "network", "expect": { "urlContains": "login", "status": 200 } },
        { "stepId": 6, "type": "page_path", "expect": { "path": "/pages/index/index" } }
      ]
    }
  ]
}
```

也支持单用例简写(顶层直接是 `steps`,可选 `assertions`,无需 `testCases` 数组)。

**断言类型:** `network` / `page_path` / `page_data` / `element_exists` / `screenshot`

**人工接管:** 步骤 `description` 含「【需要你操作】」或「人工接管」时,`screenshot`/`tap` 会阻塞;`tap` 文案涉及授权、手机号、隐私、订阅消息、定位、相册、摄像头、扫码、支付等不可可靠监控操作时也会自动提醒并等待。完成手动操作后调用 `continue_test_after_manual`，或创建放行文件 `.test-cases/.mcp-continue-step-<id>`;也可用 `wait_user_confirm` 或 `params.waitUserConfirm`。

---

## 四、输出内容

### 4.1 `snapshot` 输出

保存到 `<项目路径>/.snapshots/<时间戳>/`:

```
screenshot.png      页面截图
page-stack.json     页面栈
page-info.json      页面路径 / query / 尺寸 / 滚动位置
page-data.json      页面 data
page.wxml           WXML 结构
```

### 4.2 `get_network_log` 返回格式

```json
[
  {
    "id": 1,
    "time": "2026-04-07T14:30:22.123Z",
    "url": "https://api.example.com/login",
    "method": "POST",
    "requestData":   { "phone": "13800138000" },
    "requestHeader": { "content-type": "application/json" },
    "status": 200,
    "responseData":   { "code": 0, "token": "eyJhbGci..." },
    "responseHeader": { "content-type": "application/json" },
    "duration": 342
  }
]
```

### 4.3 `run_test_case` 产物

默认执行后在 `<项目>/.test-runs/<用例名>-<YYYYMMDD-HHmmss>/` 生成；传入 `outputDir` 时使用自定义目录。

```
reports/report.md              Markdown 完整报告
reports/report.json            会话 JSON 报告
reports/<用例名>-report.json    run_test_case 结构化报告
logs/run.log                   实时执行日志
logs/progress.json             当前进度
artifacts/screenshots/         自动截图
artifacts/snapshots/           页面状态快照
artifacts/network/network.json 网络请求汇总
```

`run.log` 示例:
```
[2026-04-24T11:30:22.123Z] [run_test_case] ▶ 用例 1/2「正常登录」步骤 1/5 id=1 开始: navigate_to — 导航到登录页 (0/15)
[2026-04-24T11:30:23.456Z] [run_test_case] ✓ 用例 1/2「正常登录」步骤 1/5 id=1 navigate_to — 完成 342ms (1/15)
```

查看进度的三种方式:
- `tail -f <runDir>/logs/run.log`(终端最实时)
- `get_test_run_log({ lines: 20 })`(让 AI 读最近 N 行)
- 执行结束后,`run_test_case` 返回的报告末尾包含日志路径

当日志显示正在等待人工授权/系统弹窗时,在小程序里完成操作后调用 `continue_test_after_manual({ stepId })`,或按日志里的路径执行 `touch` 放行文件。

---

## 五、架构与模块

```
AI 客户端 (Claude / Cursor)
    │  JSON-RPC 2.0 over stdio
    ▼
MCP Server (dist/index.js)
    ├── tools/connect.ts           连接管理
    ├── tools/screenshot.ts        截图
    ├── tools/page-info.ts         页面栈 / pageInfo / pageData / wait_for_page_data / WXML
    ├── tools/snapshot.ts          一键快照
    ├── tools/interact.ts          点击 / 输入 / 选择 / 查找 / wait_for_element
    ├── tools/navigate.ts          页面导航
    ├── tools/evaluate.ts          执行 JS
    ├── tools/network.ts           网络抓包 / wait_network
    ├── tools/test-runner.ts       测试用例执行引擎 / validate_test_case
    ├── tools/test-session-tools.ts 测试会话管理
    ├── tools/device-connect.ts    真机调试
    ├── connection.ts              ConnectionManager 单例
    ├── test-session.ts            TestSessionManager 单例
    └── device-remote.ts           DeviceRemoteManager
    │
    ▼
miniprogram-automator → 微信开发者工具 CLI → 小程序运行时
```

---

## 六、注意事项

1. **stdout 留给协议** — 使用 `StdioServerTransport`,日志必须通过 `console.error`(stderr)输出,否则会破坏 JSON-RPC 通信
2. **单次连接** — 同一时间只能连接一个小程序项目,需先 `disconnect` 再切换
3. **抓包失效** — `reLaunch` 会重建 App 实例,需重新 `start_network_capture`
4. **端口占用** — 自动化端口可能被占用,通过 `port` 参数指定其他端口
5. **真机调试** — 需 `miniprogram-automator` 2.7.3+

---

## 七、故障排查

| 问题 | 可能原因 | 解决 |
|------|---------|------|
| connect 失败 | 开发者工具未开启服务端口 | 设置 → 安全设置 → 开启服务端口 |
| connect 失败 | CLI 路径错误 | 手动传 `cliPath` |
| 截图为空 | 页面未加载完成 | 增大 `waitFor` |
| 元素找不到 | 文本匹配失败 | 改用 `selector` 或检查元素是否渲染 |
| 抓包无数据 | 拦截器未注入/已失效 | 重新调用 `start_network_capture` |
| 会话无法重启 | 上次会话未正常结束 | `reset_test_session` 或 `disconnect` |
| 看不到测试进度 | 客户端不展示 stderr | 用 `get_test_run_log` 或 `tail -f <runDir>/logs/run.log` |
| 慢接口导致误失败 | 固定等待不够或请求还在 pending | 用 `wait_network` 替代固定 `waitFor` |
| 授权/弹窗后测试不继续 | MCP 等待人工确认 | 调用 `continue_test_after_manual` 或按日志提示 `touch` 放行文件 |

---

## 八、项目文档

| 文档 | 说明 |
|------|------|
| [docs/README.md](./docs/README.md) | 文档总索引 |
| [MCP_USAGE.md](./MCP_USAGE.md) | MCP 配置与 Tool 快速索引 |
| [docs/tools/](./docs/tools/) | 每个 Tool 的详细使用介绍 |
| [docs/test-cases.md](./docs/test-cases.md) | 测试用例 JSON 编写指南 |
| [docs/test-progress-logging.md](./docs/test-progress-logging.md) | 测试进度与 `run.log` |
| [docs/screenshots-vs-snapshots.md](./docs/screenshots-vs-snapshots.md) | 测试输出中截图与快照目录说明 |
| [docs/changePlans/](./docs/changePlans/) | 已实施更改方案（含技术实现） |
| [CLAUDE.md](./CLAUDE.md) | 仓库结构与开发约定 |
