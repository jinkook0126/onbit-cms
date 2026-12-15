import {
  readAccessibleCustomer,
  resolveCustomerActor,
} from '~/features/customers/api/customerScope.server';
import { MAX_PLAN_MEMO_CONTENT_LENGTH } from '~/features/receivables/type';
import { prisma } from '~/lib/db.server';
import { errorCodeLabel } from '~/lib/error.server';
import { isUuid } from '~/lib/uuid.server';

import type {
  ReceivablePlanMemo,
  ReceivablePlanMemoFieldErrors,
} from '~/features/receivables/type';

const CONTENT_REQUIRED_MESSAGE = '메모 내용을 입력하세요.';
const CONTENT_TOO_LONG_MESSAGE = `메모 내용은 ${MAX_PLAN_MEMO_CONTENT_LENGTH}자 이하여야 합니다.`;

export type ReceivablePlanMemoListResult =
  | { status: 'ok'; memos: ReceivablePlanMemo[] }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'not-found' }
  | { status: 'failed' };

export type ReceivablePlanMemoWriteResult =
  | { status: 'ok'; id: string }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'invalid'; fieldErrors: ReceivablePlanMemoFieldErrors }
  | { status: 'not-found' }
  | { status: 'failed' };

export type ReceivablePlanMemoDeleteResult =
  | { status: 'ok' }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'not-found' }
  | { status: 'failed' };

function readMemoContent(
  content: string,
): { ok: true; content: string } | { ok: false; fieldErrors: ReceivablePlanMemoFieldErrors } {
  const trimmed = content.trim();
  if (trimmed.length < 1) {
    return { ok: false, fieldErrors: { content: CONTENT_REQUIRED_MESSAGE } };
  }
  if (trimmed.length > MAX_PLAN_MEMO_CONTENT_LENGTH) {
    return { ok: false, fieldErrors: { content: CONTENT_TOO_LONG_MESSAGE } };
  }
  return { ok: true, content: trimmed };
}

async function readCustomerCaseId(
  request: Request,
  customerId: string,
): Promise<
  | { status: 'ok'; headers: Headers; customerCaseId: string; userId: string }
  | { status: 'anonymous' | 'forbidden' | 'not-found'; headers: Headers }
> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return { status: actor.status, headers };
  }
  const customer = await readAccessibleCustomer(actor, customerId);
  if (!customer) {
    return { status: 'not-found', headers };
  }
  const customerCase = await prisma.customerCase.findUnique({
    where: { customerId: customer.id },
    select: { id: true },
  });
  if (!customerCase) {
    return { status: 'not-found', headers };
  }
  return { status: 'ok', headers, customerCaseId: customerCase.id, userId: actor.userId };
}

export async function readReceivablePlanMemos(
  request: Request,
  customerId: string,
): Promise<{ result: ReceivablePlanMemoListResult; headers: Headers }> {
  const access = await readCustomerCaseId(request, customerId);
  if (access.status !== 'ok') {
    return { result: { status: access.status }, headers: access.headers };
  }

  try {
    const rows = await prisma.installmentPlanMemo.findMany({
      where: { customerCaseId: access.customerCaseId },
      select: { id: true, content: true, createdAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return {
      result: {
        status: 'ok',
        memos: rows.map((row) => ({
          id: row.id,
          content: row.content,
          createdAt: row.createdAt.toISOString(),
        })),
      },
      headers: access.headers,
    };
  } catch (error) {
    console.error('분납계획 메모를 불러오지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers: access.headers };
  }
}

export async function createReceivablePlanMemo(
  request: Request,
  customerId: string,
  content: string,
): Promise<{ result: ReceivablePlanMemoWriteResult; headers: Headers }> {
  const access = await readCustomerCaseId(request, customerId);
  if (access.status !== 'ok') {
    return { result: { status: access.status }, headers: access.headers };
  }
  const input = readMemoContent(content);
  if (!input.ok) {
    return {
      result: { status: 'invalid', fieldErrors: input.fieldErrors },
      headers: access.headers,
    };
  }

  try {
    const memo = await prisma.installmentPlanMemo.create({
      data: {
        customerCaseId: access.customerCaseId,
        content: input.content,
        actorId: access.userId,
      },
      select: { id: true },
    });
    return { result: { status: 'ok', id: memo.id }, headers: access.headers };
  } catch (error) {
    console.error('분납계획 메모를 등록하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers: access.headers };
  }
}

export async function updateReceivablePlanMemo(
  request: Request,
  customerId: string,
  memoId: string,
  content: string,
): Promise<{ result: ReceivablePlanMemoWriteResult; headers: Headers }> {
  if (!isUuid(memoId)) {
    const { headers } = await resolveCustomerActor(request);
    return { result: { status: 'not-found' }, headers };
  }
  const access = await readCustomerCaseId(request, customerId);
  if (access.status !== 'ok') {
    return { result: { status: access.status }, headers: access.headers };
  }
  const input = readMemoContent(content);
  if (!input.ok) {
    return {
      result: { status: 'invalid', fieldErrors: input.fieldErrors },
      headers: access.headers,
    };
  }

  try {
    const updated = await prisma.installmentPlanMemo.updateMany({
      where: { id: memoId, customerCaseId: access.customerCaseId },
      data: { content: input.content, updatedById: access.userId },
    });
    if (updated.count !== 1) {
      return { result: { status: 'not-found' }, headers: access.headers };
    }
    return { result: { status: 'ok', id: memoId }, headers: access.headers };
  } catch (error) {
    console.error('분납계획 메모를 수정하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers: access.headers };
  }
}

export async function deleteReceivablePlanMemo(
  request: Request,
  customerId: string,
  memoId: string,
): Promise<{ result: ReceivablePlanMemoDeleteResult; headers: Headers }> {
  if (!isUuid(memoId)) {
    const { headers } = await resolveCustomerActor(request);
    return { result: { status: 'not-found' }, headers };
  }
  const access = await readCustomerCaseId(request, customerId);
  if (access.status !== 'ok') {
    return { result: { status: access.status }, headers: access.headers };
  }

  try {
    const deleted = await prisma.installmentPlanMemo.deleteMany({
      where: { id: memoId, customerCaseId: access.customerCaseId },
    });
    if (deleted.count !== 1) {
      return { result: { status: 'not-found' }, headers: access.headers };
    }
    return { result: { status: 'ok' }, headers: access.headers };
  } catch (error) {
    console.error('분납계획 메모를 삭제하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers: access.headers };
  }
}
