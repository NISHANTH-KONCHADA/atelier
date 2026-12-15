import assert from 'node:assert/strict'
import { test } from 'node:test'
import { locate, type Pick } from '../src/locate.ts'

const TEX = String.raw`\documentclass{article}
\usepackage{hyperref}
\begin{document}
\begin{center}
  {\LARGE \textbf{Ada Lovelace}}\\[3pt]
  GitHub: \href{https://github.com/ADA-LOVELACE}{ADA-LOVELACE}
\end{center}

\section{Technical Skills}
\begin{itemize}
  \item \textbf{Programming Languages:} Python, Go, SQL
  % \item \textbf{Databases:} Python drivers
\end{itemize}

\section{Projects}
\begin{itemize}
  \item Built a pipeline processing 550,000+ records with 94.8\% uptime using Python.
  \item Developed applications for data-driven teams and workflows.
\end{itemize}
\end{document}
`

const pick = (before: string, selected: string, after: string): Pick => ({ before, selected, after })

function found(selection: Pick): { text: string; next: string; previous: string } {
  const match = locate(TEX, selection)
  assert.ok(match, 'expected a match')
  return { text: TEX.slice(match.from, match.to), next: TEX.slice(match.to, match.to + 4), previous: TEX.slice(match.from - 2, match.from) }
}

test('a selected phrase is found at its exact place in the source', () => {
  assert.equal(found(pick('Built a', 'pipeline processing', '550,000+ records')).text, 'pipeline processing')
})

test('a repeated word is told apart by the words around it', () => {
  assert.equal(found(pick('TECHNICAL SKILLS Programming Languages:', 'Python', ', Go, SQL')).next, ', Go')
  assert.equal(found(pick('94.8% uptime using', 'Python', '. Developed applications')).next, '.\n  ')
})

test('text inside a comment is never matched', () => {
  const match = locate(TEX, pick('Databases:', 'Python', 'drivers'))
  assert.ok(match)
  const lineStart = TEX.lastIndexOf('\n', match.from) + 1
  assert.equal(TEX.slice(lineStart, match.from).includes('%'), false)
  assert.equal(locate(TEX, pick('', 'drivers', '')), null)
})

test('headings match whatever their case in the PDF', () => {
  assert.equal(found(pick('', 'TECHNICAL SKILLS', 'Programming')).text, 'Technical Skills')
})

test('link text is matched, not the address behind it', () => {
  const link = found(pick('GitHub:', 'ADA-LOVELACE', 'TECHNICAL SKILLS'))
  assert.equal(link.text, 'ADA-LOVELACE')
  assert.equal(link.previous, '}{')
})

test('numbers and escaped characters line up with the source', () => {
  assert.equal(found(pick('processing', '550,000+ records with 94.8% uptime', 'using')).text, String.raw`550,000+ records with 94.8\% uptime`)
})

test('half of a word hyphenated across two PDF lines finds the whole word', () => {
  assert.equal(found(pick('Developed appli-', 'cations', 'for data-driven')).text, 'applications')
})

test('ligatures in the PDF text still match', () => {
  assert.equal(found(pick('teams and', 'work\uFB02ows', '.')).text, 'workflows')
})

test('text that is not in the document body gives no match', () => {
  assert.equal(locate(TEX, pick('', 'hyperref', '')), null)
  assert.equal(locate(TEX, pick('', 'zzzz', '')), null)
  assert.equal(locate(TEX, pick('Python', ' , ', 'Go')), null)
})
