# Babwave

Live radio and TV on a globe. Turn it, stop anywhere, and you are listening to what is on air there.

**Try it: [globe.babwave.workers.dev](https://globe.babwave.workers.dev)**

![Babwave: a globe covered in lights, each one a live radio station](docs/screenshot.png)

![Spinning the globe to tune in, then searching for a station](docs/demo.gif)

A two-minute tour of every feature: [docs/demo.mp4](docs/demo.mp4).

## Run it

```bash
pnpm install
pnpm dev        # http://localhost:3000 (downloads the catalogue on first run)
pnpm catalog    # refresh the station and channel catalogue
pnpm test       # unit tests
pnpm typecheck  # TypeScript
pnpm build      # production build
pnpm deploy     # build and deploy to Cloudflare Workers (needs `wrangler login`)
```

## What it does

- **Spin to tune.** Stop the globe and the station inside the centre ring starts playing, with its place and current weather shown underneath. The lock holds a station while you keep exploring.
- **Browse.** Explore (what is under the ring, popular, by country, the full list), Library (saved, your own stations, M3U playlists, collections shared with you) and AI picks.
- **TV mode.** Pick a country, then a channel.
- **Player.** Record a station to a file, sleep timer, radio alarm, postcard image, full-screen TV, Cast or AirPlay to a TV or speaker, hide a broken station.
- **Views.** Rain radar layer, ambient mode (the globe drifts with the controls hidden), car mode (very large controls).
- **The living globe.** The night side is shaded in real time, the player shows the local time at the station and, where the station announces it, the song that is playing. Stations other visitors are on right now pulse.
- **Things to try.** Sunrise radio (a station where the sun is coming up), Radio journey (fly between two countries, hearing a station from each on the way), Guess where (find a mystery station on the globe, scored by distance).
- **Coming back.** Station of the day, listening history, a passport of the countries you have heard, "more like this".
- **Sharing.** Copy a link to your saved list; whoever opens it sees the same stations. Any directory station can be embedded on another site with an `<iframe>` (player menu, "Copy embed code").
- **App-like.** Installable to a home screen, lock-screen and headphone controls, keyboard shortcuts (Space, ←/→, `/`, M, L, S, F).
- **Languages.** English, Spanish, French, German, Portuguese.

No accounts and no database: everything a visitor saves stays in their browser.

## Configuration

All optional. For local development copy `.dev.vars.example` to `.dev.vars`; in production use Worker secrets.

| Variable | Purpose |
| --- | --- |
| `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY` | AI picks through any OpenAI-compatible service (OpenAI, OpenRouter, Groq, a local Ollama, …). `AI_API_KEY` can be left out for local servers. |
| `ANTHROPIC_API_KEY` | AI picks through Claude instead. `AI_MODEL` overrides the default model. Used only when `AI_BASE_URL` is not set. |
| `VITE_REPO_URL` | Build-time. Shown on the About and Contact pages as the place to report problems. |
| `VITE_CONTACT_EMAIL` | Build-time. Shown on the Contact page. |

Without an AI provider, AI picks still offers its language, mood and genre buttons, which need no service. The language buttons only cover stations that declare a language in Radio Browser (about three in four).

## How it is put together

- **TanStack Start** (React 19, TanStack Router, Query and Virtual) on **Vite**, deployed as a **Cloudflare Worker**.
- **MapLibre GL JS** in globe projection, with Esri World Imagery tiles.
- **hls.js** for HLS streams; plain audio streams use the browser's own player.
- **Tailwind CSS 4** with shadcn/ui primitives.

| Path | What it does |
| --- | --- |
| `src/routes/index.tsx` | The page: globe, browsing panel, player, and the state that ties them together. |
| `src/components/Globe.tsx` | The MapLibre globe: dots, click-to-pick, spin-to-tune, rain layer, snapshots. |
| `src/components/StationPanel.tsx` | The browsing panel's frame; the lists inside are separate components. |
| `src/components/PlayerBar.tsx` | The player, with `TimersPopover`, recording and the station menu. |
| `src/lib/player.tsx` | One media element that plays radio and TV, with fallbacks, sleep timer and alarms. |
| `src/lib/catalog.ts` | Client-side catalogue: mapping, search, country grouping. |
| `src/lib/picks.ts` | Mood presets and the matcher that AI picks uses. |
| `src/lib/i18n.tsx`, `src/locales/` | Translations. English text is the key; add a language with one file. |
| `scripts/build-catalog.mjs` | Downloads and trims the open directories into `public/data/`. |
| `src/routes/api/stream.ts` | Audio relay, for `http://` streams and for recording. |
| `src/routes/api/playlist.ts` | Fetches an M3U playlist by link. |
| `src/routes/api/ai.ts`, `src/server/ai/` | AI picks: turns a sentence into a search plan. |
| `src/server/net.ts` | Guards that keep the fetching routes away from private networks. |

## Data

- **Radio**: [Radio Browser](https://www.radio-browser.info), every station that passes its health check (about 66,000).
- **TV**: [iptv-org](https://github.com/iptv-org/iptv), limited to `https` HLS streams a browser can open. Channels are placed at their country.
- **Placement**: only about 10,000 stations carry a position of their own. The rest name a country and sometimes a region; the catalogue script spreads those across their region or country using [Natural Earth](https://www.naturalearthdata.com) borders, fans out stations that share one identical coordinate, and re-places stations whose coordinates are on the wrong side of the world. The app marks all of these as approximate.
- The catalogue is a pair of static files (`public/data/radio.json`, about 16 MB, and `tv.json`). They are git-ignored and built by `pnpm catalog`; run it on a schedule to drop dead streams.

## The API

Four routes, all under `/api`. Errors share one shape: `{ "error": "<code>", "message": "<for people>" }`.

| Route | Purpose | Limit per visitor |
| --- | --- | --- |
| `GET /api/stream?url=` | Relays an audio stream (for `http://` stations and for recording). | 40 starts a minute; one connection lasts at most 6 hours. |
| `GET /api/playlist?url=` | Fetches an M3U playlist by link, up to 5 MB. | 6 a minute. |
| `POST /api/ai` | Turns a sentence into a search plan. Body: `{ "query": "…", "kind": "radio" \| "tv" }`. | 8 a minute, and 120 a minute across everyone. |
| `GET /api/nowplaying?url=` | The song title a radio stream announces, or `null`. Reads up to the stream's first metadata block and hangs up. | Shares the stream limit; 8-second cap. |
| `GET /api/station?id=` | One station from Radio Browser by id, for the embeddable player. | Shares the stream limit; cached for an hour. |
| `POST /api/listening` | A tab checks in with what it is playing and gets back how many other people are on which stations. | Shares the stream limit. |
| `GET /api/health` | For uptime checks. Reports whether AI picks is configured. | None. |

How they are protected (`src/server/guard.ts`, `src/server/net.ts`):

- **Own pages only.** Requests a browser makes on behalf of another website are refused, so other sites cannot embed the relay or spend your AI budget.
- **Rate limits** use Cloudflare's rate-limiting bindings, declared in `wrangler.jsonc`; adjust the numbers there. Cloudflare counts loosely across its network, so treat them as approximate: a burst can get somewhat more than the limit through before it is cut off. Off Cloudflare an in-memory counter applies the same limits per server process.
- **Public addresses only.** The relay and playlist fetcher refuse private, loopback and link-local addresses, credentials in URLs and non-http schemes, and re-check every redirect.
- **Bounded work.** Upstreams get 10 seconds to start answering; playlists 20 seconds and 5 MB in total; AI requests 2 KB and a 30-second timeout.
- **Narrow output.** The relay only passes audio content types; the playlist route refuses media files.
- **AI cost.** Repeated questions are answered from a small in-memory cache and do not count against the limits.
- **Logs** are single-line JSON (`api_refused`, `stream_rejected`, `ai_plan`, `ai_failed`), and `observability` is enabled in `wrangler.jsonc`.

Pages are served with `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` and `nosniff`; static files get cache headers from `public/_headers`.

## Keeping it fresh

Two GitHub Actions workflows are included:

- **CI** (`.github/workflows/ci.yml`) type-checks, tests and builds every push and pull request.
- **Refresh catalogue and deploy** (`.github/workflows/refresh.yml`) rebuilds the station catalogue and deploys once a day, so dead stations drop out. It needs two repository secrets: `CLOUDFLARE_API_TOKEN` (a token made from Cloudflare's "Edit Cloudflare Workers" template) and `CLOUDFLARE_ACCOUNT_ID`. Until they are set the job fails with a message saying so.

## Listening now

The "listening now" rings use one Durable Object (`src/server/listeners.ts`) that keeps a random per-tab code and a station id in memory for a couple of minutes. It needs no setup: the binding and migration are in `wrangler.jsonc`. Every open tab checks in about once a minute, which counts against your Durable Objects request allowance; if that runs out, or on a host without Durable Objects, the feature shows nobody and nothing else is affected.

## Before going public

- **Esri imagery** needs an ArcGIS account and API key for production use; the tile URL is in `src/components/Globe.tsx`.
- **Rate-limit namespaces.** The four `namespace_id` values in `wrangler.jsonc` must be unique in your Cloudflare account.
- **Hosting somewhere other than Cloudflare.** The address check judges a URL as written, so a public hostname that resolves to a private address is not caught. A Worker cannot reach your private network, but another host might: block private ranges at the network level there, and put a shared rate limiter in front.
- **No Content-Security-Policy yet.** Streams, logos and tiles come from thousands of hosts, so a useful policy needs care; add one if your threat model calls for it.
- **Recording** copies a broadcast. Check that offering it is acceptable where you operate.
- **Privacy and Terms pages** are a plain-language starting point, not legal advice. Review them for your deployment.
- **Translations** were written without review by native speakers.
- **Cast** uses Google's default receiver (Chromium browsers) and AirPlay in Safari; neither has been tested against a physical device.

## Licence

MIT; see `LICENSE`. The station and channel data belongs to its sources (Radio Browser, iptv-org, Natural Earth) under their own terms, and the map imagery to Esri.
