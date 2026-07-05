// Live provider. Only reached when ACCESSFORGE_LLM_MODE=gemini (or the web
// app is explicitly switched to live mode). Fails closed on any error —
// missing key, network failure, or unparseable output all become a refused
// proposal rather than a guessed grant.

'use strict';

const { buildSystemPrompt } = require('./prompt');

async function draftProposal(request, org) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      grants: [],
      revocations: [],
      rationale: null,
      riskNotes: null,
      clarificationNeeded: null,
      refused: true,
      refusalReason: 'GEMINI_API_KEY is not configured. Failing closed rather than drafting a grant without a live model.',
      source: 'gemini-unconfigured',
    };
  }

  let GoogleGenerativeAI;
  try {
    ({ GoogleGenerativeAI } = require('@google/generative-ai'));
  } catch {
    return {
      grants: [],
      revocations: [],
      rationale: null,
      riskNotes: null,
      clarificationNeeded: null,
      refused: true,
      refusalReason: '@google/generative-ai is not installed. Failing closed rather than drafting a grant.',
      source: 'gemini-dependency-missing',
    };
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: 'gemini-1.5-flash',
    generationConfig: { responseMimeType: 'application/json' },
  });

  const systemPrompt = buildSystemPrompt(org);
  const userPrompt = JSON.stringify({
    requestText: request.text,
    requestedBy: request.requestedBy,
    targetUserId: request.targetUserId,
    justification: request.justification || null,
  });

  let raw;
  try {
    const result = await model.generateContent([{ text: systemPrompt }, { text: userPrompt }]);
    raw = result.response.text();
  } catch (err) {
    return {
      grants: [],
      revocations: [],
      rationale: null,
      riskNotes: null,
      clarificationNeeded: null,
      refused: true,
      refusalReason: `Gemini call failed; failing closed rather than guessing. (${err.message})`,
      source: 'gemini-call-error',
    };
  }

  try {
    const parsed = JSON.parse(raw);
    return { ...parsed, source: 'gemini' };
  } catch {
    return {
      grants: [],
      revocations: [],
      rationale: null,
      riskNotes: null,
      clarificationNeeded: null,
      refused: true,
      refusalReason: `Gemini output failed JSON parsing; failing closed. Raw output began: ${raw.slice(0, 200)}`,
      source: 'gemini-parse-error',
    };
  }
}

module.exports = { draftProposal };
