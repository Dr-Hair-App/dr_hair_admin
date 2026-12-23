import { resolveChromePath } from './chrome-path.mjs';
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { BASE_URL, getSuperAdminToken } from "./test-helper.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("order queue uses shared capsule tabs without legacy CSS collisions", async () => {
  const css = await read("src/app/globals.css");
  const component = await read("src/features/operations/components/orders-page.tsx");

  assert.match(component, /<AdminTabBar[^>]*className="order-queue-tabs admin-tab-bar--wide"/);
  assert.match(css, /\.order-queue-tabs:not\(\.admin-tab-bar\) button\s*\{/);
  assert.doesNotMatch(css, /\.order-queue-tabs button span\s*\{/);
  assert.doesNotMatch(css, /\.order-queue-tabs button\s*\{[^}]*border-bottom/s);
});

test("orders Admin offers provider refunds for captured Cashfree payments only", async () => {
  const component = await read("src/features/operations/components/orders-page.tsx");
  const refundRule = component.match(/function canRefund\(order: OrderRecord\)\s*\{([^}]+)\}/)?.[1] || "";

  assert.match(refundRule, /order\.paymentMethod === "Cashfree"/);
  assert.match(refundRule, /order\.paymentStatus === "Paid"/);
  assert.match(refundRule, /order\.refundStatus !== "pending"/);
  assert.doesNotMatch(refundRule, /Online Gateway|legacy/);
});

test("mobile order tabs fit the viewport and keep counts attached to their icon", async () => {
  const css = await read("src/app/globals.css");
  const component = await read("src/features/shared/components/admin-tab-bar.tsx");
  assert.match(css, /\.order-queue-tabs\.admin-tab-bar > \.admin-tab--grow\s*\{[^}]*flex:\s*1 1 0/s);
  assert.match(css, /\.order-queue-tabs\.admin-tab-bar \.admin-tab-label\s*\{\s*display:\s*none/);
  assert.match(css, /\.order-queue-tabs\.admin-tab-bar \.admin-tab-badge\s*\{[^}]*position:\s*absolute[^}]*right:\s*1px/s);
  assert.match(component, /aria-label=\{props\["aria-label"\] \?\? label\}/);
});

test("order queue tab bar stays inside 320px and 390px viewports", { timeout: 120000 }, async () => {
  const browser = await chromium.launch({
    executablePath: resolveChromePath(),
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies([{
      name: "drhair_admin_session",
      value: getSuperAdminToken(),
      url: BASE_URL,
      httpOnly: true,
      sameSite: "Lax",
    }]);
    const page = await context.newPage();
    await page.goto(`${BASE_URL}/catalog`, { waitUntil: "domcontentloaded", timeout: 90000 });
    await page.getByRole("tab", { name: "Orders", exact: true }).click({ timeout: 7000 });
    const queue = page.locator(".order-queue-tabs");
    await queue.waitFor({ state: "visible", timeout: 7000 });

    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const layout = await queue.evaluate((bar) => {
        const rect = bar.getBoundingClientRect();
        const tabs = Array.from(bar.querySelectorAll("[role=tab]"));
        return {
          barLeft: rect.left,
          barRight: rect.right,
          viewportWidth: document.documentElement.clientWidth,
          pageWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
          tabs: tabs.map((tab) => {
            const button = tab.getBoundingClientRect();
            const label = tab.querySelector(".admin-tab-label");
            const badge = tab.querySelector(".admin-tab-badge")?.getBoundingClientRect();
            return {
              icon: Boolean(tab.querySelector("svg")),
              labelDisplay: label ? getComputedStyle(label).display : "missing",
              badgeInsideTab: !badge || (badge.left >= button.left && badge.right <= button.right),
            };
          }),
        };
      });

      assert.ok(layout.barLeft >= 0, `queue bar must not escape left at ${width}px`);
      assert.ok(layout.barRight <= layout.viewportWidth, `queue bar must not escape right at ${width}px`);
      assert.ok(layout.pageWidth <= width + 2, `page must not horizontally overflow at ${width}px`);
      assert.equal(layout.tabs.length, 8);
      assert.ok(layout.tabs.every((tab) => tab.icon && tab.labelDisplay === "none" && tab.badgeInsideTab));
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    const desktopLabels = await queue.locator(".admin-tab-label").evaluateAll((labels) =>
      labels.every((label) => getComputedStyle(label).display !== "none"),
    );
    assert.equal(desktopLabels, true, "desktop retains tab text alongside icons");
    await context.close();
  } finally {
    await browser.close();
  }
});
