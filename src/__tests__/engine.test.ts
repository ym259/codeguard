import { describe, it, expect } from "vitest";
import { analyze } from "../engine.js";
import type { Check, CheckContext, Finding } from "../types.js";

function makeCtx(overrides: Partial<CheckContext> = {}): CheckContext {
  return {
    filePath: "/tmp/app.ts",
    content: "const x = 1;",
    cwd: "/tmp",
    fileExtension: ".ts",
    ...overrides,
  };
}

function makeCheck(id: string, findings: Finding[]): Check {
  return {
    id,
    name: id,
    run: () => findings,
  };
}

describe("engine.analyze", () => {
  it("0 findings → allow", () => {
    const result = analyze([makeCheck("a", [])], makeCtx());
    expect(result.response.hookSpecificOutput.permissionDecision).toBe("allow");
    expect(result.response.hookSpecificOutput.permissionDecisionReason).toBeUndefined();
  });

  it("info のみ → allow", () => {
    const result = analyze(
      [makeCheck("a", [{ checkId: "a", severity: "info", message: "FYI" }])],
      makeCtx(),
    );
    expect(result.response.hookSpecificOutput.permissionDecision).toBe("allow");
  });

  it("ask finding → ask", () => {
    const result = analyze(
      [makeCheck("a", [{ checkId: "a", severity: "ask", message: "問題あり" }])],
      makeCtx(),
    );
    expect(result.response.hookSpecificOutput.permissionDecision).toBe("ask");
  });

  it("deny finding → deny", () => {
    const result = analyze(
      [makeCheck("a", [{ checkId: "a", severity: "deny", message: "危険" }])],
      makeCtx(),
    );
    expect(result.response.hookSpecificOutput.permissionDecision).toBe("deny");
  });

  it("deny が ask より優先される", () => {
    const result = analyze(
      [
        makeCheck("a", [{ checkId: "a", severity: "ask", message: "m1" }]),
        makeCheck("b", [{ checkId: "b", severity: "deny", message: "m2" }]),
      ],
      makeCtx(),
    );
    expect(result.response.hookSpecificOutput.permissionDecision).toBe("deny");
  });

  it("reason にチェック ID とメッセージを含む", () => {
    const result = analyze(
      [
        makeCheck("secrets", [
          { checkId: "secrets", severity: "ask", message: "AWS key detected", line: 5, snippet: "AKIA***" },
        ]),
      ],
      makeCtx(),
    );
    const reason = result.response.hookSpecificOutput.permissionDecisionReason!;
    expect(reason).toContain("[secrets]");
    expect(reason).toContain("AWS key detected");
    expect(reason).toContain(":5");
    expect(reason).toContain("AKIA***");
  });

  it("info findings は reason に含まれない", () => {
    const result = analyze(
      [
        makeCheck("a", [
          { checkId: "a", severity: "info", message: "info msg" },
          { checkId: "a", severity: "ask", message: "ask msg" },
        ]),
      ],
      makeCtx(),
    );
    const reason = result.response.hookSpecificOutput.permissionDecisionReason!;
    expect(reason).not.toContain("info msg");
    expect(reason).toContain("ask msg");
  });

  it("各チェックの実行時間を記録する", () => {
    const result = analyze(
      [makeCheck("fast", []), makeCheck("slow", [])],
      makeCtx(),
    );
    expect(result.timings).toHaveProperty("fast");
    expect(result.timings).toHaveProperty("slow");
    expect(typeof result.timings.fast).toBe("number");
  });

  it("複数チェックの findings を集約する", () => {
    const result = analyze(
      [
        makeCheck("a", [{ checkId: "a", severity: "ask", message: "m1" }]),
        makeCheck("b", [{ checkId: "b", severity: "ask", message: "m2" }]),
      ],
      makeCtx(),
    );
    expect(result.findings).toHaveLength(2);
    const reason = result.response.hookSpecificOutput.permissionDecisionReason!;
    expect(reason).toContain("[a]");
    expect(reason).toContain("[b]");
  });
});
