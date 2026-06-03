# get_remote_debug_status

获取当前真机调试的状态（是否启用、是否已连接）。

## 参数

无

## 返回

JSON 格式状态：
```json
{
  "status": "connected",
  "connected": true,
  "message": "真机调试已连接"
}
```

## 使用场景

- 程序化获取真机调试状态
- 与 `check_remote_connection` 类似，但返回结构化 JSON

## 示例

```
用户: 获取真机状态
AI → get_remote_debug_status()
← { "status": "connected", "connected": true, "message": "真机调试已连接" }
```
