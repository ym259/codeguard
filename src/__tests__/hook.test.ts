import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Check, CodeguardConfig, PostCheck } from "../types.js";
import { DEFAULT_CONFIG } from "../types.js";
import type { HookDeps } from "../hook.js";

// runHook は process.stdout/stderr/exit を使うのでモック化して直接テスト

// process.exit をモック
const mockExit = vi.spyOn(process, "exit").mockImplementation((() => {
  throw new Error("process.exit called");
}) as never);
const mockStdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
const mockStderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

// runHook を動的 import
let runHook: typeof import("../hook.js").runHook;

beforeEach(async () => {
  vi.clearAllMocks();
  const mod = await import("../hook.js");
  runHook = mod.runHook;
});

function preToolUseInput(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    session_id: "test-session",
    cwd: "/tmp",
    hook_event_name: "PreToolUse",
    tool_name: "Write",
    tool_input: {
      file_path: "/tmp/app.ts",
      content: "const x = 1;",
    },
    ...overrides,
  });
}

function postToolUseInput(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    session_id: "test-session",
    cwd: "/tmp",
    hook_event_name: "PostToolUse",
    tool_name: "Bash",
    tool_input: {
      command: "npm install express",
    },
    ...overrides,
  });
}

const mockRecordStats = vi.fn();

function makeDeps(
  stdinData: string,
  config: CodeguardConfig = DEFAULT_CONFIG,
  checks: Check[] = [],
  postChecks: PostCheck[] = [],
): HookDeps {
  return {
    readStdin: () => Promise.resolve(stdinData),
    loadConfig: () => config,
    getChecks: () => checks,
    getPostChecks: () => postChecks,
    recordStats: mockRecordStats,
  };
}

// --- PreToolUse ---

describe("runHook — PreToolUse", () => {
  it("正常入力 — findings なし → allow", async () => {
    await runHook(makeDeps(preToolUseInput()));

    expect(mockStdout).toHaveBeenCalledTimes(1);
    const output = JSON.parse(mockStdout.mock.calls[0][0] as string);
    expect(output.hookSpecificOutput.permissionDecision).toBe("allow");
  });

  it("不正な JSON → exit 1 (fail-open)", async () => {
    await expect(
      runHook(makeDeps("not valid json")),
    ).rejects.toThrow();
  });

  it("不正なスキーマ → exit 1 (fail-open)", async () => {
    const invalid = JSON.stringify({
      session_id: "s",
      cwd: "/tmp",
      hook_event_name: "PreToolUse",
      tool_name: "Unknown",
    });

    await expect(
      runHook(makeDeps(invalid)),
    ).rejects.toThrow();
  });

  it("ignore パターンにマッチするファイル → allow", async () => {
    const config = {
      ...DEFAULT_CONFIG,
      ignore: ["**/*.test.ts"],
    };
    const input = preToolUseInput({
      tool_input: {
        file_path: "/tmp/foo.test.ts",
        content: "const secret = 'AKIA1234567890ABCDEF';",
      },
    });

    await runHook(makeDeps(input, config));

    const output = JSON.parse(mockStdout.mock.calls[0][0] as string);
    expect(output.hookSpecificOutput.permissionDecision).toBe("allow");
  });

  it("チェックが findings を返す → ask", async () => {
    const check: Check = {
      id: "test-check",
      name: "Test",
      run: () => [{ checkId: "test-check", severity: "ask", message: "found something" }],
    };

    await runHook(makeDeps(preToolUseInput(), DEFAULT_CONFIG, [check]));

    const output = JSON.parse(mockStdout.mock.calls[0][0] as string);
    expect(output.hookSpecificOutput.permissionDecision).toBe("ask");
    expect(output.hookSpecificOutput.permissionDecisionReason).toContain("found something");
  });

  it("Edit ツール — new_string からコンテンツを抽出", async () => {
    const capturedCtx: { content?: string } = {};
    const check: Check = {
      id: "spy",
      name: "Spy",
      run: (ctx) => {
        capturedCtx.content = ctx.content;
        return [];
      },
    };

    const input = preToolUseInput({
      tool_name: "Edit",
      tool_input: {
        file_path: "/tmp/app.ts",
        old_string: "old code",
        new_string: "new code with secret",
      },
    });

    await runHook(makeDeps(input, DEFAULT_CONFIG, [check]));
    expect(capturedCtx.content).toBe("new code with secret");
  });

  it("チェックが deny → deny", async () => {
    const check: Check = {
      id: "deny-check",
      name: "Deny",
      run: () => [{ checkId: "deny-check", severity: "deny", message: "blocked" }],
    };

    await runHook(makeDeps(preToolUseInput(), DEFAULT_CONFIG, [check]));

    const output = JSON.parse(mockStdout.mock.calls[0][0] as string);
    expect(output.hookSpecificOutput.permissionDecision).toBe("deny");
  });

  it("空コンテンツの Write → 正常処理", async () => {
    const input = preToolUseInput({
      tool_input: { file_path: "/tmp/app.ts" },
    });

    await runHook(makeDeps(input));

    const output = JSON.parse(mockStdout.mock.calls[0][0] as string);
    expect(output.hookSpecificOutput.permissionDecision).toBe("allow");
  });

  it("出力は有効な HookResponse JSON", async () => {
    await runHook(makeDeps(preToolUseInput()));

    const output = JSON.parse(mockStdout.mock.calls[0][0] as string);
    expect(output).toHaveProperty("hookSpecificOutput");
    expect(output.hookSpecificOutput).toHaveProperty("hookEventName", "PreToolUse");
    expect(["allow", "deny", "ask"]).toContain(
      output.hookSpecificOutput.permissionDecision,
    );
  });

  it("findings がある場合 stats を記録する", async () => {
    const check: Check = {
      id: "secrets",
      name: "Secrets",
      run: () => [
        { checkId: "secrets", severity: "ask", message: "key found" },
        { checkId: "secrets", severity: "ask", message: "another key" },
      ],
    };

    await runHook(makeDeps(preToolUseInput(), DEFAULT_CONFIG, [check]));

    expect(mockRecordStats).toHaveBeenCalledTimes(2);
    expect(mockRecordStats.mock.calls[0][0]).toMatchObject({
      checkId: "secrets",
      severity: "ask",
      decision: "ask",
      target: "/tmp/app.ts",
    });
  });

  it("findings なしの場合 stats を記録しない", async () => {
    await runHook(makeDeps(preToolUseInput()));
    expect(mockRecordStats).not.toHaveBeenCalled();
  });
});

