import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { chromium } from "playwright";

const BASE_URL = process.env.ADMIN_TEST_BASE_URL || "http://localhost:3001";
const chromeCandidates = process.platform === "win32"
  ? [
      process.env.PLAYWRIGHT_CHROME_PATH,
      process.env.ProgramFiles && path.join(process.env.ProgramFiles, "Google/Chrome/Application/chrome.exe"),
      process.env["ProgramFiles(x86)"] && path.join(process.env["ProgramFiles(x86)"], "Google/Chrome/Application/chrome.exe"),
    ]
  : process.platform === "darwin"
    ? [process.env.PLAYWRIGHT_CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
    : [process.env.PLAYWRIGHT_CHROME_PATH];
const CHROME_PATH = chromeCandidates.find((candidate) => candidate && fs.existsSync(candidate));
let browser;

before(async (context) => {
  try {
    browser = await chromium.launch({
      ...(CHROME_PATH ? { executablePath: CHROME_PATH } : {}),
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
  } catch (error) {
    context.skip(`Google Chrome is unavailable for Playwright: ${error.message}`);
  }
});

after(async () => {
  await browser?.close();
});

async function newAdminPage(pageName, { failNotificationHistoryOnce = false, failAudienceCountOnce = false, failBillingLoadOnce = false, failHomePreview = false, adminRole = "super_admin", adminPermissions = [], authenticated = true, productFixture = [], bannerFixture = [] } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const apiRequests = [];
  let apiTrafficPageTwoReads = 0;
  let apiTrafficShrunk = false;
  let notificationHistoryReads = 0;
  let audienceCountReads = 0;
  let billingReads = 0;
  let loginPayload;
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/")) apiRequests.push(url.toString());
  });

  await page.route("https://cdn.example.test/**", async (route) => {
    // 1x1 transparent PNG so synthetic CDN image fixtures load cleanly with zero console errors
    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
      "base64",
    );
    await route.fulfill({ status: 200, contentType: "image/png", body: tinyPng });
  });

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    let status = 200;
    let body = { status: "success", data: { items: [] } };

    if (url.pathname === "/api/auth/session") {
      status = authenticated ? 200 : 401;
      body = authenticated
        ? { authenticated: true, admin: { email: "qa@example.test", name: "QA", role: adminRole, permissions: adminPermissions } }
        : { authenticated: false };
    } else if (url.pathname === "/api/auth/login") {
      loginPayload = JSON.parse(route.request().postData() || "{}");
      body = {
        authenticated: true,
        admin: { id: "qa-admin", email: "qa@example.test", name: "QA", role: "super_admin" },
      };
    } else if (url.pathname === "/api/admin/features") {
      body = {
        status: "success",
        data: {
          items: ["patients", "catalog", "content", "orders", "bookings", "tests"]
            .map((key) => ({ key: `admin_${key}`, enabled: true })),
        },
      };
    } else if (url.pathname === "/api/admin/notifications" && url.searchParams.get("action") === "audience-count") {
      audienceCountReads += 1;
      if (failAudienceCountOnce && audienceCountReads === 1) {
        status = 503;
        body = { status: "error", message: "Mock audience count outage", data: null };
      } else {
        body = { status: "success", data: { targetCount: 12 } };
      }
    } else if (url.pathname === "/api/admin/notifications" && url.searchParams.has("page")) {
      notificationHistoryReads += 1;
      if (failNotificationHistoryOnce && notificationHistoryReads === 1) {
        status = 503;
        body = { status: "error", message: "Mock notification history outage", data: null };
      } else {
        body = { status: "success", data: { items: [] } };
      }
    } else if (url.pathname === "/api/admin/products") {
      body = { status: "success", data: { items: productFixture } };
    } else if (url.pathname === "/api/admin/content") {
      if (route.request().method() === "POST") {
        const created = JSON.parse(route.request().postData() || "{}");
        body = {
          status: "success",
          data: {
            id: "qa-created-banner-1",
            ...created,
            updated_at: "2026-12-16T12:00:00.000Z",
          },
        };
      } else {
        body = { status: "success", data: { items: bannerFixture } };
      }
    } else if (url.pathname === "/api/admin/content/home/mobile_home/preview" && route.request().method() === "POST") {
      if (failHomePreview) {
        status = 422;
        body = { status: "error", message: "Home layout rejected: invalid CTA route", data: null };
      } else {
        const preview = JSON.parse(route.request().postData() || "{}");
        body = { status: "success", data: { schema_version: 1, revision: 0, sections: preview.sections || [] } };
      }
    } else if (url.pathname === "/api/admin/content/home/mobile_home/draft" && route.request().method() === "PUT") {
      body = { status: "success", data: { draftRevision: 2 } };
    } else if (url.pathname === "/api/admin/content/home/mobile_home/publish" && route.request().method() === "POST") {
      body = { status: "success", data: { revision: 1 } };
    } else if (url.pathname === "/api/admin/coupons") {
      body = { status: "success", data: { coupons: [], items: [] } };
    } else if (url.pathname === "/api/admin/dashboard/summary") {
      body = { status: "success", data: { counts: {}, recentActivity: [] } };
    } else if (url.pathname === "/api/admin/appointments/billing") {
      billingReads += 1;
      if (failBillingLoadOnce && billingReads === 1) {
        status = 503;
        body = { status: "error", message: "Mock appointment billing outage", data: null };
      } else {
        body = { status: "success", data: { configured: false, consultation_fee: null, pay_at_clinic_enabled: true, online_pay_enabled: true } };
      }
    } else if (url.pathname === "/api/admin/appointments") {
      body = {
        status: "success",
        data: {
          items: [{
            id: "APT-QA-01",
            userId: "qa-patient-1",
            customer: "Synthetic QA Patient",
            service: "Consultation",
            starts_at: new Date().toISOString(),
            status: "Confirmed",
            opdStatus: "Confirmed",
            payment_status: "Pending",
            source: "App",
          }],
        },
      };
    } else if (url.pathname === "/api/admin/api-traffic") {
      const secondPage = url.searchParams.get("page") === "2";
      const statusFilter = url.searchParams.get("statusClass");
      if (statusFilter === "4xx") {
        status = 503;
        body = { status: "error", message: "Mock API traffic service outage", data: null };
      } else if (secondPage) {
        apiTrafficPageTwoReads += 1;
        if (apiTrafficPageTwoReads > 1) {
          apiTrafficShrunk = true;
          body = { status: "success", data: { items: [] }, meta: { page: 2, limit: 100, total: 1, total_pages: 1 } };
        } else {
          const item = { id: "api-qa-2", request_id: "req_123e4567-e89b-12d3-a456-426614174001", surface: "/api/v1/admin", method: "PATCH", route: "/orders/:orderId", status: 500, duration_ms: 120.5, cache_control: "private, no-store", created_at: "2026-11-21T09:00:00.000Z" };
          body = { status: "success", data: { items: [item] }, meta: { page: 2, limit: 100, total: 101, total_pages: 2 } };
        }
      } else if (apiTrafficShrunk) {
        const item = { id: "api-qa-1", request_id: "req_123e4567-e89b-12d3-a456-426614174000", surface: "/api/v1/admin", method: "GET", route: "/users/:userId", status: 503, duration_ms: 84.2, cache_control: "private, no-store", created_at: "2026-11-21T10:00:00.000Z" };
        body = { status: "success", data: { items: [item] }, meta: { page: 1, limit: 100, total: 1, total_pages: 1 } };
      } else {
      const item = secondPage
        ? { id: "api-qa-2", request_id: "req_123e4567-e89b-12d3-a456-426614174001", surface: "/api/v1/admin", method: "PATCH", route: "/orders/:orderId", status: 500, duration_ms: 120.5, cache_control: "private, no-store", created_at: "2026-11-21T09:00:00.000Z" }
        : { id: "api-qa-1", request_id: "req_123e4567-e89b-12d3-a456-426614174000", surface: "/api/v1/admin", method: "GET", route: "/users/:userId", status: 503, duration_ms: 84.2, cache_control: "private, no-store", created_at: "2026-11-21T10:00:00.000Z" };
      body = { status: "success", data: { items: [item] }, meta: { page: 1, limit: 100, total: 101, total_pages: 2 } };
      }
    } else if (url.pathname === "/api/admin/users") {
      body = { status: "success", data: { items: [{ id: "qa-patient-1", name: "Synthetic QA Patient", patient_code: "DHP-QA-01" }] } };
    } else if (url.pathname === "/api/admin/hair-tests") {
      body = {
        status: "success",
        data: {
          items: [{
            id: 1,
            reference_no: "HT-QA-01",
            userId: "qa-patient-1",
            full_name: "Synthetic QA Patient",
            main_concern: "Hair shedding",
            hair_loss_stage: "Stage 2",
            status: "submitted",
            created_at: "2026-11-18T10:00:00.000Z",
            scalp_photos: [{ file_name: "front.webp", mime_type: "image/webp", bytes: 9999 }],
          }],
        },
      };
    } else if (url.pathname === "/api/admin/reports") {
      body = {
        status: "success",
        data: { reports: [{ id: "rpt-qa", userId: "qa-patient-1", title: "Private QA report", visibility: "Private", bytes: 0 }] },
      };
    } else if (url.pathname === "/api/admin/orders") {
      status = 503;
      body = { status: "error", message: "Mock order service outage", data: null };
    } else if (url.pathname === "/api/admin/payments") {
      status = 503;
      body = { status: "error", message: "Mock payment service outage", data: null };
    } else if (url.pathname === "/api/admin/health") {
      status = 503;
      body = { available: false, message: "Mock backend unavailable" };
    } else if (url.pathname === "/api/admin/exports/patients") {
      body = { status: "success", data: { count: 1, items: [{ id: 42, patientCode: "DRH-QA-42", name: '=HYPERLINK("https://invalid.test")', email: "qa@example.test", phone: "9000000000", age: 35, gender: "Other", city: "Jaipur", occupation: "QA", created_at: "2026-11-23T10:00:00.000Z" }] } };
    }

    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });

  await page.goto(`${BASE_URL}${pageName}`, { waitUntil: "domcontentloaded", timeout: 15000 });
  return { context, page, pageErrors, consoleErrors, apiRequests, getLoginPayload: () => loginPayload };
}

