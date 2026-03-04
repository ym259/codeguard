import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export interface PackageCacheEntry {
  exists: boolean;
  checkedAt: number;
}

export interface PackageCacheFile {
  version: 1;
  packages: Record<string, PackageCacheEntry>;
}

const CODEGUARD_DIR = path.join(os.homedir(), ".codeguard");
const CACHE_FILE = path.join(CODEGUARD_DIR, "package-cache.json");

const STALE_MS = 7 * 24 * 60 * 60 * 1000; // 7 日

function emptyCacheFile(): PackageCacheFile {
  return { version: 1, packages: {} };
}

export function readCache(filePath: string = CACHE_FILE): PackageCacheFile {
  if (!fs.existsSync(filePath)) return emptyCacheFile();

  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    const data = JSON.parse(raw) as PackageCacheFile;
    if (data.version !== 1) return emptyCacheFile();
    return data;
  } catch {
    return emptyCacheFile();
  }
}

export function writeCache(
  cache: PackageCacheFile,
  filePath: string = CACHE_FILE,
): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(cache, null, 2) + "\n");
}

export function lookupPackage(
  cache: PackageCacheFile,
  name: string,
): PackageCacheEntry | null {
  const entry = cache.packages[name];
  if (!entry) return null;

  // stale チェック
  if (Date.now() - entry.checkedAt > STALE_MS) return null;

  return entry;
}

export function updatePackage(
  cache: PackageCacheFile,
  name: string,
  exists: boolean,
): PackageCacheFile {
  return {
    ...cache,
    packages: {
      ...cache.packages,
      [name]: { exists, checkedAt: Date.now() },
    },
  };
}

export function getStaleEntries(cache: PackageCacheFile): string[] {
  const now = Date.now();
  return Object.entries(cache.packages)
    .filter(([, entry]) => now - entry.checkedAt > STALE_MS)
    .map(([name]) => name);
}
