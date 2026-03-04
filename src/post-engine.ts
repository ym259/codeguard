import type { PostCheck, PostCheckContext, PostFinding, PostHookResponse } from "./types.js";

export interface PostAnalyzeResult {
  findings: PostFinding[];
  response: PostHookResponse | null;
  timings: Record<string, number>;
}

/**
 * PostCheck を順次実行し、findings を集約して PostHookResponse を構築する。
 * findings が 0 件の場合は response = null（何も出力しない）。
 */
export async function analyzePost(
  checks: PostCheck[],
  ctx: PostCheckContext,
): Promise<PostAnalyzeResult> {
  const allFindings: PostFinding[] = [];
  const timings: Record<string, number> = {};

  for (const check of checks) {
    const start = performance.now();
    const findings = await check.run(ctx);
    timings[check.id] = performance.now() - start;
    allFindings.push(...findings);
  }

  if (allFindings.length === 0) {
    return { findings: allFindings, response: null, timings };
  }

  const lines = allFindings.map((f) => `[${f.checkId}] ${f.message}`);
  const response: PostHookResponse = {
    decision: "block",
    reason: lines.join("\n"),
  };

  return { findings: allFindings, response, timings };
}
