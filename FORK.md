# Fork workflow

This fork (`tiomat/opencode`) tracks `sst/opencode` and carries fork-local features that are not proposed upstream.

## Branches

- `dev` — pure mirror of `upstream/dev`. Fast-forward only; never commit here.
- `vp/local` — integration branch: `dev` plus every fork-local patch, merged with `--no-ff`. Build and run from here.
- Feature branches (`idle-compaction`, `vp/mobile-patches`, …) — one branch per patch, based on `dev`. Merge into `vp/local`; keep them around so a patch can be updated, reverted, or re-merged independently.

## Sync upstream

```sh
git fetch upstream dev
git push origin upstream/dev:dev        # fast-forward the mirror
git checkout vp/local
git merge dev                           # resolve conflicts once; rerere remembers resolutions
git push origin vp/local
```

`rerere.enabled` is set in this clone so repeated conflict resolutions are replayed automatically.

## Add or update a patch

```sh
git checkout -b <patch> dev             # or update an existing patch branch
# ...work, commit...
git checkout vp/local
git merge --no-ff <patch>
git push origin vp/local <patch>
```

Fork-local features stay on the fork: no upstream PRs for them. Upstream-worthy fixes go through normal PRs to `sst/opencode:dev` from a branch based on `dev`.

## Fork-local features

Upstream replaced the SolidJS web/desktop client (`packages/app`, `packages/session-ui`,
`packages/gui-plugins`) with OpenCode (Rune) in `packages/desktop`. The fork's old web patches — the slim
mobile touch dock, the PWA/service-worker fixes, the GUI presence reporter and the GUI
`navigation.footer` slot — lived in those packages and are gone with them; the Rune web app is
upstream's. The server-side presence endpoint, the TUI presence reporter and the core idle-compaction
scheduler stay.

- **Idle compaction and warming handoff.** Upstream removed its own idle compaction experiment
  (`#74413`); the fork carries the whole feature on top of `dev`: idle summaries inside
  `SessionCompaction` (`precompute`/`resume`, flag `idle_compaction`), cache TTL reporting in
  `SessionUsage`/`aisdk`, and the process-local presence-lease scheduler
  (`packages/core/src/session/idle-compaction.ts`). The fork also adds the ephemeral
  `session.warming.handoff` event from the warming plugin and uses a 100k
  `compaction.idle.min_tokens` floor. The TUI reports open tabs via
  `@opencode/client/solid`'s `createPresence`; the Rune web app does not report presence yet, so a
  session open only in Rune Web holds no lease. Returning user input cancels the handoff.
  Design: `specs/v2/idle-compaction.md`. Commit `feat(core): hand off warming to idle compaction`.
  When merging `dev`, keep upstream's `EmptyResponse` retry and compaction fixes alongside the fork's
  idle code in `compaction.ts`, `runner/llm.ts`, `runner/step.ts`, `runner/publish-stream-event.ts`.
- **File links in the TUI.** A markdown link to a local file in a transcript used to fail with
  «Only http and https links can be opened in the browser». Now `[report.md](report.md)` opens the
  file in `$OPENCODE_FILE_APP` (default `Zed`), resolving relative paths against the session
  directory; the system handler is the fallback for formats the app cannot open. `OPENCODE_FILE_APP=`
  (empty) always uses the system handler. Commit `feat(tui): open local file links from the transcript`.
- **Legacy `/app` URLs.** The Solid web app lived at `/app`; the Rune shell serves from the root so its relative
  asset URLs resolve. The CLI redirects `/app` and `/app/*` to `/` and the matching root path, keeping installed
  home-screen apps and old bookmarks working. Commit `feat(cli): move the legacy /app URL to the Rune shell`.
- **TUI hotkeys on the Russian layout.** Terminals without kitty's alternate-key reporting send Cyrillic
  letters without the base QWERTY key; `packages/tui/src/context/cyrillic-layout.ts` maps them to their
  physical key so key sequences such as `ctrl+x l` work on ЙЦУКЕН. Commit `tui: keybinds work on the Russian layout`.
