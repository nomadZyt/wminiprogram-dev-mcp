# reset_test_session

强制清除当前测试会话状态（不生成报告）。

## 参数

无

## 返回

- `已清除进行中的测试会话，可重新调用 start_test_session。`
- `已重置测试会话状态（此前无进行中会话或已结束），可重新调用 start_test_session。`

## 使用场景

- `run_test_case` 被中断后会话仍停留在 `running`，无法再次 `start_test_session`
- `disconnect` 后仍提示「已有活跃会话」
- 需要强制终止当前测试

## 示例

```
用户: 重置测试会话
AI → reset_test_session()
← 已清除进行中的测试会话，可重新调用 start_test_session。
```

## 注意事项

- 此操作不会生成报告，已执行的步骤数据会丢失
- 正常结束的测试无需调用此工具
