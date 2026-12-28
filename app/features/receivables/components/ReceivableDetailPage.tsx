import { PencilIcon } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';

import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Skeleton } from '~/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/components/ui/table';
import { CustomerDetailDialog } from '~/features/customers/components/CustomerDetailDialog';
import { installmentScheduleLabel } from '~/features/customers/type';
import { ReceivableAdjustmentDialog } from '~/features/receivables/components/ReceivableAdjustmentDialog';
import { ReceivableInstallmentDeleteDialog } from '~/features/receivables/components/ReceivableInstallmentDeleteDialog';
import { ReceivableInstallmentDialog } from '~/features/receivables/components/ReceivableInstallmentDialog';
import { ReceivablePaymentDialog } from '~/features/receivables/components/ReceivablePaymentDialog';
import { ReceivablePlanMemoSection } from '~/features/receivables/components/ReceivablePlanMemoSection';
import { ReceivableRefundDialog } from '~/features/receivables/components/ReceivableRefundDialog';
import { ReceivableRestoreDialog } from '~/features/receivables/components/ReceivableRestoreDialog';
import { ReceivableScheduleAddDialog } from '~/features/receivables/components/ReceivableScheduleAddDialog';
import { ReceivableStatusBadge } from '~/features/receivables/components/ReceivableStatusBadge';
import { useReceivableDetail } from '~/features/receivables/hooks/useReceivableDetail';
import {
  defaultAdjustedRetainer,
  receivableCashflowDirectionLabels,
} from '~/features/receivables/type';
import { readQueryError } from '~/lib/formError';
import { formatWon } from '~/lib/money';
import { pageAlert, pageSurface } from '~/lib/styles';
import { cn } from '~/lib/utils';

import type { JSX } from 'react';
import type { ReceivableDetail, ReceivablePlanItem } from '~/features/receivables/type';

const summaryFields = [
  { key: 'totalRetainer', label: '총 수임료' },
  { key: 'depositReceived', label: '계약금 누계' },
  { key: 'installmentReceived', label: '회차 수납 누계' },
  { key: 'remainingRetainer', label: '남은 수임료' },
] as const satisfies readonly { key: keyof ReceivableDetail['customer']; label: string }[];

function ReceivableDetailSkeleton(): JSX.Element {
  return (
    <div className="grid gap-5" aria-hidden="true">
      <div className={`${pageSurface} grid gap-5 p-5`}>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
      <div className={`${pageSurface} p-5`}>
        <Skeleton className="h-56 w-full" />
      </div>
      <div className={`${pageSurface} p-5`}>
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  );
}

