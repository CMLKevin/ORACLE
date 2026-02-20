# Quant Operations UX Overhaul Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Transform the webapp into a private, collaborator-ready quant operations console with denser information architecture, stronger controls, and concrete bug fixes across forecast creation, monitoring, and history.

**Architecture:** Keep existing Next.js + Shadcn primitives and data contracts, then refactor key route-level UIs (`/`, `/forecast/[id]`, `/history`, `/settings`) into a unified operational design system. Add deterministic view-model helpers for layer state, execution diagnostics, and multi-outcome explainability so UI remains robust for binary and multi-outcome pipelines.

**Tech Stack:** Next.js 14 App Router, React, TypeScript, TailwindCSS, Radix/Shadcn-style primitives, TanStack Query.

---

### Task 1: Establish design system baseline and shell polish

**Files:**
- Modify: `app/layout.tsx`
- Modify: `app/globals.css`
- Modify: `components/layout/header.tsx`
- Modify: `components/layout/navigation.tsx`
- Modify: `components/layout/footer.tsx`

**Step 1: Add stronger type/visual tokens and shell semantics**
- Introduce refined font pairing and elevated neutral palette tokens.
- Add subtle background/gradient texture and tighter focus states.

**Step 2: Improve navigation density and wayfinding**
- Add stronger active-state navigation semantics and compact metadata hints.
- Keep mobile controls parity with desktop for operations users.

**Step 3: Verify responsive/accessibility behavior**
- Confirm keyboard focus visibility, sticky header behavior, and mobile nav usability.

### Task 2: Redesign New Forecast into a control cockpit

**Files:**
- Modify: `app/page.tsx`
- Modify: `components/forecast/input-form.tsx`
- Modify: `components/forecast/outcome-editor.tsx`

**Step 1: Rework top-level layout for information density**
- Add operation summary cards and explicit pipeline/control context.
- Improve section labels so collaborators can quickly audit assumptions.

**Step 2: Upgrade form control hierarchy**
- Clarify question-type handling, outcome definition quality cues, and execution impacts.
- Replace placeholder advanced settings with actionable operational controls where available.

**Step 3: Harden validation feedback and edge cases**
- Ensure outcome errors are precise (missing labels, duplicates, ordering clarity).
- Keep draft persistence and model settings behavior predictable.

### Task 3: Upgrade Forecast Detail into an execution console

**Files:**
- Modify: `app/forecast/[id]/page.tsx`
- Modify: `components/forecast/multi-outcome-distribution-view.tsx`
- Modify: `components/forecast/pairwise-debate-view.tsx`
- Modify: `components/forecast/outcome-transfer-view.tsx`
- Modify: `components/forecast/multi-outcome-calibration-view.tsx`

**Step 1: Add explicit execution controls and diagnostics**
- Add refresh/autopoll controls, layer-status summaries, and clear processing context.
- Fix tab-state behavior so newly-available results are surfaced coherently.

**Step 2: Improve multi-outcome explainability**
- Add progression visibility (layer shifts), confidence/entropy interpretation, and compact comparative matrices.
- Ensure labels and outcome references are robust when fallback IDs are used.

**Step 3: Preserve binary flow quality**
- Keep binary results first-class and align metadata blocks with quant review workflows.

### Task 4: Rebuild History as a portfolio ledger and fix behavioral bugs

**Files:**
- Modify: `app/history/page.tsx`
- Modify: `components/forecast/history-filters.tsx`
- Modify: `app/api/forecast/route.ts`

**Step 1: Fix row-scoped action behavior and pipeline layer math**
- Track per-row delete pending states.
- Surface accurate total layers in history payload and UI for black-swan-disabled runs.

**Step 2: Increase scanability**
- Add denser row metadata and clearer multi-outcome summaries.
- Improve filter affordances for collaborator review workflows.

### Task 5: Fix settings control bugs and operational clarity

**Files:**
- Modify: `app/settings/page.tsx`

**Step 1: Fix API key hydration bug**
- Hydrate editable key state from stored value and prevent accidental key clearing.

**Step 2: Improve settings transparency**
- Clarify persistence behavior and effective runtime defaults.

### Task 6: Verification and privacy confirmation

**Files:**
- No code changes expected unless defects found

**Step 1: Run verification**
- Run: `npm run lint`
- Run: `npm run build`

**Step 2: Validate repository privacy**
- Run: `gh repo view CMLKevin/PigeonQuanter --json name,visibility,isPrivate,url`

**Step 3: Summarize implemented fixes with file references**
- Document each concrete bug fix and UX upgrade.
