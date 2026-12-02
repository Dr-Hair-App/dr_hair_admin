# 005 — Remove frequent dashboard card lifts

- **Status**: TODO
- **Commit**: 3f09e1e
- **Severity**: LOW
- **Category**: Purpose and frequency; cohesion
- **Estimated scope**: 1 file, small

## Problem

Two frequently used Overview cards lift on hover with `transition-all`: KPI action cards and appointment cards. This motion is repeated across daily dashboard use and adds movement to content staff are scanning.

Current classes in `src/features/dashboard/components/dashboard.tsx`:

```tsx
/* 866 */ transition-all duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-md
/* 1238 */ transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-md
```

## Target

- Remove `hover:-translate-y-1` and `hover:-translate-y-0.5`.
- Replace `transition-all` with transitions for `border-color` and `box-shadow` only; keep the existing 200ms duration.
- Keep focus-visible outlines, click targets, labels, border color, and shadow feedback.

## Repo conventions to follow

- The app uses Tailwind utilities for interactive card state and `--ease-standard` in `src/app/globals.css:40–45`.
- Do not add a motion library or change click/keyboard behavior.

## Steps

1. Update the KPI card class in `src/features/dashboard/components/dashboard.tsx:866` to remove vertical translation and name border/shadow transition properties.
2. Apply the same change to appointment cards at `src/features/dashboard/components/dashboard.tsx:1238`.
3. Run `npm run lint`; expect exit code 0. Hover, focus, and activate both card types; confirm focus and navigation still work and the cards stay stationary.

## Boundaries

- Do not change which cards are clickable, their data, or their focus rings.
- Do not add dependencies.
- If the classes differ from commit `3f09e1e`, re-audit before editing.

## Verification

- **Mechanical**: `npm run lint` exits 0; neither selector contains a translate hover utility or `transition-all`.
- **Feel check**: use mouse and keyboard on both card types; hover remains clear through border/shadow changes without moving the information.
- **Done when**: frequent card scanning no longer shifts content and all existing navigation remains accessible.
