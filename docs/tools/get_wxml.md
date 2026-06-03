# get_wxml

获取页面或指定元素的 WXML 结构，为选择器交互做准备。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `selector` | string | 否 | CSS 选择器，如 `'.container'`、`'#list'`，不传则获取 page 根元素 |

## 返回

WXML 字符串。

## 使用场景

- 查看页面结构，确认元素层级
- 验证选择器是否能命中目标元素
- 调试渲染问题

## 示例

```json
// 获取整个页面结构
{}

// 获取指定元素
{ "selector": ".list-container" }
```

## 返回示例

```xml
<view class="container">
  <view class="header">标题</view>
  <view class="list">
    <view class="item">Item 1</view>
    <view class="item">Item 2</view>
  </view>
</view>
```
