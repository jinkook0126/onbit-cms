import { useId, useState } from 'react';

import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { Textarea } from '~/components/ui/textarea';
import { useContractAction } from '~/features/contracts/hooks/useContracts';
import { contractToday, contractTransactionLabels } from '~/features/contracts/type';
import { formatWon } from '~/lib/money';
import { fieldLabel } from '~/lib/styles';

import type { JSX } from 'react';
import type {
  ContractAction,
  ContractAuditView,
  ContractDetail,
  ContractPendingRefund,
  ContractTransaction,
} from '~/features/contracts/type';

export type ContractTransactionTarget =
  | { kind: 'transaction'; transaction: ContractTransaction; operation: 'CORRECT' | 'VOID' }
  | { kind: 'refund'; refund: ContractPendingRefund; operation: 'COMPLETE' | 'DISMISS' }
  | { kind: 'review'; request: ContractAuditView };

function titleOf(target: ContractTransactionTarget, isAdmin: boolean): string {
  if (target.kind === 'transaction') {
    const name = target.operation === 'VOID' ? '거래 취소' : '거래 정정';
    return isAdmin ? name : `${name} 요청`;
  }
  if (target.kind === 'refund') {
    return target.operation === 'COMPLETE' ? '환불 완료' : '환불 없이 예정 환불 종료';
  }
  return '거래 정정 요청 검토';
}

export function ContractTransactionDialog({
  contract,
  target,
  onClose,
}: {
  contract: ContractDetail;
  target: ContractTransactionTarget;
  onClose: () => void;
}): JSX.Element {
  const id = useId();
  const mutation = useContractAction(contract.customerId, onClose);
  const [amount, setAmount] = useState(() => {
    if (target.kind === 'transaction') {
      return String(target.transaction.amount);
    }
    if (target.kind === 'refund') {
      return String(target.refund.expectedRefundAmount);
    }
    return '';
  });
  const [date, setDate] = useState(
    target.kind === 'transaction' ? target.transaction.date : contractToday(),
  );
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();

  const editableAmount =
    (target.kind === 'transaction' && target.operation === 'CORRECT') ||
    (target.kind === 'refund' && target.operation === 'COMPLETE');
  const needsReason = !(target.kind === 'refund' && target.operation === 'COMPLETE');

  function submit(decision: 'APPROVED' | 'REJECTED' = 'APPROVED'): void {
    setError(undefined);
    if (editableAmount && (!/^\d+$/.test(amount) || date === '')) {
      setError('금액과 날짜를 입력하세요.');
      return;
    }
    if (
      needsReason &&
      reason.trim() === '' &&
      !(target.kind === 'review' && decision === 'APPROVED')
    ) {
      setError('사유를 입력하세요.');
      return;
    }
    let action: ContractAction;
    if (target.kind === 'transaction') {
      action = {
        action: 'correct',
        transactionType: target.transaction.type,
        transactionId: target.transaction.id,
        operation: target.operation,
        amount: target.operation === 'VOID' ? 0 : Number(amount),
        date,
        reason: reason.trim(),
      };
    } else if (target.kind === 'refund') {
      action =
        target.operation === 'COMPLETE'
          ? {
              action: 'complete-refund',
              refundId: target.refund.id,
              amount: Number(amount),
              date,
            }
          : { action: 'dismiss-refund', refundId: target.refund.id, reason: reason.trim() };
    } else {
      action = {
        action: 'review-correction',
        requestId: target.request.id,
        decision,
        note: reason.trim(),
      };
    }
    mutation.submit(action);
  }

  let summary: JSX.Element;
  if (target.kind === 'transaction') {
    summary = (
      <p>
        {contractTransactionLabels[target.transaction.type]} · {target.transaction.date} ·{' '}
        {formatWon(target.transaction.amount)}
      </p>
    );
  } else if (target.kind === 'refund') {
    summary = (
      <p>
        {target.refund.cancelledOn} 계약취소 · 환불 예정액{' '}
        {formatWon(target.refund.expectedRefundAmount)}
      </p>
    );
  } else {
    summary = (
      <div className="grid gap-1">
        <p>
          요청자 {target.request.requestedBy} · {formatWon(target.request.beforeAmount ?? 0)} →{' '}
          {formatWon(target.request.afterAmount ?? 0)}
        </p>
        <p>
          {target.request.beforeOn} → {target.request.afterOn}
        </p>
        <p>사유: {target.request.reason}</p>
      </div>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) {
          onClose();
        }
      }}
    >
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
        showCloseButton={!mutation.isPending}
      >
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{titleOf(target, contract.isAdmin)}</DialogTitle>
            <DialogDescription>
              {target.kind === 'refund'
                ? '실제 환불 완료액만 지급일에 수입에서 차감됩니다.'
                : '원본 거래와 처리 이력은 보존됩니다.'}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg bg-muted p-3 text-sm">{summary}</div>
          {editableAmount ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-amount`} className={fieldLabel}>
                  금액
                </Label>
                <Input
                  id={`${id}-amount`}
                  inputMode="numeric"
                  value={amount}
                  disabled={mutation.isPending}
                  onChange={(event) => {
                    setAmount(event.currentTarget.value.replace(/\D/g, '').slice(0, 10));
                  }}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-date`} className={fieldLabel}>
                  날짜
                </Label>
                <Input
                  id={`${id}-date`}
                  type="date"
                  value={date}
                  disabled={mutation.isPending}
                  onChange={(event) => {
                    setDate(event.currentTarget.value);
                  }}
                />
              </div>
            </div>
          ) : null}
          {needsReason ? (
            <div className="grid gap-2">
              <Label htmlFor={`${id}-reason`} className={fieldLabel}>
                사유
              </Label>
              <Textarea
                id={`${id}-reason`}
                rows={2}
                maxLength={500}
                value={reason}
                disabled={mutation.isPending}
                onChange={(event) => {
                  setReason(event.currentTarget.value);
                }}
              />
            </div>
          ) : null}
          {error || mutation.error ? (
            <p role="alert" className="text-sm text-destructive">
              {error ?? mutation.error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
              닫기
            </Button>
            {target.kind === 'review' ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() => {
                    submit('REJECTED');
                  }}
                >
                  반려
                </Button>
                <Button type="submit" disabled={mutation.isPending}>
                  승인
                </Button>
              </>
            ) : (
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? '처리 중...' : '저장'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
