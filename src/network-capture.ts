export type NetworkLogEntry = {
  id: number;
  time: string;
  completedAt?: string;
  url?: string;
  method?: string;
  requestData?: any;
  requestHeader?: any;
  status: number | "pending" | "FAIL";
  state?: "pending" | "success" | "fail";
  duration: number;
  responseData?: any;
  responseHeader?: any;
  error?: string;
  errMsg?: string;
};

export type WaitNetworkParams = {
  url?: string;
  method?: string;
  timeoutMs?: number;
  intervalMs?: number;
  expectStatus?: number;
  required?: boolean;
  retryTimes?: number;
  retryIntervalMs?: number;
  clear?: boolean;
};

export type WaitNetworkOutcome = {
  ok: boolean;
  status: "PASS" | "TIMEOUT" | "NETWORK_FAIL" | "HTTP_STATUS_MISMATCH" | "WARNING";
  message: string;
  elapsedMs: number;
  attempts: number;
  pendingCount: number;
  matchCount: number;
  matched?: NetworkLogEntry;
  matches: NetworkLogEntry[];
};

export const NETWORK_INJECT_SCRIPT = `
  var app = getApp();
  var clearLog = arguments[0];
  if (clearLog || !app.__networkLog) app.__networkLog = [];
  if (!app.__networkSeq) app.__networkSeq = 0;

  if (app.__originalRequest) return 'already_injected';

  app.__originalRequest = wx.request;
  wx.request = function(options) {
    options = options || {};
    var entry = {
      id: ++app.__networkSeq,
      time: new Date().toISOString(),
      url: options.url,
      method: (options.method || 'GET').toUpperCase(),
      requestData: options.data,
      requestHeader: options.header,
      status: 'pending',
      state: 'pending',
      duration: 0
    };
    var startTime = Date.now();
    app.__networkLog.push(entry);

    var originalSuccess = options.success;
    var originalFail = options.fail;
    var originalComplete = options.complete;

    options.success = function(res) {
      entry.status = res.statusCode;
      entry.state = 'success';
      entry.responseData = res.data;
      entry.responseHeader = res.header;
      entry.duration = Date.now() - startTime;
      entry.completedAt = new Date().toISOString();
      if (originalSuccess) originalSuccess(res);
    };

    options.fail = function(err) {
      entry.status = 'FAIL';
      entry.state = 'fail';
      entry.error = err && err.errMsg ? err.errMsg : String(err);
      entry.errMsg = entry.error;
      entry.duration = Date.now() - startTime;
      entry.completedAt = new Date().toISOString();
      if (originalFail) originalFail(err);
    };

    options.complete = function(res) {
      if (entry.state === 'pending') {
        entry.duration = Date.now() - startTime;
      }
      if (originalComplete) originalComplete(res);
    };

    return app.__originalRequest.call(this, options);
  };
  return 'injected';
`;

export const NETWORK_GET_LOG_SCRIPT = `
  var app = getApp();
  var filter = arguments[0];
  var shouldClear = arguments[1];
  var log = app.__networkLog || [];

  var result = log;
  if (filter) {
    var re = new RegExp(filter);
    result = log.filter(function(entry) {
      return entry.url && re.test(entry.url);
    });
  }

  if (shouldClear) {
    app.__networkLog = [];
  }

  return result;
`;

export const NETWORK_STOP_SCRIPT = `
  var app = getApp();
  if (app.__originalRequest) {
    wx.request = app.__originalRequest;
    delete app.__originalRequest;
    return 'stopped';
  }
  return 'not_running';
`;

export function assertValidNetworkRegex(pattern?: string): string | null {
  if (!pattern) return null;
  try {
    new RegExp(pattern);
    return null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return `url 非法正则: ${pattern} — ${msg}`;
  }
}

export async function getNetworkLogs(
  mp: any,
  url?: string,
  clear = false
): Promise<NetworkLogEntry[]> {
  const fn = new Function(NETWORK_GET_LOG_SCRIPT) as () => any;
  const logs = await mp.evaluate(fn, url, clear);
  return Array.isArray(logs) ? logs : logs ? [logs] : [];
}

function filterNetworkLogs(
  logs: NetworkLogEntry[],
  params: WaitNetworkParams
): NetworkLogEntry[] {
  const method = params.method?.toUpperCase();
  return logs.filter((entry) => {
    if (method && String(entry.method ?? "").toUpperCase() !== method) return false;
    return true;
  });
}

function selectBestMatch(matches: NetworkLogEntry[]): NetworkLogEntry | undefined {
  const reversed = [...matches].reverse();
  return reversed.find((entry) => entry.status !== "pending") ?? reversed[0];
}

