import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sessionManager, TestCaseDef } from "../test-session.js";
import { connectionManager } from "../connection.js";
import fs from "fs/promises";
import path from "path";

interface TestSuiteFile {
  name?: string;
  description?: string;
  stopOnError?: "smart" | "always" | "never";
  testCases?: {
    name: string;
    steps: { id: number; action: string; params: Record<string, any>; description: string }[];
    assertions?: any[];
  }[];
  steps?: { id: number; action: string; params: Record<string, any>; description: string }[];
  assertions?: any[];
}

function formatRunTimestamp(date = new Date()): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
    "-",
    String(date.getHours()).padStart(2, "0"),
    String(date.getMinutes()).padStart(2, "0"),
    String(date.getSeconds()).padStart(2, "0"),
  ].join("");
}

function safeSlug(value: string): string {
  return value.replace(/[^a-zA-Z0-9_\-\u4e00-\u9fa5]/g, "_").substring(0, 80);
}

function defaultRunOutputDir(filePath: string, suiteName?: string): string {
  const projectPath = connectionManager.getProjectPath();
  const root = projectPath
    ? path.join(projectPath, ".test-runs")
    : path.join(path.dirname(filePath), ".test-runs");
  return path.join(root, `${safeSlug(suiteName || path.basename(filePath, ".json"))}-${formatRunTimestamp()}`);
}

export function registerTestSessionTools(server: McpServer) {
  server.tool(
    "start_test_session",
    "开启测试会话，传入测试用例 JSON 文件路径。之后所有 MCP 工具调用会自动记录进度、截图、接口数据，所有步骤完成或失败时自动生成测试报告",
    {
      filePath: z.string().describe("测试用例 JSON 文件的绝对路径"),
      outputDir: z.string().optional().describe("报告输出目录，默认在 JSON 同目录下创建 output 文件夹"),
    },
    async ({ filePath, outputDir }) => {
      try {
        if (sessionManager.isActive()) {
          return {
            content: [{ type: "text" as const, text: "已有活跃的测试会话，请先完成当前测试" }],
            isError: true,
          };
        }

        // 读取测试用例
        const raw = await fs.readFile(filePath, "utf-8");
        const fileData: TestSuiteFile = JSON.parse(raw);

        // 解析用例
        let testCases: TestCaseDef[];
        if (fileData.testCases && Array.isArray(fileData.testCases)) {
          testCases = fileData.testCases.map((tc) => ({
            name: tc.name,
            steps: tc.steps,
          }));
        } else if (fileData.steps) {
          testCases = [{
            name: fileData.name || "未命名用例",
            steps: fileData.steps,
          }];
        } else {
          return {
            content: [{ type: "text" as const, text: "测试文件格式无效：需要 testCases 数组或顶层 steps" }],
            isError: true,
          };
        }

        // 确定输出目录
        const stopOnError = fileData.stopOnError ?? "smart";
        const name = fileData.name || path.basename(filePath, ".json");
        const dir = outputDir ?? defaultRunOutputDir(filePath, name);
        const totalSteps = testCases.reduce((sum, tc) => sum + tc.steps.length, 0);

        const sessionId = await sessionManager.start(name, dir, testCases, stopOnError);

        return {
          content: [{
            type: "text" as const,
            text: [
              `测试会话已开启`,
              `会话ID: ${sessionId}`,
              `测试名称: ${name}`,
              `用例数: ${testCases.length}`,
              `总步骤数: ${totalSteps}`,
              `停止策略: ${stopOnError}`,
              `输出目录: ${dir}`,
              ``,
              `现在可以正常调用 MCP 工具执行测试，所有操作将自动记录。`,
              `所有步骤完成或失败时将自动生成测试报告。`,
            ].join("\n"),
          }],
        };
      } catch (error) {
        return {
          content: [{
            type: "text" as const,
            text: `开启测试会话失败: ${error instanceof Error ? error.message : String(error)}`,
          }],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "get_test_progress",
    "获取当前测试会话的执行进度",
    {},
    async () => {
      const progress = sessionManager.getProgress();

      if (progress.status === "inactive") {
        return {
          content: [{ type: "text" as const, text: "当前无活跃的测试会话" }],
        };
      }

      const lines = [
        `状态: ${progress.status}`,
        `用例进度: ${progress.completedCases}/${progress.totalCases}`,
        `当前用例: ${progress.currentCase}`,
        `步骤进度: ${progress.totalStepsCompleted}/${progress.totalStepsAll}`,
        `当前用例步骤: ${progress.currentStep}/${progress.totalStepsInCase}`,
        `错误数: ${progress.errors}`,
        `已用时间: ${progress.elapsed}`,
      ];

      return {
        content: [{ type: "text" as const, text: lines.join("\n") }],
      };
    }
  );

  server.tool(
    "reset_test_session",
    "强制清除当前测试会话状态（不生成报告）。用于 run_test_case 被中断后会话仍停留在 running、无法再次 start_test_session 时；也可在 disconnect 后仍提示「已有活跃会话」时使用。",
    {},
    async () => {
      const wasRunning = sessionManager.isActive();
      sessionManager.reset();
      return {
        content: [{
          type: "text" as const,
          text: wasRunning
            ? "已清除进行中的测试会话，可重新调用 start_test_session。"
            : "已重置测试会话状态（此前无进行中会话或已结束），可重新调用 start_test_session。",
        }],
      };
    }
  );
}
