import fs from "fs/promises";
import path from "path";

// ============ 数据结构 ============

export interface TestCaseDef {
  name: string;
  steps: { id: number; action: string; params: Record<string, any>; description: string }[];
}

export interface StepRecord {
  stepNo: number;
  action: string;
  params: Record<string, any>;
  result: string;
  status: "passed" | "failed";
  duration: number;
  screenshotPath?: string;
  snapshotPath?: string;
  networkData?: any[];
  pageInfo?: { path: string; query?: any };
  error?: string;
  failureType?: string;
  warning?: string;
  timestamp: string;
  actual?: any;
}

export interface CaseProgress {
  name: string;
  status: "pending" | "running" | "passed" | "failed" | "skipped";
  steps: StepRecord[];
  startTime?: string;
  endTime?: string;
}

export interface ErrorRecord {
  caseIndex: number;
  stepNo: number;
  action: string;
  error: string;
  failureType?: string;
  screenshotPath?: string;
  pageInfo?: { path: string };
  timestamp: string;
}

export interface SessionData {
  id: string;
  name: string;
  status: "running" | "completed" | "failed" | "stopped";
  startTime: string;
  endTime?: string;
  outputDir: string;
  paths: {
    reports: string;
    logs: string;
    screenshots: string;
    snapshots: string;
    network: string;
  };
  cases: CaseProgress[];
  currentCaseIndex: number;
  operationPath: string[];
  errors: ErrorRecord[];
  stopOnError: "smart" | "always" | "never";
}

export interface ProgressSummary {
  status: string;
  completedCases: number;
  totalCases: number;
  currentCase: string;
  currentStep: number;
  totalStepsInCase: number;
  totalStepsCompleted: number;
  totalStepsAll: number;
  errors: number;
  elapsed: string;
}

// ============ 会话管理器 ============

class TestSessionManager {
  private session: SessionData | null = null;
  private testCases: TestCaseDef[] = [];
  private stepPointer = { caseIndex: 0, stepIndex: 0 };
  private globalStepNo = 0;
  private startTimestamp = 0;
  private finishing = false;

  // ---- 生命周期 ----

  async start(
    name: string,
    outputDir: string,
    testCases: TestCaseDef[],
    stopOnError: "smart" | "always" | "never" = "smart"
  ): Promise<string> {
    const id = new Date().toISOString().replace(/[:.]/g, "-");

    const paths = {
      reports: path.join(outputDir, "reports"),
      logs: path.join(outputDir, "logs"),
      screenshots: path.join(outputDir, "artifacts", "screenshots"),
      snapshots: path.join(outputDir, "artifacts", "snapshots"),
      network: path.join(outputDir, "artifacts", "network"),
    };
    await fs.mkdir(outputDir, { recursive: true });
    await Promise.all(Object.values(paths).map((dir) => fs.mkdir(dir, { recursive: true })));

    this.testCases = testCases;
    this.stepPointer = { caseIndex: 0, stepIndex: 0 };
    this.globalStepNo = 0;
    this.startTimestamp = Date.now();
    this.finishing = false;

    this.session = {
      id,
      name,
      status: "running",
	      startTime: new Date().toISOString(),
	      outputDir,
      paths,
	      cases: testCases.map((tc) => ({
        name: tc.name,
        status: "pending",
        steps: [],
      })),
      currentCaseIndex: 0,
      operationPath: [],
      errors: [],
      stopOnError,
    };

    // 启动第一个用例
    if (testCases.length > 0) {
      this.session.cases[0].status = "running";
      this.session.cases[0].startTime = new Date().toISOString();
    }

    await this.writeProgress();
    return id;
  }

  isActive(): boolean {
    return this.session !== null && this.session.status === "running";
  }

  getOutputDir(): string | null {
    return this.session?.outputDir ?? null;
  }

  getPaths(): SessionData["paths"] | null {
    return this.session?.paths ?? null;
  }

  getCurrentCaseIndex(): number {
    return this.stepPointer.caseIndex;
  }

  // ---- 步骤记录 ----

