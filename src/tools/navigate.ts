import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { connectionManager } from "../connection.js";
import { sessionManager } from "../test-session.js";

export function registerNavigateTools(server: McpServer) {
  server.tool(
    "navigate_to",
    "小程序页面导航，支持 navigateTo/redirectTo/switchTab/reLaunch/navigateBack",
    {
      url: z
        .string()
        .optional()
        .describe("目标页面路径，如 '/pages/index/index'（navigateBack 时不需要）"),
      method: z
        .enum(["navigateTo", "redirectTo", "switchTab", "reLaunch", "navigateBack"])
        .optional()
        .describe("导航方式，默认 navigateTo"),
    },
    async ({ url, method }) => {
      const startTime = Date.now();
      try {
        const mp = connectionManager.getMiniProgram();
        const nav = method ?? "navigateTo";

        if (nav === "navigateBack") {
          await mp.navigateBack();
          const page = await mp.currentPage();
          const resultText = `已返回上一页，当前页面: ${page?.path ?? "未知"}`;

          if (sessionManager.isActive()) {
            const screenshotPath = await sessionManager.autoScreenshot(mp, "navigate_back");
            await sessionManager.recordStep({
              action: "navigate_to", params: { method: "navigateBack" },
              result: resultText, status: "passed", duration: Date.now() - startTime,
              screenshotPath, pageInfo: page ? { path: page.path } : undefined,
            });
          }

          return {
            content: [{ type: "text", text: resultText }],
          };
        }

        if (!url) {
          return {
            content: [{ type: "text", text: "请提供目标页面 url 参数" }],
            isError: true,
          };
        }

        let page;
        switch (nav) {
          case "redirectTo":
            page = await mp.redirectTo(url);
            break;
          case "switchTab":
            page = await mp.switchTab(url);
            break;
          case "reLaunch":
            page = await mp.reLaunch(url);
            break;
          default:
            page = await mp.navigateTo(url);
            break;
        }

        const resultText = `已通过 ${nav} 导航到: ${page?.path ?? url}`;

        if (sessionManager.isActive()) {
          const screenshotPath = await sessionManager.autoScreenshot(mp, `navigate_${nav}`);
          await sessionManager.recordStep({
            action: "navigate_to", params: { url, method: nav },
            result: resultText, status: "passed", duration: Date.now() - startTime,
            screenshotPath, pageInfo: { path: page?.path ?? url },
          });
        }

        return {
          content: [{ type: "text", text: resultText }],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          try { const mp = connectionManager.getMiniProgram(); await sessionManager.recordError("navigate_to", error instanceof Error ? error.message : String(error), mp); } catch {}
        }
        return {
          content: [
            {
              type: "text",
              text: `导航失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}
