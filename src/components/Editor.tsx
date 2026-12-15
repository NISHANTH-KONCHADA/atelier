import { indentWithTab } from '@codemirror/commands'
import { StreamLanguage } from '@codemirror/language'
import { stex } from '@codemirror/legacy-modes/mode/stex'
import { unifiedMergeView } from '@codemirror/merge'
import { Compartment, StateEffect, StateField } from '@codemirror/state'
import { Decoration, keymap, placeholder as placeholderText, type DecorationSet } from '@codemirror/view'
import { basicSetup, EditorView } from 'codemirror'
import { useEffect, useEffectEvent, useImperativeHandle, useRef, type Ref } from 'react'
import { locate, type Match, type Pick } from '../locate'

export interface EditorHandle {
  jumpTo: (line: number) => void
  append: (text: string) => void
  reveal: (pick: Pick) => boolean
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
const setLocated = StateEffect.define<Match | null>()
const locatedMark = Decoration.mark({ class: 'cm-located' })
const located = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, transaction) {
    const shown = transaction.effects.find((effect) => effect.is(setLocated))
    if (shown) return shown.value ? Decoration.set([locatedMark.range(shown.value.from, shown.value.to)]) : Decoration.none
    return transaction.docChanged || transaction.selection ? Decoration.none : marks
  },
  provide: (field) => EditorView.decorations.from(field),
})
const latex = StreamLanguage.define(stex)
const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '12.5px', color: 'var(--text)', backgroundColor: 'var(--surface)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.65' },
  '.cm-content': { padding: '10px 0' },
  '.cm-gutters': { backgroundColor: 'var(--surface)', color: 'var(--faint)', border: 'none', paddingLeft: '4px' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'rgba(28, 28, 26, 0.045)' },
  '.cm-located': { backgroundColor: 'rgba(241, 194, 125, 0.6)', borderRadius: '2px' },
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
        located,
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
      reveal(pick) {
        const current = view.current
        const match = current ? locate(current.state.doc.toString(), pick) : null
        if (!current) return false
        current.dispatch(
          match
            ? { selection: { anchor: match.from }, effects: [setLocated.of(match), EditorView.scrollIntoView(match.from, { y: 'center' })] }
            : { effects: setLocated.of(null) },
        )
        return match !== null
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
