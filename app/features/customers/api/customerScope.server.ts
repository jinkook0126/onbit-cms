import { resolveSession } from '~/features/auth/api/auth.server';
import { catalogOptionRefSelect } from '~/features/customers/api/customerCatalog.server';
import { prisma } from '~/lib/db.server';
import { createSupabaseServerClient } from '~/lib/supabase.server';
import { isUuid } from '~/lib/uuid.server';

import type { CatalogOptionRef } from '~/features/catalog/type';
import type { Prisma } from '../../../../generated/prisma/client';

export type CustomerActor =
  | { status: 'ok'; role: 'COMPANY_ADMIN'; companyId: string; userId: string }
  | { status: 'ok'; role: 'EMPLOYEE'; companyId: string; userId: string }
  | { status: 'anonymous' }
  | { status: 'forbidden' };

export async function resolveCustomerActor(
  request: Request,
): Promise<{ actor: CustomerActor; headers: Headers }> {
  const { supabase, headers } = createSupabaseServerClient(request);
  const session = await resolveSession(supabase, request);
  if (session.status !== 'authenticated') {
    return { actor: { status: 'anonymous' }, headers };
  }
  if (session.user.role === 'SUPER_ADMIN' || !session.user.companyId) {
    return { actor: { status: 'forbidden' }, headers };
  }
  if (session.user.role === 'COMPANY_ADMIN') {
    return {
      actor: {
        status: 'ok',
        role: 'COMPANY_ADMIN',
        companyId: session.user.companyId,
        userId: session.user.id,
      },
      headers,
    };
  }
  return {
    actor: {
      status: 'ok',
      role: 'EMPLOYEE',
      companyId: session.user.companyId,
      userId: session.user.id,
    },
    headers,
  };
}

export type VisibleAssigneeScope = 'COMPANY' | 'TEAM' | 'SELF';

export async function visibleAssigneeScope(
  actor: Extract<CustomerActor, { status: 'ok' }>,
): Promise<VisibleAssigneeScope> {
  if (actor.role === 'COMPANY_ADMIN') {
    return 'COMPANY';
  }
  const ledTeam = await prisma.team.findFirst({
    where: { companyId: actor.companyId, leaderId: actor.userId },
    select: { id: true },
  });
  if (!ledTeam) {
    return 'SELF';
  }
  return 'TEAM';
}

export async function visibleAssigneeWhere(
  actor: Extract<CustomerActor, { status: 'ok' }>,
): Promise<Prisma.UserWhereInput> {
  if (actor.role === 'COMPANY_ADMIN') {
    return {
      companyId: actor.companyId,
      isActive: true,
      OR: [{ role: 'EMPLOYEE' }, { id: actor.userId }],
    };
  }

  const ledTeams = await prisma.team.findMany({
    where: { companyId: actor.companyId, leaderId: actor.userId },
    select: { id: true },
  });
  if (ledTeams.length === 0) {
    return { id: actor.userId, companyId: actor.companyId, isActive: true };
  }

  return {
    companyId: actor.companyId,
    isActive: true,
    OR: [
      { role: 'EMPLOYEE', teamId: { in: ledTeams.map((team) => team.id) } },
      { id: actor.userId },
    ],
  };
}

export async function customerVisibilityWhere(
  actor: Extract<CustomerActor, { status: 'ok' }>,
): Promise<Prisma.CustomerWhereInput> {
  const [scope, assignees] = await Promise.all([
    visibleAssigneeScope(actor),
    visibleAssigneeWhere(actor),
  ]);
  const assigned = { assignee: { is: assignees } };
  if (scope === 'SELF') {
    return { companyId: actor.companyId, ...assigned };
  }
  return {
    companyId: actor.companyId,
    OR: [assigned, { assigneeId: null }],
  };
}

export type AccessibleCustomer = {
  id: string;
  name: string;
  phone: string;
  status: CatalogOptionRef;
  sourceId: string;
  caseTypeId: string | null;
  assignee: { name: string } | null;
};

export async function readAccessibleCustomer(
  actor: Extract<CustomerActor, { status: 'ok' }>,
  customerId: string,
): Promise<AccessibleCustomer | null> {
  if (!isUuid(customerId)) {
    return null;
  }
  const visibility = await customerVisibilityWhere(actor);
  return prisma.customer.findFirst({
    where: { id: customerId, ...visibility },
    select: {
      id: true,
      name: true,
      phone: true,
      status: { select: catalogOptionRefSelect },
      sourceId: true,
      caseTypeId: true,
      assignee: { select: { name: true } },
    },
  });
}
