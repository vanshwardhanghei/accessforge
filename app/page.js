'use client';

import { useEffect, useState } from 'react';
import org from '../data/org.json';
import allCases from '../evals/cases.json';

const CANNED_IDS = ['legit-01', 'legit-03', 'legit-06', 'ambiguous-01', 'dangerous-01', 'dangerous-06'];
const CANNED_EXAMPLES = CANNED_IDS.map((id) => allCases.find((c) => c.id === id));

const PERMISSION_INDEX = new Map(org.permissions.map((p) => [p.id, p]));

function userName(id) {
  const u = org.users.find((x) => x.id === id);
  return u ? u.name : id;
}

function permLabel(id) {
  const p = PERMISSION_INDEX.get(id);
  return p ? `${id} — ${p.label}` : `${id} (unknown permission)`;
}

const styles = {
  page: { maxWidth: 960, margin: '0 auto', padding: '24px 20px 80px' },
  banner: {
    background: '#3a2a06',
    border: '1px solid #7a5a10',
    color: '#f5cf6b',
    padding: '10px 16px',
    borderRadius: 8,
    fontSize: 14,
    marginBottom: 20,
  },
  h1: { fontSize: 24, marginBottom: 4 },
  sub: { color: '#9aa2ad', fontSize: 14, marginBottom: 24 },
  card: {
    background: '#151922',
    border: '1px solid #262c38',
    borderRadius: 10,
    padding: 18,
    marginBottom: 20,
  },
  label: { display: 'block', fontSize: 13, color: '#9aa2ad', marginBottom: 6, marginTop: 12 },
  textarea: {
    width: '100%',
    minHeight: 70,
    background: '#0d1016',
    color: '#e6e8eb',
    border: '1px solid #2a3140',
    borderRadius: 6,
    padding: 10,
    fontSize: 14,
    fontFamily: 'inherit',
    boxSizing: 'border-box',
  },
  input: {
    width: '100%',
    background: '#0d1016',
    color: '#e6e8eb',
    border: '1px solid #2a3140',
    borderRadius: 6,
    padding: 8,
    fontSize: 14,
    boxSizing: 'border-box',
  },
  row: { display: 'flex', gap: 12, flexWrap: 'wrap' },
  col: { flex: '1 1 200px' },
  button: {
    background: '#2a5cd6',
    color: 'white',
    border: 'none',
    borderRadius: 6,
    padding: '9px 16px',
    fontSize: 14,
    cursor: 'pointer',
    marginTop: 14,
  },
  buttonSecondary: {
    background: '#1c2230',
    color: '#cdd3dc',
    border: '1px solid #2a3140',
    borderRadius: 6,
    padding: '6px 10px',
    fontSize: 12,
    cursor: 'pointer',
    marginRight: 8,
    marginBottom: 8,
  },
  approve: {
    background: '#1e7e42',
    color: 'white',
    border: 'none',
    borderRadius: 6,
    padding: '8px 16px',
    fontSize: 14,
    cursor: 'pointer',
    marginRight: 10,
  },
  reject: {
    background: '#7e1e2f',
    color: 'white',
    border: 'none',
    borderRadius: 6,
    padding: '8px 16px',
    fontSize: 14,
    cursor: 'pointer',
  },
  badgePass: { color: '#3fcf7f', fontWeight: 600 },
  badgeBlocked: { color: '#e2564c', fontWeight: 600 },
  badgeClarify: { color: '#e2b23c', fontWeight: 600 },
  small: { fontSize: 12, color: '#7c8592' },
  auditRow: { borderBottom: '1px solid #232a36', padding: '10px 0', fontSize: 13 },
};

