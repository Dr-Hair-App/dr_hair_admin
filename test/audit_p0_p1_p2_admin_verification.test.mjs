import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

const read = (relPath) => readFile(new URL(relPath, import.meta.url), "utf8");

describe("P0, P1, P2 Admin UI Audit Verification", () => {
  // ---------------------------------------------------------------------------
  // P0 Audit Verification: Appointment Billing Single Source of Truth & Zero Waiver
  // ---------------------------------------------------------------------------
  it("P0: AppointmentBillingControl avoids null coercion to 0, warns when unconfigured, and enforces zero-fee waiver", async () => {
    const code = await read("../src/features/operations/components/appointment-billing-control.tsx");

    // 1. Must check configured flag and not coerce null to 0
    assert.match(code, /setIsConfigured\(/, "Must track configured state");
    assert.match(code, /setFee\(null\)/, "Must preserve fee as null when unconfigured (avoiding Number(null) to 0)");
    assert.doesNotMatch(code, /setFee\(500\)/, "Must not invent a ₹500 fee when the response omits the configured fee");
    assert.match(code, /reportedConfigured && safeFee !== null/, "A configured flag without a valid fee must still fail closed");
    assert.match(code, /useState<number \| null>\(null\)/, "Must not assume a default fee before the API response");
    assert.match(code, /setIsConfigured\(false\);[\s\S]*setFee\(null\)/, "Must fail closed if the billing read fails");
    assert.match(code, /billingLoadError/, "Must show a recoverable billing-read error");
    assert.match(code, /setReloadBilling\(\(value\) => value \+ 1\)/, "Must provide a retry path after billing-read failure");
    assert.match(code, /Selected · not active/, "Must not label saved payment toggles as active without configured billing");

    // 2. Fee of 0 requires explicit confirmation / zero-fee waiver
    assert.match(code, /zeroFeeWaiverConfirmed/, "Must enforce explicit confirmation for 0 fee");
    assert.match(code, /fee === 0 && !zeroFeeWaiverConfirmed/, "Must block save when fee is 0 and waiver unconfirmed");

    // 3. Validation focuses on first invalid field
    assert.match(code, /feeInputRef\.current\?\.focus\(\)/, "Must focus invalid fee input on validation failure");
    assert.match(code, /feeError/, "Must display inline fee error message");

    // 4. Warning alert shown when unconfigured
    assert.match(code, /Billing Unconfigured|billing settings before booking/i, "Must display unconfigured warning banner");
  });

  it("does not invent a ₹500 fee for historical appointments whose fee was not recorded", async () => {
    const dashboard = await read("../src/features/dashboard/components/dashboard.tsx");
    const patientDetail = await read("../src/features/operations/components/patient-detail-page.tsx");

    assert.doesNotMatch(dashboard, /consultationFee\s*\?\?\s*500/);
    assert.match(dashboard, /booking\.consultationFee == null \? "Not recorded"/);
    assert.doesNotMatch(patientDetail, /consultation_fee[^\n]*\?\s*`₹\$\{appointment\.consultation_fee\}`\s*:\s*"₹500"/);
    assert.match(patientDetail, /"Fee not recorded"/);
  });

  it("P0: Appointment form in OperationsPage blocks paid/pending bookings when unconfigured", async () => {
    const code = await read("../src/features/operations/components/operations-page.tsx");

    // Must check clinicBillingFee before booking
    assert.match(code, /clinicBillingFee == null && appointmentPaymentStatus !== ["']Waived["']/, "Must block paid/pending booking when billing is unconfigured");
    assert.match(code, /Appointment billing is unconfigured/i, "Must display unconfigured toast/warning");
    assert.match(code, /Clinic appointment billing is unconfigured/i, "Must display unconfigured inline alert in modal");
  });

  // ---------------------------------------------------------------------------
  // P0 Audit Verification: Assessment Approvals & Role Permissions
  // ---------------------------------------------------------------------------
  it("P0: PatientAssessmentDetailPage separates doctor approval from operator submission", async () => {
    const code = await read("../src/features/operations/components/patient-assessment-detail-page.tsx");

    // 1. Separate permission flags for doctor review vs operator submission
    assert.match(code, /canDoctorReview\s*=\s*isSuperAdmin\s*\|\|\s*permissions\.includes\(["']assessments\.review["']\)\s*\|\|\s*permissions\.includes\(["']reports\.approve["']\)/, "Doctor review requires an explicit review/approval permission or super-admin access");
    assert.match(code, /canOperatorSubmit\s*=\s*isSuperAdmin\s*\|\|\s*permissions\.includes\(["']hair-tests\.submit["']\)/, "Operator submission requires submission permission or super-admin access");

    // 2. Approve Assessment button is strictly guarded by canDoctorReview
    assert.match(code, /\{canDoctorReview && assessment && assessment\.status !== ["']reviewed["']/, "Approval button must be guarded by canDoctorReview");

    // 3. Submit for Doctor Review button is rendered for canOperatorSubmit
    assert.match(code, /\{canOperatorSubmit && assessment &&/, "Submit button must be guarded by canOperatorSubmit");

    // 4. AI assessment override and clinical recommendations restricted to canDoctorReview
    assert.match(code, /\{overrideOpen && canDoctorReview &&/, "AI override editor must be restricted to canDoctorReview");
    assert.match(code, /\{canDoctorReview && \(\s*<section className=["']card rounded-3xl/m, "Clinical review section must be restricted to canDoctorReview");
  });

  it("P0: PatientAssessmentDetailPage separates Doctor Review status from Care Plan status", async () => {
    const code = await read("../src/features/operations/components/patient-assessment-detail-page.tsx");

    // 1. Doctor Review status badge
    assert.match(code, /Doctor Review: Reviewed/, "Must include Doctor Review: Reviewed status text");
    assert.match(code, /Doctor Review: Pending/, "Must include Doctor Review: Pending status text");

    // 2. Care Plan status badge
    assert.match(code, /Care Plan: Active/, "Must include Care Plan: Active status text");
    assert.match(code, /Care Plan: Not Assigned/, "Must include Care Plan: Not Assigned status text");

    // 3. Separate status badges in header
    assert.match(code, /hasCarePlan/, "Must compute hasCarePlan independently of review status");
    assert.match(code, /isDoctorReviewed/, "Must compute isDoctorReviewed independently of care plan");
  });

  it("P1: AI assessment status normalization and override stage matching", async () => {
    const code = await read("../src/features/operations/components/patient-assessment-detail-page.tsx");

    // 1. normalizeAiStatus ensures unavailable, failed, queued, processing do not show as ready
    assert.match(code, /normalizeAiStatus/, "Must define normalizeAiStatus");
    assert.match(code, /"AI: Ready"/, "Must display 'AI: Ready' strictly when ready");
    assert.match(code, /"AI: Processing"/, "Must display 'AI: Processing' when processing");
    assert.match(code, /"AI: Queued"/, "Must display 'AI: Queued' when queued");
    assert.match(code, /"AI: Failed"/, "Must display 'AI: Failed' when failed");
    assert.match(code, /"AI: Unavailable"/, "Must display 'AI: Unavailable' when unavailable");

    // 2. Stage dropdown normalization
    assert.match(code, /normalizeStageValue/, "Must define normalizeStageValue for stage option matching");
    assert.match(code, /STAGE_OPTIONS/, "Must define STAGE_OPTIONS array");
    assert.match(code, /value=\{normalizeStageValue\(overrideStage\)\}/, "Select must use normalized stage value");

    // 3. Persisted prognosis labels must resolve to a visible option and remain selected.
    assert.match(code, /normalizePrognosisValue/, "Must normalize persisted prognosis labels");
    assert.match(code, /value=\{normalizePrognosisValue\(overridePrognosis\)\}/, "Prognosis select must display the value that will be saved");
    assert.match(code, /good reversibility/, "Must map the previously stored Good reversibility value");
    assert.match(code, /PROGNOSIS_OPTIONS\.map/, "Must render the canonical prognosis options");
  });

  it("P1: Care-plan lifecycle edit and withdraw controls connected to backend endpoints", async () => {
    const code = await read("../src/features/operations/components/patient-assessment-detail-page.tsx");

    // 1. Edit Care Plan modal & endpoint
    assert.match(code, /handleSaveCarePlanEdit/, "Must define handleSaveCarePlanEdit");
    assert.match(code, /\/api\/admin\/treatments\//, "Must call treatments endpoint");
    assert.match(code, /setEditCarePlanOpen\(true\)/, "Must provide control to open Edit Care Plan modal");

    // 2. Withdraw Care Plan modal, confirmation, and endpoint
    assert.match(code, /handleWithdrawCarePlan/, "Must define handleWithdrawCarePlan");
    assert.match(code, /\/withdraw/, "Must call withdraw endpoint");
    assert.match(code, /withdrawReason\.trim\(\)\.length < 8/, "Must enforce 8+ character audit reason for withdrawal");
    assert.match(code, /setWithdrawModalOpen\(true\)/, "Must provide control to open Withdraw confirmation modal");
    assert.match(code, /onAudit\(["']withdrew patient care plan["']/, "Must record audit event when care plan is withdrawn");
  });

  // ---------------------------------------------------------------------------
  // P1 Audit Verification: Review Queue Navigation & Consistency
  // ---------------------------------------------------------------------------
  it("P1: Dashboard navigates directly to tests queue on review card click", async () => {
    const code = await read("../src/features/dashboard/components/dashboard.tsx");

    // On clicking the assessments review metric card, must navigate to 'tests'
    assert.match(code, /onNavigate\(["']tests["']\)/, "Review card must route to 'tests' tab");
  });

  // ---------------------------------------------------------------------------
  // P1 Audit Verification: Inventory Adjustment Direction vs Reason
  // ---------------------------------------------------------------------------
  it("P1: Product inventory adjustments partition reasons by direction and reset on switch", async () => {
    const code = await read("../src/features/commerce/components/products-panel.tsx");

    // Check RECEIVE_REASONS and REMOVE_REASONS
    assert.match(code, /const RECEIVE_REASONS =/, "Must define RECEIVE_REASONS");
    assert.match(code, /const REMOVE_REASONS =/, "Must define REMOVE_REASONS");

    // Check reason reset when switching direction
    assert.match(code, /handleDirectionChange/, "Must handle direction change");
    assert.match(code, /!nextReasons\.includes\(reason\)/, "Must check if reason is incompatible with new direction");
    assert.match(code, /setReason\(nextReasons\[0\]\)/, "Must reset reason to valid default on direction change");
  });

  // ---------------------------------------------------------------------------
  // P2 Audit Verification: Product Publishing Draft Default
  // ---------------------------------------------------------------------------
  it("P2: Product editor defaults to Draft for new products and preserves Active on edit", async () => {
    const code = await read("../src/features/commerce/components/products-panel.tsx");

    // Initial state for new product must be Draft
    assert.match(code, /status:\s*["']Draft["']/, "New products must default to Draft status");
    assert.match(code, /status:\s*product\.status\s*\|\|\s*["']Active["']/, "Existing products must preserve status on edit");
  });

  // ---------------------------------------------------------------------------
  // P2 Audit Verification: Mobile Containment (320px & 390px Viewports)
  // ---------------------------------------------------------------------------
  it("P2: ReceivedPaymentsPanel uses mobile-contained sticky wrapper for empty/error messages", async () => {
    const code = await read("../src/features/operations/components/received-payments-panel.tsx");

    // Must use sticky left-0 and responsive width to contain message in horizontal scroll
    assert.match(code, /sticky left-0/, "Empty/error row must use sticky left-0");
    assert.match(code, /w-\[calc\(100vw-2\.5rem\)\]/, "Must contain width within mobile viewport");
  });

  it("P2: Orders page contains horizontal scroll and sticky empty/loading state", async () => {
    const code = await read("../src/features/operations/components/orders-page.tsx");

    assert.match(code, /table-wrap/, "Table must be wrapped in table-wrap");
    assert.match(code, /sticky left-0/, "Empty/loading message must pin to sticky left-0");
    assert.match(code, /w-\[calc\(100vw-2\.5rem\)\]/, "Must contain width within mobile viewport");
  });

  // ---------------------------------------------------------------------------
  // P2 Audit Verification: Accessible Form Labels & Validation
  // ---------------------------------------------------------------------------
  it("P2: Forms implement accessible labels and aria attributes", async () => {
    const billingCode = await read("../src/features/operations/components/appointment-billing-control.tsx");
    assert.match(billingCode, /htmlFor=["']consultation-fee["']|aria-label/, "Consultation fee input must have accessible label");
    assert.match(billingCode, /role=["']alert["']|aria-describedby/, "Errors must be announced accessibly");
  });
});
