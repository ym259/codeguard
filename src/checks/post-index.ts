import type { CodeguardConfig, PostCheck } from "../types.js";
import { InstallValidationCheck } from "./install-validation.js";
import { DangerousCommandCheck } from "./dangerous-commands.js";
import {
  readCache,
  writeCache,
  lookupPackage,
  updatePackage,
} from "../cache/package-cache.js";

export function getPostChecks(config: CodeguardConfig): PostCheck[] {
  const checks: PostCheck[] = [];

  if (config.checks.dangerousCommands) {
    checks.push(new DangerousCommandCheck());
  }

  if (config.checks.installValidation) {
    // キャッシュを一度読み込み、セッション中はインメモリで保持
    let cache = readCache();

    checks.push(new InstallValidationCheck(config.allowedPackages, {
      lookupPackage: (name) => {
        const entry = lookupPackage(cache, name);
        if (entry === null) return undefined;
        return entry.exists;
      },
      writeCache: (name, exists) => {
        cache = updatePackage(cache, name, exists);
        writeCache(cache);
      },
    }));
  }

  return checks;
}
