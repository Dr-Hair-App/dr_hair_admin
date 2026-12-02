# Admin Overview polish design

## Intent

Make the Dr. Hair admin Overview easier to scan during clinic work by removing a generic greeting, improving KPI label and number hierarchy, and reducing oversized card corners. Preserve the dashboard's clinical and operational data.

## Goals

- Give the Overview a stable, context-first title.
- Improve label and metric readability without changing data or navigation.
- Keep card geometry consistent across desktop and mobile.
- Retain the existing Dr. Hair navy and teal identity.

## Non-goals

- Reworking other admin pages, the navigation model, or the sign-in screen.
- Changing data, actions, permissions, APIs, or patient workflows.
- Implementing motion changes in source. The requested motion audit is read-only; its follow-up work is documented in `plans/animations/`.

## Constraints

- Continue using the existing React/TypeScript components, CSS, and Tailwind utilities.
- Add no dependencies.
- Preserve all Overview sections and their order.
- The local Worker preview requires `ADMIN_PUBLIC_URL`, which is not configured in this workspace; do not add local secrets for this review.

## Approaches

1. **Focused Overview polish (chosen):** update the shared page heading and only the Overview's KPI/card typography and radii. This improves the first operational screen with low regression risk.
2. **Global admin restyle:** revise all dashboard and feature-page typography, colors, and card styles. This has wider impact and needs separate per-screen review.
3. **Sign-in redesign:** work on the unauthenticated landing page. It does not improve the daily admin workflow requested here.

The focused Overview polish was selected as the smallest useful change. Product character is **clinical, calm, precise**; the visual world is a well-organized clinic workstation. The clinic work queues and patient activity remain the main data moments, with teal used only for meaningful state.

## Builder choices

- Use “Overview” and “Clinic activity today” for the default page heading.
- Apply the softer page-heading weight to Overview only; other admin pages retain their existing heading weight.
- Use sentence-case, medium-weight KPI labels; use semibold tabular figures.
- Use 16px card corners for dashboard cards at all viewport sizes.
