# blood-vibe — UX Surface & Figma Design Brief

## 1. Product Vision & Constraints
- **What it is:** A modern, featherweight, OpenWebUI-inspired **local coding agent / vibe-coding workspace** compiled to a single native binary in [Blood](https://blood-lang.org/), serving an HTMX 2 web UI.
- **Target hardware & browsers:** Windows 7 Pro x86-64 laptop (primary viewport **1366×768**, secondary **1600×900** and **1920×1080**) running older Chromium/WebView2 (109+) or Firefox ESR (115+).
- **Visual feel:** Calm, high-signal, dark-first developer workspace (with clean light-mode tokens). Crisp typography, generous breathing room for chat & code diffs, zero visual clutter.
- **CSS constraints:** Standard CSS Grid & Flexbox, CSS custom properties, no heavy animations or backdrop-blur that lag on integrated laptop GPUs.

---

## 2. Information Architecture (1-to-Many App → Projects)
Everything lives in one app process managing **0..N Projects concurrently**:
- **Chats (Sessions)** *(default landing tab)*: Active & archived conversations. A session can belong to a **Project** or be **No Project (General)**.
- **Projects**: Registered local repositories (`name`, `root_path`, `default_shell` e.g. `cmd.exe`, optional default model). Clicking a project opens a **Project Dashboard** in the main pane.
- **Files**: Live `cwd`-jailed file tree of a project (sorted, line counts, vendor dirs excluded). Clicking a file opens it in the **Right Drawer** with deterministic hash line anchors (`12:a3f1§...`).
- **Runs**: Unified execution hub across all projects — **Custom JSON Workflows** (templates + active/past runs), **Managed Background Jobs** (logs + status + stop), and **Scheduled Alerts / Session Wakes**.
- **Memory (`Mem`)**: Fast lexical search over archived session history (`Current Project` or `All Projects`), expanding hits in the **Right Drawer**.
- **Settings** *(footer)*: Strictly divorced into two tabs:
  - **Providers** (connections & API keys only — plus Pi upstream provider presets).
  - **Models** (registered models + **Role Assignments**: `chat`, `compaction`, `summarization`, `session_title`).

---

## 3. Core Shell Layout (2-Column + Contextual Right Drawer)

```text
┌───────────────────┬──────────────────────────────────────────────┬────────────────────────┐
│ LEFT RAIL (~260px)│ CENTER STAGE (#center-stage)                 │ RIGHT DRAWER (toggle)  │
│ (collapsible)     │                                              │ (closed by default on  │
│ [b] blood-vibe [☰]│ Top Bar:                                     │  <=1440px screens)     │
├───────────────────┤   [Project Pill / No Project] / Session Title│                        │
│ Chats|Proj|Files  │   [model-badge]  [⋯]  [⚙]  [Workflows]       │ Header: Title     [×]  │
│ |Runs|Mem         ├──────────────────────────────────────────────┤                        │
├───────────────────┤                                              │ Contextual content:    │
│                   │ Scrollable Stream (#chat-stream)             │ • File viewer (line    │
│ Active Tab List   │  • User message bubbles                      │   numbers & anchors)   │
│ (#rail-content)   │  • Assistant markdown + syntax code blocks   │ • Workflow stage       │
│                   │  • Live streaming token output (SSE/WS)      │   stepper + logs       │
│                   │  • Compact collapsible Tool-Call Pills       │ • Alerts & app-wide    │
│                   │  • Inline Diff Approval Cards                │   pending approvals    │
│                   │    (unified diff + [Approve] [Reject])       │ • Job log tail         │
│                   │  • Inline Workflow Progress Cards            │ • Memory expansion     │
│                   ├──────────────────────────────────────────────┤                        │
│                   │ Composer:                                    │                        │
│                   │  [Textarea: Enter=send, Shift+Enter=newline] │                        │
│                   │  [@ Attach]  [Thinking...]  [Stop]  [Send]   │                        │
├───────────────────┤                                              │                        │
│ 🔔 Alerts (2) ⚙   │                                              │                        │
└───────────────────┴──────────────────────────────────────────────┴────────────────────────┘
```

---

## 4. Detailed Screen & Component Inventory (for Figma Frames)

### Frame A — Active Chat View (Default Landing State, 1366×768)
- **Left Rail (`Chats` tab active):**
  - `+ New Chat` primary/secondary button at top.
  - List of active sessions: Title (2-line clamp max, never clipped awkwardly), small project pill (`No Project` or project name), subtle hover/inline actions: **Archive** icon and **Delete (`×`)** icon.
  - Footer toggle inside list: `Show archived` / `Show active` (archived items show `Unarchive` + `×`).
- **Center Stage Top Bar:**
  - **Breadcrumb:** `[Project Name]` (clickable → opens Project Dashboard) `/` `Session Title` — or `[No Project]` `/` `Session Title`.
  - **Right actions:** compact current model chip (e.g. `deepseek-v4.1-flash`), **`⋯`** (opens **Move to Project** modal), **`⚙`** (opens **Session Settings** modal), and `Workflows` button (opens Right Drawer).
- **Message Stream (`#chat-stream`):**
  - **User message:** clean, distinct alignment/tint.
  - **Assistant message:** clean markdown prose, fenced code blocks with copy button, streaming cursor/indicator while tokens arrive.
  - **Tool-Call Pill (`.tool-pill`):** compact single-line summary (`read_file src/main.blood:1-80 ✓`, `list_files ✓`) expandable to view raw output.
  - **Inline Diff Approval Card (`.diff-card`):** shown whenever `edit_file` or `run_shell` needs approval (or for visibility in auto-approve mode): file path / command header, red/green unified diff lines (`.diff-del`, `.diff-add`), and prominent **`[Approve]`** / **`[Reject]`** buttons.
  - **Inline Workflow Stepper Card (`.wf-stepper`):** horizontal/compact stage pills (`diagnose ✓ → approve ● → implement → review`) clickable to open full workflow drawer.
- **Composer:**
  - Multi-line textarea (`Enter` sends, `Shift+Enter` newline).
  - Toolbar: hint (`Enter to send · Shift+Enter newline · @file · /workflow`), `@ Attach` button, subtle `Thinking…` loading indicator, `Stop` button, and primary `Send` button.

### Frame B — Project Dashboard View (`#center-stage` when a Project is clicked)
- Header: Project name, monospace `root_path`, shell badge (`cmd.exe`), default model badge, **`⚙ Project Settings`** button, **`+ New Chat`** button.
- Stats strip: Active Jobs count, Pending Approvals count, Sessions count.
- Project's active sessions list (click any session to jump straight into chat).

### Frame C — Left Rail Tabs (All 5 States)
1. **Chats:** `+ New Chat`, session list with project pills + Archive/Delete actions, `Show archived` toggle.
2. **Projects:** `+ Add Project`, project cards showing name, `root_path` (truncated cleanly), live active-jobs/approvals dot, **`⚙`** settings button, and quick `Chats` / `Files` / `+ Chat` actions (wrapped cleanly across 2 rows so nothing clips at 260px!).
3. **Files:** Project selector (if multiple projects), scrollable file tree with directory icons, file names, and right-aligned line counts. Clicking opens file in Right Drawer.
4. **Runs:**
   - *Workflow Templates* (built-in `diagnose-implement-review` + custom `.agents/workflows/*.json`) with `▶ Run` button.
   - *Active & Recent Workflow Runs* (status pill: `running`, `awaiting_approval`, `completed`).
   - *Background Jobs* (status dot, group name, exit code).
   - *Schedules* (upcoming alerts & session wakes).
5. **Mem:** Search input (`name="q"`), `All Projects` checkbox, hit cards with session title, role badge, timestamp, and 2–3 line snippet.

### Frame D — Contextual Right Drawer (`#right-drawer`)
- **File Viewer:** file path header, monospace code block with line numbers + hash anchors (`12:a3f1§`), copy/attach button.
- **Workflow Run Inspector:** full vertical stage stepper, current state badge, context variables JSON/key-value viewer, and action bar (`[Step]`, `[Approve]`, `[Reject]`, `[Cancel]`).
- **Alerts & Pending Approvals:** app-wide unread alerts list + `[Mark all read]`, plus cross-project pending approval cards with `[Approve]` / `[Reject]`.
- **Memory Expansion:** full historical message text, surrounding replies, and `[Next page]` pagination button.

### Frame E — Modals (`#modal-root`, all dismissible via `×`, `Cancel`, backdrop click, or `Escape`)
1. **Settings → Providers:**
   - Configured Providers list (Name, Base URL, masked API key `sk-1…`, Delete).
   - **`+ Add New Provider`** button (reveals form inline: Name, Base URL, API Key — no model fields!).
   - **Upstream Presets (Pi Catalog)** chip grid (OpenRouter, OpenAI, DeepSeek, Mistral, Groq, Cerebras, xAI, Fireworks, Together, NVIDIA NIM, Hugging Face, Vercel AI Gateway, Ollama, LM Studio) — clicking pre-fills the form.
2. **Settings → Models:**
   - **Role Assignments** table for 4 roles: `Chat (default)`, `Compaction`, `Summarization`, `Session Title` — each with the **Searchable Model Picker** + `Save`.
   - **Registered Models** list (Provider badge, model ID, optional label, Delete) + **`+ Add Model`** button.
3. **Session Settings (`⚙` in Chat Top Bar):**
   - **Model Override** (Searchable Model Picker).
   - **Auto-Approve Toggles:** `Auto-approve edits` and `Auto-approve shell`.
   - **Rename Session** input + **`Auto-title`** button.
   - **Danger / Lifecycle:** `Archive` and `Delete` session.
4. **Project Settings (`⚙` on Project):**
   - Name, Root Path, Default Shell (`cmd.exe` / `sh`), Default Model (Searchable Model Picker), Archive / Delete project.
5. **Move to Project (`⋯` in Chat Top Bar):**
   - Section 1: Select existing project (or `No project (General)`) + **`Move`**.
   - Section 2: Quick **"Create new project & move here"** (`Name`, `Root Path`, `Default Shell`) + **`Create & Move`**.
6. **Add Project** & **Attach File** modals.

### Frame F — Reusable Custom Component: Searchable Scrollable Model Picker (`.model-picker`)
- Trigger button displaying current `Provider / model-id` + `▾` caret.
- Popover menu with auto-focused **type-to-search** input (`Search models...`).
- Scrollable list (`max-height: 220px`, slim scrollbar) of selectable model options with selected state highlight and `"No matching models"` empty state.

---

## 5. DOM / HTMX Integration Contract (for Clean Port-Back)
When exporting CSS/HTML from Figma back into `blood-vibe`:
- Preserve these landmark IDs: `#app-shell` (`.rail-collapsed`, `.drawer-open`), `#rail-content`, `#center-stage`, `#chat-stream`, `#right-drawer`, `#drawer-content`, `#modal-root`, `#alerts-badge`.
- Keep all styling in `assets/app.css` using CSS variables (`--bg`, `--surface`, `--surface-elevated`, `--border`, `--text`, `--text-muted`, `--accent`, `--danger`, `--success`) supporting both dark (default) and `@media (prefers-color-scheme: light)`.
- Keep component class names aligned (`.left-rail`, `.rail-tabs`, `.rail-tab`, `.rail-list-item`, `.top-bar`, `.breadcrumb`, `.chat-stream`, `.message`, `.tool-pill`, `.diff-card`, `.wf-stepper`, `.composer`, `.model-picker`, `.modal-overlay`, `.modal-card`).