  async recordStep(record: {
    action: string;
    params?: Record<string, any>;
    result?: string;
    status: "passed" | "failed";
    duration?: number;
    screenshotPath?: string;
    snapshotPath?: string;
    networkData?: any[];
    pageInfo?: { path: string; query?: any };
    error?: string;
    failureType?: string;
    warning?: string;
    /** run_test_case 需要等断言记录完再推进用例；手动会话保持默认自动推进 */
    autoAdvanceCase?: boolean;
  }): Promise<void> {
    if (!this.session || !this.isActive()) return;

    this.globalStepNo++;

    const step: StepRecord = {
      stepNo: this.globalStepNo,
      action: record.action,
      params: record.params ?? {},
      result: record.result ?? "",
      status: record.status,
      duration: record.duration ?? 0,
      screenshotPath: record.screenshotPath,
      snapshotPath: record.snapshotPath,
      networkData: record.networkData,
      pageInfo: record.pageInfo,
      error: record.error,
      failureType: record.failureType,
      warning: record.warning,
      timestamp: new Date().toISOString(),
    };

    // 记录到当前用例
    const ci = this.stepPointer.caseIndex;
    if (ci < this.session.cases.length) {
      this.session.cases[ci].steps.push(step);
    }

    // 操作路径
    const pathEntry = this.formatOperationPath(step);
    this.session.operationPath.push(pathEntry);

    // 失败处理
    if (record.status === "failed") {
      this.session.errors.push({
        caseIndex: ci,
        stepNo: this.globalStepNo,
        action: record.action,
        error: record.error ?? "unknown error",
        failureType: record.failureType ?? "FAIL",
        screenshotPath: record.screenshotPath,
        pageInfo: record.pageInfo,
        timestamp: new Date().toISOString(),
      });

      // 停止当前用例
      if (ci < this.session.cases.length) {
        this.session.cases[ci].status = "failed";
        this.session.cases[ci].endTime = new Date().toISOString();
      }

      await this.writeProgress();
      await this.handleFailStop(ci);
      return;
    }

    // 推进步骤指针
    this.stepPointer.stepIndex++;

    // 当前用例步骤执行完 → 切到下一个用例
    if (record.autoAdvanceCase !== false && ci < this.testCases.length) {
      const currentCaseDef = this.testCases[ci];
      if (this.stepPointer.stepIndex >= currentCaseDef.steps.length) {
        this.session.cases[ci].status = "passed";
        this.session.cases[ci].endTime = new Date().toISOString();

        this.stepPointer.caseIndex++;
        this.stepPointer.stepIndex = 0;

        if (this.stepPointer.caseIndex < this.testCases.length) {
          this.session.cases[this.stepPointer.caseIndex].status = "running";
          this.session.cases[this.stepPointer.caseIndex].startTime = new Date().toISOString();
          this.session.currentCaseIndex = this.stepPointer.caseIndex;
        }
      }
    }

    await this.writeProgress();

    // 所有用例完成 → 自动结束
    if (record.autoAdvanceCase !== false && this.stepPointer.caseIndex >= this.testCases.length) {
      await this.autoFinish();
    }
  }

  async recordError(
    action: string,
    error: string,
    mp?: any
  ): Promise<void> {
    if (!this.session || !this.isActive()) return;

    let screenshotPath: string | undefined;
    if (mp) {
      screenshotPath = await this.autoScreenshot(mp, `error_${action}`);
    }

    let pageInfo: { path: string } | undefined;
    if (mp) {
      try {
        const p = await mp.currentPage();
        if (p) pageInfo = { path: p.path };
      } catch {}
    }

    await this.recordStep({
      action,
      status: "failed",
      error,
      failureType: "FAIL",
      screenshotPath,
      pageInfo,
    });
  }

  // ---- 断言记录（供 run_test_case 使用） ----

