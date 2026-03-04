import * as fs from "node:fs";
import * as path from "node:path";
import { CodeguardConfigSchema, DEFAULT_CONFIG } from "../types.js";
import type { CodeguardConfig } from "../types.js";

export function loadConfig(cwd: string): CodeguardConfig {
  const filePath = path.join(cwd, ".codeguard.json");

  if (!fs.existsSync(filePath)) {
    return DEFAULT_CONFIG;
  }

  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    const json = JSON.parse(raw);
    const result = CodeguardConfigSchema.safeParse(json);

    if (!result.success) {
      process.stderr.write(
        `codeguard: invalid .codeguard.json: ${result.error.message}, using defaults\n`,
      );
      return DEFAULT_CONFIG;
    }

    return result.data;
  } catch {
    process.stderr.write(
      `codeguard: failed to read .codeguard.json, using defaults\n`,
    );
    return DEFAULT_CONFIG;
  }
}
