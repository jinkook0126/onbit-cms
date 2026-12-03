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
import { fieldLabel, fieldValue } from '~/lib/styles';

import type { JSX, SubmitEvent } from 'react';
import type { SalesTeamOption } from '~/features/sales/type';

type SalesFilterFormProps = {
  from: string;
  to: string;
  teamId: string;
  teamName: string;
  canSelectTeam: boolean;
  teams: SalesTeamOption[];
  optionsPending: boolean;
  onSearch: (from: string, to: string, teamId: string) => void;
};

const rangeErrorMessage = '시작일은 종료일보다 늦을 수 없습니다.';
const emptyErrorMessage = '조회 기간을 선택하세요.';
const teamErrorMessage = '팀을 선택하세요.';

function initialTeam(teamId: string, teams: SalesTeamOption[]): string {
  if (teams.some((team) => team.id === teamId)) {
    return teamId;
  }
  return '';
}

export function SalesFilterForm({
  from,
  to,
  teamId,
  teamName,
  canSelectTeam,
  teams,
  optionsPending,
  onSearch,
}: SalesFilterFormProps): JSX.Element {
  const showTeamSelect = canSelectTeam && teams.length > 0;
  const showTeamName = !canSelectTeam && teamName !== '';
  const showTeamField = optionsPending || showTeamSelect || showTeamName;
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  const [draftTeam, setDraftTeam] = useState(initialTeam(teamId, teams));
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
    if (showTeamSelect && draftTeam === '') {
      setError(teamErrorMessage);
      return;
    }
    setError('');
    onSearch(draftFrom, draftTo, showTeamSelect ? draftTeam : '');
  }

  return (
    <form className="grid gap-3" onSubmit={handleSubmit}>
      <div className="flex flex-wrap items-end gap-3">
        {showTeamField ? (
          <div className="grid w-52 gap-2">
            {showTeamSelect ? (
              <Label htmlFor="sales-team" className={fieldLabel}>
                팀
              </Label>
            ) : (
              <p className={fieldLabel}>팀</p>
            )}
            {optionsPending ? <Skeleton className="h-9 w-full" /> : null}
            {showTeamSelect ? (
              <Select
                value={draftTeam === '' ? undefined : draftTeam}
                onValueChange={(value) => {
                  setDraftTeam(value);
                  setError('');
                }}
              >
                <SelectTrigger id="sales-team" className="w-full">
                  <SelectValue placeholder="팀을 선택하세요" />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            {showTeamName ? <p className={fieldValue}>{teamName}</p> : null}
          </div>
        ) : null}
        <div className="w-44">
          <CustomerNextContactField
            id="sales-period-from"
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
            id="sales-period-to"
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
