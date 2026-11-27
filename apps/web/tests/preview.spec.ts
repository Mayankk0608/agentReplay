import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";

async function checkReflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(page.viewportSize()?.width);
}

test("public routes, navigation and account preview", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Debug the unpredictable.",
  );
  const question = page.getByText("Does this demo execute an agent?", {
    exact: true,
  });
  await question.press("Enter");
  await expect(
    page.getByText(/It makes no tool, provider or payment calls/),
  ).toBeVisible();
  await question.press("Space");
  await expect(
    page.getByText(/It makes no tool, provider or payment calls/),
  ).toBeHidden();
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const destinations = [
    ["Product", "/product", "Agent reliability, step by step."],
    ["Developers", "/developers", "Start with a trace."],
    ["Integrations", "/integrations", "Integrate at the boundaries."],
    ["Pricing", "/pricing", "Pricing is upcoming."],
    ["Documentation", "/docs", "Documentation"],
  ];

  for (const [link, destination, title] of destinations) {
    await nav.getByRole("link", { name: link, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${destination}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`${destination}$`),
    );
  }

  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Log in");
  await expect(page.getByRole("textbox", { name: "Email" })).toBeDisabled();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Recover your password",
  );
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Create an account",
  );
  await page.getByRole("link", { name: "Explore the demo workspace" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");

  const missing = await page.goto("/preview-route-that-does-not-exist");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Page not found.",
  );
});

test("tree, graph, playback and timeline share a selected event", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "View demo" }).click();
  const demo = page.getByRole("region", { name: "Interactive product demo" });
  const inspector = demo.getByRole("region", { name: "Step inspector" });
  const timeline = demo.getByRole("slider", { name: "Execution timeline" });

  await expect(demo.getByText("Synthetic trace")).toBeVisible();
  await expect(demo.getByText("Recorded playback")).toBeVisible();
  await expect(inspector.getByText("Eligibility mismatch")).toBeVisible();
  await inspector.getByRole("button", { name: "View policy step" }).click();
  await expect(timeline).toHaveValue("179");
  await expect(
    demo
      .getByRole("region", { name: "Execution steps" })
      .getByRole("button", { name: /Read refund policy/ }),
  ).toHaveAttribute("aria-current", "step");
  await inspector.getByRole("button", { name: "Output" }).click();
  await expect(inspector.locator("pre")).toContainText('"window_days": 30');

  await demo
    .getByRole("region", { name: "Execution graph" })
    .getByRole("button", { name: "Load order" })
    .click();
  await expect(timeline).toHaveValue("24");
  await expect(inspector.locator("pre")).toContainText('"order_age_days": 45');
  await timeline.focus();
  await page.keyboard.press("Home");
  await expect(inspector.getByRole("heading")).toHaveText("Receive request");
  await demo.getByRole("button", { name: "Play recording" }).click();
  await expect(timeline).toHaveValue("24");
  await demo.getByRole("button", { name: "Pause playback" }).click();
  await demo.getByRole("button", { name: "Next step" }).click();
  await expect(timeline).toHaveValue("179");
  await demo.getByRole("button", { name: "Jump to failure" }).click();
  await expect(inspector.getByText("Eligibility mismatch")).toBeVisible();
  await expect(timeline).toHaveValue("416");
  await expect(timeline).toHaveAttribute("max", "640");
  await timeline.press("ArrowRight");
  await expect(timeline).toHaveValue("583");
  await timeline.press("End");
  await expect(timeline).toHaveValue("640");
  await expect(inspector.getByRole("heading")).toHaveText("Return decision");

  const bounds = await timeline.boundingBox();
  expect(bounds).not.toBeNull();
  if (!bounds) throw new Error("Timeline has no visible hit area");
  await timeline.click({
    position: { x: bounds.width / 2, y: bounds.height / 2 },
  });
  const elapsed = Number(await timeline.inputValue());
  expect(elapsed).toBeGreaterThanOrEqual(315);
  expect(elapsed).toBeLessThanOrEqual(325);
  await expect(inspector.getByRole("heading")).toHaveText("Read refund policy");
});

