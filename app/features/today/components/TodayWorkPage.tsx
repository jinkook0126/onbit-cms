import { useSearchParams } from 'react-router';

import { Skeleton } from '~/components/ui/skeleton';
import { CustomerDetailDialog } from '~/features/customers/components/CustomerDetailDialog';
import { TodayPeriodForm } from '~/features/today/components/TodayPeriodForm';
import { TodayReminderSection } from '~/features/today/components/TodayReminderSection';
import { TodayWorkLists } from '~/features/today/components/TodayWorkLists';
import { useTodayAssignees } from '~/features/today/hooks/useTodayAssignees';
import { useTodayWork } from '~/features/today/hooks/useTodayWork';
import { parseTodayDate, seoulCalendarToday, seoulMonthStart } from '~/features/today/type';
import { readQueryError } from '~/lib/formError';
import { formatWon } from '~/lib/money';
import { pageAlert, pageSurface } from '~/lib/styles';
import { cn } from '~/lib/utils';

import type { JSX } from 'react';
import type { TodayWork } from '~/features/today/type';

const countFormat = new Intl.NumberFormat('ko-KR');

type WorkStat = {
  key: string;
  label: string;
  value: string;
  emphasize: boolean;
};

function formatCount(value: number, unit: string): string {
  return `${countFormat.format(value)}${unit}`;
}

function formatRate(rate: number | null): string {
  if (rate === null) {
    return '—';
  }
  return `${rate.toFixed(1)}%`;
}

function readAssignee(searchParams: URLSearchParams): string {
  const assignee = searchParams.get('assignee');
  if (assignee === null || assignee === '' || assignee === 'all') {
    return '';
  }
  return assignee;
}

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

function performanceStats(work: TodayWork): WorkStat[] {
  return [
    {
      key: 'processedCount',
      label: 'DB 처리',
      value: formatCount(work.processedCount, '건'),
      emphasize: false,
    },
    {
      key: 'retainedCount',
      label: '수임 건수',
      value: formatCount(work.retainedCount, '건'),
      emphasize: false,
    },
    {
      key: 'retentionRate',
      label: '수임률',
      value: formatRate(work.retentionRate),
      emphasize: false,
    },
  ];
}

function followUpStats(work: TodayWork): WorkStat[] {
  return [
    {
      key: 'cancelledCount',
      label: '계약 취소',
      value: formatCount(work.cancelledCount, '건'),
      emphasize: false,
    },
    {
      key: 'overdueCustomerCount',
      label: '미납 인원',
      value: formatCount(work.overdueCustomerCount, '명'),
      emphasize: work.overdueCustomerCount > 0,
    },
  ];
}

function StatValue({ stat, large = false }: { stat: WorkStat; large?: boolean }): JSX.Element {
  return (
    <div className="grid content-start gap-2">
      <p className="text-sm text-muted-foreground">{stat.label}</p>
      <p
        className={cn(
          'leading-none font-semibold tracking-tight text-foreground tabular-nums',
          large ? 'text-3xl' : 'text-2xl',
          stat.emphasize && 'text-destructive',
        )}
      >
        {stat.value}
      </p>
    </div>
  );
}