- **Archive/unarchive sessions in the TUI list.** `ctrl+shift+a` toggles archived sessions in the picker,
  `ctrl+g` archives the highlighted session, `<leader>A` (or `/archive`) archives the current one;
  archiving a running session is refused. Commit `feat(tui): archive and unarchive sessions in the session list`.
- **Model in the subagents tab.** Each subagent row shows the model it runs on, with the thinking variant
  in parentheses. Commit `feat(tui): show the session model in the subagents tab`.
- **TUI `navigation.footer` plugin slot.** The plugin slot remains at the bottom of the vertical TUI
  session rail (the GUI slot left with the Solid app). Commit `feat(plugin): add navigation.footer slot to both session sidebars`.
- **opencode-go model filter.** Models disabled for the Go key's workspace in Console are marked disabled
  in the catalog, like the Console selection for the main opencode account. Commit
  `feat(core): filter opencode-go models by the Go key's Console selection`.
- **Continue truncated answers and reasoning.** When a provider stream drops mid-answer or mid-reasoning,
  the runner continues the cut response instead of leaving a partial reply; cuts inside a tool call are
  retried without a continuation nudge. Commits `fix(core): continue answers cut off by a dropped stream`
  and `fix(core): continue reasoning cut off by a dropped stream`.
- **Upstream version in User-Agent.** Fork builds keep their preview version for display and service
  identity, but advertise the upstream version in User-Agent headers so provider gateways accept the
  client. Commit `fix(cli): present the upstream version in user-agent headers`.
- **Search pages under the output cap.** Codemode search pages stop at 20 KB of item JSON and report
  `remaining`/`next`, so large `limit` requests no longer overflow the tool-output cap and hide
  `next.offset`; `detail: compact` returns one-line signatures without parameter docs. Commit
  `fix(codemode): keep search pages under the output cap`.
- **Full-match-safe ID patterns.** Schema id prefix checks emit anchored `^prefix[\s\S]*?$` patterns
  instead of bare prefixes, so providers enforcing full-match JSON Schema patterns (Alibaba DashScope)
  no longer truncate IDs during constrained tool-call generation. Commit
  `fix(schema): emit full-match-safe ID patterns for constrained decoding`.

## Build and service

The background service (phone, TUI, web) runs the fork binary built from `vp/local`; the build channel is `vp-local` (service registration `service-vp-local.json`). The web UI is the Rune Web bundle from `packages/desktop/target/web`, embedded into the same binary and served at `/`; `/app` and `/app/*` redirect to it.

Building the web bundle (first run compiles the whole Rune workspace for wasm and takes a while):

```sh
cd packages/desktop && pwsh scripts/web.ps1 -NoServe     # -> target/web
```

Needs Homebrew `powershell`, `rustup target add wasm32-unknown-unknown --toolchain 1.99.1` (the
workspace pins that toolchain in `packages/desktop/rust-toolchain.toml`), and `wasm-bindgen-cli` at
the `Cargo.lock` version (`cargo install wasm-bindgen-cli --version 0.2.129 --locked`). In a
non-login shell Homebrew's `rust` shadows rustup's proxy and silently builds with the wrong toolchain;
put the proxy first: `export PATH="$HOME/.cargo/bin:/opt/homebrew/opt/rustup/bin:$PATH"`. CI builds the
same bundle and passes it through `OPENCODE_WEB_DIR`. Without a bundle the CLI build fails on purpose;
`--skip-web-ui` builds a headless binary with no `/app`.

The current Rune pin slightly exceeds the release size budgets (`app_bg.wasm` 33.83 MiB raw / 10.11 MiB
Brotli vs 33.5 / 10.0). When `web.ps1` stops at the budget check after a successful build, rerun with
`WASM_BUDGET_RAW_MB=36 WASM_BUDGET_BR_MB=11`, or inspect the staged `packages/desktop/target/web.next`
before moving it into place.

- `~/dev/machine/bin/opencode-fork-upgrade` — sync upstream into `vp/local`, rebuild, restart the service (breaks live agent sessions).
- `~/dev/machine/bin/opencode-fork-check` — weekly reminder when the fork or the binary is stale.
- `opencode` in PATH is the `~/dev/machine/bin/opencode` wrapper around the fork binary.

