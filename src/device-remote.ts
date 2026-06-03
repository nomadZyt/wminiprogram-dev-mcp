import automator from "miniprogram-automator";

type MiniProgramInstance = Awaited<ReturnType<typeof automator.launch>>;

/**
 * 真机调试状态
 */
export type RemoteDebugStatus = "idle" | "waiting_scan" | "connected" | "error";

/**
 * 真机调试状态管理器
 * 管理真机调试的启用/禁用状态
 *
 * 关键点：miniprogram-automator 的 remote() 方法会阻塞直到扫码成功
 * 所以需要异步处理，避免 MCP 工具超时
 */
class DeviceRemoteManager {
  private status: RemoteDebugStatus = "idle";
  private errorMessage: string | null = null;
  private connectPromise: Promise<void> | null = null;

  /**
   * 启用真机调试（异步模式）
   *
   * 流程：
   * 1. 调用 Tool.enableRemoteDebug 获取二维码
   * 2. 返回等待扫码状态
   * 3. 用户扫码后，Tool.onRemoteDebugConnected 事件触发
   * 4. 状态变为 connected
   */
  async enableRemoteDebug(mp: MiniProgramInstance, auto: boolean = false): Promise<{
    status: RemoteDebugStatus;
    message: string;
  }> {
    // 已连接
    if (this.status === "connected") {
      return {
        status: "connected",
        message: "真机调试已连接，无需重复操作"
      };
    }

    // 正在等待扫码
    if (this.status === "waiting_scan" && this.connectPromise) {
      return {
        status: "waiting_scan",
        message: "正在等待扫码，请在手机微信中扫描开发者工具显示的二维码"
      };
    }

    try {
      this.status = "waiting_scan";
      this.errorMessage = null;

      // 启动异步连接流程（不等待完成）
      this.connectPromise = this.doConnect(mp, auto);

      // 等待一小段时间，确保二维码已生成
      await new Promise(r => setTimeout(r, 500));

      return {
        status: "waiting_scan",
        message: `真机调试已启动，请在手机微信中扫描开发者工具显示的二维码

提示：
• 确保手机和电脑在同一网络（有线连接更稳定）
• 扫码后调用 get_remote_debug_status 检查连接状态
• 连接成功后所有操作将在真机上执行`
      };
    } catch (error) {
      this.status = "error";
      this.errorMessage = error instanceof Error ? error.message : String(error);
      return {
        status: "error",
        message: `启用真机调试失败: ${this.errorMessage}`
      };
    }
  }

  /**
   * 内部方法：执行实际的连接流程
   */
  private async doConnect(mp: MiniProgramInstance, auto: boolean): Promise<void> {
    try {
      // remote() 会阻塞直到扫码成功
      await mp.remote(auto);
      this.status = "connected";
      this.connectPromise = null;
    } catch (error) {
      this.status = "error";
      this.errorMessage = error instanceof Error ? error.message : String(error);
      this.connectPromise = null;
    }
  }

  /**
   * 检查扫码连接状态
   * 用于轮询检查用户是否已完成扫码
   */
  async checkConnectionStatus(): Promise<{
    status: RemoteDebugStatus;
    message: string;
  }> {
    // 如果正在等待，检查 Promise 是否已完成
    if (this.status === "waiting_scan" && this.connectPromise) {
      // 尝试获取 Promise 状态（非阻塞）
      // Promise 无法直接查询状态，我们依赖 doConnect 内部更新 status
      return {
        status: "waiting_scan",
        message: "正在等待扫码连接..."
      };
    }

    const statusMessages: Record<RemoteDebugStatus, string> = {
      idle: "真机调试未启用",
      waiting_scan: "正在等待扫码连接...",
      connected: "✅ 真机调试已连接，所有操作将在真机上执行",
      error: `连接失败: ${this.errorMessage || "未知错误"}`
    };

    return {
      status: this.status,
      message: statusMessages[this.status]
    };
  }

  /**
   * 禁用真机调试
   * 断开真机连接，回到模拟器模式
   */
  async disableRemoteDebug(mp: MiniProgramInstance): Promise<string> {
    if (this.status === "idle") {
      return "真机调试未启用";
    }

    try {
      // 取消等待中的连接
      if (this.connectPromise) {
        this.connectPromise = null;
      }

      // automator 没有直接的关闭方法
      // 但断开模拟器连接时会自动断开真机调试
      this.status = "idle";
      this.errorMessage = null;

      return "真机调试已关闭，已回到模拟器模式";
    } catch (error) {
      this.status = "idle";
      this.errorMessage = null;
      return `关闭真机调试时出错，已重置状态: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  /**
   * 获取当前状态
   */
  getStatus(): RemoteDebugStatus {
    return this.status;
  }

  /**
   * 是否已连接真机
   */
  isConnected(): boolean {
    return this.status === "connected";
  }

  /**
   * 重置状态
   */
  reset(): void {
    this.status = "idle";
    this.errorMessage = null;
    this.connectPromise = null;
  }
}

export const deviceRemoteManager = new DeviceRemoteManager();
