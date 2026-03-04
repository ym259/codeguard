import type { Check, CheckContext, CodeguardConfig, Finding } from "../types.js";
import { SECRET_PATTERNS } from "./secret-patterns.js";
import { getSuppressions } from "./suppression.js";

function isTestFile(filePath: string): boolean {
  return /\.(test|spec)\.[^/]+$/.test(filePath)
    || /\/__tests__\//.test(filePath)
    || /\/fixtures\//.test(filePath);
}

function maskValue(value: string): string {
  if (value.length <= 8) return "***";
  return value.slice(0, 4) + "***" + value.slice(-2);
}

export class SecretCheck implements Check {
  readonly id = "secrets";
  readonly name = "Secret Detection";
  private allowedPatterns: RegExp[];

  constructor(config: CodeguardConfig) {
    this.allowedPatterns = config.allowedSecretPatterns.map(
      (p) => new RegExp(p),
    );
  }

  run(ctx: CheckContext): Finding[] {
    const findings: Finding[] = [];
    const lines = ctx.content.split("\n");
    const suppressions = getSuppressions(lines);
    const testFile = isTestFile(ctx.filePath);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNumber = i + 1;

      // 抑制チェック（行単位で早期スキップ）
      if (suppressions.has(lineNumber) && suppressions.get(lineNumber)!.has(this.id)) continue;
      if (suppressions.has(lineNumber) && suppressions.get(lineNumber)!.has("*")) continue;

      for (const pattern of SECRET_PATTERNS) {
        const match = pattern.regex.exec(line);
        if (!match) continue;

        const matchedValue = match[pattern.captureGroup ?? 0];

        // allowedSecretPatterns チェック
        if (this.allowedPatterns.some((ap) => ap.test(matchedValue))) continue;

        const severity = testFile ? "info" : "ask";
        findings.push({
          checkId: this.id,
          severity,
          message: pattern.description,
          line: lineNumber,
          snippet: maskValue(matchedValue),
        });

        // 1 行 1 検出（最も具体的なパターンが先に定義されている前提）
        break;
      }
    }

    return findings;
  }
}
