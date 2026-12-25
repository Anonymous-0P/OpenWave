import { test, expect } from "@playwright/test";
test("live discovery and search", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".cards button").first()).toBeVisible({
    timeout: 25000,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  if (process.env.UPDATE_SCREENSHOTS) {
    await page.waitForTimeout(4200);
    await page.screenshot({ path: "docs/home.png" });
  }
  await page.getByPlaceholder("Search tracks and artists").fill("jazz");
  await expect(page.locator(".row").first()).toBeVisible({ timeout: 18000 });
});
function silentWav() {
  const wav = Buffer.alloc(160044);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(160000, 40);
  return wav;
}
test("local player, playlist and offline persistence", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.locator("#files").setInputFiles({
    name: "silence.wav",
    mimeType: "audio/wav",
    buffer: silentWav(),
  });
  await page.locator(".row .item").click();
  await page.getByLabel("Pause", { exact: true }).click();
  await page.getByLabel("Seek").press("ArrowRight");
  await expect(page.getByLabel("Seek")).not.toHaveValue("0");
  await page.getByLabel("Shuffle").click();
  await expect(page.getByLabel("Shuffle")).toHaveClass(/active/);
  await page.getByLabel("Repeat").click();
  await expect(page.getByLabel("Repeat")).toHaveClass(/active/);
  await page.getByLabel("Track options").click();
  await page.getByText("Add to queue").click();
  await page.getByLabel("Queue", { exact: true }).click();
  await expect(page.locator(".row")).toHaveCount(2);
  await page.getByText("Local files").click();
  await page.locator("main").getByLabel("Like", { exact: true }).click();
  await page.getByLabel("Create playlist").click();
  await page.getByPlaceholder("Playlist name").fill("Collection");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByText("Liked songs").click();
  await page.getByLabel("Track options").click();
  await page.getByText("Add to Collection").click();
  await context.setOffline(true);
  await page.reload();
  await page.getByText("Collection", { exact: true }).click({ timeout: 4000 });
  await page.locator(".row .item").click();
  await expect(page.getByLabel("Pause", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
test("Bollywood discovery stays in OpenWave", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Discover", exact: true }).click();
  await page.getByRole("button", { name: "Bollywood", exact: true }).click();
  await expect(page.locator('a[href*="music.youtube.com"]')).toHaveCount(0);
  await expect(page.locator(".row .tag").first()).toHaveText("Audius", {
    timeout: 20000,
  });
  await page.getByRole("button", { name: "YouTube", exact: true }).click();
  await expect(page.getByPlaceholder("YouTube title or link")).toHaveValue(
    "Bollywood",
  );
  await expect(page.locator(".row")).toHaveCount(0);
});
test.describe("YouTube playback", () => {
  test.use({ serviceWorkers: "block" });
  test("direct links keep one tab, pause local audio and release the visible player", async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("https://www.youtube-nocookie.com/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<p>Embedded player test</p>",
      }),
    );
    const sent: string[] = [];
    page.on("request", (r) => sent.push(r.url()));
    await page.goto("/");
    await page.locator("#files").setInputFiles({
      name: "silent.wav",
      mimeType: "audio/wav",
      buffer: silentWav(),
    });
    await page.locator(".row .item").click();
    await expect(page.getByLabel("Pause", { exact: true })).toBeVisible();
    await page
      .getByPlaceholder("Search tracks and artists")
      .fill("https://music.youtube.com/watch?v=jNQXAC9IVRw&si=privateMarker");
    await expect(
      page.getByRole("button", { name: "YouTube", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("iframe")).toHaveCount(0);
    const request = page.waitForRequest(
      "https://www.youtube-nocookie.com/embed/**",
    );
    await page.getByText("Play here", { exact: true }).click();
    expect(await (await request).headerValue("referer")).toBe(page.url());
    const frame = page.locator("dialog iframe");
    await expect(frame).toBeVisible();
    expect((await frame.boundingBox())!.height).toBeGreaterThanOrEqual(200);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(390);
    expect(context.pages()).toHaveLength(1);
    await page.getByLabel("Close video").click();
    await expect(frame).toHaveCount(0);
    await expect(page.getByLabel("Play", { exact: true })).toBeVisible();
    await page.getByPlaceholder("YouTube title or link").press("Enter");
    await expect(frame).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(frame).toHaveCount(0);
    await page.getByRole("button", { name: "Combined" }).click();
    await expect(
      page.getByPlaceholder("Search tracks and artists"),
    ).toHaveValue("");
    expect(sent.some((url) => url.includes("privateMarker"))).toBe(false);
    expect(await page.evaluate(() => localStorage.recent || "")).not.toContain(
      "privateMarker",
    );
  });
  test("main bar searches YouTube automatically and opens only the selected video", async ({
    page,
    context,
  }) => {
    const queries: string[] = [];
    await page.route("**/api/youtube**", (route) => {
      if (route.request().method() === "HEAD")
        return route.fulfill({ status: 204 });
      queries.push(new URL(route.request().url()).searchParams.get("q")!);
      return route.fulfill({
        json: [
          {
            title: "First video",
            channel: "Another channel",
            id: "abcdefghijk",
          },
          { title: "Test &amp; Video", channel: "Test", id: "jNQXAC9IVRw" },
        ],
      });
    });
    await page.route("https://www.youtube-nocookie.com/**", (route) =>
      route.fulfill({ body: "" }),
    );
    await page.goto("/");
    const input = page.getByPlaceholder("Search tracks and artists");
    await input.fill("हिंदी");
    await input.fill("हिंदी & pop");
    expect(queries).toEqual([]);
    await expect(page.locator(".video-result")).toHaveCount(2);
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Audio tracks" }),
    ).toBeVisible();
    await page.getByText("Test & Video", { exact: true }).click();
    expect(queries).toEqual(["हिंदी & pop"]);
    await expect(page.locator("dialog iframe")).toHaveAttribute(
      "src",
      /^https:\/\/www.youtube-nocookie.com\/embed\/jNQXAC9IVRw\?/,
    );
    expect(context.pages()).toHaveLength(1);
  });
  test("keyless title search verifies links, filters mismatches and expands results on mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/youtube**", (route) =>
      route.fulfill({ status: 200 }),
    );
    const ids = [
      "jNQXAC9IVRw",
      "abcdefghijk",
      "12345678901",
      "12345678902",
      "12345678903",
    ];
    const titles: string[] = [];
    const lookups: string[] = [];
    await page.route("https://en.wikipedia.org/w/api.php**", (route) => {
      const url = new URL(route.request().url());
      titles.push(url.searchParams.get("gpssearch")!);
      return route.fulfill({
        json: {
          query: {
            pages: [
              {
                title: "Example (song)",
                index: 1,
                extlinks: [
                  ...[...ids, ids[0]].map((id) => ({
                    url: "https://www.youtube.com/watch?v=" + id,
                  })),
                  { url: "https://untrusted.invalid/watch?v=00000000000" },
                ],
              },
            ],
          },
        },
      });
    });
    await page.route("https://www.youtube.com/oembed**", (route) => {
      const watch = new URL(route.request().url()).searchParams.get("url")!;
      const id = new URL(watch).searchParams.get("v")!;
      lookups.push(id);
      return route.fulfill({
        json: {
          title: id === ids[1] ? "Unrelated clip" : "Example · " + id,
          author_name: "Test channel",
          html: "<iframe></iframe>",
        },
      });
    });
    await page.route("https://www.youtube-nocookie.com/**", (route) =>
      route.fulfill({ body: "" }),
    );
    await page.goto("/");
    await page.getByPlaceholder("Search tracks and artists").fill("Example");
    await expect(page.locator(".video-result")).toHaveCount(3);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: "View all 4" }).click();
    await expect(page.locator(".video-result")).toHaveCount(4);
    await expect(page.getByText("Unrelated clip")).toHaveCount(0);
    expect(titles).toEqual(["Example"]);
    expect(lookups.sort()).toEqual([...ids].sort());
    await expect(page.locator("iframe")).toHaveCount(0);
    await page.locator(".video-result").last().click();
    await expect(page.locator("dialog iframe")).toHaveAttribute(
      "src",
      /embed\/12345678903\?/,
    );
    await page.getByLabel("Close video").click();
    await page.getByLabel("Clear search").click();
    await expect(page.locator(".video-result")).toHaveCount(0);
  });
});
