import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { connectionManager } from "../connection.js";
import { sessionManager } from "../test-session.js";
import fs from "fs/promises";
import { watch as fsWatch } from "fs";
import path from "path";
import {
  NETWORK_INJECT_SCRIPT,
  NETWORK_STOP_SCRIPT,
  assertValidNetworkRegex,
  getNetworkLogs,
  waitForNetwork,
} from "../network-capture.js";

// 测试用例 JSON 结构
interface TestStep {
  id: number;
  action: string;
  params: Record<string, any>;
  description: string;
}

interface TestAssertion {
  stepId: number;
  type: "network" | "page_path" | "page_data" | "element_exists" | "screenshot";
  expect: Record<string, any>;
}

interface TestCase {
  name: string;
  description: string;
  page?: string;
  steps: TestStep[];
  assertions: TestAssertion[];
}

// 支持多用例文件格式
interface TestSuiteFile {
  name?: string;
  description?: string;
  page?: string;
  stopOnError?: "smart" | "always" | "never";
  requiresDevice?: boolean;
  manualOnly?: boolean;
  environment?: "devtools" | "device";
  testCases?: TestCase[];
  // 兼容单用例格式（顶层直接有 steps，assertions 可选）
  steps?: TestStep[];
  assertions?: TestAssertion[];
}

interface StepResult {
  stepId: number;
  action: string;
  description: string;
  success: boolean;
  output: any;
  error?: string;
  duration: number;
  failureType?: string;
  warning?: string;
}

interface AssertionResult {
  stepId: number;
  type: string;
  expect: Record<string, any>;
  actual: any;
  passed: boolean;
  message: string;
}

function normalizeStep(raw: Partial<TestStep>): TestStep {
  return {
    id: Number(raw.id),
    action: String(raw.action ?? ""),
    params: raw.params ?? {},
    description: raw.description ?? "",
  };
}

function normalizeAssertion(raw: Partial<TestAssertion>): TestAssertion {
  return {
    stepId: Number(raw.stepId),
    type: raw.type as TestAssertion["type"],
    expect: raw.expect ?? {},
  };
}

function normalizeTestCase(raw: Partial<TestCase>, fallbackName: string): TestCase {
  return {
    name: raw.name || fallbackName,
    description: raw.description || "",
    page: raw.page,
    steps: Array.isArray(raw.steps) ? raw.steps.map(normalizeStep) : [],
    assertions: Array.isArray(raw.assertions)
      ? raw.assertions.map(normalizeAssertion)
      : [],
  };
}

const SUPPORTED_TEST_ACTIONS = new Set([
  "navigate_to",
  "start_network_capture",
  "get_network_log",
  "wait_network",
  "stop_network_capture",
  "wait_user_confirm",
  "screenshot",
  "snapshot",
  "get_page_info",
  "get_page_data",
  "wait_for_page_data",
  "get_page_stack",
  "get_wxml",
  "get_elements",
  "wait_for_element",
  "tap",
  "input",
  "select",
  "evaluate",
]);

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
  const base = safeSlug(suiteName || path.basename(filePath, ".json"));
  return path.join(root, `${base}-${formatRunTimestamp()}`);
}

function parseTestSuiteFile(fileData: TestSuiteFile): {
  ok: true;
  testCases: TestCase[];
} | {
  ok: false;
  error: string;
} {
  let testCases: TestCase[];
  if (fileData.testCases && Array.isArray(fileData.testCases)) {
    testCases = fileData.testCases.map((tc, index) =>
      normalizeTestCase(tc, `用例 ${index + 1}`)
    );
  } else if (fileData.steps && Array.isArray(fileData.steps)) {
    testCases = [normalizeTestCase({
      name: fileData.name || "未命名用例",
      description: fileData.description || "",
      page: fileData.page,
      steps: fileData.steps,
      assertions: fileData.assertions ?? [],
    }, fileData.name || "未命名用例")];
  } else {
    return { ok: false, error: "测试文件格式无效：需要 testCases 数组或顶层 steps" };
  }

  const invalidStep = testCases
    .flatMap((tc) => tc.steps)
    .find((step) => !Number.isFinite(step.id) || !step.action);
  if (invalidStep) {
    return { ok: false, error: "测试文件格式无效：每个 step 都必须包含有效的 id 与 action" };
  }
  return { ok: true, testCases };
}

function validateTestCases(testCases: TestCase[]): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const [caseIndex, tc] of testCases.entries()) {
    const seen = new Set<number>();
    for (const step of tc.steps) {
      const prefix = `用例 ${caseIndex + 1}「${tc.name}」步骤 id=${step.id}`;
      if (seen.has(step.id)) errors.push(`${prefix}: step id 重复`);
      seen.add(step.id);
      if (!SUPPORTED_TEST_ACTIONS.has(step.action)) {
        errors.push(`${prefix}: 不支持的 action "${step.action}"`);
      }
      const regexError = step.action === "get_network_log" || step.action === "wait_network"
        ? assertValidNetworkRegex(step.params?.url)
        : null;
      if (regexError) errors.push(`${prefix}: ${regexError}`);
      if (
        step.action === "tap" &&
        stepMayOpenUnobservableManualOperation(step) &&
        step.params?.waitUserConfirm === false
      ) {
        warnings.push(`${prefix}: 检测到可能触发授权/弹窗，但 waitUserConfirm=false`);
      }
      if (
        step.action === "get_network_log" &&
        !tc.assertions.some((assertion) => assertion.stepId === step.id && assertion.type === "network")
      ) {
        warnings.push(`${prefix}: 仅记录网络日志，没有硬断言；适合可选接口`);
      }
    }
    for (const assertion of tc.assertions) {
      if (!seen.has(assertion.stepId)) {
        errors.push(`用例 ${caseIndex + 1}「${tc.name}」断言引用了不存在的 stepId=${assertion.stepId}`);
      }
      if (assertion.type === "network") {
        const regexError = assertValidNetworkRegex(assertion.expect?.urlContains);
        if (regexError) errors.push(`用例 ${caseIndex + 1}「${tc.name}」network 断言: ${regexError}`);
      }
    }
  }
  return { errors, warnings };
}

/** 描述中含此文案时，screenshot/snapshot 在截图前会阻塞，直到用户创建放行文件 */
const PRIMARY_MANUAL_RE = /【需要你操作】/;
/** 与用例文案中「进入人工接管」等一致：tap 等动作后也会阻塞，避免系统弹窗卡住后续步骤 */
const MANUAL_TAKEOVER_HINT_RE = /人工接管/;
/** 仅二次提醒：不阻塞，只打 stderr，仍执行 waitFor */
const SECONDARY_REMINDER_RE = /【二次提醒】/;
/** 微信系统弹窗、真机授权等 automator 通常无法可靠观测，需要人手完成后再继续 */
const UNOBSERVABLE_MANUAL_RE =
  /(授权|用户授权|微信授权|隐私|获取手机号|手机号|订阅消息|定位|地理位置|相册|摄像头|麦克风|扫码|支付|人脸|蓝牙|通讯地址|打开设置|系统弹窗)/;

