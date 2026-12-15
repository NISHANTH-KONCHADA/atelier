# Atelier

Local-first web app that keeps LaTeX resumes in one place, compiles them to PDF, holds a knowledge base about the user, tailors a resume to a job description with an LLM, and exposes all of it to AI agents over MCP.

## Commands

- `npm start` builds the frontend and serves the app at http://localhost:4747.
- `npm run dev` runs the same server with Vite middleware and hot reload.
- `npm run typecheck` runs `tsc --noEmit` over `src`, `server` and `shared`.
- `npm run build` builds the frontend into `dist/`.

Environment variables: `PORT`, `ATELIER_DATA` (data folder, default `./data`), `ATELIER_CONFIG` (settings folder, default `~/.config/atelier`).

There is no test suite. Verify changes with `npm run typecheck`, `npm run build`, and by exercising the app. Never test against the user's real data: start a second instance with `PORT`, `ATELIER_DATA` and `ATELIER_CONFIG` pointing at a temporary folder, and point its AI settings at a stand-in server instead of spending a real API key.

## Requirements

- Node 24+. The server is TypeScript run directly by Node's type stripping, so imports between server files need the `.ts` extension and only erasable TypeScript syntax is allowed.
- Tectonic on `PATH` for PDF compilation. It downloads LaTeX packages on first use and caches them.

## Layout

- `server/` is a Node HTTP server bound to 127.0.0.1.
  - `index.ts` routes and static files, `store.ts` files on disk, `latex.ts` compilation, `ai.ts` OpenAI-compatible client, `tailor.ts` the tailoring agent, `settings.ts` AI settings and agent tokens, `mcp.ts` the MCP tools and the `/mcp` endpoint.
- `src/` is the React app. `main.tsx` picks the page from the URL path (`router.tsx`): `/` landing, `/docs`, `/login`, and `/app` or `/app/<resume id>` for the workspace, which is loaded lazily. `site/` holds the public pages and their stylesheet. `App.tsx` owns the resume list and dialogs. `components/Workspace.tsx` owns one open resume (editor, compile, preview), `components/KnowledgeBase.tsx` the knowledge base page, and `useAutosave.ts` the debounced save both of them use.
- `shared/types.ts` holds the types used by both sides.
- `templates/master.tex` is the starter resume copied into a new data folder.
- `data/` is the user's data and is git-ignored. Never commit it or copy its contents into the repository.
  - `data/resumes/<id>/` holds `resume.tex`, `resume.pdf` (last successful build), `meta.json`, and for tailored resumes `base.tex` (snapshot of the source), `job.md` and `notes.md`. `master` is the main resume. Deleted resumes move to `data/resumes/.trash/`.
  - `data/knowledge.md` is the knowledge base. `data/knowledge-inbox.json` holds entries added by agents that the user has not accepted yet.
- Folders are not directories. A folder is the `folder` string in a resume's `meta.json`; it exists while at least one resume uses it, and names match case-insensitively (`resolveFolder` in `server/store.ts`).

## Notes

- Tectonic is XeTeX-based. `server/latex.ts` compiles through a small wrapper file that defines the pdfTeX-only `\pdfgentounicode` and `\pdfglyphtounicode` so common resume templates build unchanged. Other pdfTeX-only primitives will still fail.
- Tectonic runs with `--untrusted` because it compiles LLM output. Keep it that way.
- Settings, including the API key and hashed agent tokens, live outside the project in `~/.config/atelier/settings.json` so they cannot be committed or synced with the data.
- The tailoring prompt in `server/tailor.ts` forbids inventing facts: the source resume and the knowledge base are the only allowed sources. `unsupportedFacts` flags numbers and URLs found in neither. Keep both when changing the prompt.
- Agent-added knowledge is deliberately kept out of `knowledge.md` until the user accepts it in the UI, so an agent's unreviewed claim cannot reach a resume.
- `AppInfo.accounts` is false in this local build, so the landing page links straight to `/app` and `/login` explains that no sign-in is needed. The hosted version sets it to true.
- `server/ai.ts` retries overloaded responses (5xx) twice before failing, and the settings test gives up after 25 seconds.
- `/mcp` requires a bearer token created under Settings, Agent access. Tokens are stored as SHA-256 hashes.
- New dependencies: install with `npm install --before=<date a week ago>` so only versions older than 7 days are picked.
- The plan is a hosted multi-user version on Cloudflare Workers and D1 with the compiler on a separate container host. Keep new server logic free of Node-only APIs where practical, and keep storage and compilation behind the functions in `store.ts` and `latex.ts`.
