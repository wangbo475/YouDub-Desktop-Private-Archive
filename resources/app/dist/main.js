"use strict";

// src/main.ts
var import_node_child_process3 = require("node:child_process");
var import_node_crypto = require("node:crypto");
var import_node_fs2 = require("node:fs");
var import_node_http = require("node:http");
var import_node_net = require("node:net");
var import_node_path3 = require("node:path");
var import_electron2 = require("electron");
var import_electron_updater2 = require("electron-updater");

// src/backend-lifecycle.ts
var import_node_child_process = require("node:child_process");
var MAX_RESTARTS = 3;
var RESTART_DELAY_MS = 500;
var STABLE_MS = 6e4;
var STOP_GRACE_MS = 3e3;
function defaultKillWindowsTree(pid) {
  const result = (0, import_node_child_process.spawnSync)("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
  if (result.error) throw result.error;
}
var BackendAttempt = class {
  constructor(child, platform, requestGracefulStop, killWindowsTree = defaultKillWindowsTree) {
    this.child = child;
    this.platform = platform;
    this.requestGracefulStop = requestGracefulStop;
    this.killWindowsTree = killWindowsTree;
    this.exited = new Promise((resolve2) => {
      child.once("exit", (code, signal) => resolve2(new Error(`Backend exited (${code ?? signal})`)));
      child.on("error", (error) => {
        if (child.pid === void 0) resolve2(error);
        else console.error("Backend process error:", error);
      });
    });
    void this.exited.then((error) => this.health.abort(error));
  }
  health = new AbortController();
  exited;
  stopping;
  stop() {
    return this.stopping ??= this.terminate().finally(() => {
      this.stopping = void 0;
    });
  }
  async terminate() {
    this.health.abort();
    if (!this.running()) return;
    let timer;
    let failed;
    const signalFailure = new Promise((_, reject) => {
      failed = reject;
      this.child.once("error", failed);
      timer = setTimeout(() => {
        try {
          this.kill();
        } catch (error) {
          reject(error);
        }
      }, STOP_GRACE_MS);
    });
    try {
      if (this.platform === "win32") {
        let accepted = false;
        if (this.requestGracefulStop) {
          try {
            accepted = await this.requestGracefulStop();
          } catch {
            accepted = false;
          }
        }
        if (!accepted && this.running()) this.kill();
      } else {
        this.child.kill("SIGTERM");
      }
      await Promise.race([this.exited, signalFailure]);
    } finally {
      clearTimeout(timer);
      this.child.off("error", failed);
    }
  }
  running() {
    return this.child.pid !== void 0 && this.child.exitCode === null && this.child.signalCode === null;
  }
  kill() {
    if (!this.running()) return;
    if (this.platform === "win32" && this.child.pid !== void 0) {
      try {
        this.killWindowsTree(this.child.pid);
        return;
      } catch (error) {
        console.error("taskkill failed, falling back to child.kill:", error);
      }
    }
    this.child.kill("SIGKILL");
  }
};
var BackendLifecycle = class {
  constructor(spawn3, waitForHealth2, onFatal, options = {}) {
    this.spawn = spawn3;
    this.waitForHealth = waitForHealth2;
    this.onFatal = onFatal;
    this.platform = options.platform ?? process.platform;
    this.requestGracefulStop = options.requestGracefulStop;
    this.killWindowsTree = options.killWindowsTree ?? defaultKillWindowsTree;
  }
  current;
  restartTimer;
  restarts = 0;
  stopped = false;
  platform;
  requestGracefulStop;
  killWindowsTree;
  async start() {
    if (this.stopped || this.current || this.restartTimer) throw new Error("Cannot start backend in current state");
    const attempt = this.current = new BackendAttempt(
      this.spawn(),
      this.platform,
      this.requestGracefulStop,
      this.killWindowsTree
    );
    try {
      await this.waitForHealth(attempt.health.signal);
      attempt.health.signal.throwIfAborted();
    } catch (error) {
      await attempt.stop();
      this.current = void 0;
      throw error;
    }
    const stable = setTimeout(() => {
      this.restarts = 0;
    }, STABLE_MS);
    stable.unref();
    void attempt.exited.then((error) => {
      clearTimeout(stable);
      this.current = void 0;
      this.restart(error);
    });
  }
  restart(error) {
    if (this.stopped) return;
    if (this.restarts >= MAX_RESTARTS || this.current) {
      this.onFatal(error);
      return;
    }
    this.restarts++;
    console.error(`Restarting backend (${this.restarts}/${MAX_RESTARTS}):`, error);
    this.restartTimer = setTimeout(() => {
      this.restartTimer = void 0;
      void this.start().catch((error2) => this.restart(error2));
    }, RESTART_DELAY_MS);
  }
  async stop() {
    this.stopped = true;
    clearTimeout(this.restartTimer);
    await this.current?.stop();
  }
  killOnExit() {
    this.current?.kill();
  }
};

// src/desktop-locale.ts
var MESSAGES = {
  zh: {
    checkUpdatesMenu: "\u68C0\u67E5\u66F4\u65B0\u2026",
    settingsMenu: "\u8BBE\u7F6E\u2026",
    viewMenu: "\u89C6\u56FE",
    updateTitle: "\u8F6F\u4EF6\u66F4\u65B0",
    updateReadyMessage: "YouDub v{version} \u5DF2\u51C6\u5907\u5C31\u7EEA",
    updateReadyDetail: "\u65B0\u7248\u672C\u5DF2\u5B8C\u6210\u4E0B\u8F7D\u4E0E\u6821\u9A8C\u3002\u91CD\u542F\u5E94\u7528\u5373\u53EF\u5B8C\u6210\u5B89\u88C5\u3002",
    updateRestartButton: "\u91CD\u542F\u5E76\u66F4\u65B0",
    updateLaterButton: "\u7A0D\u540E\u66F4\u65B0",
    updateCurrentMessage: "\u5F53\u524D\u5DF2\u662F\u6700\u65B0\u7248\u672C",
    updateCurrentDetail: "\u5F53\u524D\u5B89\u88C5\u7248\u672C\u4E3A YouDub v{version}\u3002",
    updateDownloadingMessage: "\u6B63\u5728\u540E\u53F0\u4E0B\u8F7D YouDub v{version}",
    updateDownloadingDetail: "\u4E0B\u8F7D\u8FDB\u5EA6\uFF1A{percent}%\uFF0C\u5B8C\u6210\u540E\u5C06\u63D0\u793A\u60A8\u91CD\u542F\u5B89\u88C5\u3002",
    updateFailedMessage: "\u68C0\u67E5\u6216\u5B89\u88C5\u66F4\u65B0\u5931\u8D25",
    updateUnavailableDevMessage: "\u4EC5\u5DF2\u6253\u5305\u5B89\u88C5\u7684\u684C\u9762\u5E94\u7528\u652F\u6301\u81EA\u52A8\u68C0\u67E5\u66F4\u65B0\u3002",
    updatePortableMessage: "\u5F53\u524D\u7248\u672C\u4E3A Windows \u4FBF\u643A\u7248\uFF0C\u4E0D\u652F\u6301\u5E94\u7528\u5185\u81EA\u52A8\u66F4\u65B0",
    updatePortableDetail: "\u8BF7\u524D\u5F80 GitHub Releases \u4E0B\u8F7D\u5E76\u8FD0\u884C\u5B89\u88C5\u7248\uFF08Setup\uFF09\u6216\u624B\u52A8\u8986\u76D6\u65B0\u7248\u3002",
    updateUnsupportedPlatformMessage: "\u5F53\u524D\u7CFB\u7EDF\u67B6\u6784\u6682\u4E0D\u652F\u6301\u5E94\u7528\u5185\u81EA\u52A8\u66F4\u65B0",
    updateUnsupportedPlatformDetail: "\u8BF7\u524D\u5F80 GitHub Releases \u4E0B\u8F7D\u5BF9\u5E94\u5E73\u53F0\u7684\u5B89\u88C5\u5305\u3002",
    updateOpenDownloadsButton: "\u6253\u5F00\u4E0B\u8F7D\u9875",
    updateCloseButton: "\u5173\u95ED",
    exitApplicationButton: "\u9000\u51FA\u5E94\u7528",
    quitUnknownTasksMessage: "\u65E0\u6CD5\u786E\u8BA4\u662F\u5426\u6709\u4EFB\u52A1\u6B63\u5728\u8FD0\u884C",
    quitActiveTasksMessage: "\u4ECD\u6709\u4EFB\u52A1\u6B63\u5728\u8FD0\u884C\u6216\u6392\u961F\u4E2D",
    quitActiveTasksDetail: "\u73B0\u5728\u9000\u51FA YouDub \u5C06\u4E2D\u65AD\u6B63\u5728\u8FDB\u884C\u7684\u4EFB\u52A1\u3002",
    quitUnsavedMessage: "\u4ECD\u6709\u672A\u4FDD\u5B58\u7684\u66F4\u6539",
    quitUnsavedDetail: "\u73B0\u5728\u79BB\u5F00\u6216\u9000\u51FA\u5C06\u4E22\u5931\u672A\u4FDD\u5B58\u7684\u5DE5\u4F5C\u6D41\u6216\u5BA1\u6821\u7F16\u8F91\u3002",
    discardChangesButton: "\u653E\u5F03\u66F4\u6539\u5E76\u7EE7\u7EED",
    quitButton: "\u4ECD\u7136\u9000\u51FA",
    cancelButton: "\u53D6\u6D88"
  },
  en: {
    checkUpdatesMenu: "Check for Updates\u2026",
    settingsMenu: "Settings\u2026",
    viewMenu: "View",
    updateTitle: "Software Update",
    updateReadyMessage: "YouDub v{version} is ready to install",
    updateReadyDetail: "The update has been downloaded and verified. Restart YouDub to apply it.",
    updateRestartButton: "Restart to Update",
    updateLaterButton: "Later",
    updateCurrentMessage: "You are up to date",
    updateCurrentDetail: "YouDub v{version} is currently the newest version available.",
    updateDownloadingMessage: "Downloading YouDub v{version} in background",
    updateDownloadingDetail: "Progress: {percent}%. You will be prompted when it is ready to install.",
    updateFailedMessage: "Software update failed",
    updateUnavailableDevMessage: "Automatic updates are only available in packaged builds of YouDub.",
    updatePortableMessage: "Portable Windows builds do not support automatic in-app updates",
    updatePortableDetail: "Open GitHub Releases to download the Windows Setup installer or update manually.",
    updateUnsupportedPlatformMessage: "Automatic updates are not supported on this platform architecture",
    updateUnsupportedPlatformDetail: "Open GitHub Releases to download the latest build for your system.",
    updateOpenDownloadsButton: "Open Downloads",
    updateCloseButton: "Close",
    exitApplicationButton: "Quit YouDub",
    quitUnknownTasksMessage: "Could not verify whether tasks are running",
    quitActiveTasksMessage: "Tasks are still running or queued",
    quitActiveTasksDetail: "Quitting YouDub now will interrupt active tasks.",
    quitUnsavedMessage: "You have unsaved changes",
    quitUnsavedDetail: "Leaving or quitting now will discard unsaved workflow or review edits.",
    discardChangesButton: "Discard Changes",
    quitButton: "Quit",
    cancelButton: "Cancel"
  },
  ja: {
    checkUpdatesMenu: "\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u3092\u78BA\u8A8D\u2026",
    settingsMenu: "\u8A2D\u5B9A\u2026",
    viewMenu: "\u8868\u793A",
    updateTitle: "\u30BD\u30D5\u30C8\u30A6\u30A7\u30A2\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8",
    updateReadyMessage: "YouDub v{version} \u306E\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u6E96\u5099\u304C\u6574\u3044\u307E\u3057\u305F",
    updateReadyDetail: "\u65B0\u3057\u3044\u30D0\u30FC\u30B8\u30E7\u30F3\u306E\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u3068\u691C\u8A3C\u304C\u5B8C\u4E86\u3057\u307E\u3057\u305F\u3002\u518D\u8D77\u52D5\u3057\u3066\u9069\u7528\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
    updateRestartButton: "\u518D\u8D77\u52D5\u3057\u3066\u66F4\u65B0",
    updateLaterButton: "\u5F8C\u3067",
    updateCurrentMessage: "\u6700\u65B0\u30D0\u30FC\u30B8\u30E7\u30F3\u3067\u3059",
    updateCurrentDetail: "\u73FE\u5728\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u3055\u308C\u3066\u3044\u308B\u306E\u306F YouDub v{version} \u3067\u3059\u3002",
    updateDownloadingMessage: "YouDub v{version} \u3092\u30D0\u30C3\u30AF\u30B0\u30E9\u30A6\u30F3\u30C9\u3067\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u4E2D",
    updateDownloadingDetail: "\u9032\u884C\u72B6\u6CC1: {percent}%\u3002\u5B8C\u4E86\u5F8C\u306B\u518D\u8D77\u52D5\u306E\u78BA\u8A8D\u304C\u8868\u793A\u3055\u308C\u307E\u3059\u3002",
    updateFailedMessage: "\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u306E\u78BA\u8A8D\u307E\u305F\u306F\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u306B\u5931\u6557\u3057\u307E\u3057\u305F",
    updateUnavailableDevMessage: "\u81EA\u52D5\u30A2\u30C3\u30D7\u30C7\u30FC\u30C8\u306F\u30D1\u30C3\u30B1\u30FC\u30B8\u7248 YouDub \u3067\u306E\u307F\u5229\u7528\u3067\u304D\u307E\u3059\u3002",
    updatePortableMessage: "Windows \u30DD\u30FC\u30BF\u30D6\u30EB\u7248\u306F\u30A2\u30D7\u30EA\u5185\u81EA\u52D5\u66F4\u65B0\u306B\u5BFE\u5FDC\u3057\u3066\u3044\u307E\u305B\u3093",
    updatePortableDetail: "GitHub Releases \u304B\u3089\u30BB\u30C3\u30C8\u30A2\u30C3\u30D7\u7248\u3092\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u3059\u308B\u304B\u624B\u52D5\u3067\u66F4\u65B0\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
    updateUnsupportedPlatformMessage: "\u3053\u306E\u30B7\u30B9\u30C6\u30E0\u30A2\u30FC\u30AD\u30C6\u30AF\u30C1\u30E3\u3067\u306F\u81EA\u52D5\u66F4\u65B0\u3092\u5229\u7528\u3067\u304D\u307E\u305B\u3093",
    updateUnsupportedPlatformDetail: "GitHub Releases \u304B\u3089\u304A\u4F7F\u3044\u306E\u74B0\u5883\u5411\u3051\u306E\u6700\u65B0\u30D3\u30EB\u30C9\u3092\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
    updateOpenDownloadsButton: "\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u30DA\u30FC\u30B8\u3092\u958B\u304F",
    updateCloseButton: "\u9589\u3058\u308B",
    exitApplicationButton: "YouDub \u3092\u7D42\u4E86",
    quitUnknownTasksMessage: "\u30BF\u30B9\u30AF\u306E\u5B9F\u884C\u72B6\u6CC1\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093",
    quitActiveTasksMessage: "\u5B9F\u884C\u4E2D\u307E\u305F\u306F\u5F85\u6A5F\u4E2D\u306E\u30BF\u30B9\u30AF\u304C\u3042\u308A\u307E\u3059",
    quitActiveTasksDetail: "\u4ECA\u3059\u3050 YouDub \u3092\u7D42\u4E86\u3059\u308B\u3068\u3001\u9032\u884C\u4E2D\u306E\u30BF\u30B9\u30AF\u304C\u4E2D\u65AD\u3055\u308C\u307E\u3059\u3002",
    quitUnsavedMessage: "\u4FDD\u5B58\u3055\u308C\u3066\u3044\u306A\u3044\u5909\u66F4\u304C\u3042\u308A\u307E\u3059",
    quitUnsavedDetail: "\u3053\u306E\u307E\u307E\u79FB\u52D5\u307E\u305F\u306F\u7D42\u4E86\u3059\u308B\u3068\u3001\u4FDD\u5B58\u3055\u308C\u3066\u3044\u306A\u3044\u30EF\u30FC\u30AF\u30D5\u30ED\u30FC\u3084\u30EC\u30D3\u30E5\u30FC\u306E\u7DE8\u96C6\u5185\u5BB9\u304C\u5931\u308F\u308C\u307E\u3059\u3002",
    discardChangesButton: "\u5909\u66F4\u3092\u7834\u68C4\u3057\u3066\u7D9A\u884C",
    quitButton: "\u7D42\u4E86",
    cancelButton: "\u30AD\u30E3\u30F3\u30BB\u30EB"
  }
};
function normalizeLocale(value) {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (normalized.startsWith("zh")) return "zh";
  if (normalized.startsWith("ja")) return "ja";
  if (normalized.startsWith("en")) return "en";
  return null;
}
function resolveDesktopLocale(preferred, systemLocale) {
  const id = normalizeLocale(preferred) ?? normalizeLocale(systemLocale) ?? "en";
  return { id, messages: MESSAGES[id] };
}
function formatDesktopMessage(template, values) {
  return template.replace(
    /\{(\w+)\}/g,
    (match, key) => Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match
  );
}

// src/inno-updater.ts
var import_node_child_process2 = require("node:child_process");
var import_node_path2 = require("node:path");
var import_electron = require("electron");
var import_electron_updater = require("electron-updater");

// src/update-manager.ts
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");
var RELEASES_PAGE_URL = "https://github.com/liuzhao1225/YouDub-Desktop/releases/latest";
var INITIAL_CHECK_DELAY_MS = 5e3;
var POLL_INTERVAL_MS = 6e5;
function hasWindowsSetupUninstaller(exePath) {
  try {
    return (0, import_node_fs.readdirSync)((0, import_node_path.dirname)(exePath)).some((name) => /^unins\d{3}\.exe$/i.test(name));
  } catch {
    return false;
  }
}
function formatErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
function resolveUnsupportedReason(options) {
  if (!options.isPackaged) return "unpackaged";
  const platform = options.platform ?? process.platform;
  const arch = options.arch ?? process.arch;
  if (platform === "darwin") {
    if (arch !== "arm64") return "unsupported-platform";
  } else if (platform !== "win32" || arch !== "x64") {
    return "unsupported-platform";
  } else if (!(options.isWindowsSetup?.() ?? false)) {
    return "windows-portable";
  }
  return options.updater ? null : "unsupported-platform";
}
var DesktopUpdateManager = class {
  constructor(options) {
    this.options = options;
    this.currentVersion = options.currentVersion;
    const unsupportedReason = resolveUnsupportedReason(options);
    this.updater = unsupportedReason ? null : options.updater;
    this.state = unsupportedReason ? { status: "unsupported", reason: unsupportedReason } : { status: "idle" };
    if (this.updater) {
      this.updater.on("download-progress", this.onDownloadProgress);
      this.updater.on("update-downloaded", this.onUpdateDownloaded);
      this.updater.on("error", this.onUpdaterError);
    }
  }
  currentVersion;
  updater;
  state;
  downloadFailed = false;
  installPhase = "idle";
  checkPromise;
  downloadPromise;
  reportedVersion;
  lastUpdaterError;
  disposed = false;
  pollTimer;
  nextCheckAt = 0;
  onDownloadProgress = (info) => {
    if (this.disposed || this.lastUpdaterError || this.state.status !== "downloading") return;
    if (info.version !== void 0 && info.version.trim() !== this.state.version) return;
    const numeric = typeof info?.percent === "number" && Number.isFinite(info.percent) ? info.percent : 0;
    const percent = Math.max(0, Math.min(100, Math.round(numeric)));
    if (this.state.percent === percent) return;
    this.setState({ status: "downloading", version: this.state.version, percent });
  };
  // Events may arrive late, even during a retry. Only the current download promise
  // can authorize installation. Check the reported version when it settles.
  onUpdateDownloaded = (info) => {
    if (this.disposed || this.lastUpdaterError || this.state.status !== "downloading") return;
    if (this.reportedVersion !== this.state.version && info.version) this.reportedVersion = info.version.trim();
  };
  onUpdaterError = (error) => {
    if (this.disposed) return;
    if (this.installPhase === "stopped") {
      this.handlePostStopInstallError(error);
      return;
    }
    this.lastUpdaterError = error;
    if (this.state.status !== "checking" && this.state.status !== "downloading" && this.state.status !== "downloaded" && this.installPhase === "idle") {
      const message = formatErrorMessage(error);
      console.error(`[updater] ${message}`);
      this.setState({ status: "error", error: message });
    }
  };
  getState() {
    return { ...this.state };
  }
  isInstalling() {
    return this.installPhase !== "idle";
  }
  startPolling() {
    if (!this.updater || this.disposed || this.pollTimer) return;
    this.nextCheckAt = Date.now() + INITIAL_CHECK_DELAY_MS;
    this.schedulePoll(INITIAL_CHECK_DELAY_MS);
  }
  async checkIfDue() {
    if (!this.updater || this.disposed || Date.now() < this.nextCheckAt) return this.getState();
    return this.check(false);
  }
  async check(manual = false) {
    if (this.disposed || !this.updater) return this.getState();
    if (this.state.status === "downloaded" || this.installPhase !== "idle" || this.downloadPromise) {
      return this.getState();
    }
    if (!manual && this.state.status === "error" && this.downloadFailed) {
      return this.getState();
    }
    if (!this.checkPromise) {
      this.checkPromise = this.runCheck(this.updater).finally(() => {
        this.checkPromise = void 0;
      });
    }
    return this.checkPromise;
  }
  async install() {
    if (this.disposed || !this.updater || this.installPhase !== "idle" || this.state.status !== "downloaded") {
      return false;
    }
    this.installPhase = "confirming";
    let proceed = false;
    try {
      proceed = await this.options.beforeInstall();
    } catch (err) {
      console.error("[updater] Pre-install check failed:", err);
    }
    if (!proceed || this.disposed) {
      this.installPhase = "idle";
      return false;
    }
    this.installPhase = "stopped";
    try {
      this.updater.quitAndInstall(true, true);
      return true;
    } catch (error) {
      this.handlePostStopInstallError(error);
      return false;
    }
  }
  dispose() {
    this.disposed = true;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = void 0;
    }
    if (this.updater) {
      this.updater.off("download-progress", this.onDownloadProgress);
      this.updater.off("update-downloaded", this.onUpdateDownloaded);
      this.updater.off("error", this.onUpdaterError);
    }
  }
  schedulePoll(delayMs) {
    if (this.disposed || !this.updater) return;
    this.pollTimer = setTimeout(() => {
      this.pollTimer = void 0;
      void this.check(false).finally(() => this.schedulePoll(POLL_INTERVAL_MS));
    }, delayMs);
    this.pollTimer.unref?.();
  }
  setState(next) {
    const clean = {
      status: next.status,
      ...next.reason !== void 0 ? { reason: next.reason } : {},
      ...next.version ? { version: next.version } : {},
      ...next.percent !== void 0 ? { percent: next.percent } : {},
      ...next.error !== void 0 ? { error: next.error } : {}
    };
    if (this.disposed) return clean;
    if (this.state.status === clean.status && this.state.reason === clean.reason && this.state.version === clean.version && this.state.percent === clean.percent && this.state.error === clean.error) {
      return this.getState();
    }
    this.state = clean;
    const snapshot = this.getState();
    this.options.emitState(snapshot);
    return snapshot;
  }
  async runCheck(updater) {
    this.nextCheckAt = Date.now() + POLL_INTERVAL_MS;
    this.downloadFailed = false;
    this.lastUpdaterError = void 0;
    this.setState({ status: "checking" });
    try {
      const result = await updater.checkForUpdates();
      if (this.disposed) return this.getState();
      if (!result && this.lastUpdaterError) throw this.lastUpdaterError;
      const version = result?.updateInfo?.version?.trim();
      if (!result?.isUpdateAvailable || !version) {
        return this.setState({ status: "not-available", version: this.currentVersion });
      }
      this.startDownload(updater, version);
      return this.getState();
    } catch (error) {
      const message = formatErrorMessage(error);
      console.error(`[updater] Update check failed: ${message}`);
      return this.setState({ status: "error", error: message });
    }
  }
  startDownload(updater, version) {
    if (this.disposed || this.state.status === "downloaded" || this.downloadPromise) return;
    this.downloadFailed = false;
    this.lastUpdaterError = void 0;
    this.setState({ status: "downloading", version, percent: 0 });
    this.reportedVersion = void 0;
    this.downloadPromise = this.download(updater, version).finally(() => {
      this.downloadPromise = void 0;
    });
  }
  async download(updater, version) {
    try {
      await updater.downloadUpdate();
      if (this.disposed) return;
      if (this.lastUpdaterError) throw this.lastUpdaterError;
      const actual = this.reportedVersion;
      if (actual !== void 0 && actual !== version) throw new Error(`Expected update ${version}, received ${actual}`);
      this.setState({ status: "downloaded", version });
      this.options.onReady?.(version);
    } catch (error) {
      if (this.disposed) return;
      const message = formatErrorMessage(error);
      this.downloadFailed = true;
      console.error(`[updater] Update download failed (${version}): ${message}`);
      this.setState({ status: "error", version, error: message });
    }
  }
  handlePostStopInstallError(error) {
    if (this.installPhase !== "stopped" || this.disposed) return;
    this.installPhase = "failed";
    const message = formatErrorMessage(error);
    console.error(`[updater] Update install failed: ${message}`);
    this.setState({ status: "error", version: this.state.version, error: message });
    this.options.onPostStopInstallError?.(message);
  }
};

