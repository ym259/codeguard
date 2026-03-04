# Changelog

## 0.1.0 (2026-03-03)

初回リリース。

### PreToolUse フック

- **secrets** — ハードコードされた API キー・トークンの検出（AWS, GitHub, Stripe, Google, OpenAI, Anthropic, Slack 等 15+ パターン）
- **hallucinatedPackages** — `import` / `require` のパッケージ名を npm キャッシュ・`node_modules` と照合し、実在しないパッケージを検出
- **frontendBackendKeys** — フロントエンドファイルへのバックエンド専用キー混入を検出

### PostToolUse フック

- **installValidation** — `npm install` 等の実行後にパッケージ名を npm レジストリで検証し、存在しないパッケージ（slopsquatting）を検出。結果は `~/.codeguard/package-cache.json` に 7 日間キャッシュ
- **dangerousCommands** — `curl | bash`、`rm -rf /`、`chmod 777`、リバースシェル等の危険なコマンドパターンを検出

### CLI

- `codeguard init` — 設定ファイル生成 + フック登録（既存設定のマイグレーション対応）
- `codeguard check <files...>` — 指定ファイルを手動スキャン
- `codeguard doctor` — セットアップ検証 + cold start 計測
- `codeguard uninstall` — フック登録解除
- `codeguard stats` — 過去 7 / 30 日の検出統計
- `codeguard cache refresh` — stale なパッケージキャッシュを更新

### その他

- インライン抑制: `// codeguard-disable-next-line [rule...]`
- Fail-open 設計: フック自体のクラッシュは Claude Code をブロックしない
- ゼロ外部依存（zod のみ、hook.cjs にバンドル済み）
- 統計記録: `~/.codeguard/stats.jsonl` に全検出結果を保存
