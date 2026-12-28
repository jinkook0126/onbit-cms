import { RETAINED_STATUS_CODE } from '~/features/catalog/defaults';
import { findCompanyStatusByCode } from '~/features/customers/api/customerCatalog.server';
import { lockCustomerContract } from '~/features/customers/api/customerContractLock.server';
import { formatContactDate } from '~/features/customers/api/customerDates.server';
import {
  readAccessibleCustomer,
  resolveCustomerActor,
} from '~/features/customers/api/customerScope.server';
import { MAX_INSTALLMENT_COUNT, isCancelledStatus } from '~/features/customers/type';
import { prisma } from '~/lib/db.server';
import { errorCodeLabel } from '~/lib/error.server';

import type { ReceivableRestoreSubmission } from '~/features/receivables/type';

export type CustomerContractRestoreResult =
  | { status: 'ok'; id: string }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'unavailable' }
  | { status: 'limit' }
  | { status: 'not-found' }
  | { status: 'failed' };

function dateText(value: Date | null): string | null {
  return value === null ? null : formatContactDate(value);
}

export async function restoreCustomerContract(
  request: Request,
  customerId: string,
  submission: ReceivableRestoreSubmission,
): Promise<{ result: CustomerContractRestoreResult; headers: Headers }> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }

  try {
    const customer = await readAccessibleCustomer(actor, customerId);
    if (!customer) {
      return { result: { status: 'not-found' }, headers };
    }
    if (!isCancelledStatus(customer.status.code)) {
      return { result: { status: 'unavailable' }, headers };
    }
    const retainedStatus = await findCompanyStatusByCode(actor.companyId, RETAINED_STATUS_CODE);
    if (!retainedStatus) {
      console.error('회사의 수임 상담 상태를 찾지 못했습니다.');
      return { result: { status: 'failed' }, headers };
    }

    const result = await prisma.$transaction(async (tx): Promise<CustomerContractRestoreResult> => {
      await lockCustomerContract(tx, customer.id);
      const current = await tx.customer.findUnique({
        where: { id: customer.id },
        select: { statusId: true, nextContactOn: true, nextContactTime: true },
      });
      if (current?.statusId !== customer.status.id) {
        return { status: 'unavailable' };
      }
      await tx.$queryRaw`
          SELECT id FROM customer_cases WHERE customer_id = ${customer.id}::uuid FOR NO KEY UPDATE
        `;
      const customerCase = await tx.customerCase.findUnique({
        where: { customerId: customer.id },
      });
      if (!customerCase) {
        return { status: 'unavailable' };
      }
      if (
        customerCase.cancelledOn === null ||
        customerCase.cancelReason === null ||
        customerCase.expectedRefundAmount === null
      ) {
        return { status: 'unavailable' };
      }
      if (
        dateText(customerCase.cancelledOn) !== submission.cancelledOn ||
        customerCase.cancelReason !== submission.cancelReason ||
        customerCase.expectedRefundAmount !== submission.expectedRefundAmount ||
        customerCase.refundedAmount !== submission.refundedAmount ||
        dateText(customerCase.refundCompletedOn) !== submission.refundCompletedOn ||
        customerCase.adjustedRetainerFee !== submission.adjustedRetainerFee ||
        dateText(customerCase.adjustmentPaidOn) !== submission.adjustmentPaidOn
      ) {
        return { status: 'unavailable' };
      }

      await tx.$queryRaw`
          SELECT id FROM customer_installments
          WHERE customer_case_id = ${customerCase.id}::uuid
          ORDER BY id
          FOR NO KEY UPDATE
        `;
      const installments = await tx.customerInstallment.findMany({
        where: { customerCaseId: customerCase.id },
        orderBy: { sequence: 'asc' },
        select: {
          id: true,
          kind: true,
          sequence: true,
          promisedOn: true,
          receivedAmount: true,
          _count: { select: { payments: true } },
        },
      });

      const usedSequences = new Set(installments.map((row) => row.sequence));
      const regular = installments.filter((row) => row.kind === 'INSTALLMENT');
      const nextSequence = regular.reduce((max, row) => Math.max(max, row.sequence), 0) + 1;
      const conversions: { id: string; sequence: number; receivedAmount: number }[] = [];
      const removals: string[] = [];

      for (const adjustment of installments.filter((row) => row.kind === 'ADJUSTMENT')) {
        if (adjustment._count.payments === 0 && adjustment.receivedAmount === 0) {
          removals.push(adjustment.id);
          continue;
        }
        let sequence = 0;
        if (nextSequence <= MAX_INSTALLMENT_COUNT && !usedSequences.has(nextSequence)) {
          sequence = nextSequence;
        } else {
          for (let candidate = 1; candidate <= MAX_INSTALLMENT_COUNT; candidate += 1) {
            if (!usedSequences.has(candidate)) {
              sequence = candidate;
              break;
            }
          }
        }
        if (sequence === 0) {
          return { status: 'limit' };
        }
        usedSequences.add(sequence);
        conversions.push({
          id: adjustment.id,
          sequence,
          receivedAmount: adjustment.receivedAmount,
        });
      }

      await tx.customerContractCancellation.create({
        data: {
          customerCaseId: customerCase.id,
          cancelledOn: customerCase.cancelledOn,
          cancelReason: customerCase.cancelReason,
          expectedRefundAmount: customerCase.expectedRefundAmount,
          adjustedRetainerFee: customerCase.adjustedRetainerFee,
          adjustmentPaidOn: customerCase.adjustmentPaidOn,
          refundedAmount: customerCase.refundedAmount,
          refundCompletedOn: customerCase.refundCompletedOn,
          restoredById: actor.userId,
        },
      });

      if (removals.length > 0) {
        await tx.customerInstallment.deleteMany({ where: { id: { in: removals } } });
      }
      for (const conversion of conversions) {
        await tx.customerInstallment.update({
          where: { id: conversion.id },
          data: {
            kind: 'INSTALLMENT',
            sequence: conversion.sequence,
            scheduledAmount: conversion.receivedAmount,
          },
        });
      }

      const converted = installments
        .filter(
          (row) => row.kind === 'INSTALLMENT' || conversions.some((item) => item.id === row.id),
        )
        .map((row) => ({
          sequence: conversions.find((item) => item.id === row.id)?.sequence ?? row.sequence,
          promisedOn: row.promisedOn,
        }))
        .sort((left, right) => left.sequence - right.sequence);

      await tx.customerCase.update({
        where: { id: customerCase.id },
        data: {
          cancelledOn: null,
          cancelReason: null,
          expectedRefundAmount: null,
          adjustedRetainerFee: null,
          adjustmentPaidOn: null,
          refundedAmount: null,
          refundCompletedOn: null,
          ...(conversions.length > 0
            ? {
                installmentCount: converted.length,
                firstPaymentOn: converted[0]?.promisedOn ?? customerCase.firstPaymentOn,
              }
            : {}),
        },
      });
      await tx.customer.update({
        where: { id: customer.id },
        data: { statusId: retainedStatus.id, caseTypeId: customerCase.caseTypeId },
      });
      await tx.consultation.create({
        data: {
          customerId: customer.id,
          content: `재수임 · 계약취소(${formatContactDate(customerCase.cancelledOn)})에서 수임으로 전환`,
          nextContactOn: current.nextContactOn,
          nextContactTime: current.nextContactTime,
          actorId: actor.userId,
        },
      });
      return { status: 'ok', id: customer.id };
    });
    return { result, headers };
  } catch (error) {
    console.error('수임으로 다시 전환하지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}
