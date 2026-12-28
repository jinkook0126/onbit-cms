import { parseContactDate } from '~/features/customers/api/customerDates.server';
import { resolveCustomerActor } from '~/features/customers/api/customerScope.server';
import { prisma } from '~/lib/db.server';
import { errorCodeLabel } from '~/lib/error.server';

import type { CustomerActor } from '~/features/customers/api/customerScope.server';
import type { SalesMember, SalesTeamOption } from '~/features/sales/type';
import type { Prisma } from '../../../../generated/prisma/client';

export type SalesReportQuery = {
  from: string;
  to: string;
  teamId: string | null;
};

export type SalesReportResult =
  | {
      status: 'ok';
      canSelectTeam: boolean;
      teams: SalesTeamOption[];
      team: SalesTeamOption | null;
      members: SalesMember[];
    }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'not-found' }
  | { status: 'failed' };

function sortByName<T extends { id: string; name: string }>(items: T[]): T[] {
  return [...items].sort((left, right) => {
    const nameOrder = left.name.localeCompare(right.name, 'ko');
    if (nameOrder !== 0) {
      return nameOrder;
    }
    if (left.id < right.id) {
      return -1;
    }
    if (left.id > right.id) {
      return 1;
    }
    return 0;
  });
}

function retentionRate(retainedCount: number, processedCount: number): number | null {
  if (processedCount === 0) {
    return null;
  }
  return Math.round((retainedCount / processedCount) * 1000) / 10;
}

async function readAllowedTeams(
  actor: Extract<CustomerActor, { status: 'ok' }>,
): Promise<SalesTeamOption[]> {
  if (actor.role === 'COMPANY_ADMIN') {
    const rows = await prisma.team.findMany({
      where: { companyId: actor.companyId, isActive: true },
      select: { id: true, name: true },
    });
    return sortByName(rows);
  }

  const [user, ledTeams] = await Promise.all([
    prisma.user.findUnique({
      where: { id: actor.userId },
      select: { teamId: true },
    }),
    prisma.team.findMany({
      where: { companyId: actor.companyId, leaderId: actor.userId, isActive: true },
      select: { id: true },
    }),
  ]);
  const teamIds = new Set(ledTeams.map((team) => team.id));
  if (user?.teamId) {
    teamIds.add(user.teamId);
  }
  if (teamIds.size === 0) {
    return [];
  }

  const rows = await prisma.team.findMany({
    where: {
      id: { in: [...teamIds] },
      companyId: actor.companyId,
      isActive: true,
    },
    select: { id: true, name: true },
  });
  return sortByName(rows);
}

function chooseTeam(teams: SalesTeamOption[], teamId: string | null): SalesTeamOption | null {
  const selected = teamId === null ? null : (teams.find((team) => team.id === teamId) ?? null);
  if (selected) {
    return selected;
  }
  if (teams.length !== 1) {
    return null;
  }
  return teams[0] ?? null;
}

async function readTeamMembers(companyId: string, teamId: string): Promise<SalesTeamOption[]> {
  const team = await prisma.team.findFirst({
    where: { id: teamId, companyId, isActive: true },
    select: { id: true, leaderId: true },
  });
  if (!team) {
    return [];
  }

  const membership: Prisma.UserWhereInput[] = [{ teamId: team.id }];
  if (team.leaderId !== null) {
    membership.push({ id: team.leaderId });
  }
  const rows = await prisma.user.findMany({
    where: { companyId, isActive: true, OR: membership },
    select: { id: true, name: true },
  });
  return sortByName(rows);
}

