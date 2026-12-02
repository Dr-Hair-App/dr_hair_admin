# 003 — Stop animating chart and progress dimensions

- **Status**: TODO
- **Commit**: 3f09e1e
- **Severity**: MEDIUM
- **Category**: Performance; purpose and frequency
- **Estimated scope**: 3 files, small

## Problem

The commerce chart animates bar height and changes saturation on hover; the product wizard animates a progress bar's width; the shared tab indicator animates width and height. These are layout-affecting dimensions on data or navigation surfaces.

Current declarations:

```css
/* src/app/globals.css:809 */
transition: transform 260ms cubic-bezier(.2,.8,.2,1), width 220ms cubic-bezier(.2,.8,.2,1), height 220ms cubic-bezier(.2,.8,.2,1), opacity 120ms ease;
/* src/app/globals.css:897–898 */
transition: height .25s ease, filter .15s ease;
/* src/app/globals.css:1568 */
transition: width 0.35s cubic-bezier(0.16, 1, 0.3, 1);
```

The sales bar's height is set from report data in `src/features/commerce/components/commerce-overview.tsx:68`; the wizard progress fill is rendered in `src/features/commerce/components/products-panel.tsx:1637`.

## Target

- `.admin-tab-indicator`: keep its spatial movement and opacity transition, but remove width and height from its transition and from `will-change`. Its measured size may update immediately as the active tab changes.
- `.sales-bar`: remove the height transition and `.sales-bar:hover` saturation change. Data bars should display their values without decorative motion.
- `.product-stepper-progress-fill`: change the dynamic progress representation from animated width to `transform: scaleX(progressPercent / 100)` with `transform-origin: left`; set the element's base width to `100%`. `progressPercent` is the existing 25/50/75/100 value in `products-panel.tsx:1095–1096`.
- Do not add a motion library or animate the underlying data values.

## Repo conventions to follow

- Shared motion tokens are in `src/app/globals.css:40–45`.
- The global reduced-motion rule is in `src/app/globals.css:1298–1300`; preserve its behavior and add no new motion system.
- The commerce overview maps API buckets to bars in `src/features/commerce/components/commerce-overview.tsx`; the wizard derives progress in `src/features/commerce/components/products-panel.tsx`.

## Steps

1. In `src/app/globals.css`, remove width/height transitions and `will-change: width` from `.admin-tab-indicator`; retain transform at 220ms and opacity at 120ms.
2. In `src/app/globals.css`, remove the height transition and hover filter from `.sales-bar`.
3. In `src/features/commerce/components/products-panel.tsx`, change the progress fill's dynamic width style to a clamped `scaleX` transform value; set `transform-origin: left` and base width `100%` in CSS.
4. In `src/app/globals.css`, remove the progress fill's width transition and add a transform transition using `--motion-base` and `--ease-standard`; honor reduced motion by dropping transform movement while retaining the static progress state.
5. Run `npm run lint`; expect exit code 0. Open commerce and advance/back through all wizard steps. Confirm the chart reports the same data and progress reaches 25%, 50%, 75%, and 100% in the four steps.

## Boundaries

- Do not change active-tab measurement, chart data, wizard step order, or progress calculation semantics.
- Do not add dependencies.
- If the progress value is not a normalized ratio at commit `3f09e1e`, stop and inspect the calculation before changing it.

## Verification

- **Mechanical**: `npm run lint` exits 0; confirm no `height` transition remains on `.sales-bar` and no width/height transition remains on `.admin-tab-indicator` or `.product-stepper-progress-fill`.
- **Feel check**: switch tabs repeatedly and verify the indicator still follows the active tab; advance and reverse wizard steps; check the chart on desktop and narrow mobile widths. Toggle reduced motion and confirm progress state remains legible and updates instantly.
- **Done when**: bars and progress no longer animate layout dimensions, the active indicator only moves/fades, and report and wizard state values remain unchanged.
