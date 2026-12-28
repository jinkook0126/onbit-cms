import {
  catalogOptionRefSelect,
  toOptionRef,
} from '~/features/customers/api/customerCatalog.server';
import { formatContactDate, seoulToday } from '~/features/customers/api/customerDates.server';
import { readCustomerInstallments } from '~/features/customers/api/customerInstallments.server';
import {
  readAccessibleCustomer,
  resolveCustomerActor,
} from '~/features/customers/api/customerScope.server';
import { installmentScheduleLabel, isCancelledStatus } from '~/features/customers/type';
import { receivableInstallmentStatus } from '~/features/receivables/type';
import { prisma } from '~/lib/db.server';
import { errorCodeLabel } from '~/lib/error.server';

import type { InstallmentListItem } from '~/features/customers/type';
import type {
  ReceivableCustomerSummary,
  ReceivablePaymentItem,
  ReceivablePlanItem,
} from '~/features/receivables/type';

export type ReceivableDetailResult =
  | {
      status: 'ok';
      customer: ReceivableCustomerSummary;
      plans: ReceivablePlanItem[];
      payments: ReceivablePaymentItem[];
    }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'not-found' }
  | { status: 'failed' };

function summarizeInstallments(
  retainerFee: number,
  installments: InstallmentListItem[],
  previousRefunds: number,
): Pick<
  ReceivableCustomerSummary,
  'depositReceived' | 'installmentReceived' | 'remainingRetainer'
> {
  let depositReceived = 0;
  let installmentReceived = 0;
  for (const installment of installments) {
    if (installment.kind === 'DEPOSIT') {
      depositReceived += installment.receivedAmount;
    } else if (installment.kind === 'INSTALLMENT') {
      installmentReceived += installment.receivedAmount;
    }
  }
  return {
    depositReceived,
    installmentReceived,
    remainingRetainer: Math.max(
      retainerFee - depositReceived - installmentReceived + previousRefunds,
      0,
    ),
  };
}

export async function readReceivableDetail(
  request: Request,
  customerId: string,
): Promise<{ result: ReceivableDetailResult; headers: Headers }> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status !== 'ok') {
    return { result: actor, headers };
  }

  try {
    const customer = await readAccessibleCustomer(actor, customerId);
    if (!customer) {
      return { result: { status: 'not-found' }, headers };
    }
    const customerCase = await prisma.customerCase.findUnique({
      where: { customerId: customer.id },
      select: {
        caseType: { select: catalogOptionRefSelect },
        retainerFee: true,
        deposit: true,
        cancelledOn: true,
        cancelReason: true,
        expectedRefundAmount: true,
        refundedAmount: true,
        refundCompletedOn: true,
        adjustedRetainerFee: true,
        adjustmentPaidOn: true,
        cancellationHistory: {
          where: { refundCompletedOn: { not: null }, refundedAmount: { not: null } },
          select: { id: true, refundedAmount: true, refundCompletedOn: true },
        },
      },
    });
    if (!customerCase) {
      return { result: { status: 'not-found' }, headers };
    }
    const installments = await readCustomerInstallments(customer.id);
    if (installments === null) {
      return { result: { status: 'failed' }, headers };
    }
    const today = seoulToday();
    const plans = installments.map((installment) => {
      const remainingAmount = Math.max(installment.scheduledAmount - installment.receivedAmount, 0);
      return {
        id: installment.id,
        kind: installment.kind,
        sequence: installment.sequence,
        promisedOn: installment.promisedOn,
        scheduledAmount: installment.scheduledAmount,
        receivedAmount: installment.receivedAmount,
        remainingAmount,
        status: receivableInstallmentStatus(installment.promisedOn, remainingAmount, today),
      };
    });
    const paymentRows = await prisma.installmentPayment.findMany({
      where: { installment: { customerCase: { customerId: customer.id } } },
      select: {
        id: true,
        amount: true,
        paidOn: true,
        installment: { select: { kind: true, sequence: true } },
      },
      orderBy: [{ paidOn: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    });
    const payments: ReceivablePaymentItem[] = paymentRows.map((payment) => ({
      id: payment.id,
      transactedOn: formatContactDate(payment.paidOn),
      direction: 'IN',
      schedule: installmentScheduleLabel(payment.installment),
      amount: payment.amount,
    }));
    if (customerCase.refundCompletedOn !== null && customerCase.refundedAmount !== null) {
      payments.push({
        id: `refund-${customer.id}`,
        transactedOn: formatContactDate(customerCase.refundCompletedOn),
        direction: 'OUT',
        schedule: '환불',
        amount: customerCase.refundedAmount,
      });
    }
    let previousRefunds = 0;
    for (const history of customerCase.cancellationHistory) {
      if (history.refundCompletedOn !== null && history.refundedAmount !== null) {
        previousRefunds += history.refundedAmount;
        payments.push({
          id: `refund-${history.id}`,
          transactedOn: formatContactDate(history.refundCompletedOn),
          direction: 'OUT',
          schedule: '환불',
          amount: history.refundedAmount,
        });
      }
    }
    payments.sort((left, right) => {
      if (left.transactedOn !== right.transactedOn) {
        return left.transactedOn < right.transactedOn ? 1 : -1;
      }
      if (left.direction !== right.direction) {
        return left.direction === 'OUT' ? -1 : 1;
      }
      return left.id < right.id ? 1 : -1;
    });
    const received = summarizeInstallments(customerCase.retainerFee, installments, previousRefunds);
    return {
      result: {
        status: 'ok',
        customer: {
          id: customer.id,
          name: customer.name,
          caseType: toOptionRef(customerCase.caseType),
          totalRetainer: customerCase.retainerFee,
          deposit: customerCase.deposit,
          depositReceived: received.depositReceived,
          installmentReceived: received.installmentReceived,
          remainingRetainer: received.remainingRetainer,
          cancelled: isCancelledStatus(customer.status.code) && customerCase.cancelledOn !== null,
          cancelledOn: customerCase.cancelledOn
            ? formatContactDate(customerCase.cancelledOn)
            : null,
          cancelReason: customerCase.cancelReason,
          expectedRefundAmount: customerCase.expectedRefundAmount,
          refundedAmount: customerCase.refundedAmount,
          previousRefundAmount: previousRefunds,
          refundCompletedOn: customerCase.refundCompletedOn
            ? formatContactDate(customerCase.refundCompletedOn)
            : null,
          adjustedRetainerFee: customerCase.adjustedRetainerFee,
          adjustmentPaidOn: customerCase.adjustmentPaidOn
            ? formatContactDate(customerCase.adjustmentPaidOn)
            : null,
        },
        plans,
        payments,
      },
      headers,
    };
  } catch (error) {
    console.error('분납 상세를 불러오지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}
