import { CircleHelpIcon } from 'lucide-react';
import { useSearchParams } from 'react-router';

import { Button } from '~/components/ui/button';
import { Skeleton } from '~/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '~/components/ui/tooltip';
import { RetainerApprovalBanner } from '~/features/contracts/components/RetainerApprovalBanner';
import { CustomerDetailDialog } from '~/features/customers/components/CustomerDetailDialog';
import { TodayPeriodForm } from '~/features/today/components/TodayPeriodForm';
import { TodayReminderSection } from '~/features/today/components/TodayReminderSection';
import { TodayWorkLists } from '~/features/today/components/TodayWorkLists';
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
  hint?: string;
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
      hint: '유입처가 거래처 소개인 고객은 제외합니다.',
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

function AmountHint({ label, description }: { label: string; description: string }): JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground"
          aria-label={`${label} 설명`}
        >
          <CircleHelpIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {description}
      </TooltipContent>
    </Tooltip>
  );
}

function StatValue({ stat, large = false }: { stat: WorkStat; large?: boolean }): JSX.Element {
  return (
    <div className="grid content-start gap-2">
      <div className="flex items-center gap-1">
        <p className="text-sm text-muted-foreground">{stat.label}</p>
        {stat.hint ? <AmountHint label={stat.label} description={stat.hint} /> : null}
      </div>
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
  const netSales = work.totalRetainer - work.refundedAmount;
  const breakdown: WorkStat[] = [
    {
      key: 'totalRetainer',
      label: '총매출',
      value: formatWon(work.totalRetainer),
      emphasize: false,
      hint: '총 수임료',
    },
    {
      key: 'netSales',
      label: '순매출',
      value: formatWon(netSales),
      emphasize: netSales < 0,
      hint: '총매출 - 환불액',
    },
    {
      key: 'receivedAmount',
      label: '입금액',
      value: formatWon(work.receivedAmount),
      emphasize: false,
    },
    {
      key: 'refundedAmount',
      label: '환불액',
      value: formatWon(work.refundedAmount),
      emphasize: false,
    },
  ];
  return (
    <section className={cn(pageSurface, 'grid min-w-0 content-start gap-6 p-5')}>
      <h2 className="text-base font-semibold text-foreground">매출 및 입금 현황</h2>
      <StatValue
        large
        stat={{
          key: 'netReceivedAmount',
          label: '순 입금액',
          value: formatWon(netReceived),
          emphasize: netReceived < 0,
          hint: '입금액 - 환불액',
        }}
      />
      <div className="grid grid-cols-4 gap-x-3 border-t border-border pt-5">
        {breakdown.map((item) => (
          <div key={item.key} className="@container grid min-w-0 content-start gap-2">
            <div className="flex h-6 min-w-0 items-center gap-1">
              <p className="truncate text-sm text-muted-foreground">{item.label}</p>
              {item.hint ? <AmountHint label={item.label} description={item.hint} /> : null}
            </div>
            <p
              className={cn(
                'text-[clamp(0.625rem,10cqi,1rem)] leading-none font-semibold tracking-tight whitespace-nowrap tabular-nums',
                item.emphasize ? 'text-destructive' : 'text-foreground',
              )}
            >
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
    <section className={cn(pageSurface, 'grid min-w-0 content-start gap-6 p-5')}>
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
      <section className={cn(pageSurface, 'grid min-w-0 gap-5 p-5')}>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-16 w-48" />
        <div className="grid grid-cols-4 gap-6">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      </section>
      <section className={cn(pageSurface, 'grid min-w-0 gap-5 p-5')}>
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
  const customerId = searchParams.get('customer') ?? '';
  const work = useTodayWork(period.from, period.to, period.valid);

  function searchPeriod(from: string, to: string): void {
    const next = new URLSearchParams(searchParams);
    next.set('from', from);
    next.set('to', to);
    next.delete('assignee');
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
      <RetainerApprovalBanner />
      <section className={`${pageSurface} grid gap-4 p-5`}>
        <h2 className="text-sm font-medium text-foreground">조회 조건</h2>
        <TodayPeriodForm
          key={`${period.from}:${period.to}`}
          from={period.from}
          to={period.to}
          onSearch={searchPeriod}
        />
      </section>
      {summary}
      <TodayReminderSection onOpenCustomer={openCustomer} />
      <CustomerDetailDialog customerId={customerId} onClose={closeCustomer} />
    </div>
  );
}