interface PendingManualWait {
  stepId: number;
  action: string;
  description: string;
  markerPath: string;
  hint: string;
  startedAt: string;
  maxWaitMs: number | null;
}

let pendingManualWait: PendingManualWait | null = null;

/** 是否需要「放行文件」式的人工确认（截图前或 tap 后等） */
function descriptionRequiresManualHandoff(step: TestStep): boolean {
  const d = String(step.description || "");
  return PRIMARY_MANUAL_RE.test(d) || MANUAL_TAKEOVER_HINT_RE.test(d);
}

function stepMayOpenUnobservableManualOperation(step: TestStep): boolean {
  const text = [
    step.description,
    step.params?.text,
    step.params?.label,
    step.params?.confirmMessage,
    step.params?.message,
  ]
    .filter(Boolean)
    .join(" ");
  return UNOBSERVABLE_MANUAL_RE.test(text);
}

function needsPrimaryUserConfirm(step: TestStep): boolean {
  if (step.action === "wait_user_confirm") return true;
  if (step.params?.waitUserConfirm === true) return true;
  if (step.params?.waitUserConfirm === false) return false;
  if (step.action !== "screenshot" && step.action !== "snapshot") return false;
  return descriptionRequiresManualHandoff(step);
}

/** tap 成功后是否应阻塞等待用户（系统授权弹窗等） */
function needsPostTapUserConfirm(step: TestStep): boolean {
  if (step.params?.waitUserConfirm === false) return false;
  if (step.params?.waitUserConfirm === true) return true;
  return descriptionRequiresManualHandoff(step) || stepMayOpenUnobservableManualOperation(step);
}

function isSecondaryReminderOnly(step: TestStep): boolean {
  const d = String(step.description || "");
  return (
    SECONDARY_REMINDER_RE.test(d) &&
    !PRIMARY_MANUAL_RE.test(d) &&
    !MANUAL_TAKEOVER_HINT_RE.test(d)
  );
}

function resolveContinueMarkerPathFrom(stepId: number, releaseFile?: string): string | null {
  const projectPath = connectionManager.getProjectPath();
  if (!projectPath) return null;
  const rel = releaseFile || `.test-cases/.mcp-continue-step-${stepId}`;
  return path.isAbsolute(rel) ? rel : path.join(projectPath, rel);
}

function resolveContinueMarkerPath(step: TestStep): string | null {
  return resolveContinueMarkerPathFrom(
    step.id,
    step.params?.releaseFile as string | undefined
  );
}

function buildManualConfirmHint(step: TestStep): string {
  const explicit =
    (step.params?.confirmMessage as string) ||
    (step.params?.message as string);
  if (explicit) return explicit;
  if (stepMayOpenUnobservableManualOperation(step)) {
    return [
      step.description || "当前步骤可能触发微信侧手动操作",
      "检测到该步骤可能涉及授权、系统弹窗、扫码、支付等 automator 无法可靠监控的操作。请在小程序/开发者工具中手动完成后，再通知 MCP 继续。",
    ].join("；");
  }
  return step.description || "请完成所需的手动操作";
}

async function emitRunLogMessage(message: string): Promise<void> {
  const line = `[${new Date().toISOString()}] [run_test_case] ${message}`;
  console.error(line);
  await appendRunLog(line);
}

async function emitManualWaitMessage(
  opts: WaitForContinueMarkerOptions,
  message: string
): Promise<void> {
  if (opts.emitProgress) {
    await opts.emitProgress(message);
    return;
  }
  await emitRunLogMessage(message);
}

type WaitForContinueMarkerOptions = {
  signal?: AbortSignal;
  emitProgress?: (message: string) => Promise<void>;
};

/**
 * 阻塞直到用户在项目目录下创建放行文件（默认 .test-cases/.mcp-continue-step-<id>），
 * 用于系统弹窗等必须人手介入的场景。
 */
async function waitForContinueMarker(
  step: TestStep,
  opts: WaitForContinueMarkerOptions
): Promise<{ ok: true; markerPath: string } | { ok: false; error: string }> {
  const markerPath = resolveContinueMarkerPath(step);
  if (!markerPath) {
    return {
      ok: false,
      error:
        "无法等待人工确认：当前无 connect 的 projectPath，无法解析放行文件路径",
    };
  }

  await fs.mkdir(path.dirname(markerPath), { recursive: true });
  await fs.unlink(markerPath).catch(() => {});

  const rawMax = step.params?.maxWaitMs;
  const maxWaitMs =
    rawMax === undefined || rawMax === null
      ? 30 * 60 * 1000
      : Number(rawMax) === 0
        ? Number.POSITIVE_INFINITY
        : Number(rawMax);

  const hint = buildManualConfirmHint(step);
  pendingManualWait = {
    stepId: step.id,
    action: step.action,
    description: step.description || "",
    markerPath,
    hint,
    startedAt: new Date().toISOString(),
    maxWaitMs: Number.isFinite(maxWaitMs) ? maxWaitMs : null,
  };

  await emitManualWaitMessage(
    opts,
    `⏸ 等待人工确认 — 步骤 id=${step.id} action=${step.action}`
  );
  await emitManualWaitMessage(opts, `人工操作提示: ${hint}`);
  await emitManualWaitMessage(
    opts,
    `完成后可调用 continue_test_after_manual${step.id ? `({ stepId: ${step.id} })` : "()"}，或在终端执行: touch "${markerPath}"`
  );

  return new Promise((resolve) => {
    let resolved = false;
    const started = Date.now();
    let watcher: ReturnType<typeof fsWatch> | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    const cleanup = () => {
      try { watcher?.close(); } catch {}
      if (timer) clearInterval(timer);
      if (pendingManualWait?.markerPath === markerPath) {
        pendingManualWait = null;
      }
    };

    const onAbort = () => {
      if (resolved) return;
      resolved = true;
      cleanup();
      resolve({ ok: false, error: "等待人工确认已取消（请求被中止）" });
    };

    const check = async () => {
      if (resolved) return;
      try {
        await fs.access(markerPath);
        await fs.unlink(markerPath).catch(() => {});
        resolved = true;
        cleanup();
        await emitManualWaitMessage(
          opts,
          `▶ 已收到人工操作完成确认，继续执行步骤 id=${step.id}`
        );
        resolve({ ok: true, markerPath });
      } catch {
        if (Number.isFinite(maxWaitMs) && Date.now() - started >= maxWaitMs) {
          resolved = true;
          cleanup();
          await emitManualWaitMessage(
            opts,
            `✗ 等待人工确认超时 — 步骤 id=${step.id}，未检测到: ${markerPath}`
          );
          resolve({
            ok: false,
            error: `等待人工确认超时（${Math.round(maxWaitMs / 1000)}s），未检测到放行文件: ${markerPath}`,
          });
        }
      }
    };

    opts.signal?.addEventListener("abort", onAbort, { once: true });

    watcher = fsWatch(
      path.dirname(markerPath),
      { persistent: false },
      (_event, filename) => {
        if (filename === path.basename(markerPath)) {
          check();
        }
      }
    );

    timer = setInterval(check, 800);

    // 立即检查一次，防止文件已存在
    check();
  });
}

