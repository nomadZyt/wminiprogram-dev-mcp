# wait_for_page_data

等待当前页面 `data` 满足条件，适合异步 `setData` 场景。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `dataPath` | string | 否 | 数据路径，如 `list[0].name` |
| `notEmpty` | boolean | 否 | 等待值非空 |
| `equals` | any | 否 | 等待值严格相等 |
| `contains` | string | 否 | 等待字符串包含 |
| `timeoutMs` | number | 否 | 超时，默认 10000 |
| `intervalMs` | number | 否 | 轮询间隔，默认 500 |

## 示例

```json
{ "dataPath": "userInfo", "notEmpty": true, "timeoutMs": 15000 }
```
