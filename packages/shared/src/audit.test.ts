import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateOpportunity,
  defaultAuditAssumptions,
} from './audit.js';

test('calculateOpportunity preserves ordered scenarios and uses assumptions', () => {
  const estimate = calculateOpportunity(
    { performance: 40, mobile: 50, seo: 70, conversion: 30 },
    { monthlyVisits: 1_000, averageTicket: 100, currentConversionRate: 0.02 },
  );

  assert.equal(estimate.assumptions.monthlyVisits, 1_000);
  assert.ok(estimate.low <= estimate.expected);
  assert.ok(estimate.expected <= estimate.high);
  assert.ok(estimate.assumptions.recoverableConversionRate > 0);
});

test('calculateOpportunity does not invent recovery for a perfect audit', () => {
  const estimate = calculateOpportunity(
    { performance: 100, mobile: 100, seo: 100, conversion: 100 },
    { ...defaultAuditAssumptions },
  );

  assert.equal(estimate.expected, 0);
  assert.equal(estimate.assumptions.recoverableConversionRate, 0);
});
