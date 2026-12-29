import {
  assertSchedule,
  closeUnpaidInstallments,
  ContractError,
  contractFinance,
  createFeeRequest,
  dateOrNull,
  isPendingRefund,
  loadContract,
  lockContract,
  parseSchedule,
  readFeePayload,
  reconcileContractSchedule,
  replaceUnpaidSchedule,
  requireAmount,
  requireDate,
  requireReason,
  todayDate,
  writeContractAudit,
} from '~/features/contracts/api/contractCore.server';
import {
  applyCorrection,
  assertRecord,
  findPendingCorrections,
  parseCorrection,
  requestCorrection,
  reviewCorrection,
} from '~/features/contracts/api/contractCorrection.server';
import {
  applyContractRestore,
  validateRestoreDate,
} from '~/features/contracts/api/contractRestore.server';
import { calculateContractBalance, splitContractSchedule } from '~/features/contracts/type';
import { formatContactDate, seoulToday } from '~/features/customers/api/customerDates.server';
import {
  readAccessibleCustomer,
  resolveCustomerActor,
} from '~/features/customers/api/customerScope.server';
import {
  ADJUSTMENT_INSTALLMENT_SEQUENCE,
  installmentScheduleLabel,
} from '~/features/customers/type';
import { prisma } from '~/lib/db.server';
import { errorCodeLabel, isUniqueConflict } from '~/lib/error.server';
import { jsonResponse } from '~/lib/jsonResponse.server';
import { isUuid } from '~/lib/uuid.server';

import type { ContractData, Tx } from '~/features/contracts/api/contractCore.server';
import type {
  ContractActionResponse,
  ContractAuditView,
  ContractDetail,
  ContractPendingRefund,
  ContractScheduleItem,
  ContractTransaction,
  RetainerApprovalList,
  RetainerChangeView,
} from '~/features/contracts/type';
import type { CustomerActor } from '~/features/customers/api/customerScope.server';
import type { Prisma } from '../../../../generated/prisma/client';

type Actor = Extract<CustomerActor, { status: 'ok' }>;

const requestInclude = {
  requestedBy: { select: { name: true } },
  processedBy: { select: { name: true } },
  customerCase: { select: { customerId: true } },
} as const;

type RequestRow = Prisma.RetainerChangeRequestGetPayload<{ include: typeof requestInclude }>;

function suggestedSchedule(
  contract: ContractData,
  balance: number,
  stored: ContractScheduleItem[] | undefined,
): ContractScheduleItem[] {
  if (balance <= 0) {
    return [];
  }
  if (stored?.reduce((sum, item) => sum + item.amount, 0) === balance) {
    return stored;
  }
  const active = contract.installments.filter(
    (row) => row.closedOn === null && row.scheduledAmount > row.receivedAmount,
  );
  if (active.length > 0) {
    const base = Math.floor(balance / active.length);
    if (base > 0) {
      return active
        .slice()
        .sort((left, right) => left.promisedOn.getTime() - right.promisedOn.getTime())
        .map((row, index) => ({
          promisedOn: formatContactDate(row.promisedOn),
          amount: index === active.length - 1 ? balance - base * (active.length - 1) : base,
        }));
    }
  }
  return splitContractSchedule(balance, seoulToday(), 1);
}

function toRequestView(row: RequestRow, contract: ContractData): RetainerChangeView {
  const finance = contractFinance(contract);
  const payload = readFeePayload(row.payload);
  const currentRequestedBalance = calculateContractBalance(
    row.requestedAmount,
    finance.netReceived,
  );
  return {
    id: row.id,
    customerId: contract.customerId,
    customerName: contract.customer.name,
    source: row.source,
    previousAmount: row.previousAmount,
    requestedAmount: row.requestedAmount,
    previousBalance: row.previousBalance,
    requestedBalance: row.requestedBalance,
    currentNetReceived: finance.netReceived,
    currentBalance: finance.balance,
    currentRequestedBalance,
    settlementAmount: Math.max(finance.netReceived - row.requestedAmount, 0),
    cancelled: contract.cancelledOn !== null,
    reason: row.reason,
    status: row.status,
    requestedBy: row.requestedBy.name,
    processedBy: row.processedBy?.name ?? null,
    createdAt: row.createdAt.toISOString(),
    processedAt: row.processedAt?.toISOString() ?? null,
    reviewNote: row.reviewNote,
    schedule: payload.schedule ?? [],
    suggestedSchedule: suggestedSchedule(contract, currentRequestedBalance, payload.schedule),
    restoredOn: payload.restoredOn ?? null,
  };
}

