# Atelier

Local-first web app that keeps LaTeX resumes in one place, compiles them to PDF, holds a knowledge base about the user, tailors a resume to a job description with an LLM, and exposes all of it to AI agents over MCP.

## Commands

- `npm start` builds the frontend and serves the app at http://localhost:4747.
- `npm run dev` runs the same server with Vite middleware and hot reload.
- `npm run typecheck` runs `tsc --noEmit` over `src`, `server`, `shared` and `test`.
- `npm test` runs the tests in `test/`.
- `npm run build` builds the frontend into `dist/`.
- `npm run deploy` builds the frontend and deploys the hosted version to Cloudflare. `npx wrangler dev` runs it locally against a local D1 database; it reads secrets from `.dev.vars`, which is git-ignored.

Environment variables: `PORT`, `ATELIER_DATA` (data folder, default `./data`), `ATELIER_CONFIG` (settings folder, default `~/.config/atelier`).

Verify changes with `npm run typecheck`, `npm test` and `npm run build`. The tests start a real server on a free port with a temporary data and settings folder, and a stand-in LLM, so they never touch the user's data or spend an API key (`test/helpers.ts`). Tests that need a PDF are skipped when Tectonic is missing. The frontend has no automated tests; exercise it in a browser, and do that against a second instance too: set `PORT`, `ATELIER_DATA` and `ATELIER_CONFIG` to a temporary folder rather than using the real one.

## Requirements

- Node 24+. The server is TypeScript run directly by Node's type stripping, so imports between server files need the `.ts` extension and only erasable TypeScript syntax is allowed.
- Tectonic on `PATH` for PDF compilation. It downloads LaTeX packages on first use and caches them.

## Layout

- `server/core/` is the application. It is written against web-standard `Request` and `Response` and uses no Node-only APIs, so it can also run on Cloudflare Workers.
  - `app.ts` routes, `platform.ts` the interfaces a host must provide (`Platform`, `Store`), `resumes.ts` resume ids and folders, `latex.ts` turning compiler output into problems, `ai.ts` the OpenAI-compatible client, `tailor.ts` the tailoring agent, `tokens.ts` agent tokens, `mcp.ts` the MCP tools and the `/mcp` endpoint, `remote.ts` a client for the compiler service, `signing.ts` the Ed25519 request signatures it uses.
- `server/node/` runs the core on this computer. `main.ts` is the HTTP server on 127.0.0.1 with static files and the Vite dev middleware, `files.ts` stores everything as files in `data/`, `settings.ts` is the settings file, `tectonic.ts` runs the local PDF engine.
- `server/cloud/` is the storage and account layer for the hosted version. `store.ts` implements `Store` on SQL with every query scoped to one user id, `accounts.ts` handles sign-in, sessions, agent lookup, export and deletion, `cipher.ts` seals API keys, and `database.ts` is the small interface a SQL driver must provide (Cloudflare D1 in production, `node:sqlite` in tests via `test/sqlite.ts`). `oauth.ts` is the GitHub and Google sign-in exchange, `app.ts` adds `/auth/*`, session cookies, the cross-site check and the account routes around the core app, and `worker.ts` is the Cloudflare Worker entry point (D1 driver, secrets, a cron that pings the compiler so it stays awake). `migrations/` holds the schema and `wrangler.jsonc` the deployment config.
- `compiler/` is a standalone PDF service for the hosted version: `server.ts` accepts signed `POST /compile` requests and runs Tectonic, `Dockerfile` builds its image (build from the repository root), `warmup.ts` compiles the files in `warmup/` during the image build so common LaTeX packages are already cached, and `keys.ts` prints a new key pair. `render.yaml` deploys it on Render. It is not used when Atelier runs locally.
- `src/` is the React app. `main.tsx` picks the page from the URL path (`router.tsx`): `/` landing, `/docs`, `/login`, and `/app` or `/app/<resume id>` for the workspace, which is loaded lazily. `site/` holds the public pages and their stylesheet. `App.tsx` owns the resume list and dialogs. `components/Workspace.tsx` owns one open resume (editor, compile, preview), `components/PdfView.tsx` draws the PDF with PDF.js (a canvas plus a selectable text layer), `locate.ts` finds selected PDF text in the LaTeX source, `components/KnowledgeBase.tsx` the knowledge base page, and `useAutosave.ts` the debounced save both of them use.
- `shared/types.ts` holds the types used by both sides.
- `templates/master.tex` is the starter resume copied into a new data folder.
- `data/` is the user's data and is git-ignored. Never commit it or copy its contents into the repository.
  - `data/resumes/<id>/` holds `resume.tex`, `resume.pdf` (last successful build), `meta.json`, and for tailored resumes `base.tex` (snapshot of the source), `job.md` and `notes.md`. `master` is the main resume. Deleted resumes move to `data/resumes/.trash/`.
  - `data/knowledge.md` is the knowledge base. `data/knowledge-inbox.json` holds entries added by agents that the user has not accepted yet.
- Folders are not directories. A folder is the `folder` string in a resume's `meta.json`; it exists while at least one resume uses it, and names match case-insensitively (`resolveFolder` in `server/core/resumes.ts`).

## Notes

