import {
  ContractError,
  contractFinance,
  createFeeRequest,
  lockContract,
} from '~/features/contracts/api/contractCore.server';
import { formatContactDate, parseContactDate } from '~/features/customers/api/customerDates.server';
import {
  readAccessibleCustomer,
  resolveCustomerActor,
} from '~/features/customers/api/customerScope.server';
import { MAX_RETAIN_AMOUNT, isCancelledStatus } from '~/features/customers/type';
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
      const current = await lockContract(tx, customer.id);
      const latest = await tx.customer.findUnique({
        where: { id: customer.id },
        select: { status: { select: { code: true } } },
      });
      if (current.cancelledOn === null || !latest || !isCancelledStatus(latest.status.code)) {
        return { status: 'unavailable' } as const;
      }
      const finance = contractFinance(current);
      const total = Math.max(finance.netReceived, 0) + draft.adjustedRetainerFee;
      const reason = typeof submission.reason === 'string' ? submission.reason.trim() : '';
      const id = await createFeeRequest(tx, {
        customerId: customer.id,
        userId: actor.userId,
        amount: total,
        reason,
        source: 'ADJUSTMENT',
        schedule:
          draft.adjustedRetainerFee > 0
            ? [{ promisedOn: formatContactDate(draft.paidOn), amount: draft.adjustedRetainerFee }]
            : [],
      });
      return { status: 'ok', id } as const;
    });
    if (saved.status === 'unavailable') {
      return { result: saved, headers };
    }
    return { result: saved, headers };
  } catch (error) {
    if (error instanceof ContractError) {
      return {
        result: {
          status: 'invalid',
          fieldErrors: { adjustedRetainerFee: error.message },
        },
        headers,
      };
    }
    console.error('조정 수임료를 저장하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}
