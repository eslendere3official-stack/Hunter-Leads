import { prisma } from '@hunter-leads/database';
import { env } from '../config/env.js';
import { AppError } from '../middleware/error-handler.js';

type IntegrationAction =
  | 'lead_search'
  | 'website_audit'
  | 'proposal_generation';

const billableActions: IntegrationAction[] = [
  'lead_search',
  'website_audit',
  'proposal_generation',
];

function startOfUtcDay() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function reserveIntegrationUsage(
  workspaceId: string,
  action: IntegrationAction,
) {
  if (env.INTEGRATIONS_MODE !== 'live') return;

  await prisma.$transaction(async (transaction) => {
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
    const [workspaceUsage, globalUsage] = await Promise.all([
      transaction.usageEvent.count({
        where: { workspaceId, action: { in: billableActions }, createdAt },
      }),
      transaction.usageEvent.count({
        where: { action: { in: billableActions }, createdAt },
      }),
    ]);

    if (workspaceUsage >= env.DAILY_INTEGRATION_LIMIT) {
      throw new AppError(
        'Tu espacio alcanzó el límite diario de integraciones.',
        429,
        'WORKSPACE_DAILY_QUOTA_EXCEEDED',
      );
    }
    if (globalUsage >= env.GLOBAL_DAILY_INTEGRATION_LIMIT) {
      throw new AppError(
        'La beta alcanzó su presupuesto diario de integraciones.',
        429,
        'GLOBAL_DAILY_QUOTA_EXCEEDED',
      );
    }

    await transaction.usageEvent.create({
      data: {
        workspaceId,
        action,
        units: 1,
        metadata: { state: 'reserved' },
      },
    });
  });
}
