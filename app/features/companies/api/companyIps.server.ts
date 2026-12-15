import { resolveCompanyActor } from '~/features/companies/api/companies.server';
import { prisma } from '~/lib/db.server';
import { errorCodeLabel, isUniqueConflict } from '~/lib/error.server';
import { normalizeIpAddress } from '~/lib/ipAddress.server';
import { isUuid } from '~/lib/uuid.server';

import type { CompanyAllowedIp, CompanyAllowedIpFieldErrors } from '~/features/companies/type';

export type CompanyAllowedIpResult =
  | { status: 'ok'; allowedIp: CompanyAllowedIp }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'not-found' }
  | { status: 'invalid'; fieldErrors: CompanyAllowedIpFieldErrors }
  | { status: 'failed' };

export type CompanyAllowedIpDeleteResult =
  | { status: 'ok' }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'not-found' }
  | { status: 'failed' };

const ADDRESS_REQUIRED_MESSAGE = 'IP를 입력하세요.';
const ADDRESS_INVALID_MESSAGE = 'IPv4 주소만 입력할 수 있습니다.';
const ADDRESS_CONFLICT_MESSAGE = '이미 등록된 IP입니다.';

function parseAddress(
  address: string,
): { address: string } | { fieldErrors: CompanyAllowedIpFieldErrors } {
  if (address.trim() === '') {
    return { fieldErrors: { address: ADDRESS_REQUIRED_MESSAGE } };
  }
  const normalized = normalizeIpAddress(address);
  if (!normalized) {
    return { fieldErrors: { address: ADDRESS_INVALID_MESSAGE } };
  }
  return { address: normalized };
}

async function companyExists(companyId: string): Promise<boolean> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true },
  });
  return company !== null;
}

export async function createCompanyAllowedIp(
  request: Request,
  companyId: string,
  address: string,
): Promise<{ result: CompanyAllowedIpResult; headers: Headers }> {
  const { actor, headers } = await resolveCompanyActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }
  if (!isUuid(companyId)) {
    return { result: { status: 'not-found' }, headers };
  }

  const parsed = parseAddress(address);
  if ('fieldErrors' in parsed) {
    return { result: { status: 'invalid', fieldErrors: parsed.fieldErrors }, headers };
  }
  if (!(await companyExists(companyId))) {
    return { result: { status: 'not-found' }, headers };
  }

  try {
    const created = await prisma.companyAllowedIp.create({
      data: { companyId, address: parsed.address },
      select: { id: true, address: true },
    });
    return { result: { status: 'ok', allowedIp: created }, headers };
  } catch (error) {
    if (isUniqueConflict(error)) {
      return {
        result: { status: 'invalid', fieldErrors: { address: ADDRESS_CONFLICT_MESSAGE } },
        headers,
      };
    }
    console.error('접근 IP를 등록하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}

export async function updateCompanyAllowedIp(
  request: Request,
  companyId: string,
  ipId: string,
  address: string,
): Promise<{ result: CompanyAllowedIpResult; headers: Headers }> {
  const { actor, headers } = await resolveCompanyActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }
  if (!isUuid(companyId) || !isUuid(ipId)) {
    return { result: { status: 'not-found' }, headers };
  }

  const parsed = parseAddress(address);
  if ('fieldErrors' in parsed) {
    return { result: { status: 'invalid', fieldErrors: parsed.fieldErrors }, headers };
  }

  const existing = await prisma.companyAllowedIp.findFirst({
    where: { id: ipId, companyId },
    select: { id: true, address: true },
  });
  if (!existing) {
    return { result: { status: 'not-found' }, headers };
  }
  if (existing.address === parsed.address) {
    return { result: { status: 'ok', allowedIp: existing }, headers };
  }

  try {
    const updated = await prisma.companyAllowedIp.update({
      where: { id: ipId },
      data: { address: parsed.address },
      select: { id: true, address: true },
    });
    return { result: { status: 'ok', allowedIp: updated }, headers };
  } catch (error) {
    if (isUniqueConflict(error)) {
      return {
        result: { status: 'invalid', fieldErrors: { address: ADDRESS_CONFLICT_MESSAGE } },
        headers,
      };
    }
    console.error('접근 IP를 수정하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}

export async function deleteCompanyAllowedIp(
  request: Request,
  companyId: string,
  ipId: string,
): Promise<{ result: CompanyAllowedIpDeleteResult; headers: Headers }> {
  const { actor, headers } = await resolveCompanyActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }
  if (!isUuid(companyId) || !isUuid(ipId)) {
    return { result: { status: 'not-found' }, headers };
  }

  try {
    const deleted = await prisma.companyAllowedIp.deleteMany({
      where: { id: ipId, companyId },
    });
    if (deleted.count === 0) {
      return { result: { status: 'not-found' }, headers };
    }
    return { result: { status: 'ok' }, headers };
  } catch (error) {
    console.error('접근 IP를 삭제하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}