// src/inno-updater.ts
var YouDubInnoUpdater = class extends import_electron_updater.NsisUpdater {
  quitAndInstall() {
    if (this.quitAndInstallCalled) return;
    const installer = this.installerPath;
    if (!installer) throw new Error("YouDub update: no verified installer is ready");
    const exePath = import_electron.app.getPath("exe");
    const directory = (0, import_node_path2.dirname)(exePath);
    if (!hasWindowsSetupUninstaller(exePath)) throw new Error("YouDub update: install the Windows Setup edition before using automatic updates");
    this.quitAndInstallCalled = true;
    const child = (0, import_node_child_process2.spawn)(
      installer,
      [
        "/VERYSILENT",
        "/NORESTART",
        "/SP-",
        "/YOUDUBUPDATE=1",
        `/UPDATEPID=${process.pid}`,
        `/UPDATEUSERDATA=${import_electron.app.getPath("userData")}`,
        `/DIR=${directory}`,
        `/LOG=${(0, import_node_path2.join)(import_electron.app.getPath("logs"), "update-install.log")}`
      ],
      { detached: true, stdio: "ignore", windowsHide: true }
    );
    child.once("error", (error) => {
      this.quitAndInstallCalled = false;
      this.emit("error", error);
    });
    child.once("spawn", () => {
      child.unref();
      import_electron.app.quit();
    });
  }
};

