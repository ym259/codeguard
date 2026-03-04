import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { StatsEntry, PermissionDecision, Severity } from "../types.js";

const CODEGUARD_DIR = path.join(os.homedir(), ".codeguard");
const STATS_FILE = path.join(CODEGUARD_DIR, "stats.jsonl");
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export interface StatsSummary {
  total: number;
  byCheck: Record<string, number>;
  bySeverity: Record<string, number>;
  byDecision: Record<string, number>;
}

export function appendEntry(
  entry: StatsEntry,
  filePath: string = STATS_FILE,
): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.appendFileSync(filePath, JSON.stringify(entry) + "\n");
}

export function readEntries(
  filePath: string = STATS_FILE,
  sinceDate?: Date,
): StatsEntry[] {
  if (!fs.existsSync(filePath)) return [];

  const content = fs.readFileSync(filePath, "utf-8").trim();
  if (!content) return [];

  const entries: StatsEntry[] = [];
  for (const line of content.split("\n")) {
    try {
      const entry = JSON.parse(line) as StatsEntry;
      if (sinceDate && new Date(entry.timestamp) < sinceDate) continue;
      entries.push(entry);
    } catch {
      // 壊れた行はスキップ
    }
  }

  return entries;
}

export function summarize(entries: StatsEntry[]): StatsSummary {
  const summary: StatsSummary = {
    total: entries.length,
    byCheck: {},
    bySeverity: {},
    byDecision: {},
  };

  for (const entry of entries) {
    summary.byCheck[entry.checkId] = (summary.byCheck[entry.checkId] ?? 0) + 1;
    summary.bySeverity[entry.severity] = (summary.bySeverity[entry.severity] ?? 0) + 1;
    summary.byDecision[entry.decision] = (summary.byDecision[entry.decision] ?? 0) + 1;
  }

  return summary;
}

export function truncateIfNeeded(filePath: string = STATS_FILE): void {
  if (!fs.existsSync(filePath)) return;

  const stat = fs.statSync(filePath);
  if (stat.size <= MAX_SIZE_BYTES) return;

  // 後半半分のみ保持
  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.trim().split("\n");
  const halfIndex = Math.floor(lines.length / 2);
  const kept = lines.slice(halfIndex).join("\n") + "\n";
  fs.writeFileSync(filePath, kept);
}

export function createStatsEntry(
  checkId: string,
  severity: Severity,
  decision: PermissionDecision,
  target: string,
): StatsEntry {
  return {
    timestamp: new Date().toISOString(),
    checkId,
    severity,
    decision,
    target,
  };
}
