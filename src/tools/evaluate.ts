import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { connectionManager } from "../connection.js";
import { sessionManager } from "../test-session.js";

export function registerEvaluateTools(server: McpServer) {
  server.tool(
    "evaluate",
    "在小程序 App 层执行自定义 JavaScript 代码并返回结果",
    {
      code: z
        .string()
        .describe("要执行的 JS 代码，需要是一个函数体，如 'return wx.getSystemInfoSync()'"),
    },
    async ({ code }) => {
      try {
        const mp = connectionManager.getMiniProgram();
        // automator.evaluate 接收一个函数，这里将用户的代码包装成函数
        const fn = new Function(code) as () => any;
        const result = await mp.evaluate(fn);

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "evaluate", params: { code: code.substring(0, 100) },
            result: `evaluate completed`, status: "passed", duration: 0,
          });
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2) ?? "undefined",
            },
          ],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("evaluate", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [
            {
              type: "text",
              text: `执行失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}
