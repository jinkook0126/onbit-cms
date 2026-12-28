import { calculateContractBalance, isRecord } from '~/features/contracts/type';
import { lockCustomerContract } from '~/features/customers/api/customerContractLock.server';
import {
  formatContactDate,
  parseContactDate,
  seoulToday,
} from '~/features/customers/api/customerDates.server';
import { MAX_INSTALLMENT_COUNT, MAX_RETAIN_AMOUNT } from '~/features/customers/type';

import type { ContractScheduleItem, RetainerChangeSource } from '~/features/contracts/type';
import type { Prisma } from '../../../../generated/prisma/client';

export type Tx = Prisma.TransactionClient;

export class ContractError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ContractError';
    this.status = status;
  }
}

export function dateOrNull(value: Date | null): string | null {
  return value === null ? null : formatContactDate(value);
}

export function requireDate(value: unknown, label: string): Date {
  const date = typeof value === 'string' ? parseContactDate(value) : null;
  if (date === null) {
    throw new ContractError(`${label}을(를) 올바른 날짜로 입력하세요.`);
  }
  return date;
}

export function todayDate(): Date {
  return requireDate(seoulToday(), '오늘 날짜');
}

export function requireAmount(value: unknown, label: string, minimum = 0): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > MAX_RETAIN_AMOUNT
  ) {
    throw new ContractError(`${label}은(는) ${minimum} 이상 20억 원 이하의 정수로 입력하세요.`);
  }
  return value;
}

export function requireReason(value: unknown, label = '사유'): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ContractError(`${label}를 입력하세요.`);
  }
  const reason = value.trim();
  if (reason.length > 500) {
    throw new ContractError(`${label}는 500자 이하로 입력하세요.`);
  }
  return reason;
}

export function parseSchedule(value: unknown): ContractScheduleItem[] {
  if (!Array.isArray(value)) {
    throw new ContractError('새 분납 일정을 입력하세요.');
  }
  if (value.length > MAX_INSTALLMENT_COUNT) {
    throw new ContractError(`분납 회차는 ${MAX_INSTALLMENT_COUNT}회까지 등록할 수 있습니다.`);
  }
  return value.map((item: unknown) => {
    if (!isRecord(item)) {
      throw new ContractError('분납 일정을 확인하세요.');
    }
    const date = requireDate(item.promisedOn, '분납 예정일');
    return {
      promisedOn: formatContactDate(date),
      amount: requireAmount(item.amount, '분납 금액', 1),
    };
  });
}

export function assertSchedule(schedule: ContractScheduleItem[], balance: number): void {
  const sum = schedule.reduce((total, item) => total + item.amount, 0);
  if (sum !== balance) {
    throw new ContractError(
      `분납 금액의 합계(${sum.toLocaleString('ko-KR')}원)가 잔액(${balance.toLocaleString('ko-KR')}원)과 일치해야 합니다.`,
    );
  }
}

