import { prisma } from '@hunter-leads/database';
import type { Prisma } from '@hunter-leads/database';
import { env } from '../config/env.js';
import { AppError } from '../middleware/error-handler.js';

type IntegrationAction =
  | 'lead_search'
  | 'website_audit'
  | 'proposal_generation';

type UsageState = 'reserved' | 'completed' | 'failed';

const billableActions: IntegrationAction[] = [
  'lead_search',
  'website_audit',
  'proposal_generation',
];

function startOfUtcDay() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function usedToday(workspaceId: string) {
  const usage = await prisma.usageEvent.aggregate({
    _sum: { units: true },
    where: {
      workspaceId,
      action: { in: billableActions },
      createdAt: { gte: startOfUtcDay() },
    },
  });
  return usage._sum.units ?? 0;
}

interface ReservationOptions {
  transaction?: Prisma.TransactionClient;
  metadata?: Prisma.InputJsonObject;
  units?: number;
}

export async function reserveIntegrationUsage(
  workspaceId: string,
  action: IntegrationAction,
  options: ReservationOptions = {},
) {
  if (env.INTEGRATIONS_MODE !== 'live') return undefined;

  const reserve = async (transaction: Prisma.TransactionClient) => {
    await transaction.$executeRaw`
      SELECT pg_advisory_xact_lock(
        hashtextextended(${'hunter-leads:global-integration-quota'}, 0)
      )
    `;
    await transaction.$executeRaw`
      SELECT pg_advisory_xact_lock(
        hashtextextended(${'hunter-leads:workspace:' + workspaceId}, 0)
      )
    `;

    const createdAt = { gte: startOfUtcDay() };
    const units = options.units ?? 1;
    const [workspaceUsage, globalUsage] = await Promise.all([
      transaction.usageEvent.aggregate({
        _sum: { units: true },
        where: { workspaceId, action: { in: billableActions }, createdAt },
      }),
      transaction.usageEvent.aggregate({
        _sum: { units: true },
        where: { action: { in: billableActions }, createdAt },
      }),
    ]);
    const workspaceUnits = workspaceUsage._sum.units ?? 0;
    const globalUnits = globalUsage._sum.units ?? 0;

    if (workspaceUnits + units > env.DAILY_INTEGRATION_LIMIT) {
      throw new AppError(
        'Tu espacio alcanzó el límite diario de integraciones.',
        429,
        'WORKSPACE_DAILY_QUOTA_EXCEEDED',
      );
    }
    if (globalUnits + units > env.GLOBAL_DAILY_INTEGRATION_LIMIT) {
      throw new AppError(
        'La beta alcanzó su presupuesto diario de integraciones.',
        429,
        'GLOBAL_DAILY_QUOTA_EXCEEDED',
      );
    }

    return transaction.usageEvent.create({
      data: {
        workspaceId,
        action,
        units,
        metadata: { state: 'reserved', ...options.metadata },
      },
      select: { id: true },
    });
  };

  return options.transaction
    ? reserve(options.transaction)
    : prisma.$transaction(reserve);
}

export async function markIntegrationUsage(
  workspaceId: string,
  usageEventId: string | null | undefined,
  state: UsageState,
  metadata: Prisma.InputJsonObject = {},
  transaction: Prisma.TransactionClient | typeof prisma = prisma,
  units?: number,
) {
  if (!usageEventId) return;

  await transaction.usageEvent.updateMany({
    where: { id: usageEventId, workspaceId },
    data: {
      ...(units !== undefined ? { units } : {}),
      metadata: {
        state,
        ...metadata,
        updatedAt: new Date().toISOString(),
      },
    },
  });
}
