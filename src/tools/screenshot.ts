import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { connectionManager } from "../connection.js";
import { sessionManager } from "../test-session.js";

export function registerScreenshotTools(server: McpServer) {
  server.tool(
    "screenshot",
    "截取当前小程序页面的屏幕截图",
    {
      waitFor: z
        .number()
        .optional()
        .describe("截图前等待的毫秒数，默认 3000ms，等待页面异步数据加载完成"),
    },
    async ({ waitFor }) => {
      const startTime = Date.now();
      try {
        const mp = connectionManager.getMiniProgram();

        const delay = waitFor ?? 3000;
        if (delay > 0) {
          await new Promise((r) => setTimeout(r, delay));
        }

        const base64 = await mp.screenshot();
        if (!base64) {
          return {
            content: [
              { type: "text" as const, text: "截图返回为空" },
            ],
            isError: true,
          };
        }

        if (sessionManager.isActive()) {
          const screenshotPath = await sessionManager.autoScreenshot(mp, "screenshot");
          await sessionManager.recordStep({
            action: "screenshot", params: { waitFor: delay },
            result: "screenshot_captured", status: "passed", duration: Date.now() - startTime,
            screenshotPath,
          });
        }

        return {
          content: [
            {
              type: "image" as const,
              data: base64,
              mimeType: "image/png",
            },
          ],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("screenshot", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [
            {
              type: "text",
              text: `截图失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}
