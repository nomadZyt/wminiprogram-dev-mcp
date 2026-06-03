# continue_test_after_manual

当 `run_test_case` 因用户授权、微信系统弹窗、扫码、支付等人工操作暂停时，确认手动操作已完成并继续测试。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `stepId` | number | 否 | 要放行的步骤 id；默认使用当前等待中的步骤 |
| `releaseFile` | string | 否 | 自定义放行文件路径；仅当测试步骤也使用相同 `releaseFile` 时传入 |

## 返回

```
已确认人工操作完成，测试将继续执行。
步骤 id: 6
放行文件: /path/to/project/.test-cases/.mcp-continue-step-6
```

## 使用场景

- 点击「授权登录」「获取手机号」「允许定位」后出现微信系统弹窗
- 测试步骤需要用户扫码、支付、订阅消息确认
- 用例显式使用 `wait_user_confirm` 或 `params.waitUserConfirm`

## 示例

通常不需要传参数：

```json
{}
```

如果日志提示了具体步骤：

```json
{ "stepId": 6 }
```

## 注意事项

- 该工具等价于创建 `run.log` 中提示的放行文件。
- 如果客户端无法在 `run_test_case` 执行期间发起第二个 tool 调用，可在终端按日志提示执行 `touch "<放行文件路径>"`。
- 若没有正在等待人工确认的测试，本工具会返回错误提示。
