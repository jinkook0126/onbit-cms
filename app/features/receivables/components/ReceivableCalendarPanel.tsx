import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { Skeleton } from '~/components/ui/skeleton';
import { MAX_CUSTOMER_KEYWORD_LENGTH } from '~/features/customers/type';
import { ReceivableDaySchedule } from '~/features/receivables/components/ReceivableDaySchedule';
import { ReceivableStatusBadge } from '~/features/receivables/components/ReceivableStatusBadge';
import { useReceivableCalendar } from '~/features/receivables/hooks/useReceivableCalendar';
import { readQueryError } from '~/lib/formError';
import { formatWon } from '~/lib/money';
import { fieldLabel, focusRing, pageSurface, sectionDescription } from '~/lib/styles';
import { cn } from '~/lib/utils';

import type { JSX, SubmitEvent } from 'react';
import type { ReceivableCalendarDay } from '~/features/receivables/type';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

type CalendarCell = {
  key: string;
  date: Date | null;
};

function parseCalendarDate(value: string | null): Date | undefined {
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }
  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return undefined;
  }
  return date;
}

function formatCalendarDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatCalendarMonth(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}`;
}

function calendarPeopleLabel(day: ReceivableCalendarDay): string {
  if (day.extraCount === 0) {
    return day.customerName;
  }
  return `${day.customerName} 외 ${day.extraCount}명`;
}

function formatScheduleTitle(date: Date): string {
  return `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()} 납부 일정`;
}

function daysInMonth(month: Date): number {
  return new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
}

function formatMonthLabel(month: Date): string {
  return `${month.getFullYear()}년 ${month.getMonth() + 1}월`;
}

function formatExpectedCaption(name: string): string {
  const note = '예정, 연체, 완납 포함';
  const trimmed = name.trim();
  if (trimmed === '') {
    return note;
  }
  return `${trimmed} · ${note}`;
}

function readDay(value: string, lastDay: number): number | null {
  if (!/^\d+$/.test(value)) {
    return null;
  }
  const day = Number(value);
  if (day < 1 || day > lastDay) {
    return null;
  }
  return day;
}

function sumExpectedAmount(days: ReceivableCalendarDay[], from: string, to: string): number {
  return days.reduce((sum, day) => {
    if (day.date < from || day.date > to) {
      return sum;
    }
    return sum + day.totalAmount;
  }, 0);
}

function ExpectedAmountValue({
  pending,
  failed,
  amount,
}: {
  pending: boolean;
  failed: boolean;
  amount: number;
}): JSX.Element {
  if (pending) {
    return <Skeleton className="h-8 w-40" />;
  }
  if (failed) {
    return (
      <p role="alert" className="text-sm text-destructive">
        납부 예상액을 불러오지 못했습니다.
      </p>
    );
  }
  return (
    <p className="text-2xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
      {formatWon(amount)}
    </p>
  );
}

function DayBoundSelect({
  id,
  label,
  value,
  lastDay,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  lastDay: number;
  onChange: (value: string) => void;
}): JSX.Element {
  const days = Array.from({ length: lastDay }, (_, index) => index + 1);
  return (
    <div className="grid min-w-0 flex-1 gap-1.5">
      <Label htmlFor={id} className={fieldLabel}>
        {label}
      </Label>
      <Select value={String(value)} onValueChange={onChange}>
        <SelectTrigger id={id} size="sm" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {days.map((day) => (
            <SelectItem key={day} value={String(day)}>
              {day}일
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function isSameDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

function buildMonthCells(month: Date): CalendarCell[] {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const leading = new Date(year, monthIndex, 1).getDay();
  const lastDate = new Date(year, monthIndex + 1, 0).getDate();
  const cells: CalendarCell[] = [];
  for (let index = 0; index < leading; index += 1) {
    cells.push({ key: `blank-start-${index}`, date: null });
  }
  for (let day = 1; day <= lastDate; day += 1) {
    const date = new Date(year, monthIndex, day);
    cells.push({ key: formatCalendarDate(date), date });
  }
  const trailing = (7 - (cells.length % 7)) % 7;
  for (let index = 0; index < trailing; index += 1) {
    cells.push({ key: `blank-end-${index}`, date: null });
  }
  return cells;
}

export function ReceivableCalendarPanel(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const keyword = searchParams.get('name') ?? '';
  const selected = parseCalendarDate(searchParams.get('date'));
  const [draftKeyword, setDraftKeyword] = useState(keyword);
  const initialMonth = selected ?? new Date();
  const [month, setMonth] = useState<Date>(initialMonth);
  const [startDay, setStartDay] = useState(1);
  const [endDay, setEndDay] = useState(() => daysInMonth(initialMonth));
  const today = new Date();
  const lastDay = daysInMonth(month);
  const periodStart = Math.min(startDay, lastDay);
  const periodEnd = Math.min(Math.max(endDay, periodStart), lastDay);
  const periodFrom = formatCalendarDate(
    new Date(month.getFullYear(), month.getMonth(), periodStart),
  );
  const periodTo = formatCalendarDate(new Date(month.getFullYear(), month.getMonth(), periodEnd));
  const cells = buildMonthCells(month);
  const calendar = useReceivableCalendar({ month: formatCalendarMonth(month), name: keyword });
  const days = new Map((calendar.data?.days ?? []).map((day) => [day.date, day]));

  function replaceParams(update: (params: URLSearchParams) => void): void {
    const next = new URLSearchParams(searchParams);
    update(next);
    setSearchParams(next, { replace: true });
  }

  function searchByName(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const nextKeyword = draftKeyword.trim();
    replaceParams((params) => {
      if (nextKeyword === '') {
        params.delete('name');
        return;
      }
      params.set('name', nextKeyword);
    });
  }

  function selectDate(date: Date): void {
    replaceParams((params) => {
      params.set('date', formatCalendarDate(date));
    });
  }

  function applyMonth(next: Date): void {
    setMonth(new Date(next.getFullYear(), next.getMonth(), 1));
    setStartDay(1);
    setEndDay(daysInMonth(next));
  }

  function shiftMonth(offset: number): void {
    applyMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));
  }

  function showToday(): void {
    const current = new Date();
    applyMonth(current);
    selectDate(current);
  }

  function changeStartDay(value: string): void {
    const day = readDay(value, lastDay);
    if (day === null) {
      return;
    }
    setStartDay(day);
    if (day > endDay) {
      setEndDay(day);
    }
  }

  function changeEndDay(value: string): void {
    const day = readDay(value, lastDay);
    if (day === null) {
      return;
    }
    setEndDay(day);
    if (day < startDay) {
      setStartDay(day);
    }
  }

  return (
    <div className="grid gap-5">
      <section className={`${pageSurface} w-fit px-4 py-3`}>
        <h2 className="sr-only">고객 이름 검색</h2>
        <form className="flex items-end gap-2" onSubmit={searchByName}>
          <div className="grid w-44 gap-2">
            <Label htmlFor="receivable-calendar-name" className={fieldLabel}>
              고객 이름
            </Label>
            <Input
              id="receivable-calendar-name"
              value={draftKeyword}
              maxLength={MAX_CUSTOMER_KEYWORD_LENGTH}
              placeholder="이름"
              onChange={(event) => {
                setDraftKeyword(event.currentTarget.value.slice(0, MAX_CUSTOMER_KEYWORD_LENGTH));
              }}
            />
          </div>
          <Button type="submit">검색</Button>
        </form>
      </section>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className={`${pageSurface} min-w-0 p-4`}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-foreground">
              {month.getFullYear()}년 {month.getMonth() + 1}월
            </h2>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="이전 달"
                onClick={() => {
                  shiftMonth(-1);
                }}
              >
                <ChevronLeftIcon />
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={showToday}>
                오늘
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="다음 달"
                onClick={() => {
                  shiftMonth(1);
                }}
              >
                <ChevronRightIcon />
              </Button>
            </div>
          </div>
          {calendar.isError ? (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {readQueryError(calendar.error, '분납 캘린더를 불러오지 못했습니다.')}
            </p>
          ) : null}
          <div className="overflow-hidden rounded-lg border border-border">
            <div className="grid grid-cols-7 bg-muted">
              {WEEKDAYS.map((weekday) => (
                <div
                  key={weekday}
                  className="py-2 text-center text-xs font-normal text-muted-foreground"
                >
                  {weekday}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {cells.map((cell, index) => {
                const edge = index % 7 === 6 ? '' : 'border-r border-border';
                const date = cell.date;
                if (!date) {
                  return (
                    <div key={cell.key} className={cn('min-h-28 border-t border-border', edge)} />
                  );
                }
                const current = isSameDay(date, today);
                const active = selected ? isSameDay(date, selected) : false;
                const summary = days.get(cell.key);
                const overdue = summary?.overdue === true;
                const dateLabel = `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
                return (
                  <button
                    key={cell.key}
                    type="button"
                    aria-pressed={active}
                    aria-label={
                      summary
                        ? `${dateLabel}${overdue ? ', 연체' : ''}, ${formatWon(summary.totalAmount)}, ${calendarPeopleLabel(summary)}`
                        : dateLabel
                    }
                    className={cn(
                      'flex min-h-28 min-w-0 flex-col items-start border-t border-border bg-background p-2 text-left',
                      edge,
                      active && 'ring-2 ring-primary ring-inset',
                      focusRing,
                    )}
                    onClick={() => {
                      selectDate(date);
                    }}
                  >
                    <span className="flex w-full items-center justify-between gap-1">
                      <span
                        className={cn(
                          'text-xs',
                          current ? 'font-medium text-primary' : 'text-muted-foreground',
                        )}
                      >
                        {current ? `${date.getDate()} · 오늘` : date.getDate()}
                      </span>
                      {overdue ? <ReceivableStatusBadge status="OVERDUE" /> : null}
                    </span>
                    {summary ? (
                      <span className="mt-2 grid w-full min-w-0 gap-0.5 rounded-md bg-muted px-1.5 py-1">
                        <span className="truncate text-xs font-medium text-foreground tabular-nums">
                          {formatWon(summary.totalAmount)}
                        </span>
                        <span
                          className="truncate text-xs text-foreground"
                          title={calendarPeopleLabel(summary)}
                        >
                          {calendarPeopleLabel(summary)}
                        </span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
        <div className="relative min-w-0">
          <div className="flex flex-col gap-5 lg:absolute lg:inset-0 lg:overflow-hidden">
            <section className={`${pageSurface} grid shrink-0 gap-3 p-4`}>
              <h2 className="text-base font-semibold text-foreground">기간 내 납부 예상액</h2>
              <p className="text-sm text-muted-foreground">{formatMonthLabel(month)}</p>
              <div className="flex items-end gap-2">
                <DayBoundSelect
                  id="receivable-period-start"
                  label="시작일"
                  value={periodStart}
                  lastDay={lastDay}
                  onChange={changeStartDay}
                />
                <span className="pb-2 text-sm text-muted-foreground">~</span>
                <DayBoundSelect
                  id="receivable-period-end"
                  label="종료일"
                  value={periodEnd}
                  lastDay={lastDay}
                  onChange={changeEndDay}
                />
              </div>
              <ExpectedAmountValue
                pending={calendar.isPending}
                failed={calendar.isError}
                amount={sumExpectedAmount(calendar.data?.days ?? [], periodFrom, periodTo)}
              />
              <p className="text-sm text-muted-foreground">{formatExpectedCaption(keyword)}</p>
            </section>
            <section
              className={`${pageSurface} grid min-h-0 shrink content-start gap-3 overflow-y-auto p-4 max-lg:max-h-80`}
            >
              <h2 className="text-base font-semibold text-foreground">
                {selected ? formatScheduleTitle(selected) : '납부 일정'}
              </h2>
              {selected ? (
                <ReceivableDaySchedule date={formatCalendarDate(selected)} name={keyword} />
              ) : (
                <p className={sectionDescription}>날짜를 선택하면 납부 일정이 여기에 표시됩니다.</p>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
