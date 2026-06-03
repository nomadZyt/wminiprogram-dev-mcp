# screenshots 与 snapshots 职责划分

自动化测试（`run_test_case` / `start_test_session`）在输出目录下会同时维护两个子目录，用途不同，勿混用。

## 一览

| 目录 | 格式 | 主要受众 | 典型用途 |
|------|------|----------|----------|
| `output/artifacts/screenshots/` | PNG | 人 | 视觉验收、错误现场、报告插图 |
| `output/artifacts/snapshots/` | JSON | 机器 / 开发 | 页面结构、data、WXML 的可 diff 快照 |

> **注意**：测试会话内的 `snapshot` 会优先写入当前运行目录的 `artifacts/snapshots/`；非测试会话中调用 `snapshot` 时仍写到 **`<项目>/.snapshots/<时间戳>/`**。见 [snapshot Tool](./tools/snapshot.md)。

## artifacts/screenshots/ — 截图

- **内容**：PNG 页面截图
- **触发**：步骤失败自动截图、关键操作（如 `tap`、`navigate_to`）后、用例中显式 `screenshot` 步骤
- **命名示例**：`TC01_step3_tap_提交.png`
- **适合**：样式问题、元素未渲染、给产品/测试人工看

## artifacts/snapshots/ — 页面 JSON 快照

- **内容**：`pageInfo`、`pageData`、`wxml` 及时间戳
- **触发**：测试引擎在关键步骤调用 `savePageSnapshot`（如显式需要存档时）
- **命名示例**：`TC01_step3_after_login.json`
- **适合**：回归对比、断言辅助、不受字体/渲染差异影响

示例结构：

```json
{
  "timestamp": "2026-04-24T11:30:22.123Z",
  "pageInfo": { "path": "/pages/login/login", "query": {} },
  "pageData": { "phone": "13800138000" },
  "wxml": "<page>...</page>"
}
```

Markdown 报告中的「页面快照」章节会链接到 `artifacts/snapshots/` 下对应 JSON。

## 如何选择

| 场景 | 推荐 |
|------|------|
| 看页面长什么样 | `artifacts/screenshots/` |
| 对比两次运行页面数据/结构是否一致 | `artifacts/snapshots/` |
| 记录失败现场 | 两者兼有 |
| 自动化 diff | `artifacts/snapshots/` + 自建 diff 脚本 |

## 相关文档

- [run_test_case](./tools/run_test_case.md) — 报告与输出目录说明
- [screenshot](./tools/screenshot.md) — 单张截图 Tool
- [snapshot](./tools/snapshot.md) — 项目目录 `.snapshots/` 一键采集

实现细节见 [changePlan-screenshots-vs-snapshots](./changePlans/changePlan-screenshots-vs-snapshots.md)。
