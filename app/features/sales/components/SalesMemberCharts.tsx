import { formatWon } from '~/lib/money';
import { pageSurface, sectionDescription } from '~/lib/styles';
import { cn } from '~/lib/utils';

import type { JSX } from 'react';
import type { SalesMember } from '~/features/sales/type';

type SalesMemberChartsProps = {
  teamName: string;
  members: SalesMember[];
};

type ChartRow = {
  id: string;
  name: string;
  label: string;
  ratio: number;
};

function formatRate(rate: number | null): string {
  if (rate === null) {
    return '—';
  }
  return `${rate.toFixed(1)}%`;
}

function barWidth(ratio: number): string {
  if (ratio <= 0) {
    return '0%';
  }
  return `${Math.min(Math.max(ratio * 100, 2), 100)}%`;
}

function MemberBars({ rows, label }: { rows: ChartRow[]; label: string }): JSX.Element {
  return (
    <ul className="grid gap-3" aria-label={label}>
      {rows.map((row) => (
        <li key={row.id} className="flex items-center">
          <span className="mr-2 w-20 shrink-0 truncate text-sm text-foreground" title={row.name}>
            {row.name}
          </span>
          <div
            className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: barWidth(row.ratio) }}
            />
          </div>
          <span className="ml-3 w-36 shrink-0 text-right text-sm font-medium whitespace-nowrap text-foreground tabular-nums">
            {row.label}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function SalesMemberCharts({ teamName, members }: SalesMemberChartsProps): JSX.Element {
  const maxSales = members.reduce((max, member) => Math.max(max, member.sales), 0);
  const salesRows = members.map((member) => ({
    id: member.id,
    name: member.name,
    label: formatWon(member.sales),
    ratio: maxSales === 0 ? 0 : member.sales / maxSales,
  }));
  const rateRows = members.map((member) => ({
    id: member.id,
    name: member.name,
    label: formatRate(member.retentionRate),
    ratio: member.retentionRate === null ? 0 : Math.min(member.retentionRate / 100, 1),
  }));

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <section className={cn(pageSurface, 'grid gap-4 p-5')}>
        <div className="grid gap-1">
          <h2 className="text-base font-semibold text-foreground">{teamName} 순매출</h2>
          <p className={sectionDescription}>기간 안의 총 수임료에서 환불액을 뺀 금액입니다.</p>
        </div>
        <MemberBars rows={salesRows} label={`${teamName} 팀원별 순매출`} />
      </section>
      <section className={cn(pageSurface, 'grid gap-4 p-5')}>
        <div className="grid gap-1">
          <h2 className="text-base font-semibold text-foreground">{teamName} 수임률</h2>
          <p className={sectionDescription}>
            기간 안의 수임 건수를 DB 처리 건수로 나눈 비율입니다.
          </p>
        </div>
        <MemberBars rows={rateRows} label={`${teamName} 팀원별 수임률`} />
      </section>
    </div>
  );
}
