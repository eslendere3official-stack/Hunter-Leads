import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test, { after, before } from 'node:test';
import {
  consultantProfileSchema,
  leadSchema,
  listCitiesResponseSchema,
  searchBusinessesResponseSchema,
  viewerSchema,
} from '@hunter-leads/shared';
import express from 'express';

process.env.INTEGRATIONS_MODE = 'demo';

const { prisma } = await import('@hunter-leads/database');
const { errorHandler } = await import('../middleware/error-handler.js');
const { requireWorkspace } = await import('../middleware/auth-context.js');
const { accountRouter } = await import('./account.js');
const { businessesRouter, citiesRouter } = await import('./businesses.js');
const { leadsRouter } = await import('./leads.js');

const userIds = ['test-map-a', 'test-map-b'];
const [userA, userB] = userIds as [string, string];
let server: Server;
let baseUrl: string;

async function api(path: string, userId: string, method = 'GET', body?: unknown) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-test-user': userId },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, payload: (await response.json()) as unknown };
}

async function cleanUp() {
  await prisma.workspace.deleteMany({
    where: { members: { some: { userId: { in: userIds } } } },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

before(async () => {
  await cleanUp();
  for (const id of userIds) {
    await prisma.user.create({ data: { id, name: 'Ana Ríos', email: `${id}@example.com` } });
  }
  const app = express();
  app.use(express.json());
  app.use((request, response, next) => {
    const id = String(request.headers['x-test-user']);
    response.locals.sessionContext = {
      user: { id, name: 'Ana Ríos', email: `${id}@example.com` },
    };
    next();
  });
  app.use('/account', accountRouter);
  app.use('/cities', citiesRouter);
  app.use(requireWorkspace);
  app.use('/businesses', businessesRouter);
  app.use('/leads', leadsRouter);
  app.use(errorHandler);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Puerto de test inválido.');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await cleanUp();
  await prisma.$disconnect();
});

test('a new person can search without filling in anything first', async () => {
  // Dos pestañas a la vez no crean dos espacios.
  const [first, second] = await Promise.all([api('/account/me', userA), api('/account/me', userA)]);
  const viewer = viewerSchema.parse(first.payload);
  assert.equal(viewer.profile, null);
  assert.equal(viewer.workspace?.id, viewerSchema.parse(second.payload).workspace?.id);

  const { cities } = listCitiesResponseSchema.parse(
    (await api('/cities?q=bogota', userA)).payload,
  );
  assert.equal(cities[0]?.country, 'CO');
});

test('from the map to a saved business', async () => {
  await api('/account/me', userA);
  await api('/account/me', userB);
  const area = { lat: 40.4168, lng: -3.7038, radiusKm: 5, place: 'Madrid' };
  const search = searchBusinessesResponseSchema.parse(
    (await api('/businesses/search', userA, 'POST', area)).payload,
  );
  assert.equal(search.provider, 'demo');
  assert.ok(search.businesses.length > 0 && search.businesses.length <= search.total);
  assert.ok(search.businesses.every((business) => business.distanceKm <= 5));

  const filtered = searchBusinessesResponseSchema.parse(
    (await api('/businesses/search', userA, 'POST', { ...area, kind: 'cafe' })).payload,
  );
  assert.ok(filtered.businesses.every((business) => business.kind === 'cafe'));

  const { id, lat, lng, name } = search.businesses[0]!;
  const saved = await api('/businesses/contact', userA, 'POST', { id, lat, lng });
  assert.equal(saved.status, 201);
  const lead = leadSchema.parse(saved.payload);
  assert.deepEqual([lead.externalId, lead.name], [id, name]);

  // Volver a pedirlo no duplica el negocio ni pisa lo corregido a mano.
  const website = 'https://corregida.example.com/';
  await api(`/leads/${lead.id}`, userA, 'PATCH', { website });
  const again = leadSchema.parse(
    (await api('/businesses/contact', userA, 'POST', { id, lat, lng })).payload,
  );
  assert.deepEqual([again.id, again.website], [lead.id, website]);

  assert.deepEqual((await api('/leads', userB)).payload, { leads: [] });
  assert.equal((await api(`/leads/${lead.id}`, userB, 'PATCH', { status: 'won' })).status, 404);
  assert.equal(
    (await api(`/leads/${lead.id}`, userA, 'PATCH', { website: 'javascript:alert(1)' })).status,
    400,
  );
  const missing = await api('/businesses/contact', userA, 'POST', { id: 'otro', lat, lng });
  assert.equal(missing.status, 404);
});

test('saving the profile deletes the CV stored by earlier versions', async () => {
  await api('/account/me', userA);
  const profile = { displayName: 'Ana Ríos', skills: ['web'], sectors: ['food'], experience: '' };
  await api('/account/profile', userA, 'PATCH', profile);
  await prisma.consultantProfile.updateMany({
    where: { membership: { userId: userA } },
    data: { cvText: 'CV antiguo' },
  });
  const saved = await api('/account/profile', userA, 'PATCH', { ...profile, skills: ['web', 'seo'] });
  assert.deepEqual(consultantProfileSchema.parse(saved.payload).skills, ['web', 'seo']);
  const stored = await prisma.consultantProfile.findFirstOrThrow({
    where: { membership: { userId: userA } },
  });
  assert.equal(stored.cvText, null);
});
