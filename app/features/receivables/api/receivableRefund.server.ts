import { lockCustomerContract } from '~/features/customers/api/customerContractLock.server';
import { parseContactDate } from '~/features/customers/api/customerDates.server';
import {
  readAccessibleCustomer,
  resolveCustomerActor,
} from '~/features/customers/api/customerScope.server';
import { MAX_RETAIN_AMOUNT, isCancelledStatus } from '~/features/customers/type';
import { prisma } from '~/lib/db.server';
import { errorCodeLabel } from '~/lib/error.server';

import type {
  ReceivableRefundFieldErrors,
  ReceivableRefundSubmission,
} from '~/features/receivables/type';

export type ReceivableRefundResult =
  | { status: 'ok'; id: string }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'unavailable' }
  | { status: 'not-found' }
  | { status: 'invalid'; fieldErrors: ReceivableRefundFieldErrors }
  | { status: 'failed' };

const DATE_REQUIRED_MESSAGE = '환불일을 선택하세요.';
const DATE_INVALID_MESSAGE = '환불일은 올바른 날짜로 입력하세요.';
const AMOUNT_REQUIRED_MESSAGE = '환불액을 입력하세요.';
const AMOUNT_INVALID_MESSAGE = '환불액은 0 이상 20억 원 이하의 정수로 입력하세요.';

type RefundWrite =
  | { ok: true; refundedOn: Date; amount: number }
  | { ok: false; fieldErrors: ReceivableRefundFieldErrors };

function readRefundWrite(submission: ReceivableRefundSubmission): RefundWrite {
  const fieldErrors: ReceivableRefundFieldErrors = {};
  if (submission.refundedOn.trim().length < 1) {
    fieldErrors.refundedOn = DATE_REQUIRED_MESSAGE;
  } else if (parseContactDate(submission.refundedOn) === null) {
    fieldErrors.refundedOn = DATE_INVALID_MESSAGE;
  }
  if (submission.amount.trim().length < 1) {
    fieldErrors.amount = AMOUNT_REQUIRED_MESSAGE;
  } else if (!/^\d+$/.test(submission.amount)) {
    fieldErrors.amount = AMOUNT_INVALID_MESSAGE;
  } else {
    const amount = Number(submission.amount);
    if (!Number.isSafeInteger(amount) || amount > MAX_RETAIN_AMOUNT) {
      fieldErrors.amount = AMOUNT_INVALID_MESSAGE;
    }
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }
  const refundedOn = parseContactDate(submission.refundedOn);
  if (refundedOn === null) {
    return { ok: false, fieldErrors: { refundedOn: DATE_INVALID_MESSAGE } };
  }
  return { ok: true, refundedOn, amount: Number(submission.amount) };
}

export async function completeReceivableRefund(
  request: Request,
  customerId: string,
  submission: ReceivableRefundSubmission,
): Promise<{ result: ReceivableRefundResult; headers: Headers }> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }

  const draft = readRefundWrite(submission);
  if (!draft.ok) {
    return { result: { status: 'invalid', fieldErrors: draft.fieldErrors }, headers };
  }

  try {
    const customer = await readAccessibleCustomer(actor, customerId);
    if (!customer) {
      return { result: { status: 'not-found' }, headers };
    }
    if (!isCancelledStatus(customer.status.code)) {
      return { result: { status: 'unavailable' }, headers };
    }
    const customerCase = await prisma.customerCase.findUnique({
      where: { customerId: customer.id },
      select: { id: true, cancelledOn: true, expectedRefundAmount: true },
    });
    if (customerCase === null) {
      return { result: { status: 'unavailable' }, headers };
    }
    if (customerCase.cancelledOn === null || customerCase.expectedRefundAmount === null) {
      return { result: { status: 'unavailable' }, headers };
    }
    const saved = await prisma.$transaction(async (tx) => {
      await lockCustomerContract(tx, customer.id);
      const current = await tx.customer.findUnique({
        where: { id: customer.id },
        select: { status: { select: { code: true } } },
      });
      if (!current || !isCancelledStatus(current.status.code)) {
        return false;
      }
      const updated = await tx.customerCase.updateMany({
        where: {
          id: customerCase.id,
          cancelledOn: { not: null },
          expectedRefundAmount: { not: null },
        },
        data: {
          refundedAmount: draft.amount,
          refundCompletedOn: draft.refundedOn,
        },
      });
      return updated.count === 1;
    });
    if (!saved) {
      return { result: { status: 'unavailable' }, headers };
    }
    return { result: { status: 'ok', id: customerCase.id }, headers };
  } catch (error) {
    console.error('환불 완료를 저장하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}
