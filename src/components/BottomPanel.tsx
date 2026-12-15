import type { CompileResult, Problem } from '../../shared/types'

export type PanelTab = 'problems' | 'log' | 'notes' | 'job'

interface Props {
  tab: PanelTab | null
  onTab: (tab: PanelTab | null) => void
  result: CompileResult | null
  notes: string
  job: string
  onJump: (line: number) => void
}

function ProblemRow({ problem, tone, onJump }: { problem: Problem; tone: string; onJump: (line: number) => void }) {
  const { line, message } = problem
  return (
    <li className={`problem ${tone}`}>
      {line === null ? (
        message
      ) : (
        <button type="button" onClick={() => onJump(line)}>
          <span className="problem-line">Line {line}</span>
          {message}
        </button>
      )}
    </li>
  )
}

function Problems({ result, onJump }: { result: CompileResult | null; onJump: (line: number) => void }) {
  if (!result) return <p className="panel-empty">Compile to check for problems.</p>
  if (result.errors.length + result.warnings.length === 0) return <p className="panel-empty">No problems.</p>
  return (
    <ul className="problems">
      {result.errors.map((problem, index) => (
        <ProblemRow key={`error-${index}`} problem={problem} tone="bad" onJump={onJump} />
      ))}
      {result.warnings.map((problem, index) => (
        <ProblemRow key={`warning-${index}`} problem={problem} tone="warn" onJump={onJump} />
      ))}
    </ul>
  )
}

export function BottomPanel({ tab, onTab, result, notes, job, onJump }: Props) {
  const count = result ? result.errors.length + result.warnings.length : 0
  const tabs: { id: PanelTab; label: string }[] = [
    { id: 'problems', label: count > 0 ? `Problems (${count})` : 'Problems' },
    { id: 'log', label: 'Log' },
    ...(notes ? [{ id: 'notes' as const, label: 'AI notes' }] : []),
    ...(job ? [{ id: 'job' as const, label: 'Job description' }] : []),
  ]

  return (
    <section className="panel">
      <div className="tabs" role="tablist">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'tab active' : 'tab'}
            onClick={() => onTab(tab === id ? null : id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === null ? null : (
        <div className="panel-body" role="tabpanel">
          {tab === 'problems' ? <Problems result={result} onJump={onJump} /> : null}
          {tab === 'log' ? <pre>{result?.log ?? 'No log yet. Compile first.'}</pre> : null}
          {tab === 'notes' ? <pre className="prose">{notes}</pre> : null}
          {tab === 'job' ? <pre className="prose">{job}</pre> : null}
        </div>
      )}
    </section>
  )
}
