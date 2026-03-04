import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_CONFIG } from "./types.js";
import type { CodeguardConfig, Check, StatsEntry } from "./types.js";
import { loadConfig } from "./config/loader.js";
import { getChecks } from "./checks/index.js";
import { analyze } from "./engine.js";
import type { CheckContext } from "./types.js";
import { readEntries, summarize } from "./stats/store.js";
import type { StatsSummary } from "./stats/store.js";
import {
  readCache,
  writeCache,
  getStaleEntries,
  updatePackage,
} from "./cache/package-cache.js";
import type { PackageCacheFile } from "./cache/package-cache.js";
import { checkPackagesBatch } from "./cache/registry-client.js";
import type { RegistryCheckResult } from "./cache/registry-client.js";

// --- DI 型定義 ---

export interface CliDeps {
  cwd: string;
  settingsPath: string;
  readFile: (p: string) => string;
  writeFile: (p: string, content: string) => void;
  exists: (p: string) => boolean;
  mkdir: (p: string) => void;
  copyFile: (src: string, dest: string) => void;
  log: (msg: string) => void;
  warn: (msg: string) => void;
  hookCommand: string;
  loadConfig: (cwd: string) => CodeguardConfig;
  getChecks: (config: CodeguardConfig) => Check[];
  analyzeFile: typeof analyze;
  readEntries: (filePath: string, since?: Date) => StatsEntry[];
  summarize: (entries: StatsEntry[]) => StatsSummary;
  readCache: () => PackageCacheFile;
  writeCacheFile: (cache: PackageCacheFile) => void;
  getStaleEntries: (cache: PackageCacheFile) => string[];
  checkPackagesBatch: (names: string[]) => Promise<RegistryCheckResult[]>;
}

function resolveHookPath(): string {
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  return path.join(thisDir, "hook.cjs");
}

function defaultDeps(): CliDeps {
  return {
    cwd: process.cwd(),
    settingsPath: path.join(os.homedir(), ".claude", "settings.json"),
    readFile: (p) => fs.readFileSync(p, "utf-8"),
    writeFile: (p, content) => fs.writeFileSync(p, content),
    exists: (p) => fs.existsSync(p),
    mkdir: (p) => fs.mkdirSync(p, { recursive: true }),
    copyFile: (src, dest) => fs.copyFileSync(src, dest),
    log: (msg) => console.log(msg),
    warn: (msg) => console.error(msg),
    hookCommand: `node ${resolveHookPath()}`,
    loadConfig,
    getChecks,
    analyzeFile: analyze,
    readEntries,
    summarize,
    readCache,
    writeCacheFile: writeCache,
    getStaleEntries,
    checkPackagesBatch,
  };
}

// --- コマンドハンドラ ---

export function cmdInit(deps: CliDeps): void {
  const configPath = path.join(deps.cwd, ".codeguard.json");

  // .codeguard.json 生成・マイグレーション
  if (deps.exists(configPath)) {
    const migrated = migrateConfig(deps.readFile(configPath));
    if (migrated) {
      deps.writeFile(configPath, migrated);
      deps.log("Updated .codeguard.json with new default fields.");
    } else {
      deps.log(".codeguard.json is up to date.");
    }
  } else {
    deps.writeFile(configPath, JSON.stringify(DEFAULT_CONFIG, null, 2) + "\n");
    deps.log("Created .codeguard.json");
  }

  // ~/.claude/settings.json にフック登録
  registerHook(deps);
  deps.log("codeguard initialized successfully.");
}

/**
 * 既存の .codeguard.json に不足しているデフォルトフィールドを補完する。
 * 変更があった場合は新しい JSON 文字列を返し、不要な場合は null を返す。
 */
function migrateConfig(rawJson: string): string | null {
  try {
    const existing = JSON.parse(rawJson) as Record<string, unknown>;
    const checks = (existing.checks ?? {}) as Record<string, unknown>;
    const defaultChecks = DEFAULT_CONFIG.checks as Record<string, boolean>;

    let changed = false;
    for (const [key, value] of Object.entries(defaultChecks)) {
      if (!(key in checks)) {
        checks[key] = value;
        changed = true;
      }
    }

    if (!changed) return null;

    existing.checks = checks;
    return JSON.stringify(existing, null, 2) + "\n";
  } catch {
    return null;
  }
}

function isCodeguardHook(h: Record<string, unknown>): boolean {
  return typeof h.command === "string" && h.command.includes("codeguard");
}

