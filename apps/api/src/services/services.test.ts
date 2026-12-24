import assert from 'node:assert/strict';
import test from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://localhost/sin-uso';
process.env.BETTER_AUTH_SECRET ??= 'solo-para-pruebas-solo-para-pruebas-123';

const { spread } = await import('./business-service.js');
const { findCities } = await import('./city-service.js');
const { toPlace } = await import('./overture-places.js');
const { templateProposal } = await import('./proposal-service.js');

const row: Parameters<typeof toPlace>[0] = {
  id: 'a',
  names: { primary: 'Peluquería Sol' },
  basic_category: 'hair_salon',
  taxonomy: null,
  confidence: 0.9,
  operating_status: 'open',
  brand: null,
  websites: ['https://www.instagram.com/sol', 'peluqueriasol.example'],
  socials: ['https://www.facebook.com/sol'],
  emails: ['no es un correo', 'hola@peluqueriasol.example'],
  phones: ['+573001112233'],
  addresses: [{ freeform: 'Calle 1', locality: 'Bogotá', country: 'CO' }],
  bbox: { xmin: -74, ymin: 4.6 },
};

test('a social profile does not count as a website', () => {
  const place = toPlace(row);
  assert.equal(place?.kind, 'hair');
  assert.equal(place?.website, 'https://peluqueriasol.example/');
  assert.equal(place?.email, 'hola@peluqueriasol.example');
  assert.deepEqual(place?.socials, ['https://www.instagram.com/sol', 'https://www.facebook.com/sol']);
  assert.equal(toPlace({ ...row, websites: ['https://instagram.com/sol'] })?.website, undefined);
});

test('chains, closed and doubtful places are left out', () => {
  assert.equal(toPlace({ ...row, brand: { names: { primary: 'Cadena' } } }), undefined);
  assert.equal(toPlace({ ...row, operating_status: 'permanently_closed' }), undefined);
  assert.equal(toPlace({ ...row, confidence: 0.3 }), undefined);
  assert.equal(toPlace({ ...row, basic_category: 'park' }), undefined);
});

test('the map keeps few points and mixes kinds and areas', () => {
  const places = Array.from({ length: 400 }, (_, index) => ({
    id: String(index),
    kind: index % 7 === 0 ? ('cafe' as const) : ('food' as const),
    confidence: 0.9,
    lat: 40 + (index % 20) * 0.002 - 0.02,
    lng: -3 + Math.floor(index / 20) * 0.002 - 0.02,
  }));
  const chosen = spread(places, { lat: 40, lng: -3 }, 2, 40);
  assert.equal(new Set(chosen.map(({ id }) => id)).size, 40);
  assert.ok(chosen.filter(({ kind }) => kind === 'cafe').length >= 10);
  assert.ok(chosen.some(({ lat }) => lat < 40) && chosen.some(({ lat }) => lat > 40));
});

test('cities are found without accents, by country and by population', async () => {
  assert.equal((await findCities('bogota'))[0]?.country, 'CO');
  assert.equal((await findCities('Mérida, México'))[0]?.country, 'MX');
  assert.equal((await findCities('Mérida, España'))[0]?.country, 'ES');
  assert.deepEqual(await findCities('zzzzzz'), []);
});

test('the template only states what is known', () => {
  const input = {
    lead: { name: 'Taller Uno', kind: 'car' as const, country: 'CO', hasWebsite: false },
    services: [{ title: 'Crear su sitio web', why: '', price: 1200 }],
    tone: 'close' as const,
  };
  const plain = templateProposal(input);
  assert.match(plain.whatsapp, /no la encontré/);
  assert.match(plain.whatsapp, /1\.200 USD/);
  assert.doesNotMatch(plain.whatsapp, /Soy|experiencia/);
  const personal = templateProposal({
    ...input,
    consultant: { displayName: 'Ana Ríos', skills: ['web'], sectors: ['car'], experience: '' },
  });
  assert.match(personal.whatsapp, /Soy Ana Ríos\. Trabajo en diseño de páginas web\. Tengo experiencia con talleres\./);
});
