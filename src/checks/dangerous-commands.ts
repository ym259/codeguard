import type { PostCheck, PostCheckContext, PostFinding } from "../types.js";

interface DangerousPattern {
  id: string;
  description: string;
  regex: RegExp;
}

const DANGEROUS_PATTERNS: DangerousPattern[] = [
  {
    id: "curl-pipe-sh",
    description: "Piping curl/wget output to shell — arbitrary code execution risk",
    regex: /\b(?:curl|wget)\b.*\|\s*(?:sudo\s+)?(?:bash|sh|zsh|dash)\b/,
  },
  {
    id: "rm-rf-root",
    description: "Recursive force delete on root or home directory",
    regex: /\brm\s+(?:-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)\s+(?:\/\s|\/\*|~\/?\s|~\/?\*|\$HOME)/,
  },
  {
    id: "chmod-777",
    description: "Setting world-writable permissions",
    regex: /\bchmod\s+(?:-[a-zA-Z]+\s+)*777\b/,
  },
  {
    id: "dd-disk",
    description: "Writing directly to disk device",
    regex: /\bdd\b.*\bof=\/dev\/(?:sd[a-z]|nvme|hd[a-z]|vd[a-z]|disk)/,
  },
  {
    id: "mkfs-format",
    description: "Formatting disk partition",
    regex: /\bmkfs\b/,
  },
  {
    id: "eval-base64",
    description: "Decoding and executing base64 content",
    regex: /\bbase64\s+(?:-d|--decode)\b.*\|\s*(?:sudo\s+)?(?:bash|sh|eval)\b/,
  },
  {
    id: "reverse-shell",
    description: "Possible reverse shell pattern",
    regex: /\/dev\/tcp\/|nc\s+.*-e\s+\/bin\/(?:ba)?sh|ncat\s+.*--exec/,
  },
];

export class DangerousCommandCheck implements PostCheck {
  readonly id = "dangerous-commands";
  readonly name = "Dangerous Command Detection";

  async run(ctx: PostCheckContext): Promise<PostFinding[]> {
    const findings: PostFinding[] = [];

    for (const pattern of DANGEROUS_PATTERNS) {
      if (pattern.regex.test(ctx.command)) {
        findings.push({
          checkId: this.id,
          message: `${pattern.description} (${pattern.id})`,
        });
      }
    }

    return findings;
  }
}
