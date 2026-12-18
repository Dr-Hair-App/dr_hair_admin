# SDUI admin audit

Reviewed 18 December 2026. The goal is to identify UI, functionality, validation, performance and reuse improvements. This report describes the source and test evidence inspected and does not claim production verification.

## Findings in priority order

| Priority | Finding | Evidence and impact | Recommended work |
| --- | --- | --- | --- |
| High | Web ignores overlay audience targeting | `web_app/src/features/home/landing/LandingHero.tsx`, `pickEligibleWebOverlay`, filters platform, trigger and schedule but never checks `targetAudience`. Backend validates the field but the inspected home-layout controller does not enforce patient eligibility. An overlay aimed at a subset can appear to other web visitors. Flutter checks `_matchesSduiAudience`. | Implement audience eligibility with authoritative patient data on web, fail closed when eligibility cannot be determined, and cover anonymous, eligible and ineligible users. |
| High | Editing overlay schedules discards time and timezone | `content-management.tsx` converts existing timestamps using `.slice(0, 10)` and saves the date-only value. The backend accepts timestamps. An unrelated edit can change the campaign schedule. | Preserve original values until changed, add date-time and timezone controls, define exact boundaries and add round-trip tests. |
| High | Date-only schedule differs across clients | Web uses `Date.parse('YYYY-MM-DD')`, interpreted as UTC, while Flutter `DateTime.tryParse` produces local dates. The same campaign can start or end at different instants. | Define a campaign timezone and serialize explicit instants consistently. Test both sides around midnight and timezone offsets. |
| Medium | Web supports only the home-entered event | Admin offers booking, order, wallet and assessment event keys. Web only accepts `home_entry` or `home.entered` in `pickEligibleWebOverlay`, so the other configured event overlays never trigger there. Flutter emits these keys, though delivery when the home listener is absent also needs verification. | Define supported events per platform, connect a persistent event dispatcher or restrict options transparently, and test each event from its real flow. |
| Medium | Overlay errors are harder to correct | Banner errors use inline fields and focus. Overlay schedule, platform, event and layer errors mostly use toasts, and only a subset of serialized colors is validated in the form. | Share field validation and accessible error presentation across all modes and validate every saved property. |
| Medium | Concurrent edits can overwrite the same item | Banner and overlay saves fetch the latest layout just before applying an older editor's values. Revision checks protect the interval after that fetch, but do not detect an earlier concurrent edit to the same item. | Store the opening revision or item fingerprint and offer conflict resolution. Test overlapping and independent edits. |
| Medium | Draft save contracts differ | Banner writes original sections after preview, while overlay writes sections returned by preview. Banner also assumes valid section arrays. | Share the transaction, validate response shapes and use a documented consistent preview-to-save contract. |
| Medium | Picker keyboard accessibility | `figma-color-control.tsx` uses a pointer-only saturation and brightness surface. Hex and hue are accessible, but equivalent picker adjustment is not. | Add labeled keyboard-adjustable saturation and brightness controls and verify with keyboard and assistive technology. |
| Medium | Performance risk needs measurement | `content-management.tsx` owns 3,311 lines of workspace state and canvas pointer movement updates parent state. Object URLs do have cleanup. No measured jank or memory leak has been established. | Profile drag frame times, repeated open/close heap and large image handling before optimizing. Consider isolated editor state and frame batching where traces justify it. |
| Medium | Real integration and client parity coverage | Existing browser tests mock admin APIs. They cover banner editing, bottom-sheet draft, typography and publish confirmation, but not all actual backend, mobile and web presentation paths. | Add isolated real backend round trips, stale-edit tests, device previews and shared platform fixtures. Ensure CI fails if browser tests skip. |
| Low | Unsaved edits and undo | No undo/redo or dirty-state recovery was found in inspected builder code. | Add undo/redo and clear confirmation or recovery for unsaved changes. |

## Reusable components and services

- Share a draft transaction service for load, preview, revision handling, write and errors between `save-banner-draft.ts` and `save-overlay-draft.ts`.
- Share schedule, audience, platform, color, destination and animation validation and field error UI between banner, dialog and sheet. Keep server validation authoritative.
- Extract builder state and inspector sections from `content-management.tsx`, and reuse the existing image upload and object URL lifecycle across layers.
- Continue using the existing `SduiLayerList`, `SduiTypographyControls`, `SduiMotionControls`, `SduiNumberControl` and `SduiDeviceFrame`, which already serve multiple builder modes.
- Share language-neutral SDUI fixtures and behavioral specifications across backend, web and Flutter tests. Do not assume React and Flutter can directly share UI components.

