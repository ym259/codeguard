import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  readCache,
  writeCache,
  lookupPackage,
  updatePackage,
  getStaleEntries,
} from "../cache/package-cache.js";
import type { PackageCacheFile } from "../cache/package-cache.js";

const TEST_DIR = path.join(import.meta.dirname, "__cache_test_tmp__");
const TEST_FILE = path.join(TEST_DIR, "package-cache.json");

beforeEach(() => {
  fs.mkdirSync(TEST_DIR, { recursive: true });
});

afterEach(() => {
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

describe("package-cache", () => {
  it("存在しないファイル → 空キャッシュ", () => {
    const cache = readCache(path.join(TEST_DIR, "nope.json"));
    expect(cache.version).toBe(1);
    expect(Object.keys(cache.packages)).toHaveLength(0);
  });

  it("write + read のラウンドトリップ", () => {
    const cache: PackageCacheFile = {
      version: 1,
      packages: {
        lodash: { exists: true, checkedAt: Date.now() },
      },
    };
    writeCache(cache, TEST_FILE);
    const loaded = readCache(TEST_FILE);
    expect(loaded.packages.lodash.exists).toBe(true);
  });

  it("lookupPackage — 有効なエントリ", () => {
    const cache = updatePackage(
      { version: 1, packages: {} },
      "react",
      true,
    );
    const entry = lookupPackage(cache, "react");
    expect(entry).not.toBeNull();
    expect(entry!.exists).toBe(true);
  });

  it("lookupPackage — 存在しないパッケージ → null", () => {
    const cache: PackageCacheFile = { version: 1, packages: {} };
    expect(lookupPackage(cache, "nonexistent")).toBeNull();
  });

  it("lookupPackage — stale エントリ → null", () => {
    const cache: PackageCacheFile = {
      version: 1,
      packages: {
        old: { exists: true, checkedAt: Date.now() - 8 * 24 * 60 * 60 * 1000 },
      },
    };
    expect(lookupPackage(cache, "old")).toBeNull();
  });

  it("getStaleEntries — stale なエントリのみ返す", () => {
    const cache: PackageCacheFile = {
      version: 1,
      packages: {
        fresh: { exists: true, checkedAt: Date.now() },
        stale: { exists: true, checkedAt: Date.now() - 8 * 24 * 60 * 60 * 1000 },
      },
    };
    const stale = getStaleEntries(cache);
    expect(stale).toEqual(["stale"]);
  });
});
