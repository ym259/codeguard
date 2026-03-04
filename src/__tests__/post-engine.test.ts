import { describe, it, expect } from "vitest";
import { analyzePost } from "../post-engine.js";
import type { PostCheck, PostCheckContext } from "../types.js";

function makeCtx(command = "npm install express"): PostCheckContext {
  return { command, cwd: "/project" };
}

function makeCheck(id: string, findings: { checkId: string; message: string }[]): PostCheck {
  return {
    id,
    name: id,
    run: () => Promise.resolve(findings),
  };
}

describe("analyzePost", () => {
  it("findings なし → response = null", async () => {
    const result = await analyzePost([makeCheck("a", [])], makeCtx());
    expect(result.response).toBeNull();
    expect(result.findings).toHaveLength(0);
  });

  it("findings あり → decision: block", async () => {
    const result = await analyzePost(
      [makeCheck("install-validation", [
        { checkId: "install-validation", message: 'Package "foo" not found on npm.' },
      ])],
      makeCtx(),
    );
    expect(result.response).not.toBeNull();
    expect(result.response!.decision).toBe("block");
    expect(result.response!.reason).toContain("foo");
  });

  it("reason にチェック ID を含む", async () => {
    const result = await analyzePost(
      [makeCheck("install-validation", [
        { checkId: "install-validation", message: "msg" },
      ])],
      makeCtx(),
    );
    expect(result.response!.reason).toContain("[install-validation]");
  });

  it("複数 findings を集約", async () => {
    const result = await analyzePost(
      [
        makeCheck("a", [{ checkId: "a", message: "m1" }]),
        makeCheck("b", [{ checkId: "b", message: "m2" }]),
      ],
      makeCtx(),
    );
    expect(result.findings).toHaveLength(2);
    expect(result.response!.reason).toContain("[a]");
    expect(result.response!.reason).toContain("[b]");
  });

  it("各チェックの実行時間を記録する", async () => {
    const result = await analyzePost(
      [makeCheck("fast", []), makeCheck("slow", [])],
      makeCtx(),
    );
    expect(result.timings).toHaveProperty("fast");
    expect(result.timings).toHaveProperty("slow");
    expect(typeof result.timings.fast).toBe("number");
  });
});