// src/quit.ts
async function workStatus(query) {
  try {
    const response = await query();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { activeTasks, preparingResources } = await response.json();
    if (!Number.isSafeInteger(activeTasks) || activeTasks < 0 || typeof preparingResources !== "boolean") {
      throw new Error("Invalid active-work response");
    }
    return activeTasks > 0 || preparingResources ? "active" : "idle";
  } catch (error) {
    console.error("Failed to verify active work:", error);
    return "unknown";
  }
}
var QuitCoordinator = class {
  constructor(query, confirm, shutdown, quit2, confirmUnsaved) {
    this.query = query;
    this.confirm = confirm;
    this.shutdown = shutdown;
    this.quit = quit2;
    this.confirmUnsaved = confirmUnsaved;
  }
  phase = "idle";
  get quitting() {
    return this.phase === "stopping" || this.phase === "stopped";
  }
  // Both before-quit and window close must be cancelled synchronously until cleanup finishes.
  intercept = (event) => {
    if (this.phase === "stopped") return;
    event.preventDefault();
    void this.prepare().then((proceed) => {
      if (proceed) this.quit();
    }).catch((error) => console.error("Failed to quit:", error));
  };
  prepare = async () => {
    if (this.phase !== "idle") return false;
    this.phase = "confirming";
    try {
      if (this.confirmUnsaved && !await this.confirmUnsaved()) return false;
      const status = await workStatus(this.query);
      if (status !== "idle" && !await this.confirm(status)) return false;
      if (this.quitting) return false;
      await this.stop();
      return true;
    } finally {
      if (this.phase === "confirming") this.phase = "idle";
    }
  };
  async stop() {
    this.phase = "stopping";
    try {
      await this.shutdown();
      this.phase = "stopped";
    } catch (error) {
      this.phase = "idle";
      throw error;
    }
  }
  forceQuit = async () => {
    if (this.phase === "stopping") return;
    if (this.phase !== "stopped") {
      try {
        await this.stop();
      } catch (error) {
        console.error("Emergency shutdown failed:", error);
        this.phase = "stopped";
      }
    }
    this.quit();
  };
};

