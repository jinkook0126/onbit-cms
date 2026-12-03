import { useSearchParams } from 'react-router';

import { Skeleton } from '~/components/ui/skeleton';
import { SalesFilterForm } from '~/features/sales/components/SalesFilterForm';
import { SalesMemberCharts } from '~/features/sales/components/SalesMemberCharts';
import { useSalesReport } from '~/features/sales/hooks/useSalesReport';
import { parseTodayDate, seoulCalendarToday, seoulMonthStart } from '~/features/today/type';
import { readQueryError } from '~/lib/formError';
import { pageAlert, pageSurface } from '~/lib/styles';
import { cn } from '~/lib/utils';
import { isUuid } from '~/lib/uuid';

import type { JSX } from 'react';
import type { SalesReport } from '~/features/sales/type';

function readPeriod(
  searchParams: URLSearchParams,
): { valid: true; from: string; to: string } | { valid: false; from: string; to: string } {
  const fromRaw = searchParams.get('from');
  const toRaw = searchParams.get('to');
  if (fromRaw === null && toRaw === null) {
    return { valid: true, from: seoulMonthStart(), to: seoulCalendarToday() };
  }
  const from = parseTodayDate(fromRaw);
  const to = parseTodayDate(toRaw);
  if (from === null || to === null || from === '' || to === '' || from > to) {
    return { valid: false, from: from ?? '', to: to ?? '' };
  }
  return { valid: true, from, to };
}

function readTeamId(searchParams: URLSearchParams): string {
  const teamId = searchParams.get('team');
  if (teamId === null || !isUuid(teamId)) {
    return '';
  }
  return teamId;
}

function emptyMessage(report: SalesReport): string | null {
  if (report.teams.length === 0) {
    return report.canSelectTeam ? '등록된 팀이 없습니다.' : '소속된 팀이 없습니다.';
  }
  if (report.team === null) {
    return '팀을 선택한 뒤 조회하세요.';
  }
  if (report.members.length === 0) {
    return '팀에 등록된 팀원이 없습니다.';
  }
  return null;
}

function ChartSkeleton(): JSX.Element {
  return (
    <div className="grid gap-5 lg:grid-cols-2" aria-hidden="true">
      <section className={cn(pageSurface, 'grid gap-4 p-5')}>
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-28" />
      </section>
      <section className={cn(pageSurface, 'grid gap-4 p-5')}>
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-28" />
      </section>
    </div>
  );
}

export function SalesPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const period = readPeriod(searchParams);
  const teamId = readTeamId(searchParams);
  const report = useSalesReport(period.from, period.to, teamId, period.valid);
  const teams = report.data?.teams ?? [];
  const resolvedTeamId = teamId !== '' ? teamId : (report.data?.team?.id ?? '');

  function search(from: string, to: string, nextTeamId: string): void {
    const next = new URLSearchParams(searchParams);
    next.set('from', from);
    next.set('to', to);
    if (nextTeamId === '') {
      next.delete('team');
    } else {
      next.set('team', nextTeamId);
    }
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  let body: JSX.Element;
  if (!period.valid) {
    body = (
      <p role="alert" className={pageAlert}>
        조회 조건이 올바르지 않습니다.
      </p>
    );
  } else if (report.isPending) {
    body = <ChartSkeleton />;
  } else if (report.isError) {
    body = (
      <p role="alert" className={pageAlert}>
        {readQueryError(report.error, '매출을 불러오지 못했습니다.')}
      </p>
    );
  } else {
    const message = emptyMessage(report.data);
    const team = report.data.team;
    body =
      message === null && team !== null ? (
        <SalesMemberCharts teamName={team.name} members={report.data.members} />
      ) : (
        <p className={cn(pageSurface, 'px-5 py-8 text-center text-sm text-foreground')}>
          {message ?? '팀을 선택한 뒤 조회하세요.'}
        </p>
      );
  }

  return (
    <div className="grid gap-5">
      <section className={cn(pageSurface, 'grid gap-4 p-5')}>
        <h2 className="text-sm font-medium text-foreground">조회 조건</h2>
        <SalesFilterForm
          key={`${period.from}:${period.to}:${resolvedTeamId}:${teams.map((team) => team.id).join(',')}`}
          from={period.from}
          to={period.to}
          teamId={resolvedTeamId}
          teamName={report.data?.team?.name ?? ''}
          canSelectTeam={report.data?.canSelectTeam ?? false}
          teams={teams}
          optionsPending={period.valid && report.isPending}
          onSearch={search}
        />
      </section>
      {body}
    </div>
  );
}
