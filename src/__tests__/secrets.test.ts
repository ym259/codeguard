import { describe, it, expect } from "vitest";
import { SecretCheck } from "../checks/secrets.js";
import type { CheckContext, CodeguardConfig } from "../types.js";
import { DEFAULT_CONFIG } from "../types.js";

function makeCtx(content: string, overrides: Partial<CheckContext> = {}): CheckContext {
  return {
    filePath: "/tmp/app.ts",
    content,
    cwd: "/tmp",
    fileExtension: ".ts",
    ...overrides,
  };
}

function makeCheck(config: Partial<CodeguardConfig> = {}): SecretCheck {
  return new SecretCheck({ ...DEFAULT_CONFIG, ...config });
}

describe("SecretCheck", () => {
  describe("AWS", () => {
    it("AWS Access Key ID を検出", () => {
      const findings = makeCheck().run(
        makeCtx('const key = "AKIAIOSFODNN7EXAMPLE";'),
      );
      expect(findings).toHaveLength(1);
      expect(findings[0].checkId).toBe("secrets");
      expect(findings[0].message).toContain("AWS Access Key");
    });

    it("AWS Secret Key を検出", () => {
      const findings = makeCheck().run(
        makeCtx('aws_secret_access_key = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"'),
      );
      expect(findings).toHaveLength(1);
      expect(findings[0].message).toContain("AWS Secret");
    });

    it("部分一致の AKIA を誤検出しない", () => {
      const findings = makeCheck().run(makeCtx("AKIA_too_short"));
      expect(findings).toHaveLength(0);
    });
  });

  describe("GitHub", () => {
    it("GitHub PAT (ghp_) を検出", () => {
      const findings = makeCheck().run(
        makeCtx('const token = "ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij";'),
      );
      expect(findings).toHaveLength(1);
      expect(findings[0].message).toContain("GitHub Personal Access Token");
    });

    it("GitHub OAuth (gho_) を検出", () => {
      const findings = makeCheck().run(
        makeCtx('const token = "gho_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij";'),
      );
      expect(findings).toHaveLength(1);
    });

    it("GitHub Fine-Grained PAT を検出", () => {
      const findings = makeCheck().run(
        makeCtx('const token = "github_pat_1234567890ABCDEFGHIJkl_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ01234567890";'),
      );
      expect(findings).toHaveLength(1);
    });

    it("ghp_ の後に文字数不足 → 検出しない", () => {
      const findings = makeCheck().run(makeCtx('"ghp_short"'));
      expect(findings).toHaveLength(0);
    });
  });

  describe("Stripe", () => {
    it("Stripe Secret Key を検出", () => {
      const findings = makeCheck().run(
        makeCtx('const stripe = "sk_live_1234567890abcdefghijklmn";'),
      );
      expect(findings).toHaveLength(1);
      expect(findings[0].message).toContain("Stripe Secret Key");
    });

    it("Stripe テストキー (sk_test_) は検出しない", () => {
      const findings = makeCheck().run(
        makeCtx('const stripe = "sk_test_1234567890abcdefghijklmn";'),
      );
      expect(findings).toHaveLength(0);
    });
  });

  describe("Private Key", () => {
    it("RSA 秘密鍵ヘッダを検出", () => {
      const findings = makeCheck().run(
        makeCtx("-----BEGIN RSA PRIVATE KEY-----"),
      );
      expect(findings).toHaveLength(1);
      expect(findings[0].message).toContain("Private key");
    });

    it("EC 秘密鍵ヘッダを検出", () => {
      const findings = makeCheck().run(
        makeCtx("-----BEGIN EC PRIVATE KEY-----"),
      );
      expect(findings).toHaveLength(1);
    });

    it("公開鍵は検出しない", () => {
      const findings = makeCheck().run(
        makeCtx("-----BEGIN PUBLIC KEY-----"),
      );
      expect(findings).toHaveLength(0);
    });
  });

  describe("Google / Firebase", () => {
    it("Google API Key を検出", () => {
      const findings = makeCheck().run(
        makeCtx('const key = "AIzaSyA1234567890abcdefghijklmnopqrstuv";'),
      );
      expect(findings).toHaveLength(1);
    });

    it("Firebase Service Account JSON を検出", () => {
      const findings = makeCheck().run(
        makeCtx('"type": "service_account"'),
      );
      expect(findings).toHaveLength(1);
    });
  });

  describe("Slack", () => {
    it("Slack Bot Token を検出", () => {
      const findings = makeCheck().run(
        makeCtx("xoxb-1234567890-9876543210-AbCdEfGhIjKlMnOpQrStUvWx"),
      );
      expect(findings).toHaveLength(1);
    });
  });

  describe("Generic patterns", () => {
    it("ハードコードされたパスワードを検出", () => {
      const findings = makeCheck().run(
        makeCtx('const password = "my_super_secret_password";'),
      );
      expect(findings).toHaveLength(1);
      expect(findings[0].message).toContain("password");
    });

    it("短いパスワード (8 文字未満) は検出しない", () => {
      const findings = makeCheck().run(
        makeCtx('const password = "short";'),
      );
      expect(findings).toHaveLength(0);
    });

    it("データベース接続文字列を検出", () => {
      const findings = makeCheck().run(
        makeCtx('const db = "postgres://user:pass@host:5432/db";'),
      );
      expect(findings).toHaveLength(1);
    });
  });

  describe("テストファイル降格", () => {
    it("テストファイルの secrets は info に降格", () => {
      const findings = makeCheck().run(
        makeCtx('const key = "AKIAIOSFODNN7EXAMPLE";', {
          filePath: "/tmp/src/__tests__/auth.test.ts",
        }),
      );
      expect(findings).toHaveLength(1);
      expect(findings[0].severity).toBe("info");
    });

    it("通常ファイルは ask のまま", () => {
      const findings = makeCheck().run(
        makeCtx('const key = "AKIAIOSFODNN7EXAMPLE";', {
          filePath: "/tmp/src/auth.ts",
        }),
      );
      expect(findings).toHaveLength(1);
      expect(findings[0].severity).toBe("ask");
    });
  });

  describe("マスキング", () => {
    it("snippet に実際の値を含まない", () => {
      const findings = makeCheck().run(
        makeCtx('const key = "AKIAIOSFODNN7EXAMPLE";'),
      );
      expect(findings[0].snippet).not.toBe("AKIAIOSFODNN7EXAMPLE");
      expect(findings[0].snippet).toContain("***");
    });
  });

  describe("インライン抑制", () => {
    it("codeguard-disable-next-line secrets → 抑制", () => {
      const findings = makeCheck().run(
        makeCtx(
          '// codeguard-disable-next-line secrets\nconst key = "AKIAIOSFODNN7EXAMPLE";',
        ),
      );
      expect(findings).toHaveLength(0);
    });

    it("codeguard-disable-next-line (全ルール) → 抑制", () => {
      const findings = makeCheck().run(
        makeCtx(
          '// codeguard-disable-next-line\nconst key = "AKIAIOSFODNN7EXAMPLE";',
        ),
      );
      expect(findings).toHaveLength(0);
    });

    it("異なるルール ID の抑制 → 抑制されない", () => {
      const findings = makeCheck().run(
        makeCtx(
          '// codeguard-disable-next-line hallucinated-packages\nconst key = "AKIAIOSFODNN7EXAMPLE";',
        ),
      );
      expect(findings).toHaveLength(1);
    });
  });

  describe("allowedSecretPatterns", () => {
    it("許可パターンにマッチする値は検出しない", () => {
      const config = {
        ...DEFAULT_CONFIG,
        allowedSecretPatterns: ["AKIAIOSFODNN7EXAMPLE"],
      };
      const findings = new SecretCheck(config).run(
        makeCtx('const key = "AKIAIOSFODNN7EXAMPLE";'),
      );
      expect(findings).toHaveLength(0);
    });
  });

  describe("OpenAI / Anthropic", () => {
    it("OpenAI Project Key を検出", () => {
      const findings = makeCheck().run(
        makeCtx('const key = "sk-proj-abcdefghijklmnop_ABCDEFGHIJKLMNOP_1234567890ab";'),
      );
      expect(findings).toHaveLength(1);
      expect(findings[0].message).toContain("OpenAI");
    });

    it("Anthropic API Key を検出", () => {
      const findings = makeCheck().run(
        makeCtx('const key = "sk-ant-abcdefghijklmnopqrstuvwxyz1234567890ABCDEFGH";'),
      );
      expect(findings).toHaveLength(1);
      expect(findings[0].message).toContain("Anthropic");
    });
  });

  describe("行番号", () => {
    it("検出行の正しい行番号を返す", () => {
      const findings = makeCheck().run(
        makeCtx('const x = 1;\nconst y = 2;\nconst key = "AKIAIOSFODNN7EXAMPLE";'),
      );
      expect(findings[0].line).toBe(3);
    });
  });
});
