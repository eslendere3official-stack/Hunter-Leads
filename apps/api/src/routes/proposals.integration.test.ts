import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import test, { after, before } from 'node:test';
import {
  listActivityResponseSchema,
  listProposalsResponseSchema,
  proposalSchema,
  searchLeadsResponseSchema,
} from '@hunter-leads/shared';
import express from 'express';

// Modo real con los proveedores simulados: se prueba nuestro código, no los de Google.
process.env.INTEGRATIONS_MODE = 'live';
process.env.GOOGLE_MAPS_API_KEY = 'test-key';
process.env.GEMINI_API_KEY = 'test-key';
process.env.PAGESPEED_API_KEY = '';

const { AuditSource, AuditStatus, prisma } = await import('@hunter-leads/database');
const { errorHandler } = await import('../middleware/error-handler.js');
const { proposalsRouter } = await import('./proposals.js');
const { leadsRouter } = await import('./leads.js');
const { auditsRouter } = await import('./audits.js');
const { activityRouter } = await import('./activity.js');
const { closeAuditQueue } = await import('../services/audit-queue.js');

const workspaces = ['test-proposals-a', 'test-proposals-b'] as const;
const [workspaceA, workspaceB] = workspaces;
const realFetch = globalThis.fetch;
let server: Server;
let baseUrl: string;
let geminiPrompt = '';
let geminiReply: unknown;

const generated = {
  subject: 'Mejorar vuestra web',
  executiveSummary: 'Resumen',
  deliverables: ['Optimizar imágenes'],
  estimatedPrice: { currency: 'EUR', from: 500, to: 900 },
  email: 'Hola',
  whatsapp: 'Hola',
};

async function api(path: string, workspaceId: string, method = 'GET', body?: unknown) {
  const response = await realFetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-test-workspace': workspaceId },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = (await response.json()) as {
    subject?: string;
    sentChannel?: string;
    error?: { code: string };
  };
  return { status: response.status, payload };
}

async function cleanUp() {
  await prisma.proposal.deleteMany({ where: { workspaceId: { in: [...workspaces] } } });
  await prisma.workspace.deleteMany({ where: { id: { in: [...workspaces] } } });
  await prisma.user.deleteMany({ where: { id: { in: [...workspaces] } } });
}

before(async () => {
  globalThis.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith('https://places.googleapis.com/')) {
      return Response.json({
        places: [
          {
            id: 'place-1',
            displayName: { text: 'Taller Uno' },
            formattedAddress: 'Calle 1',
            rating: 4.7,
            userRatingCount: 80,
            nationalPhoneNumber: '910 00 00 00',
            internationalPhoneNumber: '+34 910 00 00 00',
            websiteUri: 'https://example.com/',
          },
        ],
      });
    }
    if (url.startsWith('https://generativelanguage.googleapis.com/')) {
      geminiPrompt = String(init?.body);
      return Response.json({
        candidates: [
          { content: { role: 'model', parts: [{ text: JSON.stringify(geminiReply) }] } },
        ],
      });
    }
    throw new Error(`Petición inesperada: ${url}`);
  };

  await cleanUp();
  for (const id of workspaces) {
    await prisma.user.create({ data: { id, name: id, email: `${id}@example.com` } });
    await prisma.workspace.create({ data: { id, name: id, slug: id } });
    await prisma.workspaceMember.create({
      data: { id: `member-${id}`, workspaceId: id, userId: id, role: 'OWNER' },
    });
    await prisma.consultantProfile.create({
      data: {
        workspaceId: id,
        membershipId: `member-${id}`,
        displayName: 'Consultor',
        brandName: 'Marca',
        contactEmail: `${id}@example.com`,
        specialties: ['SEO local'],
        experience: 'Experiencia suficiente para probar.',
      },
    });
  }

  const app = express();
  app.use(express.json());
  app.use((request, response, next) => {
    const id = String(request.headers['x-test-workspace']);
    response.locals.workspaceContext = {
      id,
      name: id,
      slug: id,
      membershipId: `member-${id}`,
      role: 'OWNER',
    };
    next();
  });
  app.use('/leads', leadsRouter);
  app.use('/audits', auditsRouter);
  app.use('/proposals', proposalsRouter);
  app.use('/activity', activityRouter);
  app.use(errorHandler);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Puerto de test inválido.');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  globalThis.fetch = realFetch;
  await new Promise((resolve) => server.close(resolve));
  await cleanUp();
  await closeAuditQueue();
  await prisma.$disconnect();
});