const contractInclude = {
  customer: { select: { id: true, name: true, companyId: true } },
  installments: {
    orderBy: { sequence: 'asc' },
    include: {
      payments: {
        include: {
          refunds: { include: { actor: { select: { name: true } } } },
          actor: { select: { name: true } },
        },
      },
    },
  },
  cancellationHistory: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.CustomerCaseInclude;

export async function loadContract(
  db: Tx,
  customerId: string,
): Promise<Prisma.CustomerCaseGetPayload<{ include: typeof contractInclude }>> {
  const contract = await db.customerCase.findUnique({
    where: { customerId },
    include: contractInclude,
  });
  if (!contract) {
    throw new ContractError('계약 정보를 찾을 수 없습니다.', 404);
  }
  return contract;
}

export type ContractData = Awaited<ReturnType<typeof loadContract>>;

export function contractRefundAmount(row: {
  refundedAmount: number | null;
  refundCompletedOn: Date | null;
  refundVoidedAt: Date | null;
}): number {
  if (row.refundCompletedOn === null || row.refundVoidedAt !== null) {
    return 0;
  }
  return row.refundedAmount ?? 0;
}

export type ContractFinance = {
  receivedAmount: number;
  refundedAmount: number;
  netReceived: number;
  balance: number;
  settlementAmount: number;
};

export function contractFinance(contract: ContractData): ContractFinance {
  let receivedAmount = 0;
  let refundedAmount = 0;
  for (const installment of contract.installments) {
    for (const payment of installment.payments) {
      if (payment.voidedAt === null) {
        receivedAmount += payment.amount;
      }
      for (const refund of payment.refunds) {
        if (refund.voidedAt === null) {
          refundedAmount += refund.amount;
        }
      }
    }
  }
  refundedAmount += contractRefundAmount(contract);
  for (const history of contract.cancellationHistory) {
    refundedAmount += contractRefundAmount(history);
  }
  const netReceived = receivedAmount - refundedAmount;
  return {
    receivedAmount,
    refundedAmount,
    netReceived,
    balance: calculateContractBalance(contract.retainerFee, netReceived),
    settlementAmount: Math.max(netReceived - contract.retainerFee, 0),
  };
}

export function isPendingRefund(row: {
  expectedRefundAmount: number | null;
  refundCompletedOn: Date | null;
  refundDismissedAt: Date | null;
}): boolean {
  return (
    (row.expectedRefundAmount ?? 0) > 0 &&
    row.refundCompletedOn === null &&
    row.refundDismissedAt === null
  );
}

export async function lockContract(tx: Tx, customerId: string): Promise<ContractData> {
  await lockCustomerContract(tx, customerId);
  await tx.$queryRaw`
    SELECT id FROM customer_cases WHERE customer_id = ${customerId}::uuid FOR NO KEY UPDATE
  `;
  return loadContract(tx, customerId);
}

export type AuditInput = {
  customerCaseId: string;
  action: string;
  targetType?: string;
  targetId?: string;
  requestId?: string;
  requestedById: string;
  processedById?: string | null;
  beforeAmount?: number | null;
  afterAmount?: number | null;
  beforeOn?: Date | null;
  afterOn?: Date | null;
  reason: string;
  result: string;
  details?: Prisma.InputJsonValue;
};

export async function writeContractAudit(tx: Tx, input: AuditInput): Promise<string> {
  const audit = await tx.contractAudit.create({ data: input, select: { id: true } });
  return audit.id;
}

/** 미납 일정을 삭제하지 않고 종료 이력으로 옮긴다. */
export async function closeUnpaidInstallments(
  tx: Tx,
  customerCaseId: string,
  closedOn: Date,
  reason: string,
): Promise<number> {
  const installments = await tx.customerInstallment.findMany({
    where: { customerCaseId },
    orderBy: { sequence: 'asc' },
  });
  let next = Math.min(0, ...installments.map((row) => row.sequence)) - 1;
  let closed = 0;
  for (const row of installments) {
    if (row.closedOn !== null) {
      continue;
    }
    const remaining = row.scheduledAmount - row.receivedAmount;
    if (remaining <= 0) {
      continue;
    }
    await tx.customerInstallment.update({
      where: { id: row.id },
      data: {
        closedOn,
        closedReason: reason,
        closedAmount: remaining,
        originalSequence: row.sequence,
        sequence: next,
      },
    });
    next -= 1;
    closed += remaining;
  }
  return closed;
}

export async function createContractSchedule(
  tx: Tx,
  customerCaseId: string,
  schedule: ContractScheduleItem[],
): Promise<void> {
  if (schedule.length === 0) {
    await tx.customerCase.update({
      where: { id: customerCaseId },
      data: { installmentCount: 0 },
    });
    return;
  }
  const active = await tx.customerInstallment.findMany({
    where: { customerCaseId, closedOn: null },
    select: { sequence: true },
  });
  const used = new Set(active.map((row) => row.sequence));
  const data: Prisma.CustomerInstallmentCreateManyInput[] = [];
  for (const item of schedule) {
    let sequence = 1;
    while (used.has(sequence)) {
      sequence += 1;
    }
    if (sequence > MAX_INSTALLMENT_COUNT) {
      // 완납된 기존 회차가 번호를 차지하면 해당 회차를 이력으로 옮길 수 있도록 오류를 반환한다.
      throw new ContractError(
        `기존 완납 회차를 포함해 분납 회차가 ${MAX_INSTALLMENT_COUNT}회를 넘습니다. 분납 회수를 줄이세요.`,
      );
    }
    used.add(sequence);
    data.push({
      customerCaseId,
      kind: 'INSTALLMENT',
      sequence,
      promisedOn: requireDate(item.promisedOn, '분납 예정일'),
      scheduledAmount: item.amount,
    });
  }
  await tx.customerInstallment.createMany({ data });
  const first = schedule[0];
  await tx.customerCase.update({
    where: { id: customerCaseId },
    data: {
      installmentCount: schedule.length,
      firstPaymentOn: requireDate(first.promisedOn, '분납 예정일'),
    },
  });
}

export async function replaceUnpaidSchedule(
  tx: Tx,
  customerCaseId: string,
  schedule: ContractScheduleItem[],
  closedOn: Date,
  reason: string,
): Promise<void> {
  await closeUnpaidInstallments(tx, customerCaseId, closedOn, reason);
  // 새 회차가 1회차부터 시작하도록, 완납된 일반 회차도 이력으로 보존한다.
  const paidRegular = await tx.customerInstallment.findMany({
    where: { customerCaseId, closedOn: null, kind: 'INSTALLMENT' },
    orderBy: { sequence: 'asc' },
  });
  if (paidRegular.length > 0) {
    const min = await tx.customerInstallment.aggregate({
      where: { customerCaseId },
      _min: { sequence: true },
    });
    let next = Math.min(0, min._min.sequence ?? 0) - 1;
    for (const row of paidRegular) {
      await tx.customerInstallment.update({
        where: { id: row.id },
        data: {
          closedOn,
          closedReason: reason,
          closedAmount: 0,
          originalSequence: row.sequence,
          sequence: next,
        },
      });
      next -= 1;
    }
  }
  await createContractSchedule(tx, customerCaseId, schedule);
}

export type FeeRequestPayload = {
  schedule?: ContractScheduleItem[];
  restoredOn?: string;
  adjustment?: boolean;
  cancelledOn?: string | null;
};

export function readFeePayload(value: unknown): FeeRequestPayload {
  if (!isRecord(value)) {
    return {};
  }
  const payload: FeeRequestPayload = {};
  if (Array.isArray(value.schedule)) {
    payload.schedule = parseSchedule(value.schedule);
  }
  if (typeof value.restoredOn === 'string') {
    payload.restoredOn = value.restoredOn;
  }
  if (value.adjustment === true) {
    payload.adjustment = true;
  }
  if (typeof value.cancelledOn === 'string' || value.cancelledOn === null) {
    payload.cancelledOn = value.cancelledOn;
  }
  return payload;
}

export async function createFeeRequest(
  tx: Tx,
  input: {
    customerId: string;
    userId: string;
    amount: number;
    reason: string;
    source: RetainerChangeSource;
    schedule?: ContractScheduleItem[];
    restoredOn?: string;
  },
): Promise<string> {
  const contract = await loadContract(tx, input.customerId);
  const amount = requireAmount(input.amount, '변경할 총수임료');
  const reason = requireReason(input.reason, '변경 사유');
  if (amount === contract.retainerFee && input.source !== 'ADJUSTMENT') {
    throw new ContractError('현재 총수임료와 다른 금액을 입력하세요.');
  }
  const pending = await tx.retainerChangeRequest.findFirst({
    where: { customerCaseId: contract.id, status: 'PENDING' },
    select: { id: true },
  });
  if (pending) {
    throw new ContractError('이미 승인 대기 중인 총수임료 변경 요청이 있습니다.', 409);
  }
  const finance = contractFinance(contract);
  const requestedBalance = calculateContractBalance(amount, finance.netReceived);
  if (input.schedule) {
    assertSchedule(input.schedule, requestedBalance);
  }
  const payload: Prisma.InputJsonObject = {
    cancelledOn: dateOrNull(contract.cancelledOn),
    ...(input.schedule
      ? {
          schedule: input.schedule.map((item) => ({
            promisedOn: item.promisedOn,
            amount: item.amount,
          })),
        }
      : {}),
    ...(input.restoredOn ? { restoredOn: input.restoredOn } : {}),
    ...(input.source === 'ADJUSTMENT' ? { adjustment: true } : {}),
  };
  const created = await tx.retainerChangeRequest.create({
    data: {
      customerCaseId: contract.id,
      source: input.source,
      previousAmount: contract.retainerFee,
      requestedAmount: amount,
      previousBalance: finance.balance,
      requestedBalance,
      reason,
      payload,
      requestedById: input.userId,
    },
  });
  await writeContractAudit(tx, {
    customerCaseId: contract.id,
    action: 'FEE_CHANGE',
    targetType: 'RETAINER',
    targetId: created.id,
    requestId: created.id,
    requestedById: input.userId,
    beforeAmount: contract.retainerFee,
    afterAmount: amount,
    reason,
    result: 'PENDING',
  });
  return created.id;
}

/** 거래 정정이나 환불로 바뀐 잔액을 현재 분납 일정에 반영한다. */
export function activeRemaining(contract: ContractData): number {
  return contract.installments.reduce((sum, row) => {
    if (row.closedOn !== null) {
      return sum;
    }
    return sum + Math.max(row.scheduledAmount - row.receivedAmount, 0);
  }, 0);
}

export async function reconcileContractSchedule(
  tx: Tx,
  before: ContractData,
  customerId: string,
): Promise<void> {
  const after = await loadContract(tx, customerId);
  const beforeBalance = contractFinance(before).balance;
  const afterBalance = contractFinance(after).balance;
  if (after.cancelledOn !== null) {
    // 취소된 계약에서는 종료된 미납 일정을 다시 만들지 않는다.
    for (const row of after.installments) {
      if (row.closedOn !== null || row.scheduledAmount <= row.receivedAmount) {
        continue;
      }
      const previous = before.installments.find((item) => item.id === row.id);
      if (previous && previous.scheduledAmount > previous.receivedAmount) {
        continue;
      }
      const min = await tx.customerInstallment.aggregate({
        where: { customerCaseId: after.id },
        _min: { sequence: true },
      });
      await tx.customerInstallment.update({
        where: { id: row.id },
        data: {
          closedOn: todayDate(),
          closedReason: '계약취소',
          closedAmount: row.scheduledAmount - row.receivedAmount,
          originalSequence: row.sequence,
          sequence: Math.min(0, min._min.sequence ?? 0) - 1,
        },
      });
    }
    return;
  }
  if (beforeBalance === afterBalance && activeRemaining(before) === activeRemaining(after)) {
    return;
  }
  let target = Math.max(0, activeRemaining(before) + afterBalance - beforeBalance);
  if (afterBalance === 0) {
    target = 0;
  }
  let difference = target - activeRemaining(after);
  const active = after.installments
    .filter((row) => row.closedOn === null)
    .sort((left, right) => right.sequence - left.sequence);

  if (difference < 0) {
    for (const row of active) {
      if (difference === 0) {
        break;
      }
      const remaining = Math.max(row.scheduledAmount - row.receivedAmount, 0);
      const reduction = Math.min(remaining, -difference);
      if (reduction === 0) {
        continue;
      }
      await tx.customerInstallment.update({
        where: { id: row.id },
        data: { scheduledAmount: row.scheduledAmount - reduction },
      });
      difference += reduction;
    }
    // 금액이 0이 되고 거래가 없는 일정은 이력으로 옮긴다.
    const empty = await tx.customerInstallment.findMany({
      where: { customerCaseId: after.id, closedOn: null, scheduledAmount: 0, receivedAmount: 0 },
    });
    if (empty.length > 0) {
      const min = await tx.customerInstallment.aggregate({
        where: { customerCaseId: after.id },
        _min: { sequence: true },
      });
      let next = Math.min(0, min._min.sequence ?? 0) - 1;
      for (const row of empty) {
        await tx.customerInstallment.update({
          where: { id: row.id },
          data: {
            closedOn: todayDate(),
            closedReason: '거래 변경',
            closedAmount: 0,
            originalSequence: row.sequence,
            sequence: next,
          },
        });
        next -= 1;
      }
    }
    return;
  }

  if (difference > 0) {
    const last = active.find((row) => row.scheduledAmount > row.receivedAmount);
    if (last && last.scheduledAmount + difference <= MAX_RETAIN_AMOUNT) {
      await tx.customerInstallment.update({
        where: { id: last.id },
        data: { scheduledAmount: last.scheduledAmount + difference },
      });
      return;
    }
    const used = new Set(active.map((row) => row.sequence));
    let sequence = 1;
    while (used.has(sequence)) {
      sequence += 1;
    }
    if (sequence > MAX_INSTALLMENT_COUNT) {
      throw new ContractError('분납 회차가 120회여서 변경된 잔액의 일정을 추가할 수 없습니다.');
    }
    await tx.customerInstallment.create({
      data: {
        customerCaseId: after.id,
        kind: 'INSTALLMENT',
        sequence,
        promisedOn: todayDate(),
        scheduledAmount: difference,
      },
    });
  }
}