function CustomerSummary({ detail }: { detail: ReceivableDetail }): JSX.Element {
  const [customerDetailId, setCustomerDetailId] = useState('');

  return (
    <section className={`${pageSurface} grid gap-5 p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-foreground">{detail.customer.name}</h2>
            <Button
              type="button"
              variant="outline"
              size="xs"
              aria-label={`${detail.customer.name} 고객 상세`}
              onClick={() => {
                setCustomerDetailId(detail.customer.id);
              }}
            >
              <PencilIcon />
              수정
            </Button>
            {detail.customer.cancelled ? <Badge variant="destructive">계약취소</Badge> : null}
          </div>
          <p className="text-sm text-muted-foreground">{detail.customer.caseType.name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {detail.customer.cancelled ? (
            <ReceivableAdjustmentDialog
              key={`${detail.customer.adjustedRetainerFee ?? 'default'}:${detail.customer.adjustmentPaidOn ?? ''}`}
              customerId={detail.customer.id}
              adjustedRetainerFee={
                detail.customer.adjustedRetainerFee === null
                  ? String(
                      defaultAdjustedRetainer(
                        detail.customer.totalRetainer,
                        detail.customer.deposit,
                      ),
                    )
                  : String(detail.customer.adjustedRetainerFee)
              }
              paidOn={detail.customer.adjustmentPaidOn ?? ''}
              saved={detail.customer.adjustedRetainerFee !== null}
            />
          ) : (
            <ReceivableScheduleAddDialog
              customerId={detail.customer.id}
              hasDeposit={detail.plans.some((plan) => plan.kind === 'DEPOSIT')}
            />
          )}
          <ReceivablePaymentDialog customerId={detail.customer.id} plans={detail.plans} />
        </div>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {summaryFields.map((field) => {
          const emphasized = field.key === 'remainingRetainer';
          return (
            <div key={field.key} className="rounded-lg bg-muted px-4 py-3">
              <dt className="text-xs text-muted-foreground">{field.label}</dt>
              <dd
                className={cn(
                  'mt-2 font-semibold text-foreground tabular-nums',
                  emphasized ? 'text-2xl' : 'text-lg',
                )}
              >
                {formatWon(detail.customer[field.key])}
              </dd>
            </div>
          );
        })}
      </dl>
      {detail.customer.cancelled ? <CancellationSummary detail={detail} /> : null}
      <CustomerDetailDialog
        customerId={customerDetailId}
        onClose={() => {
          setCustomerDetailId('');
        }}
      />
    </section>
  );
}

function CancellationSummary({ detail }: { detail: ReceivableDetail }): JSX.Element {
  const customer = detail.customer;
  const refundCompleted = customer.refundCompletedOn !== null && customer.refundedAmount !== null;

  return (
    <div className="grid gap-3 rounded-lg border border-border px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-foreground">계약이 취소된 고객입니다.</p>
        <div className="flex flex-wrap items-center gap-3">
          {customer.cancelledOn ? (
            <p className="text-sm text-muted-foreground">
              취소일 <time dateTime={customer.cancelledOn}>{customer.cancelledOn}</time>
            </p>
          ) : null}
          <ReceivableRestoreDialog detail={detail} />
        </div>
      </div>
      {customer.cancelReason ? (
        <p className="text-sm text-muted-foreground">취소 사유 {customer.cancelReason}</p>
      ) : null}
      {customer.expectedRefundAmount !== null ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-foreground">
            환불 예정액{' '}
            <span className="font-semibold tabular-nums">
              {formatWon(customer.expectedRefundAmount)}
            </span>
          </p>
          {refundCompleted ? null : (
            <ReceivableRefundDialog
              key={String(customer.expectedRefundAmount)}
              customerId={customer.id}
              amount={String(customer.expectedRefundAmount)}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

function planScheduledTotal(plans: ReceivablePlanItem[]): number {
  return plans.reduce((sum, plan) => sum + plan.scheduledAmount, 0);
}

function PlanAmountNotice({
  plans,
  totalRetainer,
  previousRefundAmount,
  cancelled,
}: {
  plans: ReceivablePlanItem[];
  totalRetainer: number;
  previousRefundAmount: number;
  cancelled: boolean;
}): JSX.Element | null {
  if (cancelled || plans.length === 0) {
    return null;
  }
  const scheduledTotal = planScheduledTotal(plans);
  const expectedTotal = totalRetainer + previousRefundAmount;
  if (scheduledTotal === expectedTotal) {
    return null;
  }
  const difference = Math.abs(scheduledTotal - expectedTotal);
  const comparison = scheduledTotal > expectedTotal ? '많습니다' : '적습니다';
  const targetLabel =
    previousRefundAmount > 0
      ? `총 수임료와 이전 환불액의 합계 ${formatWon(expectedTotal)}`
      : `총 수임료 ${formatWon(totalRetainer)}`;
  return (
    <p
      role="status"
      className="rounded-xl bg-destructive/10 px-5 py-4 text-sm font-medium text-destructive ring-1 ring-destructive/40"
    >
      예정액 합계 {formatWon(scheduledTotal)}이 {targetLabel}보다 {formatWon(difference)}{' '}
      {comparison}.
    </p>
  );
}

function PlanTable({
  customerId,
  plans,
  totalRetainer,
  previousRefundAmount,
  cancelled,
}: {
  customerId: string;
  plans: ReceivablePlanItem[];
  totalRetainer: number;
  previousRefundAmount: number;
  cancelled: boolean;
}): JSX.Element {
  const [editing, setEditing] = useState<ReceivablePlanItem | null>(null);
  const [deleting, setDeleting] = useState<ReceivablePlanItem | null>(null);

  return (
    <section className="grid gap-3">
      <h2 className="text-base font-semibold text-foreground">회차별 분납계획</h2>
      <div className={`${pageSurface} overflow-hidden`}>
        <Table>
          <caption className="sr-only">회차별 분납계획</caption>
          <TableHeader>
            <TableRow className="border-border hover:bg-card">
              <TableHead className="font-semibold">회차</TableHead>
              <TableHead className="font-semibold">예정일</TableHead>
              <TableHead className="text-right font-semibold">회차 예정액</TableHead>
              <TableHead className="text-right font-semibold">회차 수납액</TableHead>
              <TableHead className="text-right font-semibold">남은 예정액</TableHead>
              <TableHead className="font-semibold">상태</TableHead>
              <TableHead className="font-semibold">관리</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {plans.length > 0 ? (
              plans.map((plan) => {
                const label = installmentScheduleLabel(plan);
                return (
                  <TableRow key={plan.id}>
                    <TableCell>{label}</TableCell>
                    <TableCell>
                      <time dateTime={plan.promisedOn}>{plan.promisedOn}</time>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatWon(plan.scheduledAmount)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatWon(plan.receivedAmount)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right tabular-nums',
                        plan.status === 'OVERDUE' && 'text-destructive',
                      )}
                    >
                      {formatWon(plan.remainingAmount)}
                    </TableCell>
                    <TableCell>
                      <ReceivableStatusBadge status={plan.status} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`${label} 예정일과 예정액 변경`}
                          onClick={() => {
                            setEditing(plan);
                          }}
                        >
                          변경
                        </Button>
                        {plan.receivedAmount === 0 ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`${label} 삭제`}
                            onClick={() => {
                              setDeleting(plan);
                            }}
                          >
                            삭제
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                  등록된 분납 계획이 없습니다.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <PlanAmountNotice
        plans={plans}
        totalRetainer={totalRetainer}
        previousRefundAmount={previousRefundAmount}
        cancelled={cancelled}
      />
      {editing ? (
        <ReceivableInstallmentDialog
          key={editing.id}
          customerId={customerId}
          plan={editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      ) : null}
      <ReceivableInstallmentDeleteDialog
        customerId={customerId}
        plan={deleting}
        onClose={() => {
          setDeleting(null);
        }}
      />
    </section>
  );
}

function PaymentTable({ payments }: { payments: ReceivableDetail['payments'] }): JSX.Element {
  return (
    <section className="grid gap-3">
      <h2 className="text-base font-semibold text-foreground">입/출금 내역</h2>
      <div className={`${pageSurface} overflow-hidden`}>
        <Table>
          <caption className="sr-only">입출금 내역</caption>
          <TableHeader>
            <TableRow className="border-border hover:bg-card">
              <TableHead className="font-semibold">일자</TableHead>
              <TableHead className="font-semibold">입출금</TableHead>
              <TableHead className="font-semibold">구분</TableHead>
              <TableHead className="text-right font-semibold">금액</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.length > 0 ? (
              payments.map((payment) => {
                const outgoing = payment.direction === 'OUT';
                return (
                  <TableRow key={payment.id}>
                    <TableCell>
                      <time dateTime={payment.transactedOn}>{payment.transactedOn}</time>
                    </TableCell>
                    <TableCell className={outgoing ? 'text-destructive' : undefined}>
                      {receivableCashflowDirectionLabels[payment.direction]}
                    </TableCell>
                    <TableCell>{payment.schedule}</TableCell>
                    <TableCell
                      className={cn('text-right tabular-nums', outgoing && 'text-destructive')}
                    >
                      {formatWon(payment.amount)}
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={4} className="h-32 text-center text-muted-foreground">
                  등록된 입출금 내역이 없습니다.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

export function ReceivableDetailPage(): JSX.Element {
  const params = useParams();
  const customerId = params.customerId ?? '';
  const detail = useReceivableDetail(customerId);

  if (customerId === '') {
    return (
      <p role="alert" className={pageAlert}>
        분납 고객을 찾을 수 없습니다.
      </p>
    );
  }

  if (detail.isPending) {
    return <ReceivableDetailSkeleton />;
  }

  if (detail.isError) {
    return (
      <p role="alert" className={pageAlert}>
        {readQueryError(detail.error, '분납 상세를 불러오지 못했습니다.')}
      </p>
    );
  }

  return (
    <div className="grid gap-5">
      <CustomerSummary detail={detail.data} />
      <PlanTable
        customerId={detail.data.customer.id}
        plans={detail.data.plans}
        totalRetainer={detail.data.customer.totalRetainer}
        previousRefundAmount={detail.data.customer.previousRefundAmount}
        cancelled={detail.data.customer.cancelled}
      />
      <ReceivablePlanMemoSection customerId={detail.data.customer.id} />
      <PaymentTable payments={detail.data.payments} />
    </div>
  );
}
