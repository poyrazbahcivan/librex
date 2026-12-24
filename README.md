# Librex

Keep your place in a book and talk about it without reading past your page. Drag the green dot or move it with the keyboard. The server sends the text of a discussion post only when you reach its stop, unless you wrote it yourself.

![Librex showing Dune on a reading line](docs/screenshots/home1440.png)

## Try it

Choose **Try the demo** for a private sample library that expires after 24 hours. Open a book, mark it as reading, and use Page Up to advance ten pages. Try a description in search, compare your progress with a club, or open **How it is built** for the case study.

[Phone view](docs/screenshots/home390.png) · [Sample library](docs/screenshots/library1440.png) · [Reading stats](docs/screenshots/stats390.png)

- Import Goodreads or StoryGraph CSV, inspect uncertain matches, and export your account as JSON or library as CSV.
- Scan ISBNs, organize shelves, save passages and private notes, rate in quarter stars, and set a goal in books or pages.
- Discover books by genre, mood, pace, length or a natural-language description. The model runs on the host.
- Create lists, answer prompts, schedule club checkpoints and exchange physical books without credits or payments.

## Desk display

`hardware/librex-eink` is firmware for an ESP32 with a 4.2 inch e-paper panel. It calls `GET /api/v1/me/display` with a personal key, draws your current books and yearly goal as lines, then deep-sleeps. The layout code is plain C++ tested on the host (`make test`), CI compiles the firmware with PlatformIO, and the API page previews your own panel. Parts, wiring and setup are in [its README](hardware/librex-eink/README.md).

Librex also installs as an app from the browser. A service worker keeps recently opened pages available offline and clears its cache when you sign out.

## Run locally

Use Node 22, npm and a writable local disk. The native SQLite module needs a matching Node ABI. The initial seed contacts Open Library. The first embedding pass downloads a quantized model, then uses the local cache.

```sh
npm ci
npm run db:migrate
npm run seed:catalog -- --per-genre 120
npm run seed:genres
LIBREX_ALLOW_MODEL_DOWNLOAD=1 npm run seed:embed
npm run dev
```

Open [localhost](http://127.0.0.1:3210). Catalog fetching is sequential and resumable. The seed and embedding jobs skip existing records. After changing genre rules, run `npm run seed:genres`, then `npm run seed:embed -- --all` and restart the server. Keep a SQLite backup first.

For a quick offline check after installing dependencies, use the test sequence below. Browser tests create a temporary catalog and clean it up afterward. They require no API credentials or model.

```sh
npm run db:migrate
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Use `E2E_CATALOG=data/librex.db npm run test:e2e` to test a disposable copy of a seeded development catalog. Never point tests at a live service. Set CHROME_PATH to an existing Chromium executable if needed.

## Architecture

The browser talks to a Next.js App Router process. Server components read SQLite directly. Server Actions and the versioned API validate writes. The private data directory holds SQLite, cached covers and the local inference model. Static assets include Overpass, JetBrains Mono and a locally served ZXing decoder.

| Decision | Why |
| --- | --- |
| [SQLite and FTS5](docs/adr/0001-sqlite.md) | Transactions and weighted title, author and subject search on one host |
| [Exact vector search](docs/adr/0002-brute-force-vectors.md) | A small matrix fits in memory. Related books combine semantic similarity, genre overlap and readership |
| [Server-side discussion filtering](docs/adr/0003-server-side-spoiler-gating.md) | Locked stops expose page numbers and counts without the post body |

Explore `/developers`, `/api/v1/openapi.json`, `/about`, `/status` and `/healthz`. For example, run `curl 'http://127.0.0.1:3210/api/v1/search?q=dune&limit=3'`. Personal keys are created in Settings.

## Measurements

The local release catalog contained 2,403 works, 2,304 authors, 67,606 ISBNs and 2,403 vectors. A warm health check measured a 0.72 ms median across five local FTS queries. This excludes network and model time. For Dune, the first related result was Dune Messiah.

One Lighthouse 12.8.2 mobile run on the loopback production homepage measured performance 91, accessibility 100, best practices 100 and SEO 100. Largest contentful paint was 2.5 s and cumulative layout shift was 0.037. These are lab measurements on a shared host. Earlier performance measured 78. Neither run measures public traffic.

## Operations

Use `npm run build` and `npm start -- -p 3210` for a local production build. Set LIBREX_URL to the canonical origin and LIBREX_SOURCE_URL after publishing the repository. LIBREX_DB, LIBREX_COVERS and LIBREX_MODELS override the default paths under data. Use a trusted TLS proxy in production. Schedule `node --import tsx scripts/purge-demos.ts` daily.

[Security](SECURITY.md)

Librex is source-available, not open source: free for personal and noncommercial use under the [PolyForm Noncommercial License 1.0.0](LICENSE); commercial use needs a licence from the author, and the name and logo are not licensed. The [bundled fonts](assets/OFL.txt) use the SIL Open Font License. Open Library metadata and cover artwork, model weights, and third-party dependencies retain their respective terms.
