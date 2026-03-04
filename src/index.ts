// Public API — Types
export type {
  HookInput,
  HookResponse,
  PermissionDecision,
  Severity,
  Finding,
  CheckContext,
  Check,
  CodeguardConfig,
  StatsEntry,
  PreToolUseInput,
  PostToolUseInput,
  PostHookResponse,
  PostCheckContext,
  PostFinding,
  PostCheck,
} from "./types.js";

export {
  HookInputSchema,
  PreToolUseInputSchema,
  PostToolUseInputSchema,
  SeveritySchema,
  CodeguardConfigSchema,
  DEFAULT_CONFIG,
} from "./types.js";

// Public API — Engines
export { analyze } from "./engine.js";
export type { AnalyzeResult } from "./engine.js";

export { analyzePost } from "./post-engine.js";
export type { PostAnalyzeResult } from "./post-engine.js";

// Public API — Configuration & Check Factories
export { loadConfig } from "./config/loader.js";
export { getChecks } from "./checks/index.js";
export { getPostChecks } from "./checks/post-index.js";

// Public API — Parsers & Patterns
export { getSuppressions } from "./checks/suppression.js";
export { SECRET_PATTERNS } from "./checks/secret-patterns.js";
export { extractInstallPackages } from "./checks/install-parser.js";
export type { ParsedInstall } from "./checks/install-parser.js";
