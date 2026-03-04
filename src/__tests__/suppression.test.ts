import { describe, it, expect } from "vitest";
import { getSuppressions } from "../checks/suppression.js";

describe("getSuppressions", () => {
  it("コメントなし → 空 Map", () => {
    const lines = ["const x = 1;", "const y = 2;"];
    expect(getSuppressions(lines).size).toBe(0);
  });

  it("// codeguard-disable-next-line → 次の行を全ルール抑制", () => {
    const lines = [
      "// codeguard-disable-next-line",
      'const key = "AKIA1234567890ABCDEF";',
    ];
    const result = getSuppressions(lines);
    expect(result.get(2)!.has("*")).toBe(true);
  });

  it("// codeguard-disable-next-line secrets → 特定ルールのみ抑制", () => {
    const lines = [
      "// codeguard-disable-next-line secrets",
      'const key = "AKIA1234567890ABCDEF";',
    ];
    const result = getSuppressions(lines);
    expect(result.get(2)!.has("secrets")).toBe(true);
    expect(result.get(2)!.has("*")).toBe(false);
  });

  it("複数ルール ID をスペース区切りで指定", () => {
    const lines = [
      "// codeguard-disable-next-line secrets hallucinated-packages",
      'const key = "secret";',
    ];
    const result = getSuppressions(lines);
    expect(result.get(2)!.has("secrets")).toBe(true);
    expect(result.get(2)!.has("hallucinated-packages")).toBe(true);
  });

  it("# コメント形式をサポート", () => {
    const lines = [
      "# codeguard-disable-next-line secrets",
      'KEY="AKIA1234567890ABCDEF"',
    ];
    const result = getSuppressions(lines);
    expect(result.get(2)!.has("secrets")).toBe(true);
  });

  it("/* */ コメント形式をサポート", () => {
    const lines = [
      "/* codeguard-disable-next-line secrets */",
      'const key = "secret_value";',
    ];
    const result = getSuppressions(lines);
    expect(result.get(2)!.has("secrets")).toBe(true);
  });

  it("対象行以外には影響しない", () => {
    const lines = [
      "// codeguard-disable-next-line",
      "const safe = 1;",
      'const secret = "AKIA1234567890ABCDEF";',
    ];
    const result = getSuppressions(lines);
    expect(result.has(2)).toBe(true);
    expect(result.has(3)).toBe(false);
  });

  it("複数の抑制コメントを処理", () => {
    const lines = [
      "// codeguard-disable-next-line secrets",
      "const a = 1;",
      "// codeguard-disable-next-line hallucinated-packages",
      "import foo from 'bar';",
    ];
    const result = getSuppressions(lines);
    expect(result.get(2)!.has("secrets")).toBe(true);
    expect(result.get(4)!.has("hallucinated-packages")).toBe(true);
  });

  it("インデントされたコメントを処理", () => {
    const lines = [
      "  // codeguard-disable-next-line secrets",
      '  const key = "secret";',
    ];
    const result = getSuppressions(lines);
    expect(result.get(2)!.has("secrets")).toBe(true);
  });
});
