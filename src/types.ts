import { z } from "zod";

// --- Hook Protocol ---

export const PreToolUseInputSchema = z.object({
  session_id: z.string(),
  cwd: z.string(),
  hook_event_name: z.literal("PreToolUse"),
  tool_name: z.enum(["Write", "Edit"]),
  tool_input: z.object({
    file_path: z.string(),
    content: z.string().optional(),
    old_string: z.string().optional(),
    new_string: z.string().optional(),
  }),
});
export type PreToolUseInput = z.infer<typeof PreToolUseInputSchema>;

export const PostToolUseInputSchema = z.object({
  session_id: z.string(),
  cwd: z.string(),
  hook_event_name: z.literal("PostToolUse"),
  tool_name: z.literal("Bash"),
  tool_input: z.object({
    command: z.string(),
  }),
  tool_response: z.unknown().optional(),
  tool_use_id: z.string().optional(),
});
export type PostToolUseInput = z.infer<typeof PostToolUseInputSchema>;

export const HookInputSchema = z.discriminatedUnion("hook_event_name", [
  PreToolUseInputSchema,
  PostToolUseInputSchema,
]);
export type HookInput = z.infer<typeof HookInputSchema>;

export type PermissionDecision = "allow" | "deny" | "ask";

export interface HookResponse {
  hookSpecificOutput: {
    hookEventName: "PreToolUse";
    permissionDecision: PermissionDecision;
    permissionDecisionReason?: string;
  };
}

// --- PostToolUse Response ---

export interface PostHookResponse {
  decision: "block";
  reason: string;
}

// --- Severity ---

export const SeveritySchema = z.enum(["deny", "ask", "info"]);
export type Severity = z.infer<typeof SeveritySchema>;

// --- Detection (PreToolUse) ---

export interface Finding {
  checkId: string;
  severity: Severity;
  message: string;
  line?: number;
  snippet?: string;
}

export interface CheckContext {
  filePath: string;
  content: string;
  oldContent?: string;
  cwd: string;
  fileExtension: string;
}

export interface Check {
  id: string;
  name: string;
  run(ctx: CheckContext): Finding[];
}

// --- Detection (PostToolUse) ---

export interface PostCheckContext {
  command: string;
  cwd: string;
}

export interface PostFinding {
  checkId: string;
  message: string;
}

export interface PostCheck {
  id: string;
  name: string;
  run(ctx: PostCheckContext): Promise<PostFinding[]>;
}

// --- Config ---

export const CodeguardConfigSchema = z.object({
  version: z.literal(1),
  checks: z.object({
    secrets: z.boolean(),
    hallucinatedPackages: z.boolean(),
    frontendBackendKeys: z.boolean(),
    installValidation: z.boolean().default(true),
    dangerousCommands: z.boolean().default(true),
  }),
  defaultSeverity: SeveritySchema,
  ignore: z.array(z.string()),
  allowedPackages: z.array(z.string()),
  allowedSecretPatterns: z.array(z.string()),
});
export type CodeguardConfig = z.infer<typeof CodeguardConfigSchema>;

export const DEFAULT_CONFIG: CodeguardConfig = {
  version: 1,
  checks: {
    secrets: true,
    hallucinatedPackages: false,
    frontendBackendKeys: false,
    installValidation: true,
    dangerousCommands: true,
  },
  defaultSeverity: "ask",
  ignore: [
    "**/*.test.ts",
    "**/*.spec.ts",
    "**/fixtures/**",
    "**/__mocks__/**",
  ],
  allowedPackages: [],
  allowedSecretPatterns: [],
};

// --- Stats ---

export interface StatsEntry {
  timestamp: string;
  checkId: string;
  severity: Severity;
  decision: PermissionDecision;
  /** File path for PreToolUse, command string for PostToolUse. */
  target: string;
}
