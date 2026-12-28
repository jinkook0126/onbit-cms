import {
  ContractError,
  contractFinance,
  dateOrNull,
  loadContract,
  reconcileContractSchedule,
  requireAmount,
  requireDate,
  writeContractAudit,
} from '~/features/contracts/api/contractCore.server';
import { isRecord } from '~/features/contracts/type';

import type { ContractData, Tx } from '~/features/contracts/api/contractCore.server';
import type { ContractTransactionType } from '~/features/contracts/type';
import type { ContractAudit } from '../../../../generated/prisma/client';

export type CorrectionInput = {
  transactionType: ContractTransactionType;
  transactionId: string;
  operation: 'CORRECT' | 'VOID';
  amount: number;
  date: string;
  reason: string;
};

type Target = {
  amount: number;
  date: Date;
  installmentId: string | null;
};

export function isTransactionType(value: unknown): value is ContractTransactionType {
  return (
    value === 'PAYMENT' ||
    value === 'PAYMENT_REFUND' ||
    value === 'CONTRACT_REFUND' ||
    value === 'PREVIOUS_CONTRACT_REFUND'
  );
}

function findTarget(contract: ContractData, input: CorrectionInput): Target {
  const missing = new ContractError('정정할 거래 기록을 찾을 수 없습니다.', 404);
  const voided = new ContractError('이미 취소된 거래입니다.', 409);
  if (input.transactionType === 'PAYMENT' || input.transactionType === 'PAYMENT_REFUND') {
    for (const installment of contract.installments) {
      for (const payment of installment.payments) {
        if (input.transactionType === 'PAYMENT' && payment.id === input.transactionId) {
          if (payment.voidedAt !== null) {
            throw voided;
          }
          return { amount: payment.amount, date: payment.paidOn, installmentId: installment.id };
        }
        if (input.transactionType === 'PAYMENT_REFUND') {
          const refund = payment.refunds.find((row) => row.id === input.transactionId);
          if (refund) {
            if (refund.voidedAt !== null) {
              throw voided;
            }
            return {
              amount: refund.amount,
              date: refund.refundedOn,
              installmentId: installment.id,
            };
          }
        }
      }
    }
    throw missing;
  }
  if (input.transactionType === 'CONTRACT_REFUND') {
    if (
      contract.id !== input.transactionId ||
      contract.refundedAmount === null ||
      contract.refundCompletedOn === null
    ) {
      throw missing;
    }
    if (contract.refundVoidedAt !== null) {
      throw voided;
    }
    return {
      amount: contract.refundedAmount,
      date: contract.refundCompletedOn,
      installmentId: null,
    };
  }
  const history = contract.cancellationHistory.find((row) => row.id === input.transactionId);
  if (history?.refundedAmount == null || history.refundCompletedOn === null) {
    throw missing;
  }
  if (history.refundVoidedAt !== null) {
    throw voided;
  }
  return {
    amount: history.refundedAmount,
    date: history.refundCompletedOn,
    installmentId: null,
  };
}

function normalizedCorrection(
  target: Target,
  input: CorrectionInput,
): { amount: number; date: Date } {
  if (input.operation === 'VOID') {
    return { amount: 0, date: target.date };
  }
  const minimum =
    input.transactionType === 'PAYMENT' || input.transactionType === 'PAYMENT_REFUND' ? 1 : 0;
  const amount = requireAmount(input.amount, '정정 금액', minimum);
  const date = requireDate(input.date, '정정 날짜');
  if (amount === target.amount && date.getTime() === target.date.getTime()) {
    throw new ContractError('변경할 금액이나 날짜를 입력하세요.');
  }
  return { amount, date };
}

