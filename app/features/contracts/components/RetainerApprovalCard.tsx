import { useId, useState } from 'react';

import { Button } from '~/components/ui/button';
import { Label } from '~/components/ui/label';
import { Textarea } from '~/components/ui/textarea';
import { ContractScheduleEditor } from '~/features/contracts/components/ContractScheduleEditor';
import { useRetainerReview } from '~/features/contracts/hooks/useContracts';
import {
  formatContractTime,
  fromScheduleDrafts,
  retainerChangeSourceLabels,
  scheduleDraftError,
  toScheduleDrafts,
} from '~/features/contracts/type';
import { formatWon } from '~/lib/money';
import { fieldLabel } from '~/lib/styles';

import type { JSX } from 'react';
import type { RetainerChangeView } from '~/features/contracts/type';

export function RetainerApprovalCard({ request }: { request: RetainerChangeView }): JSX.Element {
  const id = useId();
  const [schedule, setSchedule] = useState(() => toScheduleDrafts(request.suggestedSchedule));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const review = useRetainerReview(request.id, () => {
    setError(undefined);
  });
  const needsSchedule =
    !request.cancelled || request.source === 'RESTORE' || request.source === 'ADJUSTMENT';

  function approve(): void {
    if (needsSchedule) {
      const message = scheduleDraftError(schedule, request.currentRequestedBalance);
      if (message) {
        setError(message);
        return;
      }
      review.submit({
        decision: 'APPROVED',
        note: note.trim(),
        schedule: fromScheduleDrafts(request.currentRequestedBalance > 0 ? schedule : []),
      });
      return;
    }
    review.submit({ decision: 'APPROVED', note: note.trim() });
  }

  function reject(): void {
    if (note.trim() === '') {
      setError('반려 사유를 입력하세요.');
      return;
    }
    setError(undefined);
    review.submit({ decision: 'REJECTED', note: note.trim() });
  }

  return (
    <article className="grid gap-4 rounded-xl border border-border p-4">
      <div>
        <h3 className="font-semibold">
          {request.customerName} · {retainerChangeSourceLabels[request.source] ?? request.source}
        </h3>
        <p className="text-xs text-muted-foreground">
          요청자 {request.requestedBy} · {formatContractTime(request.createdAt)}
        </p>
      </div>
      <p className="text-sm whitespace-pre-wrap">사유: {request.reason}</p>
      <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted p-3 text-sm">
        <div>
          <dt className={fieldLabel}>변경 전 총수임료</dt>
          <dd className="font-medium">{formatWon(request.previousAmount)}</dd>
        </div>
        <div>
          <dt className={fieldLabel}>변경 후 총수임료</dt>
          <dd className="font-medium">{formatWon(request.requestedAmount)}</dd>
        </div>
        <div>
          <dt className={fieldLabel}>변경 전 잔액</dt>
          <dd className="font-medium">{formatWon(request.currentBalance)}</dd>
        </div>
        <div>
          <dt className={fieldLabel}>변경 후 잔액</dt>
          <dd className="font-medium">{formatWon(request.currentRequestedBalance)}</dd>
        </div>
        <div>
          <dt className={fieldLabel}>인정 수납액</dt>
          <dd className="font-medium">{formatWon(request.currentNetReceived)}</dd>
        </div>
        {request.restoredOn ? (
          <div>
            <dt className={fieldLabel}>재수임일</dt>
            <dd className="font-medium">{request.restoredOn}</dd>
          </div>
        ) : null}
      </dl>
      {request.settlementAmount > 0 ? (
        <p className="text-sm text-destructive">
          별도 정산 대상 {formatWon(request.settlementAmount)}
        </p>
      ) : null}
      {needsSchedule ? (
        <ContractScheduleEditor
          value={schedule}
          onChange={setSchedule}
          balance={request.currentRequestedBalance}
          disabled={review.isPending}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          계약취소 상태이므로 총수임료만 변경하고 미납 일정은 종료 상태로 유지합니다.
        </p>
      )}
      <div className="grid gap-2">
        <Label htmlFor={id} className={fieldLabel}>
          검토 의견 (반려 시 필수)
        </Label>
        <Textarea
          id={id}
          rows={2}
          maxLength={500}
          value={note}
          disabled={review.isPending}
          onChange={(event) => {
            setNote(event.currentTarget.value);
          }}
        />
      </div>
      {error || review.error ? (
        <p role="alert" className="text-sm text-destructive">
          {error ?? review.error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={review.isPending} onClick={reject}>
          반려
        </Button>
        <Button type="button" disabled={review.isPending} onClick={approve}>
          승인
        </Button>
      </div>
    </article>
  );
}
