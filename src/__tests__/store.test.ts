import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  appendEntry,
  readEntries,
  summarize,
  truncateIfNeeded,
  createStatsEntry,
} from "../stats/store.js";
import type { StatsEntry } from "../types.js";

const TEST_DIR = path.join(import.meta.dirname, "__stats_test_tmp__");
const TEST_FILE = path.join(TEST_DIR, "stats.jsonl");

beforeEach(() => {
  fs.mkdirSync(TEST_DIR, { recursive: true });
});

afterEach(() => {
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

function makeEntry(overrides: Partial<StatsEntry> = {}): StatsEntry {
  return {
    timestamp: new Date().toISOString(),
    checkId: "secrets",
    severity: "ask",
    decision: "ask",
    target: "/tmp/app.ts",
    ...overrides,
  };
}

describe("stats store", () => {
  it("append + read のラウンドトリップ", () => {
    const entry = makeEntry();
    appendEntry(entry, TEST_FILE);

    const entries = readEntries(TEST_FILE);
    expect(entries).toHaveLength(1);
    expect(entries[0].checkId).toBe("secrets");
  });

  it("複数エントリを追記", () => {
    appendEntry(makeEntry({ checkId: "secrets" }), TEST_FILE);
    appendEntry(makeEntry({ checkId: "hallucinated-packages" }), TEST_FILE);

    const entries = readEntries(TEST_FILE);
    expect(entries).toHaveLength(2);
  });

  it("存在しないファイル → 空配列", () => {
    const entries = readEntries(path.join(TEST_DIR, "nonexistent.jsonl"));
    expect(entries).toEqual([]);
  });

  it("sinceDate でフィルタリング", () => {
    const old = makeEntry({ timestamp: "2024-01-01T00:00:00.000Z" });
    const recent = makeEntry({ timestamp: "2025-12-01T00:00:00.000Z" });
    appendEntry(old, TEST_FILE);
    appendEntry(recent, TEST_FILE);

    const entries = readEntries(TEST_FILE, new Date("2025-06-01"));
    expect(entries).toHaveLength(1);
    expect(entries[0].timestamp).toBe("2025-12-01T00:00:00.000Z");
  });

  it("summarize で集計する", () => {
    const entries = [
      makeEntry({ checkId: "secrets", severity: "ask", decision: "ask" }),
      makeEntry({ checkId: "secrets", severity: "deny", decision: "deny" }),
      makeEntry({ checkId: "hallucinated-packages", severity: "ask", decision: "allow" }),
    ];

    const summary = summarize(entries);
    expect(summary.total).toBe(3);
    expect(summary.byCheck["secrets"]).toBe(2);
    expect(summary.byCheck["hallucinated-packages"]).toBe(1);
    expect(summary.bySeverity["ask"]).toBe(2);
    expect(summary.bySeverity["deny"]).toBe(1);
    expect(summary.byDecision["ask"]).toBe(1);
    expect(summary.byDecision["deny"]).toBe(1);
    expect(summary.byDecision["allow"]).toBe(1);
  });

  it("truncateIfNeeded — 小さいファイルは変更しない", () => {
    appendEntry(makeEntry(), TEST_FILE);
    const before = fs.readFileSync(TEST_FILE, "utf-8");

    truncateIfNeeded(TEST_FILE);

    const after = fs.readFileSync(TEST_FILE, "utf-8");
    expect(after).toBe(before);
  });

  it("createStatsEntry が有効なエントリを作成", () => {
    const entry = createStatsEntry("secrets", "ask", "ask", "/tmp/app.ts");
    expect(entry.checkId).toBe("secrets");
    expect(entry.severity).toBe("ask");
    expect(entry.decision).toBe("ask");
    expect(entry.target).toBe("/tmp/app.ts");
    expect(entry.timestamp).toBeTruthy();
  });
});
