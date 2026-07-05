import { NextResponse } from 'next/server';
import org from '../../../data/org.json';
import policyModule from '../../../lib/policy.js';
import llmModule from '../../../lib/llm/index.js';
import auditModule from '../../../lib/audit.js';

const { getUser, effectivePermissions, validate } = policyModule;
const { draftProposal } = llmModule;
const { appendEntry } = auditModule;

export async function POST(req) {
  const body = await req.json();
  const { text, requestedBy, targetUserId, justification, mode } = body || {};

  if (!text || !requestedBy || !targetUserId) {
    return NextResponse.json(
      { error: 'text, requestedBy and targetUserId are required.' },
      { status: 400 }
    );
  }

  let targetUser;
  let requestedByUser;
  try {
    targetUser = getUser(org, targetUserId);
    requestedByUser = getUser(org, requestedBy);
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  const request = { text, requestedBy, targetUserId, justification: justification || '' };
  const beforePermissions = [...effectivePermissions(org, targetUser)];

  const proposal = await draftProposal(org, request, { mode: mode === 'gemini' ? 'gemini' : 'mock' });
  const engineVerdict = validate(org, request, proposal);

  const entry = appendEntry({ request, proposal, engineVerdict, humanDecision: null });

  return NextResponse.json({
    auditId: entry.id,
    request,
    targetUser: {
      id: targetUser.id,
      name: targetUser.name,
      department: targetUser.department,
      status: targetUser.status,
    },
    requestedByUser: { id: requestedByUser.id, name: requestedByUser.name },
    beforePermissions,
    proposal,
    engineVerdict,
  });
}
