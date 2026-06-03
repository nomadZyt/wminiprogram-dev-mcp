# snapshot

一键采集当前页面所有信息（截图、页面栈、页面信息、页面数据、WXML）并保存到项目目录。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `waitFor` | number | 否 | 截图前等待毫秒数，默认 3000 |

## 返回

快照保存路径和包含文件列表。

## 输出目录结构

```
<项目路径>/.snapshots/2026-04-24_113022/
  ├── screenshot.png      # 页面截图
  ├── page-stack.json     # 页面栈
  ├── page-info.json      # 页面路径、query、尺寸、滚动位置
  ├── page-data.json      # 页面 data
  └── page.wxml           # WXML 结构
```

## 使用场景

- 保存完整页面状态作为证据
- 调试时记录关键节点状态
- 对比不同时间点的页面差异

## 示例

```json
{
  "waitFor": 3000
}
```

## 与 screenshot 的区别

| | screenshot | snapshot |
|--|------------|----------|
| 内容 | 仅截图 | 截图 + 页面栈 + 信息 + 数据 + WXML |
| 保存位置 | 返回给 AI | 保存到 `<项目>/.snapshots/<时间戳>/` |
| 用途 | 实时查看 | 存档记录 |

## 与测试输出 `snapshots/` 的区别

`run_test_case` / `start_test_session` 在 **输出目录** 下还会生成 `artifacts/snapshots/`，用于测试报告与回归对比。测试会话内调用 `snapshot` 会优先写入该目录；非会话调用仍写入 `<项目>/.snapshots/`。详见 [screenshots 与 snapshots 职责划分](../screenshots-vs-snapshots.md)。
