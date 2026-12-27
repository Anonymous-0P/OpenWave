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
  await expect(
    page.getByRole("heading", { name: "Collection", exact: true }),
  ).toBeVisible();
  await page.getByText("Liked songs").click();
  await page.getByLabel("Track options").click();
  const menu = page.getByRole("dialog", { name: "Track options" });
  await menu
    .getByRole("button", { name: "Add to Collection", exact: true })
    .click();
  // The menu stays open until IndexedDB commits the playlist change.
  await expect(menu).toBeHidden();
  await context.setOffline(true);
  await page.reload();
  await page.getByText("Collection", { exact: true }).click({ timeout: 4000 });
  await expect(
    page.getByRole("heading", { name: "Collection", exact: true }),
  ).toBeVisible();
  const restored = page.locator("main .row .item");
  await expect(restored).toHaveCount(1);
  await expect(restored.locator("b")).toHaveText("silence.wav");
  await restored.click();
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

test.describe("OpenWave interface", () => {
  test.use({ serviceWorkers: "block", reducedMotion: "reduce" });
  test.beforeEach(async ({ page }) => {
    const track = {
      title: "Test recording",
      id: "a123",
      is_streamable: true,
      genre: "Acoustic",
      duration: 10,
      user: { name: "Test artist" },
      permalink: "/artist/test",
    };
    await page.route("https://api.audius.co/**", (route) => {
      if (route.request().url().includes("/search/full?"))
        return route.fulfill({
          json: {
            data: {
              albums: [
                {
                  playlist_name: "Test album",
                  id: "album123",
                  track_count: 1,
                  user: track.user,
                },
              ],
              playlists: [],
            },
          },
        });
      return route.fulfill({ json: { data: [track] } });
    });
    await page.goto("/");
  });
  test("keyboard search, album navigation and theme persistence", async ({
    page,
  }) => {
    await page.getByLabel("Collapse sidebar").click();
    await page.getByLabel("Expand sidebar").click();
    await page.keyboard.press("Control+k");
    const input = page.getByPlaceholder("Search tracks and artists");
    await expect(input).toBeFocused();
    await page.getByRole("button", { name: "Audius", exact: true }).click();
    await input.fill("test");
    await expect(page.locator(".track")).toHaveCount(1);
    await input.press("ArrowDown");
    await expect(page.locator(".track .item")).toBeFocused();
    await page.locator(".category").getByText("Albums").click();
    await page.getByText("Test album").click();
    await expect(page.locator(".track")).toHaveCount(1);
    await page.getByLabel("Back", { exact: true }).click();
    await expect(input).toHaveValue("test");
    await page.getByLabel("Use light theme").click();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
  test("an aborted playlist write stays open for retry", async ({ page }) => {
    await page.getByLabel("Create playlist").click();
    const dialog = page.getByRole("dialog", { name: "New playlist" });
    await dialog.getByPlaceholder("Playlist name").fill("Retry");
    // A successful put alone is insufficient. Abort before the transaction commits.
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        const request = put.call(this, value, key);
        if (key === "library" && value["#Retry"]) {
          IDBObjectStore.prototype.put = put;
          request.addEventListener("success", () => this.transaction.abort());
        }
        return request;
      };
    });
    const create = dialog.getByRole("button", { name: "Create", exact: true });
    await create.click();
    await expect(dialog.getByRole("alert")).toContainText("Playlist not saved");
    // The modal makes the sidebar inert, so inspect its DOM even while hidden.
    await expect(
      page.locator('.sidebar button[aria-label="Retry"]'),
    ).toHaveCount(0);
    await expect(create).toBeEnabled();
    await create.click();
    await expect(page.getByRole("heading", { name: "Retry" })).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Retry", exact: true }),
    ).toBeVisible();
  });
  test("mobile library, local search, track information and queue", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("#files").setInputFiles(
      ["One", "Two"].map((name) => ({
        name: name + ".wav",
        mimeType: "audio/wav",
        buffer: silentWav(),
      })),
    );
    await expect(page.locator(".track")).toHaveCount(2);
    await page.locator(".track .item").first().click();
    await page.getByLabel("Pause", { exact: true }).click();
    await page.locator(".player .item").click();
    const now = page.getByRole("dialog");
    await now.getByLabel("Track information", { exact: true }).click();
    await expect(now.getByText(/8000 Hz/)).toBeVisible();
    await now.getByLabel("Close panel").click();
    await now.getByLabel("Queue", { exact: true }).click();
    await expect(now.locator(".queue-item")).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(now).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(now).toHaveCount(0);
    await page.getByRole("button", { name: "Library", exact: true }).click();
    await page
      .getByRole("button", { name: "Local files", exact: true })
      .click();
    await page.getByLabel("Grid", { exact: true }).click();
    await expect(page.locator(".tile-play")).toHaveCount(2);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("button", { name: "Local", exact: true }).click();
    await page.getByPlaceholder("Search tracks and artists").fill("Two");
    await expect(page.locator(".tile-play")).toHaveCount(1);
  });
  test.describe("mobile navigation", () => {
    test.use({
      viewport: { width: 390, height: 700 },
      hasTouch: true,
      isMobile: true,
    });
    test("keeps tab position, search filters and nested Library destinations", async ({
      page,
    }) => {
      const tabs = page.getByRole("navigation", { name: "Tabs" });
      const tap = (name: string) =>
        tabs.getByRole("button", { name, exact: true }).tap();
      const input = page.getByRole("textbox");
      await tap("Library");
      await page.getByRole("button", { name: "Settings", exact: true }).tap();
      await page.evaluate(() => window.scrollTo(0, 310));
      await tap("Search");
      await expect(input).toBeFocused();
      await page.getByRole("button", { name: "Local", exact: true }).tap();
      await input.fill("private test");
      await tap("Library");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Settings",
      );
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(310);
      await tap("Library");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Library",
      );
      await tap("Search");
      await expect(input).toHaveValue("private test");
      await expect(
        page.getByRole("button", { name: "Local", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(tabs.locator("[aria-current]")).toHaveText("Search");
      expect(
        await page.evaluate(
          () => JSON.stringify(history.state) + location.href,
        ),
      ).not.toContain("private");
      await page.evaluate(() => window.scrollTo(0, 220));
      await tap("Search");
      await expect(input).toBeFocused();
      await expect(input).toHaveValue("private test");
    });
    test("returns to the originating tab with Back and browser history", async ({
      page,
    }) => {
      const tabs = page.locator(".tabs");
      await page.locator(".artist").first().tap();
      await expect(tabs.locator("[aria-current]")).toHaveText("Home");
      await page.getByRole("button", { name: "Back", exact: true }).tap();
      const title = page.getByRole("heading", { level: 1 });
      await expect(title).toHaveText("Home");
      await tabs.getByText("Library").tap();
      await page.getByRole("button", { name: "Liked songs" }).tap();
      await page.goBack();
      await expect(title).toHaveText("Library");
      await page.goForward();
      await expect(title).toHaveText("Liked songs");
      await page.getByRole("button", { name: "Back", exact: true }).tap();
      await expect(title).toHaveText("Library");
      await tabs.getByText("Search").tap();
      await page.getByRole("button", { name: "Discover", exact: true }).tap();
      await expect(title).toHaveText("Discover");
      await expect(tabs.locator("[aria-current]")).toHaveText("Search");
    });
    test("keeps controls clear of the player after rotation", async ({
      page,
    }) => {
      for (const [width, height] of [
        [320, 568],
        [844, 390],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        const tabs = await page.locator(".tabs").boundingBox();
        const player = await page.locator(".player").boundingBox();
        expect(
          await page.evaluate(() => document.body.scrollWidth),
        ).toBeLessThanOrEqual(width);
        expect(
          player!.y + player!.height <= tabs!.y ||
            player!.x + player!.width <= tabs!.x,
        ).toBe(true);
        for (const button of await page.locator(".tabs button").all()) {
          const rect = await button.boundingBox();
          expect(rect!.height).toBeGreaterThanOrEqual(44);
          expect(rect!.width).toBeGreaterThanOrEqual(44);
        }
      }
    });
  });

  for (const width of [390, 768, 1024, 1440, 1920]) {
    test("responsive home at " + width, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.locator(".tile-play").first().waitFor();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const player = await page.locator(".player").boundingBox();
      expect(player!.x).toBeGreaterThan(0);
      expect(player!.x + player!.width).toBeLessThan(width);
      if (width === 390) {
        const tabs = await page.locator(".tabs").boundingBox();
        expect(player!.y + player!.height).toBeLessThan(tabs!.y);
      }
    });
  }
});