type ExecuteStepOptions = WaitForContinueMarkerOptions & {
  runOutputDir?: string;
};

// 执行单个 step（runOutputDir：run_test_case 传入时用例 output 根目录，snapshot 写入其下 snapshots/）
async function executeStep(
  mp: any,
  step: TestStep,
  opts?: ExecuteStepOptions
): Promise<{
  success: boolean;
  output: any;
  error?: string;
  networkData?: any[];
  pageInfo?: { path: string; query?: any };
  failureType?: string;
  warning?: string;
}> {
  const page = async () => {
    const p = await mp.currentPage();
    if (!p) throw new Error("当前无活动页面");
    return p;
  };

  const getPageInfo = async (): Promise<{ path: string; query?: any } | undefined> => {
    try {
      const p = await mp.currentPage();
      return p ? { path: p.path, query: p.query } : undefined;
    } catch {
      return undefined;
    }
  };

  switch (step.action) {
    case "navigate_to": {
      const method = step.params.method ?? "navigateTo";
      if (method === "navigateBack") {
        await mp.navigateBack();
      } else if (method === "redirectTo") {
        await mp.redirectTo(step.params.url);
      } else if (method === "switchTab") {
        await mp.switchTab(step.params.url);
      } else if (method === "reLaunch") {
        await mp.reLaunch(step.params.url);
      } else {
        await mp.navigateTo(step.params.url);
      }
      const current = await mp.currentPage();
      const pageInfo = current ? { path: current.path, query: current.query } : undefined;
      return { success: true, output: { path: current?.path }, pageInfo };
    }

    case "start_network_capture": {
      const clear = step.params.clear ?? true;
      const fn = new Function(NETWORK_INJECT_SCRIPT) as () => any;
      await mp.evaluate(fn, clear);
      return { success: true, output: "capture_started", pageInfo: await getPageInfo() };
    }

    case "get_network_log": {
      const filterUrl = step.params.url as string | undefined;
      const regexError = assertValidNetworkRegex(filterUrl);
      if (regexError) {
        return {
          success: false,
          output: null,
          error: regexError,
          failureType: "VALIDATION",
        };
      }
      const logs = await getNetworkLogs(mp, filterUrl, step.params.clear ?? false);
      return { success: true, output: logs, networkData: logs, pageInfo: await getPageInfo() };
    }

    case "wait_network": {
      const outcome = await waitForNetwork(mp, step.params, {
        signal: opts?.signal,
        onProgress: opts?.emitProgress,
      });
      return {
        success: outcome.ok,
        output: outcome,
        networkData: outcome.matches,
        pageInfo: await getPageInfo(),
        error: outcome.ok ? undefined : outcome.message,
        failureType: outcome.ok ? undefined : outcome.status,
        warning: outcome.status === "WARNING" ? outcome.message : undefined,
      };
    }

    case "stop_network_capture": {
      const fn = new Function(NETWORK_STOP_SCRIPT) as () => any;
      await mp.evaluate(fn);
      return { success: true, output: "capture_stopped", pageInfo: await getPageInfo() };
    }

    case "wait_user_confirm": {
      const w = await waitForContinueMarker(step, opts ?? {});
      if (!w.ok) return { success: false, output: null, error: w.error };
      return {
        success: true,
        output: { userConfirmed: true, markerPath: w.markerPath },
        pageInfo: await getPageInfo(),
      };
    }

    case "screenshot": {
      if (needsPrimaryUserConfirm(step)) {
        const w = await waitForContinueMarker(step, opts ?? {});
        if (!w.ok) return { success: false, output: null, error: w.error };
      } else if (isSecondaryReminderOnly(step)) {
        console.error(
          `[run_test_case] ‼ 二次提醒（不阻塞，仅等待 waitFor）: ${step.description}`
        );
      }
      const delay = step.params.waitFor ?? 3000;
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      const screenshotPath = opts?.runOutputDir
        ? path.join(
            opts.runOutputDir,
            "artifacts",
            "screenshots",
            `step${String(step.id).padStart(3, "0")}_${safeSlug(step.action)}.png`
          )
        : null;
      if (screenshotPath) {
        await fs.mkdir(path.dirname(screenshotPath), { recursive: true });
        await mp.screenshot({ path: screenshotPath });
      }
      const base64 = screenshotPath ? null : await mp.screenshot();
      return {
        success: true,
        output: screenshotPath
          ? { screenshotPath }
          : base64 ? "screenshot_captured" : "screenshot_empty",
        pageInfo: await getPageInfo(),
      };
    }

    case "snapshot": {
      if (needsPrimaryUserConfirm(step)) {
        const w = await waitForContinueMarker(step, opts ?? {});
        if (!w.ok) return { success: false, output: null, error: w.error };
      } else if (isSecondaryReminderOnly(step)) {
        console.error(
          `[run_test_case] ‼ 二次提醒（不阻塞，仅等待 waitFor）: ${step.description}`
        );
      }
      const delay = step.params.waitFor ?? 3000;
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      const projectPath = connectionManager.getProjectPath();
      const snapshotRoot = opts?.runOutputDir
        ? path.join(opts.runOutputDir, "artifacts", "snapshots")
        : projectPath
          ? path.join(projectPath, ".snapshots")
          : null;
      if (snapshotRoot) {
        const now = new Date();
        const ts = [
          now.getFullYear(), "-",
          String(now.getMonth() + 1).padStart(2, "0"), "-",
          String(now.getDate()).padStart(2, "0"), "_",
          String(now.getHours()).padStart(2, "0"),
          String(now.getMinutes()).padStart(2, "0"),
          String(now.getSeconds()).padStart(2, "0"),
        ].join("");
        const dir = path.join(snapshotRoot, ts);
        await fs.mkdir(dir, { recursive: true });
        await mp.screenshot({ path: path.join(dir, "screenshot.png") });
        const p = await page();
        const data = await p.data();
        await fs.writeFile(
          path.join(dir, "page-data.json"),
          JSON.stringify(data, null, 2)
        );
        return { success: true, output: { snapshotDir: dir }, pageInfo: await getPageInfo() };
      }
      return { success: true, output: "snapshot_no_output_or_project_path", pageInfo: await getPageInfo() };
    }

    case "get_page_info": {
      const p = await page();
      const size = await p.size();
      const scrollTop = await p.scrollTop();
      return {
        success: true,
        output: { path: p.path, query: p.query, size, scrollTop },
        pageInfo: { path: p.path, query: p.query },
      };
    }

    case "get_page_data": {
      const p = await page();
      const data = await p.data(step.params.dataPath);
      return { success: true, output: data, pageInfo: { path: p.path, query: p.query } };
    }

    case "wait_for_page_data": {
      const timeoutMs = step.params.timeoutMs ?? 10000;
      const intervalMs = Math.max(200, step.params.intervalMs ?? 500);
      const started = Date.now();
      let actual: any = undefined;
      while (Date.now() - started <= timeoutMs) {
        if (opts?.signal?.aborted) throw new Error("等待页面数据已取消（请求被中止）");
        const p = await page();
        actual = await p.data(step.params.dataPath);
        const passed =
          step.params.notEmpty === true
            ? actual !== undefined && actual !== null && actual !== ""
            : step.params.equals !== undefined
              ? actual === step.params.equals
              : step.params.contains !== undefined
                ? String(actual ?? "").includes(String(step.params.contains))
                : actual !== undefined;
        if (passed) {
          return {
            success: true,
            output: { actual, elapsedMs: Date.now() - started },
            pageInfo: { path: p.path, query: p.query },
          };
        }
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }
      return {
        success: false,
        output: { actual, elapsedMs: Date.now() - started },
        error: `等待页面数据超时: ${step.params.dataPath ?? "全部 data"}`,
        failureType: "TIMEOUT",
        pageInfo: await getPageInfo(),
      };
    }

    case "get_page_stack": {
      const stack = await mp.pageStack();
      return {
        success: true,
        output: stack.map((s: any) => ({ path: s.path, query: s.query })),
        pageInfo: await getPageInfo(),
      };
    }

    case "get_wxml": {
      const p = await page();
      const sel = step.params.selector || "page";
      const el = await p.$(sel);
      if (!el) return { success: false, output: null, error: `元素未找到: ${sel}` };
      const wxml = step.params.selector ? await el.outerWxml() : await el.wxml();
      return { success: true, output: wxml, pageInfo: { path: p.path, query: p.query } };
    }

    case "get_elements": {
      const p = await page();
      const results: any[] = [];
      if (step.params.selector) {
        const els = await p.$$(step.params.selector);
        for (let i = 0; i < els.length; i++) {
          let t = "";
          try { t = await els[i].text(); } catch {}
          results.push({ index: i, tagName: els[i].tagName, text: t });
        }
      } else if (step.params.text) {
        const tags = ["view", "button", "text", "navigator", "label"];
        let idx = 0;
        for (const tag of tags) {
          const els = await p.$$(tag);
          for (const el of els) {
            try {
              const t = await el.text();
              if (t && t.includes(step.params.text)) {
                results.push({ index: idx++, tagName: el.tagName, text: t.trim() });
              }
            } catch {}
          }
        }
      }
      return { success: true, output: { count: results.length, elements: results }, pageInfo: { path: p.path, query: p.query } };
    }

    case "wait_for_element": {
      const timeoutMs = step.params.timeoutMs ?? 10000;
      const intervalMs = Math.max(200, step.params.intervalMs ?? 500);
      const minCount = step.params.minCount ?? 1;
      const started = Date.now();
      let last: any[] = [];
      while (Date.now() - started <= timeoutMs) {
        if (opts?.signal?.aborted) throw new Error("等待元素已取消（请求被中止）");
        const p = await page();
        const results: any[] = [];
        if (step.params.selector) {
          const els = await p.$$(step.params.selector);
          for (let i = 0; i < els.length; i++) {
            let text = "";
            try { text = await els[i].text(); } catch {}
            results.push({ index: i, tagName: els[i].tagName, text });
          }
        } else {
          const needle = String(step.params.text ?? step.params.textContains ?? "");
          const tags = ["view", "button", "text", "navigator", "label", "image"];
          let idx = 0;
          for (const tag of tags) {
            const els = await p.$$(tag);
            for (const el of els) {
              try {
                const text = await el.text();
                const matched = step.params.text
                  ? text?.trim() === String(step.params.text).trim()
                  : text?.includes(needle);
                if (matched) results.push({ index: idx++, tagName: el.tagName, text: text.trim() });
              } catch {}
            }
          }
        }
        last = results;
        if (results.length >= minCount) {
          return {
            success: true,
            output: { count: results.length, elements: results, elapsedMs: Date.now() - started },
            pageInfo: { path: p.path, query: p.query },
          };
        }
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }
      return {
        success: false,
        output: { count: last.length, elements: last, elapsedMs: Date.now() - started },
        error: `等待元素超时: ${step.params.selector ?? step.params.text ?? step.params.textContains ?? ""}`,
        failureType: "TIMEOUT",
        pageInfo: await getPageInfo(),
      };
    }

    case "tap": {
      const p = await page();
      let el: any = null;
      if (step.params.selector) {
        el = await p.$(step.params.selector);
      } else if (step.params.text) {
        const tags = ["view", "button", "text", "navigator", "label"];
        for (const tag of tags) {
          const els = await p.$$(tag);
          for (const e of els) {
            try {
              const t = await e.text();
              if (t && t.trim() === step.params.text.trim()) { el = e; break; }
            } catch {}
          }
          if (el) break;
        }
        // 包含匹配
        if (!el) {
          for (const tag of tags) {
            const els = await p.$$(tag);
            for (const e of els) {
              try {
                const t = await e.text();
                if (t && t.trim().includes(step.params.text.trim())) { el = e; break; }
              } catch {}
            }
            if (el) break;
          }
        }
      }
      if (!el) return { success: false, output: null, error: `未找到元素` };
      await el.tap();
      if (needsPostTapUserConfirm(step)) {
        const w = await waitForContinueMarker(step, opts ?? {});
        if (!w.ok) return { success: false, output: null, error: w.error };
      }
      return { success: true, output: `tapped: ${step.params.text || step.params.selector}`, pageInfo: await getPageInfo() };
    }

    case "input": {
      const p = await page();
      let el: any = null;
      if (step.params.selector) {
        el = await p.$(step.params.selector);
      } else if (step.params.label) {
        const views = await p.$$("view");
        for (const v of views) {
          try {
            const t = await v.text();
            if (t && t.includes(step.params.label)) {
              el = await v.$("input");
              if (!el) el = await v.$("textarea");
              if (el) break;
            }
          } catch {}
        }
      }
      if (!el) return { success: false, output: null, error: `未找到输入框` };
      if (typeof el.input === "function") {
        await el.input(step.params.value);
      } else {
        await el.trigger("input", { value: step.params.value });
      }
      return { success: true, output: `input: ${step.params.value}`, pageInfo: await getPageInfo() };
    }

    case "select": {
      const p = await page();
      let el: any = null;
      if (step.params.selector) {
        el = await p.$(step.params.selector);
      } else if (step.params.label) {
        const views = await p.$("view");
        for (const v of views) {
          try {
            const t = await v.text();
            if (t && t.includes(step.params.label)) {
              el = await v.$("picker");
              if (el) break;
            }
          } catch {}
        }
      }
      if (!el) return { success: false, output: null, error: `未找到选择器` };
      await el.trigger("change", { value: step.params.value });
      return { success: true, output: `selected index: ${step.params.value}`, pageInfo: await getPageInfo() };
    }

    case "evaluate": {
      const fn = new Function(step.params.code) as () => any;
      const result = await mp.evaluate(fn);
      return { success: true, output: result, pageInfo: await getPageInfo() };
    }

    default:
      return { success: false, output: null, error: `未知 action: ${step.action}`, pageInfo: await getPageInfo() };
  }
}

