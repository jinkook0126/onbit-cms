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
import { ContractScheduleEditor } from '~/features/contracts/components/ContractScheduleEditor';
import { useContractAction } from '~/features/contracts/hooks/useContracts';
import {
  calculateContractBalance,
  contractToday,
  fromScheduleDrafts,
  scheduleDraftError,
  splitContractSchedule,
  toScheduleDrafts,
} from '~/features/contracts/type';
import { formatWon } from '~/lib/money';
import { fieldLabel } from '~/lib/styles';

import type { JSX } from 'react';
import type { ContractAction, ContractDetail } from '~/features/contracts/type';

type ContractChangeDialogProps = {
  contract: ContractDetail;
  mode: 'restore' | 'fee' | 'reschedule';
  onClose: () => void;
};

const titles = {
  restore: '재수임',
  fee: '총수임료 변경 요청',
  reschedule: '잔액 분납 일정 재등록',
};

const descriptions = {
  restore:
    '기존 고객의 최초 계약일과 이전 이력을 유지하고 남은 금액으로 새 분납 일정을 등록합니다.',
  fee: '회사 관리자가 승인하면 변경됩니다. 승인 전까지 기존 금액과 분납 일정이 유지됩니다.',
  reschedule: '현재 잔액에 맞춰 미납 일정을 다시 등록합니다. 기존 미납 일정은 이력으로 보존됩니다.',
};

function submitLabel(pending: boolean, changedFee: boolean): string {
  if (pending) {
    return '처리 중...';
  }
  return changedFee ? '승인 요청' : '저장';
}

