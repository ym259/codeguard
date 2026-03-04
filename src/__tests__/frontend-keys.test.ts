import { describe, it, expect } from "vitest";
import { FrontendBackendKeyCheck } from "../checks/frontend-keys.js";
import type { CheckContext } from "../types.js";

function makeCtx(
  content: string,
  filePath: string = "/app/components/Auth.tsx",
): CheckContext {
  return {
    filePath,
    content,
    cwd: "/app",
    fileExtension: filePath.split(".").pop()!.startsWith(".")
      ? filePath.split(".").pop()!
      : "." + filePath.split(".").pop()!,
  };
}

const check = new FrontendBackendKeyCheck();

describe("FrontendBackendKeyCheck", () => {
  it("バックエンドファイル → 検出なし", () => {
    const findings = check.run(
      makeCtx('const key = "sk_live_abc123def456ghi789jklmno";', "/app/server/api.ts"),
    );
    expect(findings).toEqual([]);
  });

  it("フロントエンドでの Stripe Secret Key → 検出", () => {
    const findings = check.run(
      makeCtx('const stripe = "sk_live_abc123def456ghi789jklmno";'),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toContain("Stripe Secret Key");
  });

  it("フロントエンドでの DB 接続文字列参照 → 検出", () => {
    const findings = check.run(
      makeCtx('const db = "DATABASE_URL = postgres://...";'),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toContain("Database connection string");
  });

  it("フロントエンドでのサーバー専用 env 参照 → 検出", () => {
    const findings = check.run(
      makeCtx('const secret = process.env.SECRET_KEY;'),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toContain("Server-only environment variable");
  });

  it("NEXT_PUBLIC_ プレフィックス → 安全", () => {
    const findings = check.run(
      makeCtx('const url = process.env.NEXT_PUBLIC_API_URL;'),
    );
    expect(findings).toEqual([]);
  });

  it("REACT_APP_ プレフィックス → 安全", () => {
    const findings = check.run(
      makeCtx('const url = process.env.REACT_APP_API_URL;'),
    );
    expect(findings).toEqual([]);
  });

  it("VITE_ プレフィックス → 安全", () => {
    const findings = check.run(
      makeCtx('const url = process.env.VITE_API_URL;'),
    );
    expect(findings).toEqual([]);
  });

  it("pages/ ディレクトリの .tsx ファイル → フロントエンドとして検出", () => {
    const findings = check.run(
      makeCtx(
        'const key = "sk_test_abc123def456ghi789jklmno";',
        "/app/pages/index.tsx",
      ),
    );
    expect(findings).toHaveLength(1);
  });

  it("Private key in frontend → 検出", () => {
    const findings = check.run(
      makeCtx('const pem = "-----BEGIN RSA PRIVATE KEY-----";'),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toContain("Private key");
  });

  it("行番号を正しく報告", () => {
    const findings = check.run(
      makeCtx('const x = 1;\nconst y = 2;\nconst db = process.env.DATABASE_URL;'),
    );
    expect(findings[0].line).toBe(3);
  });
});
