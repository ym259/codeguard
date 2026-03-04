/**
 * インライン抑制パーサー。
 * `// codeguard-disable-next-line [rule-id]` を解析し、
 * 次の行に対する抑制ルール ID のセットを返す。
 *
 * 返り値: Map<lineNumber (1-based), Set<ruleId | "*">>
 * - "*" は全ルール抑制を意味する
 */

const SUPPRESSION_RE = /^\s*(?:\/\/|#|\/\*)\s*codeguard-disable-next-line\s*(.*?)(?:\*\/)?$/;

export function getSuppressions(lines: string[]): Map<number, Set<string>> {
  const result = new Map<number, Set<string>>();

  for (let i = 0; i < lines.length; i++) {
    const match = SUPPRESSION_RE.exec(lines[i]);
    if (!match) continue;

    const rulesPart = match[1].trim();
    const targetLine = i + 2; // 次の行（1-based）

    const rules = new Set<string>();
    if (rulesPart === "") {
      rules.add("*");
    } else {
      for (const rule of rulesPart.split(/[\s,]+/)) {
        if (rule) rules.add(rule);
      }
    }

    result.set(targetLine, rules);
  }

  return result;
}
