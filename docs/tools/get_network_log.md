# get_network_log

获取已捕获的网络请求日志，包含 URL、请求参数、pending/成功/失败状态、响应状态码、响应数据、错误信息和耗时。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `url` | string | 否 | 按正则匹配请求 URL（JavaScript RegExp 语法），如 `trip/plan/detail` |
| `clear` | boolean | 否 | 获取后是否清除日志，默认 `false` |

## 返回

```json
[
  {
    "id": 1,
    "time": "2026-04-07T14:30:22.123Z",
    "url": "https://api.example.com/login",
    "method": "POST",
    "requestData": { "phone": "13800138000" },
    "requestHeader": { "content-type": "application/json" },
    "status": 200,
    "state": "success",
    "responseData": { "code": 0, "token": "eyJhbGci..." },
    "responseHeader": { "content-type": "application/json" },
    "duration": 342
  }
]
```

## 使用场景

- 查看接口调用详情
- 验证请求参数是否正确
- 检查响应数据和状态码
- 分析接口耗时

## 示例

```json
// 获取所有请求
{}

// 过滤登录接口
{ "url": "login" }

// 获取后清除
{ "clear": true }
```

## 注意事项

- `url` 参数是正则表达式，不需要加 `/` 包裹
- 如果返回空数组，确认已调用 `start_network_capture` 并执行了页面操作
- 测试会话激活时，返回的日志会自动记录到会话中
