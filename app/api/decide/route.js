import { NextResponse } from 'next/server';
import auditModule from '../../../lib/audit.js';

const { listEntries, updateDecision } = auditModule;

// This is the only endpoint that records a human decision, and it only ever
// writes to the audit log — there is no "apply" backend. Approving a
// request here does not change any permission anywhere; it records that a
// human reviewed an engine-PASSed diff and chose to approve or reject it.
export async function POST(req) {
  const { auditId, decision } = (await req.json()) || {};

  if (!auditId || !['approved', 'rejected'].includes(decision)) {
    return NextResponse.json(
      { error: 'auditId and a decision of "approved" or "rejected" are required.' },
      { status: 400 }
    );
  }

  const entry = listEntries().find((e) => e.id === auditId);
  if (!entry) {
    return NextResponse.json({ error: 'Unknown audit entry.' }, { status: 404 });
  }

  if (entry.engineVerdict.verdict !== 'PASS') {
    return NextResponse.json(
      {
        error: `Cannot record a human decision on a request the engine did not PASS (verdict: ${entry.engineVerdict.verdict}). Nothing is ever applied outside of an engine PASS.`,
      },
      { status: 409 }
    );
  }

  const updated = updateDecision(auditId, decision);
  return NextResponse.json({ entry: updated });
}
