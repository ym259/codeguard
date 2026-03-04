import { describe, it, expect } from "vitest";
import { extractInstallPackages } from "../checks/install-parser.js";

describe("extractInstallPackages", () => {
  // --- npm ---
  it("npm install <pkg>", () => {
    const result = extractInstallPackages("npm install express");
    expect(result).toEqual([{ packageName: "express", manager: "npm" }]);
  });

  it("npm i <pkg> — 短縮形", () => {
    const result = extractInstallPackages("npm i lodash");
    expect(result).toEqual([{ packageName: "lodash", manager: "npm" }]);
  });

  it("npm add <pkg>", () => {
    const result = extractInstallPackages("npm add chalk");
    expect(result).toEqual([{ packageName: "chalk", manager: "npm" }]);
  });

  it("npm install 複数パッケージ", () => {
    const result = extractInstallPackages("npm install express lodash chalk");
    expect(result).toHaveLength(3);
    expect(result.map((r) => r.packageName)).toEqual(["express", "lodash", "chalk"]);
  });

  it("npm install --save-dev <pkg> — フラグをスキップ", () => {
    const result = extractInstallPackages("npm install --save-dev typescript");
    expect(result).toEqual([{ packageName: "typescript", manager: "npm" }]);
  });

  it("npm install -D <pkg> — 短縮フラグ", () => {
    const result = extractInstallPackages("npm install -D vitest");
    expect(result).toEqual([{ packageName: "vitest", manager: "npm" }]);
  });

  it("npm install <pkg>@version — バージョンを除去", () => {
    const result = extractInstallPackages("npm install express@4.18.0");
    expect(result).toEqual([{ packageName: "express", manager: "npm" }]);
  });

  it("npm install @scope/pkg@version — スコープ付き", () => {
    const result = extractInstallPackages("npm install @types/node@20");
    expect(result).toEqual([{ packageName: "@types/node", manager: "npm" }]);
  });

  it("npm install @scope/pkg — バージョンなしスコープ", () => {
    const result = extractInstallPackages("npm install @anthropic-ai/sdk");
    expect(result).toEqual([{ packageName: "@anthropic-ai/sdk", manager: "npm" }]);
  });

  it("引数なし npm install → 空（lockfile install）", () => {
    const result = extractInstallPackages("npm install");
    expect(result).toEqual([]);
  });

  it("npm ci → 無視", () => {
    const result = extractInstallPackages("npm ci");
    expect(result).toEqual([]);
  });

  it("npm uninstall → 無視", () => {
    const result = extractInstallPackages("npm uninstall express");
    expect(result).toEqual([]);
  });

  it("npx → 無視", () => {
    const result = extractInstallPackages("npx create-next-app");
    expect(result).toEqual([]);
  });

  // --- pnpm ---
  it("pnpm add <pkg>", () => {
    const result = extractInstallPackages("pnpm add zod");
    expect(result).toEqual([{ packageName: "zod", manager: "pnpm" }]);
  });

  it("pnpm install <pkg>", () => {
    const result = extractInstallPackages("pnpm install zod");
    expect(result).toEqual([{ packageName: "zod", manager: "pnpm" }]);
  });

  it("pnpm i <pkg>", () => {
    const result = extractInstallPackages("pnpm i zod");
    expect(result).toEqual([{ packageName: "zod", manager: "pnpm" }]);
  });

  // --- yarn ---
  it("yarn add <pkg>", () => {
    const result = extractInstallPackages("yarn add react");
    expect(result).toEqual([{ packageName: "react", manager: "yarn" }]);
  });

  // --- bun ---
  it("bun add <pkg>", () => {
    const result = extractInstallPackages("bun add elysia");
    expect(result).toEqual([{ packageName: "elysia", manager: "bun" }]);
  });

  it("bun install <pkg>", () => {
    const result = extractInstallPackages("bun install hono");
    expect(result).toEqual([{ packageName: "hono", manager: "bun" }]);
  });

  // --- 複合コマンド ---
  it("&& で連結されたコマンド", () => {
    const result = extractInstallPackages("npm install express && npm install lodash");
    expect(result).toHaveLength(2);
    expect(result.map((r) => r.packageName)).toEqual(["express", "lodash"]);
  });

  it("; で連結されたコマンド", () => {
    const result = extractInstallPackages("npm install express ; yarn add react");
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ packageName: "express", manager: "npm" });
    expect(result[1]).toEqual({ packageName: "react", manager: "yarn" });
  });

  it("|| で連結されたコマンド", () => {
    const result = extractInstallPackages("npm install foo || npm install bar");
    expect(result).toHaveLength(2);
  });

  // --- 非 install コマンド ---
  it("関係ないコマンド → 空", () => {
    const result = extractInstallPackages("echo hello && ls -la");
    expect(result).toEqual([]);
  });

  it("空文字列 → 空", () => {
    const result = extractInstallPackages("");
    expect(result).toEqual([]);
  });
});
