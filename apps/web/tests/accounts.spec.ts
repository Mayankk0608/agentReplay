import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { expect, test, type Page } from "@playwright/test";

const mailOrigin = process.env.AGENTREPLAY_TEST_MAIL;
const base = process.env.AGENTREPLAY_TEST_BASE;
const execute = promisify(execFile);
test.skip(
  !mailOrigin || !base,
  "Requires the real local identity provider and Mailpit.",
);

async function actionLink(email: string, subject: string) {
  let result = "";
  await expect
    .poll(
      async () => {
        const response = await fetch(`${mailOrigin}/api/v1/messages`);
        const list = (await response.json()) as {
          messages: {
            ID: string;
            Subject: string;
            To: { Address: string }[];
          }[];
        };
        const message = list.messages.find(
          (item) =>
            item.Subject.toLowerCase().includes(subject) &&
            item.To.some((address) => address.Address === email),
        );
        if (!message) return false;
        const content = (await (
          await fetch(`${mailOrigin}/api/v1/message/${message.ID}`)
        ).json()) as { Text: string };
        result =
          content.Text.match(
            /https?:\/\/[^\s<>]+\/login-actions\/action-token\?[^\s<>]+/,
          )?.[0] ?? "";
        return !!result;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  return result;
}

async function register(page: Page) {
  const email = `qa-${randomUUID()}@agentreplay.example`;
  const password = `QA-${randomUUID()}`;
  await page.goto("/register");
  await page.getByRole("link", { name: "Continue to registration" }).click();
  await page.getByLabel("First name").fill("Fictional");
  await page.getByLabel("Last name").fill("Developer");
  await page.locator("#email").fill(email);
  await page.getByRole("button", { name: "Register" }).click();
  const link = await actionLink(email, "verify");
  expect((await page.request.get("/api/v1/me")).status()).toBe(401);
  await page.goto(link);
  const continueLink = page.getByRole("link", {
    name: /continue|proceed|back to application/i,
  });
  if (await continueLink.isVisible()) await continueLink.click();
  const newPassword = page.locator("#password-new");
  await newPassword.fill(password);
  await page.locator("#password-confirm").fill(password);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page).toHaveURL(/\/app\/projects$/, { timeout: 15_000 });
  const current = await page.request.get("/api/v1/me");
  expect(current.status()).toBe(200);
  const user = (await current.json()) as { id: string; csrfToken: string };
  return { ...user, email, password };
}

test("real registration, scoped project access, rotation and revocation", async ({
  page,
  browser,
}) => {
  test.setTimeout(65_000);
  await page.goto("/");
  await page
    .locator(".hero-actions")
    .getByRole("link", { name: "Get started" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Open your workspace" }),
  ).toBeVisible();
  const account = await register(page);
  await expect(page.getByRole("heading", { name: "Workspaces" })).toBeVisible();
  await page.getByLabel("Workspace name").fill("Fictional payments");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByText("Workspace created.")).toBeVisible();
  const createProject = page
    .locator("summary")
    .filter({ hasText: "Create project" });
  await createProject.click();
  await page.getByLabel("Project name").fill("Refund eligibility");
  await page.getByLabel("Slug").fill("refund-eligibility");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("Project created.")).toBeVisible();
  await createProject.click();
  const list = (await (
    await page.request.get("/api/v1/workspaces")
  ).json()) as { id: string }[];
  const workspace = list[0].id;
  const projects = (await (
    await page.request.get(`/api/v1/workspaces/${workspace}/projects`)
  ).json()) as { id: string }[];
  const path = `/api/v1/projects/${projects[0].id}`;
  const emptyActivity = await page.request.get(`${path}/activity`);
  expect(emptyActivity.status()).toBe(200);
  expect(await emptyActivity.json()).toMatchObject({
    total: 0,
    timed_runs: 0,
    average_duration_ms: null,
    last_recording_at: null,
  });
  expect((await page.request.get(`${path}/activity?days=31`)).status()).toBe(
    422,
  );
  const headers = { origin: base!, "x-csrf-token": account.csrfToken };
  const context = await browser.newContext({ baseURL: base });
  try {
    const viewer = await context.newPage();
    const second = await register(viewer);
    const viewerHeaders = { origin: base!, "x-csrf-token": second.csrfToken };
    const otherWorkspace = await viewer.request.post("/api/v1/workspaces", {
      headers: viewerHeaders,
      data: { name: "Independent tenant" },
    });
    expect(otherWorkspace.status()).toBe(201);
    const otherId = ((await otherWorkspace.json()) as { id: string }).id;
    const otherProject = await viewer.request.post(
      `/api/v1/workspaces/${otherId}/projects`,
      {
        headers: viewerHeaders,
        data: { name: "Independent project", slug: "independent" },
      },
    );
    expect(otherProject.status()).toBe(201);
    const otherPath = `/api/v1/projects/${((await otherProject.json()) as { id: string }).id}`;
    expect((await page.request.get(otherPath)).status()).toBe(404);
    const memberPath = `/api/v1/workspaces/${workspace}/members`;
    expect((await viewer.request.get(path)).status()).toBe(404);
    expect((await viewer.request.get(`${path}/activity`)).status()).toBe(404);
    expect((await viewer.request.get(`${path}/keys`)).status()).toBe(404);
    expect(
      (
        await viewer.request.get(`/api/v1/workspaces/${workspace}/projects`)
      ).status(),
    ).toBe(404);
    expect(
      (
        await page.request.post(memberPath, {
          headers: { ...headers, origin: "https://other.example" },
          data: { user_id: second.id, role: "viewer" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await page.request.post(memberPath, {
          headers: { origin: base! },
          data: { user_id: second.id, role: "viewer" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await page.request.post(memberPath, {
          headers,
          data: { user_id: second.id, role: "viewer" },
        })
      ).status(),
    ).toBe(200);
    expect((await viewer.request.get(path)).status()).toBe(200);
    expect((await viewer.request.get(`${path}/activity`)).status()).toBe(200);
    expect((await viewer.request.get(`${path}/keys`)).status()).toBe(403);
    expect(
      (await viewer.request.delete(path, { headers: viewerHeaders })).status(),
    ).toBe(403);
    expect(
      (
        await page.request.delete(`${memberPath}/${second.id}`, { headers })
      ).status(),
    ).toBe(204);
    expect((await viewer.request.get(path)).status()).toBe(404);

    await page.getByLabel("Key label").fill("QA client");
    await page.getByRole("button", { name: "Issue key" }).click();
    const token = (await page.getByLabel("New ingestion key").textContent())!;
    expect(token.startsWith("ar_")).toBe(true);
    await page.getByRole("button", { name: "Hide key" }).click();
    const check = (key: string) =>
      page.request.post(`${path}/ingestion:check`, {
        headers: { authorization: `Bearer ${key}` },
      });
    expect((await check(token)).status()).toBe(200);
    expect(
      (
        await viewer.request.post(`${otherPath}/ingestion:check`, {
          headers: { authorization: `Bearer ${token}` },
        })
      ).status(),
    ).toBe(401);
    await verifyRecordingFlow(page, viewer, projects[0].id, token);
    const keys = await page.request.get(`${path}/keys`);
    const [original] = (await keys.json()) as { id: string; token?: string }[];
    expect(original.token).toBeUndefined();
    const rotated = await page.request.post(
      `${path}/keys/${original.id}/rotate`,
      { headers, data: { label: "QA rotated" } },
    );
    expect(rotated.status()).toBe(201);
    const replacement = (await rotated.json()) as { id: string; token: string };
    expect((await check(token)).status()).toBe(401);
    expect((await check(replacement.token)).status()).toBe(200);
    expect(
      (
        await page.request.delete(`${path}/keys/${replacement.id}`, { headers })
      ).status(),
    ).toBe(204);
    expect((await check(replacement.token)).status()).toBe(401);
    expect(
      (await page.request.delete("/api/v1/me", { headers })).status(),
    ).toBe(409);

    expect(
      (
        await page.request.post(memberPath, {
          headers,
          data: { user_id: second.id, role: "admin" },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await page.request.post(`/api/v1/workspaces/${workspace}/transfer`, {
          headers,
          data: { user_id: second.id },
        })
      ).status(),
    ).toBe(204);
    expect(
      (
        await page.request.delete(`/api/v1/workspaces/${workspace}`, {
          headers,
        })
      ).status(),
    ).toBe(403);

    const logout = await page.request.post("/api/v1/auth/logout", { headers });
    expect(logout.status()).toBe(200);
    expect((await page.request.get("/api/v1/me")).status()).toBe(401);
    const { providerLogout } = (await logout.json()) as {
      providerLogout: string;
    };
    await page.goto(providerLogout);
    const confirm = page.getByRole("button", { name: /log out|sign out/i });
    if (await confirm.isVisible()) await confirm.click();

    await page.goto("/recover");
    await page.getByRole("link", { name: "Open identity provider" }).click();
    await page.getByRole("link", { name: /forgot password/i }).click();
    const username = page.locator("#username");
    if (
      await username.waitFor({ state: "visible", timeout: 2_000 }).then(
        () => true,
        () => false,
      )
    ) {
      await username.fill(account.email);
      await page.getByRole("button", { name: "Submit" }).click();
    }
    await page.goto(await actionLink(account.email, "reset"));
    const reset = `Reset-${randomUUID()}`;
    await page.locator("#password-new").fill(reset);
    await page.locator("#password-confirm").fill(reset);
    await page.getByRole("button", { name: "Submit" }).click();
    await expect(
      page
        .getByText(/password has been updated|password was updated/i)
        .or(page.getByRole("heading", { name: "Projects" })),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

async function verifyRecordingFlow(
  page: Page,
  outsider: Page,
  projectId: string,
  token: string,
) {
  const environment = {
    ...process.env,
    PYTHONPATH: resolve("../../packages/sdk/src"),
    AGENTREPLAY_API_URL: base!,
    AGENTREPLAY_PROJECT_ID: projectId,
    AGENTREPLAY_INGESTION_KEY: token,
  };
  const endpoint = `/api/v1/projects/${projectId}/runs`;
  let failedRun = "";
  for (const revision of ["buggy", "fixed"]) {
    const { stdout } = await execute(
      "python3",
      [resolve("../../examples/refund_agent.py"), "--revision", revision],
      { env: environment, timeout: 15_000 },
    );
    const info = JSON.parse(stdout) as {
      run_id: string;
      sent: number;
      unsent: number;
    };
    expect(info.sent).toBeGreaterThan(4);
    expect(info.unsent).toBe(0);
    const path = `${endpoint}/${info.run_id}`;
    const detail = await page.request.get(path);
    expect(detail.status()).toBe(200);
    expect(await detail.json()).toMatchObject({
      coverage: "complete",
      outcome: revision === "buggy" ? "error" : "ok",
    });
    expect((await outsider.request.get(path)).status()).toBe(404);
    expect((await outsider.request.get(`${path}/export`)).status()).toBe(404);
    const exported = await page.request.get(`${path}/export`);
    expect(exported.status()).toBe(200);
    expect(exported.headers()["cache-control"]).toContain("no-store");
    if (revision === "buggy") {
      failedRun = info.run_id;
      const result = await page.request.get(`${path}/replay-eligibility`);
      expect(await result.json()).toMatchObject({ eligible: true });
      expect(
        (await outsider.request.get(`${path}/replay-bundle`)).status(),
      ).toBe(404);
      const fixture = await page.request.get(`${path}/replay-bundle`);
      expect(fixture.status()).toBe(200);
      const directory = await mkdtemp(resolve(tmpdir(), "agentreplay-qa-"));
      try {
        const bundle = resolve(directory, "replay.json");
        await writeFile(bundle, await fixture.body(), { mode: 0o600 });
        const { stdout } = await execute(
          "python3",
          [
            "-m",
            "agentreplay_cli",
            "replay",
            "--bundle",
            bundle,
            "--agent",
            resolve("../../examples/refund_agent.py"),
          ],
          {
            env: {
              ...environment,
              PYTHONPATH: `${environment.PYTHONPATH}:${resolve("../../packages/cli/src")}`,
            },
            timeout: 15_000,
          },
        );
        expect(JSON.parse(stdout)).toMatchObject({
          status: "reproduced",
          outcome: "error",
        });
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    }
  }

  const runId = randomUUID();
  const startId = randomUUID();
  const topic = `${endpoint}/${runId}`;
  const batch = (events: object[]) =>
    page.request.post(`${topic}/events:batch`, {
      headers: { authorization: `Bearer ${token}` },
      data: { schema_version: 1, events },
    });
  const start = {
    event_id: startId,
    type: "run.started",
    sequence: 0,
    name: "Started",
    occurred_at: new Date().toISOString(),
    duration_ms: 0,
    status: "ok",
    data: { agent: "out-of-order", version: "v1", environment: "test" },
  };
  const finish = {
    ...start,
    event_id: randomUUID(),
    parent_event_id: startId,
    type: "run.finished",
    sequence: 1,
    name: "Finished",
    data: { dropped: false },
  };
  expect(await (await batch([finish])).json()).toEqual({
    accepted: 1,
    duplicate: 0,
    coverage: "partial",
  });
  expect(await (await batch([start])).json()).toEqual({
    accepted: 1,
    duplicate: 0,
    coverage: "complete",
  });
  const identical = await Promise.all([batch([finish]), batch([start])]);
  for (const retry of identical) {
    expect(await retry.json()).toEqual({
      accepted: 0,
      duplicate: 1,
      coverage: "complete",
    });
  }
  expect(
    (await batch([{ ...start, name: "Conflicting delivery" }])).status(),
  ).toBe(409);
  expect(
    (
      await batch([
        {
          ...start,
          data: {
            ...start.data,
            input: { password: "fictional test marker" },
            payload_state: "captured",
          },
        },
      ])
    ).status(),
  ).toBe(422);
  const history = await page.request.get(`${endpoint}?limit=1`);
  const list = (await history.json()) as {
    runs: { id: string }[];
    cursor: string;
  };
  expect(list.runs).toHaveLength(1);
  const second = await page.request.get(
    `${endpoint}?limit=1&cursor=${list.cursor}`,
  );
  expect(
    ((await second.json()) as { runs: { id: string }[] }).runs[0].id,
  ).not.toBe(list.runs[0].id);
  expect(
    (
      await page.request.get(
        `${endpoint}?limit=1&query=ref&cursor=${list.cursor}`,
      )
    ).status(),
  ).toBe(422);

  const activityUrl = `/api/v1/projects/${projectId}/activity`;
  expect((await outsider.request.get(activityUrl)).status()).toBe(404);
  const activity = await page.request.get(`${activityUrl}?days=30`);
  expect(activity.status()).toBe(200);
  const summary = (await activity.json()) as {
    days: { total: number; failed: number }[];
    last_recording_at: string;
  };
  expect(summary).toMatchObject({
    window_days: 30,
    total: 3,
    failed: 1,
    succeeded: 2,
    warnings: 0,
    timed_runs: 3,
  });
  expect(summary.days).toHaveLength(30);
  expect(summary.days.reduce((count, day) => count + day.total, 0)).toBe(3);
  expect(Date.parse(summary.last_recording_at)).toBeGreaterThan(0);
  const byEnv = await page.request.get(`${endpoint}?environment=test`);
  expect(await byEnv.json()).toMatchObject({
    runs: [{ id: runId, environment: "test" }],
    cursor: null,
  });
  const byRun = await page.request.get(`${endpoint}?query=${failedRun}`);
  expect(await byRun.json()).toMatchObject({
    runs: [{ id: failedRun, outcome: "error" }],
    cursor: null,
  });
  const oldest = await page.request.get(`${endpoint}?order=oldest&limit=1`);
  const first = (await oldest.json()) as {
    runs: { id: string }[];
    cursor: string;
  };
  expect(first.runs[0].id).toBe(failedRun);
  expect(
    (
      await page.request.get(
        `${endpoint}?order=oldest&limit=1&cursor=${first.cursor}`,
      )
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.get(`${endpoint}?limit=1&cursor=${first.cursor}`)
    ).status(),
  ).toBe(422);

  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Project activity" }),
  ).toBeVisible();
  await expect(page.getByText("2 of 3 with known outcomes")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Activity window" })
    .selectOption("30");
  await expect(page.getByText("2 of 3 with known outcomes")).toBeVisible();
  await page
    .getByRole("region", { name: "Execution history" })
    .getByLabel("Environment", { exact: true })
    .fill("test");
  await expect(page.getByRole("link", { name: /out-of-order/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /refund-agent/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("link", { name: /refund-agent/ })).toHaveCount(2);
  const projectScreenshots = process.env.AGENTREPLAY_TEST_SCREENSHOTS;
  for (const width of [1440, 1024, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    if (projectScreenshots && (width === 1440 || width === 375)) {
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      await page.screenshot({
        path: resolve(projectScreenshots, `project-${width}.png`),
        fullPage: true,
      });
    }
  }
  const workspaceAxe = await new AxeBuilder({ page })
    .include("#main-content")
    .analyze();
  expect(
    workspaceAxe.violations.flatMap(({ id, nodes }) =>
      nodes.map((node) => [id, node.target, node.failureSummary]),
    ),
  ).toEqual([]);
  const colorTheme = page.getByRole("combobox", { name: "Color theme" });
  await colorTheme.selectOption("light");
  const lightAxe = await new AxeBuilder({ page })
    .include("#main-content")
    .analyze();
  expect(lightAxe.violations.map(({ id }) => id)).toEqual([]);
  await colorTheme.selectOption("default");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator(`a[href$="run=${failedRun}"]`).click();
  await expect(
    page.getByRole("heading", { name: "refund-agent" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Step inspector" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Download replay bundle" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Jump to failure" }).click();
  await expect(
    page.getByRole("heading", { name: "Eligibility mismatch" }),
  ).toBeVisible();
  const screenshots = process.env.AGENTREPLAY_TEST_SCREENSHOTS;
  for (const width of [1440, 1024, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    if (screenshots && (width === 1440 || width === 375)) {
      await page.screenshot({
        path: resolve(screenshots, `stored-studio-${width}.png`),
        fullPage: true,
      });
    }
  }
  const access = await new AxeBuilder({ page })
    .include("#main-content")
    .analyze();
  expect(
    access.violations.flatMap(({ id, nodes }) =>
      nodes.map((node) => [id, node.target, node.failureSummary]),
    ),
  ).toEqual([]);

  await page.setViewportSize({ width: 375, height: 800 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(375);
  await page.getByRole("button", { name: "Graph", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Execution graph" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });

  const findingsPath = `${endpoint}/${failedRun}/findings`;
  expect((await outsider.request.get(findingsPath)).status()).toBe(404);
  await page.getByRole("button", { name: "Analyze recording" }).click();
  await expect(
    page.getByRole("heading", {
      name: /recorded refund decision contradicts/i,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Evidence 2", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "refund.policy", exact: true }),
  ).toBeVisible();

  await page
    .locator("summary")
    .filter({ hasText: "Save as regression test" })
    .click();
  await page.getByLabel("Suite name").fill("Refund eligibility");
  await page.getByLabel("Forbidden tool call site").fill("refund.issue");
  await page.getByRole("checkbox", { name: /I reviewed/ }).check();
  await page.getByRole("button", { name: "Approve regression suite" }).click();
  const suiteLink = page.getByRole("link", { name: "Download approved suite" });
  await expect(suiteLink).toBeVisible();
  const suitePath = (await suiteLink.getAttribute("href"))!;
  const storedSuite = await page.request.get(suitePath);
  expect(storedSuite.status()).toBe(200);
  expect((await outsider.request.get(suitePath)).status()).toBe(404);
  const suiteBytes = await storedSuite.body();
  const directory = await mkdtemp(resolve(tmpdir(), "agentreplay-suite-"));
  try {
    const suite = resolve(directory, "suite.json");
    await writeFile(suite, suiteBytes, { mode: 0o600 });
    if (process.env.AGENTREPLAY_TEST_SUITE_ARTIFACT) {
      await writeFile(process.env.AGENTREPLAY_TEST_SUITE_ARTIFACT, suiteBytes, {
        mode: 0o600,
      });
    }
    for (const [version, code, status] of [
      ["buggy", 1, "assertion_failed"],
      ["fixed", 0, "passed"],
    ] as const) {
      const result = await execute(
        "python3",
        [
          "-m",
          "agentreplay_cli",
          "test",
          "--suite",
          suite,
          "--agent",
          resolve("../../examples/refund_agent.py"),
          "--candidate-version",
          version,
        ],
        {
          env: {
            ...environment,
            PYTHONPATH: `${environment.PYTHONPATH}:${resolve("../../packages/cli/src")}`,
          },
          timeout: 15_000,
        },
      ).then(
        ({ stdout }) => ({ stdout, code: 0 }),
        (failure: { stdout: string; code: number }) => failure,
      );
      expect(result.code).toBe(code);
      expect(JSON.parse(result.stdout)).toMatchObject({
        status,
        candidate_version: version,
      });
      expect(result.stdout).not.toContain("demo_1042");
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  await page.getByRole("link", { name: "Back to projects" }).click();
  await expect(page).toHaveURL(
    new RegExp(`project=${projectId}#execution-history$`),
  );
  await expect(
    page.getByRole("heading", { name: "Ingestion keys" }),
  ).toBeVisible();
}
