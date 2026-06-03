# changePlan-stability-output-v2

## 背景

固定等待、慢接口和松散的输出目录会让小程序测试不稳定：请求慢时看不到 pending 状态，页面异步渲染时只能盲等，报告和截图也容易散在根目录。

## 方案

- 抓包改为请求发出即写入 `pending`，成功/失败后原地更新
- 新增 `wait_network`、`wait_for_element`、`wait_for_page_data`
- 新增 `validate_test_case` 执行前预检
- 报告增加警告、慢接口排行、失败类型和网络汇总
- 默认输出改为 `<项目>/.test-runs/<用例名>-<时间>/`

## 输出目录

```
reports/
logs/
artifacts/
  screenshots/
  snapshots/
  network/
```

根目录仍保留 `report.md`、`report.json`、`run.log`、`progress.json` 的兼容副本。
