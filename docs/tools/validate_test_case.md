# validate_test_case

预检测试用例 JSON，不执行小程序操作。

## 检查内容

- action 是否受支持
- step id 是否重复
- assertion 的 `stepId` 是否存在
- 网络 URL 正则是否合法
- 授权/弹窗步骤是否显式关闭了人工等待
- 网络日志步骤是否只是记录而非硬断言

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `filePath` | string | 是 | 测试用例 JSON 绝对路径 |

## 示例

```json
{ "filePath": "/path/to/project/.test-cases/login.json" }
```
