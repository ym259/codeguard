import { describe, it, expect, vi, beforeEach } from "vitest";
import { cmdInit, cmdCheck, cmdDoctor, cmdUninstall, cmdStats, cmdCacheRefresh } from "../cli.js";
import type { CliDeps } from "../cli.js";
import { DEFAULT_CONFIG } from "../types.js";
import type { StatsEntry } from "../types.js";

// --- インメモリ FS ヘルパー ---

function makeDeps(overrides: Partial<CliDeps> = {}): CliDeps & { files: Map<string, string>; logs: string[] } {
  const files = new Map<string, string>();
  const logs: string[] = [];

  const deps: CliDeps & { files: Map<string, string>; logs: string[] } = {
    cwd: "/project",
    settingsPath: "/home/.claude/settings.json",
    readFile: (p) => {
      const content = files.get(p);
      if (content === undefined) throw new Error(`ENOENT: ${p}`);
      return content;
    },
    writeFile: (p, content) => { files.set(p, content); },
    exists: (p) => files.has(p),
    mkdir: vi.fn(),
    copyFile: (src, dest) => {
      const content = files.get(src);
      if (content !== undefined) files.set(dest, content);
    },
    log: (msg) => { logs.push(msg); },
    warn: (msg) => { logs.push(`[warn] ${msg}`); },
    hookCommand: "node /abs/path/to/hook.cjs",
    loadConfig: () => DEFAULT_CONFIG,
    getChecks: () => [],
    analyzeFile: (checks, ctx) => ({
      findings: [],
      response: { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow" } },
      timings: {},
    }),
    readEntries: () => [],
    summarize: (entries) => ({ total: entries.length, byCheck: {}, bySeverity: {}, byDecision: {} }),
    readCache: () => ({ version: 1 as const, packages: {} }),
    writeCacheFile: vi.fn(),
    getStaleEntries: () => [],
    checkPackagesBatch: () => Promise.resolve([]),
    files,
    logs,
    ...overrides,
  };

  return deps;
}

// --- cmdInit ---

describe("cmdInit", () => {
  it("新規 .codeguard.json を作成する", () => {
    const deps = makeDeps();
    cmdInit(deps);

    expect(deps.files.has("/project/.codeguard.json")).toBe(true);
    const config = JSON.parse(deps.files.get("/project/.codeguard.json")!);
    expect(config.version).toBe(1);
    expect(deps.logs).toContain("Created .codeguard.json");
  });

  it("既存の .codeguard.json が最新の場合はスキップ", () => {
    const deps = makeDeps();
    deps.files.set("/project/.codeguard.json", JSON.stringify(DEFAULT_CONFIG, null, 2) + "\n");
    cmdInit(deps);

    expect(deps.logs).toContain(".codeguard.json is up to date.");
  });

  it("既存の .codeguard.json に不足フィールドがある場合はマイグレーション", () => {
    const deps = makeDeps();
    const oldConfig = {
      version: 1,
      checks: {
        secrets: true,
        hallucinatedPackages: false,
        frontendBackendKeys: false,
      },
      defaultSeverity: "ask",
      ignore: [],
      allowedPackages: [],
      allowedSecretPatterns: [],
    };
    deps.files.set("/project/.codeguard.json", JSON.stringify(oldConfig));
    cmdInit(deps);

    expect(deps.logs).toContain("Updated .codeguard.json with new default fields.");
    const updated = JSON.parse(deps.files.get("/project/.codeguard.json")!);
    expect(updated.checks.installValidation).toBe(true);
    expect(updated.checks.dangerousCommands).toBe(true);
    // 既存フィールドは変更されていない
    expect(updated.checks.secrets).toBe(true);
    expect(updated.checks.hallucinatedPackages).toBe(false);
  });

  it("settings.json に PreToolUse と PostToolUse の両フックを登録する", () => {
    const deps = makeDeps();
    cmdInit(deps);

    expect(deps.files.has("/home/.claude/settings.json")).toBe(true);
    const settings = JSON.parse(deps.files.get("/home/.claude/settings.json")!);
    expect(settings.hooks.PreToolUse).toHaveLength(1);
    expect(settings.hooks.PreToolUse[0].matcher).toBe("Write|Edit");
    expect(settings.hooks.PreToolUse[0].command).toBe("node /abs/path/to/hook.cjs");
    expect(settings.hooks.PostToolUse).toHaveLength(1);
    expect(settings.hooks.PostToolUse[0].matcher).toBe("Bash");
    expect(settings.hooks.PostToolUse[0].command).toBe("node /abs/path/to/hook.cjs");
  });

  it("重複登録を防止する", () => {
    const deps = makeDeps();
    deps.files.set("/home/.claude/settings.json", JSON.stringify({
      hooks: {
        PreToolUse: [{ matcher: "Write|Edit", command: "node /old/codeguard/hook.cjs" }],
        PostToolUse: [{ matcher: "Bash", command: "node /old/codeguard/hook.cjs" }],
      },
    }));

    cmdInit(deps);

    const settings = JSON.parse(deps.files.get("/home/.claude/settings.json")!);
    expect(settings.hooks.PreToolUse).toHaveLength(1);
    expect(settings.hooks.PostToolUse).toHaveLength(1);
    expect(deps.logs).toContain("Hook already registered in settings.json");
  });

  it("既存 settings.json のバックアップを作成する", () => {
    const deps = makeDeps();
    const original = JSON.stringify({ existing: true });
    deps.files.set("/home/.claude/settings.json", original);

    cmdInit(deps);

    expect(deps.files.get("/home/.claude/settings.json.backup")).toBe(original);
  });

  it("settings.json が存在しない場合は新規作成する", () => {
    const deps = makeDeps();
    cmdInit(deps);

    expect(deps.files.has("/home/.claude/settings.json")).toBe(true);
    const settings = JSON.parse(deps.files.get("/home/.claude/settings.json")!);
    expect(settings.hooks.PreToolUse).toHaveLength(1);
    expect(settings.hooks.PostToolUse).toHaveLength(1);
  });

  it("PreToolUse のみ登録済みの場合は PostToolUse を追加する", () => {
    const deps = makeDeps();
    deps.files.set("/home/.claude/settings.json", JSON.stringify({
      hooks: {
        PreToolUse: [{ matcher: "Write|Edit", command: "node /old/codeguard/hook.cjs" }],
      },
    }));

    cmdInit(deps);

    const settings = JSON.parse(deps.files.get("/home/.claude/settings.json")!);
    expect(settings.hooks.PreToolUse).toHaveLength(1);
    expect(settings.hooks.PostToolUse).toHaveLength(1);
    expect(settings.hooks.PostToolUse[0].matcher).toBe("Bash");
  });
});

// --- cmdCheck ---

describe("cmdCheck", () => {
  it("クリーンなファイル → 'No findings.'", () => {
    const deps = makeDeps();
    deps.files.set("/project/app.ts", "const x = 1;");

    cmdCheck(["app.ts"], deps);

    expect(deps.logs).toContain("No findings.");
  });

  it("findings がある場合は件数を表示する", () => {
    const deps = makeDeps({
      analyzeFile: () => ({
        findings: [
          { checkId: "secrets", severity: "ask", message: "AWS key detected", line: 3, snippet: "AKIA..." },
        ],
        response: { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask" } },
        timings: {},
      }),
    });
    deps.files.set("/project/app.ts", "const secret = 'AKIA1234567890ABCDEF';");

    cmdCheck(["app.ts"], deps);

    expect(deps.logs.some((l) => l.includes("1 finding(s)"))).toBe(true);
    expect(deps.logs.some((l) => l.includes("AWS key detected"))).toBe(true);
  });

  it("存在しないファイルの場合は警告を出す", () => {
    const deps = makeDeps();

    cmdCheck(["nonexistent.ts"], deps);

    expect(deps.logs.some((l) => l.includes("File not found"))).toBe(true);
    expect(deps.logs).toContain("No findings.");
  });
});

// --- cmdDoctor ---

describe("cmdDoctor", () => {
  it(".codeguard.json の有無を表示する", () => {
    const deps = makeDeps();
    cmdDoctor(deps);

    expect(deps.logs.some((l) => l.includes("[warn] .codeguard.json not found"))).toBe(true);
  });

  it(".codeguard.json がある場合は設定を表示する", () => {
    const deps = makeDeps();
    deps.files.set("/project/.codeguard.json", "{}");

    cmdDoctor(deps);

    expect(deps.logs.some((l) => l.includes("[ok] .codeguard.json found"))).toBe(true);
    expect(deps.logs.some((l) => l.includes("defaultSeverity: ask"))).toBe(true);
  });

  it("PreToolUse フック登録状態を表示する", () => {
    const deps = makeDeps();
    deps.files.set("/home/.claude/settings.json", JSON.stringify({
      hooks: {
        PreToolUse: [{ matcher: "Write|Edit", command: "node /path/to/codeguard/hook.cjs" }],
      },
    }));

    cmdDoctor(deps);

    expect(deps.logs.some((l) => l.includes("[ok] PreToolUse hook registered"))).toBe(true);
    expect(deps.logs.some((l) => l.includes("[warn] PostToolUse hook NOT registered"))).toBe(true);
  });

  it("PostToolUse フック登録状態を表示する", () => {
    const deps = makeDeps();
    deps.files.set("/home/.claude/settings.json", JSON.stringify({
      hooks: {
        PreToolUse: [{ matcher: "Write|Edit", command: "node /path/to/codeguard/hook.cjs" }],
        PostToolUse: [{ matcher: "Bash", command: "node /path/to/codeguard/hook.cjs" }],
      },
    }));

    cmdDoctor(deps);

    expect(deps.logs.some((l) => l.includes("[ok] PreToolUse hook registered"))).toBe(true);
    expect(deps.logs.some((l) => l.includes("[ok] PostToolUse hook registered"))).toBe(true);
  });

  it("cold start を計測する", () => {
    const deps = makeDeps();
    cmdDoctor(deps);

    expect(deps.logs.some((l) => l.includes("[info] Cold start:"))).toBe(true);
  });
});

// --- cmdUninstall ---

describe("cmdUninstall", () => {
  it("両方の codeguard フックを削除する", () => {
    const deps = makeDeps();
    deps.files.set("/home/.claude/settings.json", JSON.stringify({
      hooks: {
        PreToolUse: [{ matcher: "Write|Edit", command: "node /path/codeguard/hook.cjs" }],
        PostToolUse: [{ matcher: "Bash", command: "node /path/codeguard/hook.cjs" }],
      },
    }));

    cmdUninstall(deps);

    const settings = JSON.parse(deps.files.get("/home/.claude/settings.json")!);
    expect(settings.hooks.PreToolUse).toHaveLength(0);
    expect(settings.hooks.PostToolUse).toHaveLength(0);
    expect(deps.logs).toContain("Codeguard hook removed from ~/.claude/settings.json");
  });

  it("他のフックは保持する", () => {
    const deps = makeDeps();
    deps.files.set("/home/.claude/settings.json", JSON.stringify({
      hooks: {
        PreToolUse: [
          { matcher: "Write|Edit", command: "node /path/codeguard/hook.cjs" },
          { matcher: "Bash", command: "node /other/hook.js" },
        ],
        PostToolUse: [
          { matcher: "Bash", command: "node /path/codeguard/hook.cjs" },
          { matcher: "Bash", command: "node /other/post-hook.js" },
        ],
      },
    }));

    cmdUninstall(deps);

    const settings = JSON.parse(deps.files.get("/home/.claude/settings.json")!);
    expect(settings.hooks.PreToolUse).toHaveLength(1);
    expect(settings.hooks.PreToolUse[0].command).toBe("node /other/hook.js");
    expect(settings.hooks.PostToolUse).toHaveLength(1);
    expect(settings.hooks.PostToolUse[0].command).toBe("node /other/post-hook.js");
  });

  it("settings.json が存在しない場合", () => {
    const deps = makeDeps();
    cmdUninstall(deps);

    expect(deps.logs).toContain("No settings.json found.");
  });

  it("codeguard フックが未登録の場合", () => {
    const deps = makeDeps();
    deps.files.set("/home/.claude/settings.json", JSON.stringify({
      hooks: {
        PreToolUse: [{ matcher: "Bash", command: "node /other/hook.js" }],
      },
    }));

    cmdUninstall(deps);

    expect(deps.logs).toContain("No codeguard hook found in settings.json");
  });
});

// --- cmdStats ---

describe("cmdStats", () => {
  it("エントリなし → 'No findings recorded.'", () => {
    const deps = makeDeps();
    cmdStats(deps);

    expect(deps.logs.some((l) => l.includes("No findings recorded."))).toBe(true);
  });

  it("エントリあり → 集計を表示する", () => {
    const entries: StatsEntry[] = [
      { timestamp: new Date().toISOString(), checkId: "secrets", severity: "ask", decision: "allow", target: "/app.ts" },
      { timestamp: new Date().toISOString(), checkId: "secrets", severity: "deny", decision: "deny", target: "/db.ts" },
    ];
    const deps = makeDeps({
      readEntries: () => entries,
      summarize: () => ({
        total: 2,
        byCheck: { secrets: 2 },
        bySeverity: { ask: 1, deny: 1 },
        byDecision: { allow: 1, deny: 1 },
      }),
    });

    cmdStats(deps);

    expect(deps.logs.some((l) => l.includes("Total: 2"))).toBe(true);
    expect(deps.logs.some((l) => l.includes("secrets"))).toBe(true);
  });
});

// --- cmdCacheRefresh ---

describe("cmdCacheRefresh", () => {
  it("stale エントリなし → 'up to date'", async () => {
    const deps = makeDeps();
    await cmdCacheRefresh(deps);

    expect(deps.logs.some((l) => l.includes("up to date"))).toBe(true);
  });

  it("stale エントリあり → レジストリ確認 + キャッシュ書き込み", async () => {
    const writeCacheFile = vi.fn();
    const deps = makeDeps({
      readCache: () => ({
        version: 1 as const,
        packages: {
          lodash: { exists: true, checkedAt: 0 },
          "fake-pkg": { exists: false, checkedAt: 0 },
        },
      }),
      getStaleEntries: () => ["lodash", "fake-pkg"],
      checkPackagesBatch: () => Promise.resolve([
        { name: "lodash", exists: true },
        { name: "fake-pkg", exists: false },
      ]),
      writeCacheFile,
    });

    await cmdCacheRefresh(deps);

    expect(writeCacheFile).toHaveBeenCalledTimes(1);
    expect(deps.logs.some((l) => l.includes("2 package(s) refreshed"))).toBe(true);
    expect(deps.logs.some((l) => l.includes("fake-pkg"))).toBe(true);
  });

  it("全パッケージが存在 → 'Not found' メッセージなし", async () => {
    const deps = makeDeps({
      getStaleEntries: () => ["express"],
      checkPackagesBatch: () => Promise.resolve([
        { name: "express", exists: true },
      ]),
    });

    await cmdCacheRefresh(deps);

    expect(deps.logs.some((l) => l.includes("Not found"))).toBe(false);
    expect(deps.logs.some((l) => l.includes("1 package(s) refreshed"))).toBe(true);
  });
});
