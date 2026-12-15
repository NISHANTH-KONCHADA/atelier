export interface Pick {
  before: string
  selected: string
  after: string
}

export interface Match {
  from: number
  to: number
}

interface Word {
  text: string
  from: number
  to: number
}

type Same = (source: string, wanted: string) => boolean

const CONTEXT_WORDS = 8
const SOURCE_WINDOW = 16
const MIN_FRAGMENT_LENGTH = 4
const RUN_WEIGHT = 1000
const DOCUMENT_START = '\\begin{document}'
const SOURCE_TOKEN = /\\(?:begin|end)\{[^}]*\}|\\href\{[^}]*\}|\\[a-zA-Z@]+\*?|\\.|%.*$|[\p{L}\p{N}]+/gmu
const WORD = /[\p{L}\p{N}]+/gu

const fold = (text: string): string => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

const words = (text: string): string[] => fold(text).match(WORD) ?? []

const exact: Same = (source, wanted) => source === wanted

const fragment: Same = (source, wanted) => wanted.length >= MIN_FRAGMENT_LENGTH && (source.startsWith(wanted) || source.endsWith(wanted))

function sourceWords(tex: string): Word[] {
  const start = tex.indexOf(DOCUMENT_START)
  const found: Word[] = []
  for (const match of tex.matchAll(SOURCE_TOKEN)) {
    const text = match[0]
    if (match.index < start || text.startsWith('\\') || text.startsWith('%')) continue
    found.push({ text: fold(text), from: match.index, to: match.index + text.length })
  }
  return found
}

function shared(context: string[], nearby: Word[]): number {
  const present = new Set(nearby.map((word) => word.text))
  return context.filter((word) => present.has(word)).length
}

function best(source: Word[], wanted: string[], before: string[], after: string[], same: Same): Match | null {
  for (let anchor = 0; anchor < wanted.length; anchor++) {
    let winner: { score: number; first: number; last: number } | null = null
    for (let first = 0; first < source.length; first++) {
      if (!same(source[first].text, wanted[anchor])) continue
      let run = 1
      while (anchor + run < wanted.length && first + run < source.length && same(source[first + run].text, wanted[anchor + run])) run++
      const last = first + run - 1
      const context =
        shared(before, source.slice(Math.max(0, first - SOURCE_WINDOW), first)) + shared(after, source.slice(last + 1, last + 1 + SOURCE_WINDOW))
      const score = run * RUN_WEIGHT + context
      if (!winner || score > winner.score) winner = { score, first, last }
    }
    if (winner) return { from: source[winner.first].from, to: source[winner.last].to }
  }
  return null
}

export function locate(tex: string, pick: Pick): Match | null {
  const wanted = words(pick.selected)
  if (wanted.length === 0) return null
  const source = sourceWords(tex)
  const before = words(pick.before).slice(-CONTEXT_WORDS)
  const after = words(pick.after).slice(0, CONTEXT_WORDS)
  return best(source, wanted, before, after, exact) ?? best(source, wanted, before, after, fragment)
}