  async recordAssertion(record: {
    stepId: number;
    type: string;
    passed: boolean;
    message: string;
    expect?: Record<string, any>;
    actual?: any;
  }): Promise<void> {
    if (!this.session || !this.isActive()) return;

    this.globalStepNo++;

    const step: StepRecord = {
      stepNo: this.globalStepNo,
      action: `assert:${record.type}`,
      params: { stepId: record.stepId, expect: record.expect },
      result: record.message,
      status: record.passed ? "passed" : "failed",
      duration: 0,
      actual: record.actual,
      timestamp: new Date().toISOString(),
    };

    const ci = this.stepPointer.caseIndex;
    if (ci < this.session.cases.length) {
      this.session.cases[ci].steps.push(step);
    }

    const pathEntry = this.formatOperationPath(step);
    this.session.operationPath.push(pathEntry);

    if (!record.passed) {
      this.session.errors.push({
        caseIndex: ci,
        stepNo: this.globalStepNo,
        action: `assert:${record.type}`,
        error: record.message,
        timestamp: new Date().toISOString(),
      });

      if (ci < this.session.cases.length) {
        this.session.cases[ci].status = "failed";
        this.session.cases[ci].endTime = new Date().toISOString();
      }

      await this.writeProgress();
      await this.handleFailStop(ci);
      return;
    }

    await this.writeProgress();
  }

  // ---- 用例边界控制（供 run_test_case 使用） ----

  /** 标记当前用例已通过并推进到下一个 */
  async advanceCase(): Promise<void> {
    if (!this.session || !this.isActive()) return;
    const ci = this.stepPointer.caseIndex;
    if (ci < this.session.cases.length && this.session.cases[ci].status === "running") {
      this.session.cases[ci].status = "passed";
      this.session.cases[ci].endTime = new Date().toISOString();
    }
    this.stepPointer.caseIndex++;
    this.stepPointer.stepIndex = 0;
    if (this.stepPointer.caseIndex < this.testCases.length) {
      this.session.cases[this.stepPointer.caseIndex].status = "running";
      this.session.cases[this.stepPointer.caseIndex].startTime = new Date().toISOString();
      this.session.currentCaseIndex = this.stepPointer.caseIndex;
    }
    await this.writeProgress();
    if (this.stepPointer.caseIndex >= this.testCases.length) {
      await this.autoFinish();
    }
  }

  /** 强制结束会话并生成报告 */
  async finish(status?: "completed" | "failed"): Promise<void> {
    await this.autoFinish(status);
  }

  // ---- 截图 & 快照 ----

  async savePageSnapshot(mp: any, label: string): Promise<string | undefined> {
    if (!this.session) return undefined;
    try {
      const [pageInfo, pageData, wxml] = await Promise.all([
        mp.getPageInfo?.().catch(() => null),
        mp.getPageData?.().catch(() => null),
        mp.getWxml?.().catch(() => null),
      ]);

      const snapshot = {
        timestamp: new Date().toISOString(),
        pageInfo,
        pageData,
        wxml,
      };

      const safeName = label.replace(/[^a-zA-Z0-9_\-]/g, "_").substring(0, 50);
      const ci = this.stepPointer.caseIndex;
      const caseName = ci < this.testCases.length
        ? `TC${String(ci + 1).padStart(2, "0")}`
        : "TC_unknown";
      const fileName = `${caseName}_step${this.globalStepNo + 1}_${safeName}.json`;
      const filePath = path.join(this.session.paths.snapshots, fileName);
      await fs.writeFile(filePath, JSON.stringify(snapshot, null, 2));
      return filePath;
    } catch {
      return undefined;
    }
  }

  async autoScreenshot(mp: any, label: string): Promise<string | undefined> {
    if (!this.session) return undefined;
    try {
      const safeName = label.replace(/[^a-zA-Z0-9_\-]/g, "_").substring(0, 50);
      const ci = this.stepPointer.caseIndex;
      const caseName = ci < this.testCases.length
        ? `TC${String(ci + 1).padStart(2, "0")}`
        : "TC_unknown";
      const fileName = `${caseName}_step${this.globalStepNo + 1}_${safeName}.png`;
      const filePath = path.join(this.session.paths.screenshots, fileName);
      await mp.screenshot({ path: filePath });
      return filePath;
    } catch {
      return undefined;
    }
  }

  // ---- 进度查询 ----

