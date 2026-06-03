# get_test_progress

获取当前测试会话的执行进度。

## 参数

无

## 返回

```
状态: running
用例进度: 1/2
当前用例: 正常登录
步骤进度: 5/15
当前用例步骤: 3/5
错误数: 0
已用时间: 12秒
```

## 使用场景

- 查看手动测试会话（`start_test_session`）的当前进度
- 确认测试是否还在运行

## 示例

```
用户: 测试进度如何
AI → get_test_progress()
← 状态: running
  用例进度: 1/2
  当前用例: 正常登录
  步骤进度: 5/15
```

## 注意事项

- 仅适用于 `start_test_session` 启动的会话
- `run_test_case` 的进度请使用 `get_test_run_log`
