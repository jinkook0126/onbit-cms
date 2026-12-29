import { useId, useState } from 'react';

import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { contractToday, splitContractSchedule, toScheduleDrafts } from '~/features/contracts/type';
import { formatWon } from '~/lib/money';
import { fieldLabel } from '~/lib/styles';

import type { JSX } from 'react';
import type { ContractScheduleDraft } from '~/features/contracts/type';

type ContractScheduleEditorProps = {
  value: ContractScheduleDraft[];
  onChange: (value: ContractScheduleDraft[]) => void;
  balance: number;
  disabled?: boolean;
  defaultDate?: string;
};

export function ContractScheduleEditor({
  value,
  onChange,
  balance,
  disabled = false,
  defaultDate,
}: ContractScheduleEditorProps): JSX.Element {
  const countId = useId();
  const [count, setCount] = useState(String(Math.max(value.length, 1)));
  const sum = value.reduce((total, item) => total + (Number(item.amount) || 0), 0);

  function update(key: string, patch: Partial<ContractScheduleDraft>): void {
    onChange(value.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function generate(): void {
    const size = Number(count);
    if (!Number.isInteger(size) || size < 1 || size > 120) {
      return;
    }
    const first =
      [value[0]?.promisedOn, defaultDate].find((date) => date !== undefined && date !== '') ??
      contractToday();
    onChange(toScheduleDrafts(splitContractSchedule(balance, first, size)));
  }

  if (balance <= 0) {
    return (
      <p className="text-sm text-muted-foreground">잔액이 0원이므로 새 분납 일정이 없습니다.</p>
    );
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1">
          <Label htmlFor={countId} className={fieldLabel}>
            분납 회수
          </Label>
          <Input
            id={countId}
            className="w-24"
            inputMode="numeric"
            value={count}
            disabled={disabled}
            onChange={(event) => {
              setCount(event.currentTarget.value.replace(/\D/g, '').slice(0, 3));
            }}
          />
        </div>
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={generate}>
          잔액 균등 분납
        </Button>
      </div>
      <div className="grid max-h-64 gap-2 overflow-y-auto">
        {value.map((item, index) => (
          <div key={item.key} className="grid grid-cols-[2.5rem_1fr_1fr_auto] items-center gap-2">
            <span className="text-xs text-muted-foreground">{index + 1}회차</span>
            <Input
              type="date"
              aria-label={`${index + 1}회차 예정일`}
              value={item.promisedOn}
              disabled={disabled}
              onChange={(event) => {
                update(item.key, { promisedOn: event.currentTarget.value });
              }}
            />
            <Input
              inputMode="numeric"
              aria-label={`${index + 1}회차 금액`}
              value={item.amount}
              disabled={disabled}
              onChange={(event) => {
                update(item.key, {
                  amount: event.currentTarget.value.replace(/\D/g, '').slice(0, 10),
                });
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              aria-label={`${index + 1}회차 삭제`}
              onClick={() => {
                onChange(value.filter((row) => row.key !== item.key));
              }}
            >
              삭제
            </Button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || value.length >= 120}
          onClick={() => {
            onChange([
              ...value,
              {
                key: crypto.randomUUID(),
                promisedOn: defaultDate ?? '',
                amount: String(Math.max(balance - sum, 0) || ''),
              },
            ]);
          }}
        >
          회차 추가
        </Button>
        <p className={sum === balance ? 'text-sm' : 'text-sm text-destructive'}>
          합계 {formatWon(sum)} / 잔액 {formatWon(balance)}
        </p>
      </div>
    </div>
  );
}
