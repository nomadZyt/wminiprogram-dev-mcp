# navigate_to

小程序页面导航，支持 navigateTo/redirectTo/switchTab/reLaunch/navigateBack。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `url` | string | 否 | 目标页面路径，如 `'/pages/index/index'`（navigateBack 时不需要） |
| `method` | enum | 否 | 导航方式，默认 `navigateTo` |

**method 可选值：**
- `navigateTo`（默认）— 保留当前页面，跳转到新页面
- `redirectTo` — 关闭当前页面，跳转到新页面
- `switchTab` — 跳转到 tabBar 页面
- `reLaunch` — 关闭所有页面，重新打开
- `navigateBack` — 返回上一页面（无需 url）

## 返回

- 成功：`已通过 navigateTo 导航到: /pages/index/index`
- 失败：错误信息

## 使用场景

- 跳转到指定页面开始测试
- 返回上一页
- 切换 tabBar

## 示例

```json
// 普通跳转
{ "url": "/pages/detail/detail?id=123", "method": "navigateTo" }

// 切换到 tabBar
{ "url": "/pages/home/index", "method": "switchTab" }

// 返回上一页
{ "method": "navigateBack" }

// 重启应用
{ "url": "/pages/index/index", "method": "reLaunch" }
```

## 注意事项

- `reLaunch` 会重建 App 实例，导致网络抓包拦截器失效，需重新 `start_network_capture`
- `switchTab` 只能跳转到已在 `app.json` 中配置的 tabBar 页面
- 测试会话激活时，导航后会自动截图记录
