# Tool 使用文档

本目录包含每个 MCP Tool 的独立使用介绍。

- [文档总索引](../README.md)
- [MCP 使用指南](../../MCP_USAGE.md)
- [测试用例 JSON 编写](../test-cases.md)

## 连接管理

| Tool | 说明 |
|------|------|
| [ping](./ping.md) | 测试 MCP Server 是否正常通信 |
| [connect](./connect.md) | 连接到微信开发者工具 |
| [disconnect](./disconnect.md) | 断开连接，释放资源 |

## 页面感知

| Tool | 说明 |
|------|------|
| [screenshot](./screenshot.md) | 截取当前页面截图 |
| [get_page_stack](./get_page_stack.md) | 获取页面栈列表 |
| [get_page_info](./get_page_info.md) | 获取页面路径、query、尺寸、滚动位置 |
| [get_page_data](./get_page_data.md) | 获取页面 data 数据 |
| [wait_for_page_data](./wait_for_page_data.md) | 等待页面 data 满足条件 |
| [get_wxml](./get_wxml.md) | 获取页面/元素的 WXML 结构 |
| [snapshot](./snapshot.md) | 一键采集所有页面信息 |

## 交互操作

| Tool | 说明 |
|------|------|
| [tap](./tap.md) | 点击元素 |
| [input](./input.md) | 向输入框填写内容 |
| [select](./select.md) | 选择下拉框选项 |
| [get_elements](./get_elements.md) | 获取匹配元素的信息 |
| [wait_for_element](./wait_for_element.md) | 等待元素出现 |

## 页面导航

| Tool | 说明 |
|------|------|
| [navigate_to](./navigate_to.md) | 小程序页面导航 |

## 执行代码

| Tool | 说明 |
|------|------|
| [evaluate](./evaluate.md) | 执行自定义 JavaScript 代码 |

## 网络抓包

| Tool | 说明 |
|------|------|
| [start_network_capture](./start_network_capture.md) | 开始捕获网络请求 |
| [get_network_log](./get_network_log.md) | 获取已捕获的请求日志 |
| [wait_network](./wait_network.md) | 等待网络请求返回 |
| [stop_network_capture](./stop_network_capture.md) | 停止抓包 |

## 自动化测试

| Tool | 说明 |
|------|------|
| [start_test_session](./start_test_session.md) | 开启测试会话 |
| [get_test_progress](./get_test_progress.md) | 获取测试执行进度 |
| [reset_test_session](./reset_test_session.md) | 强制清除测试会话 |
| [run_test_case](./run_test_case.md) | 执行测试用例 JSON |
| [validate_test_case](./validate_test_case.md) | 预检测试用例 JSON |
| [get_test_run_log](./get_test_run_log.md) | 获取测试执行日志 |
| [continue_test_after_manual](./continue_test_after_manual.md) | 人工操作完成后继续测试 |

## 真机调试

| Tool | 说明 |
|------|------|
| [enable_remote_debug](./enable_remote_debug.md) | 启用真机调试 |
| [check_remote_connection](./check_remote_connection.md) | 检查真机连接状态 |
| [disable_remote_debug](./disable_remote_debug.md) | 关闭真机调试 |
| [get_remote_debug_status](./get_remote_debug_status.md) | 获取真机调试状态 |