// 执行断言
function checkAssertion(
  assertion: TestAssertion,
  stepResult: StepResult
): AssertionResult {
  const { type, expect } = assertion;
  const actual = stepResult.output;

  switch (type) {
    case "network": {
      if (!Array.isArray(actual) || actual.length === 0) {
        return {
          stepId: assertion.stepId, type, expect, actual,
          passed: false, message: "未捕获到网络请求",
        };
      }
      let matched = actual;
      if (expect.urlContains) {
        let urlRe: RegExp;
        try {
          urlRe = new RegExp(expect.urlContains);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          return {
            stepId: assertion.stepId,
            type,
            expect,
            actual,
            passed: false,
            message: `urlContains 非法正则: ${expect.urlContains} — ${msg}`,
          };
        }
        matched = matched.filter((e: any) =>
          urlRe.test(String(e?.url ?? ""))
        );
      }
      if (expect.method) {
        matched = matched.filter((e: any) => e.method === expect.method);
      }
      if (matched.length === 0) {
        return {
          stepId: assertion.stepId, type, expect, actual,
          passed: false,
          message: expect.urlContains
            ? `未找到 URL 匹配正则 /${expect.urlContains}/ 的请求`
            : "未找到匹配的请求",
        };
      }
      if (expect.status) {
        const hasStatus = matched.some((e: any) => e.status === expect.status);
        if (!hasStatus) {
          return {
            stepId: assertion.stepId, type, expect,
            actual: matched.map((e: any) => e.status),
            passed: false, message: `状态码不匹配，期望 ${expect.status}`,
          };
        }
      }
      return {
        stepId: assertion.stepId, type, expect, actual: matched[0],
        passed: true, message: "网络请求验证通过",
      };
    }

    case "page_path": {
      const currentPath = actual?.path;
      const passed = currentPath === expect.path;
      return {
        stepId: assertion.stepId, type, expect, actual: currentPath,
        passed, message: passed ? "页面路径匹配" : `页面路径不匹配: ${currentPath} !== ${expect.path}`,
      };
    }

    case "page_data": {
      if (expect.fieldNotEmpty) {
        const val = actual?.[expect.fieldNotEmpty];
        const passed = val !== undefined && val !== null && val !== "";
        return {
          stepId: assertion.stepId, type, expect, actual: val,
          passed, message: passed ? `${expect.fieldNotEmpty} 不为空` : `${expect.fieldNotEmpty} 为空`,
        };
      }
      if (expect.fieldEquals) {
        const [field, expected] = Object.entries(expect.fieldEquals)[0] as [string, any];
        const val = actual?.[field];
        const passed = val === expected;
        return {
          stepId: assertion.stepId, type, expect, actual: val,
          passed, message: passed ? `${field} === ${expected}` : `${field}: ${val} !== ${expected}`,
        };
      }
      return {
        stepId: assertion.stepId, type, expect, actual,
        passed: true, message: "数据检查通过",
      };
    }

    case "element_exists": {
      const count = actual?.count ?? 0;
      const minCount = expect.minCount ?? 1;
      const passed = count >= minCount;
      return {
        stepId: assertion.stepId, type, expect, actual: { count },
        passed, message: passed ? `找到 ${count} 个元素` : `元素数量不足: ${count} < ${minCount}`,
      };
    }

    case "screenshot": {
      return {
        stepId: assertion.stepId, type, expect, actual: "screenshot",
        passed: true, message: expect.description || "截图检查点",
      };
    }

    default:
      return {
        stepId: assertion.stepId, type, expect, actual,
        passed: false, message: `未知断言类型: ${type}`,
      };
  }
}

