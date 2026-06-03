import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { connectionManager } from "../connection.js";
import { deviceRemoteManager } from "../device-remote.js";
import { sessionManager } from "../test-session.js";

/**
 * 注册真机调试相关工具
 * 基于 miniprogram-automator 的 remote() 方法实现
 */
export function registerDeviceConnectTools(server: McpServer) {
  // enable_remote_debug — 启用真机调试（异步模式）
  server.tool(
    "enable_remote_debug",
    "启用真机调试模式。开发者工具会显示二维码，用户扫码后连接真机。连接是异步的，需调用 check_remote_connection 确认是否已连接",
    {
      auto: z
        .boolean()
        .optional()
        .describe("是否自动连接（如果之前已扫码），默认 false")
    },
    async ({ auto }) => {
      const startTime = Date.now();
      try {
        const mp = connectionManager.getMiniProgram();

        const projectPath = connectionManager.getProjectPath();
        if (!projectPath) {
          return {
            content: [{ type: "text", text: "未连接到开发者工具，请先调用 connect" }],
            isError: true,
          };
        }

        const result = await deviceRemoteManager.enableRemoteDebug(mp, auto ?? false);

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "enable_remote_debug",
            params: { auto: auto ?? false },
            result: result.status,
            status: result.status === "error" ? "failed" : "passed",
            duration: Date.now() - startTime,
          });
        }

        return {
          content: [{ type: "text", text: result.message }],
          isError: result.status === "error",
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError(
            "enable_remote_debug",
            error instanceof Error ? error.message : String(error)
          );
        }
        return {
          content: [
            {
              type: "text",
              text: `启用真机调试失败: ${error instanceof Error ? error.message : String(error)}

可能的原因：
1. 开发者工具未打开项目
2. 未在开发者工具中开启"服务端口"（设置 → 安全设置）
3. miniprogram-automator 版本过低（需要 2.7.3+）`
            },
          ],
          isError: true,
        };
      }
    }
  );

  // check_remote_connection — 检查真机调试连接状态
  server.tool(
    "check_remote_connection",
    "检查真机调试的连接状态。用于确认用户是否已完成扫码连接",
    {},
    async () => {
      try {
        const result = await deviceRemoteManager.checkConnectionStatus();

        return {
          content: [{ type: "text", text: result.message }],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `检查状态失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // disable_remote_debug — 禁用真机调试
  server.tool(
    "disable_remote_debug",
    "关闭真机调试模式，回到模拟器模式继续测试",
    {},
    async () => {
      const startTime = Date.now();
      try {
        const mp = connectionManager.getMiniProgram();
        const result = await deviceRemoteManager.disableRemoteDebug(mp);

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "disable_remote_debug",
            params: {},
            result: "remote debug disabled",
            status: "passed",
            duration: Date.now() - startTime,
          });
        }

        return {
          content: [{ type: "text", text: result }],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          await sessionManager.recordError(
            "disable_remote_debug",
            error instanceof Error ? error.message : String(error)
          );
        }
        return {
          content: [
            {
              type: "text",
              text: `关闭真机调试失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // get_remote_debug_status — 获取真机调试状态（旧版兼容）
  server.tool(
    "get_remote_debug_status",
    "获取当前真机调试的状态（是否启用、是否已连接）",
    {},
    async () => {
      try {
        const result = await deviceRemoteManager.checkConnectionStatus();

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  status: result.status,
                  connected: result.status === "connected",
                  message: result.message,
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `获取状态失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );
}