  getProgress(): ProgressSummary {
    if (!this.session) {
      return {
        status: "inactive",
        completedCases: 0, totalCases: 0,
        currentCase: "", currentStep: 0, totalStepsInCase: 0,
        totalStepsCompleted: 0, totalStepsAll: 0,
        errors: 0, elapsed: "0s",
      };
    }

    const completedCases = this.session.cases.filter(
      (c) => c.status === "passed" || c.status === "failed"
    ).length;

    const ci = this.stepPointer.caseIndex;
    const currentCase = ci < this.testCases.length ? this.testCases[ci].name : "完成";
    const totalStepsInCase = ci < this.testCases.length ? this.testCases[ci].steps.length : 0;
    const totalStepsAll = this.testCases.reduce((sum, tc) => sum + tc.steps.length, 0);

    const elapsed = Math.round((Date.now() - this.startTimestamp) / 1000);
    const mins = Math.floor(elapsed / 60);
    const secs = elapsed % 60;
    const elapsedStr = mins > 0 ? `${mins}分${secs}秒` : `${secs}秒`;

    return {
      status: this.session.status,
      completedCases,
      totalCases: this.testCases.length,
      currentCase,
      currentStep: this.stepPointer.stepIndex,
      totalStepsInCase,
      totalStepsCompleted: this.globalStepNo,
      totalStepsAll,
      errors: this.session.errors.length,
      elapsed: elapsedStr,
    };
  }

  // ---- 内部方法 ----

  private async handleFailStop(caseIndex: number): Promise<void> {
    if (!this.session) return;

    const strategy = this.session.stopOnError;

    if (strategy === "never") {
      // 跳到下一个用例
      this.stepPointer.caseIndex++;
      this.stepPointer.stepIndex = 0;
      if (this.stepPointer.caseIndex < this.testCases.length) {
        this.session.cases[this.stepPointer.caseIndex].status = "running";
        this.session.cases[this.stepPointer.caseIndex].startTime = new Date().toISOString();
        this.session.currentCaseIndex = this.stepPointer.caseIndex;
        await this.writeProgress();
      } else {
        await this.autoFinish();
      }
      return;
    }

    if (strategy === "always") {
      // 标记所有后续用例为 skipped
      for (let i = caseIndex + 1; i < this.session.cases.length; i++) {
        if (this.session.cases[i].status === "pending") {
          this.session.cases[i].status = "skipped";
        }
      }
      await this.autoFinish("failed");
      return;
    }

    // strategy === "smart"
    // 检查后续用例是否依赖相同起始页面
    const failedCase = this.testCases[caseIndex];
    const hasPageModification = this.session.errors.some(
      (e) => e.caseIndex === caseIndex &&
        (e.action === "navigate_to" || e.action === "tap")
    );

    if (hasPageModification) {
      // 页面状态可能被破坏，停止所有
      for (let i = caseIndex + 1; i < this.session.cases.length; i++) {
        if (this.session.cases[i].status === "pending") {
          this.session.cases[i].status = "skipped";
        }
      }
      await this.autoFinish("failed");
    } else {
      // 非页面操作失败，继续下一个用例
      this.stepPointer.caseIndex++;
      this.stepPointer.stepIndex = 0;
      if (this.stepPointer.caseIndex < this.testCases.length) {
        this.session.cases[this.stepPointer.caseIndex].status = "running";
        this.session.cases[this.stepPointer.caseIndex].startTime = new Date().toISOString();
        this.session.currentCaseIndex = this.stepPointer.caseIndex;
        await this.writeProgress();
      } else {
        await this.autoFinish();
      }
    }
  }

  private async autoFinish(overrideStatus?: "completed" | "failed"): Promise<void> {
    if (!this.session || this.finishing) return;
    this.finishing = true;

    const hasFailed = this.session.cases.some((c) => c.status === "failed");
    this.session.status = overrideStatus ?? (hasFailed ? "failed" : "completed");
    this.session.endTime = new Date().toISOString();

    await this.writeProgress();
    await this.generateReport();

    // 不清空 session，允许 getProgress 查询最终结果
  }

