import {
  PreToolUseInputSchema,
  PostToolUseInputSchema,
} from "./types.js";
import type {
  Check,
  CheckContext,
  CodeguardConfig,
  Finding,
  PostCheck,
  PostCheckContext,
  PostFinding,
  StatsEntry,
} from "./types.js";
import { analyze } from "./engine.js";
import { analyzePost } from "./post-engine.js";
import { loadConfig } from "./config/loader.js";
import { getChecks } from "./checks/index.js";
import { getPostChecks } from "./checks/post-index.js";
import { appendEntry, truncateIfNeeded } from "./stats/store.js";
import { minimatch } from "./utils/minimatch.js";
import * as path from "node:path";

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    process.stdin.on("data", (chunk: Buffer) => chunks.push(chunk));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    process.stdin.on("error", reject);
  });
}

function shouldIgnore(filePath: string, cwd: string, patterns: string[]): boolean {
  const rel = path.relative(cwd, filePath);
  return patterns.some((pattern) => minimatch(rel, pattern));
}

function extractContent(toolInput: {
  content?: string;
  old_string?: string;
  new_string?: string;
}): string {
  // Write ツールは content、Edit ツールは new_string を使う
  if (toolInput.content != null) return toolInput.content;
  if (toolInput.new_string != null) return toolInput.new_string;
  return "";
}

export interface HookDeps {
  readStdin: () => Promise<string>;
  loadConfig: (cwd: string) => CodeguardConfig;
  getChecks: (config: CodeguardConfig) => Check[];
  getPostChecks: (config: CodeguardConfig) => PostCheck[];
  recordStats: (entry: StatsEntry) => void;
}

function defaultRecordStats(entry: StatsEntry): void {
  try {
    appendEntry(entry);
    truncateIfNeeded();
  } catch {
    // stats 書き込み失敗はサイレントに無視（フック動作を妨げない）
  }
}

export async function runHook(
  deps: HookDeps = { readStdin, loadConfig, getChecks, getPostChecks, recordStats: defaultRecordStats },
): Promise<void> {
  const raw = await deps.readStdin();
  const json = JSON.parse(raw);

  // hook_event_name でディスパッチ
  const eventName = json?.hook_event_name;

  if (eventName === "PreToolUse") {
    return handlePreToolUse(json, deps);
  }

  if (eventName === "PostToolUse") {
    return handlePostToolUse(json, deps);
  }

  process.stderr.write(`codeguard: unknown hook_event_name: ${eventName}\n`);
  process.exit(1);
}

async function handlePreToolUse(
  json: unknown,
  deps: HookDeps,
): Promise<void> {
  const parsed = PreToolUseInputSchema.safeParse(json);

  if (!parsed.success) {
    process.stderr.write(`codeguard: invalid PreToolUse input: ${parsed.error.message}\n`);
    process.exit(1);
  }

  const input = parsed.data;
  const config = deps.loadConfig(input.cwd);

  // ignore パターンチェック
  if (shouldIgnore(input.tool_input.file_path, input.cwd, config.ignore)) {
    const response = {
      hookSpecificOutput: {
        hookEventName: "PreToolUse" as const,
        permissionDecision: "allow" as const,
      },
    };
    process.stdout.write(JSON.stringify(response));
    return;
  }

  const checks = deps.getChecks(config);
  const content = extractContent(input.tool_input);

  const ctx: CheckContext = {
    filePath: input.tool_input.file_path,
    content,
    oldContent: input.tool_input.old_string,
    cwd: input.cwd,
    fileExtension: path.extname(input.tool_input.file_path),
  };

  const result = analyze(checks, ctx);

  // stats 記録
  for (const f of result.findings) {
    deps.recordStats({
      timestamp: new Date().toISOString(),
      checkId: f.checkId,
      severity: f.severity,
      decision: result.response.hookSpecificOutput.permissionDecision,
      target: input.tool_input.file_path,
    });
  }

  process.stdout.write(JSON.stringify(result.response));
}

async function handlePostToolUse(
  json: unknown,
  deps: HookDeps,
): Promise<void> {
  const parsed = PostToolUseInputSchema.safeParse(json);

  if (!parsed.success) {
    process.stderr.write(`codeguard: invalid PostToolUse input: ${parsed.error.message}\n`);
    process.exit(1);
  }

  const input = parsed.data;
  const config = deps.loadConfig(input.cwd);
  const checks = deps.getPostChecks(config);

  const ctx: PostCheckContext = {
    command: input.tool_input.command,
    cwd: input.cwd,
  };

  const result = await analyzePost(checks, ctx);

  // stats 記録
  for (const f of result.findings) {
    deps.recordStats({
      timestamp: new Date().toISOString(),
      checkId: f.checkId,
      severity: "deny",
      decision: "deny",
      target: input.tool_input.command,
    });
  }

  if (result.response) {
    process.stdout.write(JSON.stringify(result.response));
  }
  // findings なし → 何も出力しない
}

// メインエントリ — トップレベル try-catch で fail-open
async function main(): Promise<void> {
  try {
    await runHook();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`codeguard: unexpected error: ${msg}\n`);
    process.exit(1);
  }
}

main();
