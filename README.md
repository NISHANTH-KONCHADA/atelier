# Atelier

Resumes made to measure.

![The Atelier landing page: a dark hero with the headline Resumes, Made To Measure](docs/landing.jpg)

Atelier is a workspace for LaTeX resumes. You keep one master resume and one knowledge base with everything about you. For each job, an AI model writes a tailored version from those two sources, compiles it to PDF, and tells you what it changed. AI agents can use the same data through a built-in MCP server.

**Try it:** https://atelier.nkbuilds.live (sign in with GitHub or Google), or run it on your own computer with the steps below.

## What it does

![The Atelier workspace: resume list on the left, LaTeX editor in the middle, PDF preview on the right](docs/workspace.png)

- **Master resume.** Edit LaTeX on the left, see the PDF on the right. It saves as you type and recompiles when you stop. Select text in the PDF and the editor jumps to that place in the LaTeX.
- **Knowledge base.** One page for every project, skill and achievement, in as much detail as you like.
- **Tailoring.** Paste a job description and get a new resume for it. The model may only use facts from your resume and knowledge base. Numbers and links found in neither are flagged, and requirements you cannot truthfully cover are listed as gaps.
- **Review.** Each tailored resume keeps the job description, notes on what changed, and a view that highlights the differences from the resume it started from.
- **More resumes.** Add as many resumes as you like, from the starter template or as a copy of another, and tailor from any of them.
- **Folders.** Group resumes however you like.
- **Share links.** On the hosted site, give one resume a public link (`/share/<token>`) that shows its PDF with a download button, no sign-in needed. Only that PDF is public, and you can turn the link off at any time.
- **Agent access (MCP).** Agents such as Devin, Claude or Cursor can read your knowledge base and resumes, suggest additions, and tailor resumes.

You bring your own AI key (Google Gemini, OpenAI, OpenRouter, Groq, or any OpenAI-compatible endpoint). When you tailor a resume, the job description, the resume you start from and your knowledge base are sent to that provider and nowhere else.

## Addresses

| | Hosted | On your computer |
| --- | --- | --- |
| App | https://atelier.nkbuilds.live/app | http://localhost:4747/app |
| Guide | https://atelier.nkbuilds.live/docs | http://localhost:4747/docs |
| MCP server | https://atelier.nkbuilds.live/mcp | http://localhost:4747/mcp |

## MCP: connecting an agent

Atelier speaks the Model Context Protocol over Streamable HTTP, so any agent that supports remote MCP servers with custom headers can connect.

1. In Atelier, open Settings (the sliders icon), then **Agent access**, and create a token. It is shown once.
2. Add the server to your agent's MCP configuration, using the MCP address from the table above:

```json
{
  "mcpServers": {
    "atelier": {
      "url": "https://atelier.nkbuilds.live/mcp",
      "transport": "http",
      "headers": { "Authorization": "Bearer atl_your_token" }
    }
  }
}
```

For Devin, this goes in `mcp_config.json`. Other agents use the same fields under their own config file; check their documentation for remote HTTP servers.

### Tools

| Tool | What it does | Changes data |
| --- | --- | --- |
| `read_knowledge_base` | Returns the whole knowledge base | No |
| `search_knowledge_base` | Returns the sections that mention the given words | No |
| `list_resumes` | Lists resumes with their ids and folders | No |
| `get_resume` | Returns one resume: LaTeX, PDF link, job description and notes | No |
| `add_to_knowledge_base` | Saves a new entry for you to review | Adds a review entry |
| `tailor_resume` | Writes and compiles a new resume for a job description, using your AI model | Creates a resume |
| `save_resume` | Saves a resume the agent wrote itself, in a folder you name (new or existing), and compiles it | Creates a resume |

### What an agent can and cannot do

- A token gives access to one account only, and you can revoke it at any time in the same place you created it. Tokens are stored as hashes.
- Entries added with `add_to_knowledge_base` wait under **To review** on the Knowledge base page. They are not used in any resume until you accept them, so an agent's unreviewed claim cannot end up in something you send.
- `tailor_resume` uses the AI model and key you set up in Atelier, so it spends your quota. It follows the same rule as tailoring in the app: only facts from your resume and knowledge base.
- `save_resume` lets the agent do the writing, so it uses the agent's model instead of your key. Atelier cannot enforce the facts rule on text it did not write, so it checks afterwards: numbers and links found in neither your resume nor your knowledge base are listed at the top of that resume's notes. Read those before you send it.
- An agent cannot delete resumes, change your master resume, read your API key, or edit the knowledge base directly.

## Run it on your own computer

Running locally needs no account: your resumes and knowledge base are plain files on your disk.

You need [Node.js](https://nodejs.org) 24 or newer and [Tectonic](https://tectonic-typesetting.github.io/en-US), the LaTeX engine that builds the PDFs. Tectonic downloads the LaTeX packages it needs the first time you compile, so the first build takes a few minutes.

```bash
git clone https://github.com/NISHANTH-KONCHADA/atelier.git
cd atelier
npm install
npm start
```

Open http://localhost:4747 and press "Open Atelier". A starter resume is created for you; replace it with your own LaTeX.

| What | Where |
| --- | --- |
| Resumes and knowledge base | `data/` in this folder (ignored by git) |
| API key and agent tokens | `~/.config/atelier/settings.json` |

Each resume is a folder under `data/resumes/` with its `resume.tex` and `resume.pdf`. Deleted resumes are moved to `data/resumes/.trash/`. Set `ATELIER_DATA` or `ATELIER_CONFIG` to keep these elsewhere, and `PORT` to change the port. The server only listens on your own computer (127.0.0.1).

## The hosted version

The hosted site runs the same application code on Cloudflare Workers:

- **Accounts.** Sign in with GitHub or Google. Each account has its own resumes, knowledge base, settings and agent tokens, and can export or delete all of it from Settings, Account.
- **Storage.** Cloudflare D1. API keys are encrypted before they are stored, and each one is bound to the account it belongs to.
- **PDFs.** A separate small service runs Tectonic (`compiler/`). It only accepts requests signed by the app and holds no secrets of its own.

To host your own copy you need a Cloudflare account, a container host for the compiler (the repository includes a `render.yaml` for Render), and OAuth apps for the sign-in providers you want. `AGENTS.md` lists the secrets and commands.

## Good to know

- Tectonic is based on XeTeX, so output can differ slightly from pdfLaTeX, and templates that rely on pdfTeX-only commands may need small changes.
- On the hosted site the first PDF after a quiet period can take longer while the compiler wakes up.
- Tailoring quality depends on the model you choose. Read the notes and the highlighted changes before you send a resume.

## Development

```bash
npm run dev        # local server with hot reload
npm run typecheck  # TypeScript check
npm test           # API, MCP, storage and sign-in tests against throwaway data
npm run build      # production build of the frontend
npm run deploy     # build and deploy the hosted version to Cloudflare
```

`AGENTS.md` describes the layout of the code.

## License

MIT. See [LICENSE](LICENSE).

The agent logos on the landing page come from [Simple Icons](https://simpleicons.org) and [Lobe Icons](https://github.com/lobehub/lobe-icons). They are trademarks of their owners and are shown only to indicate which agents can connect.
