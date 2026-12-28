import { lockCustomerContract } from '~/features/customers/api/customerContractLock.server';
import { parseContactDate } from '~/features/customers/api/customerDates.server';
import {
  readAccessibleCustomer,
  resolveCustomerActor,
} from '~/features/customers/api/customerScope.server';
import {
  MAX_INSTALLMENT_COUNT,
  MAX_RETAIN_AMOUNT,
  isCancelledStatus,
} from '~/features/customers/type';
import { prisma } from '~/lib/db.server';
import { errorCodeLabel, isUniqueConflict } from '~/lib/error.server';
import { isUuid } from '~/lib/uuid.server';

import type {
  ReceivableInstallmentFieldErrors,
  ReceivableInstallmentSubmission,
  ReceivableScheduleAddFieldErrors,
  ReceivableScheduleAddSubmission,
} from '~/features/receivables/type';

export type ReceivableInstallmentResult =
  | { status: 'ok'; id: string }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'invalid'; fieldErrors: ReceivableInstallmentFieldErrors }
  | { status: 'not-found' }
  | { status: 'failed' };

const DATE_REQUIRED_MESSAGE = '예정일을 선택하세요.';
const DATE_INVALID_MESSAGE = '예정일은 올바른 날짜로 입력하세요.';
const AMOUNT_REQUIRED_MESSAGE = '예정액을 입력하세요.';
const AMOUNT_INVALID_MESSAGE = '예정액은 0 이상 20억 원 이하의 정수로 입력하세요.';
const AMOUNT_BELOW_RECEIVED_MESSAGE = '예정액은 이미 받은 금액보다 작을 수 없습니다.';

function readScheduledAmount(value: string): number | null {
  if (!/^\d+$/.test(value)) {
    return null;
  }
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount > MAX_RETAIN_AMOUNT) {
    return null;
  }
  return amount;
}

