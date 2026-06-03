# wait_network

等待指定网络请求返回，用于慢接口、pending 请求、请求失败和状态码诊断。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `url` | string | 否 | URL 正则过滤 |
| `method` | string | 否 | 请求方法，如 `GET` / `POST` |
| `timeoutMs` | number | 否 | 单次等待超时，默认 30000 |
| `intervalMs` | number | 否 | 轮询间隔，默认 1000 |
| `expectStatus` | number | 否 | 期望 HTTP 状态码 |
| `required` | boolean | 否 | 是否关键接口，默认 true；false 时失败返回 WARNING |
| `retryTimes` | number | 否 | 额外等待重试次数，默认 0 |
| `retryIntervalMs` | number | 否 | 重试间隔，默认 1000 |
| `clear` | boolean | 否 | 结束后是否清空匹配日志 |

## 返回状态

- `PASS`：匹配请求已按预期返回
- `TIMEOUT`：超时，未等到完成请求
- `NETWORK_FAIL`：`wx.request` fail
- `HTTP_STATUS_MISMATCH`：状态码不符合 `expectStatus`
- `WARNING`：非关键接口异常，不阻断流程

## 示例

```json
{
  "url": "login",
  "method": "POST",
  "timeoutMs": 60000,
  "expectStatus": 200
}
```
