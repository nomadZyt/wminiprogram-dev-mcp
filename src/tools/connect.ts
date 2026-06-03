import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { connectionManager } from "../connection.js";
import { sessionManager } from "../test-session.js";

/**
 * 注册 connect / disconnect 两个 MCP tool
 * 这是 Phase 2 的核心：让 AI 能连接和断开微信开发者工具
 */
export function registerConnectTools(server: McpServer) {
  // connect tool — 连接到开发者工具
  // 前置条件：开发者工具已打开 + 安全设置中已开启服务端口
  server.tool(
    "connect",
    "连接到微信小程序开发者工具",
    {
      projectPath: z.string().describe("小程序项目路径"),
      cliPath: z
        .string()
        .optional()
        .describe("开发者工具 CLI 路径（默认 macOS 路径）"),
      port: z.number().optional().describe("自动化端口号"),
    },
    async ({ projectPath, cliPath, port }) => {
      try {
        const message = await connectionManager.connect({
          projectPath,
          cliPath,
          port,
        });
        return { content: [{ type: "text", text: message }] };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `连接失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // disconnect tool — 断开与开发者工具的连接
  server.tool("disconnect", "断开与开发者工具的连接", {}, async () => {
    try {
      const message = await connectionManager.disconnect();
      // 断开自动化连接时一并清除内存中的测试会话，避免 run_test_case 中断后会话仍停留在 running 导致无法再次 start_test_session
      sessionManager.reset();
      return { content: [{ type: "text", text: message }] };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `断开失败: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  });
}
