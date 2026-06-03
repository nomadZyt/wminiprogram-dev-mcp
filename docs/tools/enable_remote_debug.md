# enable_remote_debug

启用真机调试模式。开发者工具会显示二维码，用户扫码后连接真机。连接是异步的，需调用 `check_remote_connection` 确认是否已连接。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `auto` | boolean | 否 | 是否自动连接（如果之前已扫码），默认 `false` |

## 返回

- 成功：状态信息
- 失败：错误原因及排查建议

## 使用流程

1. 调用 `enable_remote_debug` → 开发者工具显示二维码
2. 用户用微信扫码连接真机
3. 调用 `check_remote_connection` 确认连接状态
4. 测试完成后调用 `disable_remote_debug`

## 示例

```json
{ "auto": false }
```

## 故障排查

如果启用失败，可能原因：
1. 开发者工具未打开项目
2. 未开启服务端口（设置 → 安全设置）
3. miniprogram-automator 版本过低（需要 2.7.3+）
