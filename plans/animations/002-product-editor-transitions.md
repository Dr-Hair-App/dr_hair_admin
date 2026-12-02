# 002 — Constrain product editor transitions

- **Status**: TODO
- **Commit**: 3f09e1e
- **Severity**: MEDIUM
- **Category**: Performance; interruptibility; cohesion
- **Estimated scope**: 1 file, small

## Problem

Several frequently used product editor controls use `transition: all`, which can animate properties beyond the intended visual feedback. Their current declarations are in `src/app/globals.css`:

```css
/* 1437 */ transition: all 0.16s cubic-bezier(0.2, 0.8, 0.2, 1);
/* 1610 */ transition: all 0.16s ease;
/* 1648 */ transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
/* 1680 */ transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
/* 1731 */ transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
/* 1845 */ transition: all 0.15s ease;
```

These belong to `.product-editor-tab`, `.quick-select-chip`, `.shipping-preset-btn`, `.clinical-builder-card`, `.media-dropzone`, and `.product-media-row .row-action`, respectively.

## Target

- Replace each `transition: all` with only the properties that its state rules change.
- Use the existing `--motion-fast` (`140ms`) and `--ease-standard` tokens from `src/app/globals.css:40–45`; do not introduce another easing token.
- Preserve focus rings, selected and dragging states, and press states. Do not animate layout properties.
- For `.quick-select-chip`, `.shipping-preset-btn`, and `.media-dropzone`, remove the 1px hover lift and use color, border, and shadow feedback only. Keep direct press feedback if it remains within the existing 0.95–0.98 scale range.

## Repo conventions to follow

- Motion tokens are defined at the root of `src/app/globals.css:40–45`.
- Controls use state classes such as `.active`, `.is-dragging`, and `:hover`; preserve those selectors and behavior.

## Steps

1. Replace the `.product-editor-tab` transition with transitions for background color, text color, border color, and shadow only.
2. Replace `.quick-select-chip` transitions with background color, border color, text color, and transform only if retained for press feedback.
3. Replace `.shipping-preset-btn` transitions with background color, border color, and shadow; remove hover translation.
4. Replace `.clinical-builder-card` transitions with border color and box-shadow.
5. Replace `.media-dropzone` transitions with border color, background color, and box-shadow; remove hover translation while retaining drag-state styling.
6. Replace `.product-media-row .row-action` transitions with the properties its hover rules actually change; remove hover translation.
7. Run `npm run lint`; expect exit code 0. Manually exercise each control and confirm selected, focus-visible, hover, press, and drag states still read clearly.

## Boundaries

- Do not alter product data, step navigation, validation, upload behavior, or controls' hit targets.
- Do not add dependencies.
- If selectors or states differ from commit `3f09e1e`, stop and re-audit before editing.

## Verification

- **Mechanical**: `npm run lint` exits 0; search this file for remaining `transition: all` in the six selectors above and expect none.
- **Feel check**: use mouse and keyboard to test tabs, chips, presets, dropzone, and row actions. Verify there is no layout movement and drag feedback still appears promptly.
- **Done when**: each transition names only its actual feedback properties and all existing interaction states remain visible.