export async function updateReceivableInstallment(
  request: Request,
  customerId: string,
  installmentId: string,
  submission: ReceivableInstallmentSubmission,
): Promise<{ result: ReceivableInstallmentResult; headers: Headers }> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }

  const fieldErrors: ReceivableInstallmentFieldErrors = {};
  const promisedOn = parseContactDate(submission.promisedOn);
  if (submission.promisedOn.trim().length < 1) {
    fieldErrors.promisedOn = DATE_REQUIRED_MESSAGE;
  } else if (promisedOn === null) {
    fieldErrors.promisedOn = DATE_INVALID_MESSAGE;
  }
  const scheduledAmount = readScheduledAmount(submission.scheduledAmount.trim());
  if (submission.scheduledAmount.trim().length < 1) {
    fieldErrors.scheduledAmount = AMOUNT_REQUIRED_MESSAGE;
  } else if (scheduledAmount === null) {
    fieldErrors.scheduledAmount = AMOUNT_INVALID_MESSAGE;
  }
  if (!isUuid(installmentId)) {
    return { result: { status: 'not-found' }, headers };
  }
  if (Object.keys(fieldErrors).length > 0 || promisedOn === null || scheduledAmount === null) {
    return { result: { status: 'invalid', fieldErrors }, headers };
  }

  try {
    const customer = await readAccessibleCustomer(actor, customerId);
    if (!customer) {
      return { result: { status: 'not-found' }, headers };
    }
    const saved = await prisma.$transaction(async (tx) => {
      await lockCustomerContract(tx, customer.id);
      const installment = await tx.customerInstallment.findFirst({
        where: { id: installmentId, closedOn: null, customerCase: { customerId: customer.id } },
        select: {
          id: true,
          kind: true,
          sequence: true,
          receivedAmount: true,
          scheduledAmount: true,
          customerCaseId: true,
        },
      });
      if (!installment) {
        return { status: 'not-found' } as const;
      }
      if (installment.kind === 'ADJUSTMENT' && scheduledAmount !== installment.scheduledAmount) {
        return { status: 'adjustment-approval' } as const;
      }
      if (scheduledAmount < installment.receivedAmount) {
        return { status: 'below-received' } as const;
      }
      const updated = await tx.customerInstallment.updateMany({
        where: { id: installment.id, closedOn: null, receivedAmount: { lte: scheduledAmount } },
        data: { promisedOn, scheduledAmount },
      });
      if (updated.count !== 1) {
        return { status: 'below-received' } as const;
      }
      if (installment.kind === 'DEPOSIT') {
        await tx.customerCase.update({
          where: { id: installment.customerCaseId },
          data: { deposit: scheduledAmount },
        });
      }
      if (installment.kind === 'INSTALLMENT' && installment.sequence === 1) {
        await tx.customerCase.update({
          where: { id: installment.customerCaseId },
          data: { firstPaymentOn: promisedOn },
        });
      }
      if (installment.kind === 'ADJUSTMENT') {
        await tx.customerCase.update({
          where: { id: installment.customerCaseId },
          data: { adjustedRetainerFee: scheduledAmount, adjustmentPaidOn: promisedOn },
        });
      }
      return { status: 'ok', id: installment.id } as const;
    });
    if (saved.status === 'adjustment-approval') {
      return {
        result: {
          status: 'invalid',
          fieldErrors: {
            scheduledAmount: '조정 수임료 금액은 고객 상세에서 총수임료 변경 승인을 요청하세요.',
          },
        },
        headers,
      };
    }
    if (saved.status === 'below-received') {
      return {
        result: {
          status: 'invalid',
          fieldErrors: { scheduledAmount: AMOUNT_BELOW_RECEIVED_MESSAGE },
        },
        headers,
      };
    }
    if (saved.status === 'not-found') {
      return { result: { status: 'not-found' }, headers };
    }
    return { result: saved, headers };
  } catch (error) {
    console.error('분납 일정을 변경하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}

export type ReceivableScheduleAddResult =
  | { status: 'ok'; id: string }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'invalid'; fieldErrors: ReceivableScheduleAddFieldErrors }
  | { status: 'cancelled' }
  | { status: 'not-found' }
  | { status: 'failed' };

const KIND_REQUIRED_MESSAGE = '구분을 선택하세요.';
const DEPOSIT_EXISTS_MESSAGE = '계약금은 이미 추가되어 있습니다.';
const INSTALLMENT_LIMIT_MESSAGE = '분납 회차는 120회까지 추가할 수 있습니다.';

function readScheduleKind(value: string): 'DEPOSIT' | 'INSTALLMENT' | null {
  if (value === 'DEPOSIT' || value === 'INSTALLMENT') {
    return value;
  }
  return null;
}

export async function createReceivableInstallment(
  request: Request,
  customerId: string,
  submission: ReceivableScheduleAddSubmission,
): Promise<{ result: ReceivableScheduleAddResult; headers: Headers }> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }

  const fieldErrors: ReceivableScheduleAddFieldErrors = {};
  const kind = readScheduleKind(submission.kind);
  if (kind === null) {
    fieldErrors.kind = KIND_REQUIRED_MESSAGE;
  }
  const promisedOn = parseContactDate(submission.promisedOn);
  if (submission.promisedOn.trim().length < 1) {
    fieldErrors.promisedOn = DATE_REQUIRED_MESSAGE;
  } else if (promisedOn === null) {
    fieldErrors.promisedOn = DATE_INVALID_MESSAGE;
  }
  const scheduledAmount = readScheduledAmount(submission.scheduledAmount.trim());
  if (submission.scheduledAmount.trim().length < 1) {
    fieldErrors.scheduledAmount = AMOUNT_REQUIRED_MESSAGE;
  } else if (scheduledAmount === null) {
    fieldErrors.scheduledAmount = AMOUNT_INVALID_MESSAGE;
  }
  if (
    Object.keys(fieldErrors).length > 0 ||
    kind === null ||
    promisedOn === null ||
    scheduledAmount === null
  ) {
    return { result: { status: 'invalid', fieldErrors }, headers };
  }

  try {
    const customer = await readAccessibleCustomer(actor, customerId);
    if (!customer) {
      return { result: { status: 'not-found' }, headers };
    }
    if (isCancelledStatus(customer.status.code)) {
      return { result: { status: 'cancelled' }, headers };
    }
    const saved = await prisma.$transaction(async (tx) => {
      await lockCustomerContract(tx, customer.id);
      const customerCase = await tx.customerCase.findUnique({
        where: { customerId: customer.id },
        select: { id: true, cancelledOn: true },
      });
      if (!customerCase) {
        return { status: 'not-found' } as const;
      }
      if (customerCase.cancelledOn !== null) {
        return { status: 'cancelled' } as const;
      }
      const existing = await tx.customerInstallment.findMany({
        where: { customerCaseId: customerCase.id, closedOn: null },
        select: { kind: true, sequence: true },
      });
      if (kind === 'DEPOSIT') {
        if (existing.some((row) => row.kind === 'DEPOSIT')) {
          return { status: 'duplicate-deposit' } as const;
        }
        const created = await tx.customerInstallment.create({
          data: {
            customerCaseId: customerCase.id,
            kind: 'DEPOSIT',
            sequence: 0,
            promisedOn,
            scheduledAmount,
          },
          select: { id: true },
        });
        await tx.customerCase.update({
          where: { id: customerCase.id },
          data: { deposit: scheduledAmount },
        });
        return { status: 'ok', id: created.id } as const;
      }
      const sequences = existing
        .filter((row) => row.kind === 'INSTALLMENT')
        .map((row) => row.sequence);
      let sequence = sequences.length === 0 ? 1 : Math.max(...sequences) + 1;
      if (sequence > MAX_INSTALLMENT_COUNT) {
        const used = new Set(existing.map((row) => row.sequence));
        sequence = 1;
        while (used.has(sequence)) {
          sequence += 1;
        }
      }
      if (sequence > MAX_INSTALLMENT_COUNT) {
        return { status: 'limit' } as const;
      }
      const created = await tx.customerInstallment.create({
        data: {
          customerCaseId: customerCase.id,
          kind: 'INSTALLMENT',
          sequence,
          promisedOn,
          scheduledAmount,
        },
        select: { id: true },
      });
      await tx.customerCase.update({
        where: { id: customerCase.id },
        data: {
          installmentCount: sequences.length + 1,
          ...(sequence === 1 ? { firstPaymentOn: promisedOn } : {}),
        },
      });
      return { status: 'ok', id: created.id } as const;
    });
    if (saved.status === 'duplicate-deposit') {
      return {
        result: { status: 'invalid', fieldErrors: { kind: DEPOSIT_EXISTS_MESSAGE } },
        headers,
      };
    }
    if (saved.status === 'limit') {
      return {
        result: { status: 'invalid', fieldErrors: { kind: INSTALLMENT_LIMIT_MESSAGE } },
        headers,
      };
    }
    if (saved.status === 'not-found') {
      return { result: { status: 'not-found' }, headers };
    }
    return { result: saved, headers };
  } catch (error) {
    if (isUniqueConflict(error)) {
      return { result: { status: 'failed' }, headers };
    }
    console.error('분납 일정을 추가하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}

export type ReceivableInstallmentDeleteResult =
  | { status: 'ok'; id: string }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'paid' }
  | { status: 'not-found' }
  | { status: 'failed' };

export async function deleteReceivableInstallment(
  request: Request,
  customerId: string,
  installmentId: string,
): Promise<{ result: ReceivableInstallmentDeleteResult; headers: Headers }> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }
  if (!isUuid(installmentId)) {
    return { result: { status: 'not-found' }, headers };
  }

  try {
    const customer = await readAccessibleCustomer(actor, customerId);
    if (!customer) {
      return { result: { status: 'not-found' }, headers };
    }
    const saved = await prisma.$transaction(async (tx) => {
      await lockCustomerContract(tx, customer.id);
      const installment = await tx.customerInstallment.findFirst({
        where: { id: installmentId, closedOn: null, customerCase: { customerId: customer.id } },
        select: {
          id: true,
          kind: true,
          receivedAmount: true,
          customerCaseId: true,
          payments: { select: { id: true }, take: 1 },
        },
      });
      if (!installment) {
        return { status: 'not-found' } as const;
      }
      if (installment.receivedAmount > 0 || installment.payments.length > 0) {
        return { status: 'paid' } as const;
      }
      const removed = await tx.customerInstallment.deleteMany({
        where: { id: installment.id, closedOn: null, receivedAmount: 0, payments: { none: {} } },
      });
      if (removed.count !== 1) {
        return { status: 'paid' } as const;
      }
      if (installment.kind === 'DEPOSIT') {
        await tx.customerCase.update({
          where: { id: installment.customerCaseId },
          data: { deposit: 0 },
        });
      }
      if (installment.kind === 'INSTALLMENT') {
        const remaining = await tx.customerInstallment.findMany({
          where: {
            customerCaseId: installment.customerCaseId,
            kind: 'INSTALLMENT',
            closedOn: null,
          },
          orderBy: { sequence: 'asc' },
          select: { promisedOn: true },
        });
        const customerCase = await tx.customerCase.findUnique({
          where: { id: installment.customerCaseId },
          select: { contractedOn: true },
        });
        if (!customerCase) {
          return { status: 'not-found' } as const;
        }
        await tx.customerCase.update({
          where: { id: installment.customerCaseId },
          data: {
            installmentCount: remaining.length,
            firstPaymentOn: remaining[0]?.promisedOn ?? customerCase.contractedOn,
          },
        });
      }
      if (installment.kind === 'ADJUSTMENT') {
        await tx.customerCase.update({
          where: { id: installment.customerCaseId },
          data: { adjustedRetainerFee: null, adjustmentPaidOn: null },
        });
      }
      return { status: 'ok', id: installment.id } as const;
    });
    return { result: saved, headers };
  } catch (error) {
    console.error('분납 일정을 삭제하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}
