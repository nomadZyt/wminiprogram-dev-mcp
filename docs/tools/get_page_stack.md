# get_page_stack

获取小程序当前页面栈列表。

## 参数

无

## 返回

```json
[
  { "path": "/pages/index/index", "query": {} },
  { "path": "/pages/detail/detail", "query": { "id": "123" } }
]
```

## 使用场景

- 确认当前页面层级
- 排查页面跳转后是否有多余页面残留
- 验证 `navigateBack` 后的页面状态

## 示例

```
用户: 看看当前页面栈
AI → get_page_stack()
← [
    { "path": "/pages/index/index", "query": {} },
    { "path": "/pages/detail/detail", "query": { "id": "123" } }
  ]
```
