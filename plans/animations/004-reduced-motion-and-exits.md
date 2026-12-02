# 004 — Respect reduced motion and ease exits

- **Status**: TODO
- **Commit**: 3f09e1e
- **Severity**: MEDIUM
- **Category**: Accessibility; easing and duration
- **Estimated scope**: 1 file, small

## Problem

`src/app/globals.css:1298–1300` applies a global `0.01ms` duration to every animation and transition. This removes useful feedback instead of keeping gentle opacity/color changes and dropping movement. Modal and toast exits at `src/app/globals.css:612`, `626`, and `742` use `cubic-bezier(.4, 0, 1, 1)`, an ease-in curve that delays the response.

Current declarations:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { scroll-behavior: auto !important; animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
}
.modal-backdrop.is-closing { animation: fade-out .16s cubic-bezier(.4, 0, 1, 1) forwards; }
.modal.is-closing { animation: modal-out .16s cubic-bezier(.4, 0, 1, 1) forwards; }
.toast.is-closing { animation: toast-out .16s cubic-bezier(.4, 0, 1, 1) forwards; }
```

## Target

- Under `prefers-reduced-motion: reduce`, remove translation/scale movement while retaining opacity/color feedback at `180ms var(--ease-standard)`. Keep `scroll-behavior: auto`.
- Change the three exit keyframes to use the existing `var(--ease-standard)` curve at their current 160ms duration. Do not change entry behavior or toast timing.
- Ensure modal, toast, and ordinary transitions still honor reduced motion without turning all UI motion to zero.

## Repo conventions to follow

- Shared tokens are `--motion-base: 180ms` and `--ease-standard: cubic-bezier(.22,1,.36,1)` in `src/app/globals.css:40–45`.
- Reduced-motion rules already appear in `src/app/globals.css`; consolidate only if the exact selectors remain safe to combine.

## Steps

1. Rework the global reduced-motion rule in `src/app/globals.css` to disable movement/scale and keep opacity/color feedback at the existing 180ms standard curve.
2. Change `.modal-backdrop.is-closing`, `.modal.is-closing`, and `.toast.is-closing` to `var(--ease-standard)`; retain `0.16s` duration and existing keyframes.
3. Run `npm run lint`; expect exit code 0. In the browser, toggle reduced motion and inspect modal, toast, and page transitions.

## Boundaries

- Do not change modal close triggers, focus handling, toast dismissal timing, or animation keyframe destinations.
- Do not add dependencies.
- If the global reduced-motion rule has changed since commit `3f09e1e`, re-evaluate every selector before editing.

## Verification

- **Mechanical**: `npm run lint` exits 0; reduced-motion rules contain no universal `.01ms` duration override.
- **Feel check**: with normal motion, each exit remains short and responsive; with reduced motion, movement/scale is absent while opacity/color feedback remains understandable.
- **Done when**: users who prefer reduced motion retain readable feedback and modal/toast exits no longer start slowly.
