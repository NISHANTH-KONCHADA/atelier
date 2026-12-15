const LINES = [
  { kind: 'user', text: 'Tailor my resume for this Backend Engineer role at Acme.' },
  { kind: 'call', text: 'read_knowledge_base' },
  { kind: 'call', text: 'tailor_resume' },
  { kind: 'result', text: 'Created "Acme - Backend Engineer", a one page PDF' },
  { kind: 'user', text: 'Nice. Save the rate limiter we just built to my knowledge base.' },
  { kind: 'call', text: 'add_to_knowledge_base' },
  { kind: 'result', text: 'Saved. It waits for your review in Atelier.' },
]

export const agentDemo = (
  <div className="agent-demo" aria-hidden="true">
    <div className="mock-bar">
      <i />
      <i />
      <i />
      <span>Your agent</span>
    </div>
    <ol>
      {LINES.map((line, index) => (
        <li key={index} className={line.kind} style={{ animationDelay: `${0.3 + index * 0.6}s` }}>
          {line.text}
        </li>
      ))}
    </ol>
  </div>
)

export const agentFlow = (
  <div className="flow" data-reveal aria-hidden="true">
    <span className="flow-node">Your agent</span>
    <i />
    <span className="flow-node strong">Atelier MCP</span>
    <i />
    <span className="flow-node">Knowledge base</span>
    <span className="flow-node">Resumes</span>
    <span className="flow-node">PDFs</span>
  </div>
)
