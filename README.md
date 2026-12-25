# OpenWave

A browser music player built with React, strict TypeScript, Zustand, Tailwind and Vite. No account, ad insertion, telemetry, backend or required API key.

![OpenWave home in Edge](docs/home.png)

[Light appearance](docs/light.png) · [Mobile Home](docs/mobile.png) · [Now Playing](docs/now-playing.png) · [Mobile Now Playing](docs/mobile-player.png)

## Run locally

Use Node 24 and npm from this directory. On Windows use npm.cmd if PowerShell blocks npm.ps1.

```sh
npm install
npm run dev
```

Open the printed URL. Stop the dev server with Ctrl+C. To test installation and offline behavior, use the production build.

```sh
npm run build
npm run preview
```

Open the preview address online once and allow the service worker to install. Use the browser's Install or Add to Home Screen action where available. Updates activate after all tabs close. The app caches only its own shell and bundles. Keep original files backed up. Browser quotas, private browsing and eviction affect local storage.

## Listening

Home starts with weekly Audius trends. The player previews the first track without starting audio or adding it to history. Album suggestions use the most common genre in those trends. Made for you appears when likes or listening history match an artist or genre.

Press Ctrl+K or ⌘K to focus search. Use the arrow keys to move through results and Enter to select. Albums and Playlists include Audius collections in Combined and Audius searches. The library groups artists and tagged albums from imported files, playlists, likes and history. New imports can show embedded lyrics. Open the player for track details, lyrics and queue controls. Auto indicates that the provider controls stream quality. OpenWave displays bitrate and format when reported.

On phones, Home, Search and Library remember where you left off during the session. Tap the selected tab to return to its main screen or scroll to the top. Tap Search again to edit your query. Discover is in the Search header. Open Library for Settings, playlists and local music. Tap the mini player to expand it. Swipe down on the artwork to return.

Discover searches track metadata and offers genre keywords and provider selection. Select a cover to play its list. Click the current track to expand playback. Track options include source attribution, queue actions and playlist membership. Drag queue rows on desktop to reorder. Space toggles playback and left/right skip tracks when focus is outside controls. Repeat cycles through one, all and off. System media controls depend on platform support.

Import music copies files into IndexedDB. Local files can play offline in the browser that imported them. Metadata and small embedded covers are read on device. The local equalizer uses ten Web Audio filters. Original FLAC, WAV, ALAC, AAC, MP3, Ogg and Opus playback depends on the browser and container. No upsampling or transcoding is applied. Reported bitrate may be an estimate from the parser.

## Architecture and APIs

