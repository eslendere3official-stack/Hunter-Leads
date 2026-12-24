import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { defaultAuditAssumptions } from '@hunter-leads/shared';

process.env.DATABASE_URL ??= 'postgresql://unused';
process.env.INTEGRATIONS_MODE = 'live';
process.env.PAGESPEED_API_KEY = 'test-key';
const { executeWebsiteAudit } = await import('./audit-engine.js');

function lighthouse(performance: number | null) {
  return Response.json({
    lighthouseResult: {
      categories: {
        performance: { score: performance },
        accessibility: { score: 0.8 },
        'best-practices': { score: 0.9 },
        seo: { score: 0.7 },
      },
      audits: {
        'viewport-insight': { score: 1 },
        'meta-viewport': { score: 1 },
        'target-size': { score: 0 },
        'link-name': { score: 1 },
      },
    },
  });
}

test('live audits use the measured Lighthouse signals', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => lighthouse(0.4));
  const result = await executeWebsiteAudit('https://example.com', {
    ...defaultAuditAssumptions,
  });
  assert.equal(fetchMock.mock.callCount(), 2);
  assert.equal(result.source, 'pagespeed');
  assert.deepEqual(result.scores, {
    performance: 40,
    mobile: 67,
    seo: 70,
    conversion: 50,
  });
  fetchMock.mock.restore();
});

test('a missing measurement fails instead of inventing a score', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => lighthouse(null));
  await assert.rejects(
    executeWebsiteAudit('https://example.com', { ...defaultAuditAssumptions }),
    /no pudo medir/,
  );
  fetchMock.mock.restore();
});