/** run_test_case 工具 handler 里会用到的 extra 字段（用于进度通知与取消） */
type RunTestCaseHandlerExtra = {
  signal: AbortSignal;
  _meta?: { progressToken?: string | number };
  sendNotification: (notification: {
    method: "notifications/progress";
    params: {
      progressToken: string | number;
      progress: number;
      total: number;
      message?: string;
    };
  }) => Promise<void>;
};

// 全局进度日志文件路径，供 get_test_run_log 读取
let currentRunLogPath: string | null = null;
let currentRunLogMirrorPath: string | null = null;
let lastRunLogPath: string | null = null;

async function appendRunLog(line: string): Promise<void> {
  if (!currentRunLogPath) return;
  try {
    await fs.appendFile(currentRunLogPath, line + "\n", "utf-8");
    if (currentRunLogMirrorPath) {
      await fs.appendFile(currentRunLogMirrorPath, line + "\n", "utf-8");
    }
  } catch {
    // 静默忽略写入失败
  }
}

async function emitTestRunProgress(
  extra: RunTestCaseHandlerExtra,
  progress: number,
  total: number,
  message: string
): Promise<void> {
  const line = `[${new Date().toISOString()}] [run_test_case] ${message} (${progress}/${total})`;
  console.error(line);
  await appendRunLog(line);
  const token = extra._meta?.progressToken;
  if (token === undefined) return;
  await extra.sendNotification({
    method: "notifications/progress",
    params: { progressToken: token, progress, total, message },
  });
}

type RunSingleCaseProgressCtx = {
  extra: RunTestCaseHandlerExtra;
  caseIndex: number;
  caseCount: number;
  totalUnits: number;
  completedUnits: { n: number };
  /** run_test_case 用例 output 目录，snapshot 写入其下 snapshots/ */
  runOutputDir: string;
};

