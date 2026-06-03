# tap

点击小程序页面上的元素。可通过文本内容定位或 CSS 选择器定位。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `text` | string | 否 | 要点击的元素文本内容，如 `'车险报价'`、`'提交'`、`'确定'` |
| `textContains` | string | 否 | 按包含文本定位 |
| `selector` | string | 否 | CSS 选择器（备选），如 `'.btn'`、`'#submit'` |
| `within` | string | 否 | 限定父级 CSS 选择器 |
| `index` | number | 否 | 匹配到多个元素时点击第几个，从 0 开始 |

**`text`、`textContains` 和 `selector` 至少提供一个。**

## 返回

- 成功：`已点击元素: text="车险报价" (tagName: view)`
- 失败：`未找到元素: text="车险报价"`

## 元素定位策略

1. **精确匹配**：遍历 `view`、`button`、`text`、`navigator`、`label` 标签，匹配 `innerText.trim() === 目标文本`
2. **包含匹配**：精确匹配失败时，尝试 `innerText.trim().includes(目标文本)`

## 使用场景

- 点击按钮、链接、列表项
- 模拟用户交互
- 触发页面跳转或接口请求

## 示例

```json
// 按文本点击
{ "text": "登录" }

// 按选择器点击
{ "selector": ".submit-btn" }

// 在弹窗中点击第二个“确定”
{ "within": ".modal", "text": "确定", "index": 1 }
```

## 注意事项

- 文本匹配优先使用精确匹配，避免误点
- 如果元素在滚动区域外，可能需要先滚动
- 测试会话激活时，点击后会自动截图记录
