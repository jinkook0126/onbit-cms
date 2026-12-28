import { useState } from 'react';

import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Skeleton } from '~/components/ui/skeleton';
import { ContractChangeDialog } from '~/features/contracts/components/ContractChangeDialog';
import { ContractTransactionDialog } from '~/features/contracts/components/ContractTransactionDialog';
import { RetainerApprovalCard } from '~/features/contracts/components/RetainerApprovalCard';
import { useContractDetail } from '~/features/contracts/hooks/useContracts';
import {
  contractAuditActionLabels,
  contractAuditResultLabels,
  contractTransactionLabels,
  formatContractTime,
} from '~/features/contracts/type';
import { readQueryError } from '~/lib/formError';
import { formatWon } from '~/lib/money';
import { fieldLabel } from '~/lib/styles';

import type { JSX } from 'react';
import type { ContractTransactionTarget } from '~/features/contracts/components/ContractTransactionDialog';
import type { ContractDetail } from '~/features/contracts/type';

function SummaryItem({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="grid content-start gap-1">
      <dt className={fieldLabel}>{label}</dt>
      <dd className="text-sm font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function refundText(
  expected: number,
  completed: number | null,
  voided: boolean,
  dismissed = false,
): string {
  if (voided) {
    return '환불 기록 취소';
  }
  if (completed !== null) {
    return `환불 완료 ${formatWon(completed)}`;
  }
  if (dismissed) {
    return '환불 없이 종료';
  }
  if (expected > 0) {
    return `환불 예정 ${formatWon(expected)}`;
  }
  return '환불 없음';
}

function ContractContent({ contract }: { contract: ContractDetail }): JSX.Element {
  const [change, setChange] = useState<'restore' | 'fee' | 'reschedule' | null>(null);
  const [transaction, setTransaction] = useState<ContractTransactionTarget | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const pendingRequest = contract.requests.find((request) => request.status === 'PENDING');
  const currentClosed = contract.closedInstallments.reduce((sum, row) => {
    if (
      contract.cancellation &&
      row.closedReason === '계약취소' &&
      row.closedOn === contract.cancellation.cancelledOn
    ) {
      return sum + row.closedAmount;
    }
    return sum;
  }, 0);

  return (
    <section className="grid gap-4 rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">계약 및 정산</h3>
        <div className="flex flex-wrap gap-2">
          {contract.cancelled ? (
            <Button
              type="button"
              size="sm"
              disabled={pendingRequest !== undefined}
              onClick={() => {
                setChange('restore');
              }}
            >
              재수임
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pendingRequest !== undefined}
            onClick={() => {
              setChange('fee');
            }}
          >
            총수임료 변경 요청
          </Button>
          {!contract.cancelled ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setChange('reschedule');
              }}
            >
              잔액 분납 재등록
            </Button>
          ) : null}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryItem label="최초 계약일" value={contract.contractedOn} />
        {contract.restoredOn ? (
          <SummaryItem label="최근 재수임일" value={contract.restoredOn} />
        ) : null}
        <SummaryItem label="총수임료" value={formatWon(contract.retainerFee)} />
        <SummaryItem label="수납액" value={formatWon(contract.receivedAmount)} />
        <SummaryItem label="환불 완료액" value={formatWon(contract.refundedAmount)} />
        <SummaryItem label="수입액" value={formatWon(contract.netReceived)} />
        <SummaryItem
          label={contract.cancelled ? '계약 잔액' : '남은 수임료'}
          value={formatWon(contract.balance)}
        />
        {contract.cancelled ? (
          <SummaryItem label="미수납 종료액" value={formatWon(currentClosed)} />
        ) : null}
        <SummaryItem label="환불 예정액" value={formatWon(contract.expectedRefundAmount)} />
      </dl>

      {contract.settlementAmount > 0 ? (
        <p role="status" className="rounded-lg bg-muted p-3 text-sm font-medium text-destructive">
          별도 정산 대상 {formatWon(contract.settlementAmount)} · 인정 수납액이 총수임료를
          초과했습니다. 분납/입금 내역에서 환불로 정산할 수 있습니다.
        </p>
      ) : null}

      {contract.cancellation ? (
        <div className="grid gap-1 text-sm">
          <p>
            계약취소 {contract.cancellation.cancelledOn} · {contract.cancellation.reason}
          </p>
          <p className="text-muted-foreground">
            {refundText(
              contract.cancellation.expectedRefundAmount,
              contract.cancellation.refundedAmount,
              contract.cancellation.refundVoided,
              contract.cancellation.refundDismissed,
            )}
          </p>
        </div>
      ) : null}

      {contract.pendingRefunds.map((refund) => (
        <div
          key={refund.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3 text-sm"
        >
          <span>
            미처리 환불 · {refund.cancelledOn} 계약취소 · 환불 예정{' '}
            {formatWon(refund.expectedRefundAmount)}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setTransaction({ kind: 'refund', refund, operation: 'COMPLETE' });
              }}
            >
              환불 완료
            </Button>
            {contract.isAdmin ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setTransaction({ kind: 'refund', refund, operation: 'DISMISS' });
                }}
              >
                환불 없이 종료
              </Button>
            ) : null}
          </div>
        </div>
      ))}

      {pendingRequest ? (
        <div className="grid gap-2 rounded-lg bg-muted p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>
              <Badge variant="outline">승인 대기</Badge> 총수임료{' '}
              {formatWon(pendingRequest.previousAmount)} →{' '}
              {formatWon(pendingRequest.requestedAmount)} · {pendingRequest.requestedBy} ·{' '}
              {pendingRequest.reason}
            </p>
            {contract.isAdmin ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setReviewing((value) => !value);
                }}
              >
                {reviewing ? '검토 닫기' : '검토'}
              </Button>
            ) : null}
          </div>
          {contract.isAdmin && reviewing ? (
            <RetainerApprovalCard
              key={`${pendingRequest.id}:${pendingRequest.currentRequestedBalance}`}
              request={pendingRequest}
            />
          ) : null}
        </div>
      ) : null}

      {contract.correctionRequests.map((request) => (
        <div
          key={request.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3 text-sm"
        >
          <span>
            {contractAuditActionLabels[request.action] ?? request.action} 요청 ·{' '}
            {formatWon(request.beforeAmount ?? 0)} → {formatWon(request.afterAmount ?? 0)} ·{' '}
            {request.requestedBy} · {request.reason}
          </span>
          {contract.isAdmin ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setTransaction({ kind: 'review', request });
              }}
            >
              검토
            </Button>
          ) : (
            <Badge variant="outline">승인 대기</Badge>
          )}
        </div>
      ))}

      <details className="text-sm">
        <summary className="cursor-pointer font-medium">
          수납·환불 거래 ({contract.transactions.length})
        </summary>
        <ul className="mt-3 grid gap-2">
          {contract.transactions.length === 0 ? (
            <li className="text-muted-foreground">거래 내역이 없습니다.</li>
          ) : null}
          {contract.transactions.map((row) => (
            <li
              key={`${row.type}:${row.id}`}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2"
            >
              <span className={row.voided ? 'text-muted-foreground line-through' : undefined}>
                {row.date} · {contractTransactionLabels[row.type]} · {formatWon(row.amount)}
                {row.voided ? ' · 취소됨' : ''}
              </span>
              {!row.voided ? (
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      setTransaction({
                        kind: 'transaction',
                        transaction: row,
                        operation: 'CORRECT',
                      });
                    }}
                  >
                    {contract.isAdmin ? '정정' : '정정 요청'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      setTransaction({ kind: 'transaction', transaction: row, operation: 'VOID' });
                    }}
                  >
                    {contract.isAdmin ? '거래 취소' : '취소 요청'}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </details>

      <details className="text-sm">
        <summary className="cursor-pointer font-medium">
          계약 및 종료된 분납 이력
          {contract.restoredOn ? ` · 최근 재수임 ${contract.restoredOn}` : ''}
        </summary>
        <div className="mt-3 grid gap-3">
          {contract.cancellations.length === 0 && contract.closedInstallments.length === 0 ? (
            <p className="text-muted-foreground">이전 계약 이력이 없습니다.</p>
          ) : null}
          {contract.cancellations.map((row) => (
            <p key={row.id}>
              계약취소 {row.cancelledOn} · {row.reason} ·{' '}
              {refundText(row.expectedRefundAmount, row.refundedAmount, row.refundVoided)}
              {row.restoredOn ? ` · 재수임 ${row.restoredOn}` : ''}
            </p>
          ))}
          {contract.closedInstallments.map((row) => (
            <p key={row.id} className="text-muted-foreground">
              {row.label} · 예정일 {row.promisedOn} · 예정액 {formatWon(row.scheduledAmount)} ·
              수납액 {formatWon(row.receivedAmount)} · 미수납 종료 {formatWon(row.closedAmount)} ·{' '}
              {row.closedOn} {row.closedReason}
            </p>
          ))}
        </div>
      </details>

      <details className="text-sm">
        <summary className="cursor-pointer font-medium">
          변경 및 정정 이력 ({contract.audits.length})
        </summary>
        <ul className="mt-3 grid gap-2">
          {contract.audits.length === 0 ? (
            <li className="text-muted-foreground">변경 이력이 없습니다.</li>
          ) : null}
          {contract.audits.map((row) => (
            <li key={row.id} className="grid gap-1 border-b border-border pb-2">
              <p className="font-medium">
                {contractAuditActionLabels[row.action] ?? row.action} ·{' '}
                {contractAuditResultLabels[row.result] ?? row.result}
                {row.beforeAmount !== null || row.afterAmount !== null
                  ? ` · ${formatWon(row.beforeAmount ?? 0)} → ${formatWon(row.afterAmount ?? 0)}`
                  : ''}
              </p>
              {row.beforeOn !== row.afterOn && (row.beforeOn || row.afterOn) ? (
                <p className="text-muted-foreground">
                  날짜 {row.beforeOn ?? '-'} → {row.afterOn ?? '-'}
                </p>
              ) : null}
              <p className="whitespace-pre-wrap">사유: {row.reason}</p>
              <p className="text-xs text-muted-foreground">
                요청자 {row.requestedBy} · 처리자 {row.processedBy ?? '-'} ·{' '}
                {formatContractTime(row.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      </details>

      {change ? (
        <ContractChangeDialog
          contract={contract}
          mode={change}
          onClose={() => {
            setChange(null);
          }}
        />
      ) : null}
      {transaction ? (
        <ContractTransactionDialog
          contract={contract}
          target={transaction}
          onClose={() => {
            setTransaction(null);
          }}
        />
      ) : null}
    </section>
  );
}

export function ContractManagementSection({ customerId }: { customerId: string }): JSX.Element {
  const contract = useContractDetail(customerId);
  if (contract.isPending) {
    return <Skeleton className="h-24 w-full" />;
  }
  if (contract.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {readQueryError(contract.error, '계약 정보를 불러오지 못했습니다.')}
      </p>
    );
  }
  return <ContractContent key={customerId} contract={contract.data} />;
}
