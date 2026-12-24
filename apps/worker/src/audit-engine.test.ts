import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultAuditAssumptions } from '@hunter-leads/shared';

process.env.DATABASE_URL ??= 'postgresql://unused';
const { executeWebsiteAudit } = await import('./audit-engine.js');

test('demo audits are deterministic and include mobile and desktop strategies', async () => {
  const first = await executeWebsiteAudit(
    'https://example.com/business',
    { ...defaultAuditAssumptions },
  );
  const second = await executeWebsiteAudit(
    'https://example.com/business',
    { ...defaultAuditAssumptions },
  );

  assert.equal(first.source, 'demo');
  assert.deepEqual(first.scores, second.scores);
  assert.ok(first.strategies.mobile.performance >= 0);
  assert.ok(first.strategies.desktop.performance >= 0);
  assert.ok(first.findings.some((finding) => finding.id === 'desktop-gap'));
});