export function ContractChangeDialog({
  contract,
  mode,
  onClose,
}: ContractChangeDialogProps): JSX.Element {
  const id = useId();
  const initialDate = contractToday();
  const [restoredOn, setRestoredOn] = useState(
    contract.cancellation && contract.cancellation.cancelledOn > initialDate
      ? contract.cancellation.cancelledOn
      : initialDate,
  );
  const [amount, setAmount] = useState(String(contract.retainerFee));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [schedule, setSchedule] = useState(() => {
    if (mode === 'restore') {
      return toScheduleDrafts(splitContractSchedule(contract.balance, restoredOn, 1));
    }
    if (contract.activeSchedule.length > 0) {
      return toScheduleDrafts(contract.activeSchedule);
    }
    return toScheduleDrafts(splitContractSchedule(contract.balance, initialDate, 1));
  });
  const mutation = useContractAction(contract.customerId, onClose);
  const total = /^\d+$/.test(amount) ? Number(amount) : 0;
  const balance =
    mode === 'reschedule'
      ? contract.balance
      : calculateContractBalance(total, contract.netReceived);
  const settlement = Math.max(contract.netReceived - total, 0);
  const changedFee = mode !== 'reschedule' && total !== contract.retainerFee;
  const showSchedule = mode !== 'fee' || !contract.cancelled;

  function changeAmount(value: string): void {
    const digits = value.replace(/\D/g, '').slice(0, 10);
    setAmount(digits);
    const nextBalance = calculateContractBalance(Number(digits || 0), contract.netReceived);
    const first = schedule[0]?.promisedOn || (mode === 'restore' ? restoredOn : initialDate);
    setSchedule(
      toScheduleDrafts(splitContractSchedule(nextBalance, first, Math.max(schedule.length, 1))),
    );
  }

  function submit(): void {
    setError(undefined);
    if (mode !== 'reschedule' && (amount === '' || total > 2_000_000_000)) {
      setError('총수임료는 0 이상 20억 원 이하의 정수로 입력하세요.');
      return;
    }
    if (mode === 'fee' && !changedFee) {
      setError('현재 총수임료와 다른 금액을 입력하세요.');
      return;
    }
    if (mode === 'restore' && restoredOn === '') {
      setError('재수임일을 입력하세요.');
      return;
    }
    if ((mode !== 'restore' || changedFee) && reason.trim() === '') {
      setError('사유를 입력하세요.');
      return;
    }
    if (showSchedule) {
      const scheduleError = scheduleDraftError(schedule, balance);
      if (scheduleError) {
        setError(scheduleError);
        return;
      }
    }
    const items = fromScheduleDrafts(balance > 0 ? schedule : []);
    let action: ContractAction;
    if (mode === 'restore') {
      action = {
        action: 'restore',
        restoredOn,
        amount: total,
        reason: reason.trim(),
        schedule: items,
      };
    } else if (mode === 'fee') {
      action = {
        action: 'request-fee',
        amount: total,
        reason: reason.trim(),
        ...(contract.cancelled ? {} : { schedule: items }),
      };
    } else {
      action = { action: 'reschedule', schedule: items, reason: reason.trim() };
    }
    mutation.submit(action);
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
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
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
            <DialogTitle>{titles[mode]}</DialogTitle>
            <DialogDescription>{descriptions[mode]}</DialogDescription>
          </DialogHeader>

          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-muted p-3 sm:grid-cols-3">
            <div>
              <dt className={fieldLabel}>최초 계약일</dt>
              <dd>{contract.contractedOn}</dd>
            </div>
            <div>
              <dt className={fieldLabel}>기존 수납액</dt>
              <dd>{formatWon(contract.receivedAmount)}</dd>
            </div>
            <div>
              <dt className={fieldLabel}>실제 환불액</dt>
              <dd>{formatWon(contract.refundedAmount)}</dd>
            </div>
          </dl>

          {mode === 'restore' && contract.pendingRefunds.length > 0 ? (
            <div role="status" className="rounded-lg border border-border p-3 text-sm">
              <p className="font-medium">미처리 환불이 있습니다.</p>
              {contract.pendingRefunds.map((refund) => (
                <p key={refund.id}>
                  {refund.cancelledOn} 계약취소 · 환불 예정액{' '}
                  {formatWon(refund.expectedRefundAmount)}
                </p>
              ))}
              <p className="text-muted-foreground">
                환불 예정액은 실제 환불에 포함되지 않습니다. 재수임 후에도 미처리 환불로 남습니다.
              </p>
            </div>
          ) : null}

          {mode === 'restore' ? (
            <div className="grid gap-2">
              <Label htmlFor={`${id}-restored`} className={fieldLabel}>
                재수임일
              </Label>
              <Input
                id={`${id}-restored`}
                type="date"
                value={restoredOn}
                disabled={mutation.isPending}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  const previous = restoredOn;
                  setRestoredOn(next);
                  setSchedule((rows) =>
                    rows.map((row) =>
                      row.promisedOn === previous || row.promisedOn < next
                        ? { ...row, promisedOn: next }
                        : row,
                    ),
                  );
                }}
              />
            </div>
          ) : null}

          {mode !== 'reschedule' ? (
            <div className="grid gap-2">
              <Label htmlFor={`${id}-amount`} className={fieldLabel}>
                {mode === 'restore' ? '적용 총수임료' : '변경 희망 총수임료'}
              </Label>
              <Input
                id={`${id}-amount`}
                inputMode="numeric"
                value={amount}
                disabled={mutation.isPending}
                onChange={(event) => {
                  changeAmount(event.currentTarget.value);
                }}
              />
            </div>
          ) : null}

          <p className="font-medium">
            분납 잔액 {formatWon(balance)}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              총수임료 - (기존 수납액 - 실제 환불액)
            </span>
          </p>
          {settlement > 0 ? (
            <p role="status" className="text-sm text-destructive">
              수납액이 총수임료를 초과합니다. 별도 정산 대상 {formatWon(settlement)}
            </p>
          ) : null}
          {mode === 'restore' && changedFee ? (
            <p className="text-sm text-muted-foreground">
              총수임료를 변경하면 회사 관리자가 승인한 후 재수임됩니다.
            </p>
          ) : null}

          {showSchedule ? (
            <ContractScheduleEditor
              value={schedule}
              onChange={setSchedule}
              balance={balance}
              disabled={mutation.isPending}
              defaultDate={mode === 'restore' ? restoredOn : initialDate}
            />
          ) : null}

          <div className="grid gap-2">
            <Label htmlFor={`${id}-reason`} className={fieldLabel}>
              {mode === 'restore' && !changedFee ? '사유 (선택)' : '사유'}
            </Label>
            <Textarea
              id={`${id}-reason`}
              value={reason}
              maxLength={500}
              rows={2}
              disabled={mutation.isPending}
              onChange={(event) => {
                setReason(event.currentTarget.value);
              }}
            />
          </div>

          {error || mutation.error ? (
            <p role="alert" className="text-sm text-destructive">
              {error ?? mutation.error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={mutation.isPending} onClick={onClose}>
              닫기
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {submitLabel(mutation.isPending, changedFee)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
