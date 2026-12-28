import { RETAINED_STATUS_CODE } from '~/features/catalog/defaults';
import {
  assertSchedule,
  ContractError,
  contractFinance,
  dateOrNull,
  replaceUnpaidSchedule,
  requireDate,
  writeContractAudit,
} from '~/features/contracts/api/contractCore.server';
import { formatContactDate } from '~/features/customers/api/customerDates.server';
import { isCancelledStatus } from '~/features/customers/type';

import type { ContractData, Tx } from '~/features/contracts/api/contractCore.server';
import type { ContractScheduleItem } from '~/features/contracts/type';

export function validateRestoreDate(contract: ContractData, restoredOn: unknown): Date {
  if (contract.cancelledOn === null) {
    throw new ContractError('계약취소 상태의 고객만 재수임할 수 있습니다.', 409);
  }
  const date = requireDate(restoredOn, '재수임일');
  if (date < contract.cancelledOn) {
    throw new ContractError('재수임일은 계약취소일 이후 날짜로 입력하세요.');
  }
  return date;
}

export async function applyContractRestore(
  tx: Tx,
  contract: ContractData,
  input: {
    restoredOn: string;
    amount: number;
    schedule: ContractScheduleItem[];
    requestedById: string;
    processedById: string;
    reason: string;
  },
): Promise<void> {
  const restoredOn = validateRestoreDate(contract, input.restoredOn);
  const customer = await tx.customer.findUnique({
    where: { id: contract.customerId },
    select: { status: { select: { code: true } }, nextContactOn: true, nextContactTime: true },
  });
  if (
    !customer ||
    !isCancelledStatus(customer.status.code) ||
    contract.cancelledOn === null ||
    contract.cancelReason === null ||
    contract.expectedRefundAmount === null
  ) {
    throw new ContractError('계약 상태가 변경되었습니다. 다시 확인하세요.', 409);
  }
  const retained = await tx.consultationStatusOption.findFirst({
    where: { companyId: contract.customer.companyId, code: RETAINED_STATUS_CODE, isActive: true },
    select: { id: true },
  });
  if (!retained) {
    throw new ContractError('회사의 수임 상담 상태를 찾지 못했습니다.', 400);
  }
  const finance = contractFinance(contract);
  assertSchedule(input.schedule, Math.max(input.amount - finance.netReceived, 0));
  for (const item of input.schedule) {
    if (item.promisedOn < input.restoredOn) {
      throw new ContractError('새 분납 예정일은 재수임일 이후 날짜로 입력하세요.');
    }
  }

  const history = await tx.customerContractCancellation.create({
    data: {
      customerCaseId: contract.id,
      cancelledOn: contract.cancelledOn,
      cancelReason: contract.cancelReason,
      expectedRefundAmount: contract.expectedRefundAmount,
      adjustedRetainerFee: contract.adjustedRetainerFee,
      adjustmentPaidOn: contract.adjustmentPaidOn,
      refundedAmount: contract.refundedAmount,
      refundCompletedOn: contract.refundCompletedOn,
      refundVoidedAt: contract.refundVoidedAt,
      refundDismissedAt: contract.refundDismissedAt,
      restoredOn,
      retainerFee: contract.retainerFee,
      restoredById: input.processedById,
    },
  });

  // 처리 대기 중인 현재 환불 정정 요청을 보존된 환불 이력으로 연결한다.
  await tx.contractAudit.updateMany({
    where: {
      customerCaseId: contract.id,
      targetType: 'CONTRACT_REFUND',
      targetId: contract.id,
      result: 'PENDING',
    },
    data: { targetType: 'PREVIOUS_CONTRACT_REFUND', targetId: history.id },
  });

  await tx.customerCase.update({
    where: { id: contract.id },
    data: {
      retainerFee: input.amount,
      restoredOn,
      cancelledOn: null,
      cancelReason: null,
      expectedRefundAmount: null,
      adjustedRetainerFee: null,
      adjustmentPaidOn: null,
      refundedAmount: null,
      refundCompletedOn: null,
      refundVoidedAt: null,
      refundDismissedAt: null,
    },
  });
  await replaceUnpaidSchedule(tx, contract.id, input.schedule, restoredOn, '재수임');
  await tx.customer.update({
    where: { id: contract.customerId },
    data: { statusId: retained.id, caseTypeId: contract.caseTypeId },
  });
  await tx.consultation.create({
    data: {
      customerId: contract.customerId,
      content: `재수임 ${input.restoredOn} · 계약취소(${formatContactDate(contract.cancelledOn)})에서 수임으로 전환`,
      nextContactOn: customer.nextContactOn,
      nextContactTime: customer.nextContactTime,
      actorId: input.processedById,
    },
  });
  await writeContractAudit(tx, {
    customerCaseId: contract.id,
    action: 'RESTORE',
    targetType: 'CONTRACT',
    targetId: history.id,
    requestedById: input.requestedById,
    processedById: input.processedById,
    beforeAmount: contract.retainerFee,
    afterAmount: input.amount,
    beforeOn: contract.cancelledOn,
    afterOn: restoredOn,
    reason: input.reason || '재수임',
    result: 'COMPLETED',
    details: {
      contractedOn: dateOrNull(contract.contractedOn),
      schedule: input.schedule.map((item) => ({
        promisedOn: item.promisedOn,
        amount: item.amount,
      })),
    },
  });
}