function pendingRefunds(contract: ContractData): ContractPendingRefund[] {
  const result: ContractPendingRefund[] = [];
  if (contract.cancelledOn !== null && isPendingRefund(contract)) {
    result.push({
      id: contract.id,
      cancelledOn: formatContactDate(contract.cancelledOn),
      expectedRefundAmount: contract.expectedRefundAmount ?? 0,
      current: true,
    });
  }
  for (const history of contract.cancellationHistory) {
    if (isPendingRefund(history)) {
      result.push({
        id: history.id,
        cancelledOn: formatContactDate(history.cancelledOn),
        expectedRefundAmount: history.expectedRefundAmount,
        current: false,
      });
    }
  }
  return result;
}

async function readDetail(customerId: string, actor: Actor): Promise<ContractDetail> {
  const contract = await loadContract(prisma, customerId);
  const finance = contractFinance(contract);
  const [requests, audits, pendingCorrections] = await Promise.all([
    prisma.retainerChangeRequest.findMany({
      where: { customerCaseId: contract.id },
      include: requestInclude,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.contractAudit.findMany({
      where: { customerCaseId: contract.id },
      include: {
        requestedBy: { select: { name: true } },
        processedBy: { select: { name: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
    findPendingCorrections(prisma, contract.id),
  ]);

  const transactions: ContractTransaction[] = [];
  for (const installment of contract.installments) {
    for (const payment of installment.payments) {
      transactions.push({
        id: payment.id,
        type: 'PAYMENT',
        amount: payment.amount,
        date: formatContactDate(payment.paidOn),
        reason: null,
        actor: payment.actor?.name ?? null,
        voided: payment.voidedAt !== null,
      });
      for (const refund of payment.refunds) {
        transactions.push({
          id: refund.id,
          type: 'PAYMENT_REFUND',
          amount: refund.amount,
          date: formatContactDate(refund.refundedOn),
          reason: refund.reason,
          actor: refund.actor?.name ?? null,
          voided: refund.voidedAt !== null,
        });
      }
    }
  }
  if (contract.refundCompletedOn !== null && contract.refundedAmount !== null) {
    transactions.push({
      id: contract.id,
      type: 'CONTRACT_REFUND',
      amount: contract.refundedAmount,
      date: formatContactDate(contract.refundCompletedOn),
      reason: contract.cancelReason,
      actor: null,
      voided: contract.refundVoidedAt !== null,
    });
  }
  for (const history of contract.cancellationHistory) {
    if (history.refundCompletedOn !== null && history.refundedAmount !== null) {
      transactions.push({
        id: history.id,
        type: 'PREVIOUS_CONTRACT_REFUND',
        amount: history.refundedAmount,
        date: formatContactDate(history.refundCompletedOn),
        reason: history.cancelReason,
        actor: null,
        voided: history.refundVoidedAt !== null,
      });
    }
  }
  transactions.sort((left, right) => right.date.localeCompare(left.date));

  const auditViews: ContractAuditView[] = audits.map((row) => ({
    id: row.id,
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    requestedBy: row.requestedBy.name,
    processedBy: row.processedBy?.name ?? null,
    beforeAmount: row.beforeAmount,
    afterAmount: row.afterAmount,
    beforeOn: dateOrNull(row.beforeOn),
    afterOn: dateOrNull(row.afterOn),
    reason: row.reason,
    result: row.result,
    createdAt: row.createdAt.toISOString(),
  }));
  const pendingIds = new Set(pendingCorrections.map((row) => row.id));

  return {
    customerId,
    isAdmin: actor.role === 'COMPANY_ADMIN',
    cancelled: contract.cancelledOn !== null,
    contractedOn: formatContactDate(contract.contractedOn),
    restoredOn: dateOrNull(contract.restoredOn),
    retainerFee: contract.retainerFee,
    ...finance,
    closedAmount: contract.installments.reduce(
      (sum, row) => sum + (row.closedOn !== null ? row.closedAmount : 0),
      0,
    ),
    expectedRefundAmount: pendingRefunds(contract).reduce(
      (sum, row) => sum + row.expectedRefundAmount,
      0,
    ),
    cancellation:
      contract.cancelledOn !== null
        ? {
            cancelledOn: formatContactDate(contract.cancelledOn),
            reason: contract.cancelReason ?? '',
            expectedRefundAmount: contract.expectedRefundAmount ?? 0,
            refundedAmount: contract.refundedAmount,
            refundCompletedOn: dateOrNull(contract.refundCompletedOn),
            refundVoided: contract.refundVoidedAt !== null,
            refundDismissed: contract.refundDismissedAt !== null,
          }
        : null,
    pendingRefunds: pendingRefunds(contract),
    cancellations: contract.cancellationHistory.map((row) => ({
      id: row.id,
      cancelledOn: formatContactDate(row.cancelledOn),
      reason: row.cancelReason,
      restoredOn: dateOrNull(row.restoredOn),
      expectedRefundAmount: row.expectedRefundAmount,
      refundedAmount: row.refundedAmount,
      refundVoided: row.refundVoidedAt !== null,
    })),
    closedInstallments: contract.installments
      .flatMap((row) =>
        row.closedOn === null
          ? []
          : [
              {
                id: row.id,
                label: installmentScheduleLabel({
                  kind: row.kind,
                  sequence: row.originalSequence ?? row.sequence,
                }),
                promisedOn: formatContactDate(row.promisedOn),
                scheduledAmount: row.scheduledAmount,
                receivedAmount: row.receivedAmount,
                closedAmount: row.closedAmount,
                closedOn: formatContactDate(row.closedOn),
                closedReason: row.closedReason ?? '',
              },
            ],
      )
      .sort((left, right) => right.closedOn.localeCompare(left.closedOn)),
    activeSchedule: contract.installments.flatMap((row) =>
      row.closedOn === null && row.scheduledAmount > row.receivedAmount
        ? [
            {
              promisedOn: formatContactDate(row.promisedOn),
              amount: row.scheduledAmount - row.receivedAmount,
            },
          ]
        : [],
    ),
    requests: requests.map((row) => toRequestView(row, contract)),
    transactions,
    audits: auditViews,
    correctionRequests: auditViews.filter((row) => pendingIds.has(row.id)),
  };
}

async function requireCompanyAdmin(tx: Tx, actor: Actor): Promise<void> {
  const user = await tx.user.findUnique({
    where: { id: actor.userId },
    select: { role: true, isActive: true, companyId: true },
  });
  if (
    actor.role !== 'COMPANY_ADMIN' ||
    !user ||
    !user.isActive ||
    user.role !== 'COMPANY_ADMIN' ||
    user.companyId !== actor.companyId
  ) {
    throw new ContractError('회사 관리자만 처리할 수 있습니다.', 403);
  }
}

async function executeAction(
  tx: Tx,
  actor: Actor,
  customerId: string,
  body: Record<string, unknown>,
): Promise<ContractActionResponse> {
  const contract = await lockContract(tx, customerId);
  const finance = contractFinance(contract);

  switch (body.action) {
    case 'request-fee': {
      const id = await createFeeRequest(tx, {
        customerId,
        userId: actor.userId,
        amount: requireAmount(body.amount, '변경할 총수임료'),
        reason: requireReason(body.reason, '변경 사유'),
        source: 'DIRECT',
        ...(body.schedule !== undefined ? { schedule: parseSchedule(body.schedule) } : {}),
      });
      return { id, pending: true };
    }
    case 'restore': {
      validateRestoreDate(contract, body.restoredOn);
      const restoredOn = typeof body.restoredOn === 'string' ? body.restoredOn : '';
      const amount = requireAmount(body.amount, '총수임료');
      const schedule = parseSchedule(body.schedule);
      assertSchedule(schedule, calculateContractBalance(amount, finance.netReceived));
      if (schedule.some((item) => item.promisedOn < restoredOn)) {
        throw new ContractError('새 분납 예정일은 재수임일 이후 날짜로 입력하세요.');
      }
      const pending = await tx.retainerChangeRequest.findFirst({
        where: { customerCaseId: contract.id, status: 'PENDING' },
      });
      if (pending) {
        throw new ContractError(
          '승인 대기 중인 총수임료 변경 요청을 처리한 후 재수임할 수 있습니다.',
          409,
        );
      }
      if (amount !== contract.retainerFee) {
        const id = await createFeeRequest(tx, {
          customerId,
          userId: actor.userId,
          amount,
          reason: requireReason(body.reason, '변경 사유'),
          source: 'RESTORE',
          schedule,
          restoredOn,
        });
        return { id, pending: true };
      }
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
      if (reason.length > 500) {
        throw new ContractError('사유는 500자 이하로 입력하세요.');
      }
      await applyContractRestore(tx, contract, {
        restoredOn,
        amount,
        schedule,
        requestedById: actor.userId,
        processedById: actor.userId,
        reason,
      });
      return { id: customerId, pending: false };
    }
    case 'correct': {
      const input = parseCorrection(body);
      input.reason = requireReason(body.reason, '정정 사유');
      if (actor.role !== 'COMPANY_ADMIN') {
        const id = await requestCorrection(tx, contract, actor.userId, input);
        return { id, pending: true };
      }
      await requireCompanyAdmin(tx, actor);
      const pending = await findPendingCorrections(tx, contract.id);
      if (
        pending.some(
          (row) => row.targetType === input.transactionType && row.targetId === input.transactionId,
        )
      ) {
        throw new ContractError('이 거래의 정정 요청을 먼저 승인하거나 반려하세요.', 409);
      }
      const id = await applyCorrection(tx, contract, actor.userId, input);
      return { id, pending: false };
    }
    case 'review-correction': {
      await requireCompanyAdmin(tx, actor);
      if (
        typeof body.requestId !== 'string' ||
        (body.decision !== 'APPROVED' && body.decision !== 'REJECTED')
      ) {
        throw new ContractError('정정 요청을 확인하세요.');
      }
      const note = typeof body.note === 'string' ? body.note.trim() : '';
      if (note.length > 500) {
        throw new ContractError('검토 의견은 500자 이하로 입력하세요.');
      }
      const id = await reviewCorrection(tx, contract, actor.userId, {
        requestId: body.requestId,
        decision: body.decision,
        note,
      });
      return { id, pending: false };
    }
    case 'complete-refund': {
      const pending = pendingRefunds(contract).find((row) => row.id === body.refundId);
      if (!pending) {
        throw new ContractError('미처리 환불을 찾을 수 없습니다.', 409);
      }
      const amount = requireAmount(body.amount, '환불액');
      const date = requireDate(body.date, '환불일');
      if (amount > Math.max(finance.netReceived, 0)) {
        throw new ContractError('환불액은 실제 수납 잔액을 넘을 수 없습니다.');
      }
      if (pending.current) {
        await tx.customerCase.update({
          where: { id: contract.id },
          data: { refundedAmount: amount, refundCompletedOn: date },
        });
      } else {
        await tx.customerContractCancellation.update({
          where: { id: pending.id },
          data: { refundedAmount: amount, refundCompletedOn: date },
        });
      }
      await reconcileContractSchedule(tx, contract, customerId);
      const id = await writeContractAudit(tx, {
        customerCaseId: contract.id,
        action: 'REFUND_COMPLETE',
        targetType: pending.current ? 'CONTRACT_REFUND' : 'PREVIOUS_CONTRACT_REFUND',
        targetId: pending.id,
        requestedById: actor.userId,
        processedById: actor.userId,
        beforeAmount: 0,
        afterAmount: amount,
        afterOn: date,
        reason: '환불 완료',
        result: 'COMPLETED',
      });
      return { id, pending: false };
    }
    case 'dismiss-refund': {
      await requireCompanyAdmin(tx, actor);
      const pending = pendingRefunds(contract).find((row) => row.id === body.refundId);
      if (!pending) {
        throw new ContractError('미처리 환불을 찾을 수 없습니다.', 409);
      }
      const reason = requireReason(body.reason);
      const now = new Date();
      if (pending.current) {
        await tx.customerCase.update({
          where: { id: contract.id },
          data: { refundDismissedAt: now },
        });
      } else {
        await tx.customerContractCancellation.update({
          where: { id: pending.id },
          data: { refundDismissedAt: now },
        });
      }
      const id = await writeContractAudit(tx, {
        customerCaseId: contract.id,
        action: 'REFUND_DISMISS',
        targetType: pending.current ? 'CONTRACT_REFUND' : 'PREVIOUS_CONTRACT_REFUND',
        targetId: pending.id,
        requestedById: actor.userId,
        processedById: actor.userId,
        beforeAmount: pending.expectedRefundAmount,
        afterAmount: 0,
        reason,
        result: 'COMPLETED',
      });
      return { id, pending: false };
    }
    case 'reschedule': {
      if (contract.cancelledOn !== null) {
        throw new ContractError('계약취소 상태에서는 재수임할 때 새 분납 일정을 등록하세요.', 409);
      }
      const schedule = parseSchedule(body.schedule);
      const reason = requireReason(body.reason);
      assertSchedule(schedule, finance.balance);
      await replaceUnpaidSchedule(tx, contract.id, schedule, todayDate(), '분납 일정 재등록');
      const id = await writeContractAudit(tx, {
        customerCaseId: contract.id,
        action: 'RESCHEDULE',
        targetType: 'CONTRACT',
        targetId: contract.id,
        requestedById: actor.userId,
        processedById: actor.userId,
        beforeAmount: finance.balance,
        afterAmount: finance.balance,
        reason,
        result: 'COMPLETED',
      });
      return { id, pending: false };
    }
    default:
      throw new ContractError('요청 내용을 확인하세요.');
  }
}

async function reviewFee(
  tx: Tx,
  actor: Actor,
  requestId: string,
  body: Record<string, unknown>,
): Promise<ContractActionResponse> {
  await requireCompanyAdmin(tx, actor);
  if (!isUuid(requestId)) {
    throw new ContractError('변경 요청을 찾을 수 없습니다.', 404);
  }
  const initial = await tx.retainerChangeRequest.findFirst({
    where: {
      id: requestId,
      customerCase: { customer: { companyId: actor.companyId } },
    },
    select: { customerCase: { select: { customerId: true } } },
  });
  if (!initial) {
    throw new ContractError('변경 요청을 찾을 수 없습니다.', 404);
  }
  const customerId = initial.customerCase.customerId;
  const contract = await lockContract(tx, customerId);
  const change = await tx.retainerChangeRequest.findUnique({ where: { id: requestId } });
  if (change?.status !== 'PENDING') {
    throw new ContractError('이미 처리된 요청입니다.', 409);
  }
  const decision = body.decision;
  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    throw new ContractError('승인 또는 반려를 선택하세요.');
  }
  const note = typeof body.note === 'string' ? body.note.trim() : '';
  if (note.length > 500) {
    throw new ContractError('검토 의견은 500자 이하로 입력하세요.');
  }

  if (decision === 'REJECTED') {
    if (note.length === 0) {
      throw new ContractError('반려 사유를 입력하세요.');
    }
  } else {
    const payload = readFeePayload(change.payload);
    if (contract.retainerFee !== change.previousAmount) {
      throw new ContractError(
        '요청 후 총수임료가 변경되었습니다. 요청을 반려하고 다시 확인하세요.',
        409,
      );
    }
    const finance = contractFinance(contract);
    const balance = calculateContractBalance(change.requestedAmount, finance.netReceived);
    const currentCancelled = dateOrNull(contract.cancelledOn);
    const cancelledAfterActiveRequest =
      payload.cancelledOn === null &&
      currentCancelled !== null &&
      change.source !== 'RESTORE' &&
      change.source !== 'ADJUSTMENT';
    if (
      payload.cancelledOn !== undefined &&
      payload.cancelledOn !== currentCancelled &&
      !cancelledAfterActiveRequest
    ) {
      throw new ContractError(
        '요청 후 계약 상태가 변경되었습니다. 요청을 반려하고 다시 요청하세요.',
        409,
      );
    }

    if (change.source === 'RESTORE') {
      if (!payload.restoredOn) {
        throw new ContractError('재수임일을 확인할 수 없습니다.');
      }
      const schedule =
        body.schedule !== undefined ? parseSchedule(body.schedule) : (payload.schedule ?? []);
      await applyContractRestore(tx, contract, {
        restoredOn: payload.restoredOn,
        amount: change.requestedAmount,
        schedule,
        requestedById: change.requestedById,
        processedById: actor.userId,
        reason: change.reason,
      });
    } else if (change.source === 'ADJUSTMENT') {
      if (contract.cancelledOn === null) {
        throw new ContractError('계약 상태가 변경되었습니다.', 409);
      }
      const schedule =
        body.schedule !== undefined ? parseSchedule(body.schedule) : (payload.schedule ?? []);
      assertSchedule(schedule, balance);
      await closeUnpaidInstallments(tx, contract.id, todayDate(), '조정 수임료 승인');
      const first = schedule[0];
      if (schedule.length > 0) {
        if (schedule.length !== 1) {
          throw new ContractError('조정 수임료는 한 개의 일정으로 등록하세요.');
        }
        const occupied = await tx.customerInstallment.findFirst({
          where: {
            customerCaseId: contract.id,
            sequence: ADJUSTMENT_INSTALLMENT_SEQUENCE,
          },
        });
        if (occupied) {
          const min = await tx.customerInstallment.aggregate({
            where: { customerCaseId: contract.id },
            _min: { sequence: true },
          });
          await tx.customerInstallment.update({
            where: { id: occupied.id },
            data: {
              closedOn: todayDate(),
              closedReason: '조정 수임료 승인',
              closedAmount: 0,
              originalSequence: occupied.sequence,
              sequence: Math.min(0, min._min.sequence ?? 0) - 1,
            },
          });
        }
        await tx.customerInstallment.create({
          data: {
            customerCaseId: contract.id,
            kind: 'ADJUSTMENT',
            sequence: ADJUSTMENT_INSTALLMENT_SEQUENCE,
            promisedOn: requireDate(first.promisedOn, '입금일'),
            scheduledAmount: first.amount,
          },
        });
      }
      await tx.customerCase.update({
        where: { id: contract.id },
        data: {
          retainerFee: change.requestedAmount,
          adjustedRetainerFee: schedule.length > 0 ? first.amount : null,
          adjustmentPaidOn: schedule.length > 0 ? requireDate(first.promisedOn, '입금일') : null,
        },
      });
    } else {
      await tx.customerCase.update({
        where: { id: contract.id },
        data: { retainerFee: change.requestedAmount },
      });
      if (contract.cancelledOn === null) {
        const schedule =
          body.schedule !== undefined
            ? parseSchedule(body.schedule)
            : suggestedSchedule(contract, balance, payload.schedule);
        assertSchedule(schedule, balance);
        await replaceUnpaidSchedule(tx, contract.id, schedule, todayDate(), '총수임료 변경');
      } else {
        // 취소된 계약의 미납 일정은 종료 상태를 유지한다.
        await closeUnpaidInstallments(tx, contract.id, todayDate(), '총수임료 변경');
      }
    }
  }

  await tx.retainerChangeRequest.update({
    where: { id: change.id },
    data: {
      status: decision,
      processedById: actor.userId,
      processedAt: new Date(),
      reviewNote: note || null,
    },
  });
  await writeContractAudit(tx, {
    customerCaseId: contract.id,
    action: 'FEE_CHANGE',
    targetType: 'RETAINER',
    targetId: change.id,
    requestId: change.id,
    requestedById: change.requestedById,
    processedById: actor.userId,
    beforeAmount: change.previousAmount,
    afterAmount: change.requestedAmount,
    reason: note ? `${change.reason} / 검토: ${note}` : change.reason,
    result: decision,
  });
  return { id: change.id, pending: false };
}

function errorResponse(error: unknown, headers: Headers): Response {
  if (error instanceof ContractError) {
    return jsonResponse({ formError: error.message }, error.status, headers);
  }
  if (isUniqueConflict(error)) {
    return jsonResponse(
      { formError: '다른 변경이 먼저 처리되었습니다. 다시 확인하세요.' },
      409,
      headers,
    );
  }
  console.error('계약 정보를 처리하지 못했습니다.', errorCodeLabel(error));
  return jsonResponse(
    { formError: '계약 정보를 처리하지 못했습니다. 다시 시도하세요.' },
    500,
    headers,
  );
}

function actorError(actor: Exclude<CustomerActor, Actor>, headers: Headers): Response {
  return actor.status === 'anonymous'
    ? jsonResponse({ formError: '다시 로그인하세요.' }, 401, headers)
    : jsonResponse({ formError: '권한이 없습니다.' }, 403, headers);
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    return assertRecord(await request.json());
  } catch {
    throw new ContractError('요청 내용을 확인하세요.');
  }
}

export async function handleContractRequest(
  request: Request,
  customerId: string,
): Promise<Response> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return actorError(actor, headers);
  }
  try {
    const customer = await readAccessibleCustomer(actor, customerId);
    if (!customer) {
      throw new ContractError('고객을 찾을 수 없습니다.', 404);
    }
    if (request.method === 'GET') {
      return jsonResponse(await readDetail(customer.id, actor), 200, headers);
    }
    if (request.method !== 'POST') {
      return jsonResponse({ formError: '지원하지 않는 요청입니다.' }, 405, headers);
    }
    const body = await readBody(request);
    const result = await prisma.$transaction((tx) => executeAction(tx, actor, customer.id, body));
    return jsonResponse(result, 200, headers);
  } catch (error) {
    return errorResponse(error, headers);
  }
}

export async function handleRetainerApprovals(request: Request): Promise<Response> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return actorError(actor, headers);
  }
  if (actor.role !== 'COMPANY_ADMIN') {
    const result: RetainerApprovalList = { isAdmin: false, requests: [] };
    return jsonResponse(result, 200, headers);
  }
  try {
    const rows = await prisma.retainerChangeRequest.findMany({
      where: {
        status: 'PENDING',
        customerCase: { customer: { companyId: actor.companyId } },
      },
      include: requestInclude,
      orderBy: { createdAt: 'asc' },
    });
    const requests: RetainerChangeView[] = [];
    for (const row of rows) {
      const contract = await loadContract(prisma, row.customerCase.customerId);
      requests.push(toRequestView(row, contract));
    }
    const result: RetainerApprovalList = { isAdmin: true, requests };
    return jsonResponse(result, 200, headers);
  } catch (error) {
    return errorResponse(error, headers);
  }
}

export async function handleRetainerReview(request: Request, requestId: string): Promise<Response> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return actorError(actor, headers);
  }
  try {
    if (actor.role !== 'COMPANY_ADMIN') {
      throw new ContractError('회사 관리자만 승인하거나 반려할 수 있습니다.', 403);
    }
    const body = await readBody(request);
    const result = await prisma.$transaction((tx) => reviewFee(tx, actor, requestId, body));
    return jsonResponse(result, 200, headers);
  } catch (error) {
    return errorResponse(error, headers);
  }
}
