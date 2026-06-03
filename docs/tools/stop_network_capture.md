# stop_network_capture

停止网络抓包，恢复原始 `wx.request`。

## 参数

无

## 返回

- `网络抓包已停止，wx.request 已恢复`
- `当前未在抓包状态`

## 使用场景

- 测试完成后停止抓包
- 避免拦截器影响后续正常操作

## 示例

```
用户: 停止抓包
AI → stop_network_capture()
← 网络抓包已停止，wx.request 已恢复
```

## 注意事项

- 停止后会删除注入的拦截器，恢复原始 `wx.request`
- 如果需要再次抓包，需重新调用 `start_network_capture`
