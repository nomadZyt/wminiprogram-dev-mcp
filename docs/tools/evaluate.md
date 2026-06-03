# evaluate

在小程序 App 层执行自定义 JavaScript 代码并返回结果。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `code` | string | **是** | 要执行的 JS 代码，需要是一个函数体 |

## 返回

代码执行结果（JSON 序列化）。

## 使用场景

- 获取系统信息：`return wx.getSystemInfoSync()`
- 调用小程序 API
- 读取全局数据：`return getApp().globalData`
- 执行自定义逻辑做验证

## 示例

```json
// 获取系统信息
{ "code": "return wx.getSystemInfoSync()" }

// 获取全局数据
{ "code": "return getApp().globalData" }

// 自定义逻辑
{ "code": "return { pageCount: getCurrentPages().length, timestamp: Date.now() }" }
```

## 注意事项

- `code` 是函数体，需要有 `return` 语句才能获取返回值
- 代码在小程序运行时执行，可访问 `wx`、`getApp()`、`getCurrentPages()` 等
- 不要使用异步操作（如 `wx.request`），因为 `evaluate` 是同步返回的
