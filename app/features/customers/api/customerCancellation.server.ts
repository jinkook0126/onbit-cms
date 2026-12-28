import { CANCELLED_STATUS_CODE } from '~/features/catalog/defaults';
import {
  closeUnpaidInstallments,
  ContractError,
  createFeeRequest,
  writeContractAudit,
} from '~/features/contracts/api/contractCore.server';
import {
  findCompanyStatusByCode,
  toOptionRef,
} from '~/features/customers/api/customerCatalog.server';
import { syncLatestNextContact } from '~/features/customers/api/customerConsultations.server';
import { lockCustomerContract } from '~/features/customers/api/customerContractLock.server';
import { parseContactDate } from '~/features/customers/api/customerDates.server';
import {
  readAccessibleCustomer,
  resolveCustomerActor,
} from '~/features/customers/api/customerScope.server';
import {
  MAX_CANCEL_REASON_LENGTH,
  MAX_CONSULTATION_CONTENT_LENGTH,
  MAX_RETAIN_AMOUNT,
} from '~/features/customers/type';
import { prisma } from '~/lib/db.server';
import { errorCodeLabel } from '~/lib/error.server';
import { formatWon } from '~/lib/money';

import type { CatalogOptionRef } from '~/features/catalog/type';
import type {
  ContractCancellationFieldErrors,
  ContractCancellationSubmission,
} from '~/features/customers/type';

export type ContractCancellationResult =
  | { status: 'ok'; customerStatus: CatalogOptionRef }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'unavailable' }
  | { status: 'not-found' }
  | { status: 'invalid'; fieldErrors: ContractCancellationFieldErrors }
  | { status: 'failed' };

const DATE_REQUIRED_MESSAGE = '취소일을 선택하세요.';
const DATE_INVALID_MESSAGE = '취소일은 올바른 날짜로 입력하세요.';
const REASON_REQUIRED_MESSAGE = '취소 사유를 입력하세요.';
const REASON_TOO_LONG_MESSAGE = `취소 사유는 ${MAX_CANCEL_REASON_LENGTH}자 이하로 입력하세요.`;
const AMOUNT_REQUIRED_MESSAGE = '환불 예정액을 입력하세요.';
const AMOUNT_INVALID_MESSAGE = '환불 예정액은 0 이상 20억 원 이하의 정수로 입력하세요.';

type CancellationWrite =
  | { ok: true; cancelledOn: Date; reason: string; expectedRefundAmount: number }
  | { ok: false; fieldErrors: ContractCancellationFieldErrors };

function readCancellationWrite(submission: ContractCancellationSubmission): CancellationWrite {
  const fieldErrors: ContractCancellationFieldErrors = {};
  const reason = submission.reason.trim();
  if (submission.cancelledOn.trim().length < 1) {
    fieldErrors.cancelledOn = DATE_REQUIRED_MESSAGE;
  } else if (parseContactDate(submission.cancelledOn) === null) {
    fieldErrors.cancelledOn = DATE_INVALID_MESSAGE;
  }
  if (reason.length < 1) {
    fieldErrors.reason = REASON_REQUIRED_MESSAGE;
  } else if (reason.length > MAX_CANCEL_REASON_LENGTH) {
    fieldErrors.reason = REASON_TOO_LONG_MESSAGE;
  }
  if (submission.expectedRefundAmount.trim().length < 1) {
    fieldErrors.expectedRefundAmount = AMOUNT_REQUIRED_MESSAGE;
  } else if (!/^\d+$/.test(submission.expectedRefundAmount)) {
    fieldErrors.expectedRefundAmount = AMOUNT_INVALID_MESSAGE;
  } else {
    const amount = Number(submission.expectedRefundAmount);
    if (!Number.isSafeInteger(amount) || amount > MAX_RETAIN_AMOUNT) {
      fieldErrors.expectedRefundAmount = AMOUNT_INVALID_MESSAGE;
    } else {
      const content = `계약취소 · 환불예정 ${formatWon(amount)} · ${reason}`;
      if (content.length > MAX_CONSULTATION_CONTENT_LENGTH) {
        fieldErrors.reason = REASON_TOO_LONG_MESSAGE;
      }
    }
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }
  const cancelledOn = parseContactDate(submission.cancelledOn);
  if (cancelledOn === null) {
    return { ok: false, fieldErrors: { cancelledOn: DATE_INVALID_MESSAGE } };
  }
  return {
    ok: true,
    cancelledOn,
    reason,
    expectedRefundAmount: Number(submission.expectedRefundAmount),
  };
}

