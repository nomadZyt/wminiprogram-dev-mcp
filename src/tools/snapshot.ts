import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { connectionManager } from "../connection.js";
import { sessionManager } from "../test-session.js";
import fs from "fs/promises";
import path from "path";

export function registerSnapshotTools(server: McpServer) {
  server.tool(
    "snapshot",
    "一键采集当前页面所有信息（截图、页面栈、页面信息、页面数据、WXML）并保存到项目目录",
    {
      waitFor: z
        .number()
        .optional()
        .describe("截图前等待的毫秒数，默认 3000ms，等待页面异步数据加载完成"),
    },
    async ({ waitFor }) => {
      try {
        const mp = connectionManager.getMiniProgram();
        const projectPath = connectionManager.getProjectPath();
        if (!projectPath) throw new Error("无法获取项目路径");

        // 等待页面加载完成
        const delay = waitFor ?? 3000;
        if (delay > 0) {
          await new Promise((r) => setTimeout(r, delay));
        }

        // 创建快照目录
        const now = new Date();
        const timestamp = [
          now.getFullYear(),
          "-",
          String(now.getMonth() + 1).padStart(2, "0"),
          "-",
          String(now.getDate()).padStart(2, "0"),
          "_",
          String(now.getHours()).padStart(2, "0"),
          String(now.getMinutes()).padStart(2, "0"),
          String(now.getSeconds()).padStart(2, "0"),
        ].join("");
        const sessionPaths = sessionManager.getPaths();
        const snapshotRoot = sessionPaths?.snapshots ?? path.join(projectPath, ".snapshots");
        const snapshotDir = path.join(snapshotRoot, timestamp);
        await fs.mkdir(snapshotDir, { recursive: true });

        // 1. 截图
        const screenshotPath = path.join(snapshotDir, "screenshot.png");
        await mp.screenshot({ path: screenshotPath });

        // 2. 页面栈
        const stack = await mp.pageStack();
        const stackData = stack.map((p) => ({
          path: p.path,
          query: p.query,
        }));
        await fs.writeFile(
          path.join(snapshotDir, "page-stack.json"),
          JSON.stringify(stackData, null, 2)
        );

        // 3. 页面信息
        const page = await mp.currentPage();
        if (!page) throw new Error("当前无活动页面");
        const size = await page.size();
        const scrollTop = await page.scrollTop();
        await fs.writeFile(
          path.join(snapshotDir, "page-info.json"),
          JSON.stringify(
            { path: page.path, query: page.query, size, scrollTop },
            null,
            2
          )
        );

        // 4. 页面数据
        const data = await page.data();
        await fs.writeFile(
          path.join(snapshotDir, "page-data.json"),
          JSON.stringify(data, null, 2)
        );

        // 5. WXML 结构
        const el = await page.$("page");
        if (el) {
          const wxml = await el.wxml();
          await fs.writeFile(path.join(snapshotDir, "page.wxml"), wxml);
        }

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "snapshot", params: { waitFor: delay },
            result: `snapshot saved to ${snapshotDir}`, status: "passed", duration: 0,
            screenshotPath,
            snapshotPath: snapshotDir,
          });
        }

        return {
          content: [
            {
              type: "text",
              text: `快照已保存到: ${snapshotDir}\n\n包含文件:\n- screenshot.png\n- page-stack.json\n- page-info.json\n- page-data.json\n- page.wxml`,
            },
          ],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("snapshot", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [
            {
              type: "text",
              text: `快照采集失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}
