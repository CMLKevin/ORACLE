type LogLevel = "debug" | "info" | "success" | "warn" | "error";

interface ScopedLoggerOptions {
  scope: string;
  debug?: boolean;
}

interface SpinnerOptions {
  scope?: string;
  intervalMs?: number;
}

interface LogStyle {
  fg: string;
  badge: string;
}

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
};

const LOG_STYLES: Record<LogLevel, LogStyle> = {
  debug: { fg: ANSI.gray, badge: "DBG" },
  info: { fg: ANSI.cyan, badge: "INF" },
  success: { fg: ANSI.green, badge: "OK " },
  warn: { fg: ANSI.yellow, badge: "WRN" },
  error: { fg: ANSI.red, badge: "ERR" },
};

const SPINNER_FRAMES = ["[   ]", "[=  ]", "[== ]", "[===]", "[ ==]", "[  =]"];
const FLOW_FRAMES = ["[>   ]", "[>>  ]", "[ >>>]", "[  >>]", "[   >]"];
const LOG_WIDTH = 86;
let flowFrameIndex = 0;

function ttyEnabled(): boolean {
  return Boolean(process.stdout?.isTTY) && process.env.ORACLE_ASCII_LOGS !== "false";
}

function animationEnabled(): boolean {
  return ttyEnabled() && process.env.ORACLE_LOG_ANIMATIONS !== "false";
}

function colorize(text: string, color: string): string {
  if (!ttyEnabled()) return text;
  return `${color}${text}${ANSI.reset}`;
}

function padRight(value: string, width: number): string {
  if (value.length >= width) return value.slice(0, width);
  return value + " ".repeat(width - value.length);
}

function ts(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  const ms = String(now.getMilliseconds()).padStart(3, "0");
  return `${hh}:${mm}:${ss}.${ms}`;
}

function safeSerialize(payload: unknown): string {
  if (payload === undefined) return "";
  if (typeof payload === "string") return payload;
  if (payload instanceof Error) {
    return `${payload.name}: ${payload.message}${payload.stack ? `\n${payload.stack}` : ""}`;
  }

  const seen = new WeakSet<object>();
  try {
    return JSON.stringify(
      payload,
      (_key, value: unknown) => {
        if (value && typeof value === "object") {
          if (seen.has(value as object)) return "[Circular]";
          seen.add(value as object);
        }
        return value;
      },
      2
    );
  } catch {
    return String(payload);
  }
}

function write(level: LogLevel, line: string): void {
  if (level === "error") {
    console.error(line);
    return;
  }
  if (level === "warn") {
    console.warn(line);
    return;
  }
  console.log(line);
}

function emit(
  level: LogLevel,
  scope: string,
  context: string,
  message: string,
  payload?: unknown
): void {
  const style = LOG_STYLES[level];
  const flowFrame = FLOW_FRAMES[flowFrameIndex % FLOW_FRAMES.length];
  flowFrameIndex += 1;
  const stamp = colorize(ts(), ANSI.gray);
  const flowTag = colorize(flowFrame, ANSI.green);
  const scopeTag = colorize(padRight(scope.toUpperCase(), 12), ANSI.magenta);
  const contextTag = colorize(padRight(context, 24), ANSI.blue);
  const badge = colorize(style.badge, style.fg);
  const prefix = `${stamp} ${flowTag} | ${scopeTag} | ${contextTag} | ${badge} |`;
  const primary = `${prefix} ${colorize(message, style.fg)}`;

  write(level, primary);

  if (payload === undefined) return;
  const serialized = safeSerialize(payload);
  if (!serialized) return;

  const lines = serialized.split("\n");
  for (const line of lines) {
    write(level, `${colorize("                  |              |                          |     |", ANSI.gray)} ${line}`);
  }
}

function sanitizeBannerLine(line: string): string {
  return line.replace(/\s+/g, " ").trim();
}

function emitBanner(title: string, details: string[], level: LogLevel): void {
  const style = LOG_STYLES[level];
  const border = colorize("+" + "-".repeat(LOG_WIDTH - 2) + "+", style.fg);
  const titleLine = `| ${padRight(sanitizeBannerLine(title), LOG_WIDTH - 4)} |`;

  write(level, border);
  write(level, colorize(titleLine, style.fg));

  for (const detail of details) {
    const line = `| ${padRight(sanitizeBannerLine(detail), LOG_WIDTH - 4)} |`;
    write(level, colorize(line, ANSI.gray));
  }

  write(level, border);
}

export function createScopedLogger(options: ScopedLoggerOptions) {
  const debugEnabled = options.debug ?? false;
  const scope = options.scope;

  return {
    debug(context: string, message: string, payload?: unknown): void {
      if (!debugEnabled) return;
      emit("debug", scope, context, message, payload);
    },
    info(context: string, message: string, payload?: unknown): void {
      emit("info", scope, context, message, payload);
    },
    success(context: string, message: string, payload?: unknown): void {
      emit("success", scope, context, message, payload);
    },
    warn(context: string, message: string, payload?: unknown): void {
      emit("warn", scope, context, message, payload);
    },
    error(context: string, message: string, payload?: unknown): void {
      emit("error", scope, context, message, payload);
    },
    banner(context: string, title: string, details: string[] = [], level: LogLevel = "info"): void {
      emit(level, scope, context, title);
      emitBanner(title, details, level);
    },
  };
}

export function startSpinner(label: string, options: SpinnerOptions = {}) {
  const scope = options.scope ?? "SYSTEM";
  const intervalMs = options.intervalMs ?? 90;
  const style = LOG_STYLES.info;
  const enabled = animationEnabled();
  let frameIndex = 0;
  let currentLabel = label;
  let timer: ReturnType<typeof setInterval> | null = null;

  const render = (): void => {
    const frame = SPINNER_FRAMES[frameIndex % SPINNER_FRAMES.length];
    frameIndex += 1;
    const line = `${colorize(frame, style.fg)} ${colorize(scope, ANSI.magenta)} :: ${currentLabel}`;
    process.stdout.write(`\r${line}${" ".repeat(8)}`);
  };

  const flush = (symbol: string, tone: LogLevel, finalLabel?: string): void => {
    const styleForTone = LOG_STYLES[tone];
    const text = finalLabel ?? currentLabel;
    if (enabled) {
      process.stdout.write("\r");
      process.stdout.write(" ".repeat(120));
      process.stdout.write("\r");
    }
    emit(tone, scope, "spinner", `${symbol} ${text}`);
  };

  if (enabled) {
    render();
    timer = setInterval(render, intervalMs);
  } else {
    emit("info", scope, "spinner", `... ${label}`);
  }

  return {
    update(nextLabel: string): void {
      currentLabel = nextLabel;
      if (enabled) render();
    },
    succeed(finalLabel?: string): void {
      if (timer) clearInterval(timer);
      timer = null;
      flush("[+]", "success", finalLabel);
    },
    fail(finalLabel?: string): void {
      if (timer) clearInterval(timer);
      timer = null;
      flush("[x]", "error", finalLabel);
    },
    stop(finalLabel?: string): void {
      if (timer) clearInterval(timer);
      timer = null;
      flush("[*]", "info", finalLabel);
    },
  };
}
