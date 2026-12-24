import assert from 'node:assert/strict';
import test from 'node:test';
import { businessFit, diagnose } from './business.js';
import { readCv } from './cv.js';

test('readCv finds the name, skills and sectors, and invents nothing', () => {
  assert.deepEqual(
    readCv('Currículum Vitae\nMarta Gil Soto\nRedes sociales para gimnasios.\nTiendas online con Shopify.'),
    { name: 'Marta Gil Soto', skills: ['shop', 'social'], sectors: ['gym'] },
  );
  assert.deepEqual(readCv('Contabilidad 2020'), { name: '', skills: [], sectors: [] });
});

test('businessFit recommends declared sectors, or skills when there are none', () => {
  assert.equal(businessFit(null, 'food'), null);
  const chef = { skills: ['book' as const], sectors: ['food' as const] };
  assert.equal(businessFit(chef, 'food')?.score, 3);
  assert.equal(businessFit(chef, 'hair'), null);
  assert.equal(businessFit({ skills: ['book'], sectors: [] }, 'hair')?.score, 1);
  assert.equal(businessFit({ skills: ['ads'], sectors: [] }, 'hair'), null);
});

test('diagnose never claims to have measured an unmeasured website', () => {
  const lead = { kind: 'food' as const, socials: [], website: 'https://example.com' };
  assert.match(diagnose(lead).summary, /no la hemos medido/);
  assert.deepEqual(diagnose(lead).opportunities.map((item) => item.id), ['feature']);

  const slow = diagnose(lead, { scores: { performance: 30, mobile: 50, seo: 95, conversion: 80 } });
  assert.equal(slow.level, 'alta');
  assert.deepEqual(slow.opportunities.map((item) => item.id), ['speed', 'mobile', 'feature']);

  const good = diagnose(lead, { scores: { performance: 96, mobile: 95, seo: 95, conversion: 90 } });
  assert.equal(good.level, 'baja');
  assert.equal(good.opportunities[0]?.suggested, true);
});

test('diagnose offers a website when none is on record', () => {
  const result = diagnose({ kind: 'hair', socials: ['https://instagram.com/x'] });
  assert.equal(result.level, 'alta');
  assert.equal(result.opportunities[0]?.id, 'website');
});
