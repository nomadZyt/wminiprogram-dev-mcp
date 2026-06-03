# screenshots 与 snapshots 职责划分

> 用户向说明：[docs/screenshots-vs-snapshots.md](../screenshots-vs-snapshots.md)

## 背景

`test-session.ts` 中创建了两个输出目录：

```typescript
await fs.mkdir(path.join(outputDir, "screenshots"), { recursive: true });
await fs.mkdir(path.join(outputDir, "snapshots"), { recursive: true });
```

但最初 `snapshots/` 目录创建后没有任何写入逻辑，造成功能重叠和命名混淆。

## 职责划分

| 目录 | 内容 | 用途 | 受众 |
|------|------|------|------|
| `screenshots/` | PNG 图片 | 视觉验证、错误现场截图 | 人（肉眼查看） |
| `snapshots/` | JSON 文本 | 页面结构、数据状态的可 diff 快照 | 机器（回归对比） |

## 详细说明

### screenshots/ — 截图

- **格式**：PNG 图片
- **触发时机**：
  - 步骤失败时自动截图（`autoScreenshot`）
  - `tap`、`navigate_to` 等关键操作后自动截图
  - 用户显式调用 `screenshot` action
- **命名规范**：`TC01_step3_tap_提交.png`
- **用途**：
  - 排查 UI 问题（样式错乱、元素未渲染）
  - 记录错误现场
  - 人工验收测试

### snapshots/ — 页面快照

- **格式**：JSON 文本文件
- **触发时机**：
  - 用户显式调用 `savePageSnapshot(mp, label)`
  - 关键步骤（如页面跳转后、断言前）可自动调用
- **命名规范**：`TC01_step3_after_login.json`
- **内容结构**：
  ```json
  {
    "timestamp": "2026-04-24T11:30:22.123Z",
    "pageInfo": { "path": "/pages/login/login", "query": {} },
    "pageData": { "phone": "13800138000", "isAgree": true },
    "wxml": "<page><view class='container'>...</view></page>"
  }
  ```
- **用途**：
  - 对比两次运行页面结构是否一致（回归测试）
  - 记录 `pageData`、`pageInfo`、`WXML` 做数据验证
  - 不依赖像素，不受字体/渲染差异影响
  - 可用于自动化 diff 工具

## 代码实现

### `savePageSnapshot` 方法

```typescript
async savePageSnapshot(mp: any, label: string): Promise<string | undefined> {
  if (!this.session) return undefined;
  try {
    const [pageInfo, pageData, wxml] = await Promise.all([
      mp.getPageInfo?.().catch(() => null),
      mp.getPageData?.().catch(() => null),
      mp.getWxml?.().catch(() => null),
    ]);

    const snapshot = {
      timestamp: new Date().toISOString(),
      pageInfo,
      pageData,
      wxml,
    };

    const safeName = label.replace(/[^a-zA-Z0-9_\-]/g, "_").substring(0, 50);
    const ci = this.stepPointer.caseIndex;
    const caseName = ci < this.testCases.length
      ? `TC${String(ci + 1).padStart(2, "0")}`
      : "TC_unknown";
    const fileName = `${caseName}_step${this.globalStepNo + 1}_${safeName}.json`;
    const filePath = path.join(this.session.outputDir, "snapshots", fileName);
    await fs.writeFile(filePath, JSON.stringify(snapshot, null, 2));
    return `./snapshots/${fileName}`;
  } catch {
    return undefined;
  }
}
```

### 报告展示

Markdown 报告中新增「页面快照」章节：

```markdown
### 页面快照
- [步骤3 tap](snapshots/TC01_step3_tap_提交.json)
- [步骤7 navigate_to](snapshots/TC01_step7_navigate_to.json)
```

## 何时使用哪个？

| 场景 | 推荐 | 原因 |
|------|------|------|
| 查看页面视觉效果 | `screenshots/` | 直观，肉眼即可判断 |
| 验证页面结构是否变化 | `snapshots/` | JSON 可 diff，不受渲染差异影响 |
| 记录错误现场 | `screenshots/` + `snapshots/` | 双保险 |
| 自动化回归测试 | `snapshots/` | 可用脚本对比 JSON |
| 人工验收 | `screenshots/` | 给产品经理/测试看 |

## 后续扩展

1. **自动快照**：在关键步骤（如 `navigate_to` 后、`assert` 前）自动调用 `savePageSnapshot`
2. **快照对比工具**：开发一个 diff 工具，对比两次运行的 snapshot JSON
3. **快照压缩**：对于大型 pageData，可考虑压缩存储