  private async writeProgress(): Promise<void> {
    if (!this.session) return;
    const progressPath = path.join(this.session.paths.logs, "progress.json");
    const data = {
      ...this.session,
      progress: this.getProgress(),
    };
    await fs.writeFile(progressPath, JSON.stringify(data, null, 2));
    await fs.writeFile(
      path.join(this.session.outputDir, "progress.json"),
      JSON.stringify(data, null, 2)
    );
  }

  // ---- 报告生成 ----

  async generateReport(): Promise<{ mdPath: string; jsonPath: string }> {
    if (!this.session) throw new Error("无活跃会话");

    const outputDir = this.session.outputDir;
    const mdPath = path.join(this.session.paths.reports, "report.md");
    const jsonPath = path.join(this.session.paths.reports, "report.json");

    // Markdown 报告
    const md = this.buildMarkdownReport();
    await fs.writeFile(mdPath, md);
    await fs.writeFile(path.join(outputDir, "report.md"), md);

    // JSON 报告
    const jsonData = {
      name: this.session.name,
      id: this.session.id,
      status: this.session.status,
      startTime: this.session.startTime,
      endTime: this.session.endTime,
      cases: this.session.cases,
      errors: this.session.errors,
      operationPath: this.session.operationPath,
      progress: this.getProgress(),
    };
    await fs.writeFile(jsonPath, JSON.stringify(jsonData, null, 2));
    await fs.writeFile(path.join(outputDir, "report.json"), JSON.stringify(jsonData, null, 2));

    const networkData = this.session.cases.flatMap((c) =>
      c.steps.flatMap((st) =>
        (st.networkData ?? []).map((req) => ({
          case: c.name,
          stepNo: st.stepNo,
          action: st.action,
          ...req,
        }))
      )
    );
    await fs.writeFile(
      path.join(this.session.paths.network, "network.json"),
      JSON.stringify(networkData, null, 2)
    );

    return { mdPath, jsonPath };
  }