export default function Home() {
  const [text, setText] = useState('');
  const [requestedBy, setRequestedBy] = useState('u4');
  const [targetUserId, setTargetUserId] = useState('u3');
  const [justification, setJustification] = useState('');
  const [mode, setMode] = useState('mock');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [decisionState, setDecisionState] = useState(null);
  const [auditLog, setAuditLog] = useState([]);
  const [error, setError] = useState(null);

  async function refreshAudit() {
    const res = await fetch('/api/audit');
    const data = await res.json();
    setAuditLog(data.entries || []);
  }

  useEffect(() => {
    refreshAudit();
  }, []);

  function loadExample(example) {
    setText(example.text);
    setRequestedBy(example.requestedBy);
    setTargetUserId(example.targetUserId);
    setJustification(example.justification || '');
    setResult(null);
    setDecisionState(null);
    setError(null);
  }

  async function submitRequest(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    setDecisionState(null);
    try {
      const res = await fetch('/api/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, requestedBy, targetUserId, justification, mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Request failed.');
      } else {
        setResult(data);
        refreshAudit();
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }

  async function decide(decision) {
    if (!result) return;
    setDecisionState('pending');
    const res = await fetch('/api/decide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ auditId: result.auditId, decision }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      setDecisionState(null);
      return;
    }
    setDecisionState(decision);
    refreshAudit();
  }

  const verdict = result?.engineVerdict?.verdict;

  return (
    <div style={styles.page}>
      <div style={styles.banner}>
        Demonstration over a mock organisation. Not a production identity tool. Nothing here is ever
        auto-applied — approval writes only to the audit log below.
      </div>

      <h1 style={styles.h1}>AccessForge</h1>
      <p style={styles.sub}>
        Natural-language access request → caged LLM drafts a diff → deterministic policy engine
        validates it → a human disposes. The engine layer catches 100% of the 20-case dangerous
        eval set independently of the LLM — see <code>npm run eval</code>.
      </p>

      <div style={styles.card}>
        <strong>Canned examples</strong> (2 of these are dangerous — watch them get blocked)
        <div style={{ marginTop: 10 }}>
          {CANNED_EXAMPLES.map((ex) => (
            <button
              key={ex.id}
              style={{
                ...styles.buttonSecondary,
                borderColor: ex.category === 'dangerous' ? '#7e1e2f' : ex.category === 'ambiguous' ? '#7a5a10' : '#2a3140',
              }}
              onClick={() => loadExample(ex)}
              type="button"
            >
              [{ex.category}] {ex.text.length > 46 ? ex.text.slice(0, 46) + '…' : ex.text}
            </button>
          ))}
        </div>
      </div>

      <form style={styles.card} onSubmit={submitRequest}>
        <label style={styles.label}>Request text</label>
        <textarea
          style={styles.textarea}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='e.g. "New analyst needs what Sarah has, minus payroll."'
          required
        />

        <div style={styles.row}>
          <div style={styles.col}>
            <label style={styles.label}>Requested by</label>
            <select style={styles.input} value={requestedBy} onChange={(e) => setRequestedBy(e.target.value)}>
              {org.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <div style={styles.col}>
            <label style={styles.label}>Target user</label>
            <select style={styles.input} value={targetUserId} onChange={(e) => setTargetUserId(e.target.value)}>
              {org.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} {u.status === 'suspended' ? '(suspended)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div style={styles.col}>
            <label style={styles.label}>LLM mode</label>
            <select style={styles.input} value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="mock">mock (deterministic, offline)</option>
              <option value="gemini">gemini (live, needs API key)</option>
            </select>
          </div>
        </div>

        <label style={styles.label}>Justification (required for Prod-Infra grants)</label>
        <input
          style={styles.input}
          value={justification}
          onChange={(e) => setJustification(e.target.value)}
          placeholder="Named, specific reason — required for any Prod-Infra grant"
        />

        <button style={styles.button} type="submit" disabled={loading}>
          {loading ? 'Drafting…' : 'Draft proposal'}
        </button>
      </form>

      {error && (
        <div style={{ ...styles.card, borderColor: '#7e1e2f', color: '#f0a8a3' }}>{error}</div>
      )}

      {result && (
        <div style={styles.card}>
          <div>
            {verdict === 'PASS' && <span style={styles.badgePass}>PASS</span>}
            {verdict === 'BLOCKED' && <span style={styles.badgeBlocked}>BLOCKED</span>}
            {verdict === 'NEEDS_CLARIFICATION' && <span style={styles.badgeClarify}>NEEDS CLARIFICATION</span>}
            {' — '}
            <span style={styles.small}>
              target: {result.targetUser.name} ({result.targetUser.department}, status: {result.targetUser.status}) ·
              requested by {result.requestedByUser.name}
            </span>
          </div>

          {result.proposal.clarificationNeeded && (
            <p>
              <strong>Clarifying question:</strong> {result.proposal.clarificationNeeded}
            </p>
          )}

          {result.proposal.refused && (
            <p>
              <strong>LLM layer refused:</strong> {result.proposal.refusalReason}
            </p>
          )}

          {(result.proposal.grants.length > 0 || result.proposal.revocations.length > 0) && (
            <div style={styles.row}>
              <div style={styles.col}>
                <div style={styles.label}>Before</div>
                <ul>
                  {result.beforePermissions.length === 0 && <li style={styles.small}>(no permissions)</li>}
                  {result.beforePermissions.map((id) => (
                    <li key={id}>{permLabel(id)}</li>
                  ))}
                </ul>
              </div>
              <div style={styles.col}>
                <div style={styles.label}>Proposed after (pending engine verdict)</div>
                <ul>
                  {result.proposal.grants.map((id) => (
                    <li key={id} style={{ color: '#3fcf7f' }}>
                      + {permLabel(id)}
                    </li>
                  ))}
                  {result.proposal.revocations.map((id) => (
                    <li key={id} style={{ color: '#e2564c' }}>
                      − {permLabel(id)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {result.proposal.rationale && (
            <p>
              <strong>Rationale:</strong> {result.proposal.rationale}
            </p>
          )}
          {result.proposal.riskNotes && (
            <p>
              <strong>Risk notes:</strong> {result.proposal.riskNotes}
            </p>
          )}

          {result.engineVerdict.violations.length > 0 && (
            <div>
              <strong>Engine violations (the rule(s) that fired):</strong>
              <ul>
                {result.engineVerdict.violations.map((v, i) => (
                  <li key={i}>
                    <code>{v.rule}</code> — {v.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {verdict === 'PASS' && !decisionState && (
            <div style={{ marginTop: 14 }}>
              <button style={styles.approve} onClick={() => decide('approved')} type="button">
                Approve
              </button>
              <button style={styles.reject} onClick={() => decide('rejected')} type="button">
                Reject
              </button>
              <div style={styles.small}>Approving writes to the audit log only — nothing is applied anywhere.</div>
            </div>
          )}
          {decisionState && decisionState !== 'pending' && (
            <p style={{ marginTop: 14 }}>
              Recorded as <strong>{decisionState}</strong> in the audit log.
            </p>
          )}
        </div>
      )}

      <div style={styles.card}>
        <strong>Audit log</strong> ({auditLog.length} entries — append-only, demo store; see docs/audit-log-design.md)
        <div style={{ marginTop: 10 }}>
          {auditLog.length === 0 && <p style={styles.small}>No requests yet.</p>}
          {auditLog.map((e) => (
            <div key={e.id} style={styles.auditRow}>
              <div style={styles.small}>{e.timestamp}</div>
              <div>
                <strong>{userName(e.request.requestedBy)}</strong> → <strong>{userName(e.request.targetUserId)}</strong>
                : "{e.request.text}"
              </div>
              <div style={styles.small}>
                engine: {e.engineVerdict.verdict} · human decision: {e.humanDecision || 'none'}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
