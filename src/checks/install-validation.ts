import type { PostCheck, PostCheckContext, PostFinding } from "../types.js";
import { checkPackageExists } from "../cache/registry-client.js";
import { extractInstallPackages } from "./install-parser.js";

export interface RegistryDeps {
  /** キャッシュ内のパッケージを検索。存在すれば true、未キャッシュなら undefined */
  lookupPackage?: (name: string) => boolean | undefined;
  /** レジストリに問い合わせて存在を確認する。true = 存在 */
  checkRegistry: (name: string) => Promise<boolean>;
  /** キャッシュに結果を書き込む */
  writeCache?: (name: string, exists: boolean) => void;
}

async function defaultCheckRegistry(name: string): Promise<boolean> {
  const result = await checkPackageExists(name);
  return result.exists;
}

export class InstallValidationCheck implements PostCheck {
  readonly id = "install-validation";
  readonly name = "Install Validation";

  private readonly allowedPackages: Set<string>;
  private readonly deps: RegistryDeps;

  constructor(
    allowedPackages: string[] = [],
    deps?: Partial<RegistryDeps>,
  ) {
    this.allowedPackages = new Set(allowedPackages);
    this.deps = {
      checkRegistry: defaultCheckRegistry,
      ...deps,
    };
  }

  async run(ctx: PostCheckContext): Promise<PostFinding[]> {
    const packages = extractInstallPackages(ctx.command);
    if (packages.length === 0) return [];

    const findings: PostFinding[] = [];

    for (const pkg of packages) {
      // 許可リストに含まれる場合はスキップ
      if (this.allowedPackages.has(pkg.packageName)) continue;

      // キャッシュ確認
      if (this.deps.lookupPackage) {
        const cached = this.deps.lookupPackage(pkg.packageName);
        if (cached === true) continue;
        if (cached === false) {
          findings.push({
            checkId: this.id,
            message: `Package "${pkg.packageName}" not found on npm. Possible hallucinated package.`,
          });
          continue;
        }
      }

      // レジストリ問い合わせ
      const exists = await this.deps.checkRegistry(pkg.packageName);

      // キャッシュ更新
      if (this.deps.writeCache) {
        this.deps.writeCache(pkg.packageName, exists);
      }

      if (!exists) {
        findings.push({
          checkId: this.id,
          message: `Package "${pkg.packageName}" not found on npm. Possible hallucinated package.`,
        });
      }
    }

    return findings;
  }
}
