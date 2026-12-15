import { indentWithTab } from '@codemirror/commands'
import { StreamLanguage } from '@codemirror/language'
import { stex } from '@codemirror/legacy-modes/mode/stex'
import { unifiedMergeView } from '@codemirror/merge'
import { Compartment } from '@codemirror/state'
import { keymap, placeholder as placeholderText } from '@codemirror/view'
import { basicSetup, EditorView } from 'codemirror'
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from 'react'

export interface EditorHandle {
  jumpTo: (line: number) => void
  append: (text: string) => void
}

interface Props {
  ref?: Ref<EditorHandle>
  initialValue: string
  plain?: boolean
  placeholder?: string
  original: string | null
  onChange: (value: string) => void
}

const changes = new Compartment()
const latex = StreamLanguage.define(stex)
const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '12.5px', color: 'var(--text)', backgroundColor: 'var(--surface)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.65' },
  '.cm-content': { padding: '10px 0' },
  '.cm-gutters': { backgroundColor: 'var(--surface)', color: 'var(--faint)', border: 'none', paddingLeft: '4px' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'rgba(28, 28, 26, 0.045)' },
})

export function Editor({ ref, initialValue, plain, placeholder, original, onChange }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const emitChange = useEffectEvent(onChange)

  useEffect(() => {
    const created = new EditorView({
      parent: host.current!,
      doc: initialValue,
      extensions: [
        basicSetup,
        keymap.of([indentWithTab]),
        plain ? [] : latex,
        placeholder ? placeholderText(placeholder) : [],
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) emitChange(update.state.doc.toString())
        }),
        theme,
        changes.of([]),
      ],
    })
    view.current = created
    return () => {
      created.destroy()
      view.current = null
    }
  }, [])

  useEffect(() => {
    view.current?.dispatch({
      effects: changes.reconfigure(original === null ? [] : unifiedMergeView({ original, mergeControls: false })),
    })
  }, [original])

  useImperativeHandle(
    ref,
    () => ({
      jumpTo(line) {
        const current = view.current
        if (!current) return
        const target = current.state.doc.line(Math.min(Math.max(line, 1), current.state.doc.lines))
        current.dispatch({
          selection: { anchor: target.from, head: target.to },
          effects: EditorView.scrollIntoView(target.from, { y: 'center' }),
        })
        current.focus()
      },
      append(text) {
        const current = view.current
        if (!current) return
        const { doc } = current.state
        const tail = doc.sliceString(Math.max(0, doc.length - 2))
        const gap = doc.length === 0 || tail === '\n\n' ? '' : tail.endsWith('\n') ? '\n' : '\n\n'
        const insert = `${gap}${text}\n`
        current.dispatch({ changes: { from: doc.length, insert }, selection: { anchor: doc.length + insert.length }, scrollIntoView: true })
      },
    }),
    [],
  )

  return <div ref={host} className="editor-host" />
}