## Verification and limits

The isolated admin test run on 18 December passed 25 of 25 suites. SDUI browser tests use mocked APIs and the fixture can skip browser tests if Chrome fails to start, so a pass alone does not prove live persistence or cross-platform parity. Backend source includes validation for overlays, layers, animation and schedule values. No content was published as part of this review.

A runtime performance trace, long-session heap comparison, real-backend round trip, real-device parity and screen-reader inspection remain unverified. The scheduling and audience findings are based on source paths and need targeted end-to-end reproduction. Further possible improvements include templates, duplication, contrast checks, history and additional device previews after core behavior is consistent.

## Additional verification on web

A focused run of `npx vitest run src/features/home/landing/LandingHero.test.tsx` produced 13 passes and 2 failures. The failures expect the older default hero heading and badge text, while the current component uses different default content. This is evidence of stale assertions or a changed content contract, not proof that SDUI rendering is broken. Reconcile the expected approved copy and update the tests or content accordingly. The inspected suite does not test overlay audience filtering, the listed non-home event triggers, or cross-timezone date boundaries.

## Targeted verification

On 18 December, a temporary jsdom test rendered `LandingHero` with an anonymous session and a mocked published dialog restricted to `assessment_completed`. The dialog appeared, reproducing the web audience issue without making external writes. The temporary test was removed after the observation. The backend command `node --test test/home-layout-publishing.test.js` passed 11 tests, including draft, publish, validation and public resolution using the test repository. This does not establish an HTTP/database round trip or real-device behavior.

## Isolated HTTP, D1 and date parsing checks

An isolated Express harness exercised the actual content controller and repository against a disposable Miniflare D1 database. Preview, draft save and reread, stale-revision rejection, publish and public resolution passed. The harness injects a test user and does not exercise the production authentication middleware, deployed Worker or real data. The test is in `backend/test/home-layout-http-d1-audit.test.js`.

With `TZ=Asia/Kolkata`, JavaScript parsed `2026-12-18` as `2026-12-18T00:00:00Z`, while Dart parsed the same date as local midnight, `2026-12-17T18:30:00Z`. The public backend also filters schedules with JavaScript UTC parsing, so the actual visible result depends on when each client receives or caches the layout. A full delivery-window integration test remains necessary.

## Browser interaction and performance sample

A headless local Chrome run opened the builder using the existing mocked admin fixture. The background-color popover closed with Escape and returned focus to its trigger. Its saturation area reported `tabIndex=-1` and no accessibility role, confirming that area cannot itself be reached through normal keyboard tab order. Hex and hue controls remain available. No page errors were observed during this sample.

Chrome DevTools Protocol `Performance.getMetrics` captured one synthetic drag of 100 pointer steps on the title layer. On this machine and development build, elapsed time was 2,026 ms, with 906 ms cumulative main-thread task time, 504 ms script time and 106 layout operations. Pointer events were driven by Playwright and the API was mocked. This is a diagnostic sample, not a frame-rate benchmark, a production measurement or proof of a leak. Repeat with a production build, representative devices and memory snapshots before setting performance thresholds.

## Viewport review

Local headless Chrome with mocked API data rendered all three builder modes at 1280×800 and 390×800. Document-level horizontal overflow measured zero in each case. Desktop screenshot showed the layer list, canvas and inspector together. At 390px, the banner preview appears before the layer and inspector panels, so editing requires substantial vertical travel.

**High priority — overlay layer list covered at narrow widths.** At 390px, the dialog and bottom-sheet overlay rail and preview occupy the same grid cell. A hit test at the center of the dialog rail's Title button returned the preview scrim rather than the button. The rule `.sdui-overlay-rail { grid-row: 1 }` appears after the responsive `.banner-layer-panel` rule and overrides the intended row. Place the overlay rail and inspector in separate responsive rows or provide a mobile panel switcher, and test that every layer control can be reached by touch and keyboard. The screenshot also showed the floating toolbar overlapping the top of the preview, which merits review at smaller heights.

These are browser viewport simulations, not physical-device tests. Screenshots and temporary test scripts were used for inspection and no content was published.
