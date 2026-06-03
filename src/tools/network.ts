import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { connectionManager } from "../connection.js";
import { sessionManager } from "../test-session.js";
import {
  NETWORK_GET_LOG_SCRIPT,
  NETWORK_INJECT_SCRIPT,
  NETWORK_STOP_SCRIPT,
  assertValidNetworkRegex,
  waitForNetwork,
} from "../network-capture.js";

export function registerNetworkTools(server: McpServer) {
  // start_network_capture — 注入 wx.request 拦截器，开始抓包
  server.tool(
    "start_network_capture",
    "开始捕获小程序网络请求。注入 wx.request 拦截器，记录所有接口的请求参数和响应数据",
    {
      clear: z
        .boolean()
        .optional()
        .describe("是否清除已有日志重新开始，默认 true"),
    },
    async ({ clear }) => {
      try {
        const mp = connectionManager.getMiniProgram();
        const shouldClear = clear ?? true;

        const fn = new Function(NETWORK_INJECT_SCRIPT) as () => any;
        const result = await mp.evaluate(fn, shouldClear);

        const alreadyInjected = result === "already_injected";
        let text = shouldClear
          ? "网络抓包已启动（已清除历史日志）"
          : "网络抓包已启动（保留历史日志）";
        if (alreadyInjected) {
          text = shouldClear
            ? "拦截器已存在，已清除历史日志"
            : "拦截器已存在，继续捕获中";
        }

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "start_network_capture", params: { clear: shouldClear },
            result: text, status: "passed", duration: 0,
          });
        }

        return { content: [{ type: "text", text }] };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("start_network_capture", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [
            {
              type: "text",
              text: `启动抓包失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // get_network_log — 获取已捕获的网络请求日志
  server.tool(
    "get_network_log",
    "获取已捕获的网络请求日志，包含 URL、请求参数、响应状态码、响应数据和耗时",
    {
      url: z
        .string()
        .optional()
        .describe(
          "按正则匹配请求 URL（JavaScript RegExp 语法），只返回匹配的请求，例如 trip/plan/detail"
        ),
      clear: z
        .boolean()
        .optional()
        .describe("获取后是否清除日志，默认 false"),
    },
    async ({ url, clear }) => {
      try {
        if (url) {
          const regexError = assertValidNetworkRegex(url);
          if (regexError) {
            return {
              content: [
                {
                  type: "text",
                  text: regexError,
                },
              ],
              isError: true,
            };
          }
        }
        const mp = connectionManager.getMiniProgram();
        const fn = new Function(NETWORK_GET_LOG_SCRIPT) as () => any;
        const logs = await mp.evaluate(fn, url, clear ?? false);

        if (!logs || (Array.isArray(logs) && logs.length === 0)) {
          if (sessionManager.isActive()) {
            await sessionManager.recordStep({
              action: "get_network_log", params: { url, clear: clear ?? false },
              result: "no requests captured", status: "passed", duration: 0,
              networkData: [],
            });
          }
          return {
            content: [
              {
                type: "text",
                text: url
                  ? `未捕获到 URL 匹配正则 /${url}/ 的网络请求（请确认已调用 start_network_capture）`
                  : "未捕获到网络请求（请确认已调用 start_network_capture 并执行了页面操作）",
              },
            ],
          };
        }

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "get_network_log", params: { url, clear: clear ?? false },
            result: `captured ${Array.isArray(logs) ? logs.length : 1} requests`,
            status: "passed", duration: 0,
            networkData: Array.isArray(logs) ? logs : [logs],
          });
        }

        return {
          content: [{ type: "text", text: JSON.stringify(logs, null, 2) }],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("get_network_log", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [
            {
              type: "text",
              text: `获取网络日志失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "wait_network",
    "等待指定网络请求返回，适合慢接口、pending 请求和失败接口诊断。会返回 PASS/TIMEOUT/NETWORK_FAIL/HTTP_STATUS_MISMATCH/WARNING",
    {
      url: z
        .string()
        .optional()
        .describe("按正则匹配请求 URL（JavaScript RegExp 语法）"),
      method: z.string().optional().describe("请求方法，如 GET/POST"),
      timeoutMs: z.number().optional().describe("单次等待超时，默认 30000ms"),
      intervalMs: z.number().optional().describe("轮询间隔，默认 1000ms"),
      expectStatus: z.number().optional().describe("期望 HTTP 状态码，如 200"),
      required: z
        .boolean()
        .optional()
        .describe("是否为关键接口，默认 true；false 时失败只作为 WARNING"),
      retryTimes: z.number().optional().describe("等待重试次数，默认 0"),
      retryIntervalMs: z.number().optional().describe("重试间隔，默认 1000ms"),
      clear: z.boolean().optional().describe("匹配结束后是否清除日志，默认 false"),
    },
    async (params) => {
      const startTime = Date.now();
      try {
        const regexError = assertValidNetworkRegex(params.url);
        if (regexError) {
          return {
            content: [{ type: "text", text: regexError }],
            isError: true,
          };
        }

        const mp = connectionManager.getMiniProgram();
        const outcome = await waitForNetwork(mp, params);
        const status = outcome.ok ? "passed" : "failed";

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "wait_network",
            params,
            result: outcome.message,
            status,
            duration: Date.now() - startTime,
            networkData: outcome.matches,
            failureType: outcome.ok ? undefined : outcome.status,
            warning: outcome.status === "WARNING" ? outcome.message : undefined,
          });
        }

        return {
          content: [{ type: "text", text: JSON.stringify(outcome, null, 2) }],
          isError: !outcome.ok,
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError(
            "wait_network",
            error instanceof Error ? error.message : String(error)
          );
        }
        return {
          content: [{
            type: "text",
            text: `等待接口失败: ${error instanceof Error ? error.message : String(error)}`,
          }],
          isError: true,
        };
      }
    }
  );

  // stop_network_capture — 停止抓包，恢复原始 wx.request
  server.tool(
    "stop_network_capture",
    "停止网络抓包，恢复原始 wx.request",
    {},
    async () => {
      try {
        const mp = connectionManager.getMiniProgram();
        const fn = new Function(NETWORK_STOP_SCRIPT) as () => any;
        const result = await mp.evaluate(fn);

        const text =
          result === "stopped"
            ? "网络抓包已停止，wx.request 已恢复"
            : "当前未在抓包状态";

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "stop_network_capture", params: {},
            result: text, status: "passed", duration: 0,
          });
        }

        return { content: [{ type: "text", text }] };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError("stop_network_capture", error instanceof Error ? error.message : String(error));
        }
        return {
          content: [
            {
              type: "text",
              text: `停止抓包失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}
