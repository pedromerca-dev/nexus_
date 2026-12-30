#!/usr/bin/env node
/**
 * NEXUS Stage 13 smoke checks.
 * Usage: node scripts/stage13-smoke.mjs http://localhost:3000
 * Does not send credentials or modify data.
 */
const baseUrl = (process.argv[2] || 'http://localhost:3000').replace(/\/+$/, '');

const checks = [
  { name: 'Liveness /health', path: '/health', expected: 200, mode: 'text' },
  { name: 'Liveness /healthz', path: '/healthz', expected: 200, mode: 'text' },
  { name: 'Readiness /ready', path: '/ready', expected: 200, mode: 'json' },
];

let failed = 0;
for (const check of checks) {
  try {
    const response = await fetch(`${baseUrl}${check.path}`, {
      method: 'GET',
      headers: { accept: check.mode === 'json' ? 'application/json' : '*/*' },
      signal: AbortSignal.timeout(8000),
    });
    const requestId = response.headers.get('x-request-id');
    const body = check.mode === 'json' ? await response.json() : await response.text();
    const ok = response.status === check.expected &&
      (check.path !== '/ready' || body?.status === 'ready');
    console.log(`${ok ? 'PASS' : 'FAIL'} ${check.name} status=${response.status} requestId=${requestId || 'missing'}`);
    if (!ok) {
      console.log('  response:', body);
      failed += 1;
    }
  } catch (error) {
    console.log(`FAIL ${check.name}: ${error instanceof Error ? error.message : String(error)}`);
    failed += 1;
  }
}

if (failed) {
  console.error(`\n${failed} smoke check(s) failed.`);
  process.exitCode = 1;
} else {
  console.log('\nAll Stage 13 smoke checks passed.');
}
