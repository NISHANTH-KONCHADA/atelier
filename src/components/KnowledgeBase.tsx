import { useCallback, useEffect, useRef, useState } from 'react'
import type { PendingEntry } from '../../shared/types'
import { api, errorText } from '../api'
import { countWords } from '../common'
import { useAutosave } from '../useAutosave'
import { Editor, type EditorHandle } from './Editor'

interface Props {
  onError: (message: string) => void
  onPending: (count: number) => void
}

const PLACEHOLDER = 'Start with your projects: what each one does, what you built, the tools, the numbers and the link.'
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })

const guide = (
  <>
    <h3>What goes here</h3>
    <p>Everything true about you that a resume could use, in as much detail as you like. Nothing here has to fit on a page.</p>
    <ul>
      <li>Every project: what it does, what you built, the tools, the numbers and the link.</li>
      <li>Every skill, with a word on where you used it.</li>
      <li>Internships, freelance work and roles in clubs or teams.</li>
      <li>Achievements, hackathons, certifications and coursework.</li>
    </ul>
    <h3>How it is used</h3>
    <p>
      When you tailor a resume, the AI reads the job description, the resume you start from and this page. It picks what fits the job
      best, and it may only use facts written in one of those two places.
    </p>
    <p>
      Write facts the way you want them quoted. Numbers and links are copied as they are, and anything in a tailored resume that
      appears in neither place is flagged in its AI notes.
    </p>
  </>
)

export function KnowledgeBase({ onError, onPending }: Props) {
  const [initial, setInitial] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingEntry[]>([])
  const [words, setWords] = useState(0)
  const [edited, setEdited] = useState(false)
  const editor = useRef<EditorHandle>(null)
  const persist = useCallback((text: string, keepalive: boolean) => api.saveKnowledge(text, keepalive), [])
  const { save, edit } = useAutosave(persist)

  useEffect(() => {
    let live = true
    const load = (withText: boolean) =>
      api.knowledge().then(
        (knowledge) => {
          if (!live) return
          setPending(knowledge.pending)
          onPending(knowledge.pending.length)
          if (!withText) return
          setInitial(knowledge.text)
          setWords(countWords(knowledge.text))
        },
        (error) => live && onError(errorText(error)),
      )
    const refreshPending = () => void load(false)
    void load(true)
    window.addEventListener('focus', refreshPending)
    return () => {
      live = false
      window.removeEventListener('focus', refreshPending)
    }
  }, [onError, onPending])

  const handleChange = (value: string) => {
    setWords(countWords(value))
    setEdited(true)
    edit(value, () => {
      save().then(
        (clean) => clean && setEdited(false),
        (error) => onError(errorText(error)),
      )
    })
  }

  const settle = async (entry: PendingEntry, accept: boolean) => {
    try {
      if (accept) {
        editor.current?.append(`## ${entry.title}\n\n${entry.content}`)
        if (await save()) setEdited(false)
      }
      await api.removePending(entry.id)
      const rest = pending.filter((other) => other.id !== entry.id)
      setPending(rest)
      onPending(rest.length)
    } catch (error) {
      onError(errorText(error))
    }
  }

  if (initial === null) return <main className="workspace" />

  return (
    <main className="workspace">
      <section className="pane editor-pane">
        <header className="bar">
          <span className="bar-title">Knowledge base</span>
          <span className="flag">{words === 1 ? '1 word' : `${words} words`}</span>
          <span className="spacer" />
          <span className="saved">{edited ? 'Saving…' : 'Saved'}</span>
        </header>
        <Editor ref={editor} plain initialValue={initial} original={null} placeholder={PLACEHOLDER} onChange={handleChange} />
      </section>
      <aside className="pane guide-pane">
        <header className="bar">
          <span className="bar-title">{pending.length > 0 ? 'To review' : 'How this works'}</span>
        </header>
        <div className="guide">
          {pending.length > 0 ? (
            <section className="pending">
              <h3>
                From agents <span className="flag warn">{pending.length} to review</span>
              </h3>
              <p>Agents saved these for you. They are used in resumes only after you add them to your knowledge base.</p>
              <ul>
                {pending.map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.title}</strong>
                    <span className="pending-meta">
                      {entry.addedBy}, {day.format(new Date(entry.addedAt))}
                    </span>
                    <pre>{entry.content}</pre>
                    <span className="inline">
                      <button type="button" className="button primary" onClick={() => settle(entry, true)}>
                        Add to knowledge base
                      </button>
                      <button type="button" className="button" onClick={() => settle(entry, false)}>
                        Dismiss
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {guide}
        </div>
      </aside>
    </main>
  )
}