export function registerTestRunnerTools(server: McpServer) {
  // 执行单个 TestCase，返回报告数据
  async function runSingleTestCase(
    mp: any,
    testCase: TestCase,
    progressCtx?: RunSingleCaseProgressCtx
  ): Promise<{
    name: string;
    description: string;
    stepResults: StepResult[];
    assertionResults: AssertionResult[];
  }> {
    const stepResults: StepResult[] = [];
    const assertionResults: AssertionResult[] = [];

    const stepTotal = testCase.steps.length;
    for (let stepIdx = 0; stepIdx < testCase.steps.length; stepIdx++) {
      const step = testCase.steps[stepIdx];
      if (progressCtx?.extra.signal.aborted) {
        throw new Error("测试执行已取消（请求被中止）");
      }

      if (progressCtx) {
        const { caseIndex, caseCount, extra, totalUnits } = progressCtx;
        await emitTestRunProgress(
          extra,
          progressCtx.completedUnits.n,
          totalUnits,
          `▶ 用例 ${caseIndex + 1}/${caseCount}「${testCase.name}」步骤 ${stepIdx + 1}/${stepTotal} id=${step.id} 开始: ${step.action} — ${step.description}`
        );
      }

      const start = Date.now();
      let sr: StepResult;
      try {
        const result = await executeStep(mp, step, {
          signal: progressCtx?.extra.signal,
          runOutputDir: progressCtx?.runOutputDir,
          emitProgress: progressCtx
            ? (message) =>
                emitTestRunProgress(
                  progressCtx.extra,
                  progressCtx.completedUnits.n,
                  progressCtx.totalUnits,
                  message
                )
            : undefined,
        });
        sr = {
          stepId: step.id,
          action: step.action,
          description: step.description,
          success: result.success,
          output: result.output,
          error: result.error,
          duration: Date.now() - start,
          failureType: result.failureType,
          warning: result.warning,
        };
        // 同步到会话管理器
        const resultText =
          typeof result.output === "string"
            ? result.output
            : JSON.stringify(result.output ?? null).substring(0, 200);
        await sessionManager.recordStep({
          action: step.action,
          params: step.params,
          result: resultText,
          status: result.success ? "passed" : "failed",
          duration: Date.now() - start,
          screenshotPath: result.output?.screenshotPath,
          snapshotPath: result.output?.snapshotDir,
          networkData: result.networkData,
          pageInfo: result.pageInfo,
          error: result.error,
          failureType: result.failureType,
          warning: result.warning,
          autoAdvanceCase: false,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        sr = {
          stepId: step.id,
          action: step.action,
          description: step.description,
          success: false,
          output: null,
          error: msg,
          duration: Date.now() - start,
          failureType: "FAIL",
        };
        await sessionManager.recordError(step.action, msg, mp);
      }
      stepResults.push(sr);

      if (progressCtx) {
        progressCtx.completedUnits.n++;
        const { caseIndex, caseCount, completedUnits, extra, totalUnits } = progressCtx;
        const stepLabel = `步骤 ${stepIdx + 1}/${stepTotal} id=${step.id}`;
        const tail = sr.success ? `完成 ${sr.duration}ms` : `失败: ${sr.error ?? "unknown"}`;
        const icon = sr.success ? "✓" : "✗";
        await emitTestRunProgress(
          extra,
          completedUnits.n,
          totalUnits,
          `${icon} 用例 ${caseIndex + 1}/${caseCount}「${testCase.name}」${stepLabel} ${step.action} — ${tail}`
        );
      }

      if (!sr.success) {
        break;
      }
    }

    const caseStillCurrent =
      !progressCtx ||
      !sessionManager.isActive() ||
      sessionManager.getCurrentCaseIndex() === progressCtx.caseIndex;
    const shouldRunAssertions =
      stepResults.every((result) => result.success) && caseStillCurrent;

    if (shouldRunAssertions) {
      const assertionTotal = testCase.assertions.length;
      for (let ai = 0; ai < testCase.assertions.length; ai++) {
        const assertion = testCase.assertions[ai];
        if (progressCtx?.extra.signal.aborted) {
          throw new Error("测试执行已取消（请求被中止）");
        }

        const stepResult = stepResults.find((r) => r.stepId === assertion.stepId);
        let ar: AssertionResult;
        if (!stepResult) {
          ar = {
            stepId: assertion.stepId,
            type: assertion.type,
            expect: assertion.expect,
            actual: null,
            passed: false,
            message: `未找到步骤 ${assertion.stepId} 的结果`,
          };
        } else {
          ar = checkAssertion(assertion, stepResult);
        }
        assertionResults.push(ar);

        // 同步断言到会话管理器
        await sessionManager.recordAssertion({
          stepId: assertion.stepId,
          type: assertion.type,
          passed: ar.passed,
          message: ar.message,
          expect: assertion.expect,
          actual: ar.actual,
        });

        if (progressCtx) {
          progressCtx.completedUnits.n++;
          const { caseIndex, caseCount, completedUnits, extra, totalUnits } = progressCtx;
          const icon = ar.passed ? "✓" : "✗";
          await emitTestRunProgress(
            extra,
            completedUnits.n,
            totalUnits,
            `${icon} 用例 ${caseIndex + 1}/${caseCount}「${testCase.name}」断言 ${ai + 1}/${assertionTotal} (步骤 id=${assertion.stepId}, ${assertion.type}) — ${ar.message}`
          );
        }

        if (!ar.passed) {
          break;
        }
      }
    }

    // 用例结束，推进会话到下一个用例（如果会话还在运行）
    if (
      sessionManager.isActive() &&
      (!progressCtx || sessionManager.getCurrentCaseIndex() === progressCtx.caseIndex)
    ) {
      await sessionManager.advanceCase();
    }

    return {
      name: testCase.name,
      description: testCase.description,
      stepResults,
      assertionResults,
    };
  }

  // 为单个用例生成报告对象
  function buildReport(result: {
    name: string;
    description: string;
    stepResults: StepResult[];
    assertionResults: AssertionResult[];
  }) {
    const totalSteps = result.stepResults.length;
    const passedSteps = result.stepResults.filter((r) => r.success).length;
    const totalAssertions = result.assertionResults.length;
    const passedAssertions = result.assertionResults.filter((r) => r.passed).length;

    return {
      testCase: result.name,
      description: result.description,
      summary: {
        steps: `${passedSteps}/${totalSteps} 通过`,
        assertions: `${passedAssertions}/${totalAssertions} 通过`,
        result: passedSteps === totalSteps && passedAssertions === totalAssertions
          ? "PASS" as const : "FAIL" as const,
      },
      steps: result.stepResults.map((r) => ({
        id: r.stepId,
        action: r.action,
        description: r.description,
        status: r.success ? "PASS" : "FAIL",
        duration: `${r.duration}ms`,
        error: r.error || undefined,
        failureType: r.failureType,
        warning: r.warning,
      })),
      assertions: result.assertionResults.map((r) => ({
        stepId: r.stepId,
        type: r.type,
        status: r.passed ? "PASS" : "FAIL",
        message: r.message,
        expect: r.expect,
        actual: r.actual,
      })),
    };
  }

  // 格式化单个用例报告为 markdown
  function formatReport(report: ReturnType<typeof buildReport>, index?: number): string[] {
    const lines: string[] = [];
    const prefix = index !== undefined ? `[${index + 1}] ` : "";
    lines.push(`## ${prefix}测试报告 — ${report.testCase}`);
    lines.push(`${report.description}`);
    lines.push(`结果: **${report.summary.result}**`);
    lines.push("");
    lines.push(`### 步骤 (${report.summary.steps})`);
    lines.push("| # | 操作 | 描述 | 状态 | 耗时 |");
    lines.push("|---|------|------|------|------|");
    for (const s of report.steps) {
      lines.push(`| ${s.id} | ${s.action} | ${s.description} | ${s.status} | ${s.duration} |`);
    }
    lines.push("");
    if (report.assertions.length > 0) {
      lines.push(`### 断言 (${report.summary.assertions})`);
      lines.push("| 步骤 | 类型 | 状态 | 说明 |");
      lines.push("|------|------|------|------|");
      for (const a of report.assertions) {
        lines.push(`| ${a.stepId} | ${a.type} | ${a.status} | ${a.message} |`);
      }
      lines.push("");
    }
    return lines;
  }

  server.tool(
    "validate_test_case",
    "预检测试用例 JSON：检查 action、stepId、断言引用、正则、人工接管和网络断言风险，不执行小程序操作",
    {
      filePath: z.string().describe("测试用例 JSON 文件的绝对路径"),
    },
    async ({ filePath }) => {
      try {
        const raw = await fs.readFile(filePath, "utf-8");
        const fileData: TestSuiteFile = JSON.parse(raw);
        const parsed = parseTestSuiteFile(fileData);
        if (!parsed.ok) {
          return {
            content: [{ type: "text" as const, text: parsed.error }],
            isError: true,
          };
        }
        const result = validateTestCases(parsed.testCases);
        const lines = [
          `测试文件: ${filePath}`,
          `环境声明: ${fileData.environment ?? "未声明"}`,
          `需要真机: ${fileData.requiresDevice ? "是" : "否"}`,
          `仅人工执行: ${fileData.manualOnly ? "是" : "否"}`,
          `用例数: ${parsed.testCases.length}`,
          `步骤数: ${parsed.testCases.reduce((sum, tc) => sum + tc.steps.length, 0)}`,
          `断言数: ${parsed.testCases.reduce((sum, tc) => sum + tc.assertions.length, 0)}`,
          "",
          `错误: ${result.errors.length}`,
          ...result.errors.map((item) => `- ${item}`),
          "",
          `警告: ${result.warnings.length}`,
          ...result.warnings.map((item) => `- ${item}`),
        ];
        return {
          content: [{ type: "text" as const, text: lines.join("\n") }],
          isError: result.errors.length > 0,
        };
      } catch (error) {
        return {
          content: [{
            type: "text" as const,
            text: `预检失败: ${error instanceof Error ? error.message : String(error)}`,
          }],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "continue_test_after_manual",
    "当 run_test_case 因用户授权、系统弹窗、扫码、支付等人工操作暂停时，确认手动操作已完成并继续测试。若当前已有等待中的步骤，通常不需要传参数；也可传 stepId 指定放行步骤。",
    {
      stepId: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("要放行的步骤 id；默认使用当前等待中的步骤"),
      releaseFile: z
        .string()
        .optional()
        .describe("自定义放行文件路径；仅在测试步骤也使用相同 releaseFile 时传入"),
    },
    async ({ stepId, releaseFile }) => {
      try {
        const pending = pendingManualWait;
        const targetStepId = stepId ?? pending?.stepId;
        if (!targetStepId) {
          return {
            content: [{
              type: "text" as const,
              text: "当前没有等待人工确认的 run_test_case。若测试仍在执行，可先调用 get_test_run_log 查看最新状态。",
            }],
            isError: true,
          };
        }

        if (pending && stepId !== undefined && pending.stepId !== stepId) {
          return {
            content: [{
              type: "text" as const,
              text: `当前等待步骤是 id=${pending.stepId}，不是 id=${stepId}。请确认要继续的步骤。`,
            }],
            isError: true,
          };
        }

        const markerPath =
          pending?.markerPath ?? resolveContinueMarkerPathFrom(targetStepId, releaseFile);
        if (!markerPath) {
          return {
            content: [{
              type: "text" as const,
              text: "无法继续：当前无 connect 的 projectPath，无法解析放行文件路径。",
            }],
            isError: true,
          };
        }
        const releaseMarkerPath = releaseFile
          ? resolveContinueMarkerPathFrom(targetStepId, releaseFile)
          : null;
        if (
          pending &&
          releaseMarkerPath &&
          path.resolve(markerPath) !== path.resolve(releaseMarkerPath)
        ) {
          return {
            content: [{
              type: "text" as const,
              text: `当前等待的放行文件是 ${markerPath}，传入的 releaseFile 与其不一致。`,
            }],
            isError: true,
          };
        }

        await fs.mkdir(path.dirname(markerPath), { recursive: true });
        await fs.writeFile(
          markerPath,
          `confirmed at ${new Date().toISOString()} for step ${targetStepId}\n`,
          "utf-8"
        );
        await emitRunLogMessage(`收到人工操作完成确认: step id=${targetStepId}，已创建放行文件 ${markerPath}`);

        return {
          content: [{
            type: "text" as const,
            text: [
              `已确认人工操作完成，测试将继续执行。`,
              `步骤 id: ${targetStepId}`,
              `放行文件: ${markerPath}`,
            ].join("\n"),
          }],
        };
      } catch (error) {
        return {
          content: [{
            type: "text" as const,
            text: `确认人工操作失败: ${error instanceof Error ? error.message : String(error)}`,
          }],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "run_test_case",
    "执行自动化测试用例 JSON 文件，支持单用例和多用例（testCases 数组）格式，按步骤调用 MCP 工具并验证断言，输出测试报告。执行过程中：每步会写入 stderr 与 run.log；若客户端附带 MCP progressToken 会发送 notifications/progress（含步骤 id=）。人工接管：description 含「【需要你操作】」或「人工接管」时，screenshot/snapshot 在截图前会阻塞；tap 在点击成功后同样会阻塞。tap 文案涉及授权、手机号、隐私、订阅消息、定位、相册、摄像头、扫码、支付等不可可靠监控操作时会自动提醒并等待。完成后调用 continue_test_after_manual，或创建放行文件（默认 .test-cases/.mcp-continue-step-<步骤id>）；也可用 action wait_user_confirm 或 params.waitUserConfirm。含「【二次提醒】」且无上述人工标记时仅提示并继续 waitFor，不二次阻塞。",
    {
      filePath: z.string().describe("测试用例 JSON 文件的绝对路径"),
      outputDir: z.string().optional().describe("报告输出目录，默认在 JSON 同目录下创建 output 文件夹"),
    },
    async ({ filePath, outputDir: customOutputDir }, rawExtra) => {
      const extra = rawExtra as RunTestCaseHandlerExtra;
      try {
        const mp = connectionManager.getMiniProgram();

        console.error(
          `[run_test_case] 载入: ${filePath}（将执行 ${path.basename(filePath)}）`
        );

        // 读取并解析
        const raw = await fs.readFile(filePath, "utf-8");
        const fileData: TestSuiteFile = JSON.parse(raw);

        const parsed = parseTestSuiteFile(fileData);
        if (!parsed.ok) {
          return {
            content: [{ type: "text" as const, text: parsed.error }],
            isError: true,
          };
        }
        const testCases = parsed.testCases;
        const validation = validateTestCases(testCases);
        if (validation.errors.length > 0) {
          return {
            content: [{
              type: "text" as const,
              text: [
                "测试用例预检失败，请修正后再执行：",
                ...validation.errors.map((item) => `- ${item}`),
              ].join("\n"),
            }],
            isError: true,
          };
        }

        // 初始化测试会话
        const sessionName = fileData.name || path.basename(filePath, ".json");
        const outputDir = customOutputDir ?? defaultRunOutputDir(filePath, sessionName);
        const stopOnError = fileData.stopOnError ?? "smart";
        const sessionTestCases = testCases.map((tc) => ({
          name: tc.name,
          steps: tc.steps,
        }));

        await sessionManager.start(sessionName, outputDir, sessionTestCases, stopOnError);

        // 初始化进度日志
        currentRunLogPath = path.join(outputDir, "logs", "run.log");
        currentRunLogMirrorPath = path.join(outputDir, "run.log");
        lastRunLogPath = currentRunLogPath;
        await fs.mkdir(path.dirname(currentRunLogPath), { recursive: true });
        await fs.writeFile(currentRunLogPath, `=== 测试执行日志: ${sessionName} ===\n`, "utf-8");
        await fs.writeFile(currentRunLogMirrorPath, `=== 测试执行日志: ${sessionName} ===\n`, "utf-8");

        const totalStepsAll = testCases.reduce((s, tc) => s + tc.steps.length + tc.assertions.length, 0);
        const logLine = `[run_test_case] 共 ${testCases.length} 个用例，合计 ${totalStepsAll} 个进度单元（步骤+断言）`;
        console.error(logLine);
        await appendRunLog(logLine);

        // 过滤无效断言（stepId 不存在对应步骤）后再计算 totalUnits
        const validAssertionsPerCase = testCases.map((tc) =>
          tc.assertions.filter((a) => tc.steps.some((s) => s.id === a.stepId))
        );
        const totalUnits = Math.max(
          1,
          testCases.reduce(
            (sum, tc, i) => sum + tc.steps.length + validAssertionsPerCase[i].length,
            0
          )
        );
        const completedUnits = { n: 0 };

        const allReports: ReturnType<typeof buildReport>[] = [];
        const lines: string[] = [];

        if (fileData.name) {
          lines.push(`# ${fileData.name}`);
          if (fileData.description) lines.push(`${fileData.description}`);
          lines.push(`执行时间: ${new Date().toISOString()}`);
          lines.push(`执行环境: ${fileData.environment ?? "devtools"}（miniprogram-automator）`);
          if (fileData.requiresDevice) {
            lines.push(`真机要求: 是，请确认授权、扫码、支付等能力在目标环境可用`);
          }
          if (fileData.manualOnly) {
            lines.push(`人工执行声明: 是，本用例可能无法完全自动化`);
          }
          lines.push(`用例数: ${testCases.length}`);
          lines.push(`停止策略: ${stopOnError}`);
          lines.push("");
        }

        // 逐个执行用例（停止策略由 sessionManager 统一处理）
        for (let i = 0; i < testCases.length; i++) {
          if (!sessionManager.isActive()) break;

          const tc = testCases[i];
          const caseStartLine = `[run_test_case] —— 开始用例 ${i + 1}/${testCases.length}: ${tc.name}（${tc.steps.length} 步, ${tc.assertions.length} 条断言）——`;
          console.error(caseStartLine);
          await appendRunLog(caseStartLine);
          const result = await runSingleTestCase(mp, tc, {
            extra,
            caseIndex: i,
            caseCount: testCases.length,
            totalUnits,
            completedUnits,
            runOutputDir: outputDir,
          });
          const report = buildReport(result);
          allReports.push(report);
          lines.push(...formatReport(report, testCases.length > 1 ? i : undefined));
          lines.push("---");
          lines.push("");

          // sessionManager 已处理 stopOnError，这里只需检查是否还有活跃会话
          if (!sessionManager.isActive()) break;
        }

        // 汇总
        if (testCases.length > 1) {
          const passed = allReports.filter((r) => r.summary.result === "PASS").length;
          const total = allReports.length;
          lines.push(`## 汇总: ${passed}/${total} 用例通过 — **${passed === total ? "ALL PASS" : "FAIL"}**`);
          lines.push("");
          lines.push("| # | 用例 | 结果 | 步骤 | 断言 |");
          lines.push("|---|------|------|------|------|");
          allReports.forEach((r, i) => {
            lines.push(`| ${i + 1} | ${r.testCase} | ${r.summary.result} | ${r.summary.steps} | ${r.summary.assertions} |`);
          });
          lines.push("");
        }

        // 保存 JSON 报告（兼容旧格式）
        const reportData = testCases.length > 1
          ? {
              name: fileData.name,
              executedAt: new Date().toISOString(),
              environment: fileData.environment ?? "devtools",
              requiresDevice: fileData.requiresDevice ?? false,
              manualOnly: fileData.manualOnly ?? false,
              summary: {
                total: allReports.length,
                passed: allReports.filter((r) => r.summary.result === "PASS").length,
                result: allReports.every((r) => r.summary.result === "PASS") ? "ALL PASS" : "FAIL",
              },
              testCases: allReports,
            }
          : allReports[0];

        const reportBase = path.basename(filePath, ".json");
        const reportPath = path.join(outputDir, "reports", `${reportBase}-report.json`);
        await fs.mkdir(path.dirname(reportPath), { recursive: true });
        await fs.writeFile(reportPath, JSON.stringify(reportData, null, 2));
        await fs.writeFile(
          path.join(outputDir, `${reportBase}-report.json`),
          JSON.stringify(reportData, null, 2)
        );
        lines.push(`报告已保存: ${reportPath}`);

        // 确保会话结束并生成报告
        if (sessionManager.isActive()) {
          await sessionManager.finish();
        }
        const progress = sessionManager.getProgress();
        if (progress.status !== "inactive") {
          lines.push(`测试会话报告: ${outputDir}/reports/report.md`);
        }

        lines.push(`执行日志: ${currentRunLogPath ?? "无"}`);

        return { content: [{ type: "text" as const, text: lines.join("\n") }] };
      } catch (error) {
        const errLine = `测试执行失败: ${error instanceof Error ? error.message : String(error)}`;
        await appendRunLog(errLine);
        return {
          content: [
            {
              type: "text" as const,
              text: errLine,
            },
          ],
          isError: true,
        };
      } finally {
        currentRunLogPath = null;
        currentRunLogMirrorPath = null;
      }
    }
  );

  // get_test_run_log — 读取最近一次测试的执行日志
  server.tool(
    "get_test_run_log",
    "获取最近一次 run_test_case 的执行日志。测试执行期间可通过此工具查看实时进度",
    {
      lines: z.number().optional().describe("返回最后 N 行日志，默认 50"),
    },
    async ({ lines }) => {
      try {
        if (!currentRunLogPath) {
          if (lastRunLogPath) {
            currentRunLogPath = lastRunLogPath;
          }
        }
        if (!currentRunLogPath) {
          // 尝试从 sessionManager 获取 outputDir
          const outputDir = sessionManager.getOutputDir();
          if (outputDir) {
            currentRunLogPath = path.join(outputDir, "logs", "run.log");
            lastRunLogPath = currentRunLogPath;
          }
        }
        if (!currentRunLogPath) {
          return {
            content: [{ type: "text" as const, text: "当前无执行中的测试，也未找到历史日志" }],
          };
        }

        const maxLines = lines ?? 50;
        const content = await fs.readFile(currentRunLogPath, "utf-8");
        const allLines = content.split("\n").filter((l) => l.trim() !== "");
        const lastLines = allLines.slice(-maxLines);
        const manualStatusLines = pendingManualWait
          ? [
              "",
              "当前状态: 等待人工操作完成",
              `等待步骤: id=${pendingManualWait.stepId} action=${pendingManualWait.action}`,
              `提示: ${pendingManualWait.hint}`,
              `继续方式: 调用 continue_test_after_manual({ stepId: ${pendingManualWait.stepId} })，或执行 touch "${pendingManualWait.markerPath}"`,
            ]
          : [];

        return {
          content: [{
            type: "text" as const,
            text: [
              `日志文件: ${currentRunLogPath}`,
              `总行数: ${allLines.length}，显示最后 ${lastLines.length} 行`,
              ...manualStatusLines,
              "",
              ...lastLines,
            ].join("\n"),
          }],
        };
      } catch (error) {
        return {
          content: [{
            type: "text" as const,
            text: `读取日志失败: ${error instanceof Error ? error.message : String(error)}`,
          }],
          isError: true,
        };
      }
    }
  );
}