// src/update-ui.ts
var DesktopUpdateDialogCoordinator = class {
  constructor(options) {
    this.options = options;
  }
  dialogOpen = false;
  announcedVersion;
  disposed = false;
  async promptReady(version = this.options.manager.getState().version) {
    const state = this.options.manager.getState();
    if (this.disposed || this.dialogOpen || this.options.manager.isInstalling() || state.status !== "downloaded" || !version || this.announcedVersion === version || !this.options.isWindowVisible()) {
      return;
    }
    this.dialogOpen = true;
    try {
      await this.showReadyDialog(version);
    } catch (err) {
      console.error("[updater] Failed to display update ready prompt:", err);
    } finally {
      this.dialogOpen = false;
    }
  }
  async openFromMenu() {
    if (this.disposed || this.dialogOpen) return;
    this.dialogOpen = true;
    try {
      await this.presentMenuDialog();
    } finally {
      this.dialogOpen = false;
      void this.promptReady();
    }
  }
  async handlePostStopInstallError(message) {
    if (this.disposed) return;
    const messages = this.options.getMessages();
    try {
      await this.showUpdateDialog({
        type: "error",
        message: messages.updateFailedMessage,
        detail: message,
        buttons: [messages.exitApplicationButton]
      });
    } catch (dialogErr) {
      console.error(`[updater] Failed to display update error dialog: ${formatErrorMessage(dialogErr)}`);
    } finally {
      this.options.onPostStopDialogClosed();
    }
  }
  dispose() {
    this.disposed = true;
  }
  showUpdateDialog(options) {
    const messages = this.options.getMessages();
    return this.options.showDialog({
      noLink: true,
      title: messages.updateTitle,
      buttons: [messages.updateCloseButton],
      ...options
    });
  }
  async presentMenuDialog() {
    const { manager } = this.options;
    const messages = this.options.getMessages();
    let state = manager.getState();
    if (state.status === "unsupported") {
      await this.showUnsupportedDialog(state.reason ?? "unsupported-platform");
      return;
    }
    if (state.status !== "downloaded" && state.status !== "downloading") {
      state = await manager.check(true);
      if (this.disposed) return;
    }
    switch (state.status) {
      case "downloaded":
        if (state.version) await this.showReadyDialog(state.version);
        return;
      case "downloading":
        if (state.version) {
          await this.showUpdateDialog({
            type: "info",
            message: formatDesktopMessage(messages.updateDownloadingMessage, { version: state.version }),
            detail: formatDesktopMessage(messages.updateDownloadingDetail, { percent: state.percent ?? 0 })
          });
        }
        return;
      case "not-available":
        await this.showUpdateDialog({
          type: "info",
          message: messages.updateCurrentMessage,
          detail: formatDesktopMessage(messages.updateCurrentDetail, { version: manager.currentVersion })
        });
        return;
      case "error":
        await this.showUpdateDialog({
          type: "error",
          message: messages.updateFailedMessage,
          detail: state.error
        });
    }
  }
  async showUnsupportedDialog(reason) {
    const messages = this.options.getMessages();
    if (reason === "unpackaged") {
      await this.showUpdateDialog({ type: "info", message: messages.updateUnavailableDevMessage });
      return;
    }
    const isPortable = reason === "windows-portable";
    const result = await this.showUpdateDialog({
      type: "info",
      message: isPortable ? messages.updatePortableMessage : messages.updateUnsupportedPlatformMessage,
      detail: isPortable ? messages.updatePortableDetail : messages.updateUnsupportedPlatformDetail,
      buttons: [messages.updateOpenDownloadsButton, messages.updateCloseButton],
      defaultId: 0,
      cancelId: 1
    });
    if (result.response === 0) {
      this.options.openDownloadsPage();
    }
  }
  async showReadyDialog(version) {
    const messages = this.options.getMessages();
    const result = await this.showUpdateDialog({
      type: "info",
      message: formatDesktopMessage(messages.updateReadyMessage, { version }),
      detail: messages.updateReadyDetail,
      buttons: [messages.updateRestartButton, messages.updateLaterButton],
      defaultId: 0,
      cancelId: 1
    });
    this.announcedVersion = version;
    if (result.response === 0) {
      await this.options.manager.install();
    }
  }
};