  private buildMarkdownReport(): string {
    if (!this.session) return "";

    const s = this.session;
    const progress = this.getProgress();
    const lines: string[] = [];

    // 标题
    lines.push(`# 测试报告 — ${s.name}`);
    lines.push("");

    // 概览
    const passedCases = s.cases.filter((c) => c.status === "passed").length;
    const failedCases = s.cases.filter((c) => c.status === "failed").length;
    const skippedCases = s.cases.filter((c) => c.status === "skipped").length;
    const overallResult = failedCases === 0 && skippedCases === 0 ? "PASS" : "FAIL";

    lines.push("## 概览");
    lines.push("| 项目 | 值 |");
    lines.push("|------|------|");
    lines.push(`| 执行时间 | ${s.startTime} |`);
    lines.push(`| 结束时间 | ${s.endTime ?? "-"} |`);
    lines.push(`| 总耗时 | ${progress.elapsed} |`);
    lines.push(`| 用例数 | ${s.cases.length} |`);
    lines.push(`| 通过 | ${passedCases} |`);
    lines.push(`| 失败 | ${failedCases} |`);
    lines.push(`| 跳过 | ${skippedCases} |`);
    lines.push(`| 结果 | **${overallResult}** |`);
    lines.push(`| 输出目录 | ${s.outputDir} |`);
    lines.push(`| 主报告 | ${path.relative(s.outputDir, path.join(s.paths.reports, "report.md"))} |`);
    lines.push(`| 截图目录 | ${path.relative(s.outputDir, s.paths.screenshots)} |`);
    lines.push("");

    const allSteps = s.cases.flatMap((c) => c.steps);
    const warnings = allSteps.filter((st) => st.warning);
    const allRequests = allSteps.flatMap((st) => st.networkData ?? []);
    const slowRequests = allRequests
      .filter((req: any) => typeof req.duration === "number")
      .sort((a: any, b: any) => b.duration - a.duration)
      .slice(0, 8);

    if (warnings.length > 0) {
      lines.push("## 警告");
      warnings.forEach((st) => {
        lines.push(`- 步骤 ${st.stepNo} ${st.action}: ${st.warning}`);
      });
      lines.push("");
    }

    if (slowRequests.length > 0) {
      lines.push("## 慢接口排行");
      lines.push("| # | Method | URL | 状态 | 耗时 |");
      lines.push("|---|--------|-----|------|------|");
      slowRequests.forEach((req: any, index) => {
        lines.push(
          `| ${index + 1} | ${req.method ?? "GET"} | ${this.extractApiPath(req.url)} | ${req.status ?? "-"} | ${req.duration ?? "-"}ms |`
        );
      });
      lines.push("");
    }

    // 用例总表
    lines.push("## 用例总表");
    lines.push("| # | 用例名 | 结果 | 步骤数 | 耗时 |");
    lines.push("|---|--------|------|--------|------|");
    s.cases.forEach((c, i) => {
      const stepCount = c.steps.length;
      const totalDuration = c.steps.reduce((sum, st) => sum + st.duration, 0);
      const durationStr = totalDuration > 1000
        ? `${(totalDuration / 1000).toFixed(1)}s`
        : `${totalDuration}ms`;
      const statusEmoji = c.status === "passed" ? "✅" : c.status === "failed" ? "❌" : "⏭️";
      lines.push(`| ${i + 1} | ${c.name} | ${statusEmoji} ${c.status.toUpperCase()} | ${stepCount} | ${durationStr} |`);
    });
    lines.push("");

    // 各用例详情
    s.cases.forEach((c, ci) => {
      if (c.status === "skipped") return;

      lines.push(`## ${c.name}`);
      lines.push("");

      // 步骤表
      lines.push("### 执行步骤");
      lines.push("| # | 操作 | 描述 | 结果 | 类型 | 耗时 |");
      lines.push("|---|------|------|------|------|------|");
      c.steps.forEach((st) => {
        const statusMark = st.warning
          ? "⚠️"
          : st.status === "passed" ? "✅" : "❌";
        const durationStr = st.duration > 1000
          ? `${(st.duration / 1000).toFixed(1)}s`
          : `${st.duration}ms`;
        const desc = this.getStepDescription(st);
        lines.push(`| ${st.stepNo} | ${st.action} | ${desc} | ${statusMark} | ${st.failureType ?? (st.warning ? "WARNING" : "-")} | ${durationStr} |`);
      });
      lines.push("");

      // 截图
      const screenshotSteps = c.steps.filter((st) => st.screenshotPath);
      if (screenshotSteps.length > 0) {
        lines.push("### 截图");
        screenshotSteps.forEach((st) => {
          lines.push(`![步骤${st.stepNo} ${st.action}](${st.screenshotPath})`);
        });
        lines.push("");
      }

      // 快照
      const snapshotSteps = c.steps.filter((st) => st.snapshotPath);
      if (snapshotSteps.length > 0) {
        lines.push("### 页面快照");
        snapshotSteps.forEach((st) => {
          lines.push(`- [步骤${st.stepNo} ${st.action}](${st.snapshotPath})`);
        });
        lines.push("");
      }

      // 接口数据
      const networkSteps = c.steps.filter((st) => st.networkData && st.networkData.length > 0);
      if (networkSteps.length > 0) {
        lines.push("### 接口数据");
        networkSteps.forEach((st) => {
          st.networkData!.forEach((req: any) => {
            lines.push(`#### ${req.method ?? "GET"} ${this.extractApiPath(req.url)}`);
            lines.push(`- 状态: ${req.status}`);
            lines.push(`- 耗时: ${req.duration ?? "-"}ms`);
            if (req.requestData) {
              lines.push(`- 请求参数: \`${JSON.stringify(req.requestData).substring(0, 200)}\``);
            }
            if (req.responseData) {
              const respStr = JSON.stringify(req.responseData);
              lines.push(`- 响应数据: \`${respStr.substring(0, 300)}${respStr.length > 300 ? "..." : ""}\``);
            }
            lines.push("");
          });
        });
      }

      // 错误信息
      const caseErrors = s.errors.filter((e) => e.caseIndex === ci);
      if (caseErrors.length > 0) {
        lines.push("### 错误");
        caseErrors.forEach((e) => {
          lines.push(`- **步骤 ${e.stepNo}** (${e.action}, ${e.failureType ?? "FAIL"}): ${e.error}`);
          if (e.pageInfo) lines.push(`  - 页面: ${e.pageInfo.path}`);
          if (e.screenshotPath) {
            lines.push(`  - ![错误截图](${e.screenshotPath})`);
          }
        });
        lines.push("");
      }

      lines.push("---");
      lines.push("");
    });

    // 操作路径
    lines.push("## 操作路径");
    lines.push("```text");
    s.operationPath.forEach((op, i) => {
      lines.push(`${i + 1}. ${op}`);
    });
    lines.push("```");
    lines.push("");

    // 报告尾部
    lines.push("---");
    lines.push(`*报告生成时间: ${new Date().toISOString()}*`);

    return lines.join("\n");
  }