async function readMemberStats(
  companyId: string,
  members: SalesTeamOption[],
  fromDate: Date,
  toDate: Date,
): Promise<SalesMember[]> {
  const memberIds = members.map((member) => member.id);
  const period = { gte: fromDate, lte: toDate };
  const processedCount = new Map<string, number>();
  const retainedCount = new Map<string, number>();
  const sales = new Map<string, number>();
  const refunds = new Map<string, number>();

  if (memberIds.length > 0) {
    const [processedRows, retainedRows, caseRefundRows, previousRefundRows, paymentRefundRows] =
      await Promise.all([
        prisma.customer.findMany({
          where: {
            companyId,
            assigneeId: { in: memberIds },
            firstProcessedOn: period,
          },
          select: { assigneeId: true },
        }),
        prisma.customerCase.findMany({
          where: {
            contractedOn: period,
            customer: { companyId, assigneeId: { in: memberIds } },
          },
          select: {
            retainerFee: true,
            customer: { select: { assigneeId: true } },
          },
        }),
        prisma.customerCase.findMany({
          where: {
            refundCompletedOn: period,
            refundVoidedAt: null,
            customer: { companyId, assigneeId: { in: memberIds } },
          },
          select: {
            refundedAmount: true,
            customer: { select: { assigneeId: true } },
          },
        }),
        prisma.customerContractCancellation.findMany({
          where: {
            refundCompletedOn: period,
            refundVoidedAt: null,
            customerCase: { customer: { companyId, assigneeId: { in: memberIds } } },
          },
          select: {
            refundedAmount: true,
            customerCase: { select: { customer: { select: { assigneeId: true } } } },
          },
        }),
        prisma.installmentRefund.findMany({
          where: {
            refundedOn: period,
            voidedAt: null,
            payment: {
              installment: {
                customerCase: { customer: { companyId, assigneeId: { in: memberIds } } },
              },
            },
          },
          select: {
            amount: true,
            payment: {
              select: {
                installment: {
                  select: {
                    customerCase: { select: { customer: { select: { assigneeId: true } } } },
                  },
                },
              },
            },
          },
        }),
      ]);
    for (const row of previousRefundRows) {
      const assigneeId = row.customerCase.customer.assigneeId;
      if (assigneeId !== null) {
        refunds.set(assigneeId, (refunds.get(assigneeId) ?? 0) + (row.refundedAmount ?? 0));
      }
    }
    for (const row of processedRows) {
      if (row.assigneeId === null) {
        continue;
      }
      processedCount.set(row.assigneeId, (processedCount.get(row.assigneeId) ?? 0) + 1);
    }
    for (const row of retainedRows) {
      const assigneeId = row.customer.assigneeId;
      if (assigneeId === null) {
        continue;
      }
      retainedCount.set(assigneeId, (retainedCount.get(assigneeId) ?? 0) + 1);
      sales.set(assigneeId, (sales.get(assigneeId) ?? 0) + row.retainerFee);
    }
    for (const row of caseRefundRows) {
      const assigneeId = row.customer.assigneeId;
      if (assigneeId === null) {
        continue;
      }
      refunds.set(assigneeId, (refunds.get(assigneeId) ?? 0) + (row.refundedAmount ?? 0));
    }
    for (const row of paymentRefundRows) {
      const assigneeId = row.payment.installment.customerCase.customer.assigneeId;
      if (assigneeId === null) {
        continue;
      }
      refunds.set(assigneeId, (refunds.get(assigneeId) ?? 0) + row.amount);
    }
  }

  return members.map((member) => ({
    id: member.id,
    name: member.name,
    sales: (sales.get(member.id) ?? 0) - (refunds.get(member.id) ?? 0),
    retentionRate: retentionRate(
      retainedCount.get(member.id) ?? 0,
      processedCount.get(member.id) ?? 0,
    ),
  }));
}

export async function readSalesReport(
  request: Request,
  query: SalesReportQuery,
): Promise<{ result: SalesReportResult; headers: Headers }> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }

  const fromDate = parseContactDate(query.from);
  const toDate = parseContactDate(query.to);
  if (fromDate === null || toDate === null || query.from > query.to) {
    return { result: { status: 'failed' }, headers };
  }

  try {
    const company = await prisma.company.findUnique({
      where: { id: actor.companyId },
      select: { id: true },
    });
    if (!company) {
      return { result: { status: 'not-found' }, headers };
    }

    const teams = await readAllowedTeams(actor);
    const canSelectTeam = actor.role === 'COMPANY_ADMIN' || teams.length > 1;
    const team = chooseTeam(teams, query.teamId);
    const teamMembers = team === null ? [] : await readTeamMembers(actor.companyId, team.id);
    const members = await readMemberStats(actor.companyId, teamMembers, fromDate, toDate);

    return {
      result: { status: 'ok', canSelectTeam, teams, team, members },
      headers,
    };
  } catch (error) {
    console.error('매출을 불러오지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}
