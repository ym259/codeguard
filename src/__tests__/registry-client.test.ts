import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  checkPackageExists,
  checkPackagesBatch,
} from "../cache/registry-client.js";

// fetch をモック
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

beforeEach(() => {
  mockFetch.mockReset();
});

describe("registry-client", () => {
  it("パッケージが存在する場合 → exists: true", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    const result = await checkPackageExists("lodash");
    expect(result).toEqual({ name: "lodash", exists: true });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://registry.npmjs.org/lodash",
      expect.objectContaining({ method: "HEAD" }),
    );
  });

  it("パッケージが存在しない場合 → exists: false", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 404 });

    const result = await checkPackageExists("nonexistent-package-xyz");
    expect(result.exists).toBe(false);
  });

  it("ネットワークエラー → exists: true（保守的）", async () => {
    mockFetch.mockRejectedValue(new Error("network error"));

    const result = await checkPackageExists("lodash");
    expect(result.exists).toBe(true);
  });

  it("スコープ付きパッケージの URL エンコード", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    await checkPackageExists("@types/node");
    expect(mockFetch).toHaveBeenCalledWith(
      "https://registry.npmjs.org/@types%2Fnode",
      expect.any(Object),
    );
  });

  it("バッチ処理", async () => {
    mockFetch
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true });

    const results = await checkPackagesBatch(
      ["a", "b", "c"],
      "https://registry.npmjs.org",
      2,
    );

    expect(results).toHaveLength(3);
    expect(results[0].exists).toBe(true);
    expect(results[1].exists).toBe(false);
    expect(results[2].exists).toBe(true);
  });
});
