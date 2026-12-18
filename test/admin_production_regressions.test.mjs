import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

describe("Admin production regression guards", () => {
  it("does not claim a public deletion request was submitted without a submission endpoint", async () => {
    const page = await read("../src/app/delete-account/page.tsx");
    assert.doesNotMatch(page, /fetch\s*\(/);
    assert.doesNotMatch(page, /Deletion Request Received|logged in our compliance queue/i);
    assert.match(page, /does not currently submit or log deletion requests/i);
    assert.match(page, /public website does not submit deletion requests/i);
    assert.match(page, /authenticated deletion operation/i);
    assert.match(page, /clinical reports, treatment records, hair assessments, and appointments are retained/i);
    assert.match(page, /support@drhair\.in/i);
    assert.doesNotMatch(page, /Firebase|MongoDB|Cloudflare|NMC|CGST|7 business days|7 working days|7-day|within 24 hours|offline clinical safe|purge cycle/i);
  });

  it("explains that reports cannot be shared until malware scanning passes", async () => {
    const page = await read("../src/features/operations/components/hair-tests-page.tsx");
    assert.match(page, /Reports can stay private, but patient sharing is blocked until a clean scan is available/);
  });

  it("keeps unavailable AI assessments out of the ready state and queue totals", async () => {
    const page = await read("../src/features/operations/components/hair-tests-page.tsx");
    const types = await read("../src/features/operations/types.ts");
    const detail = await read("../src/features/operations/components/patient-assessment-detail-page.tsx");
    const patientDetail = await read("../src/features/operations/components/patient-detail-page.tsx");
    assert.match(page, /t\.ai_assessment[\s\S]{0,180}=== "unavailable"\s*\?\s*"unavailable"/);
    assert.match(page, /unavailableAiCount/);
    assert.match(page, /AI unavailable/);
    assert.match(types, /"unavailable"/);
    assert.match(detail, /if \(aiObj\?\.ai_status === "unavailable"\) return "unavailable"/);
    assert.match(patientDetail, /unavailable: "AI unavailable"/);
  });

  it("labels a report visible only when shared, cleanly scanned, and not deleted", async () => {
    const page = await read("../src/features/operations/components/patient-detail-page.tsx");
    assert.match(page, /const patientCanView = isShared && report\.scanning_status === "clean" && !report\.deleted_at/);
    assert.match(page, /Visible to patient/);
    assert.match(page, /not visible \(/);
    assert.match(page, /scanning_status\?: "not_scanned" \| "clean"/);
  });

  it("does not infer assessment review or AI readiness from an unrelated care plan", async () => {
    const page = await read("../src/features/operations/components/patient-detail-page.tsx");
    assert.match(page, /const status = String\(viewedAssessment\.status \|\| "submitted"\)/);
    assert.match(page, /const isReviewed = status === "reviewed"/);
    assert.doesNotMatch(page, /details\.treatments\.some\(\(t\) => t\.reference_no === viewedAssessment\.reference_no\)/);
    assert.match(page, /nestedAiStatus === "unavailable"\s*\?\s*"unavailable"/);
    assert.match(page, /clinician_review_required: "Clinical review required"/);
    assert.match(page, /isReviewed \? "Reviewed"/);
  });

  it("shows accessible patient-name validation and uses one atomic diet-plan write", async () => {
    const page = await read("../src/features/operations/components/patient-detail-page.tsx");
    assert.match(page, /profileValidationAttempted/);
    assert.match(page, /required=\{field\.key === "name"\}/);
    assert.match(page, /aria-required=\{field\.key === "name" \? true : undefined\}/);
    assert.match(page, /aria-invalid=\{showNameError \|\| undefined\}/);
    assert.match(page, /id="patient-name-error"[\s\S]*?Enter the full name of the patient/);
    assert.doesNotMatch(page, /fetch\(`\/api\/admin\/users\/\$\{patientId\}\/diet-plan`/);
  });

  it("exposes edit and reasoned withdrawal for saved routine and diet plans", async () => {
    const page = await read("../src/features/operations/components/patient-detail-page.tsx");
    assert.match(page, /aria-label=\{`Edit \$\{treatment\.treatment_name\}`\}[\s\S]*?openRoutineBuilder\(treatment\)/);
    assert.match(page, /aria-label=\{`Edit \$\{treatment\.treatment_name\}`\}[\s\S]*?openDietBuilder\(treatment\)/);
    assert.match(page, /method: editing \? "PATCH" : "POST"/);
    assert.match(page, /\/withdraw`/);
    assert.match(page, /withdrawalReason\.trim\(\)\.length < 5/);
    assert.match(page, /Its history is retained/);
  });

  it("connects patient export to the permission-gated API and escapes spreadsheet formulas", async () => {
    const page = await read("../src/features/dashboard/components/dashboard.tsx");
    assert.match(page, /permissions\.includes\("patients\.export"\)/);
    assert.match(page, /fetch\("\/api\/admin\/exports\/patients"/);
    assert.match(page, /if \(\/\^\[=\+\\-@\\t\\r\]\/\.test\(text\)\) text = `'\$\{text\}`/);
    assert.match(page, /text\/csv;charset=utf-8/);
    assert.doesNotMatch(page, /Clinical export is a demo action/);
  });

  it("labels banner controls and keeps required-field errors visible and focused", async () => {
    const content = await read("../src/features/content/components/content-management.tsx");
    const textControl = await read("../src/features/content/components/sdui-text-control.tsx");
    assert.match(content, /SduiTypographyControls/);
    assert.match(textControl, /htmlFor=\{controlId\}/);
    assert.match(content, /id="content-category"/);
    assert.match(content, /id="content-publishing-status"/);
    assert.match(content, /selectedBannerLayer === "cta"/);
    assert.match(content, /htmlFor="banner-target-route"/);
    assert.match(content, /htmlFor="banner-starts-at"/);
    assert.match(content, /htmlFor="banner-ends-at"/);
    assert.match(content, /id="content-media-url"/);
    assert.match(content, /role="alert"/);
    assert.match(content, /requestAnimationFrame\(\(\) => document\.getElementById\(controlId\)\?\.focus\(\)\)/);
  });

  it("opens banners in a full-screen responsive builder with a live preview and persisted layout controls", async () => {
    const content = await read("../src/features/content/components/content-management.tsx");
    const preview = await read("../src/features/content/components/banner-preview-editor.tsx");
    const styles = await read("../src/app/globals.css");
    assert.match(content, /activeTab === "banners" \? `banner-builder-modal/);
    assert.match(content, /<BannerPreviewEditor/);
    assert.match(content, /heightPercent: formBannerHeightPercent/);
    assert.match(content, /sortOrder: formSortOrder/);
    assert.match(content, /backgroundColor: formBackgroundColor/);
    assert.match(content, /contentAlignment: formContentAlignment/);
    assert.match(content, /ctaPosition: formCtaPosition/);
    assert.match(preview, /id="banner-live-preview"/);
    assert.match(preview, /onPreviewDeviceChange\("mobile"\)/);
    assert.match(preview, /onPreviewDeviceChange\("tablet"\)/);
    assert.match(preview, /onPointerMove=\{updateGesture\}/);
    assert.match(preview, /heightPercent: number/);
    assert.match(preview, /-100/);
    assert.match(styles, /\.banner-builder-layout\s*\{[^}]*grid-template-columns/);
    assert.match(styles, /@media \(max-width: 900px\)[\s\S]*?\.banner-builder-layout/);
  });

  it("preserves SDUI metadata in the draft payload and canvas editing contracts", async () => {
    const content = await read("../src/features/content/components/content-management.tsx");
    const preview = await read("../src/features/content/components/banner-preview-editor.tsx");
    const styles = await read("../src/app/globals.css");
    assert.match(preview, /onBadgeChange/);
    assert.match(content, /banner-inspector-panel/);
    assert.match(preview, /onPreviewDeviceChange\("web"\)/);
    assert.match(preview, /data-banner-layer-id=\{id\}/);
    assert.match(preview, /aria-label="Add layer"/);
    assert.match(content, /modeSwitch=\{scope === "home"/);
    assert.match(styles, /\.sdui-workspace-modal \.modal-head\s*\{\s*display:\s*none/);
    assert.match(preview, /e\.nativeEvent\.stopPropagation\(\)/);
    assert.match(styles, /\.banner-layer-panel\s*\{[^}]*grid-column:\s*1/);
    assert.match(styles, /\.banner-builder-preview\s*\{[^}]*grid-column:\s*2/);
    assert.match(styles, /\.banner-builder-fields\.banner-inspector-panel\s*\{[^}]*grid-column:\s*3/);
    for (const field of [
      "backgroundType",
      "backgroundColorEnd",
      "gradientAngle",
      "gradientStopStart",
      "gradientStopEnd",
      "gradientCenterX",
      "gradientCenterY",
      "richTextTitle",
      "titleColor",
      "subtitleColor",
      "badgeColor",
      "badgeTextColor",
      "ctaColor",
      "ctaTextColor",
      "secondaryCtaLabel",
      "secondaryActionUrl",
      "heightPercent",
      "mediaAssets",
      "layers",
    ]) {
      assert.match(content, new RegExp(`\\b${field}:`), `Banner draft must preserve SDUI field ${field}`);
    }
  });

  it("derives report patient names without synchronously resetting records in an effect", async () => {
    const page = await read("../src/features/operations/components/hair-tests-page.tsx");
    assert.match(page, /const recordsWithPatientNames = useMemo/);
    assert.match(page, /patientsListRef\.current = live;\s*setPatientsList\(live\)/);
    assert.doesNotMatch(page, /useEffect\(\(\) => \{\s*patientsListRef\.current = patientsList;[\s\S]{0,600}setRecords/);
  });

  it("does not invent inventory for new or legacy products", async () => {
    const panel = await read("../src/features/commerce/components/products-panel.tsx");
    assert.match(panel, /stock:\s*0/);
    assert.match(panel, /stock:\s*product\.stock\s*\?\?\s*0/);
    assert.doesNotMatch(panel, /stock:\s*100|stock:\s*product\.stock\s*\?\?\s*100/);
  });

  it("requires confirmed parcel dimensions instead of silently applying sample shipping sizes", async () => {
    const panel = await read("../src/features/commerce/components/products-panel.tsx");
    assert.match(panel, /shippingProfile:\s*\{\s*weightKg:\s*0,\s*lengthCm:\s*0,\s*breadthCm:\s*0,\s*heightCm:\s*0\s*\}/);
    assert.match(panel, /Enter confirmed weight and parcel dimensions for every supply plan before saving/);
    assert.doesNotMatch(panel, /shippingProfile\?\.[A-Za-z]+\s*\|\|\s*(?:0\.25|15|10|5)/);
    assert.match(panel, /Confirmed parcel dimensions for this bundle/);
  });

  it("does not seed publishable clinical or benefit claims with fabricated evidence", async () => {
    const panel = await read("../src/features/commerce/components/products-panel.tsx");
    assert.doesNotMatch(panel, /SAMPLE_CLINICAL_CLAIMS|SAMPLE_BENEFITS|89%|93%|Insert Clinical Metrics|Use Hair Care Template/);
    assert.match(panel, /verified source/i);
    assert.match(panel, /source reference/i);
  });

  it("does not seed or suggest generic product doses or usage instructions", async () => {
    const panel = await read("../src/features/commerce/components/products-panel.tsx");
    assert.doesNotMatch(panel, /SAMPLE_USAGE_STEPS|Insert Dropper Regimen|1\s*ml|twice daily|massage for 2 minutes/i);
    assert.match(panel, /instructions exactly as stated on the approved product label/i);
    assert.match(panel, /instruction exactly as stated on approved label/i);
  });

  it("ingredient shortcuts do not preload concentrations or medical-effect claims", async () => {
    const panel = await read("../src/features/commerce/components/products-panel.tsx");
    const suggestions = panel.match(/const INGREDIENT_SUGGESTIONS:[\s\S]*?\n\];/)?.[0];
    assert.ok(suggestions, "Ingredient name shortcuts should remain available.");
    assert.doesNotMatch(suggestions, /concentration:\s*"[^"]+"|purpose:\s*"[^"]+"/);
    assert.match(panel, /<span>\{ing\.name\}<\/span>/);
    assert.doesNotMatch(panel, /Reactivates dormant hair stem cells|Inhibits DHT hormone|Natural DHT reduction|Stimulates dermal papilla|Stem cell activation|Follicle Stimulation/i);
    assert.doesNotMatch(panel, /Supports hair density|reduce shedding|Procapil \| 3%|Biotin \| 1%|Follicle activation|Keratin support/i);
  });
});
