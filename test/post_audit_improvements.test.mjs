import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

const read = (relPath) => readFile(new URL(relPath, import.meta.url), "utf8");

describe("Post-Audit Sprint: Improvements Verification", () => {
  // ---------------------------------------------------------------------------
  // 1. Mobile Header Title Sync (UI/UX)
  // ---------------------------------------------------------------------------
  it("Item 1: mobile-admin-header title syncs dynamically and does not show stale Patient record title", async () => {
    const code = await read("../src/features/shared/components/admin-application.tsx");

    // headerTitle must only be 'Patient record' or 'Assessment detail' if the active page is actually patients
    assert.match(
      code,
      /headerTitle=\{[^}]*(page === ["']patients["']|initialPatientId && page === ["']patients["'])[^}]*\}/m,
      "headerTitle must guard patient record title by checking that the active page is patients",
    );
  });

  // ---------------------------------------------------------------------------
  // 2. Stripped Tab Labels on <= 640px (Responsiveness)
  // ---------------------------------------------------------------------------
  it("Item 2: globals.css does not hide tab labels on <= 640px mobile viewports", async () => {
    const css = await read("../src/app/globals.css");

    // Must not have display: none on .admin-tab--compact-mobile .admin-tab-label
    assert.doesNotMatch(
      css,
      /\.admin-tab--compact-mobile\s+\.admin-tab-label\s*\{[^}]*display:\s*none/m,
      "Must not hide tab labels with display: none on compact mobile tabs",
    );
  });

  // ---------------------------------------------------------------------------
  // 3. Missing /payments Route (404 Bug)
  // ---------------------------------------------------------------------------
  it("Item 3: /payments route is registered in validPanelKeys and handled in AdminApplication", async () => {
    const pageRoute = await read("../src/app/[panel]/page.tsx");
    assert.match(
      pageRoute,
      /validPanelKeys:\s*readonly\s*string\[\]\s*=\s*\[[^\]]*["']payments["'][^\]]*\]/m,
      "validPanelKeys in [panel]/page.tsx must include 'payments'",
    );

    const appCode = await read("../src/features/shared/components/admin-application.tsx");
    assert.match(
      appCode,
      /case\s+["']payments["']:/,
      "AdminApplication must handle case 'payments':",
    );
  });

  // ---------------------------------------------------------------------------
  // 4. Route Aliasing /accounts & /patient-accounts (UX Flow)
  // ---------------------------------------------------------------------------
  it("Item 4: /accounts and /patient-accounts are registered in validPanelKeys and aliased", async () => {
    const pageRoute = await read("../src/app/[panel]/page.tsx");
    assert.match(
      pageRoute,
      /["']accounts["']/,
      "validPanelKeys must include 'accounts'",
    );
    assert.match(
      pageRoute,
      /["']patient-accounts["']/,
      "validPanelKeys must include 'patient-accounts'",
    );

    const appCode = await read("../src/features/shared/components/admin-application.tsx");
    assert.match(
      appCode,
      /case\s+["']accounts["']:|case\s+["']patient-accounts["']:/,
      "AdminApplication must alias 'accounts' and 'patient-accounts'",
    );
  });

  // ---------------------------------------------------------------------------
  // 5. Create Admin Account Validation & Focus (Form UX)
  // ---------------------------------------------------------------------------
  it("Item 5: Create admin account form validates required fields and focuses first invalid input", async () => {
    const code = await read("../src/features/admin-users/components/admin-account-management.tsx");

    // 1. Must validate name and email before submitting
    assert.match(code, /name\.trim\(\)/, "Must validate name");
    assert.match(code, /email\.trim\(\)/, "Must validate email");

    // 2. Must autofocus on invalid field or set focus on name input
    assert.match(
      code,
      /nameInputRef|\.focus\(\)|#new-admin-name/,
      "Must focus the first invalid input on validation failure",
    );
  });
});
