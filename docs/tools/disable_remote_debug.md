# disable_remote_debug

关闭真机调试模式，回到模拟器模式继续测试。

## 参数

无

## 返回

- `remote debug disabled`

## 使用场景

- 真机测试完成后切换回模拟器
- 真机调试异常时重置状态

## 示例

```
用户: 关闭真机调试
AI → disable_remote_debug()
← remote debug disabled
```

## 注意事项

- 关闭后会断开与真机的连接
- 如需再次真机调试，需重新 `enable_remote_debug`
