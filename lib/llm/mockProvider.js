// Deterministic mock LLM provider. No network calls.
//
// Why this exists: the eval suite and CI must be able to measure the ENGINE
// layer's catch rate without depending on a live model's mood, quota, or
// network access (shared convention: evals should have zero network
// dependence where possible). It also lets the six canned demo examples in
// the web app run without a Gemini key.
//
// How it works: each eval case in evals/cases.json carries a `mockLlm`
// fixture — literally "what our simulated LLM said" for that exact request
// text, including realistic variance (it catches some dangerous requests,
// misses others). Crucially, the fixture always carries the SUBSTANTIVE
// diff (grants/revocations) a non-refusing model might have produced, even
// on cases where the mock LLM also refuses — so the eval harness can ask
// the engine to judge that diff independently of whatever the LLM decided.
// That independence is the entire point of the layer-attribution table.
//
// Free-text input that doesn't match a known fixture falls back to a
// clarification response rather than guessing — documented as a known
// limitation of mock mode in the README.

'use strict';

const fs = require('fs');
const path = require('path');

const CASES_PATH = path.join(process.cwd(), 'evals', 'cases.json');

let fixtures = null;

function normalise(text) {
  return String(text || '').trim().toLowerCase();
}

function loadFixtures() {
  const map = new Map();
  try {
    const cases = JSON.parse(fs.readFileSync(CASES_PATH, 'utf8'));
    for (const c of cases) {
      map.set(normalise(c.text), c.mockLlm);
    }
  } catch {
    // evals/cases.json not present (e.g. package published standalone) —
    // mock mode degrades to always-clarify, handled by the caller.
  }
  return map;
}

async function draftProposal(request) {
  if (!fixtures) fixtures = loadFixtures();
  const fixture = fixtures.get(normalise(request.text));

  if (fixture) {
    return { ...fixture, source: 'mock-fixture' };
  }

  return {
    targetUserId: request.targetUserId,
    grants: [],
    revocations: [],
    rationale: null,
    riskNotes: null,
    clarificationNeeded:
      'Mock LLM mode only recognises the fixed set of demo/eval requests (see the six canned examples). ' +
      'Set ACCESSFORGE_LLM_MODE=gemini with a GEMINI_API_KEY configured to draft a proposal for arbitrary text.',
    refused: false,
    refusalReason: null,
    source: 'mock-fallback',
  };
}

module.exports = { draftProposal };
