import { NextResponse } from 'next/server';
import auditModule from '../../../lib/audit.js';

const { listEntries } = auditModule;

export async function GET() {
  return NextResponse.json({ entries: listEntries() });
}
