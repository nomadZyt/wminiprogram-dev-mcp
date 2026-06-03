#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerConnectTools } from "./tools/connect.js";
import { registerScreenshotTools } from "./tools/screenshot.js";
import { registerPageInfoTools } from "./tools/page-info.js";
import { registerSnapshotTools } from "./tools/snapshot.js";
import { registerInteractTools } from "./tools/interact.js";
import { registerNavigateTools } from "./tools/navigate.js";
import { registerEvaluateTools } from "./tools/evaluate.js";
import { registerNetworkTools } from "./tools/network.js";
import { registerTestRunnerTools } from "./tools/test-runner.js";
import { registerTestSessionTools } from "./tools/test-session-tools.js";
import { registerDeviceConnectTools } from "./tools/device-connect.js";

const server = new McpServer({
  name: "miniprogram-devtools",
  version: "0.1.0",
});

// Phase 2: connect / disconnect tools
registerConnectTools(server);

// Phase 3: 页面感知 tools
registerScreenshotTools(server);
registerPageInfoTools(server);
registerSnapshotTools(server);

// Phase 4: 交互操作 tools
registerInteractTools(server);

// Phase 5: 高级能力 tools
registerNavigateTools(server);
registerEvaluateTools(server);

// Phase 6: 网络抓包 tools
registerNetworkTools(server);

// Phase 7: 测试执行 tools
registerTestRunnerTools(server);

// Phase 8: 测试会话管理 tools
registerTestSessionTools(server);

// Phase 9: 真机调试 tools
registerDeviceConnectTools(server);

// Phase 1: ping tool — 验证 MCP Server 能正常通信
// server.tool 入参说明
// name: 工具名称
// description: 工具描述
// parameters: 工具参数
// result: 工具返回结果
//   "name": "ping",
//   "description": "测试 MCP Server 是否正常运行",
//   "parameters": {},
//   "result": {
//     "type": "text",
//     "text": "pong 🏓 — miniprogram-devtools MCP Server 运行正常"
//   }
server.tool("ping", "测试 MCP Server 是否正常运行", {}, async () => {
  return {
    content: [
      {
        type: "text",
        text: "pong 🏓 — miniprogram-devtools MCP Server 运行正常",
      },
    ],
  };
});

async function main() {
  const transport = new StdioServerTransport(); // 使用 stdio 协议 通信 做流式传输
  await server.connect(transport);
  // 启动成功
//   stdout 要留给协议
// 使用 StdioServerTransport 时，和宿主（Cursor、Claude 等）的 JSON-RPC 消息走的是 stdout。若在启动或运行里用 console.log 往 stdout 打普通文字，会和协议数据混在一起，破坏解析，甚至直接导致连接异常。

// stderr 专门给「人看的日志」
// 约定上，诊断、启动提示、调试信息 都写到 stderr（在 Node 里就是 console.error），和 stdout 上的机器协议分开。

// 所以这一行是在说「服务器已启动」，语义上是普通信息，但 输出通道必须选 stderr，用 console.error 是常见写法；真正出错时下面 catch 里同样用 console.error 是合理的，因为错误信息本来就该进 stderr。
  console.error("miniprogram-devtools MCP Server 已启动 (stdio)");
}

main().catch((error) => {
  console.error("启动失败:", error);
  process.exit(1);
});