- src/main.tsx coordinates navigation and search. src/useCatalog.ts handles provider requests and result grouping. src/Catalog.tsx renders the library and discovery views. src/Shell.tsx, src/Playback.tsx and src/Settings.tsx share controls from src/ui.tsx and design tokens from src/style.css. Recommendations score artist and genre matches against the latest 150 history entries and likes. Private listening pauses new history and recent searches. Reset history preserves likes.
- src/player.ts keeps independent HTML audio elements for remote and local sources outside React. This avoids forcing cross-origin streams through Web Audio. Zustand holds the live queue. IndexedDB stores lists and files. Preferences and recent queries use localStorage.
- src/providers.ts maps provider searches into Track objects. Requests have cancellation, a five-minute memory cache, a timeout and bounded retries for transient errors. Long rate limits surface an error. Audius request failures fall back to Archive, which can receive the same search. No proxy or server credentials are used. Providers and artwork hosts receive normal browser request metadata.
- [Audius API](https://docs.audius.co/api/) supplies public weekly trends, search, art and stream links for tracks marked streamable and ungated. Anonymous quotas apply. Playback may fail when content, permissions or network nodes change.
- [Archive metadata](https://archive.org/developers/metadata.html) uses advanced search followed by item metadata checks for CC0 markings and original audio files. Uploader declarations cannot guarantee rights. Search results may include spoken audio. No download feature is enabled.
- [Jamendo](https://developer.jamendo.com/v3.0/tracks) is optional. Register an application in the developer portal and enter only its public client ID in Settings. Select Jamendo in Discover. Verify API plan, usage terms, attribution and track rights before publication. Never enter a client secret. Quotas and cross-origin availability can vary.
- public/sw.js is a template. npm run build runs shell.mjs to inject the emitted assets and cache version. Deploy the complete dist folder.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run e2e
```

Local Playwright uses installed Edge. CI uses Chromium with CI=true and npx playwright install --with-deps chromium. The live Audius tests require network access. Set UPDATE_SCREENSHOTS=1 to refresh docs/home.png. The offline test generates a silent WAV in memory. YouTube UI tests intercept the embedded player and title search so they do not consume quota or depend on a particular video's availability. They check the browser player state and navigation, not speaker output.

## Deployment

- GitHub Pages — select GitHub Actions as the Pages source. Manually run Check and publish on main. Ordinary pushes and pull requests only run checks.
- Cloudflare Pages — use Node 24, build command npm run build and output directory dist. No environment secrets.
- Docker — run docker build -t openwave . then docker run --rm -p 8080:80 openwave and open http://localhost:8080. Terminate HTTPS for public hosting. Use a dedicated origin.

## Scope and roadmap

This is a functional core release. Cross-browser installation, live stream playback, Jamendo credentials, deployment and Lighthouse targets still require validation. Source quality is automatic. No bitrate selector, remote downloads, crossfade, guaranteed gapless transitions, synced lyrics, visualizer or library export. The queue and sleep timer are session-only. Large libraries may be slow because lists include embedded artwork. The first roadmap items are normalized library storage, accessibility testing and provider contract tests. Further work includes MusicBrainz and Cover Art Archive metadata, personal OpenSubsonic servers and richer provider methods.

## Licensing

[MIT](LICENSE) covers original code. See [third-party notices](public/NOTICES.txt). Music, artwork, provider data and screenshot artwork retain their respective rights. Keep artist and provider attribution and original links intact. Stream only authorized material. Verify current provider terms and permissions before publishing any content or screenshots. See [security](SECURITY.md) and [contributing](CONTRIBUTING.md).

## Bollywood and multilingual discovery

Choose Discover → Bollywood or type a song name, artist, language or genre in the original script. Combined searches local tags and Audius plus Jamendo if configured. Archive remains separately searchable and provides fallback on provider failures. Select Local before typing to keep search terms on device. Catalogs may include covers and remixes, and availability of specific commercial recordings varies by service and region.

## YouTube in OpenWave

Type a song title in the main search bar. Combined shows up to three YouTube videos above audio tracks. Select a video to play it in OpenWave, or select **View all** for additional matches. Choose the YouTube filter for video results only. Searches start after a short pause. Changing the query cancels the previous request. Playback starts only after you choose a video.

Without a key, OpenWave finds public video links via [Wikipedia’s external links API](https://www.mediawiki.org/wiki/API:Extlinks) and [Wikidata video IDs](https://www.wikidata.org/wiki/Property:P1651), then checks titles and channels through YouTube’s [oEmbed endpoint](https://oembed.com/providers.json). This limited catalog works best with the song title alone. Titles missing from these indexes, alternate spellings and transliterations may have no results. No search page scraping is involved.

You can also paste an HTTPS YouTube, YouTube Music or youtu.be link and select **Play here** or press Enter. Supported public playlist links work too. If autoplay is blocked, tap the video. Some owners, regions and accounts restrict embedding.

Opening the visible [privacy-enhanced embed](https://support.google.com/youtube/answer/171780?hl=en) pauses the audio queue. Close the dialog or switch tabs to stop video playback. Resume the queue manually. YouTube controls its own player, branding, links and any ads. OpenWave does not extract, cache, download, equalize or play YouTube audio in the background. See the [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies).

### Optional broader search through YouTube Data API

1. Enable YouTube Data API v3 for your Google Cloud project and [create an API key](https://developers.google.com/youtube/v3/getting-started). Restrict it to this API. Keep it out of browser code and version control.
2. For local use, put `YOUTUBE_API_KEY=your_key` in `.env.local` next to package.json and restart dev or preview. Do not prefix the name with VITE_. Cloudflare Pages can use the same secret with the included functions/api/youtube.ts. GitHub Pages and the static nginx image use public links by default.
3. The app automatically switches to [search.list](https://developers.google.com/youtube/v3/docs/search/list) for title searches. Each uncached request uses quota. Selecting a video still opens the same in-app player.

The fixed search endpoint accepts short queries and returns only embeddable video metadata. It uses a per-instance burst limit. For public hosting, also enforce project quotas and server-side rate limits. Avoid retaining query strings in access logs. In Combined and YouTube, the configured server and Google receive search terms. Without a key, Wikimedia receives the terms and YouTube receives the video IDs. Loading thumbnails and video shares browser information such as IP address and the embedding origin with Google. Google may use cookies and browser storage. Combined can save recent searches locally. Private listening disables recent search saving and the in-memory video result cache (up to ten searches reused for three minutes). Select Local before typing to search on device. By using YouTube features you agree to the [YouTube Terms of Service](https://www.youtube.com/t/terms). See [Google’s Privacy Policy](https://policies.google.com/privacy).