// --- PostToolUse ---

describe("runHook — PostToolUse", () => {
  it("findings なし → 何も出力しない", async () => {
    const postCheck: PostCheck = {
      id: "test",
      name: "Test",
      run: () => Promise.resolve([]),
    };

    await runHook(makeDeps(postToolUseInput(), DEFAULT_CONFIG, [], [postCheck]));

    expect(mockStdout).not.toHaveBeenCalled();
  });

  it("findings あり → decision: block を出力", async () => {
    const postCheck: PostCheck = {
      id: "install-validation",
      name: "Install Validation",
      run: () => Promise.resolve([{
        checkId: "install-validation",
        message: 'Package "foo" not found on npm.',
      }]),
    };

    await runHook(makeDeps(postToolUseInput(), DEFAULT_CONFIG, [], [postCheck]));

    expect(mockStdout).toHaveBeenCalledTimes(1);
    const output = JSON.parse(mockStdout.mock.calls[0][0] as string);
    expect(output.decision).toBe("block");
    expect(output.reason).toContain("foo");
  });

  it("不正な PostToolUse スキーマ → exit 1", async () => {
    const invalid = JSON.stringify({
      session_id: "s",
      cwd: "/tmp",
      hook_event_name: "PostToolUse",
      tool_name: "Write", // Bash でないと不正
      tool_input: { command: "npm install foo" },
    });

    await expect(
      runHook(makeDeps(invalid)),
    ).rejects.toThrow();
  });

  it("PostToolUse — tool_response は optional", async () => {
    const input = postToolUseInput({
      tool_response: { stdout: "added 1 package" },
    });

    await runHook(makeDeps(input));

    // エラーなく処理が完了する
    expect(mockStderr).not.toHaveBeenCalled();
  });

  it("PostToolUse — コマンドを PostCheck に渡す", async () => {
    let capturedCommand = "";
    const postCheck: PostCheck = {
      id: "spy",
      name: "Spy",
      run: (ctx) => {
        capturedCommand = ctx.command;
        return Promise.resolve([]);
      },
    };

    const input = postToolUseInput({
      tool_input: { command: "pnpm add zod" },
    });

    await runHook(makeDeps(input, DEFAULT_CONFIG, [], [postCheck]));
    expect(capturedCommand).toBe("pnpm add zod");
  });

  it("PostToolUse — findings がある場合 stats を記録する", async () => {
    const postCheck: PostCheck = {
      id: "install-validation",
      name: "Install Validation",
      run: () => Promise.resolve([{
        checkId: "install-validation",
        message: 'Package "foo" not found on npm.',
      }]),
    };

    await runHook(makeDeps(postToolUseInput(), DEFAULT_CONFIG, [], [postCheck]));

    expect(mockRecordStats).toHaveBeenCalledTimes(1);
    expect(mockRecordStats.mock.calls[0][0]).toMatchObject({
      checkId: "install-validation",
      severity: "deny",
      decision: "deny",
      target: "npm install express",
    });
  });

  it("PostToolUse — findings なしの場合 stats を記録しない", async () => {
    const postCheck: PostCheck = {
      id: "test",
      name: "Test",
      run: () => Promise.resolve([]),
    };

    await runHook(makeDeps(postToolUseInput(), DEFAULT_CONFIG, [], [postCheck]));
    expect(mockRecordStats).not.toHaveBeenCalled();
  });
});

// --- Unknown event ---

describe("runHook — unknown event", () => {
  it("未知の hook_event_name → exit 1", async () => {
    const input = JSON.stringify({
      session_id: "s",
      cwd: "/tmp",
      hook_event_name: "UnknownEvent",
      tool_name: "Write",
      tool_input: {},
    });

    await expect(
      runHook(makeDeps(input)),
    ).rejects.toThrow();

    expect(mockStderr).toHaveBeenCalled();
    const errMsg = mockStderr.mock.calls[0][0] as string;
    expect(errMsg).toContain("unknown hook_event_name");
  });
});
