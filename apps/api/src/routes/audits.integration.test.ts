import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';
import {
  AuditSource,
  AuditStatus,
  LeadCategory,
  prisma,
} from '@hunter-leads/database';
import { auditSchema } from '@hunter-leads/shared';
import express from 'express';
import type { Server } from 'node:http';
import { auditsRouter } from './audits.js';
import { errorHandler } from '../middleware/error-handler.js';
import { closeAuditQueue, enqueueAudit } from '../services/audit-queue.js';
import { reconcileQueuedAudits } from '../services/audit-dispatcher.js';

const workspaceA = 'test-workspace-a';
const workspaceB = 'test-workspace-b';
const leadA = 'test-lead-a';
const leadB = 'test-lead-b';
let server: Server;
let baseUrl: string;
let worker: ChildProcess | undefined;

async function api(
  path: string,
  workspaceId: string,
  init: RequestInit = {},
) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'x-test-workspace': workspaceId,
      ...init.headers,
    },
  });
  const payload = await response.json();
  return { response, payload };
}

async function poll<T>(read: () => Promise<T>, done: (value: T) => boolean) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const value = await read();
    if (done(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('La condición de integración superó el tiempo de espera.');
}

before(async () => {
  await prisma.usageEvent.deleteMany();
  await prisma.audit.deleteMany();
  await prisma.lead.deleteMany();
  await prisma.workspace.deleteMany({
    where: { id: { in: [workspaceA, workspaceB] } },
  });
  await prisma.workspace.createMany({
    data: [
      { id: workspaceA, name: 'Workspace A', slug: `workspace-a-${randomUUID()}` },
      { id: workspaceB, name: 'Workspace B', slug: `workspace-b-${randomUUID()}` },
    ],
  });
  await prisma.lead.createMany({
    data: [
      {
        id: leadA,
        workspaceId: workspaceA,
        externalProvider: 'test',
        externalId: leadA,
        name: 'Lead A',
        category: LeadCategory.ACTIVE_PRESENCE,
        address: 'Madrid',
        website: 'https://example.com/a',
      },
      {
        id: leadB,
        workspaceId: workspaceB,
        externalProvider: 'test',
        externalId: leadB,
        name: 'Lead B',
        category: LeadCategory.ACTIVE_PRESENCE,
        address: 'Barcelona',
        website: 'https://example.com/b',
      },
    ],
  });

  const app = express();
  app.use(express.json());
  app.use((request, response, next) => {
    const workspaceId = String(request.headers['x-test-workspace']);
    response.locals.workspaceContext = {
      id: workspaceId,
      name: workspaceId,
      slug: workspaceId,
      membershipId: `member-${workspaceId}`,
      role: 'OWNER',
    };
    next();
  });
  app.use('/audits', auditsRouter);
  app.use(errorHandler);
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Puerto de test inválido.');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (worker) {
    worker.kill('SIGTERM');
    await new Promise((resolve) => worker?.once('exit', resolve));
  }
  await closeAuditQueue();
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await prisma.usageEvent.deleteMany();
  await prisma.audit.deleteMany();
  await prisma.lead.deleteMany();
  await prisma.workspace.deleteMany({
    where: { id: { in: [workspaceA, workspaceB] } },
  });
  await prisma.$disconnect();
});

test('audits are idempotent, persistent, tenant-safe and recover failures', async () => {
  const assumptions = {
    monthlyVisits: 1_200,
    averageTicket: 90,
    currentConversionRate: 0.018,
  };
  const first = await api('/audits', workspaceA, {
    method: 'POST',
    body: JSON.stringify({ leadId: leadA, assumptions }),
  });
  assert.equal(first.response.status, 202);
  const accepted = auditSchema.parse(first.payload);
  assert.equal(accepted.status, 'queued');

  const duplicate = await api('/audits', workspaceA, {
    method: 'POST',
    body: JSON.stringify({ leadId: leadA, assumptions }),
  });
  assert.equal(duplicate.response.status, 200);
  assert.equal(auditSchema.parse(duplicate.payload).id, accepted.id);
  assert.equal(
    await prisma.audit.count({ where: { workspaceId: workspaceA, leadId: leadA } }),
    1,
  );

  const foreignLead = await api('/audits', workspaceA, {
    method: 'POST',
    body: JSON.stringify({ leadId: leadB, assumptions }),
  });
  assert.equal(foreignLead.response.status, 404);
  const foreignAudit = await api(`/audits/${accepted.id}`, workspaceB);
  assert.equal(foreignAudit.response.status, 404);

  const workerPath = fileURLToPath(
    new URL('../../../worker/src/index.ts', import.meta.url),
  );
  worker = spawn(process.execPath, ['--import', 'tsx', workerPath], {
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const completed = await poll(
    () => prisma.audit.findUniqueOrThrow({ where: { id: accepted.id } }),
    (audit) => audit.status === AuditStatus.COMPLETED,
  );
  assert.notEqual(completed.performanceScore, null);
  assert.notEqual(completed.strategyScores, null);
  assert.equal(completed.error, null);
  const savedLead = await prisma.lead.findUniqueOrThrow({ where: { id: leadA } });
  assert.equal(savedLead.status, 'AUDITED');

  const recalculated = await api(
    `/audits/${accepted.id}/opportunity`,
    workspaceA,
    {
      method: 'PATCH',
      body: JSON.stringify({
        assumptions: {
          monthlyVisits: 2_000,
          averageTicket: 150,
          currentConversionRate: 0.02,
        },
      }),
    },
  );
  assert.equal(recalculated.response.status, 200);
  const updated = auditSchema.parse(recalculated.payload);
  assert.equal(updated.assumptions.monthlyVisits, 2_000);
  assert.ok((updated.opportunity?.expected ?? 0) > 0);

  const failedAuditId = randomUUID();
  await prisma.audit.create({
    data: {
      id: failedAuditId,
      workspaceId: workspaceA,
      leadId: leadA,
      website: 'https://example.com/failure',
      source: AuditSource.DEMO,
      status: AuditStatus.RUNNING,
      attemptCount: 1,
      executionToken: 'lost-redis-job',
      leaseExpiresAt: new Date(0),
      assumptions: {},
    },
  });
  await reconcileQueuedAudits();
  const failed = await poll(
    () => prisma.audit.findUniqueOrThrow({ where: { id: failedAuditId } }),
    (audit) => audit.status === AuditStatus.FAILED,
  );
  assert.match(failed.error ?? '', /expected number|Invalid input/i);
  assert.equal(failed.attemptCount, 3);

  await enqueueAudit({ auditId: failedAuditId, workspaceId: workspaceA });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const stillFailed = await prisma.audit.findUniqueOrThrow({
    where: { id: failedAuditId },
  });
  assert.equal(stillFailed.status, AuditStatus.FAILED);
});
