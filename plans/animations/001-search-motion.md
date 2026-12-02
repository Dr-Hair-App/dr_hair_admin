# 001 — Remove motion from keyboard search

- **Status**: TODO
- **Commit**: 3f09e1e
- **Severity**: HIGH
- **Category**: Purpose and frequency; performance
- **Estimated scope**: 1 file, small

## Problem

The global `⌘K` / `Ctrl+K` shortcut opens a command-style search palette, but the popup is animated. The search control also animates its width with `transition-all` for 300ms. The shortcut is keyboard initiated and frequent, and the width transition triggers layout.

`src/features/shared/components/header-search.tsx:456–462` currently includes:

```tsx
"hidden sm:flex items-center gap-2.5 rounded-full border bg-white/95 px-3.5 py-1.5 shadow-xs transition-all duration-300 ease-out",
isOpen
  ? "w-80 md:w-96 lg:w-[440px] border-slate-300 shadow-sm"
  : "w-56 md:w-64 lg:w-72 border-slate-200/90 hover:border-slate-300",
```

`src/features/shared/components/header-search.tsx:569–573` currently gives the palette `animate-in fade-in slide-in-from-top-2 duration-200`.

## Target

- Remove the `animate-in`, `fade-in`, `slide-in-from-top-2`, and `duration-200` utilities from the conditional palette container. Opening and closing by keyboard should update immediately.
- Remove `transition-all`, `duration-300`, and `ease-out` from the desktop search wrapper. Keep the existing width classes and visual states; their width change should be immediate.
- Do not change the shortcut, focus handling, query behavior, popup position, or search result rendering.

## Repo conventions to follow

- This interface uses Tailwind utility classes and no motion library in the search component.
- Keep the existing `isOpen` conditional rendering and all focus/escape behavior in `header-search.tsx`.
- Global reduced-motion handling is in `src/app/globals.css:1298–1300`; this plan removes motion for this high-frequency action rather than relying on that override.

## Steps

1. In `src/features/shared/components/header-search.tsx`, remove the desktop search wrapper's catch-all width transition utilities.
2. In the same file, remove entry animation utilities from the palette container.
3. Run `npm run lint` from `admin_panal/`; expect exit code 0.
4. In the browser, open search with `⌘K` and `Ctrl+K`, close with Escape, and open by clicking. Confirm focus and closing still work and the palette appears immediately in every case.

## Boundaries

- Do not modify API fetching, shortcut registration, search data, or popup markup.
- Do not add dependencies or replace the search component.
- If these exact utilities or class branches have changed since commit `3f09e1e`, stop and re-audit before editing.

## Verification

- **Mechanical**: `npm run lint` exits 0.
- **Feel check**: repeat keyboard open/close several times; the popup must not move or fade, and focus must still land in the intended input.
- **Done when**: both keyboard and click paths preserve their existing behavior with no popup or width animation.
