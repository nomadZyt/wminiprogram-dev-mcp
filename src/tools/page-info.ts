import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { connectionManager } from "../connection.js";
import { sessionManager } from "../test-session.js";

export function registerPageInfoTools(server: McpServer) {
  // get_page_stack — 获取当前页面栈
  server.tool(
    "get_page_stack",
    "获取小程序当前页面栈列表",
    {},
    async () => {
      try {
        const mp = connectionManager.getMiniProgram();
        const stack = await mp.pageStack();
        const result = stack.map((page) => ({
          path: page.path,
          query: page.query,
        }));

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "get_page_stack", params: {},
            result: `${result.length} pages`, status: "passed", duration: 0,
          });
        }

        return {
          content: [
            { type: "text", text: JSON.stringify(result, null, 2) },
          ],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("get_page_stack", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [
            {
              type: "text",
              text: `获取页面栈失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // get_page_info — 获取当前页面元信息
  server.tool(
    "get_page_info",
    "获取当前页面的路径、query、尺寸和滚动位置",
    {},
    async () => {
      try {
        const mp = connectionManager.getMiniProgram();
        const page = await mp.currentPage();
        if (!page) throw new Error("当前无活动页面");
        const size = await page.size();
        const scrollTop = await page.scrollTop();
        const info = { path: page.path, query: page.query, size, scrollTop };

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "get_page_info", params: {},
            result: `path: ${page.path}`, status: "passed", duration: 0,
            pageInfo: { path: page.path, query: page.query },
          });
        }

        return {
          content: [
            { type: "text", text: JSON.stringify(info, null, 2) },
          ],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("get_page_info", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [
            {
              type: "text",
              text: `获取页面信息失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // get_page_data — 获取当前页面 data
  server.tool(
    "get_page_data",
    "获取当前页面的 data 数据，支持按 dataPath 取子集",
    {
      dataPath: z
        .string()
        .optional()
        .describe("数据路径，如 'list[0].name'，不传则返回全部 data"),
    },
    async ({ dataPath }) => {
      try {
        const mp = connectionManager.getMiniProgram();
        const page = await mp.currentPage();
        if (!page) throw new Error("当前无活动页面");
        const data = await page.data(dataPath);

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "get_page_data", params: { dataPath },
            result: `data retrieved`, status: "passed", duration: 0,
          });
        }

        return {
          content: [
            { type: "text", text: JSON.stringify(data, null, 2) },
          ],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("get_page_data", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [
            {
              type: "text",
              text: `获取页面数据失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "wait_for_page_data",
    "等待页面 data 满足条件，替代固定 waitFor，适合异步 setData 场景",
    {
      dataPath: z.string().optional().describe("数据路径，如 'list[0].name'"),
      notEmpty: z.boolean().optional().describe("等待值非空"),
      equals: z.any().optional().describe("等待值严格等于该值"),
      contains: z.string().optional().describe("等待值字符串包含该内容"),
      timeoutMs: z.number().optional().describe("等待超时，默认 10000ms"),
      intervalMs: z.number().optional().describe("轮询间隔，默认 500ms"),
    },
    async ({ dataPath, notEmpty, equals, contains, timeoutMs, intervalMs }) => {
      const startTime = Date.now();
      try {
        const mp = connectionManager.getMiniProgram();
        const timeout = timeoutMs ?? 10000;
        const interval = Math.max(200, intervalMs ?? 500);
        let actual: any = undefined;
        while (Date.now() - startTime <= timeout) {
          const page = await mp.currentPage();
          if (!page) throw new Error("当前无活动页面");
          actual = await page.data(dataPath);
          const passed = notEmpty
            ? actual !== undefined && actual !== null && actual !== ""
            : equals !== undefined
              ? actual === equals
              : contains !== undefined
                ? String(actual ?? "").includes(contains)
                : actual !== undefined;
          if (passed) {
            if (sessionManager.isActive()) {
              await sessionManager.recordStep({
                action: "wait_for_page_data",
                params: { dataPath, notEmpty, equals, contains, timeoutMs: timeout, intervalMs: interval },
                result: "condition matched",
                status: "passed",
                duration: Date.now() - startTime,
              });
            }
            return {
              content: [{ type: "text", text: JSON.stringify({ actual, elapsedMs: Date.now() - startTime }, null, 2) }],
            };
          }
          await new Promise((resolve) => setTimeout(resolve, interval));
        }

        const message = `等待页面 data 超时: ${dataPath ?? "全部 data"}`;
        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "wait_for_page_data",
            params: { dataPath, notEmpty, equals, contains, timeoutMs: timeout, intervalMs: interval },
            result: message,
            status: "failed",
            duration: Date.now() - startTime,
            failureType: "TIMEOUT",
          });
        }
        return {
          content: [{ type: "text", text: JSON.stringify({ message, actual }, null, 2) }],
          isError: true,
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("wait_for_page_data", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [{ type: "text", text: `等待页面 data 失败: ${error instanceof Error ? error.message : String(error)}` }],
          isError: true,
        };
      }
    }
  );

  // get_wxml — 获取页面或元素的 WXML 结构
  server.tool(
    "get_wxml",
    "获取页面或指定元素的 WXML 结构，为选择器交互做准备",
    {
      selector: z
        .string()
        .optional()
        .describe("CSS 选择器，如 '.container'、'#list'，不传则获取 page 根元素的 WXML"),
    },
    async ({ selector }) => {
      try {
        const mp = connectionManager.getMiniProgram();
        const page = await mp.currentPage();
        if (!page) throw new Error("当前无活动页面");

        if (!selector) {
          // 获取 page 根元素
          const el = await page.$("page");
          if (!el) {
            return {
              content: [
                { type: "text", text: "未找到 page 根元素" },
              ],
              isError: true,
            };
          }
          const wxml = await el.wxml();

          if (sessionManager.isActive()) {
            await sessionManager.recordStep({
              action: "get_wxml", params: { selector },
              result: `wxml retrieved (page root)`, status: "passed", duration: 0,
            });
          }

          return {
            content: [{ type: "text", text: wxml }],
          };
        }

        const el = await page.$(selector);
        if (!el) {
          return {
            content: [
              {
                type: "text",
                text: `未找到匹配 "${selector}" 的元素`,
              },
            ],
            isError: true,
          };
        }
        const wxml = await el.outerWxml();

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "get_wxml", params: { selector },
            result: `wxml retrieved (${selector})`, status: "passed", duration: 0,
          });
        }

        return {
          content: [{ type: "text", text: wxml }],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("get_wxml", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [
            {
              type: "text",
              text: `获取 WXML 失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}
