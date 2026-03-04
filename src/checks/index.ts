import type { Check, CodeguardConfig } from "../types.js";
import { SecretCheck } from "./secrets.js";
import { HallucinatedPackageCheck } from "./packages.js";
import { FrontendBackendKeyCheck } from "./frontend-keys.js";

export function getChecks(config: CodeguardConfig): Check[] {
  const checks: Check[] = [];

  if (config.checks.secrets) {
    checks.push(new SecretCheck(config));
  }

  if (config.checks.hallucinatedPackages) {
    checks.push(new HallucinatedPackageCheck(config));
  }

  if (config.checks.frontendBackendKeys) {
    checks.push(new FrontendBackendKeyCheck());
  }

  return checks;
}