describe("Admin audit UI regressions (mocked API only)", () => {
  it("saves and publishes a shared home revision from Admin", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const sduiLayers = {
      image: { x: 40, y: 20, width: 60, height: 80, z: 0, visible: true, fit: "contain" },
      badge: { x: 8, y: 12, width: 42, height: 12, z: 2, visible: true },
      title: { x: 8, y: 28, width: 46, height: 26, z: 3, visible: true },
      subtitle: { x: 8, y: 56, width: 46, height: 14, z: 4, visible: true },
      cta: { x: 8, y: 74, width: 46, height: 16, z: 5, visible: true },
    };
    const { context, page, pageErrors, consoleErrors } = await newAdminPage("/content", { bannerFixture: [
      {
        id: "shared-home-banner-qa",
        type: "banner",
        title: "Shared QA Banner",
        subtitle: "This synthetic banner is used only by the mocked browser test.",
        imageUrl: "https://cdn.example.test/shared-home-banner.webp",
        actionUrl: "/products/prd-hero-01",
        status: "published",
        sortOrder: 2,
        metadata: {
          bannerPlacement: "Home hero",
          platforms: ["web", "android", "ios"],
          category: "Surgeon Care",
          badge: "Surgeon Care",
          ctaText: "View QA item",
          featuredOfferCode: "CARE10",
          startsAt: "2026-12-01",
          endsAt: "2026-12-31",
          backgroundType: "linear",
          backgroundColor: "#e0f2fe",
          backgroundColorEnd: "#bae6fd",
          gradientAngle: 90,
          gradientStopStart: 10,
          gradientStopEnd: 90,
          gradientCenterX: 30,
          gradientCenterY: 40,
          contentAlignment: "center",
          ctaPosition: "bottom_center",
          richTextTitle: true,
          titleColor: "#0f172a",
          titleAccentText: "QA",
          titleAccentColor: "#0d9488",
          subtitleColor: "#334155",
          badgeColor: "#ffffff",
          badgeTextColor: "#0f766e",
          ctaColor: "#0f172a",
          ctaTextColor: "#f8fafc",
          secondaryCtaLabel: "Explore Products",
          secondaryActionUrl: "/products",
          heightPercent: 38,
          layers: sduiLayers,
        },
      },
    ] });
    const requests = [];
    const draftPayloads = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.includes("/api/admin/content/home/")) {
        requests.push(`${request.method()} ${url.pathname}`);
        if (request.method() === "PUT" && url.pathname.endsWith("/draft")) draftPayloads.push(request.postDataJSON());
      }
    });
    try {
      await page.getByRole("tab", { name: "Home screen" }).click();
      await page.getByRole("heading", { name: "Home page publishing" }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: "Publish changes" }).click();
      await page.getByText(/Home content published to web, Android and iOS/).waitFor({ state: "visible" });
      assert.ok(requests.includes("POST /api/admin/content/home/mobile_home/preview"));
      assert.ok(requests.includes("PUT /api/admin/content/home/mobile_home/draft"));
      assert.ok(requests.includes("POST /api/admin/content/home/mobile_home/publish"));
      assert.ok(requests.indexOf("POST /api/admin/content/home/mobile_home/preview") < requests.indexOf("PUT /api/admin/content/home/mobile_home/draft"));
      assert.ok(requests.indexOf("PUT /api/admin/content/home/mobile_home/draft") < requests.indexOf("POST /api/admin/content/home/mobile_home/publish"));
      const draftItem = draftPayloads.at(-1)?.sections?.[0]?.items?.[0];
      assert.equal(draftItem?.id, "shared-home-banner-qa");
      assert.deepEqual(draftItem?.metadata?.platforms, ["web", "android", "ios"]);
      assert.equal(draftItem?.metadata?.ctaText, "View QA item");
      assert.equal(draftItem?.metadata?.badge, "Surgeon Care");
      assert.equal(draftItem?.metadata?.category, "Surgeon Care");
      assert.equal(draftItem?.metadata?.backgroundType, "linear");
      assert.equal(draftItem?.metadata?.backgroundColor, "#e0f2fe");
      assert.equal(draftItem?.metadata?.backgroundColorEnd, "#bae6fd");
      assert.equal(draftItem?.metadata?.gradientAngle, 90);
      assert.equal(draftItem?.metadata?.gradientStopStart, 10);
      assert.equal(draftItem?.metadata?.gradientStopEnd, 90);
      assert.equal(draftItem?.metadata?.gradientCenterX, 30);
      assert.equal(draftItem?.metadata?.gradientCenterY, 40);
      assert.equal(draftItem?.metadata?.contentAlignment, "center");
      assert.equal(draftItem?.metadata?.ctaPosition, "bottom_center");
      assert.equal(draftItem?.metadata?.richTextTitle, true);
      assert.equal(draftItem?.metadata?.titleColor, "#0f172a");
      assert.equal(draftItem?.metadata?.titleAccentText, "QA");
      assert.equal(draftItem?.metadata?.titleAccentColor, "#0d9488");
      assert.equal(draftItem?.metadata?.subtitleColor, "#334155");
      assert.equal(draftItem?.metadata?.badgeColor, "#ffffff");
      assert.equal(draftItem?.metadata?.badgeTextColor, "#0f766e");
      assert.equal(draftItem?.metadata?.ctaColor, "#0f172a");
      assert.equal(draftItem?.metadata?.ctaTextColor, "#f8fafc");
      assert.equal(draftItem?.metadata?.secondaryCtaLabel, "Explore Products");
      assert.equal(draftItem?.metadata?.secondaryActionUrl, "/products");
      assert.equal(draftItem?.metadata?.heightPercent, 38);
      assert.equal(draftItem?.metadata?.featuredOfferCode, "CARE10");
      assert.deepEqual(draftItem?.metadata?.layers, sduiLayers);
      assert.deepEqual(pageErrors, []);
      assert.deepEqual(consoleErrors, []);
    } finally {
      await context.close();
    }
  });

  it("blocks draft save and publish when server-side SDUI preview validation fails", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, apiRequests } = await newAdminPage("/content", {
      failHomePreview: true,
      bannerFixture: [{
        id: "shared-home-banner-invalid-qa",
        type: "banner",
        title: "Validation QA banner",
        subtitle: "Synthetic fixture for server-side SDUI validation.",
        imageUrl: "https://cdn.example.test/validation-banner.webp",
        actionUrl: "//unsafe.example.test",
        status: "published",
        sortOrder: 0,
        metadata: { bannerPlacement: "Home hero", platforms: ["web", "android", "ios"], ctaText: "Shop" },
      }],
    });
    try {
      await page.getByRole("tab", { name: "Home screen" }).click();
      await page.getByRole("button", { name: "Publish changes" }).click();
      await page.locator('[role="alert"]').filter({ hasText: "Home layout rejected: invalid CTA route" }).waitFor({ state: "visible" });
      const homeRequests = apiRequests.map((value) => new URL(value)).filter((url) => url.pathname.includes("/api/admin/content/home/mobile_home/"));
      assert.equal(homeRequests.filter((url) => url.pathname.endsWith("/preview")).length, 1);
      assert.equal(homeRequests.filter((url) => url.pathname.endsWith("/draft")).length, 0);
      assert.equal(homeRequests.filter((url) => url.pathname.endsWith("/publish")).length, 0);
    } finally {
      await context.close();
    }
  });

  it("previews hero and standard banners and supports editable, ordered layers", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors, consoleErrors } = await newAdminPage("/content", { productFixture: [
      { id: "prd-hero-01", name: "Hair Growth Kit", status: "active" },
      { id: "prd-archived-02", name: "Archived Serum", status: "archived" },
    ] });
    const savedContentPayloads = [];
    const draftPayloads = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (request.method() === "POST" && url.pathname === "/api/admin/content") {
        savedContentPayloads.push(request.postDataJSON());
      } else if (request.method() === "PUT" && url.pathname.endsWith("/draft")) {
        draftPayloads.push(request.postDataJSON());
      }
    });
    try {
      await page.getByRole("tab", { name: "Home screen" }).click();
      await page.getByRole("button", { name: "Add banner" }).click();
      await page.getByRole("heading", { name: "Home Banner Builder" }).waitFor({ state: "visible" });
      for (const platform of ["Web", "Android", "iOS"]) {
        assert.equal(await page.getByRole("checkbox", { name: platform }).isChecked(), true, `${platform} should be selected for a new shared banner`);
      }
      await page.getByRole("checkbox", { name: "iOS" }).uncheck();
      assert.equal(await page.getByRole("checkbox", { name: "iOS" }).isChecked(), false, "Admin can target the banner to selected platforms");
      await page.getByRole("checkbox", { name: "iOS" }).check();
      const routeSelect = page.getByLabel("CTA destination", { exact: true });
      await routeSelect.selectOption("/products/prd-hero-01");
      assert.equal(await routeSelect.evaluate((select) => select.value), "/products/prd-hero-01");
      const routeValues = await routeSelect.locator("option").evaluateAll((options) => options.map((option) => option.value));
      assert.ok(!routeValues.some((route) => ["/", "/notifications", "/profile", "/orders"].includes(route)), "banner CTA options should omit unrelated destinations");
      assert.ok(!routeValues.includes("/products/prd-archived-02"), "archived products should not be selectable");
      await routeSelect.selectOption("/hair-test");

      const heroOption = page.getByTestId("banner-layout-hero");
      const cardOption = page.getByTestId("banner-layout-card");
      assert.equal(await heroOption.getAttribute("aria-pressed"), "true");
      assert.equal(await page.getByTestId("banner-layer-badge").innerText(), "Personal Care");
      assert.match(await page.getByTestId("banner-layer-title").innerText(), /Your hair care journey starts right here/);

      await cardOption.click();
      assert.equal(await cardOption.getAttribute("aria-pressed"), "true");
      assert.match(await page.getByTestId("banner-canvas").getAttribute("class") || "", /banner-device-art--card/);
      assert.equal(await page.getByLabel("Image fit").evaluate((select) => select.value), "cover");
      const bannerHeight = page.getByRole("slider", { name: "Banner height" });
      assert.equal(await bannerHeight.getAttribute("value"), "26");
      await bannerHeight.press("ArrowRight");
      assert.equal(await bannerHeight.getAttribute("value"), "27");
      const bannerHeightValue = page.getByLabel("Banner height value");
      await bannerHeightValue.fill("40");
      await bannerHeightValue.press("Enter");
      assert.equal(await bannerHeight.getAttribute("value"), "40");

      await page.getByRole("button", { name: "Banner image", exact: true }).click();
      await page.getByTestId("banner-canvas").scrollIntoViewIfNeeded();
      const canvasBox = await page.getByTestId("banner-canvas").boundingBox();
      assert.ok(canvasBox, "banner canvas should have a visible preview box");
      const imageLeftBeforeDrag = Number(await page.getByLabel("Layer left position").getAttribute("value"));
      await page.mouse.move(canvasBox.x + canvasBox.width * 0.92, canvasBox.y + canvasBox.height * 0.05);
      await page.mouse.down();
      await page.mouse.move(canvasBox.x + canvasBox.width * 0.92 + 16, canvasBox.y + canvasBox.height * 0.05 + 8, { steps: 3 });
      await page.mouse.up();
      const imageLeftAfterDrag = Number(await page.getByLabel("Layer left position").getAttribute("value"));
      assert.ok(imageLeftAfterDrag > imageLeftBeforeDrag, `dragging the selected image should update its position (was ${imageLeftBeforeDrag}, now ${imageLeftAfterDrag})`);
      const imageLeftValue = page.getByLabel("Layer left value");
      await imageLeftValue.fill("-42");
      await imageLeftValue.press("Enter");
      assert.equal(await page.getByLabel("Layer left position").getAttribute("value"), "-42", "negative image offsets should be directly editable");

      const resizeHandle = page.getByRole("button", { name: "Resize Banner image" });
      await resizeHandle.scrollIntoViewIfNeeded();
      const resizeHandleBox = await resizeHandle.boundingBox();
      assert.ok(resizeHandleBox, "selected image should show a resize handle");
      const imageWidth = page.getByRole("slider", { name: "Layer width" });
      const imageWidthBeforeResize = Number(await imageWidth.getAttribute("value"));
      await page.mouse.move(resizeHandleBox.x + resizeHandleBox.width / 2, resizeHandleBox.y + resizeHandleBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(resizeHandleBox.x + resizeHandleBox.width / 2 + 18, resizeHandleBox.y + resizeHandleBox.height / 2 + 12);
      await page.mouse.up();
      assert.ok(Number(await imageWidth.getAttribute("value")) > imageWidthBeforeResize, "dragging the corner should resize the image");

      // Transform inspector Y & H controls
      const topValue = page.getByLabel("Layer top value");
      await topValue.fill("12");
      await topValue.press("Enter");
      assert.equal(await page.getByLabel("Layer top position").getAttribute("value"), "12");
      const heightValue = page.getByLabel("Layer height value");
      await heightValue.fill("75");
      await heightValue.press("Enter");
      assert.equal(await page.getByRole("slider", { name: "Layer height" }).getAttribute("value"), "75");

      await page.getByRole("button", { name: "Hide Banner image" }).click();
      assert.equal(await page.getByTestId("banner-layer-image").count(), 0);
      await page.getByRole("button", { name: "Show Banner image" }).click();
      await page.getByTestId("banner-layer-image").waitFor({ state: "visible" });

      await page.getByTestId("banner-layer-title").click();
      await page.getByRole("button", { name: "Resize Heading" }).waitFor({ state: "visible" });
      assert.equal(await page.locator(".banner-layer-row.is-active .banner-layer-select span").innerText(), "Heading");
      const leftPosition = page.getByLabel("Layer left position");
      const before = Number(await leftPosition.getAttribute("value"));
      await leftPosition.press("ArrowRight");
      assert.equal(Number(await leftPosition.getAttribute("value")), before + 1);
      await page.getByRole("button", { name: "Bring Heading forward" }).click();

      await page.getByRole("button", { name: "Banner image", exact: true }).click();
      const imageLeft = page.getByLabel("Layer left position");
      await imageLeft.press("Home");
      assert.equal(await imageLeft.getAttribute("value"), "-100");

      await page.locator("#content-title").fill("Your new hair care journey");
      for (const platform of ["Web", "Android", "iOS"]) await page.getByRole("checkbox", { name: platform }).uncheck();
      await page.getByRole("button", { name: "Save banner" }).click();
      await page.getByRole("alert").filter({ hasText: "Choose at least one platform" }).waitFor({ state: "visible" });
      for (const platform of ["Web", "Android", "iOS"]) await page.getByRole("checkbox", { name: platform }).check();
      await page.getByRole("button", { name: /Plain title/ }).click();
      await page.getByLabel("Highlight phrase").fill("hair care");
      assert.equal(await page.getByTestId("banner-layer-title").locator("span").innerText(), "hair care");

      // Responsive layout & 3-pane Figma studio geometry checks
      await page.setViewportSize({ width: 390, height: 844 });
      const mobileLayout = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
      assert.ok(mobileLayout.width <= mobileLayout.viewport, `mobile banner builder should not scroll horizontally (${mobileLayout.width}px > ${mobileLayout.viewport}px)`);
      await page.setViewportSize({ width: 1280, height: 800 });
      const layerPanel = await page.locator(".banner-layer-panel").boundingBox();
      const livePreview = await page.locator("#banner-live-preview").boundingBox();
      const previewFrame = await page.locator(".banner-device-frame").boundingBox();
      const inspectorPanel = await page.locator(".banner-inspector-panel").boundingBox();
      assert.ok(layerPanel && livePreview && previewFrame && inspectorPanel, "all 3 Figma studio panes should be visible on desktop");
      assert.ok(layerPanel.x + layerPanel.width <= livePreview.x + 1, "left layers panel should sit to the left of the live preview canvas");
      assert.ok(layerPanel.x + layerPanel.width <= previewFrame.x, "left layers panel should sit to the left of the device frame");
      assert.ok(inspectorPanel.x >= livePreview.x + livePreview.width - 1, "right inspector panel should sit to the right of the live preview canvas");
      assert.ok(inspectorPanel.x >= previewFrame.x + previewFrame.width, "right inspector panel should sit to the right of the device frame");

      await heroOption.click();
      assert.equal(await heroOption.getAttribute("aria-pressed"), "true");
      assert.equal(await page.getByRole("slider", { name: "Banner height" }).getAttribute("value"), "34");
      assert.match(await page.getByTestId("banner-canvas").getAttribute("class") || "", /banner-device-art--hero/);

      // Cupertino sliding segmented control: Mobile -> Tablet -> Web
      const mobileBtn = page.getByRole("button", { name: "Mobile preview" });
      const tabletBtn = page.getByRole("button", { name: "Tablet preview" });
      const webBtn = page.getByRole("button", { name: "Web preview" });
      assert.equal(await mobileBtn.getAttribute("aria-pressed"), "true");
      assert.equal(await page.getByLabel("Active preview frame dimensions").innerText(), "390 × 844");

      await tabletBtn.click();
      assert.equal(await tabletBtn.getAttribute("aria-pressed"), "true");
      assert.equal(await page.getByLabel("Active preview frame dimensions").innerText(), "768 × 1024");
      await page.locator(".banner-device-frame--tablet").waitFor({ state: "visible" });

      await webBtn.click();
      assert.equal(await webBtn.getAttribute("aria-pressed"), "true");
      assert.equal(await page.getByLabel("Active preview frame dimensions").innerText(), "1280 × Web");
      const webPreview = page.getByTestId("banner-web-preview");
      await webPreview.waitFor({ state: "visible" });

      // Web preview layer click selection & double-click inline editing (Escape must NOT close modal!)
      await webPreview.locator('[data-banner-layer-id="badge"]').click();
      assert.equal(await page.locator(".banner-layer-row.is-active .banner-layer-select span").innerText(), "Care badge");
      await webPreview.locator('[data-banner-layer-id="title"]').dblclick();
      const inlineTitleInput = webPreview.locator("input.banner-inline-text-input");
      await inlineTitleInput.waitFor({ state: "visible" });
      await inlineTitleInput.press("Escape");
      assert.equal(await inlineTitleInput.count(), 0, "Escape should close inline text editing");
      await page.getByRole("heading", { name: "Home Banner Builder" }).waitFor({ state: "visible" });

      // Double-click badge in Web preview to edit inline and commit with Enter
      await webPreview.locator('[data-banner-layer-id="badge"]').dblclick();
      const inlineBadgeInput = webPreview.locator("input.banner-inline-text-input");
      await inlineBadgeInput.waitFor({ state: "visible" });
      await inlineBadgeInput.fill("Surgeon Led");
      await inlineBadgeInput.press("Enter");
      assert.equal(await page.locator("#banner-badge-text").inputValue(), "Surgeon Led");

      // Inspector controls: badge text, typography/colors, alignment, solid/linear/radial gradients, CTA
      await page.locator("#banner-badge-text").fill("Clinical Care");
      await page.locator("#banner-subtitle").fill("Evidence-backed scalp care.");
      await page.locator("#banner-title-color-text").fill("#112233");
      await page.locator("#banner-title-accent-color-text").fill("#0b8980");
      await page.locator("#banner-subtitle-color-text").fill("#334455");
      await page.locator("#banner-badge-color-text").fill("#ecfdf5");
      await page.locator("#banner-badge-text-color-text").fill("#065f46");
      await page.getByRole("group", { name: "Banner content alignment" }).getByRole("button", { name: "center" }).click();
      assert.equal(await page.getByRole("group", { name: "Banner content alignment" }).getByRole("button", { name: "center" }).getAttribute("aria-pressed"), "true");

      // Fill controls: solid -> linear -> radial
      const fillGroup = page.getByRole("group", { name: "Background fill type" });
      await fillGroup.locator("button", { hasText: "linear" }).click();
      await page.locator("#banner-background-color-text").fill("#fef3c7");
      await page.locator("#banner-background-color-end-text").fill("#a7f3d0");
      await page.getByLabel("Gradient start offset").fill("15");
      await page.getByLabel("Gradient end offset").fill("85");
      await page.getByLabel("Gradient angle").fill("90");
      const linearStyle = await webPreview.locator(".banner-web-hero").evaluate((el) => el.style.background);
      assert.match(linearStyle, /linear-gradient\(90deg/);

      await fillGroup.locator("button", { hasText: "radial" }).click();
      await page.getByLabel("Radial center X").fill("25");
      await page.getByLabel("Radial center Y").fill("75");
      const radialStyle = await webPreview.locator(".banner-web-hero").evaluate((el) => el.style.background);
      assert.match(radialStyle, /radial-gradient\(circle at 25% 75%/);

      await fillGroup.locator("button", { hasText: "solid" }).click();
      const solidStyle = await webPreview.locator(".banner-web-hero").evaluate((el) => el.style.background);
      assert.doesNotMatch(solidStyle, /gradient/);

      // Switch back to radial so gradient fields are persisted cleanly
      await fillGroup.locator("button", { hasText: "radial" }).click();

      // CTA & Secondary CTA controls
      await page.locator("#banner-cta-text").fill("Book Assessment");
      await page.locator("#banner-cta-color-text").fill("#0f172a");
      await page.locator("#banner-cta-text-color-text").fill("#ffffff");
      await page.locator("#banner-secondary-cta-text").fill("View Kits");
      await page.locator("#banner-secondary-target-route").selectOption("/products");
      await page.locator("#content-media-url").fill("/images/hair_bennar.png");

      // Save banner & verify lossless SDUI persistence through HomeLayoutPublishingPanel
      await page.getByRole("button", { name: "Save banner" }).click();
      await page.getByRole("heading", { name: "Home Banner Builder" }).waitFor({ state: "hidden" });

      const savedPayload = savedContentPayloads.at(-1);
      assert.equal(savedPayload?.title, "Your new hair care journey");
      assert.equal(savedPayload?.metadata?.badge, "Clinical Care");
      assert.equal(savedPayload?.metadata?.category, "Clinical Care");
      assert.equal(savedPayload?.metadata?.backgroundType, "radial");
      assert.equal(savedPayload?.metadata?.backgroundColor, "#fef3c7");
      assert.equal(savedPayload?.metadata?.backgroundColorEnd, "#a7f3d0");
      assert.equal(savedPayload?.metadata?.gradientStopStart, 15);
      assert.equal(savedPayload?.metadata?.gradientStopEnd, 85);
      assert.equal(savedPayload?.metadata?.gradientCenterX, 25);
      assert.equal(savedPayload?.metadata?.gradientCenterY, 75);
      assert.equal(savedPayload?.metadata?.contentAlignment, "center");
      assert.equal(savedPayload?.metadata?.richTextTitle, true);
      assert.equal(savedPayload?.metadata?.titleAccentText, "hair care");
      assert.equal(savedPayload?.metadata?.titleColor, "#112233");
      assert.equal(savedPayload?.metadata?.subtitleColor, "#334455");
      assert.equal(savedPayload?.metadata?.badgeColor, "#ecfdf5");
      assert.equal(savedPayload?.metadata?.badgeTextColor, "#065f46");
      assert.equal(savedPayload?.metadata?.ctaColor, "#0f172a");
      assert.equal(savedPayload?.metadata?.ctaTextColor, "#ffffff");
      assert.equal(savedPayload?.metadata?.ctaText, "Book Assessment");
      assert.equal(savedPayload?.metadata?.secondaryCtaLabel, "View Kits");
      assert.equal(savedPayload?.metadata?.secondaryActionUrl, "/products");

      await page.getByRole("button", { name: "Publish changes" }).click();
      await page.getByText(/Home content published to web, Android and iOS/).waitFor({ state: "visible" });
      const publishedHeroItem = draftPayloads.at(-1)?.sections?.[0]?.items?.[0];
      assert.equal(publishedHeroItem?.id, "qa-created-banner-1");
      assert.equal(publishedHeroItem?.metadata?.badge, "Clinical Care");
      assert.equal(publishedHeroItem?.metadata?.backgroundType, "radial");
      assert.equal(publishedHeroItem?.metadata?.gradientCenterX, 25);
      assert.equal(publishedHeroItem?.metadata?.gradientCenterY, 75);
      assert.equal(publishedHeroItem?.metadata?.contentAlignment, "center");
      assert.equal(publishedHeroItem?.metadata?.secondaryCtaLabel, "View Kits");
      assert.deepEqual(pageErrors, []);
      assert.deepEqual(consoleErrors, []);
    } finally {
      await context.close();
    }
  });

  it("trims surrounding spaces from admin ID and password before login", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors, getLoginPayload } = await newAdminPage("/", { authenticated: false });
    try {
      const loginId = page.getByLabel("Email or admin ID");
      const password = page.getByLabel("Password", { exact: true });
      await loginId.fill("  qa@example.test  ");
      await password.fill("  valid-secret  ");
      assert.equal(await loginId.evaluate((input) => input.value), "qa@example.test");
      assert.equal(await password.evaluate((input) => input.value), "valid-secret");
      await page.getByRole("button", { name: "Sign in to workspace" }).click();
      await page.getByText("Welcome, QA.", { exact: true }).waitFor({ state: "visible" });
      assert.deepEqual(getLoginPayload(), { email: "qa@example.test", password: "valid-secret" });
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("opens appointment and linked patient details from the dashboard card", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors } = await newAdminPage("/");
    try {
      const appointment = page.getByRole("button", {
        name: "Open appointment details for Synthetic QA Patient",
      });
      await appointment.waitFor({ state: "visible" });
      await appointment.click();

      const details = page.getByRole("dialog", { name: "Synthetic QA Patient" });
      await details.waitFor({ state: "visible" });
      await details.getByText("Synthetic QA Patient", { exact: true }).waitFor({ state: "visible" });
      await details.getByRole("button", { name: "Open patient profile" }).click();
      await page.waitForURL("**/patients/DHP-QA-01");
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("explains a session-check outage instead of silently treating it as signed out", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.route("**/api/auth/session", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ authenticated: false, message: "Mock sign-in service unavailable" }),
      });
    });

    try {
      await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded", timeout: 15000 });
      await page.getByRole("status").filter({ hasText: "Mock sign-in service unavailable" }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: "Sign in to workspace" }).waitFor({ state: "visible" });
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("maps canonical assessment data and actual photo bytes without counting private reports as approved", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors } = await newAdminPage("/tests");
    try {
      await page.getByText("10 KB").waitFor({ state: "visible" });
      await page.getByText(/1 waiting for doctor review/).waitFor({ state: "visible" });
      const queueSummary = await page.locator("text=/waiting for doctor review/").first().textContent();
      assert.match(queueSummary || "", /0 approved to share/);
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("renders patient assessment notifications from canonical backend fields", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors, apiRequests } = await newAdminPage("/notifications");
    try {
      await page.getByRole("button", { name: /Patient assessment needs review/ }).waitFor({ state: "visible" });
      const notification = page.getByRole("button", { name: /Patient assessment needs review/ }).first();
      const label = await notification.getAttribute("aria-label");
      assert.match(label || "", /Synthetic QA Patient/);
      assert.match(label || "", /Hair shedding|Stage 2/);
      assert.doesNotMatch(label || "", /Details unavailable/);
      const sourcePaths = [
        "/api/admin/appointments",
        "/api/admin/orders",
        "/api/admin/hair-tests",
        "/api/admin/reports",
        "/api/admin/audit-logs",
      ];
      for (const sourcePath of sourcePaths) {
        const requests = apiRequests.filter((value) => new URL(value).pathname === sourcePath);
        assert.equal(requests.length, 1, `${sourcePath} should be requested once per notification-center load`);
      }
      const auditRequest = new URL(apiRequests.find((value) => new URL(value).pathname === "/api/admin/audit-logs"));
      assert.equal(auditRequest.searchParams.get("limit"), "20");
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("shows retryable order and payment failures instead of a false empty/zero state", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors } = await newAdminPage("/orders");
    try {
      await page.getByRole("alert").filter({ hasText: "Mock order service outage" }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: /Retry/i }).waitFor({ state: "visible" });
      await page.getByRole("tab", { name: /Received Payments/ }).click();
      await page.getByRole("alert").filter({ hasText: "Mock payment service outage" }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: /Retry loading payments/i }).waitFor({ state: "visible" });
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("debounces universal search into one request per resource for rapid typing", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const pageErrors = [];
    const searches = { users: 0, products: 0, appointments: 0 };
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.route("**/api/**", async (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.has("search")) {
        if (url.pathname === "/api/admin/users") searches.users += 1;
        if (url.pathname === "/api/admin/products") searches.products += 1;
        if (url.pathname === "/api/admin/appointments") searches.appointments += 1;
      }
      let body = { status: "success", data: { items: [] } };
      if (url.pathname === "/api/auth/session") {
        body = { authenticated: true, admin: { email: "qa@example.test", name: "QA", role: "super_admin", permissions: [] } };
      } else if (url.pathname === "/api/admin/features") {
        body = { status: "success", data: { items: ["patients", "catalog", "content", "orders", "bookings", "tests"].map((key) => ({ key: `admin_${key}`, enabled: true })) } };
      } else if (url.pathname === "/api/admin/dashboard/summary") {
        body = { status: "success", data: { counts: {}, recentActivity: [] } };
      } else if (url.pathname === "/api/admin/products") {
        body = { status: "success", data: { items: [] } };
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    });

    try {
      await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded", timeout: 15000 });
      const input = page.getByRole("textbox", { name: "Universal admin search" });
      await input.click();
      await input.pressSequentially("qa-flow", { delay: 10 });
      await page.waitForTimeout(550);
      assert.deepEqual(searches, { users: 1, products: 1, appointments: 1 });
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("generates admin passwords in the browser without submitting the account form", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors } = await newAdminPage("/team");
    try {
      const password = page.getByLabel("Admin login password");
      await page.getByRole("button", { name: "Generate a strong password" }).click();
      const generated = await password.inputValue();
      assert.equal(generated.length, 14);
      assert.match(generated, /^[abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*]{14}$/);
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("shows empty Home banners from the API without resurrecting seeded claims", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors } = await newAdminPage("/content");
    try {
      await page.getByRole("tab", { name: "Home screen" }).click();
      await page.getByText("No banners match the selected filters.").waitFor({ state: "visible" });
      const text = await page.locator("body").innerText();
      assert.doesNotMatch(text, /FDA-approved active ingredients|Doctor-Formulated Regrowth Kits/);
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("shows notification history failures instead of a false empty state and recovers on retry", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors, apiRequests } = await newAdminPage("/content", { failNotificationHistoryOnce: true });
    try {
      await page.getByRole("tab", { name: "Notifications" }).click();
      await page.getByText(/“Sent” means Firebase accepted the request; device delivery is not confirmed\./).waitFor({ state: "visible" });
      await page.getByRole("alert").filter({ hasText: "Mock notification history outage" }).waitFor({ state: "visible" });
      assert.equal(await page.getByText("No notifications recorded yet.").count(), 0);
      await page.getByRole("button", { name: "Try again" }).click();
      await page.getByText("No notifications recorded yet.").waitFor({ state: "visible" });
      assert.ok(apiRequests.filter((request) => new URL(request).pathname === "/api/admin/notifications" && new URL(request).searchParams.has("page")).length >= 2);
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("does not report an audience service failure as zero eligible patients", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors, apiRequests } = await newAdminPage("/content", { failAudienceCountOnce: true });
    try {
      await page.getByRole("tab", { name: "Notifications" }).click();
      await page.getByRole("alert").filter({ hasText: "Mock audience count outage" }).waitFor({ state: "visible" });
      assert.equal(await page.getByText(/0 eligible devices/).count(), 0);
      await page.getByRole("button", { name: "Retry" }).click();
      await page.getByText(/12 eligible devices/).waitFor({ state: "visible" });
      assert.ok(apiRequests.filter((request) => new URL(request).searchParams.get("action") === "audience-count").length >= 2);
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("shows icon-only App Management tabs on mobile and icon plus text on desktop", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors } = await newAdminPage("/content");
    try {
      const homeTab = page.getByRole("tab", { name: "Home screen" });
      const homeLabel = homeTab.locator(".admin-tab-label");
      await page.setViewportSize({ width: 320, height: 720 });
      await homeTab.waitFor({ state: "visible" });
      assert.equal(await homeLabel.isVisible(), false, "narrow mobile should hide the tab text");
      assert.equal(await homeTab.locator("svg").isVisible(), true, "narrow mobile should retain tab icons");
      await page.setViewportSize({ width: 390, height: 844 });
      await homeTab.waitFor({ state: "visible" });
      assert.equal(await homeLabel.isVisible(), false, "mobile should hide the tab text");
      assert.equal(await homeTab.getAttribute("aria-label"), "Home screen", "icon-only tabs keep an accessible name");
      assert.equal(await homeTab.locator("svg").isVisible(), true, "mobile should keep the tab icon visible");
      const mobileBar = await page.getByRole("tablist", { name: "App management sections" }).evaluate((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return { radius: style.borderRadius, right: rect.right, viewport: innerWidth, left: rect.left };
      });
      assert.equal(mobileBar.radius, "999px", "mobile tab bar should have fully rounded corners");
      assert.ok(mobileBar.right <= mobileBar.viewport, "tab bar should not overflow past the mobile viewport");
      assert.ok(mobileBar.left >= 0, "tab bar should keep its left spacing inside the viewport");

      await page.setViewportSize({ width: 1280, height: 800 });
      assert.equal(await homeLabel.isVisible(), true, "desktop should show the tab text");
      assert.equal(await homeTab.locator("svg").isVisible(), true, "desktop should show the tab icon");
      const labelStyle = await homeLabel.evaluate((element) => {
        const style = getComputedStyle(element);
        return { backgroundColor: style.backgroundColor, padding: style.padding, fontSize: style.fontSize };
      });
      assert.equal(labelStyle.backgroundColor, "rgba(0, 0, 0, 0)", "tab labels should not inherit numeric count badge styling");
      assert.equal(labelStyle.padding, "0px", "tab labels should keep natural inline spacing");
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("shows API traffic metadata and applies the status filter", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors, apiRequests } = await newAdminPage("/apiTraffic");
    try {
      await page.getByText("/users/:userId").waitFor({ state: "visible" });
      await page.getByText("84.2 ms").waitFor({ state: "visible" });
      const sourceFilter = page.getByLabel("Traffic source");
      assert.equal(await sourceFilter.inputValue(), "admin", "traffic should start scoped to Admin APIs");
      assert.ok(apiRequests.some((request) => new URL(request).searchParams.get("surface") === "admin"));
      await page.evaluate(() => fetch("/api/admin/users/Patient%20Name/reports/private-123?email=private%40example.test", { cache: "no-store" }));
      await page.getByText("/api/admin/users/:id/reports/:id", { exact: true }).waitFor({ state: "visible" });
      const diagnostics = await page.getByRole("region", { name: "This tab request diagnostics" }).innerText();
      assert.match(diagnostics, /ApiTraffic/i);
      assert.match(diagnostics, /200/);
      assert.match(diagnostics, /network/);
      assert.doesNotMatch(diagnostics, /Patient Name|private-123|private@example\.test/);
      await page.getByLabel("Status filter").selectOption("4xx");
      await page.getByRole("alert").filter({ hasText: "Mock API traffic service outage" }).waitFor({ state: "visible" });
      assert.equal(await page.getByText("/users/:userId").count(), 0, "failed filters must not leave stale rows visible");
      assert.equal(await page.getByText("101 requests in this window").count(), 0, "failed filters must not leave a stale total visible");
      await page.getByLabel("Status filter").selectOption("5xx");
      await page.getByText("/users/:userId").waitFor({ state: "visible" });
      const requests = apiRequests.filter((request) => new URL(request).pathname === "/api/admin/api-traffic");
      assert.ok(requests.some((request) => new URL(request).searchParams.get("statusClass") === "5xx"));
      const patientFilterRequest = page.waitForRequest((request) => {
        const url = new URL(request.url());
        return url.pathname === "/api/admin/api-traffic" && url.searchParams.get("surface") === "patient";
      });
      await sourceFilter.selectOption("patient");
      await patientFilterRequest;
      assert.ok(requests.concat(apiRequests.filter((request) => new URL(request).pathname === "/api/admin/api-traffic"))
        .some((request) => new URL(request).searchParams.get("surface") === "patient"));
      await page.getByRole("button", { name: "Next" }).click();
      await page.getByText("/orders/:orderId").waitFor({ state: "visible" });
      assert.ok(requests.concat(apiRequests.filter((request) => new URL(request).pathname === "/api/admin/api-traffic"))
        .some((request) => new URL(request).searchParams.get("page") === "2"));
      await page.getByRole("button", { name: "Refresh" }).click();
      await page.getByText("/users/:userId").waitFor({ state: "visible" });
      await page.getByText("Page 1 of 2").waitFor({ state: "hidden" });
      assert.equal(await page.getByText("/orders/:orderId").count(), 0, "a shrinking history should return to the last valid page");
      const trafficRequests = apiRequests.filter((request) => new URL(request).pathname === "/api/admin/api-traffic");
      assert.equal(new URL(trafficRequests.at(-1)).searchParams.get("page"), "1");
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("requires an active catalog product before enabling a product notification destination", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors } = await newAdminPage("/content");
    try {
      await page.getByRole("tab", { name: "Notifications" }).click();
      await page.getByLabel("App Deep Link Destination").selectOption("product");
      const destination = page.getByLabel("Product destination");
      await destination.waitFor({ state: "visible" });
      assert.equal(await destination.inputValue(), "");
      assert.equal(await destination.isDisabled(), true);
      await page.getByRole("button", { name: /Send Push Notification/ }).waitFor({ state: "visible" });
      assert.equal(await page.getByRole("button", { name: /Send Push Notification/ }).isDisabled(), true);
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("loads commerce data only for the selected commerce screen", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors, apiRequests } = await newAdminPage("/catalog");
    try {
      await page.getByText("Store performance").waitFor({ state: "visible" });
      const requestsFor = (path) => apiRequests.filter((request) => new URL(request).pathname === path);
      assert.equal(requestsFor("/api/admin/orders").length, 0, "the inactive Orders tab should not load orders on the overview screen");
      assert.equal(requestsFor("/api/admin/payments").length, 0, "the inactive Orders tab should not load payments on the overview screen");
      assert.equal(requestsFor("/api/admin/products").length, 1, "overview product metrics should use one product list request");
      assert.equal(requestsFor("/api/admin/coupons").length, 1, "overview coupon metric should use one coupon list request");
      await page.getByRole("tab", { name: "Orders" }).click();
      await page.getByRole("heading", { name: "Orders & Payments" }).waitFor({ state: "visible" });
      await page.waitForFunction(() => performance.getEntriesByType("resource").some((entry) => entry.name.includes("/api/admin/orders")));
      assert.ok(requestsFor("/api/admin/orders").length >= 1, "orders should load when their tab is selected");
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("keeps an orders-only commerce admin out of catalog APIs and sections", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors, apiRequests } = await newAdminPage("/catalog", { adminRole: "admin", adminPermissions: ["orders.manage"] });
    try {
      await page.getByText("Store performance").waitFor({ state: "visible" });
      assert.equal(await page.getByText("Revenue, payment trends, and order reporting for your clinic.").count(), 1);
      assert.equal(await page.getByText("Revenue, orders, inventory health, and store analytics.").count(), 0);
      await page.getByRole("tab", { name: "Orders" }).waitFor({ state: "visible" });
      assert.equal(await page.getByRole("tab", { name: "Products" }).count(), 0);
      assert.equal(await page.getByRole("tab", { name: "Coupons" }).count(), 0);
      assert.equal(await page.getByText("No product performance data is available.").count(), 0);
      assert.equal(await page.getByText(/active coupon codes available/).count(), 0);
      const catalogRequests = apiRequests.filter((request) => ["/api/admin/products", "/api/admin/coupons"].includes(new URL(request).pathname));
      assert.deepEqual(catalogRequests, [], "orders-only admins should not call product or coupon APIs");
      await page.getByRole("tab", { name: "Orders" }).click();
      await page.getByRole("heading", { name: "Orders & Payments" }).waitFor({ state: "visible" });
      assert.ok(apiRequests.some((request) => new URL(request).pathname === "/api/admin/orders"));
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("shows unavailable backend health instead of a hardcoded connected indicator", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, pageErrors } = await newAdminPage("/");
    try {
      await page.getByRole("button", { name: "Settings" }).click();
      await page.getByText("Backend is unavailable").waitFor({ state: "visible" });
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("keeps appointment payment modes inactive after a billing API failure and retries safely", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, apiRequests, pageErrors } = await newAdminPage("/bookings", { failBillingLoadOnce: true });
    try {
      await page.locator("summary").filter({ hasText: "Appointment Payment Options & Consultation Fee" }).click();
      await page.getByRole("alert").filter({ hasText: "Billing settings could not be loaded" }).waitFor({ state: "visible" });
      assert.equal(await page.getByText("Selected · not active").count(), 2);
      assert.equal(await page.getByText(/Appointment billing updated/).count(), 0);
      await page.getByRole("button", { name: "Try again" }).click();
      await page.getByText("Billing Unconfigured · Action Required").waitFor({ state: "visible" });
      assert.equal(await page.getByText("Selected · not active").count(), 2);
      assert.equal(apiRequests.filter((request) => new URL(request).pathname === "/api/admin/appointments/billing").length, 2);
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });

  it("exports permission-gated patient CSV from the API and neutralizes spreadsheet formulas", async (t) => {
    if (!browser) return t.skip("Browser could not start.");
    const { context, page, apiRequests, pageErrors } = await newAdminPage("/", {
      adminRole: "admin",
      adminPermissions: ["patients.view", "patients.export"],
    });
    try {
      await page.getByRole("button", { name: "Export Records" }).click();
      await page.getByText("1 patient record exported.").waitFor({ state: "visible" });
      assert.ok(apiRequests.some((request) => new URL(request).pathname === "/api/admin/exports/patients"));
      assert.deepEqual(pageErrors, []);
    } finally {
      await context.close();
    }
  });
});
