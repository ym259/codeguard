import { describe, it, expect, vi } from "vitest";
import { InstallValidationCheck } from "../checks/install-validation.js";
import type { PostCheckContext } from "../types.js";

function makeCtx(command: string): PostCheckContext {
  return { command, cwd: "/project" };
}

describe("InstallValidationCheck", () => {
  it("存在するパッケージ → findings なし", async () => {
    const check = new InstallValidationCheck([], {
      checkRegistry: () => Promise.resolve(true),
    });

    const findings = await check.run(makeCtx("npm install express"));
    expect(findings).toEqual([]);
  });

  it("存在しないパッケージ → finding を返す", async () => {
    const check = new InstallValidationCheck([], {
      checkRegistry: () => Promise.resolve(false),
    });

    const findings = await check.run(makeCtx("npm install nonexistent-pkg-xyz"));
    expect(findings).toHaveLength(1);
    expect(findings[0].checkId).toBe("install-validation");
    expect(findings[0].message).toContain("nonexistent-pkg-xyz");
    expect(findings[0].message).toContain("not found on npm");
  });

  it("allowedPackages に含まれるパッケージはスキップ", async () => {
    const checkRegistry = vi.fn().mockResolvedValue(false);
    const check = new InstallValidationCheck(["my-internal-pkg"], {
      checkRegistry,
    });

    const findings = await check.run(makeCtx("npm install my-internal-pkg"));
    expect(findings).toEqual([]);
    expect(checkRegistry).not.toHaveBeenCalled();
  });

  it("キャッシュヒット (true) → レジストリ問い合わせなし", async () => {
    const checkRegistry = vi.fn();
    const check = new InstallValidationCheck([], {
      lookupPackage: () => true,
      checkRegistry,
    });

    const findings = await check.run(makeCtx("npm install express"));
    expect(findings).toEqual([]);
    expect(checkRegistry).not.toHaveBeenCalled();
  });

  it("キャッシュヒット (false) → finding を返す", async () => {
    const checkRegistry = vi.fn();
    const check = new InstallValidationCheck([], {
      lookupPackage: () => false,
      checkRegistry,
    });

    const findings = await check.run(makeCtx("npm install bad-pkg"));
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toContain("bad-pkg");
    expect(checkRegistry).not.toHaveBeenCalled();
  });

  it("キャッシュミス → レジストリ問い合わせ + キャッシュ書き込み", async () => {
    const writeCache = vi.fn();
    const check = new InstallValidationCheck([], {
      lookupPackage: () => undefined,
      checkRegistry: () => Promise.resolve(true),
      writeCache,
    });

    await check.run(makeCtx("npm install express"));
    expect(writeCache).toHaveBeenCalledWith("express", true);
  });

  it("install コマンドでないものは空", async () => {
    const checkRegistry = vi.fn();
    const check = new InstallValidationCheck([], { checkRegistry });

    const findings = await check.run(makeCtx("echo hello"));
    expect(findings).toEqual([]);
    expect(checkRegistry).not.toHaveBeenCalled();
  });

  it("複数パッケージ — 一部が存在しない", async () => {
    const registry = new Map([
      ["express", true],
      ["fake-pkg-abc", false],
      ["lodash", true],
    ]);
    const check = new InstallValidationCheck([], {
      checkRegistry: (name) => Promise.resolve(registry.get(name) ?? false),
    });

    const findings = await check.run(makeCtx("npm install express fake-pkg-abc lodash"));
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toContain("fake-pkg-abc");
  });

  it("id と name プロパティ", () => {
    const check = new InstallValidationCheck([], {
      checkRegistry: () => Promise.resolve(true),
    });
    expect(check.id).toBe("install-validation");
    expect(check.name).toBe("Install Validation");
  });
});