function registerHook(deps: CliDeps): void {
  const dir = path.dirname(deps.settingsPath);
  if (!deps.exists(dir)) {
    deps.mkdir(dir);
  }

  let settings: Record<string, unknown> = {};
  if (deps.exists(deps.settingsPath)) {
    // バックアップ作成
    const backup = deps.settingsPath + ".backup";
    deps.copyFile(deps.settingsPath, backup);
    deps.log(`Backup created: ${backup}`);

    settings = JSON.parse(deps.readFile(deps.settingsPath));
  }

  const hooks = (settings.hooks ?? {}) as Record<string, unknown>;
  let changed = false;

  // PreToolUse 登録
  const preToolUse = (hooks.PreToolUse ?? []) as Array<Record<string, unknown>>;
  if (!preToolUse.some(isCodeguardHook)) {
    preToolUse.push({ matcher: "Write|Edit", command: deps.hookCommand });
    hooks.PreToolUse = preToolUse;
    changed = true;
  }

  // PostToolUse 登録
  const postToolUse = (hooks.PostToolUse ?? []) as Array<Record<string, unknown>>;
  if (!postToolUse.some(isCodeguardHook)) {
    postToolUse.push({ matcher: "Bash", command: deps.hookCommand });
    hooks.PostToolUse = postToolUse;
    changed = true;
  }

  if (!changed) {
    deps.log("Hook already registered in settings.json");
    return;
  }

  settings.hooks = hooks;
  deps.writeFile(deps.settingsPath, JSON.stringify(settings, null, 2) + "\n");
  deps.log("Hook registered in ~/.claude/settings.json");
}

export function cmdUninstall(deps: CliDeps): void {
  if (!deps.exists(deps.settingsPath)) {
    deps.log("No settings.json found.");
    return;
  }

  const settings = JSON.parse(deps.readFile(deps.settingsPath));
  const hooks = (settings.hooks ?? {}) as Record<string, unknown>;
  let removed = false;

  // PreToolUse から削除
  const preToolUse = (hooks.PreToolUse ?? []) as Array<Record<string, unknown>>;
  const filteredPre = preToolUse.filter((h) => !isCodeguardHook(h));
  if (filteredPre.length < preToolUse.length) {
    hooks.PreToolUse = filteredPre;
    removed = true;
  }

  // PostToolUse から削除
  const postToolUse = (hooks.PostToolUse ?? []) as Array<Record<string, unknown>>;
  const filteredPost = postToolUse.filter((h) => !isCodeguardHook(h));
  if (filteredPost.length < postToolUse.length) {
    hooks.PostToolUse = filteredPost;
    removed = true;
  }

  if (!removed) {
    deps.log("No codeguard hook found in settings.json");
    return;
  }

  settings.hooks = hooks;
  deps.writeFile(deps.settingsPath, JSON.stringify(settings, null, 2) + "\n");
  deps.log("Codeguard hook removed from ~/.claude/settings.json");
}

export function cmdCheck(files: string[], deps: CliDeps): void {
  const config = deps.loadConfig(deps.cwd);
  const checks = deps.getChecks(config);

  let totalFindings = 0;

  for (const file of files) {
    const filePath = path.resolve(deps.cwd, file);
    if (!deps.exists(filePath)) {
      deps.warn(`File not found: ${filePath}`);
      continue;
    }

    const content = deps.readFile(filePath);
    const ctx: CheckContext = {
      filePath,
      content,
      cwd: deps.cwd,
      fileExtension: path.extname(filePath),
    };

    const result = deps.analyzeFile(checks, ctx);

    if (result.findings.length > 0) {
      deps.log(`\n${file}:`);
      for (const f of result.findings) {
        const loc = f.line != null ? `:${f.line}` : "";
        const snip = f.snippet ? ` — ${f.snippet}` : "";
        deps.log(`  [${f.severity}] ${f.message}${loc}${snip}`);
      }
      totalFindings += result.findings.length;
    }
  }

  if (totalFindings === 0) {
    deps.log("No findings.");
  } else {
    deps.log(`\n${totalFindings} finding(s) in ${files.length} file(s).`);
  }
}

