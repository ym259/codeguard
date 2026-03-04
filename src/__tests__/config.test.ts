import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { loadConfig } from "../config/loader.js";
import { DEFAULT_CONFIG } from "../types.js";

const TEST_DIR = path.join(import.meta.dirname, "__config_test_tmp__");

beforeEach(() => {
  fs.mkdirSync(TEST_DIR, { recursive: true });
});

afterEach(() => {
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

describe("loadConfig", () => {
  it(".codeguard.json が存在しない → デフォルト設定を返す", () => {
    const config = loadConfig(TEST_DIR);
    expect(config).toEqual(DEFAULT_CONFIG);
  });

  it("有効な .codeguard.json → パース結果を返す", () => {
    const custom = {
      ...DEFAULT_CONFIG,
      defaultSeverity: "deny" as const,
      ignore: ["**/dist/**"],
    };
    fs.writeFileSync(
      path.join(TEST_DIR, ".codeguard.json"),
      JSON.stringify(custom),
    );

    const config = loadConfig(TEST_DIR);
    expect(config.defaultSeverity).toBe("deny");
    expect(config.ignore).toEqual(["**/dist/**"]);
  });

  it("不正な JSON → stderr に警告、デフォルトを返す", () => {
    fs.writeFileSync(
      path.join(TEST_DIR, ".codeguard.json"),
      "not json",
    );
    const stderrSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    const config = loadConfig(TEST_DIR);
    expect(config).toEqual(DEFAULT_CONFIG);
    expect(stderrSpy).toHaveBeenCalled();

    stderrSpy.mockRestore();
  });

  it("スキーマに合わない JSON → stderr に警告、デフォルトを返す", () => {
    fs.writeFileSync(
      path.join(TEST_DIR, ".codeguard.json"),
      JSON.stringify({ version: 2, invalid: true }),
    );
    const stderrSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    const config = loadConfig(TEST_DIR);
    expect(config).toEqual(DEFAULT_CONFIG);
    expect(stderrSpy).toHaveBeenCalled();

    stderrSpy.mockRestore();
  });

  it("デフォルト設定の構造が正しい", () => {
    expect(DEFAULT_CONFIG.version).toBe(1);
    expect(DEFAULT_CONFIG.checks.secrets).toBe(true);
    expect(DEFAULT_CONFIG.checks.hallucinatedPackages).toBe(false);
    expect(DEFAULT_CONFIG.checks.frontendBackendKeys).toBe(false);
    expect(DEFAULT_CONFIG.checks.installValidation).toBe(true);
    expect(DEFAULT_CONFIG.checks.dangerousCommands).toBe(true);
    expect(DEFAULT_CONFIG.defaultSeverity).toBe("ask");
    expect(DEFAULT_CONFIG.ignore).toContain("**/*.test.ts");
    expect(DEFAULT_CONFIG.allowedPackages).toEqual([]);
    expect(DEFAULT_CONFIG.allowedSecretPatterns).toEqual([]);
  });
});
