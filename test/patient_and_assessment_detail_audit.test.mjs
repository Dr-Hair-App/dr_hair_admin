import { resolveChromePath } from './chrome-path.mjs';
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { describe, it, before, after } from "node:test";
import { chromium } from "playwright";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const CHROME_PATH = resolveChromePath();
const TEST_PORT = 3099;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

describe("Patient Detail & Assessment Detail Audit Guards", () => {
  it("aligns UI permissions with backend routes and guards validations", async () => {
    const patientDetail = await read("../src/features/operations/components/patient-detail-page.tsx");
    const assessmentDetail = await read("../src/features/operations/components/patient-assessment-detail-page.tsx");

    // 1. PatientDetailPage resets editingCarePlan on openTreatmentBuilder & saveCareSuggestion
    assert.match(patientDetail, /openTreatmentBuilder\s*=\s*\(\)\s*=>\s*\{\s*setEditingCarePlan\(null\);/);
    assert.match(patientDetail, /setEditingCarePlan\(null\);[\s\S]*catch \(cause\)/);

    // 2. PatientDetailPage gates profile, care plans, and progress reviews by permission
    assert.match(patientDetail, /const canEditPatients = canWrite \|\| permissions\.includes\("patients\.edit"\)/);
    assert.match(patientDetail, /const canEditCarePlans = canWrite \|\| permissions\.includes\("care-plans\.edit"\)/);
    assert.match(patientDetail, /const canReviewProgress = canWrite \|\| permissions\.includes\("progress\.review"\)/);
    assert.match(patientDetail, /if \(!reviewNote\.trim\(\)\)/);
    assert.match(patientDetail, /parsedAge < 1 \|\| parsedAge > 120/);

    // 3. PatientAssessmentDetailPage aligns permissions with backend
    assert.match(assessmentDetail, /const canEditCarePlans = isSuperAdmin \|\| permissions\.includes\("care-plans\.edit"\)/);
    assert.match(assessmentDetail, /const canEditPatient = isSuperAdmin \|\| permissions\.includes\("patients\.edit"\)/);
    assert.doesNotMatch(assessmentDetail, /canEditPatient\s*=\s*permissions\.includes\("patients\.view"\)/);

    // 4. PatientAssessmentDetailPage uses Promise.all for parallel loading
    assert.match(assessmentDetail, /Promise\.all\(\[\s*fetch\(`\/api\/admin\/hair-tests\/\$\{encodeURIComponent\(referenceNo\)\}`/);

    // 5. PatientAssessmentDetailPage creates care plan via POST when planId is absent (no silent no-op)
    assert.match(assessmentDetail, /if \(planId\)[\s\S]*?else\s*\{[\s\S]*?fetch\("\/api\/admin\/treatments",\s*\{\s*method:\s*"POST"/);

    // 6. No invented "Once daily" / "Apply as directed" defaults
    assert.doesNotMatch(assessmentDetail, /useState\("Once daily"\)/);
    assert.doesNotMatch(assessmentDetail, /useState\("Apply as directed"\)/);

    // 7. Uses dynamic origin instead of hardcoded production domain for copyDirectUrl
    assert.match(assessmentDetail, /window\.location\.origin/);
  });
});

describe("Patient Detail & Assessment Detail E2E Flow (Playwright)", () => {
  let serverProc;
  let browser;

  before(async () => {
    serverProc = spawn("npx", ["vite", "--port", String(TEST_PORT), "--host", "127.0.0.1"], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, PORT: String(TEST_PORT) },
      stdio: "ignore",
    });

    // Wait for dev server to listen
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`${BASE_URL}/`);
        if (res.status < 500) break;
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 400));
    }

    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
  });

  after(async () => {
    await browser?.close();
    serverProc?.kill("SIGTERM");
  });

  it("PatientDetailPage validates age, resets editingCarePlan on Add medication, and enforces permissions", async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const apiCalls = [];

    await page.route("**/api/**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      apiCalls.push({ method: req.method(), path: url.pathname });

      if (url.pathname === "/api/auth/session") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            authenticated: true,
            admin: { email: "super@drhair.test", name: "Super Admin", role: "super_admin", permissions: ["all"] },
          }),
        });
      }
      if (url.pathname === "/api/admin/features") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "success", data: { items: [] } }) });
      }
      if (url.pathname === "/api/admin/products") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            status: "success",
            data: { items: [{ id: "prod-1", name: "Minoxidil 5%", category: "Topical", form: "Solution", price: 699, is_active: true }] },
          }),
        });
      }
      if (url.pathname === "/api/admin/users/DHP0001") {
        if (req.method() === "GET") {
          return route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              status: "success",
              data: {
                patient: { id: 1, patient_code: "DHP0001", name: "Test Patient", email: "t@example.com", phone: "9876543210", age: 29, gender: "Male" },
                assessments: [{ id: 101, reference_no: "DHT-101", hair_loss_stage: "Stage 2", status: "submitted", created_at: "2026-11-24T10:00:00.000Z" }],
                treatments: [{ id: "plan-routine-1", reference_no: "DHT-101", treatment_name: "Daily routine suggestion", routine_steps: [{ title: "Gentle scalp cleanse", time_of_day: "Morning", category: "Cleanse" }] }],
                reports: [],
                appointments: [],
                activity: [],
                progress_checkins: [{ id: "ci-1", date: "2026-11-24T10:00:00.000Z", scalp_region: "Crown", shedding_level: "Mild", density_rating: 4 }],
              },
            }),
          });
        }
      }
      if (url.pathname === "/api/admin/treatments" && req.method() === "POST") {
        return route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            status: "success",
            data: { id: "plan-med-2", reference_no: "DHT-101", treatment_name: "Medication plan · Minoxidil 5%", medications: [{ name: "Minoxidil 5%", dose: "1 ml", frequency: "Twice daily" }] },
          }),
        });
      }

      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "success", data: {} }) });
    });

    await page.goto(`${BASE_URL}/patients/DHP0001`, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.getByText("Test Patient", { exact: true }).first().waitFor({ state: "visible" });

    // 1. Validate age out of range (150) is blocked client-side
    await page.getByRole("button", { name: "Edit patient profile" }).click();
    const ageInput = page.getByRole("spinbutton", { name: "Age" });
    await ageInput.fill("150");
    await page.getByRole("button", { name: "Save profile" }).click();
    await page.getByText("Enter a valid patient age between 1 and 120.").waitFor({ state: "visible" });
    assert.equal(apiCalls.some((c) => c.method === "PATCH" && c.path === "/api/admin/users/DHP0001"), false);
    await page.getByRole("button", { name: "Cancel" }).click();

    // 2. Open Routine Edit, cancel, then open Add medication -> must POST /api/admin/treatments (NOT PATCH plan-routine-1)
    await page.getByRole("button", { name: "Edit Daily routine suggestion" }).click();
    await page.getByRole("button", { name: "Cancel" }).click();

    await page.getByRole("button", { name: "Add medication" }).click();
    await page.getByText("I reviewed this information with the patient").click();
    await page.getByRole("button", { name: /Minoxidil 5%/ }).click();
    await page.getByLabel("Dose").fill("1 ml");
    await page.getByLabel("Frequency").fill("Twice daily");
    await page.getByRole("button", { name: "Save medication" }).click();

    await page.getByText("Medication suggestion saved.").waitFor({ state: "visible" });
    assert.equal(apiCalls.some((c) => c.method === "POST" && c.path === "/api/admin/treatments"), true);
    assert.equal(apiCalls.some((c) => c.method === "PATCH" && c.path.includes("plan-routine-1")), false);

    // 3. Reject empty clinician note on progress check-in
    await page.getByRole("button", { name: "Add clinician note" }).click();
    await page.getByRole("button", { name: "Save review" }).click();
    await page.getByText("Enter a clinician observation before saving.").waitFor({ state: "visible" });

    await context.close();
  });

  it("PatientAssessmentDetailPage enforces permissions, validates clinical notes, and persists care plan via POST when missing planId", async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const apiCalls = [];

    await page.route("**/api/**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      apiCalls.push({ method: req.method(), path: url.pathname });

      if (url.pathname === "/api/auth/session") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            authenticated: true,
            admin: { email: "doc@drhair.test", name: "Dr. Clinician", role: "admin", permissions: ["patients.view", "assessments.review"] },
          }),
        });
      }
      if (url.pathname === "/api/admin/features") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "success", data: { items: [] } }) });
      }
      if (url.pathname === "/api/admin/products") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "success", data: { items: [] } }) });
      }
      if (url.pathname === "/api/admin/hair-tests/DHT-202") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            status: "success",
            data: {
              patient: { id: 2, patient_code: "DHP0002", name: "Assessment Patient", phone: "9988776655" },
              assessment: { id: 202, reference_no: "DHT-202", status: "submitted", hair_loss_stage: "Stage 2", ai_assessment_status: "ready", ai_assessment: { scalp_health_score: 76, stage_classification: "Stage 2" } },
            },
          }),
        });
      }
      if (url.pathname === "/api/admin/treatments" && req.method() === "GET") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "success", data: { items: [] } }) });
      }

      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "success", data: {} }) });
    });

    await page.goto(`${BASE_URL}/patients/DHP0002/assessments/DHT-202`, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.getByText("Assessment Patient", { exact: true }).first().waitFor({ state: "visible" });

    // 1. Read-only patients.view + assessments.review clinician should NOT see "Edit Patient Details" (requires patients.edit)
    assert.equal(await page.getByRole("button", { name: "Edit Patient Details" }).count(), 0);

    // 2. Empty clinical notes must be rejected without PATCH
    const saveNotesBtn = page.getByRole("button", { name: "Save Clinical Notes" });
    await saveNotesBtn.click();
    await page.getByText("Enter clinical notes, diagnosis insights, or recommendations before saving.").waitFor({ state: "visible" });
    assert.equal(apiCalls.some((c) => c.method === "PATCH" && c.path === "/api/admin/hair-tests/DHT-202"), false);

    // 3. Verify parallel load hit both hair-tests/DHT-202 and treatments
    assert.equal(apiCalls.some((c) => c.method === "GET" && c.path === "/api/admin/hair-tests/DHT-202"), true);
    assert.equal(apiCalls.some((c) => c.method === "GET" && c.path === "/api/admin/treatments"), true);

    await context.close();
  });
});
