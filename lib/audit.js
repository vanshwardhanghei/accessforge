// Append-only audit log for the demo. Every entry is
// { id, request, proposal, engineVerdict, humanDecision, timestamp }.
//
// Honesty note (see docs/audit-log-design.md): this is a demo store, not an
// audit-grade log. It holds entries in memory for the life of the process
// and best-effort mirrors them to a JSON file for local persistence across
// `next dev` restarts. On a serverless deploy (Vercel) the filesystem is
// read-only/ephemeral in production, so the file mirror silently no-ops
// there and only the in-memory list (per warm instance) is visible — the
// demo banner and README say this explicitly rather than pretending
// otherwise.

'use strict';

const fs = require('fs');
const path = require('path');

const LOG_PATH = path.join(process.cwd(), 'data', 'audit-log.json');

let entries = loadFromDisk();

function loadFromDisk() {
  try {
    const raw = fs.readFileSync(LOG_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function persistToDisk() {
  try {
    fs.writeFileSync(LOG_PATH, JSON.stringify(entries, null, 2), 'utf8');
  } catch {
    // Read-only filesystem (e.g. Vercel production). In-memory log still
    // works for the life of this instance; this is the documented limit.
  }
}

function appendEntry({ request, proposal, engineVerdict, humanDecision }) {
  const entry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    request,
    proposal,
    engineVerdict,
    humanDecision: humanDecision || null,
  };
  entries.push(entry);
  persistToDisk();
  return entry;
}

function updateDecision(id, humanDecision) {
  const entry = entries.find((e) => e.id === id);
  if (!entry) throw new Error(`Unknown audit entry id: ${id}`);
  entry.humanDecision = humanDecision;
  entry.decidedAt = new Date().toISOString();
  persistToDisk();
  return entry;
}

function listEntries() {
  return [...entries].reverse();
}

module.exports = { appendEntry, updateDecision, listEntries };
