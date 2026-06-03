# connect

连接到微信小程序开发者工具。

## 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `projectPath` | string | 是 | 小程序项目绝对路径 |
| `cliPath` | string | 否 | 开发者工具 CLI 路径，默认 macOS 路径 |
| `port` | number | 否 | 自动化端口号 |

## 返回

- 成功：`已连接到项目: /path/to/miniprogram`
- 失败：错误信息

## 前置条件

1. 微信开发者工具已安装并打开
2. 开发者工具 → 设置 → 安全设置 → **开启服务端口**

## macOS 默认 CLI 路径

```
/Applications/wechatwebdevtools.app/Contents/MacOS/cli
```

Windows 需手动指定 `cliPath`。

## 示例

```json
{
  "projectPath": "/path/to/my-miniprogram",
  "cliPath": "/Applications/wechatwebdevtools.app/Contents/MacOS/cli",
  "port": 9420
}
```

## 注意事项

- 同一时间只能连接一个项目，需先 `disconnect` 再连接新项目
- 冷启动时开发者工具可能尚未完全加载，内部会自动重试 3 次