test("workspace controls, command palette and empty filters", async ({
  page,
}) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(
    page.getByRole("button", { name: "Expand sidebar" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  const searchTrigger = page.getByRole("button", { name: "Search workspace" });
  await searchTrigger.click();
  await expect(
    page.getByRole("dialog", { name: "Search workspace" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(searchTrigger).toBeFocused();
  await page.getByLabel("Notifications").click();
  await expect(
    page.getByText("No alerts in this sample workspace."),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Notifications")).toBeFocused();
  await expect(
    page.getByText("No alerts in this sample workspace."),
  ).toBeHidden();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Search workspace" });
  const search = dialog.getByRole("searchbox");
  await expect(search).toBeFocused();
  await search.fill("missing");
  await expect(dialog.getByRole("status")).toHaveText(
    "No matching pages or runs.",
  );
  await search.fill("execution");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/app\/traces$/);
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("succeeded");
  await expect(
    page.getByRole("heading", { name: "No matching runs" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(
    page.getByRole("searchbox", { name: "Filter example runs" }),
  ).toBeFocused();
  await page.getByRole("link", { name: "run_8f3a21" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Replay Studio",
  );
});

test("explicit and system themes persist, including before hydration", async ({
  page,
  browser,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(246, 244, 239)",
  );
  await expect(page.locator(".trace-demo")).toHaveCSS(
    "background-color",
    "rgb(20, 22, 26)",
  );
  await page
    .getByRole("combobox", { name: "Color theme" })
    .selectOption("light");
  await page
    .locator(".hero-actions")
    .getByRole("link", { name: "Get started" })
    .click();
  await expect(page.locator(".workspace-shell")).toHaveCSS(
    "background-color",
    "rgb(246, 244, 239)",
  );
  await page
    .getByRole("combobox", { name: "Color theme" })
    .selectOption("default");
  await expect(page.locator(".workspace-shell")).toHaveCSS(
    "background-color",
    "rgb(20, 22, 26)",
  );
  await page
    .getByRole("combobox", { name: "Color theme" })
    .selectOption("system");
  await expect(page.locator(".workspace-shell")).toHaveCSS(
    "background-color",
    "rgb(20, 22, 26)",
  );
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator(".workspace-shell")).toHaveCSS(
    "background-color",
    "rgb(246, 244, 239)",
  );
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Color theme" })).toHaveValue(
    "system",
  );

  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3100",
  });
  try {
    await context.addInitScript(() =>
      localStorage.setItem("agentreplay-theme", "dark"),
    );
    await context.route(/\/_next\/static\/.*\.js$/, (route) => route.abort());
    const preHydration = await context.newPage();
    await preHydration.goto("/");
    await expect(preHydration.locator("body")).toHaveCSS(
      "background-color",
      "rgb(20, 22, 26)",
    );
  } finally {
    await context.close();
  }
});

for (const width of [375, 768, 1024, 1440]) {
  test(`render and reflow at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await checkReflow(page);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`home-${width}.png`),
      fullPage: true,
    });

    if (width === 375) {
      const menu = page.getByRole("button", { name: "Open menu" });
      await menu.focus();
      await menu.press("Enter");
      await expect(
        page.getByRole("navigation", { name: "Mobile navigation" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(menu).toBeFocused();
      await expect(menu).toHaveAttribute("aria-expanded", "false");
      await page.getByRole("link", { name: "View demo" }).click();
      const panels = page.getByRole("group", { name: "Replay panels" });
      await panels.getByRole("button", { name: "Graph", exact: true }).click();
      await page
        .getByRole("region", { name: "Execution graph" })
        .getByRole("button", { name: "Load order" })
        .click();
      await panels
        .getByRole("button", { name: "Inspector", exact: true })
        .click();
      await expect(
        page
          .getByRole("region", { name: "Step inspector" })
          .getByRole("heading"),
      ).toHaveText("Load order");
    }

    await page.goto("/app/replay");
    await checkReflow(page);
    await page.screenshot({
      path: info.outputPath(`workspace-${width}.png`),
      fullPage: true,
    });
    if (width === 375) {
      await page.getByRole("button", { name: "Open sidebar" }).click();
      await expect(
        page.getByRole("navigation", { name: "Workspace navigation" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("button", { name: "Open sidebar" }),
      ).toBeFocused();
    }
  });
}

test("keyboard skip, reduced motion and narrow reflow", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const primary = page
    .locator(".hero-actions")
    .getByRole("link", { name: "Get started" });
  await primary.hover();
  await expect(primary).toHaveCSS("transform", "none");
  await checkReflow(page);
});

test("mobile traces fit and the scrolled drawer stays accessible", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 550 });
  await page.goto("/app/traces");
  const results = page.getByRole("region", { name: "Execution results" });
  expect(await results.evaluate((table) => table.scrollWidth)).toBe(
    await results.evaluate((table) => table.clientWidth),
  );
  await expect(
    results.getByRole("columnheader", { name: "Duration" }),
  ).toBeVisible();
  await expect(
    results.getByRole("cell", { name: /run_8f3a21/ }).getByText("refund-agent"),
  ).toBeVisible();

  await page.goto("/app/replay");
  await page.evaluate(() => window.scrollTo(0, 200));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const toggle = page.getByRole("button", { name: "Open sidebar" });
  await toggle.click();
  const navigation = page.getByRole("navigation", {
    name: "Workspace navigation",
  });
  await expect(
    navigation.getByRole("link", { name: "Replay Studio" }),
  ).toBeFocused();
  const drawer = page.locator(".workspace-sidebar");
  expect(
    await drawer.evaluate((node) => node.getBoundingClientRect().top),
  ).toBe(
    await page
      .locator(".workspace-topbar")
      .evaluate((node) => node.getBoundingClientRect().bottom),
  );
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await page.getByRole("button", { name: "Jump to failure" }).click();
  await expect(
    page.getByRole("heading", { name: "Evaluate eligibility" }),
  ).toBeFocused();
});

test("primary action hover and press use the documented motion", async ({
  page,
}) => {
  await page.goto("/");
  const primary = page
    .locator(".hero-actions")
    .getByRole("link", { name: "Get started" });
  await primary.hover();
  await expect(primary).toHaveCSS("background-color", "rgb(40, 68, 197)");
  await expect(primary).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -1)");
  await expect(primary.locator("svg")).toHaveCSS(
    "transform",
    "matrix(1, 0, 0, 1, 2, -2)",
  );
  await page.mouse.down();
  try {
    await expect(primary).toHaveCSS(
      "transform",
      "matrix(0.98, 0, 0, 0.98, 0, 0)",
    );
    await expect(primary).toHaveCSS("background-color", "rgb(32, 54, 160)");
  } finally {
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
});

test("axe checks public, mobile, workspace and account surfaces", async ({
  page,
}) => {
  for (const [width, route] of [
    [1440, "/"],
    [375, "/"],
    [1440, "/app/traces"],
    [375, "/app/replay"],
    [1440, "/login"],
    [768, "/docs"],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(route);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(result.violations, `${route} at ${width}px`).toEqual([]);
  }
});

test("record local landing-page lab timings", async ({ page }, info) => {
  const source = await readFile(
    path.resolve("node_modules/web-vitals/dist/web-vitals.iife.js"),
    "utf8",
  );
  await page.addInitScript({
    content: `${source}
      window.agentReplayVitals = {};
      const save = (metric) => { window.agentReplayVitals[metric.name] = metric.value; };
      [webVitals.onFCP, webVitals.onLCP, webVitals.onCLS, webVitals.onINP]
        .forEach((collect) => collect(save, { reportAllChanges: true }));`,
  });

  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Jump to failure" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => performance.getEntriesByName("first-contentful-paint").length,
      ),
    )
    .toBe(1);
  await page.getByRole("link", { name: "View demo" }).click();
  const sampled = await page.evaluate(
    () => Object.getOwnPropertyDescriptor(window, "agentReplayVitals")?.value,
  );
  expect(sampled).toHaveProperty("FCP");
  expect(sampled).toHaveProperty("LCP");
  const report = {
    conditions:
      "Production build, loopback, cold Chromium page, 1440 × 900, no throttling",
    ...sampled,
  };
  await info.attach("lab-metrics", {
    body: JSON.stringify(report, null, 2),
    contentType: "application/json",
  });
  console.log(JSON.stringify(report));
});
