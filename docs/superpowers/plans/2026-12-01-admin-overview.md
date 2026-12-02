# Admin Overview polish Implementation Plan

> **For agentic workers:** Use `superpowers:executing-plans` for native execution. This plan records the completed focused UI pass.

**Goal:** Improve the admin Overview's scanability while preserving its data, sections, and interactions.

**Architecture:** Keep the current `AdminShell` and `Dashboard` components. Change shared Overview copy in the shell and apply typography/radius changes only to Overview KPI and card elements.

**Tech Stack:** React, TypeScript, Tailwind CSS, and `src/app/globals.css`.

**Spec:** `docs/superpowers/specs/2026-12-01-admin-overview-design.md`

## Global Constraints

- Preserve every Overview section, action, and data binding.
- Add no dependencies or motion changes.
- Retain the Dr. Hair navy and teal palette.
- No API, backend, permission, or patient-data changes.

## Review Focus

- Empty or unavailable dashboard values: labels must remain legible.
- Long KPI labels: retain wrapping and line clamping.
- Narrow mobile viewport: keep existing grid behavior and readable labels.
- Navigation to/from Overview: title must remain stable and other page titles unchanged.
- Data updates: tabular number styling must not change values or trend text.

---

### Task 1: Overview heading and metric hierarchy

**Files:**
- Modify: `src/features/shared/components/admin-shell.tsx`
- Modify: `src/features/dashboard/components/dashboard.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Consumes: existing `AdminShell` page title map and `Dashboard` KPI content.
- Produces: unchanged component and data interfaces; updated default Overview copy and presentation.

- [x] Replace the default Overview greeting with “Overview” and its subtitle with “Clinic activity today”; remove the greeting-only name derivation.
- [x] Use semibold page-heading and KPI-number weights, sentence-case medium KPI labels, and tabular figures.
- [x] Change the Overview's large cards to 16px corners and apply a medium card-title weight.
- [x] Run `npm run lint` in `admin_panal/` and inspect `git diff --check`.

**Verification:** `npm run lint` passed. `git diff --check` passed. A screenshot check was not possible: Playwright's browser binary is not installed, and the Worker reports missing `ADMIN_PUBLIC_URL` for its full local configuration.
