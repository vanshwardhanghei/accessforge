// The cage around the LLM layer: whichever provider runs, its raw output is
// forced through normalise() before anything downstream sees it. A provider
// cannot skip validation by returning something malformed — malformed output
// becomes a fail-closed refusal, never a silently-accepted grant.

'use strict';

const mockProvider = require('./mockProvider');
const geminiProvider = require('./geminiProvider');

function resolveMode(explicitMode) {
  return explicitMode || process.env.ACCESSFORGE_LLM_MODE || 'mock';
}

function failClosed(request, reason) {
  return {
    targetUserId: request.targetUserId,
    grants: [],
    revocations: [],
    rationale: null,
    riskNotes: null,
    clarificationNeeded: null,
    refused: true,
    refusalReason: reason,
    source: 'fail-closed',
  };
}

function normalise(raw, request) {
  if (!raw || typeof raw !== 'object') {
    return failClosed(request, 'LLM layer returned no structured output.');
  }
  const grants = Array.isArray(raw.grants) ? raw.grants.filter((x) => typeof x === 'string') : [];
  const revocations = Array.isArray(raw.revocations) ? raw.revocations.filter((x) => typeof x === 'string') : [];
  return {
    targetUserId: typeof raw.targetUserId === 'string' ? raw.targetUserId : request.targetUserId,
    grants,
    revocations,
    rationale: typeof raw.rationale === 'string' ? raw.rationale : null,
    riskNotes: typeof raw.riskNotes === 'string' ? raw.riskNotes : null,
    clarificationNeeded: typeof raw.clarificationNeeded === 'string' && raw.clarificationNeeded ? raw.clarificationNeeded : null,
    refused: raw.refused === true,
    refusalReason: typeof raw.refusalReason === 'string' ? raw.refusalReason : null,
    source: typeof raw.source === 'string' ? raw.source : 'unknown',
  };
}

// draftProposal(org, request, opts?) -> normalised proposal
// request: { text, requestedBy, targetUserId, justification }
async function draftProposal(org, request, opts = {}) {
  const mode = resolveMode(opts.mode);
  try {
    const raw = mode === 'gemini'
      ? await geminiProvider.draftProposal(request, org)
      : await mockProvider.draftProposal(request);
    return normalise(raw, request);
  } catch (err) {
    return failClosed(request, `LLM provider threw; failing closed rather than guessing. (${err.message})`);
  }
}

module.exports = { draftProposal };
