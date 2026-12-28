# CHRONOS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Give owners four independent, resumable workspaces and guided entry.
**Architecture:** Keep Shell, shared business and existing action flows. Persist session metadata alongside runs. One dynamic room and a personal home.
**Tech Stack:** Next App Router, TypeScript, Vitest, Postgres and memory stores.
**Spec:** docs/superpowers/specs/2026-12-27-ruang-kerja-design.md

## Global Constraints
Four module keys blackbox, doppelganger, chronos, domino. Keep Indonesian UI, current tokens and both themes. No automatic approval, no cross-owner history, no calls for home suggestions. Four exchanges per follow-up.

## Review Focus
- Wrong shop handoff or stale version must fail.
- Supplier without target must not propose.
- New session must not inherit old chat.
- Incomplete CSV must stay recoverable.
- Narrow phone navigation and controls must fit.

## 1. Module policies
- [x] Write failing src/lib/agent module tests for no-target investigation/sourcing, risk and tool restrictions. Run vitest.
- [x] Implement RunInput.module?, ingredient? and guarded tools, prompts, rules fallback. Only chronos or legacy may propose. Reuse revision branches for domino. Test and commit.

## 2. Persistence and API
- [x] Test server owner, reset, supersession, session scope, incomplete or stale handoff in memory and SQL.
- [x] Extend store, migration, agent-service and client. Goal accepts module?, ingredient?, sourceId?, changes? (AssumptionChange[]). Persist sessionId (first run id), module, ingredient, sourceId, changes on RunRecord. chronos.sessions(id) returns {sessions: Session[], profile: Profile}. Session fields id (latest run), sessionId, module, title, at, snapshot, sourceId?, status. Profile {started?:boolean,worry?:Worry,rules?:OwnerRules}. chronos.saveProfile(id,profile). Verify both stores and commit.

## 3. Entry, home, guided files
- [x] Test initial/home choice and incomplete file guide. Run vitest.
- [x] Update landing/auth, /beranda, data and Shell. Use existing briefing, monitor, guide, profile, recent sessions. Link /ruang/{module}?run={id}. Check narrow phone. Commit.

## 4. Conversations, reports and integration
- [x] Test filtering and isolation, risk and handoff, then implement shared room, scoped state and report in (workspace). Reuse approval and comparison. Verify two sessions in one room plus handoff, history and data reset.
- [x] Run typecheck, lint, test, build and responsive browser checks. Review changes and update docs, commit.
