import * as fs from "node:fs";
import * as path from "node:path";
import type { Check, CheckContext, CodeguardConfig, Finding } from "../types.js";
import { readCache, lookupPackage } from "../cache/package-cache.js";

// Node 組み込みモジュール
const NODE_BUILTINS = new Set([
  "assert", "async_hooks", "buffer", "child_process", "cluster",
  "console", "constants", "crypto", "dgram", "diagnostics_channel",
  "dns", "domain", "events", "fs", "http", "http2", "https",
  "inspector", "module", "net", "os", "path", "perf_hooks",
  "process", "punycode", "querystring", "readline", "repl",
  "stream", "string_decoder", "sys", "timers", "tls", "trace_events",
  "tty", "url", "util", "v8", "vm", "wasi", "worker_threads", "zlib",
  // node: プレフィックス付きは extractImports で処理
]);

// import/require 文からパッケージ名を抽出
const IMPORT_RE = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|import\s*\(|require\s*\()\s*["']([^"']+)["']/g;

export function extractImports(content: string): string[] {
  const packages = new Set<string>();

  for (const match of content.matchAll(IMPORT_RE)) {
    const specifier = match[1];

    // 相対パス除外
    if (specifier.startsWith(".") || specifier.startsWith("/")) continue;

    // URL 除外
    if (specifier.startsWith("http://") || specifier.startsWith("https://")) continue;

    // node: プレフィックス除外
    if (specifier.startsWith("node:")) continue;

    // Node 組み込み除外
    const baseName = specifier.split("/")[0];
    if (NODE_BUILTINS.has(baseName)) continue;

    // パッケージ名正規化: @scope/pkg/sub → @scope/pkg
    const normalized = normalizePackageName(specifier);
    packages.add(normalized);
  }

  return Array.from(packages);
}

function normalizePackageName(specifier: string): string {
  if (specifier.startsWith("@")) {
    // @scope/pkg/sub → @scope/pkg
    const parts = specifier.split("/");
    return parts.slice(0, 2).join("/");
  }
  // pkg/sub → pkg
  return specifier.split("/")[0];
}

export class HallucinatedPackageCheck implements Check {
  readonly id = "hallucinated-packages";
  readonly name = "Hallucinated Package Detection";
  private allowedPackages: Set<string>;

  constructor(config: CodeguardConfig) {
    this.allowedPackages = new Set(config.allowedPackages);
  }

  run(ctx: CheckContext): Finding[] {
    // JS/TS ファイルのみ対象
    if (![".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"].includes(ctx.fileExtension)) {
      return [];
    }

    const findings: Finding[] = [];
    const imports = extractImports(ctx.content);
    const cache = readCache();

    for (const pkg of imports) {
      if (this.allowedPackages.has(pkg)) continue;

      // キャッシュ確認
      const cached = lookupPackage(cache, pkg);
      if (cached !== null) {
        if (cached.exists) continue;
        // キャッシュで非存在が確認済み
        findings.push({
          checkId: this.id,
          severity: "ask",
          message: `Package "${pkg}" not found in npm registry (cached)`,
        });
        continue;
      }

      // node_modules チェック
      const nodeModulesPath = path.join(ctx.cwd, "node_modules", pkg);
      if (fs.existsSync(nodeModulesPath)) continue;

      // キャッシュにもnode_modulesにもない → 検出
      findings.push({
        checkId: this.id,
        severity: "ask",
        message: `Package "${pkg}" not found in node_modules or package cache. Verify it exists.`,
      });
    }

    return findings;
  }
}
