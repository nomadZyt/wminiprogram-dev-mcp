// ===== MiniProgram / Page 抽象类型 =====

export interface MiniProgramPage {
  path: string;
  query?: Record<string, any>;
  size(): Promise<{ width: number; height: number }>;
  scrollTop(): Promise<number>;
  data(dataPath?: string): Promise<any>;
  $(selector: string): Promise<MiniProgramElement | null>;
  $$(selector: string): Promise<MiniProgramElement[]>;
  wxml(): Promise<string>;
}

export interface MiniProgramElement {
  tagName: string;
  text(): Promise<string>;
  tap(): Promise<void>;
  input(value: string): Promise<void>;
  trigger(event: string, detail?: any): Promise<void>;
  outerWxml(): Promise<string>;
  $(selector: string): Promise<MiniProgramElement | null>;
}

export interface MiniProgramInstance {
  currentPage(): Promise<MiniProgramPage | null>;
  pageStack(): Promise<MiniProgramPage[]>;
  navigateTo(url: string): Promise<void>;
  redirectTo(url: string): Promise<void>;
  switchTab(url: string): Promise<void>;
  reLaunch(url: string): Promise<void>;
  navigateBack(): Promise<void>;
  screenshot(options?: { path?: string }): Promise<string | void>;
  evaluate<T = any>(fn: (...args: any[]) => T, ...args: any[]): Promise<T>;
}

// ===== 测试用例类型 =====

export interface TestStep {
  id: number;
  action: string;
  params: Record<string, any>;
  description: string;
}

export interface TestAssertion {
  stepId: number;
  type: "network" | "page_path" | "page_data" | "element_exists" | "screenshot";
  expect: Record<string, any>;
}

export interface TestCase {
  name: string;
  description: string;
  page?: string;
  steps: TestStep[];
  assertions: TestAssertion[];
}

export interface TestSuiteFile {
  name?: string;
  description?: string;
  page?: string;
  stopOnError?: "smart" | "always" | "never";
  testCases?: TestCase[];
  steps?: TestStep[];
  assertions?: TestAssertion[];
}