export async function requestCorrection(
  tx: Tx,
  contract: ContractData,
  userId: string,
  input: CorrectionInput,
): Promise<string> {
  const target = findTarget(contract, input);
  const next = normalizedCorrection(target, input);
  const pending = await findPendingCorrections(tx, contract.id);
  if (
    pending.some(
      (row) => row.targetId === input.transactionId && row.targetType === input.transactionType,
    )
  ) {
    throw new ContractError('이 거래에 처리 대기 중인 정정 요청이 있습니다.', 409);
  }
  return writeContractAudit(tx, {
    customerCaseId: contract.id,
    action: input.operation,
    targetType: input.transactionType,
    targetId: input.transactionId,
    requestedById: userId,
    beforeAmount: target.amount,
    afterAmount: next.amount,
    beforeOn: target.date,
    afterOn: next.date,
    reason: input.reason,
    result: 'PENDING',
  });
}

export async function findPendingCorrections(
  tx: Tx,
  customerCaseId: string,
): Promise<ContractAudit[]> {
  const rows = await tx.contractAudit.findMany({
    where: {
      customerCaseId,
      action: { in: ['CORRECT', 'VOID'] },
    },
    orderBy: { createdAt: 'asc' },
  });
  const resolved = new Set(rows.flatMap((row) => (row.requestId !== null ? [row.requestId] : [])));
  return rows.filter((row) => row.result === 'PENDING' && !resolved.has(row.id));
}

export async function applyCorrection(
  tx: Tx,
  contract: ContractData,
  userId: string,
  input: CorrectionInput,
  request?: { id: string; requestedById: string },
): Promise<string> {
  const target = findTarget(contract, input);
  const next = normalizedCorrection(target, input);
  const now = new Date();
  const voiding = input.operation === 'VOID';
  const delta = next.amount - target.amount;

  if (input.transactionType === 'PAYMENT') {
    const payment = contract.installments
      .flatMap((row) => row.payments)
      .find((row) => row.id === input.transactionId);
    const refunded =
      payment?.refunds.reduce(
        (sum, refund) => sum + (refund.voidedAt === null ? refund.amount : 0),
        0,
      ) ?? 0;
    if (next.amount < refunded) {
      throw new ContractError(
        '이 수납에 연결된 환불이 있습니다. 연결된 환불을 먼저 정정하거나 취소하세요.',
      );
    }
    await tx.installmentPayment.update({
      where: { id: input.transactionId },
      data: voiding ? { voidedAt: now } : { amount: next.amount, paidOn: next.date },
    });
    if (target.installmentId !== null && delta !== 0) {
      await tx.customerInstallment.update({
        where: { id: target.installmentId },
        data: { receivedAmount: { increment: delta } },
      });
    }
  } else if (input.transactionType === 'PAYMENT_REFUND') {
    const installment = contract.installments.find((row) => row.id === target.installmentId);
    const payment = installment?.payments.find((row) =>
      row.refunds.some((refund) => refund.id === input.transactionId),
    );
    if (!installment || !payment) {
      throw new ContractError('환불의 원입금을 찾을 수 없습니다.', 404);
    }
    const otherRefunds = payment.refunds.reduce(
      (sum, refund) =>
        sum + (refund.id !== input.transactionId && refund.voidedAt === null ? refund.amount : 0),
      0,
    );
    if (delta > 0 && next.amount + otherRefunds > payment.amount) {
      throw new ContractError('환불액은 원입금액을 넘을 수 없습니다.');
    }
    if (installment.receivedAmount - delta < 0) {
      throw new ContractError('환불액이 해당 회차의 수납액을 넘습니다.');
    }
    await tx.installmentRefund.update({
      where: { id: input.transactionId },
      data: voiding ? { voidedAt: now } : { amount: next.amount, refundedOn: next.date },
    });
    if (delta !== 0) {
      await tx.customerInstallment.update({
        where: { id: installment.id },
        data: { receivedAmount: { decrement: delta } },
      });
    }
  } else if (input.transactionType === 'CONTRACT_REFUND') {
    await tx.customerCase.update({
      where: { id: contract.id },
      data: voiding
        ? { refundVoidedAt: now }
        : { refundedAmount: next.amount, refundCompletedOn: next.date },
    });
  } else {
    await tx.customerContractCancellation.update({
      where: { id: input.transactionId },
      data: voiding
        ? { refundVoidedAt: now }
        : { refundedAmount: next.amount, refundCompletedOn: next.date },
    });
  }

  const after = await loadContract(tx, contract.customerId);
  const beforeFinance = contractFinance(contract);
  const afterFinance = contractFinance(after);
  if (afterFinance.netReceived < 0 && afterFinance.netReceived < beforeFinance.netReceived) {
    throw new ContractError('전체 환불액이 전체 수납액을 넘을 수 없습니다.');
  }

  await reconcileContractSchedule(tx, contract, contract.customerId);

  return writeContractAudit(tx, {
    customerCaseId: contract.id,
    action: input.operation,
    targetType: input.transactionType,
    targetId: input.transactionId,
    ...(request ? { requestId: request.id } : {}),
    requestedById: request?.requestedById ?? userId,
    processedById: userId,
    beforeAmount: target.amount,
    afterAmount: next.amount,
    beforeOn: target.date,
    afterOn: next.date,
    reason: input.reason,
    result: voiding ? 'VOIDED' : 'CORRECTED',
    details: {
      original: { amount: target.amount, date: dateOrNull(target.date) },
    },
  });
}