export function cmdDoctor(deps: CliDeps): void {
  // 1. 設定チェック
  const configPath = path.join(deps.cwd, ".codeguard.json");
  if (deps.exists(configPath)) {
    deps.log("[ok] .codeguard.json found");
    const config = deps.loadConfig(deps.cwd);
    deps.log(`     defaultSeverity: ${config.defaultSeverity}`);
    deps.log(`     checks: secrets=${config.checks.secrets}, packages=${config.checks.hallucinatedPackages}, frontend-keys=${config.checks.frontendBackendKeys}, install-validation=${config.checks.installValidation}, dangerous-commands=${config.checks.dangerousCommands}`);
  } else {
    deps.log("[warn] .codeguard.json not found (using defaults)");
  }

  // 2. フック登録チェック
  if (deps.exists(deps.settingsPath)) {
    const settings = JSON.parse(deps.readFile(deps.settingsPath));
    const hooks = (settings.hooks ?? {}) as Record<string, unknown>;

    const preToolUse = (hooks.PreToolUse ?? []) as Array<Record<string, unknown>>;
    const preRegistered = preToolUse.some(isCodeguardHook);

    const postToolUse = (hooks.PostToolUse ?? []) as Array<Record<string, unknown>>;
    const postRegistered = postToolUse.some(isCodeguardHook);

    if (preRegistered) {
      deps.log("[ok] PreToolUse hook registered");
    } else {
      deps.log("[warn] PreToolUse hook NOT registered. Run 'codeguard init' to register.");
    }

    if (postRegistered) {
      deps.log("[ok] PostToolUse hook registered");
    } else {
      deps.log("[warn] PostToolUse hook NOT registered. Run 'codeguard init' to register.");
    }
  } else {
    deps.log("[warn] ~/.claude/settings.json not found");
  }

  // 3. cold start 計測
  const start = performance.now();
  const config = deps.loadConfig(deps.cwd);
  deps.getChecks(config);
  const elapsed = performance.now() - start;
  deps.log(`[info] Cold start: ${elapsed.toFixed(1)}ms`);
}

export function cmdStats(deps: CliDeps): void {
  const statsFile = path.join(
    path.dirname(path.dirname(deps.settingsPath)), // ~/.claude → ~
    ".codeguard",
    "stats.jsonl",
  );

  // 過去 7 日
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const entries7d = deps.readEntries(statsFile, sevenDaysAgo);

  // 過去 30 日
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const entries30d = deps.readEntries(statsFile, thirtyDaysAgo);

  deps.log("=== Past 7 days ===");
  printSummary(entries7d, deps);

  deps.log("\n=== Past 30 days ===");
  printSummary(entries30d, deps);
}

function printSummary(entries: StatsEntry[], deps: CliDeps): void {
  if (entries.length === 0) {
    deps.log("  No findings recorded.");
    return;
  }
  const s = deps.summarize(entries);
  deps.log(`  Total: ${s.total}`);
  deps.log(`  By check: ${JSON.stringify(s.byCheck)}`);
  deps.log(`  By severity: ${JSON.stringify(s.bySeverity)}`);
  deps.log(`  By decision: ${JSON.stringify(s.byDecision)}`);
}

export async function cmdCacheRefresh(deps: CliDeps): Promise<void> {
  const cache = deps.readCache();
  const stale = deps.getStaleEntries(cache);

  if (stale.length === 0) {
    deps.log("Package cache is up to date. No stale entries.");
    return;
  }

  deps.log(`Refreshing ${stale.length} stale package(s)...`);
  const results = await deps.checkPackagesBatch(stale);

  let updated = cache;
  for (const result of results) {
    updated = updatePackage(updated, result.name, result.exists);
  }

  deps.writeCacheFile(updated);

  const notFound = results.filter((r) => !r.exists).map((r) => r.name);
  deps.log(`Done. ${results.length} package(s) refreshed.`);
  if (notFound.length > 0) {
    deps.log(`Not found on npm: ${notFound.join(", ")}`);
  }
}

// --- メイン ---

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];
  const deps = defaultDeps();

  switch (command) {
    case "init":
      cmdInit(deps);
      break;
    case "check":
      cmdCheck(args.slice(1), deps);
      break;
    case "doctor":
      cmdDoctor(deps);
      break;
    case "uninstall":
      cmdUninstall(deps);
      break;
    case "stats":
      cmdStats(deps);
      break;
    case "cache":
      if (args[1] === "refresh") {
        await cmdCacheRefresh(deps);
      } else {
        printUsage();
      }
      break;
    default:
      printUsage();
  }
}

function printUsage(): void {
  console.log(`codeguard — Claude Code security hook

Usage:
  codeguard init              Initialize config and register hook
  codeguard check <files...>  Scan files for security issues
  codeguard doctor            Validate setup and measure performance
  codeguard uninstall         Remove hook from Claude settings
  codeguard stats             Show detection statistics
  codeguard cache refresh     Refresh stale entries in package cache`);
}

main();