- Tectonic is XeTeX-based. `server/node/tectonic.ts` compiles through a small wrapper file that defines the pdfTeX-only `\pdfgentounicode` and `\pdfglyphtounicode` so common resume templates build unchanged. Other pdfTeX-only primitives will still fail.
- Tectonic runs with `--untrusted` because it compiles LLM output. Keep it that way.
- Settings, including the API key and hashed agent tokens, live outside the project in `~/.config/atelier/settings.json` so they cannot be committed or synced with the data.
- The tailoring prompt in `server/core/tailor.ts` forbids inventing facts: the source resume and the knowledge base are the only allowed sources. `unsupportedFacts` flags numbers and URLs found in neither. Keep both when changing the prompt.
- Agent-added knowledge is deliberately kept out of `knowledge.md` until the user accepts it in the UI, so an agent's unreviewed claim cannot reach a resume.
- `AppInfo.accounts` is false in this local build, so the landing page links straight to `/app` and `/login` explains that no sign-in is needed. The hosted version sets it to true.
- `server/core/ai.ts` retries overloaded responses (5xx) twice before failing, and the settings test gives up after 25 seconds.
- In `server/cloud/store.ts` every statement must filter on `user_id`. `test/cloud.test.ts` checks that one account cannot read, change or delete another account's data; extend it whenever a table or a store method is added.
- The hosted Worker needs these secrets, set with `npx wrangler secret put <NAME>` and never committed: `ENCRYPTION_KEY` (seals stored API keys; losing it makes them unreadable), `COMPILER_PRIVATE_KEY`, and `GITHUB_CLIENT_SECRET` and `GOOGLE_CLIENT_SECRET` for the sign-in providers that are enabled. A provider is offered only when both its client id and secret are present.
- The compiler service holds only a public key, so it has nothing worth stealing even though it compiles untrusted LaTeX. The private key belongs to the app that calls it. Never give the compiler any other secret.
- Measured locally with Docker limits matching Render's free plan (0.1 CPU, 512 MB): a resume takes 30 to 80 seconds to compile and memory is not a constraint. At 0.5 CPU it takes about 4 seconds.
- Jumping from the PDF to the source is done by matching words, not with SyncTeX: `locate.ts` takes the selected text plus the words around it and finds the best place in the document body, ignoring comments, command names and link addresses. This needs nothing from the compiler and still works when the PDF is older than the source. Text that a macro produces, such as an icon, has no match.
- On this Windows setup a heredoc in Git Bash turns a double backslash into a single one. Write files that contain double backslashes (LaTeX line breaks, escaped regular expressions) with an editor tool instead.
- The public pages (`src/site/`) use a dark theme that is scoped to `.site`: it overrides the colour variables from `src/styles.css` there, so the app itself stays light, apart from Doto on its brand name and titles and a dark backdrop behind the PDF. The product mock-up (`.mock`) sets the light values again so it still looks like the real app. Headings use the Doto dot-matrix font.
- The hero background is drawn by `src/site/Backdrop.tsx`: a canvas of falling LaTeX characters and an SVG of dunes with grain. It is original work. The look was inspired by a MotionSites template, but nothing from that site (its video, prompt text or code) may be added: its terms forbid redistributing them, and this repository is public.
- Numbers and claims on the landing page must be true of the product. Do not add borrowed trust badges, customer counts or performance figures.
- A share link (`/share/<token>`, served by `GET /api/share/<token>` and `/pdf`) is the only thing reachable without a session or agent token. It must expose nothing but that one resume's name and PDF. The token is 24 random bytes, stored on the resume (`share_token` in D1, `share.txt` locally), so deleting the resume or the account ends the link. `test/cloud.test.ts` covers what a link can and cannot reach; extend it when adding a public route. The Share button is hidden on a local install, where a link would only work on that computer.
- Schema changes go in a new file in `migrations/`; apply it to production with `npx wrangler d1 migrations apply atelier --remote` before deploying code that needs it.
- `/mcp` requires a bearer token created under Settings, Agent access. Tokens are stored as SHA-256 hashes.
- New dependencies: install with `npm install --before=<date a week ago>` so only versions older than 7 days are picked.
- A hosted multi-user version on Cloudflare Workers and D1 is planned as a second adapter next to `server/node/`. It will implement `Platform` with sign-in, per-user storage and a remote compiler. Anything that belongs to a user must go through the `Store` a request was given, never through module-level state in `server/core/`.

## Launch video

- `video/` is a separate package that renders the launch video with Remotion. It is not part of the app and has its own `node_modules`; run `npm install` there first. Remotion is free for individuals and teams of up to three, and needs a company licence beyond that.
- `video/script.json` holds the narration lines and their pacing. `npm run voice` (in `video/`) generates one WAV per line with Gemini text-to-speech, using `GEMINI_API_KEY` or the Gemini key saved in Atelier's settings. `npm run audio` synthesizes the music, mixes it under the voice and writes `src/timeline.json`, which the scenes read for their timing. `npm run render` writes `out/atelier-launch.mp4`; `npm run studio` opens the live preview.
- The voice, the mix and the rendered video are git-ignored. After changing a narration line, delete its WAV in `video/public/voice/`, then run `voice`, `audio` and `render` again.
- Everything shown in the video must be true of the product, and the resume content in it is made up. Do not put the user's own resume or knowledge base into it.