// src/theme-source.ts
function parseThemeSource(value) {
  return value === "system" || value === "light" || value === "dark" ? value : null;
}

// src/main.ts
var WIN_TITLEBAR_HEIGHT = 40;
var gotSingleInstanceLock = import_electron2.app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  import_electron2.app.quit();
}
var repoRoot = (0, import_node_path3.resolve)(__dirname, "../..");
var backendRoot = import_electron2.app.isPackaged ? process.resourcesPath : repoRoot;
var authToken = process.env.YOUDUB_DISABLE_AUTH === "1" ? "" : process.env.YOUDUB_AUTH_TOKEN?.trim() || (0, import_node_crypto.randomBytes)(32).toString("hex");
var secretsToken = (0, import_node_crypto.randomBytes)(32).toString("hex");
var mainWindow = null;
var secretsServer = null;
var secretsBridgeUrl = "";
var backendPort = 0;
var backendUrl = "";
var backendOrigin = "";
var windowUrl = "";
var windowOrigin = "";
var uiLanguage = null;
var updateManager = null;
var updateDialogs = null;
var recentBackendLogs = [];
function appendLog(chunk) {
  const text = chunk.toString("utf8");
  process.stderr.write(text);
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    recentBackendLogs.push(line);
    if (recentBackendLogs.length > 30) recentBackendLogs.shift();
  }
}
function bearerMatches(header, expected) {
  if (!header || !header.toLowerCase().startsWith("bearer ")) return false;
  const actual = Buffer.from(header.slice(7).trim(), "utf8");
  const target = Buffer.from(expected, "utf8");
  return actual.length === target.length && (0, import_node_crypto.timingSafeEqual)(actual, target);
}
function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}
function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        rejectBody(new Error("Request body too large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          rejectBody(new Error("Expected JSON object"));
          return;
        }
        resolveBody(parsed);
      } catch (err) {
        rejectBody(err);
      }
    });
    req.on("error", rejectBody);
  });
}
async function startSecretsBridge() {
  const server = (0, import_node_http.createServer)(async (req, res) => {
    if (!bearerMatches(req.headers.authorization, secretsToken)) {
      sendJson(res, 401, { error: "Unauthorized" });
      return;
    }
    if (req.method !== "POST" || req.url !== "/encrypt" && req.url !== "/decrypt") {
      sendJson(res, 404, { error: "Not found" });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { error: "Invalid JSON payload" });
      return;
    }
    if (!import_electron2.safeStorage.isEncryptionAvailable()) {
      sendJson(res, 503, { error: "safeStorage encryption is unavailable" });
      return;
    }
    if (req.url === "/encrypt") {
      if (typeof body.plaintext !== "string") {
        sendJson(res, 400, { error: "plaintext must be a string" });
        return;
      }
      sendJson(res, 200, { ciphertext: import_electron2.safeStorage.encryptString(body.plaintext).toString("base64") });
      return;
    }
    if (typeof body.ciphertext !== "string") {
      sendJson(res, 400, { error: "ciphertext must be a string" });
      return;
    }
    try {
      const plaintext = import_electron2.safeStorage.decryptString(Buffer.from(body.ciphertext, "base64"));
      sendJson(res, 200, { plaintext });
    } catch {
      sendJson(res, 400, { error: "Failed to decrypt payload" });
    }
  });
  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", rejectListen);
      resolveListen();
    });
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("Secrets bridge failed to bind");
  return { server, url: `http://127.0.0.1:${addr.port}` };
}
function getFreePort() {
  return new Promise((resolvePort, rejectPort) => {
    const srv = (0, import_node_net.createServer)();
    srv.once("error", rejectPort);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = addr && typeof addr !== "string" ? addr.port : 0;
      srv.close((err) => err ? rejectPort(err) : resolvePort(port));
    });
  });
}
function resolvePythonBin() {
  const override = process.env.YOUDUB_PYTHON_BIN?.trim();
  if (override) return override;
  const win = process.platform === "win32";
  const venvRel = win ? "Scripts/python.exe" : "bin/python";
  const candidates = import_electron2.app.isPackaged ? [
    (0, import_node_path3.join)(process.resourcesPath, "python", win ? "python.exe" : "bin/python3"),
    (0, import_node_path3.join)(process.resourcesPath, "python", win ? "python.exe" : "bin/python"),
    (0, import_node_path3.join)(process.resourcesPath, "venv", venvRel),
    (0, import_node_path3.join)(import_electron2.app.getPath("userData"), "runtime", "venv", venvRel)
  ] : [
    (0, import_node_path3.join)(repoRoot, ".venv", venvRel),
    (0, import_node_path3.join)(repoRoot, ".venv", win ? "Scripts/python.exe" : "bin/python3")
  ];
  for (const candidate of candidates) {
    if ((0, import_node_fs2.existsSync)(candidate)) return candidate;
  }
  return win ? "python" : "python3";
}
async function waitForHealth(url, signal = new AbortController().signal) {
  const deadline = Date.now() + 3e4;
  let delayMs = 25;
  let lastError;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    try {
      const res = await fetch(`${url}/api/health`, { signal: AbortSignal.any([signal, AbortSignal.timeout(1500)]) });
      if (res.ok) return;
      lastError = new Error(`HTTP ${res.status}`);
    } catch (error) {
      signal.throwIfAborted();
      lastError = error;
    }
    await new Promise((r) => setTimeout(r, delayMs));
    delayMs = Math.min(delayMs * 2, 100);
  }
  throw new Error(`Timed out waiting for backend health check at ${url}/api/health: ${formatErrorMessage(lastError)}`);
}
function spawnBackend() {
  const pythonBin = resolvePythonBin();
  const devUrl = process.env.YOUDUB_DEV_URL?.trim();
  const webDist = import_electron2.app.isPackaged ? (0, import_node_path3.join)(process.resourcesPath, "web-dist") : devUrl ? "" : process.env.YOUDUB_WEB_DIST?.trim() || (0, import_node_path3.join)(repoRoot, "apps/web/dist");
  const env = {
    ...process.env,
    PYTHONUTF8: "1",
    PYTHONIOENCODING: "utf-8",
    PYTHONPATH: [backendRoot, process.env.PYTHONPATH].filter(Boolean).join(import_node_path3.delimiter),
    YOUDUB_AUTH_TOKEN: authToken,
    YOUDUB_SECRETS_BRIDGE_URL: secretsBridgeUrl,
    YOUDUB_SECRETS_TOKEN: secretsToken
  };
  if (import_electron2.app.isPackaged) {
    env.YOUDUB_PACKAGED = "1";
    env.YOUDUB_MANAGED_RUNTIME = "1";
    if (!env.YOUDUB_UV_BIN) {
      const bundledUv = (0, import_node_path3.join)(process.resourcesPath, "uv", process.platform === "win32" ? "uv.exe" : "uv");
      if ((0, import_node_fs2.existsSync)(bundledUv)) env.YOUDUB_UV_BIN = bundledUv;
    }
  }
  if (webDist) env.YOUDUB_WEB_DIST = webDist;
  const proc = (0, import_node_child_process3.spawn)(pythonBin, ["-m", "backend.app.server", "--host", "127.0.0.1", "--port", String(backendPort)], {
    cwd: backendRoot,
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"]
  });
  proc.stdout?.on("data", appendLog);
  proc.stderr?.on("data", appendLog);
  return proc;
}
async function requestBackendGracefulStop() {
  if (!backendUrl || !authToken) return false;
  try {
    const response = await fetch(`${backendUrl}/api/system/shutdown`, {
      method: "POST",
      headers: { Authorization: `Bearer ${authToken}` },
      signal: AbortSignal.timeout(1500)
    });
    return response.ok;
  } catch {
    return false;
  }
}
var backend = new BackendLifecycle(
  spawnBackend,
  (signal) => waitForHealth(backendUrl, signal),
  (error) => {
    const detail = recentBackendLogs.slice(-10).join("\n");
    import_electron2.dialog.showErrorBox("YouDub Backend Error", `${formatErrorMessage(error)}

${detail}`);
    void quit.forceQuit();
  },
  { requestGracefulStop: requestBackendGracefulStop }
);
async function shutdownServices() {
  await backend.stop();
  if (secretsServer) {
    const srv = secretsServer;
    secretsServer = null;
    await new Promise((resolveClose, reject) => srv.close((error) => error ? reject(error) : resolveClose()));
  }
}
function titleBarOverlayOptions() {
  return {
    color: "#00000000",
    symbolColor: import_electron2.nativeTheme.shouldUseDarkColors ? "#f8fafc" : "#0f172a",
    height: WIN_TITLEBAR_HEIGHT
  };
}
function isAllowedNavigation(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.origin === windowOrigin || parsed.origin === backendOrigin;
  } catch {
    return false;
  }
}
function openExternalIfHttp(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      void import_electron2.shell.openExternal(rawUrl).catch((error) => console.error("Failed to open external URL:", error));
    }
  } catch {
    console.warn("Cannot open malformed external URL");
  }
}
function getLiveWindow() {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
}
function focusMainWindow() {
  const win = getLiveWindow();
  if (!win) return null;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  return win;
}
function getDesktopLocale() {
  const systemLocale = import_electron2.app.getPreferredSystemLanguages()[0] || import_electron2.app.getLocale();
  return resolveDesktopLocale(uiLanguage, systemLocale);
}
function showDesktopDialog(options) {
  const win = getLiveWindow();
  return win ? import_electron2.dialog.showMessageBox(win, options) : import_electron2.dialog.showMessageBox(options);
}
function openSettingsInWindow() {
  const win = focusMainWindow();
  if (win) {
    win.webContents.send("youdub:open-settings");
  } else if (windowUrl && !quit.quitting) {
    mainWindow = createWindow(windowUrl);
    mainWindow.webContents.once("did-finish-load", () => {
      getLiveWindow()?.webContents.send("youdub:open-settings");
    });
  }
}
function buildAppSubmenu(messages, isMac) {
  return [
    ...isMac ? [{ role: "about" }] : [],
    {
      label: messages.checkUpdatesMenu,
      click: () => {
        void updateDialogs?.openFromMenu().catch((err) => {
          console.error("[updater] Failed to open update dialog from menu:", err);
        });
      }
    },
    { type: "separator" },
    { label: messages.settingsMenu, accelerator: "CmdOrCtrl+,", click: openSettingsInWindow },
    ...isMac ? [
      { type: "separator" },
      { role: "services" },
      { type: "separator" },
      { role: "hide" },
      { role: "hideOthers" },
      { role: "unhide" },
      { type: "separator" }
    ] : [],
    { role: "quit" }
  ];
}
function refreshApplicationMenu() {
  const { messages } = getDesktopLocale();
  const isMac = process.platform === "darwin";
  const viewSubmenu = [
    { role: "reload" },
    { role: "forceReload" },
    ...!import_electron2.app.isPackaged ? [{ role: "toggleDevTools" }] : [],
    { type: "separator" },
    { role: "resetZoom" },
    { role: "zoomIn" },
    { role: "zoomOut" },
    { type: "separator" },
    { role: "togglefullscreen" }
  ];
  const template = [
    { label: "YouDub", submenu: buildAppSubmenu(messages, isMac) },
    ...isMac ? [{ role: "fileMenu" }] : [],
    { role: "editMenu" },
    { label: messages.viewMenu, submenu: viewSubmenu },
    { role: "windowMenu" }
  ];
  import_electron2.Menu.setApplicationMenu(import_electron2.Menu.buildFromTemplate(template));
}
var unsavedUnloadConfirmedUntil = 0;
function confirmUnsavedDialogOptions() {
  const { messages } = getDesktopLocale();
  return {
    type: "warning",
    buttons: [messages.discardChangesButton, messages.cancelButton],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    title: "YouDub",
    message: messages.quitUnsavedMessage,
    detail: messages.quitUnsavedDetail
  };
}
async function confirmUnsavedRendererChanges() {
  if (unsavedUnloadConfirmedUntil > Date.now()) {
    unsavedUnloadConfirmedUntil = 0;
    return true;
  }
  unsavedUnloadConfirmedUntil = 0;
  const win = getLiveWindow();
  if (!win || win.webContents.isDestroyed()) return true;
  let hasUnsaved = false;
  try {
    hasUnsaved = Boolean(
      await win.webContents.executeJavaScript(
        '!window.dispatchEvent(new Event("beforeunload", { cancelable: true }))'
      )
    );
  } catch {
    return true;
  }
  if (!hasUnsaved) return true;
  const result = await showDesktopDialog(confirmUnsavedDialogOptions());
  return result.response === 0;
}
var quit = new QuitCoordinator(
  () => fetch(`${backendUrl}/api/system/active-work`, {
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    signal: AbortSignal.timeout(2e3)
  }),
  async (status) => {
    const { messages } = getDesktopLocale();
    const result = await showDesktopDialog({
      type: "warning",
      buttons: [messages.quitButton, messages.cancelButton],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
      title: "YouDub",
      message: status === "active" ? messages.quitActiveTasksMessage : messages.quitUnknownTasksMessage,
      detail: messages.quitActiveTasksDetail
    });
    return result.response === 0;
  },
  shutdownServices,
  () => import_electron2.app.quit(),
  confirmUnsavedRendererChanges
);
function setupUpdater() {
  const isWindowsSetup = import_electron2.app.isPackaged && process.platform === "win32" && hasWindowsSetupUninstaller(import_electron2.app.getPath("exe"));
  const updaterInstance = import_electron2.app.isPackaged ? process.platform === "win32" ? isWindowsSetup ? new YouDubInnoUpdater() : null : import_electron_updater2.autoUpdater : null;
  if (updaterInstance) {
    updaterInstance.autoDownload = false;
    updaterInstance.autoInstallOnAppQuit = false;
    updaterInstance.disableDifferentialDownload = true;
    updaterInstance.disableWebInstaller = true;
    updaterInstance.allowDowngrade = false;
  }
  const manager = new DesktopUpdateManager({
    isPackaged: import_electron2.app.isPackaged,
    currentVersion: import_electron2.app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    isWindowsSetup: () => isWindowsSetup,
    updater: updaterInstance,
    emitState: (state) => {
      getLiveWindow()?.webContents.send("youdub:update-state", state);
    },
    beforeInstall: quit.prepare,
    onReady: (version) => {
      void updateDialogs?.promptReady(version);
    },
    onPostStopInstallError: (message) => {
      void updateDialogs?.handlePostStopInstallError(message);
    }
  });
  updateDialogs = new DesktopUpdateDialogCoordinator({
    manager,
    getMessages: () => getDesktopLocale().messages,
    showDialog: showDesktopDialog,
    isWindowVisible: () => Boolean(getLiveWindow()?.isVisible() && !quit.quitting),
    openDownloadsPage: () => openExternalIfHttp(RELEASES_PAGE_URL),
    onPostStopDialogClosed: quit.forceQuit
  });
  updateManager = manager;
  return manager;
}
function createWindow(loadUrl) {
  const iconCandidates = [
    (0, import_node_path3.join)(process.resourcesPath, "youdub-icon.png"),
    (0, import_node_path3.join)(repoRoot, ".cache/package/youdub-icon.png")
  ];
  const icon = iconCandidates.find((p) => (0, import_node_fs2.existsSync)(p));
  const win = new import_electron2.BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "YouDub",
    show: false,
    ...icon && process.platform !== "darwin" ? { icon } : {},
    ...process.platform === "darwin" ? {
      titleBarStyle: "hiddenInset",
      trafficLightPosition: { x: 16, y: 18 },
      vibrancy: "sidebar",
      visualEffectState: "active"
    } : {},
    ...process.platform === "win32" ? {
      titleBarStyle: "hidden",
      titleBarOverlay: titleBarOverlayOptions()
    } : {},
    webPreferences: {
      preload: (0, import_node_path3.join)(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.once("ready-to-show", () => win.show());
  win.on("focus", () => {
    void updateManager?.checkIfDue();
  });
  win.on("show", () => {
    void updateDialogs?.promptReady();
  });
  win.on("enter-full-screen", () => win.webContents.send("youdub:fullscreen", true));
  win.on("leave-full-screen", () => win.webContents.send("youdub:fullscreen", false));
  win.webContents.on("did-start-navigation", () => {
    unsavedUnloadConfirmedUntil = 0;
  });
  win.webContents.on("will-prevent-unload", (event) => {
    if (quit.quitting) {
      event.preventDefault();
      return;
    }
    const response = import_electron2.dialog.showMessageBoxSync(win, confirmUnsavedDialogOptions());
    if (response === 0) {
      unsavedUnloadConfirmedUntil = Date.now() + 2e3;
      event.preventDefault();
    }
  });
  if (process.platform !== "darwin") win.on("close", quit.intercept);
  win.on("closed", () => {
    if (mainWindow === win) mainWindow = null;
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!isAllowedNavigation(url)) openExternalIfHttp(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedNavigation(url)) {
      event.preventDefault();
      openExternalIfHttp(url);
    }
  });
  void win.loadURL(loadUrl);
  return win;
}
function registerCoreIpcHandlers() {
  import_electron2.ipcMain.on("youdub:bootstrap", (event) => {
    event.returnValue = {
      platform: process.platform,
      version: import_electron2.app.getVersion(),
      backendUrl,
      authToken,
      isFullScreen: getLiveWindow()?.isFullScreen() ?? false
    };
  });
  import_electron2.ipcMain.handle("youdub:pick-directory", async () => {
    const options = { properties: ["openDirectory", "createDirectory"] };
    const win = getLiveWindow();
    const result = win ? await import_electron2.dialog.showOpenDialog(win, options) : await import_electron2.dialog.showOpenDialog(options);
    return result.canceled ? null : result.filePaths[0] ?? null;
  });
  import_electron2.ipcMain.handle("youdub:open-path", async (_event, targetPath) => {
    if (typeof targetPath !== "string" || !targetPath.trim()) {
      throw new Error("Target path must be a non-empty string");
    }
    const err = await import_electron2.shell.openPath(targetPath);
    if (err) throw new Error(err);
  });
  import_electron2.ipcMain.on("youdub:set-theme", (_event, theme) => {
    const nextTheme = parseThemeSource(theme);
    if (!nextTheme) return;
    import_electron2.nativeTheme.themeSource = nextTheme;
    if (process.platform === "win32") getLiveWindow()?.setTitleBarOverlay(titleBarOverlayOptions());
  });
  import_electron2.ipcMain.on("youdub:set-language", (_event, nextLanguage) => {
    if (typeof nextLanguage !== "string" || !nextLanguage.trim()) return;
    const previousId = getDesktopLocale().id;
    uiLanguage = nextLanguage.trim();
    if (getDesktopLocale().id !== previousId) {
      refreshApplicationMenu();
    }
  });
}
function registerUpdateIpcHandlers(manager) {
  import_electron2.ipcMain.handle("youdub:get-update-state", () => manager.getState());
  import_electron2.ipcMain.handle("youdub:check-updates", () => manager.check(true));
  import_electron2.ipcMain.handle("youdub:quit-and-install", async () => {
    await manager.install();
  });
}
if (gotSingleInstanceLock) {
  const onSystemResume = () => {
    void updateManager?.checkIfDue();
  };
  import_electron2.app.on("second-instance", () => {
    focusMainWindow();
  });
  import_electron2.nativeTheme.on("updated", () => {
    if (process.platform === "win32") {
      getLiveWindow()?.setTitleBarOverlay(titleBarOverlayOptions());
    }
  });
  import_electron2.app.on("window-all-closed", () => {
    if (process.platform !== "darwin") import_electron2.app.quit();
  });
  import_electron2.app.on("activate", () => {
    if (import_electron2.BrowserWindow.getAllWindows().length === 0 && windowUrl && !quit.quitting) {
      mainWindow = createWindow(windowUrl);
    }
  });
  process.on("exit", () => backend.killOnExit());
  import_electron2.app.on("will-quit", () => {
    import_electron2.powerMonitor.off("resume", onSystemResume);
    updateDialogs?.dispose();
    updateManager?.dispose();
  });
  import_electron2.app.on("before-quit", quit.intercept);
  void import_electron2.app.whenReady().then(async () => {
    import_electron2.app.setAboutPanelOptions({ applicationName: "YouDub", applicationVersion: import_electron2.app.getVersion(), version: "" });
    const manager = setupUpdater();
    refreshApplicationMenu();
    registerCoreIpcHandlers();
    registerUpdateIpcHandlers(manager);
    import_electron2.powerMonitor.on("resume", onSystemResume);
    const bridge = await startSecretsBridge();
    secretsServer = bridge.server;
    secretsBridgeUrl = bridge.url;
    const externalUrl = process.env.YOUDUB_EXTERNAL_BACKEND_URL?.trim();
    if (externalUrl) {
      backendUrl = externalUrl.replace(/\/+$/, "");
      await waitForHealth(backendUrl);
    } else {
      const configuredPort = Number(process.env.YOUDUB_PORT || 0);
      backendPort = Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : await getFreePort();
      backendUrl = `http://127.0.0.1:${backendPort}`;
      await backend.start();
    }
    if (quit.quitting) return;
    const loadUrl = process.env.YOUDUB_DEV_URL?.trim() || new URL("publish", backendUrl + "/").href;
    backendOrigin = new URL(backendUrl).origin;
    windowUrl = loadUrl;
    windowOrigin = new URL(loadUrl).origin;
    mainWindow = createWindow(loadUrl);
    console.log(`YouDub Desktop ready: ${backendUrl}`);
    manager.startPolling();
  }).catch((error) => {
    if (quit.quitting) return;
    const detail = recentBackendLogs.slice(-10).join("\n");
    const message = formatErrorMessage(error);
    import_electron2.dialog.showErrorBox("YouDub Startup Error", detail ? `${message}

${detail}` : message);
    void quit.forceQuit();
  });
}