function MoneySummary({ work }: { work: TodayWork }): JSX.Element {
  const netReceived = work.receivedAmount - work.refundedAmount;
  const breakdown = [
    { key: 'totalRetainer', label: '총매출', value: formatWon(work.totalRetainer) },
    { key: 'receivedAmount', label: '입금액', value: formatWon(work.receivedAmount) },
    { key: 'refundedAmount', label: '환불액', value: formatWon(work.refundedAmount) },
  ];
  return (
    <section className={cn(pageSurface, 'grid content-start gap-6 p-5')}>
      <h2 className="text-base font-semibold text-foreground">매출 및 입금 현황</h2>
      <div className="flex items-end justify-between gap-4">
        <StatValue
          large
          stat={{
            key: 'netReceivedAmount',
            label: '순 입금액',
            value: formatWon(netReceived),
            emphasize: netReceived < 0,
          }}
        />
        <p className="pb-1 text-sm text-muted-foreground">입금액 - 환불액</p>
      </div>
      <div className="grid grid-cols-1 gap-4 border-t border-border pt-5 sm:grid-cols-3">
        {breakdown.map((item) => (
          <div key={item.key} className="grid content-start gap-2">
            <p className="text-sm text-muted-foreground">{item.label}</p>
            <p className="text-xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function WorkSummary({ work }: { work: TodayWork }): JSX.Element {
  return (
    <section className={cn(pageSurface, 'grid content-start gap-6 p-5')}>
      <h2 className="text-base font-semibold text-foreground">업무 처리 현황</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {performanceStats(work).map((stat) => (
          <StatValue key={stat.key} stat={stat} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 border-t border-border pt-5 sm:grid-cols-2">
        {followUpStats(work).map((stat) => (
          <StatValue key={stat.key} stat={stat} />
        ))}
      </div>
    </section>
  );
}

function SummarySkeleton(): JSX.Element {
  return (
    <div className="grid gap-5 lg:grid-cols-2" aria-hidden="true">
      <section className={cn(pageSurface, 'grid gap-5 p-5')}>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-16 w-48" />
        <div className="grid grid-cols-3 gap-4">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      </section>
      <section className={cn(pageSurface, 'grid gap-5 p-5')}>
        <Skeleton className="h-5 w-32" />
        <div className="grid grid-cols-3 gap-4">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      </section>
    </div>
  );
}

export function TodayWorkPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const period = readPeriod(searchParams);
  const assigneeId = readAssignee(searchParams);
  const customerId = searchParams.get('customer') ?? '';
  const targets = useTodayAssignees();
  const work = useTodayWork(period.from, period.to, assigneeId, period.valid);

  function searchPeriod(from: string, to: string, nextAssigneeId: string): void {
    const next = new URLSearchParams(searchParams);
    next.set('from', from);
    next.set('to', to);
    if (nextAssigneeId === '') {
      next.delete('assignee');
    } else {
      next.set('assignee', nextAssigneeId);
    }
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  function openCustomer(nextCustomerId: string): void {
    const next = new URLSearchParams(searchParams);
    next.set('customer', nextCustomerId);
    setSearchParams(next);
  }

  function closeCustomer(): void {
    const next = new URLSearchParams(searchParams);
    next.delete('customer');
    setSearchParams(next, { replace: true });
  }

  let summary: JSX.Element;
  if (!period.valid) {
    summary = (
      <p role="alert" className={pageAlert}>
        조회 조건이 올바르지 않습니다.
      </p>
    );
  } else if (work.isPending) {
    summary = <SummarySkeleton />;
  } else if (work.isError) {
    summary = (
      <p role="alert" className={pageAlert}>
        {readQueryError(work.error, '오늘의 업무를 불러오지 못했습니다.')}
      </p>
    );
  } else {
    summary = (
      <>
        <div className="grid items-stretch gap-5 lg:grid-cols-2">
          <MoneySummary work={work.data} />
          <WorkSummary work={work.data} />
        </div>
        <TodayWorkLists
          deposits={work.data.deposits}
          overdueCustomers={work.data.overdueCustomers}
          upcomingPayments={work.data.upcomingPayments}
        />
      </>
    );
  }

  return (
    <div className="grid gap-5">
      <section className={`${pageSurface} grid gap-4 p-5`}>
        <h2 className="text-sm font-medium text-foreground">조회 조건</h2>
        <TodayPeriodForm
          key={`${period.from}:${period.to}:${assigneeId}:${targets.data?.scope ?? ''}`}
          from={period.from}
          to={period.to}
          assigneeId={assigneeId}
          scope={targets.data?.scope ?? null}
          assignees={targets.data?.assignees ?? []}
          targetsPending={targets.isPending}
          targetsFailed={targets.isError}
          onSearch={searchPeriod}
        />
      </section>
      {summary}
      <TodayReminderSection assigneeId={assigneeId} onOpenCustomer={openCustomer} />
      <CustomerDetailDialog customerId={customerId} onClose={closeCustomer} />
    </div>
  );
}
