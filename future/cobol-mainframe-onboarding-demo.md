# Future: COBOL / Mainframe Systems Dev Onboarding Demo

## Goal
Build an interactive onboarding demo layered on top of `blood-vibe` tailored specifically for a veteran COBOL / mainframe systems developer (ISPF / TSO / JCL / SDSF / CICS mental model).

## Concept Mapping (Mainframe → blood-vibe)
- **Dataset / PDS Member** → **Project & Files Tab** (`list_files`, `read_file` with deterministic line numbers + hash anchors `12:a3f1§...`, like ISPF EDIT line numbers with checksum safety).
- **ISPF Edit + Confirm** → **Anchored `edit_file` + Inline Diff Approval Card** (inspect exact unified diff before committing, or toggle per-session auto-approve).
- **JCL Job Card & Multi-Step PROC** → **Custom JSON Workflow** (`.agents/workflows/*.json`, e.g. `COMPILE -> APPROVE -> LINKEDIT -> VERIFY` with `{{step.output}}` passing between steps and human approval gates).
- **JES2 / SDSF Spool & Output Queue** → **Runs Tab & Right Drawer** (managed background jobs with UUID idempotency, live log files, process-tree cancel, and scheduled batch wakes).
- **WTO / Console Operator Alerts** → **Alerts Footer & Scheduled Notifications** (app-wide alerts across all concurrent projects).
- **Past Change Tickets / Runbooks** → **Memory Tab** (`memory_search` / `memory_expand` over archived sessions).

## Demo Flow Ideas
1. Seed a tiny sample project (e.g., a mock batch payroll/ledger COBOL or Blood program with an intentional rounding/truncation bug).
2. Walk the user through:
   - Opening the project in the **Projects** tab (1-to-many workspace).
   - Inspecting the source in **Files** and asking the agent to explain the batch logic.
   - Reviewing an inline **Diff Approval Card** to fix the bug.
   - Triggering a custom **JSON Workflow** (like a 3-step JCL PROC with an operator approval gate) and watching it in **Runs**.
   - Searching **Memory** for the decision made earlier.
