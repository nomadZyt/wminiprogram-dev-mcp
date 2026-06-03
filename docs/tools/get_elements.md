# get_elements

获取页面上匹配的元素信息（文本、标签名、数量）。可通过 CSS 选择器或文本搜索。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `selector` | string | 否 | CSS 选择器，如 `'.item'`、`'button'`、`'text'` |
| `text` | string | 否 | 搜索包含此文本的所有元素 |
| `textContains` | string | 否 | 搜索包含此文本的所有元素 |
| `within` | string | 否 | 限定父级 CSS 选择器 |

**`selector`、`text` 和 `textContains` 至少提供一个。**

## 返回

```json
{
  "count": 3,
  "elements": [
    { "index": 0, "tagName": "view", "text": "选项 A" },
    { "index": 1, "tagName": "view", "text": "选项 B" },
    { "index": 2, "tagName": "view", "text": "选项 C" }
  ]
}
```

## 使用场景

- 确认页面元素是否存在
- 获取列表项数量和文本
- 为 `tap` 操作做前置确认

## 示例

```json
// 按选择器查找
{ "selector": ".list-item" }

// 按文本搜索
{ "text": "提交" }
```

## 注意事项

- `text` 搜索使用包含匹配，会返回所有包含目标文本的元素
- 返回的 `index` 是该次查询内的索引，非页面全局索引
