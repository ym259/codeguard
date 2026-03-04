export interface ParsedInstall {
  packageName: string;
  manager: "npm" | "pnpm" | "yarn" | "bun";
}

// パッケージマネージャの install サブコマンドパターン
const INSTALL_PATTERNS: Record<string, RegExp> = {
  npm: /^npm\s+(install|i|add)\b/,
  pnpm: /^pnpm\s+(add|install|i)\b/,
  yarn: /^yarn\s+add\b/,
  bun: /^bun\s+(add|install|i)\b/,
};

// 無視するコマンド（引数なし install や別コマンド）
const IGNORE_PATTERNS = [
  /^npm\s+ci\b/,
  /^npm\s+uninstall\b/,
  /^npm\s+remove\b/,
  /^npx\b/,
  /^pnpm\s+(remove|uninstall)\b/,
  /^yarn\s+remove\b/,
  /^bun\s+(remove|uninstall)\b/,
];

/**
 * コマンド文字列からインストール対象パッケージを抽出する。
 * `&&`, `||`, `;` で分割した各サブコマンドを処理し、
 * フラグや引数なし install を無視する。
 */
export function extractInstallPackages(command: string): ParsedInstall[] {
  // サブコマンドに分割
  const subcommands = command.split(/\s*(?:&&|\|\||;)\s*/);
  const results: ParsedInstall[] = [];

  for (const sub of subcommands) {
    const trimmed = sub.trim();
    if (!trimmed) continue;

    // 無視パターンチェック
    if (IGNORE_PATTERNS.some((p) => p.test(trimmed))) continue;

    // パッケージマネージャ判定
    let manager: ParsedInstall["manager"] | null = null;
    for (const [name, pattern] of Object.entries(INSTALL_PATTERNS)) {
      if (pattern.test(trimmed)) {
        manager = name as ParsedInstall["manager"];
        break;
      }
    }
    if (!manager) continue;

    // サブコマンド部分を除去してトークン化
    const tokens = trimmed.replace(INSTALL_PATTERNS[manager]!, "").trim().split(/\s+/);

    for (const token of tokens) {
      if (!token) continue;
      // フラグをスキップ
      if (token.startsWith("-")) continue;

      const packageName = stripVersion(token);
      if (packageName) {
        results.push({ packageName, manager });
      }
    }
  }

  return results;
}

/**
 * `pkg@version` からバージョン部分を除去する。
 * `@scope/pkg@version` にも対応。
 */
function stripVersion(raw: string): string {
  if (raw.startsWith("@")) {
    // @scope/pkg@version — 2 番目の @ 以降を除去
    const secondAt = raw.indexOf("@", 1);
    if (secondAt !== -1) {
      return raw.slice(0, secondAt);
    }
    return raw;
  }
  // pkg@version
  const atIdx = raw.indexOf("@");
  if (atIdx !== -1) {
    return raw.slice(0, atIdx);
  }
  return raw;
}
