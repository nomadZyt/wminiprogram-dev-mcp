import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { connectionManager } from "../connection.js";
import { sessionManager } from "../test-session.js";

// 通过文本内容在页面中查找元素
// 遍历所有可见元素，匹配 innerText 包含目标文本的元素
async function findElementsByText(page: any, text: string, contains = false, within?: string) {
  const root = within ? await page.$(within) : page;
  if (!root) return [];
  // 先尝试常见的可点击/可见标签
  const tagNames = ["view", "button", "text", "navigator", "label", "image"];
  const results: any[] = [];
  for (const tag of tagNames) {
    const elements = await root.$$(tag);
    for (const el of elements) {
      try {
        const elText = await el.text();
        const matched = contains
          ? elText && elText.trim().includes(text.trim())
          : elText && elText.trim() === text.trim();
        if (matched) {
          results.push(el);
        }
      } catch {
        // 忽略无法获取文本的元素
      }
    }
  }
  return results;
}

async function findElementByText(page: any, text: string) {
  const exact = await findElementsByText(page, text, false);
  if (exact.length > 0) return exact[0];
  // 精确匹配没找到，尝试包含匹配
  const contains = await findElementsByText(page, text, true);
  return contains[0] ?? null;
}

// 通过字段标签文本查找关联的 input/textarea
// 策略：找到包含标签文本的元素，然后在其父级或相邻元素中找 input/textarea
async function findInputByLabel(page: any, label: string) {
  // 策略 1：在包含标签文本的 view 内部查找 input
  const views = await page.$$("view");
  for (const view of views) {
    try {
      const text = await view.text();
      if (text && text.includes(label)) {
        // 在这个 view 内部找 input 或 textarea
        let input = await view.$("input");
        if (input) return input;
        input = await view.$("textarea");
        if (input) return input;
      }
    } catch {
      // 忽略
    }
  }

  // 策略 2：在 label 元素中查找
  const labels = await page.$$("label");
  for (const lbl of labels) {
    try {
      const text = await lbl.text();
      if (text && text.includes(label)) {
        let input = await lbl.$("input");
        if (input) return input;
        input = await lbl.$("textarea");
        if (input) return input;
      }
    } catch {
      // 忽略
    }
  }

  return null;
}

// 解析定位参数：selector 是 CSS 选择器，text 是文本内容，二选一
async function locateElement(
  page: any,
  selector?: string,
  text?: string,
  opts?: { textContains?: string; index?: number; within?: string }
) {
  const index = opts?.index ?? 0;
  if (selector) {
    const root = opts?.within ? await page.$(opts.within) : page;
    const elements = root ? await root.$$(selector) : [];
    return {
      el: elements[index] ?? null,
      desc: `selector="${selector}"${opts?.within ? ` within="${opts.within}"` : ""}`,
      candidates: elements.length,
    };
  }
  if (text) {
    const exact = await findElementsByText(page, text, false, opts?.within);
    const candidates = exact.length > 0
      ? exact
      : await findElementsByText(page, text, true, opts?.within);
    return { el: candidates[index] ?? null, desc: `text="${text}"`, candidates: candidates.length };
  }
  if (opts?.textContains) {
    const candidates = await findElementsByText(page, opts.textContains, true, opts.within);
    return { el: candidates[index] ?? null, desc: `textContains="${opts.textContains}"`, candidates: candidates.length };
  }
  return { el: null, desc: "未提供定位方式", candidates: 0 };
}

