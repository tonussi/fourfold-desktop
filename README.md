# Fourfold Gospel — desktop app

A Tauri 2 desktop app that packages two existing projects, included as git submodules:

| Submodule | Repo | Role |
|---|---|---|
| `fourfold-parallel/` | `git@github.com:tonussi/fourfold-parallel.git` (branch `desktop`) | React/Vite UI, served from the app bundle |
| `bible-api/` | `git@github.com:tonussi/bible-api.git` (branch `desktop`) | Express + Socket.IO API, run as a Node sidecar |

## Getting the code

```bash
git clone --recurse-submodules <this repo's URL>
```

In an existing clone, run `git submodule update --init`. Both submodules track their `desktop`
branch (see `.gitmodules`). To move them to the latest commit on that branch:

```bash
git submodule update --remote
```

Commit changes inside a submodule in that repo first, then commit the new submodule pointer here.

## How it fits together

- On launch, Tauri starts the bundled Node (`src-tauri/binaries/node-<triple>`) running
  `bible-api/desktop.js`. The API listens on `127.0.0.1:31001` only.
- `desktop.js` runs the API in a single process: an in-memory job queue (`QUEUE_DRIVER=memory`)
  replaces BullMQ/Redis. Users DB, logs and a per-install JWT secret live in the app data folder
  (`~/.local/share/com.tonussi.fourfold/` on Linux). It creates the user `tlabs` / `tlabs` (the login page's default).
- The window stays hidden until the API accepts connections. The Node process is killed when
  the app quits, and exits by itself within a second if the app crashes or is killed.
- The UI is built with `VITE_BIBLE_API_URL=http://127.0.0.1` and `VITE_BIBLE_API_PORT=31001`
  (see `scripts/frontend.mjs`). The port is in `scripts/config.mjs` and `src-tauri/src/lib.rs`.

## Prerequisites (Linux)

```bash
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Rust (stable, via rustup) and Node 22 (the version in `bible-api/.nvmrc`). The Node used to run
`npm run prepare:backend` is the one copied into the app, and `better-sqlite3` is compiled for it.

## Commands

```bash
npm run setup          # install deps for root + frontend, stage the backend
npm run dev            # Tauri dev window, Vite on :3000 with hot reload
npm run build          # .deb and .AppImage in src-tauri/target/release/bundle/
```

`npm run dev` needs port 3000 free (Vite) and 31001 free (API).

`npm run prepare:backend` copies `bible-api/` into `src-tauri/resources/bible-api/` with production
dependencies (minus musl-only native prebuilds, which break the AppImage bundler), and copies
Node into `src-tauri/binaries/`. Re-run it after changing the backend.

## Changes made to the two repos (branch `desktop`)

- **bible-api**: `lib/MemoryQueue.js` + `QUEUE_DRIVER=memory` in `workers.js`; bull-board only with
  Redis; optional `HOST`, `USERS_DB_PATH`, `LOG_DIR` env vars; `desktop.js` entry;
  `swagger-ui-express` and `dotenv` moved to `dependencies` (they are required at runtime).
- **fourfold-parallel**: `src/verses` was a git submodule with no `.gitmodules` (the source was not
  available). It is replaced by `src/verses/index.js`, which has the same exports (`parseReference`,
  `fetchVerses`, `BibleVersionEnum`, `BOOKS_PROTESTANT`, `LABELS`) and tests. `fetchVerses` waits
  for the socket to connect and keeps it open until its result arrives, because results are only
  pushed to connected sockets.
