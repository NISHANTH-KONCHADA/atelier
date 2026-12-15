# Atelier

Resumes made to measure.

Atelier is a local-first workspace for LaTeX resumes. You keep one master resume and one knowledge base with everything about you. For each job, an AI model writes a tailored version from those two sources, compiles it to PDF, and tells you what it changed. AI agents can use the same data through a built-in MCP server.

Everything runs on your own computer. Your resumes and knowledge base are plain files, and the AI calls go to the provider you choose with your own key.

## What it does

- **Master resume.** Edit LaTeX on the left, see the PDF on the right. It saves as you type and recompiles when you stop.
- **Knowledge base.** One page for every project, skill and achievement, in as much detail as you like.
- **Tailoring.** Paste a job description and get a new resume for it. The model may only use facts from your resume and knowledge base. Numbers and links found in neither are flagged, and requirements you cannot truthfully cover are listed as gaps.
- **Review.** Each tailored resume keeps the job description, notes on what changed, and a view that highlights the differences from the resume it started from.
- **Folders.** Group tailored resumes however you like.
- **Agent access (MCP).** Agents such as Devin, Claude or Cursor can read your knowledge base and resumes, suggest additions, and tailor resumes.

## Quick start

You need [Node.js](https://nodejs.org) 24 or newer and [Tectonic](https://tectonic-typesetting.github.io/en-US), the LaTeX engine that builds the PDFs. Tectonic downloads the LaTeX packages it needs the first time you compile, so the first build takes a few minutes.

```bash
git clone <this repository>
cd atelier
npm install
npm start
```

Open http://localhost:4747 and press "Open Atelier". A starter resume is created for you; replace it with your own LaTeX. The same address also serves a short guide at `/docs`.

## Connecting an AI model

Open Settings (the sliders icon), choose a provider, paste your API key, load the model list, pick a model, and press "Save and test". Google Gemini, OpenAI, OpenRouter and Groq are built in, and any OpenAI-compatible endpoint works through "Other".

When you tailor a resume, the job description, the resume you start from and your knowledge base are sent to that provider. Nothing is sent anywhere else.

## Connecting an agent

1. In Settings, open "Agent access" and create a token. It is shown once.
2. Add Atelier to your agent's MCP configuration. Most agents accept this shape:

```json
{
  "mcpServers": {
    "atelier": {
      "url": "http://localhost:4747/mcp",
      "transport": "http",
      "headers": { "Authorization": "Bearer atl_your_token" }
    }
  }
}
```

The agent then has these tools:

| Tool | What it does |
| --- | --- |
| `read_knowledge_base` | Returns the whole knowledge base |
| `search_knowledge_base` | Returns the sections that mention the given words |
| `add_to_knowledge_base` | Saves a new entry for you to review |
| `list_resumes` | Lists resumes with their ids and folders |
| `get_resume` | Returns one resume: LaTeX, PDF link, job description and notes |
| `tailor_resume` | Writes and compiles a new resume for a job description |

Entries added by an agent wait on the Knowledge base page until you accept them. They are not used in resumes before that, so an agent's unreviewed claim cannot end up in something you send. `tailor_resume` uses your AI model and therefore your API key.

Revoke a token in the same place to cut an agent off.

## Where your data lives

| What | Where |
| --- | --- |
| Resumes and knowledge base | `data/` in this folder (ignored by git) |
| API key and agent tokens | `~/.config/atelier/settings.json` |

Each resume is a folder under `data/resumes/` with its `resume.tex` and `resume.pdf`. Deleted resumes are moved to `data/resumes/.trash/`. Agent tokens are stored as hashes.

Set `ATELIER_DATA` or `ATELIER_CONFIG` to keep these elsewhere, and `PORT` to change the port.

## Good to know

- Tectonic is based on XeTeX, so output can differ slightly from pdfLaTeX, and templates that rely on pdfTeX-only commands may need small changes.
- The server only listens on your own computer (127.0.0.1).
- Tailoring quality depends on the model you choose. Read the notes and the highlighted changes before you send a resume.

## Development

```bash
npm run dev        # server with hot reload
npm run typecheck  # TypeScript check
npm test           # API and MCP tests against a throwaway data folder
npm run build      # production build of the frontend
```

`AGENTS.md` describes the layout of the code.

## Roadmap

A hosted version with accounts is planned, so that Atelier can be used without installing anything. Today it runs locally only.

## License

MIT. See [LICENSE](LICENSE).
