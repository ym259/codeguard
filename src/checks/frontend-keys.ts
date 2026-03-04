import type { Check, CheckContext, Finding } from "../types.js";

// フロントエンドコードとみなすファイルパスパターン
const FRONTEND_PATH_PATTERNS = [
  /\/(?:pages|components|views|screens|layouts|hooks|contexts|stores)\//, // Next.js, React Router, etc.
  /\/(?:src\/(?:app|pages|components|views))\//, // 一般的な構造
  /\.(?:tsx|jsx)$/, // React ファイル
  /\/public\//, // 静的アセット
  /\/(?:client|frontend|web)\//,
];

// フロントエンドで使用すべきでないバックエンド専用キーのパターン
const BACKEND_KEY_PATTERNS = [
  {
    id: "stripe-secret-in-frontend",
    description: "Stripe Secret Key referenced in frontend code",
    regex: /\bsk_(?:live|test)_[a-zA-Z0-9]{24,}\b/,
  },
  {
    id: "aws-secret-in-frontend",
    description: "AWS Secret Key referenced in frontend code",
    regex: /(?:aws_secret_access_key|aws_secret|secret_key)\s*[=:]\s*["']?[A-Za-z0-9/+=]{40}["']?/i,
  },
  {
    id: "database-url-in-frontend",
    description: "Database connection string in frontend code",
    regex: /(?:DATABASE_URL|DB_URL|MONGODB_URI|REDIS_URL)\s*[=:]/i,
  },
  {
    id: "service-account-in-frontend",
    description: "Service account credentials in frontend code",
    regex: /"type"\s*:\s*"service_account"/,
  },
  {
    id: "private-key-in-frontend",
    description: "Private key in frontend code",
    regex: /-----BEGIN\s+(RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/,
  },
  {
    id: "server-env-in-frontend",
    description: "Server-only environment variable accessed in frontend code",
    regex: /process\.env\.(?!NEXT_PUBLIC_|REACT_APP_|VITE_|NUXT_PUBLIC_)[A-Z_]{2,}/,
  },
];

function isFrontendFile(filePath: string): boolean {
  return FRONTEND_PATH_PATTERNS.some((pattern) => pattern.test(filePath));
}

export class FrontendBackendKeyCheck implements Check {
  readonly id = "frontend-backend-keys";
  readonly name = "Frontend Backend Key Exposure Detection";

  run(ctx: CheckContext): Finding[] {
    if (!isFrontendFile(ctx.filePath)) return [];

    const findings: Finding[] = [];
    const lines = ctx.content.split("\n");

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const pattern of BACKEND_KEY_PATTERNS) {
        if (pattern.regex.test(line)) {
          findings.push({
            checkId: this.id,
            severity: "ask",
            message: pattern.description,
            line: i + 1,
          });
          break; // 1 行 1 検出
        }
      }
    }

    return findings;
  }
}
