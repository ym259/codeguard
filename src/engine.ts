import type {
  Check,
  CheckContext,
  Finding,
  HookResponse,
  PermissionDecision,
  Severity,
} from "./types.js";

const SEVERITY_RANK: Record<Severity, number> = {
  deny: 3,
  ask: 2,
  info: 1,
};

function aggregateSeverity(findings: Finding[]): PermissionDecision {
  if (findings.length === 0) return "allow";

  let max: Severity = "info";
  for (const f of findings) {
    if (SEVERITY_RANK[f.severity] > SEVERITY_RANK[max]) {
      max = f.severity;
    }
  }

  // info のみの場合は allow
  if (max === "info") return "allow";
  return max;
}

function buildReason(findings: Finding[]): string {
  const actionable = findings.filter((f) => f.severity !== "info");
  if (actionable.length === 0) return "";

  const lines = actionable.map((f) => {
    const loc = f.line != null ? `:${f.line}` : "";
    const snip = f.snippet ? ` — ${f.snippet}` : "";
    return `[${f.checkId}] ${f.message}${loc}${snip}`;
  });

  return lines.join("\n");
}

export interface AnalyzeResult {
  findings: Finding[];
  response: HookResponse;
  timings: Record<string, number>;
}

export function analyze(checks: Check[], ctx: CheckContext): AnalyzeResult {
  const allFindings: Finding[] = [];
  const timings: Record<string, number> = {};

  for (const check of checks) {
    const start = performance.now();
    const findings = check.run(ctx);
    timings[check.id] = performance.now() - start;
    allFindings.push(...findings);
  }

  const decision = aggregateSeverity(allFindings);
  const reason = buildReason(allFindings);

  const response: HookResponse = {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: decision,
      ...(reason ? { permissionDecisionReason: reason } : {}),
    },
  };

  return { findings: allFindings, response, timings };
}
