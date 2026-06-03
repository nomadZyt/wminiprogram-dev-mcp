import automator from "miniprogram-automator";

// 连接选项
interface ConnectOptions {
  projectPath: string; // 小程序项目路径（必填）
  cliPath?: string; // 开发者工具 CLI 路径（可选，默认 macOS 路径）
  port?: number; // 自动化端口号（可选，需在开发者工具 安全设置 中开启服务端口）
}

// 从 automator.launch 返回值推断 MiniProgram 实例类型
type MiniProgramInstance = Awaited<ReturnType<typeof automator.launch>>;

/**
 * 连接管理器（单例）
 * 负责与微信开发者工具的自动化连接生命周期管理
 * 通过 miniprogram-automator 的 launch API 启动连接
 */
class ConnectionManager {
  private miniProgram: MiniProgramInstance | null = null;
  private projectPath: string | null = null;

  // 连接到开发者工具，同一时间只允许一个连接
  async connect(options: ConnectOptions): Promise<string> {
    if (this.miniProgram) {
      throw new Error(
        `已连接到项目: ${this.projectPath}，请先调用 disconnect 断开`
      );
    }

    // macOS 下开发者工具 CLI 默认路径
    const cliPath =
      options.cliPath ??
      "/Applications/wechatwebdevtools.app/Contents/MacOS/cli";

    // automator.launch 会通过 CLI 启动自动化模式并建立 WebSocket 连接
    // 冷启动时开发者工具可能尚未完全加载项目，checkVersion 拿到的 SDKVersion 为 undefined
    // 导致 cmpVersion 内部 .split() 报错，因此需要重试
    const maxRetries = 3;
    const retryDelay = 3000; // ms
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        this.miniProgram = await automator.launch({
          projectPath: options.projectPath,
          cliPath,
          port: options.port,
        });
        break;
      } catch (err) {
        const isVersionTimingError =
          err instanceof TypeError &&
          err.message.includes("Cannot read properties of undefined");
        if (isVersionTimingError && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, retryDelay));
          continue;
        }
        throw err;
      }
    }

    this.projectPath = options.projectPath;
    return `已连接到项目: ${options.projectPath}`;
  }

  // 断开连接，释放资源
  async disconnect(): Promise<string> {
    if (!this.miniProgram) {
      throw new Error("当前无连接");
    }

    await this.miniProgram.close();
    this.miniProgram = null;
    this.projectPath = null;
    return "已断开连接";
  }

  // 获取当前 MiniProgram 实例，供其他 tool（截图、交互等）使用
  getMiniProgram(): MiniProgramInstance {
    if (!this.miniProgram) {
      throw new Error("未连接到开发者工具，请先调用 connect");
    }
    return this.miniProgram;
  }

  isConnected(): boolean {
    return this.miniProgram !== null;
  }

  getProjectPath(): string | null {
    return this.projectPath;
  }
}

// 导出单例，全局共享同一个连接
export const connectionManager = new ConnectionManager();
