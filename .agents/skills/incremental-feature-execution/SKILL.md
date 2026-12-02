---
name: incremental-feature-execution
description: >-
  Enforces KantaHub's step-by-step cloud upskilling workflow: read state/map docs
  first, confirm scope before writing files, build minimal slices, verify live,
  and sync tracking docs. Use before starting any new phase or feature task.
---

# Incremental Feature Execution Workflow

KantaHub is a hands-on cloud & backend learning project. Never jump ahead or dump large unrequested scaffolds.

## Steps

1. **Orient First:** Read [`PROJECT_STATE.md`](../../PROJECT_STATE.md) and [`DIRECTORY_MAP.md`](../../DIRECTORY_MAP.md) to confirm what already exists and what the current active step is.
2. **Confirm Scope:** If the next task is not yet explicitly approved—or if requirements are ambiguous—summarize the minimal next slice (file list + purpose) and ask the user for approval before writing files.
3. **Build Minimal Slice:** Create/edit only the approved files. Preserve existing documentation and never touch real `.env` secrets.
4. **Explain Plainly:** Summarize what each created/updated file or command does and why it exists in the cloud architecture.
5. **Verify Live:** Run or provide the exact verification command (healthcheck, SQL query, API curl, or socket test) and report only observed results.
6. **Sync Docs:** Update [`PROJECT_STATE.md`](../../PROJECT_STATE.md) and [`DIRECTORY_MAP.md`](../../DIRECTORY_MAP.md) after the step is completed.
