# get_page_info

获取当前页面的路径、query、尺寸和滚动位置。

## 参数

无

## 返回

```json
{
  "path": "/pages/index/index",
  "query": { "tab": "home" },
  "size": { "width": 375, "height": 812 },
  "scrollTop": 0
}
```

## 使用场景

- 验证页面跳转是否成功
- 获取当前页面尺寸做适配参考
- 记录页面状态

## 示例

```
用户: 当前页面信息
AI → get_page_info()
← { "path": "/pages/login/login", "query": {}, "size": { "width": 375, "height": 812 }, "scrollTop": 0 }
```