test('from a real search to a sent proposal', async () => {
  const search = await api('/leads/search', workspaceA, 'POST', {
    query: 'Talleres',
    location: 'Madrid',
  });
  assert.equal(search.status, 200);
  const found = searchLeadsResponseSchema.parse(search.payload);
  assert.equal(found.provider, 'google_places');
  const lead = found.leads[0]!;
  assert.equal(lead.phone, '+34 910 00 00 00');

  // Sin clave de PageSpeed no se inventa una auditoría.
  const audit = await api('/audits', workspaceA, 'POST', { leadId: lead.id });
  assert.equal(audit.status, 503);
  assert.equal(audit.payload.error?.code, 'PAGESPEED_NOT_CONFIGURED');

  const auditData = {
    workspaceId: workspaceA,
    leadId: lead.id,
    website: 'https://example.com/',
    status: AuditStatus.COMPLETED,
    performanceScore: 31,
    mobileScore: 40,
    seoScore: 50,
    conversionScore: 60,
    assumptions: { monthlyVisits: 1, averageTicket: 1, currentConversionRate: 0 },
    completedAt: new Date(),
  };
  const finding = (title: string) => [
    { id: 'f', severity: 'critical', title, description: 'Detalle' },
  ];
  const measured = await prisma.audit.create({
    data: { ...auditData, source: AuditSource.PAGESPEED, findings: finding('HALLAZGO_REAL') },
  });
  await prisma.audit.create({
    data: { ...auditData, source: AuditSource.DEMO, findings: finding('HALLAZGO_DEMO') },
  });

  geminiReply = { subject: 'incompleta' };
  const invalid = await api('/proposals', workspaceA, 'POST', { leadId: lead.id });
  assert.equal(invalid.status, 502);
  assert.equal(await prisma.proposal.count({ where: { workspaceId: workspaceA } }), 0);

  geminiReply = generated;
  const created = await api('/proposals', workspaceA, 'POST', { leadId: lead.id });
  assert.equal(created.status, 201);
  const proposal = proposalSchema.parse(created.payload);
  assert.equal(proposal.source, 'gemini');
  assert.equal(proposal.auditId, measured.id);
  assert.match(geminiPrompt, /HALLAZGO_REAL/);
  assert.doesNotMatch(geminiPrompt, /HALLAZGO_DEMO/);

  const edited = await api(`/proposals/${proposal.id}`, workspaceA, 'PATCH', {
    ...generated,
    subject: 'Asunto editado',
  });
  assert.equal(edited.payload.subject, 'Asunto editado');

  // Otro espacio no puede generar, leer, editar ni enviar.
  assert.equal(
    (await api('/proposals', workspaceB, 'POST', { leadId: lead.id })).status,
    404,
  );
  assert.equal(
    (await api(`/proposals/${proposal.id}`, workspaceB, 'PATCH', generated)).status,
    404,
  );
  assert.equal(
    (await api(`/proposals/${proposal.id}/sent`, workspaceB, 'POST', { channel: 'email' }))
      .status,
    404,
  );
  const foreign = await api('/proposals', workspaceB);
  assert.deepEqual(listProposalsResponseSchema.parse(foreign.payload).proposals, []);
  const foreignActivity = await api('/activity', workspaceB);
  assert.deepEqual(foreignActivity.payload, { activity: [] });

  const sent = await api(`/proposals/${proposal.id}/sent`, workspaceA, 'POST', {
    channel: 'whatsapp',
  });
  assert.equal(sent.payload.sentChannel, 'whatsapp');
  const saved = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
  assert.equal(saved.status, 'CONTACTED');

  const history = await api('/activity', workspaceA);
  const types = listActivityResponseSchema
    .parse(history.payload)
    .activity.map((item) => item.type);
  for (const type of ['search', 'audit_completed', 'proposal_created', 'whatsapp']) {
    assert.ok(types.includes(type as (typeof types)[number]), `falta ${type}`);
  }
});
