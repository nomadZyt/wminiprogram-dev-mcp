# wait_for_element

等待页面元素出现或达到指定数量，替代固定 `waitFor`。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `selector` | string | 否 | CSS 选择器 |
| `text` | string | 否 | 文本匹配 |
| `textContains` | string | 否 | 包含文本 |
| `within` | string | 否 | 限定父级选择器 |
| `minCount` | number | 否 | 最少数量，默认 1 |
| `timeoutMs` | number | 否 | 超时，默认 10000 |
| `intervalMs` | number | 否 | 轮询间隔，默认 500 |

## 示例

```json
{ "textContains": "提交成功", "timeoutMs": 15000 }
```
