# blood-vibe

A modern, featherweight UI coding agent / vibe-coding workspace written in [Blood](https://blood-lang.org/) (`0.0.24`), targeting **Windows 7 Pro x86-64** (`BLOOD_CPU=x86-64`) and Linux x86-64.

Single native binary + `bsqlite` + bundled local HTMX 2 (`assets/htmx.min.js`, `assets/sse.js`, `assets/app.css`). Zero Node.js, Electron, or frontend build step.

## Features
- **1-to-Many App → Projects domain model** (`store.blood`) persisted in SQLite (`bsqlite`)
- **OpenWebUI-inspired HTMX workspace** (`web.blood`, `ui.blood`, `server.blood`):
  - Collapsible 5-tab Left Rail: **Projects | Chats | Files | Runs | Mem** + **Alerts** & **Settings** footer
  - Contextual Right Drawer for file/anchor viewer, workflow stepper, alerts, and memory expansion
  - Per-session **Auto-Approve Edits** and **Auto-Approve Shell** toggles
- **OpenAI-compatible LLM client** (`llm.blood`) for OpenRouter, Ollama, LM Studio, or custom endpoints
- **Jailed Coding Tools** (`tools_fs.blood`, `tools_exec.blood`, `agent.blood`):
  - `list_files` (BFS, vendor/hidden exclusions, line counts, 200-entry cap)
  - `read_file` (1-based ranges, 50 KiB cap, deterministic FNV-1a `ANCHOR§CONTENT` hash line IDs)
  - `edit_file` (non-overlapping anchored `replace` / `insert_after` / `insert_before`, unified diff preview, approval gate, atomic writes)
  - `search_files` (regex, globs, context lines, shared line anchors)
  - `run_shell` (`cmd.exe` default on Windows, `sh` on Linux, approval gate)
- **Jobs, Schedules/Alerts & Custom JSON Workflows** (`runs.blood`):
  - UUID-idempotent background jobs with log files and wake alerts
  - Durable one-shot & recurring schedules (`30s`, `15m`, `2h`, `1d`, `hourly`, `daily`, `weekly`)
  - Declarative JSON statechart workflows loaded from `<project>/.agents/workflows/*.json` and `~/.blood-vibe/workflows/*.json` (plus built-in `diagnose-implement-review` preset)
- **Session-History Memory Search** (`memory.blood`):
  - Lexical `memory_search` (current project or all projects) and paged `memory_expand`

## Run Locally (Linux)
```sh
./scripts/blood-test.sh check
./scripts/blood-test.sh test --dev
./scripts/blood-test.sh build blood_vibe.main -o ./blood-vibe --dev
BLOOD_VIBE_PORT=7878 BLOOD_VIBE_DB=blood-vibe.db ./blood-vibe
# Open http://127.0.0.1:7878
```

## Windows 7 Pro x86-64 Build Notes
1. Cross-emit LLVM IR on Linux/macOS without AVX2:
   ```sh
   BLOOD_CPU=x86-64 ./scripts/blood-test.sh build blood_vibe.main --emit ir --target x86_64-pc-windows-msvc -o ir-win
   ```
2. On Windows (x64 Native Tools prompt with Clang 16+ / `lld-link` and UCRT): link with `ir-win\bootstrap.ps1`, or build natively with `BLOOD_CPU=x86-64 blood build blood_vibe.main -o blood-vibe.exe`.
3. Keep `assets/` next to `blood-vibe.exe`, run `blood-vibe.exe`, and open `http://127.0.0.1:7878` in your browser.