  private getStepDescription(step: StepRecord): string {
    const p = step.params;
    if (step.action.startsWith("assert:")) {
      return `断言 ${step.action.slice(7)} — ${step.result || ""}`;
    }
    switch (step.action) {
      case "navigate_to": return `${p.method ?? "navigateTo"} ${p.url ?? ""}`;
      case "tap": return `点击 "${p.text ?? p.selector ?? ""}"`;
      case "input": return `输入 "${p.value ?? ""}" (${p.label ?? p.selector ?? ""})`;
      case "select": return `选择 index=${p.value} (${p.label ?? p.selector ?? ""})`;
      case "get_elements": return `查找 "${p.text ?? p.selector ?? ""}"`;
      case "screenshot": return `截图 (waitFor: ${p.waitFor ?? 3000}ms)`;
      case "snapshot": return `快照 (waitFor: ${p.waitFor ?? 3000}ms)`;
      case "get_network_log": return `获取网络日志 (filter: ${p.url ?? "all"})`;
      case "start_network_capture": return "开始网络抓包";
      case "stop_network_capture": return "停止网络抓包";
      case "get_page_info": return "获取页面信息";
      case "get_page_data": return `获取页面数据 (${p.dataPath ?? "all"})`;
      case "get_page_stack": return "获取页面栈";
      case "get_wxml": return `获取 WXML (${p.selector ?? "page"})`;
      case "evaluate": return "执行 JS";
      default: return step.result || step.action;
    }
  }

  private formatOperationPath(step: StepRecord): string {
    const p = step.params;
    const statusMark = step.status === "passed" ? "✓" : "✗";
    if (step.action.startsWith("assert:")) {
      return `${statusMark} assert:${p.type || step.action.slice(7)} (stepId=${p.stepId}) — ${step.result}`;
    }
    switch (step.action) {
      case "navigate_to": return `${statusMark} navigate_to → ${p.method ?? "navigateTo"} ${p.url ?? ""}`;
      case "tap": return `${statusMark} tap → "${p.text ?? p.selector ?? ""}"`;
      case "input": return `${statusMark} input → "${p.value ?? ""}"`;
      case "screenshot": return `${statusMark} screenshot (${p.waitFor ?? 3000}ms)`;
      case "get_elements": {
        const count = step.result.match(/count: (\d+)/)?.[1] ?? "?";
        return `${statusMark} get_elements → "${p.text ?? p.selector ?? ""}" (found: ${count})`;
      }
      case "get_network_log": {
        const n = Array.isArray(step.networkData) ? step.networkData.length : 0;
        return `${statusMark} get_network_log → filter: "${p.url ?? "all"}" (${n} requests)`;
      }
      default: return `${statusMark} ${step.action}`;
    }
  }

  private extractApiPath(url?: string): string {
    if (!url) return "unknown";
    try {
      const u = new URL(url);
      return u.pathname;
    } catch {
      return url.substring(0, 80);
    }
  }

  // ---- 重置 ----

  reset(): void {
    this.session = null;
    this.testCases = [];
    this.stepPointer = { caseIndex: 0, stepIndex: 0 };
    this.globalStepNo = 0;
    this.startTimestamp = 0;
    this.finishing = false;
  }
}

export const sessionManager = new TestSessionManager();
