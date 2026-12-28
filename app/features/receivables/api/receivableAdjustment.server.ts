import { lockCustomerContract } from '~/features/customers/api/customerContractLock.server';
import { parseContactDate } from '~/features/customers/api/customerDates.server';
import {
  readAccessibleCustomer,
  resolveCustomerActor,
} from '~/features/customers/api/customerScope.server';
import {
  ADJUSTMENT_INSTALLMENT_SEQUENCE,
  MAX_RETAIN_AMOUNT,
  isCancelledStatus,
} from '~/features/customers/type';
import { prisma } from '~/lib/db.server';
import { errorCodeLabel } from '~/lib/error.server';

import type {
  ReceivableAdjustmentFieldErrors,
  ReceivableAdjustmentSubmission,
} from '~/features/receivables/type';

export type ReceivableAdjustmentResult =
  | { status: 'ok'; id: string }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'unavailable' }
  | { status: 'not-found' }
  | { status: 'invalid'; fieldErrors: ReceivableAdjustmentFieldErrors }
  | { status: 'failed' };

const AMOUNT_REQUIRED_MESSAGE = '조정 수임료를 입력하세요.';
const AMOUNT_INVALID_MESSAGE = '조정 수임료는 0 이상 20억 원 이하의 정수로 입력하세요.';
const AMOUNT_BELOW_RECEIVED_MESSAGE = '조정 수임료는 이미 받은 금액보다 작을 수 없습니다.';
const PAID_ON_REQUIRED_MESSAGE = '입금일을 선택하세요.';
const PAID_ON_INVALID_MESSAGE = '입금일은 올바른 날짜로 입력하세요.';

type AdjustmentWrite =
  | { ok: true; adjustedRetainerFee: number; paidOn: Date }
  | { ok: false; fieldErrors: ReceivableAdjustmentFieldErrors };

function readAdjustmentWrite(submission: ReceivableAdjustmentSubmission): AdjustmentWrite {
  const fieldErrors: ReceivableAdjustmentFieldErrors = {};
  if (submission.adjustedRetainerFee.trim().length < 1) {
    fieldErrors.adjustedRetainerFee = AMOUNT_REQUIRED_MESSAGE;
  } else if (!/^\d+$/.test(submission.adjustedRetainerFee)) {
    fieldErrors.adjustedRetainerFee = AMOUNT_INVALID_MESSAGE;
  } else {
    const amount = Number(submission.adjustedRetainerFee);
    if (!Number.isSafeInteger(amount) || amount > MAX_RETAIN_AMOUNT) {
      fieldErrors.adjustedRetainerFee = AMOUNT_INVALID_MESSAGE;
    }
  }
  if (submission.paidOn.trim().length < 1) {
    fieldErrors.paidOn = PAID_ON_REQUIRED_MESSAGE;
  } else if (parseContactDate(submission.paidOn) === null) {
    fieldErrors.paidOn = PAID_ON_INVALID_MESSAGE;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }
  const paidOn = parseContactDate(submission.paidOn);
  if (paidOn === null) {
    return { ok: false, fieldErrors: { paidOn: PAID_ON_INVALID_MESSAGE } };
  }
  return {
    ok: true,
    adjustedRetainerFee: Number(submission.adjustedRetainerFee),
    paidOn,
  };
}

export async function saveReceivableAdjustment(
  request: Request,
  customerId: string,
  submission: ReceivableAdjustmentSubmission,
): Promise<{ result: ReceivableAdjustmentResult; headers: Headers }> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }

  const draft = readAdjustmentWrite(submission);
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
      select: { id: true, cancelledOn: true },
    });
    if (customerCase === null) {
      return { result: { status: 'unavailable' }, headers };
    }
    if (customerCase.cancelledOn === null) {
      return { result: { status: 'unavailable' }, headers };
    }
    const saved = await prisma.$transaction(async (tx) => {
      await lockCustomerContract(tx, customer.id);
      const current = await tx.customerCase.findUnique({
        where: { id: customerCase.id },
        select: {
          cancelledOn: true,
          customer: { select: { status: { select: { code: true } } } },
        },
      });
      if (!current) {
        return { status: 'unavailable' } as const;
      }
      if (current.cancelledOn === null || !isCancelledStatus(current.customer.status.code)) {
        return { status: 'unavailable' } as const;
      }
      const existing = await tx.customerInstallment.findFirst({
        where: { customerCaseId: customerCase.id, kind: 'ADJUSTMENT' },
        select: { id: true, receivedAmount: true },
      });
      if (existing && draft.adjustedRetainerFee < existing.receivedAmount) {
        return { status: 'below-received' } as const;
      }
      if (existing) {
        const updated = await tx.customerInstallment.updateMany({
          where: { id: existing.id, receivedAmount: { lte: draft.adjustedRetainerFee } },
          data: {
            promisedOn: draft.paidOn,
            scheduledAmount: draft.adjustedRetainerFee,
          },
        });
        if (updated.count !== 1) {
          return { status: 'below-received' } as const;
        }
      } else {
        await tx.customerInstallment.create({
          data: {
            customerCaseId: customerCase.id,
            kind: 'ADJUSTMENT',
            sequence: ADJUSTMENT_INSTALLMENT_SEQUENCE,
            promisedOn: draft.paidOn,
            scheduledAmount: draft.adjustedRetainerFee,
          },
        });
      }
      await tx.customerCase.update({
        where: { id: customerCase.id },
        data: {
          adjustedRetainerFee: draft.adjustedRetainerFee,
          adjustmentPaidOn: draft.paidOn,
        },
      });
      return { status: 'ok', id: customerCase.id } as const;
    });
    if (saved.status === 'unavailable') {
      return { result: saved, headers };
    }
    if (saved.status === 'below-received') {
      return {
        result: {
          status: 'invalid',
          fieldErrors: { adjustedRetainerFee: AMOUNT_BELOW_RECEIVED_MESSAGE },
        },
        headers,
      };
    }
    return { result: saved, headers };
  } catch (error) {
    console.error('조정 수임료를 저장하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}