function classifyNetworkMatch(
  matched: NetworkLogEntry | undefined,
  matches: NetworkLogEntry[],
  params: Required<Pick<WaitNetworkParams, "required">> & WaitNetworkParams,
  elapsedMs: number,
  attempts: number
): WaitNetworkOutcome | null {
  const pendingCount = matches.filter((entry) => entry.status === "pending").length;
  if (!matched) return null;
  if (matched.status === "pending") return null;

  const base = {
    elapsedMs,
    attempts,
    pendingCount,
    matchCount: matches.length,
    matched,
    matches,
  };

  if (matched.status === "FAIL") {
    const message = `接口请求失败: ${matched.method ?? "GET"} ${matched.url ?? ""} — ${matched.error ?? "unknown"}`;
    return params.required
      ? { ...base, ok: false, status: "NETWORK_FAIL", message }
      : { ...base, ok: true, status: "WARNING", message };
  }

  if (
    params.expectStatus !== undefined &&
    Number(matched.status) !== Number(params.expectStatus)
  ) {
    const message = `接口状态码不匹配: ${matched.method ?? "GET"} ${matched.url ?? ""}，实际 ${matched.status}，期望 ${params.expectStatus}`;
    return params.required
      ? { ...base, ok: false, status: "HTTP_STATUS_MISMATCH", message }
      : { ...base, ok: true, status: "WARNING", message };
  }

  return {
    ...base,
    ok: true,
    status: "PASS",
    message: `接口已返回: ${matched.method ?? "GET"} ${matched.url ?? ""}，status=${matched.status}，耗时 ${matched.duration}ms`,
  };
}

export async function waitForNetwork(
  mp: any,
  params: WaitNetworkParams,
  opts: {
    signal?: AbortSignal;
    onProgress?: (message: string) => Promise<void>;
  } = {}
): Promise<WaitNetworkOutcome> {
  const regexError = assertValidNetworkRegex(params.url);
  if (regexError) throw new Error(regexError);

  const timeoutMs = params.timeoutMs ?? 30000;
  const intervalMs = Math.max(200, params.intervalMs ?? 1000);
  const retryTimes = Math.max(0, params.retryTimes ?? 0);
  const retryIntervalMs = Math.max(0, params.retryIntervalMs ?? 1000);
  const required = params.required ?? true;
  const started = Date.now();
  let lastMatches: NetworkLogEntry[] = [];
  let lastProgressAt = 0;

  for (let attempt = 0; attempt <= retryTimes; attempt++) {
    const attemptStarted = Date.now();
    while (Date.now() - attemptStarted <= timeoutMs) {
      if (opts.signal?.aborted) {
        throw new Error("等待接口已取消（请求被中止）");
      }

      const logs = await getNetworkLogs(mp, params.url, false);
      const matches = filterNetworkLogs(logs, params);
      lastMatches = matches;
      const matched = selectBestMatch(matches);
      const elapsedMs = Date.now() - started;
      const classified = classifyNetworkMatch(
        matched,
        matches,
        { ...params, required },
        elapsedMs,
        attempt + 1
      );
      if (classified) {
        if (params.clear) await getNetworkLogs(mp, params.url, true);
        return classified;
      }

      if (opts.onProgress && Date.now() - lastProgressAt >= 5000) {
        lastProgressAt = Date.now();
        const pendingCount = matches.filter((entry) => entry.status === "pending").length;
        await opts.onProgress(
          `等待接口 ${params.method ? params.method.toUpperCase() + " " : ""}${params.url ? `/${params.url}/` : "任意请求"} — 已等待 ${Math.round(elapsedMs / 1000)}s，匹配 ${matches.length}，pending ${pendingCount}，尝试 ${attempt + 1}/${retryTimes + 1}`
        );
      }

      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }

    if (attempt < retryTimes && retryIntervalMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryIntervalMs));
    }
  }

  const elapsedMs = Date.now() - started;
  const pendingCount = lastMatches.filter((entry) => entry.status === "pending").length;
  const message =
    pendingCount > 0
      ? `等待接口超时，仍有 ${pendingCount} 个 pending 请求未返回`
      : `等待接口超时，未匹配到已完成请求`;

  const outcome: WaitNetworkOutcome = {
    ok: !required,
    status: required ? "TIMEOUT" : "WARNING",
    message,
    elapsedMs,
    attempts: retryTimes + 1,
    pendingCount,
    matchCount: lastMatches.length,
    matched: selectBestMatch(lastMatches),
    matches: lastMatches,
  };
  if (params.clear) await getNetworkLogs(mp, params.url, true);
  return outcome;
}