Do not build the service binary from another branch: the channel guard in `packages/cli/script/build.ts` refuses it (override `OPENCODE_FORCE_CHANNEL=1` only for intentional test builds).

## Development loop

Iterate on the fork without breaking the running service:

1. Edit on `vp/local` (or a patch branch, then merge — see above).
2. Check from the package directory: `bun typecheck`, tests via `bun run script/test.ts test/<file>` (never from repo root).
3. If `packages/desktop` changed, rebuild the Rune Web bundle: `cd packages/desktop && pwsh scripts/web.ps1 -NoServe` (see above).
4. Build: `cd packages/cli && bun run build --single` (a few minutes).
5. Verify the build landed: `grep -c '<a string your change introduced>' packages/cli/dist/cli-darwin-arm64/bin/opencode` and check the binary mtime. Builds do update the binary; when in doubt, grep it instead of blaming caching.
6. Restart safely: `~/dev/machine/bin/opencode-fork-restart` — kills stale fork TUIs, restarts the service, waits for `/app`. Never use a bare `vpa restart opencode` while a fork TUI is open (see Pitfalls).
7. Verify the service: `/` serves the Rune shell (200) and `/app` redirects to it (302); `OPENCODE_FLAGS` is present in the service env (`ps eww -p <pid>`); live logs via `vpa logs opencode`.

The restart breaks live agent sessions (they run through this service); clients reconnect on their own. A restart issued from inside an agent session interrupts that session's tool call — expected; verify health afterwards. A background shell containing the restart is cancelled with the service's process tree: restart in a separate foreground call, then start captures.

## Pitfalls (dead loops already hit)

- **Registration loop.** A fork TUI keeps the old build in memory. After a rebuild + restart its version mismatches the service, and ensure→replace overwrites the service registration — the agent service dies, the supervisor restarts it, the TUI replaces it again («managed service registration replaced»). `opencode-fork-restart` kills stale TUIs first; a bare `vpa restart` does not. Reopen TUIs after the restart.
- **Stale log file.** `~/.local/share/opencode/log/opencode.log` can freeze at the previous run's timestamp after a restart; grepping it shows old decisions (e.g. a flag-off that no longer exists in the binary). Use `vpa logs opencode` for live output.
- **Flag shadowing.** A project config's `experimental` block shadows the global one entirely (latest-wins). The wrapper's `OPENCODE_FLAGS` env override is the reliable enablement; verify it in the service env, not in config files.
- **Idle-compaction test never fires.** The session must be genuinely idle for ~TTL − 90s (3.5 min for a 5m TTL) with a presence lease (open in a TUI tab — Rune Web does not report presence yet). Any user message or assistant processing blocks it; API reads do not. Don't chat with the test session while waiting — watch `vpa logs opencode` for the `idle compaction` line and the session's compaction marker instead.
- **Debugging blind.** Before removing diagnostic logging, capture one full idle window with it; after a rebuild, confirm the marker string is in the binary. Most "it doesn't work" rounds here were stale logs or an unverified build, not the feature.
- **Missing web bundle.** `bun run build` refuses without `packages/desktop/target/web` (or `OPENCODE_WEB_DIR`). `--skip-web-ui` builds a headless binary with no Rune Web UI (`/` and `/app` unavailable) — the phone UI dies silently until the next real build. The wasm32 target must be added to the workspace's pinned toolchain, not just the default one.

## Feature flags

Flags default on only in `local`/`dev` build channels, so fork-local features are off in `vp-local` builds unless enabled explicitly. Two gotchas:

- A project config's `experimental` block shadows the global one entirely (`Config.latest` is latest-wins per key). A repo with its own `experimental` (e.g. this repo's `part_rows`) silently drops globally set flags.
- The env override `OPENCODE_FLAGS` beats config and is immune to that shadowing. The `~/dev/machine/bin/opencode` wrapper exports `OPENCODE_FLAGS=idle_compaction` (appending to any existing value), so both the service and every client launched through the wrapper get the flag.