export async function reviewCorrection(
  tx: Tx,
  contract: ContractData,
  userId: string,
  input: { requestId: string; decision: 'APPROVED' | 'REJECTED'; note: string },
): Promise<string> {
  const pending = await findPendingCorrections(tx, contract.id);
  const request = pending.find((row) => row.id === input.requestId);
  if (!request) {
    throw new ContractError('처리 대기 중인 정정 요청을 찾을 수 없습니다.', 404);
  }
  if (input.decision === 'REJECTED') {
    if (input.note.trim().length === 0) {
      throw new ContractError('반려 사유를 입력하세요.');
    }
    return writeContractAudit(tx, {
      customerCaseId: contract.id,
      action: request.action,
      ...(request.targetType ? { targetType: request.targetType } : {}),
      ...(request.targetId ? { targetId: request.targetId } : {}),
      requestId: request.id,
      requestedById: request.requestedById,
      processedById: userId,
      beforeAmount: request.beforeAmount,
      afterAmount: request.afterAmount,
      beforeOn: request.beforeOn,
      afterOn: request.afterOn,
      reason: input.note.trim(),
      result: 'REJECTED',
    });
  }
  if (
    !isTransactionType(request.targetType) ||
    request.targetId === null ||
    request.afterAmount === null ||
    request.afterOn === null ||
    (request.action !== 'CORRECT' && request.action !== 'VOID')
  ) {
    throw new ContractError('정정 요청 내용을 확인할 수 없습니다.');
  }
  const correction: CorrectionInput = {
    transactionType: request.targetType,
    transactionId: request.targetId,
    operation: request.action,
    amount: request.afterAmount,
    date: dateOrNull(request.afterOn) ?? '',
    reason: request.reason,
  };
  const target = findTarget(contract, correction);
  if (
    target.amount !== request.beforeAmount ||
    dateOrNull(target.date) !== dateOrNull(request.beforeOn)
  ) {
    throw new ContractError(
      '요청 후 거래 내용이 변경되었습니다. 요청을 반려하고 다시 확인하세요.',
      409,
    );
  }
  return applyCorrection(tx, contract, userId, correction, {
    id: request.id,
    requestedById: request.requestedById,
  });
}

export function parseCorrection(value: Record<string, unknown>): CorrectionInput {
  if (
    !isTransactionType(value.transactionType) ||
    typeof value.transactionId !== 'string' ||
    (value.operation !== 'CORRECT' && value.operation !== 'VOID')
  ) {
    throw new ContractError('정정할 거래를 확인하세요.');
  }
  return {
    transactionType: value.transactionType,
    transactionId: value.transactionId,
    operation: value.operation,
    amount: typeof value.amount === 'number' ? value.amount : -1,
    date: typeof value.date === 'string' ? value.date : '',
    reason: typeof value.reason === 'string' ? value.reason.trim() : '',
  };
}

export function assertRecord(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new ContractError('요청 내용을 확인하세요.');
  }
  return value;
}
