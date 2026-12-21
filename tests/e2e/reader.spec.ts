import { expect, test } from "@playwright/test";

test("demo: one click into a populated library and reading stats", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await expect(page.getByText(/demo/i).first()).toBeVisible();
  await page.goto("/library");
  await expect(page.locator("h1")).toContainText("Your library");
  await page.goto("/stats");
  await expect(page.locator("h1")).toBeVisible();
});

test("sign up, add a book, move the dot, and hide activity from public views", async ({ page }) => {
  const name = `e2e${Date.now().toString(36)}`;
  await page.goto("/signup");
  await page.getByLabel("Username").fill(name);
  await page.getByLabel("Your name", { exact: true }).fill("E2E Reader");
  await page.getByLabel("Email").fill(`${name}@example.com`);
  await page.getByLabel(/^Password/).fill("correct horse battery");
  await page.getByRole("button", { name: /create account/i }).click();
  await page.waitForURL("**/library?welcome=1");

  await page.goto("/books/OL893414W");
  await page.getByRole("radio", { name: "Reading", exact: true }).click();
  const dot = page.getByRole("slider", { name: "Your page in Dune" });
  await expect(dot).toBeVisible();
  await dot.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("PageUp");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(dot).toHaveAttribute("aria-valuenow", "50");
  await page.reload();
  await expect(dot).toHaveAttribute("aria-valuenow", "50");
  const publicReading = async () => (await (await page.request.get(`/api/v1/users/${name}/reading`)).json()).reading;
  expect(await publicReading()).toHaveLength(1);
  await page.getByRole("button", { name: "Hide from profile" }).click();
  await expect(page.getByRole("button", { name: "Show on profile" })).toBeVisible();
  expect(await publicReading()).toEqual([]);
  const widget = await page.request.get(`/embed/${name}/reading.svg`);
  expect(widget.headers()["content-security-policy"]).toContain("frame-ancestors *");
  expect(await widget.text()).not.toContain("Dune");
  await page.getByText("Add a passage", { exact: true }).click();
  await page.locator("#hl-body").fill("Private reading note");
  await page.locator("#hl-note").fill("desert");
  await page.getByLabel("Keep it private").check();
  await page.getByRole("button", { name: "Save highlight" }).click();
  await expect(page.getByText("Private reading note", { exact: true })).toBeVisible();
  await page.goto("/library/passages?q=desert");
  await expect(page.getByText("Private reading note")).toBeVisible();
  await page.goto("/library/passages?q=ocean");
  await expect(page.getByText("No matching passages.")).toBeVisible();
});

test("public API: search, book, OpenAPI, errors", async ({ request }) => {
  const s = await request.get("/api/v1/search?q=dune&limit=3");
  expect(s.ok()).toBe(true);
  const body = await s.json();
  expect(body.results[0].title).toBe("Dune");
  expect(s.headers()["x-ratelimit-remaining"]).toBeDefined();

  expect((await request.get("/api/v1/books/OL893414W")).ok()).toBe(true);
  expect((await request.get("/api/v1/openapi.json")).ok()).toBe(true);
  expect((await request.get("/api/v1/nope")).status()).toBe(404);
  expect((await request.get("/api/v1/me")).status()).toBe(401);
  expect((await request.delete("/api/v1/search")).status()).toBe(405);
});

test("state-changing routes reject cross-site requests", async ({ request }) => {
  const r = await request.post("/demo", { headers: { Origin: "https://evil.example" }, maxRedirects: 0 });
  expect(r.status()).toBe(403);
});

test("import a Goodreads export and download the matched reading history", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await page.waitForURL("/");
  await expect(page.getByRole("heading", { name: "Reading now" })).toBeVisible();
  await page.goto("/import");
  await page.locator("#file").setInputFiles({
    name: "books.csv", mimeType: "text/csv",
    buffer: Buffer.from("Book Id,Title,Author,ISBN13,My Rating,Exclusive Shelf,Date Read\n1,Dune,Frank Herbert,9781402523601,5,read,2024/03/02\n"),
  });
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Import report" })).toBeVisible();
  await expect(page.getByText("1 of 1 books are in your library.")).toBeVisible();
  const exported = await page.request.get("/settings/export");
  expect((await exported.json()).library).toContainEqual(expect.objectContaining({ id: "OL893414W" }));
  expect(await (await page.request.get("/settings/export?format=csv")).text()).toContain("Dune");
});

test("scanner manual fallback finds a known ISBN and generates a share card", async ({ page }) => {
  await page.goto("/scan");
  await page.getByLabel("ISBN", { exact: true }).fill("9781402523601");
  await page.getByRole("button", { name: "Look up" }).click();
  await page.waitForURL("**/books/OL893414W");
  const card = await page.request.get("/og/book/OL893414W");
  expect(card.headers()["content-type"]).toContain("image/png");
  expect((await card.body()).readUInt32BE(16)).toBe(1200);
});

test("desk display: an API key reads the compact payload and the API page previews the panel", async ({ page }) => {
  const name = `dsp${Date.now().toString(36)}`;
  await page.goto("/signup");
  await page.getByLabel("Username").fill(name);
  await page.getByLabel("Your name", { exact: true }).fill("Desk Reader");
  await page.getByLabel("Email").fill(`${name}@example.com`);
  await page.getByLabel(/^Password/).fill("correct horse battery");
  await page.getByRole("button", { name: /create account/i }).click();
  await page.waitForURL("**/library?welcome=1");

  await page.goto("/books/OL893414W");
  await page.getByRole("radio", { name: "Reading", exact: true }).click();
  const dot = page.getByRole("slider", { name: "Your page in Dune" });
  await dot.focus();
  await page.keyboard.press("PageUp");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.goto("/settings");
  await page.getByLabel("Key name").fill("desk display");
  await page.getByRole("button", { name: "Create key" }).click();
  const key = (await page.locator("code.select-all").textContent())!.trim();
  expect(key).toMatch(/^lx_/);

  const unauth = await page.request.get("/api/v1/me/display");
  expect(unauth.status()).toBe(401);
  const res = await page.request.get("/api/v1/me/display", { headers: { Authorization: `Bearer ${key}` } });
  expect(res.ok()).toBe(true);
  const text = await res.text();
  expect(text).toMatch(/^[\x20-\x7e\s]*$/);
  const body = JSON.parse(text);
  expect(body).toMatchObject({ v: 1, name: "Desk Reader", refresh_s: 1800 });
  expect(body.reading[0]).toMatchObject({ title: "Dune", page: 10, pages: 604 });

  await page.goto("/developers#display");
  await expect(page.getByRole("img", { name: "Preview of the e-ink desk display" })).toBeVisible();
});
