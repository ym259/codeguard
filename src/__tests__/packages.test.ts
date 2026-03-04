import { describe, it, expect, vi, beforeEach } from "vitest";
import { extractImports, HallucinatedPackageCheck } from "../checks/packages.js";
import type { CheckContext, CodeguardConfig } from "../types.js";
import { DEFAULT_CONFIG } from "../types.js";

describe("extractImports", () => {
  it("ESM import を抽出", () => {
    const imports = extractImports('import foo from "lodash";');
    expect(imports).toEqual(["lodash"]);
  });

  it("named import を抽出", () => {
    const imports = extractImports('import { get } from "lodash";');
    expect(imports).toEqual(["lodash"]);
  });

  it("require を抽出", () => {
    const imports = extractImports('const fs = require("express");');
    expect(imports).toEqual(["express"]);
  });

  it("dynamic import を抽出", () => {
    const imports = extractImports('const mod = import("chalk");');
    expect(imports).toEqual(["chalk"]);
  });

  it("相対パスを除外", () => {
    const imports = extractImports('import foo from "./local";');
    expect(imports).toEqual([]);
  });

  it("絶対パスを除外", () => {
    const imports = extractImports('import foo from "/absolute/path";');
    expect(imports).toEqual([]);
  });

  it("node: プレフィックスを除外", () => {
    const imports = extractImports('import fs from "node:fs";');
    expect(imports).toEqual([]);
  });

  it("Node 組み込みモジュールを除外", () => {
    const imports = extractImports('import path from "path";');
    expect(imports).toEqual([]);
  });

  it("スコープ付きパッケージを正規化", () => {
    const imports = extractImports('import { z } from "@types/node/fs";');
    expect(imports).toEqual(["@types/node"]);
  });

  it("サブパスを正規化", () => {
    const imports = extractImports('import get from "lodash/get";');
    expect(imports).toEqual(["lodash"]);
  });

  it("重複を排除", () => {
    const imports = extractImports(`
      import a from "lodash";
      import b from "lodash/get";
    `);
    expect(imports).toEqual(["lodash"]);
  });

  it("URL を除外", () => {
    const imports = extractImports('import foo from "https://example.com/mod.js";');
    expect(imports).toEqual([]);
  });
});

describe("HallucinatedPackageCheck", () => {
  function makeCtx(content: string, overrides: Partial<CheckContext> = {}): CheckContext {
    return {
      filePath: "/tmp/app.ts",
      content,
      cwd: "/tmp",
      fileExtension: ".ts",
      ...overrides,
    };
  }

  function makeConfig(overrides: Partial<CodeguardConfig> = {}): CodeguardConfig {
    return {
      ...DEFAULT_CONFIG,
      checks: { ...DEFAULT_CONFIG.checks, hallucinatedPackages: true },
      ...overrides,
    };
  }

  it("非 JS/TS ファイル → 空", () => {
    const check = new HallucinatedPackageCheck(makeConfig());
    const findings = check.run(
      makeCtx('import foo from "bar";', { fileExtension: ".md" }),
    );
    expect(findings).toEqual([]);
  });

  it("allowedPackages リストのパッケージ → スキップ", () => {
    const check = new HallucinatedPackageCheck(
      makeConfig({ allowedPackages: ["unknown-pkg"] }),
    );
    const findings = check.run(
      makeCtx('import foo from "unknown-pkg";'),
    );
    expect(findings).toEqual([]);
  });

  it("node_modules に存在するパッケージ → スキップ", () => {
    // vitest 自身が /tmp/node_modules には無いので存在チェックは失敗するが、
    // テストの cwd を実際のプロジェクトルートに設定
    const check = new HallucinatedPackageCheck(makeConfig());
    const cwd = process.cwd();
    const findings = check.run(
      makeCtx('import { z } from "zod";', { cwd }),
    );
    expect(findings).toEqual([]);
  });

  it("存在しないパッケージ → finding", () => {
    const check = new HallucinatedPackageCheck(makeConfig());
    const findings = check.run(
      makeCtx('import foo from "totally-fake-nonexistent-pkg-xyz";'),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe("ask");
    expect(findings[0].message).toContain("totally-fake-nonexistent-pkg-xyz");
  });

  it("複数の不明パッケージを検出", () => {
    const check = new HallucinatedPackageCheck(makeConfig());
    const findings = check.run(
      makeCtx(`
        import a from "fake-pkg-a-xyz";
        import b from "fake-pkg-b-xyz";
      `),
    );
    expect(findings).toHaveLength(2);
  });
});
