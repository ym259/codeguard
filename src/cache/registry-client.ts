/**
 * npm registry API クライアント。
 * パッケージの存在チェックのみ行う（メタデータは不要）。
 */

const NPM_REGISTRY_URL = "https://registry.npmjs.org";

export interface RegistryCheckResult {
  name: string;
  exists: boolean;
}

export async function checkPackageExists(
  name: string,
  registryUrl: string = NPM_REGISTRY_URL,
): Promise<RegistryCheckResult> {
  // @scope/pkg → @scope%2Fpkg に変換
  const encoded = name.replace("/", "%2F");
  const url = `${registryUrl}/${encoded}`;

  try {
    const response = await fetch(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(5000),
    });

    return { name, exists: response.ok };
  } catch {
    // ネットワークエラー・タイムアウト → 存在確認不可（保守的に true）
    return { name, exists: true };
  }
}

export async function checkPackagesBatch(
  names: string[],
  registryUrl: string = NPM_REGISTRY_URL,
  concurrency: number = 5,
): Promise<RegistryCheckResult[]> {
  const results: RegistryCheckResult[] = [];

  // concurrency 制限付きバッチ処理
  for (let i = 0; i < names.length; i += concurrency) {
    const batch = names.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map((name) => checkPackageExists(name, registryUrl)),
    );
    results.push(...batchResults);
  }

  return results;
}