export function registerInteractTools(server: McpServer) {
  // tap — 点击元素
  server.tool(
    "tap",
    "点击小程序页面上的元素。可通过文本内容定位(如'车险报价')或 CSS 选择器定位",
    {
      text: z
        .string()
        .optional()
        .describe("要点击的元素文本内容，如 '车险报价'、'提交'、'确定'"),
      selector: z
        .string()
        .optional()
        .describe("CSS 选择器（备选），如 '.btn'、'#submit'"),
      textContains: z
        .string()
        .optional()
        .describe("按包含文本定位，适合按钮文本前后有动态内容的场景"),
      index: z
        .number()
        .optional()
        .describe("匹配到多个元素时点击第几个，从 0 开始，默认 0"),
      within: z
        .string()
        .optional()
        .describe("限定在某个父级 CSS 选择器内部查找"),
    },
    async ({ text, selector, textContains, index, within }) => {
      const startTime = Date.now();
      try {
        if (!text && !selector && !textContains) {
          return {
            content: [{ type: "text", text: "请提供 text 或 selector 参数" }],
            isError: true,
          };
        }
        const mp = connectionManager.getMiniProgram();
        const page = await mp.currentPage();
        if (!page) throw new Error("当前无活动页面");

        const { el, desc, candidates } = await locateElement(page, selector, text, {
          textContains,
          index,
          within,
        });
        if (!el) {
          if (sessionManager.isActive()) {
            await sessionManager.recordError("tap", `未找到元素: ${desc}`, mp);
          }
          return {
            content: [{ type: "text", text: `未找到元素: ${desc}（候选数: ${candidates}）` }],
            isError: true,
          };
        }
        await el.tap();
        const resultText = `已点击元素: ${desc} (tagName: ${el.tagName}, candidates: ${candidates})`;

        if (sessionManager.isActive()) {
          const screenshotPath = await sessionManager.autoScreenshot(mp, `tap_${text ?? selector ?? ""}`);
          const currentPage = await mp.currentPage();
          await sessionManager.recordStep({
            action: "tap", params: { text, selector, textContains, index, within },
            result: resultText, status: "passed", duration: Date.now() - startTime,
            screenshotPath, pageInfo: currentPage ? { path: currentPage.path } : undefined,
          });
        }

        return {
          content: [{ type: "text", text: resultText }],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          try { const mp = connectionManager.getMiniProgram(); await sessionManager.recordError("tap", error instanceof Error ? error.message : String(error), mp); } catch {}
        }
        return {
          content: [
            {
              type: "text",
              text: `点击失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // input — 向输入框填写内容
  server.tool(
    "input",
    "向小程序页面的输入框填写内容。可通过字段标签文本定位(如'手机号')或 CSS 选择器定位",
    {
      label: z
        .string()
        .optional()
        .describe("输入框的字段标签文本，如 '手机号'、'姓名'、'验证码'"),
      selector: z
        .string()
        .optional()
        .describe("CSS 选择器（备选），如 'input'、'.phone-input'"),
      value: z.string().describe("要填入的文本内容"),
    },
    async ({ label, selector, value }) => {
      try {
        if (!label && !selector) {
          return {
            content: [
              { type: "text", text: "请提供 label 或 selector 参数" },
            ],
            isError: true,
          };
        }
        const mp = connectionManager.getMiniProgram();
        const page = await mp.currentPage();
        if (!page) throw new Error("当前无活动页面");

        let el: any = null;
        let desc = "";

        if (selector) {
          el = await page.$(selector);
          desc = `selector="${selector}"`;
        } else if (label) {
          el = await findInputByLabel(page, label);
          desc = `label="${label}"`;
        }

        if (!el) {
          return {
            content: [{ type: "text", text: `未找到输入框: ${desc}` }],
            isError: true,
          };
        }

        if (typeof el.input === "function") {
          await el.input(value);
        } else {
          await el.trigger("input", { value });
        }

        const resultText = `已向 ${desc} 输入: ${value}`;

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "input", params: { label, selector, value },
            result: resultText, status: "passed", duration: 0,
          });
        }

        return {
          content: [{ type: "text", text: resultText }],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          try { const mp = connectionManager.getMiniProgram(); await sessionManager.recordError("input", error instanceof Error ? error.message : String(error), mp); } catch {}
        }
        return {
          content: [
            {
              type: "text",
              text: `输入失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // select — 选择下拉框选项
  server.tool(
    "select",
    "选择下拉框（picker）的值。通过字段标签文本定位 picker，并设置选中值",
    {
      label: z
        .string()
        .optional()
        .describe("下拉框的字段标签文本，如 '城市'、'车型'"),
      selector: z
        .string()
        .optional()
        .describe("CSS 选择器（备选），如 'picker'、'.city-picker'"),
      value: z.number().describe("要选择的选项索引（从 0 开始）"),
    },
    async ({ label, selector, value }) => {
      try {
        if (!label && !selector) {
          return {
            content: [
              { type: "text", text: "请提供 label 或 selector 参数" },
            ],
            isError: true,
          };
        }
        const mp = connectionManager.getMiniProgram();
        const page = await mp.currentPage();
        if (!page) throw new Error("当前无活动页面");

        let el: any = null;
        let desc = "";

        if (selector) {
          el = await page.$(selector);
          desc = `selector="${selector}"`;
        } else if (label) {
          // 在包含标签文本的容器中查找 picker
          const views = await page.$$("view");
          for (const view of views) {
            try {
              const text = await view.text();
              if (text && text.includes(label)) {
                el = await view.$("picker");
                if (el) break;
              }
            } catch {
              // 忽略
            }
          }
          desc = `label="${label}"`;
        }

        if (!el) {
          return {
            content: [{ type: "text", text: `未找到下拉框: ${desc}` }],
            isError: true,
          };
        }

        // trigger picker change 事件
        await el.trigger("change", { value });
        const resultText = `已为 ${desc} 选择索引: ${value}`;

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "select", params: { label, selector, value },
            result: resultText, status: "passed", duration: 0,
          });
        }

        return {
          content: [{ type: "text", text: resultText }],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          try { const mp = connectionManager.getMiniProgram(); await sessionManager.recordError("select", error instanceof Error ? error.message : String(error), mp); } catch {}
        }
        return {
          content: [
            {
              type: "text",
              text: `选择失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // get_elements — 获取元素信息
  server.tool(
    "get_elements",
    "获取页面上匹配的元素信息（文本、标签名、数量）。可通过 CSS 选择器或文本搜索",
    {
      selector: z
        .string()
        .optional()
        .describe("CSS 选择器，如 '.item'、'button'、'text'"),
      text: z
        .string()
        .optional()
        .describe("搜索包含此文本的所有元素"),
      textContains: z
        .string()
        .optional()
        .describe("搜索包含此文本的所有元素，语义同 text，便于和 tap 参数对齐"),
      within: z
        .string()
        .optional()
        .describe("限定在某个父级 CSS 选择器内部查找"),
    },
    async ({ selector, text, textContains, within }) => {
      try {
        if (!selector && !text && !textContains) {
          return {
            content: [
              { type: "text", text: "请提供 selector 或 text 参数" },
            ],
            isError: true,
          };
        }
        const mp = connectionManager.getMiniProgram();
        const page = await mp.currentPage();
        if (!page) throw new Error("当前无活动页面");
        const root = within ? await page.$(within) : page;
        if (!root) {
          return {
            content: [{ type: "text", text: `未找到父级元素: ${within}` }],
            isError: true,
          };
        }

        const results: Array<{ index: number; tagName: string; text: string }> = [];

        if (selector) {
          const elements = await root.$$(selector);
          for (let i = 0; i < elements.length; i++) {
            let elText = "";
            try { elText = await elements[i].text(); } catch {}
            results.push({ index: i, tagName: elements[i].tagName, text: elText || "" });
          }
        } else if (text || textContains) {
          // 按文本搜索所有常见元素
          const needle = text ?? textContains ?? "";
          const tagNames = ["view", "button", "text", "navigator", "label"];
          let idx = 0;
          for (const tag of tagNames) {
            const elements = await root.$$(tag);
            for (const el of elements) {
              try {
                const elText = await el.text();
                if (elText && elText.includes(needle)) {
                  results.push({ index: idx++, tagName: el.tagName, text: elText.trim() });
                }
              } catch {}
            }
          }
        }

        if (results.length === 0) {
          if (sessionManager.isActive()) {
            await sessionManager.recordStep({
              action: "get_elements", params: { selector, text, textContains, within },
              result: `count: 0`, status: "passed", duration: 0,
            });
          }
          return {
            content: [
              {
                type: "text",
                text: `未找到匹配的元素 (${selector ? `selector="${selector}"` : `text="${text ?? textContains}"`})`,
              },
            ],
          };
        }

        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "get_elements", params: { selector, text, textContains, within },
            result: `count: ${results.length}`, status: "passed", duration: 0,
          });
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ count: results.length, elements: results }, null, 2),
            },
          ],
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          try { const mp = connectionManager.getMiniProgram(); await sessionManager.recordError("get_elements", error instanceof Error ? error.message : String(error), mp); } catch {}
        }
        return {
          content: [
            {
              type: "text",
              text: `获取元素失败: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  server.tool(
    "wait_for_element",
    "等待元素出现或达到指定数量，替代固定 waitFor，适合异步渲染页面",
    {
      selector: z.string().optional().describe("CSS 选择器"),
      text: z.string().optional().describe("精确或包含文本"),
      textContains: z.string().optional().describe("包含文本"),
      within: z.string().optional().describe("限定父级 CSS 选择器"),
      minCount: z.number().optional().describe("至少出现几个，默认 1"),
      timeoutMs: z.number().optional().describe("等待超时，默认 10000ms"),
      intervalMs: z.number().optional().describe("轮询间隔，默认 500ms"),
    },
    async ({ selector, text, textContains, within, minCount, timeoutMs, intervalMs }) => {
      const startTime = Date.now();
      try {
        if (!selector && !text && !textContains) {
          return {
            content: [{ type: "text", text: "请提供 selector、text 或 textContains 参数" }],
            isError: true,
          };
        }

        const mp = connectionManager.getMiniProgram();
        const timeout = timeoutMs ?? 10000;
        const interval = Math.max(200, intervalMs ?? 500);
        const need = minCount ?? 1;
        let lastElements: Array<{ index: number; tagName: string; text: string }> = [];

        while (Date.now() - startTime <= timeout) {
          const page = await mp.currentPage();
          if (!page) throw new Error("当前无活动页面");
          const root = within ? await page.$(within) : page;
          const results: Array<{ index: number; tagName: string; text: string }> = [];
          if (root) {
            if (selector) {
              const els = await root.$$(selector);
              for (let i = 0; i < els.length; i++) {
                let elText = "";
                try { elText = await els[i].text(); } catch {}
                results.push({ index: i, tagName: els[i].tagName, text: elText });
              }
            } else {
              const needle = text ?? textContains ?? "";
              const tags = ["view", "button", "text", "navigator", "label", "image"];
              let idx = 0;
              for (const tag of tags) {
                const els = await root.$$(tag);
                for (const el of els) {
                  try {
                    const elText = await el.text();
                    const matched = text
                      ? elText?.trim() === text.trim() || elText?.includes(text)
                      : elText?.includes(needle);
                    if (matched) {
                      results.push({ index: idx++, tagName: el.tagName, text: elText.trim() });
                    }
                  } catch {}
                }
              }
            }
          }
          lastElements = results;
          if (results.length >= need) {
            if (sessionManager.isActive()) {
              await sessionManager.recordStep({
                action: "wait_for_element",
                params: { selector, text, textContains, within, minCount: need, timeoutMs: timeout, intervalMs: interval },
                result: `found ${results.length}`,
                status: "passed",
                duration: Date.now() - startTime,
              });
            }
            return {
              content: [{
                type: "text",
                text: JSON.stringify({ count: results.length, elements: results, elapsedMs: Date.now() - startTime }, null, 2),
              }],
            };
          }
          await new Promise((resolve) => setTimeout(resolve, interval));
        }

        const message = `等待元素超时，当前数量 ${lastElements.length} < ${need}`;
        if (sessionManager.isActive()) {
          await sessionManager.recordStep({
            action: "wait_for_element",
            params: { selector, text, textContains, within, minCount: need, timeoutMs: timeout, intervalMs: interval },
            result: message,
            status: "failed",
            duration: Date.now() - startTime,
            failureType: "TIMEOUT",
          });
        }
        return {
          content: [{ type: "text", text: JSON.stringify({ message, count: lastElements.length, elements: lastElements }, null, 2) }],
          isError: true,
        };
      } catch (error) {
        if (sessionManager.isActive()) {
          try {
            const mp = connectionManager.getMiniProgram();
            await sessionManager.recordError("wait_for_element", error instanceof Error ? error.message : String(error), mp);
          } catch {}
        }
        return {
          content: [{ type: "text", text: `等待元素失败: ${error instanceof Error ? error.message : String(error)}` }],
          isError: true,
        };
      }
    }
  );
}
