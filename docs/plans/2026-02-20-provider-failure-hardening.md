# Provider Failure Hardening Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Eliminate systemic Layer 1 search collapse when upstream providers reject request parameters or become temporarily unavailable.

**Architecture:** Introduce provider-aware error parsing and capability negotiation in `lib/openrouter.ts`, add failover/cooldown routing for web-research models, and add Layer 1 circuit-breakers that stop futile loops when all searches are failing. Surface deterministic diagnostics into logs and propagated error messages so operators can take corrective action.

**Tech Stack:** Next.js 14, TypeScript, OpenRouter Chat Completions API, ORACLE Layer pipeline.

---

### Task 1: Parse provider error payloads and classify failures

**Files:**
- Modify: `lib/openrouter.ts`

### Task 2: Disable unsupported native structured output automatically

**Files:**
- Modify: `lib/openrouter.ts`

### Task 3: Add web-research model failover and cooldown

**Files:**
- Modify: `lib/openrouter.ts`
- Modify: `lib/models.ts`

### Task 4: Add Layer 1 circuit-breakers for systemic search failure

**Files:**
- Modify: `lib/oracle/types.ts`
- Modify: `lib/oracle/layer1-decomposition.ts`

### Task 5: Verify reliability and compatibility

**Files:**
- Modify (if needed): `docs/CONFIGURATION.md`

**Validation:**
- `npm run lint`
- `npm run build`
- Manual live probe of `callWebResearchModel` against selected and fallback models.