export async function cancelCustomerContract(
  request: Request,
  customerId: string,
  submission: ContractCancellationSubmission,
): Promise<{ result: ContractCancellationResult; headers: Headers }> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }

  const draft = readCancellationWrite(submission);
  if (!draft.ok) {
    return { result: { status: 'invalid', fieldErrors: draft.fieldErrors }, headers };
  }

  try {
    const customer = await readAccessibleCustomer(actor, customerId);
    if (!customer) {
      return { result: { status: 'not-found' }, headers };
    }
    const cancelledStatus = await findCompanyStatusByCode(actor.companyId, CANCELLED_STATUS_CODE);
    if (!cancelledStatus) {
      console.error('회사의 계약취소 상담 상태를 찾지 못했습니다.');
      return { result: { status: 'failed' }, headers };
    }

    const outcome = await prisma.$transaction(async (tx) => {
      await lockCustomerContract(tx, customer.id);
      const customerCase = await tx.customerCase.findUnique({
        where: { customerId: customer.id },
        select: { id: true, cancelledOn: true },
      });
      if (customerCase === null) {
        return { status: 'unavailable' } as const;
      }
      if (customerCase.cancelledOn !== null) {
        return { status: 'unavailable' } as const;
      }
      const updated = await tx.customer.updateMany({
        where: { id: customer.id, statusId: customer.status.id },
        data: { statusId: cancelledStatus.id },
      });
      if (updated.count !== 1) {
        return { status: 'unavailable' } as const;
      }
      const current = await tx.customerCase.findUniqueOrThrow({
        where: { id: customerCase.id },
        select: { retainerFee: true },
      });
      let requestedFee: number | null = null;
      if (submission.retainerFee !== undefined && submission.retainerFee !== null) {
        const value = submission.retainerFee;
        let parsed = Number.NaN;
        if (typeof value === 'number') {
          parsed = value;
        } else if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
          parsed = Number(value.trim());
        }
        if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_RETAIN_AMOUNT) {
          throw new ContractError('변경할 총수임료는 0 이상 20억 원 이하의 정수로 입력하세요.');
        }
        if (parsed !== current.retainerFee) {
          requestedFee = parsed;
        }
      }
      await tx.customerCase.update({
        where: { id: customerCase.id },
        data: {
          cancelledOn: draft.cancelledOn,
          cancelReason: draft.reason,
          expectedRefundAmount: draft.expectedRefundAmount,
          refundVoidedAt: null,
          refundDismissedAt: null,
        },
      });
      const closedAmount = await closeUnpaidInstallments(
        tx,
        customerCase.id,
        draft.cancelledOn,
        '계약취소',
      );
      await writeContractAudit(tx, {
        customerCaseId: customerCase.id,
        action: 'CANCEL',
        targetType: 'CONTRACT',
        targetId: customerCase.id,
        requestedById: actor.userId,
        processedById: actor.userId,
        beforeAmount: current.retainerFee,
        afterAmount: current.retainerFee,
        afterOn: draft.cancelledOn,
        reason: draft.reason,
        result: 'COMPLETED',
        details: {
          closedAmount,
          expectedRefundAmount: draft.expectedRefundAmount,
        },
      });
      if (requestedFee !== null) {
        await createFeeRequest(tx, {
          customerId: customer.id,
          userId: actor.userId,
          amount: requestedFee,
          reason:
            typeof submission.retainerChangeReason === 'string'
              ? submission.retainerChangeReason
              : '',
          source: 'CANCELLATION',
        });
      }
      await tx.consultation.create({
        data: {
          customerId: customer.id,
          content: `계약취소 · 환불예정 ${formatWon(draft.expectedRefundAmount)} · ${draft.reason}`,
          nextContactOn: null,
          actorId: actor.userId,
        },
      });
      await syncLatestNextContact(tx, customer.id);
      return { status: 'ok' } as const;
    });
    if (outcome.status !== 'ok') {
      return { result: outcome, headers };
    }
    return {
      result: { status: 'ok', customerStatus: toOptionRef(cancelledStatus) },
      headers,
    };
  } catch (error) {
    if (error instanceof ContractError) {
      return {
        result: { status: 'invalid', fieldErrors: { retainerFee: error.message } },
        headers,
      };
    }
    console.error('계약을 취소하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}
