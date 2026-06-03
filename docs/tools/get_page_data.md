# get_page_data

获取当前页面的 data 数据，支持按 dataPath 取子集。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `dataPath` | string | 否 | 数据路径，如 `'list[0].name'`，不传则返回全部 data |

## 返回

页面 data 对象或指定路径的值。

## 使用场景

- 验证页面数据是否正确
- 获取列表数据做断言
- 调试数据绑定问题

## 示例

```json
// 获取全部 data
{}

// 获取指定字段
{ "dataPath": "userInfo.name" }
```

## 返回示例

```json
{
  "userInfo": { "name": "张三", "phone": "13800138000" },
  "isLogin": true,
  "list": [{ "id": 1, "name": "item1" }]
}
```
