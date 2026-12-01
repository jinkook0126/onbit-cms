import { useState } from 'react';

import { Button } from '~/components/ui/button';
import { Label } from '~/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { Skeleton } from '~/components/ui/skeleton';
import { CustomerNextContactField } from '~/features/customers/components/CustomerNextContactField';
import { todayAssigneeScopeLabels } from '~/features/today/type';
import { fieldLabel } from '~/lib/styles';

import type { JSX, SubmitEvent } from 'react';
import type { TodayAssigneeOption, TodayAssigneeScope } from '~/features/today/type';

type TodayPeriodFormProps = {
  from: string;
  to: string;
  assigneeId: string;
  scope: TodayAssigneeScope | null;
  assignees: TodayAssigneeOption[];
  targetsPending: boolean;
  targetsFailed: boolean;
  onSearch: (from: string, to: string, assigneeId: string) => void;
};

type TargetOption = {
  value: string;
  label: string;
};

const aggregateValue = 'all';
const rangeErrorMessage = '시작일은 종료일보다 늦을 수 없습니다.';
const emptyErrorMessage = '조회 기간을 선택하세요.';
const targetsErrorMessage = '조회 대상을 불러오지 못했습니다.';

function targetOptions(
  scope: TodayAssigneeScope,
  assignees: TodayAssigneeOption[],
): TargetOption[] {
  const aggregate = { value: aggregateValue, label: todayAssigneeScopeLabels[scope] };
  if (scope === 'SELF') {
    return [aggregate];
  }
  return [
    aggregate,
    ...assignees.map((assignee) => ({ value: assignee.id, label: assignee.name })),
  ];
}

function initialAssignee(assigneeId: string, options: TargetOption[]): string {
  const value = assigneeId === '' ? aggregateValue : assigneeId;
  if (options.some((option) => option.value === value)) {
    return value;
  }
  return aggregateValue;
}

export function TodayPeriodForm({
  from,
  to,
  assigneeId,
  scope,
  assignees,
  targetsPending,
  targetsFailed,
  onSearch,
}: TodayPeriodFormProps): JSX.Element {
  const options = scope === null ? [] : targetOptions(scope, assignees);
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  const [draftAssignee, setDraftAssignee] = useState(initialAssignee(assigneeId, options));
  const [error, setError] = useState('');

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (draftFrom === '' || draftTo === '') {
      setError(emptyErrorMessage);
      return;
    }
    if (draftFrom > draftTo) {
      setError(rangeErrorMessage);
      return;
    }
    setError('');
    onSearch(draftFrom, draftTo, draftAssignee === aggregateValue ? '' : draftAssignee);
  }

  return (
    <form className="grid gap-3" onSubmit={handleSubmit}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid w-52 gap-2">
          <Label htmlFor="today-assignee" className={fieldLabel}>
            조회 대상
          </Label>
          {targetsPending ? <Skeleton className="h-9 w-full" /> : null}
          {targetsFailed ? (
            <p role="alert" className="text-sm text-destructive">
              {targetsErrorMessage}
            </p>
          ) : null}
          {scope !== null ? (
            <Select value={draftAssignee} onValueChange={setDraftAssignee}>
              <SelectTrigger id="today-assignee" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
        <div className="w-44">
          <CustomerNextContactField
            id="today-period-from"
            label="시작일"
            value={draftFrom}
            invalid={error !== ''}
            disabled={false}
            onChange={(value) => {
              setDraftFrom(value);
              setError('');
            }}
          />
        </div>
        <div className="w-44">
          <CustomerNextContactField
            id="today-period-to"
            label="종료일"
            value={draftTo}
            invalid={error !== ''}
            disabled={false}
            onChange={(value) => {
              setDraftTo(value);
              setError('');
            }}
          />
        </div>
        <Button type="submit">조회</Button>
      </div>
      {error !== '' ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
