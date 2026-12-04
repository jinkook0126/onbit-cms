import { ko } from 'date-fns/locale';
import { CalendarIcon } from 'lucide-react';
import { useRef, useState } from 'react';

import { Button } from '~/components/ui/button';
import { Calendar } from '~/components/ui/calendar';
import { Label } from '~/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '~/components/ui/popover';
import { fieldLabel } from '~/lib/styles';
import { cn } from '~/lib/utils';

import type { JSX } from 'react';
import type { DateRange } from 'react-day-picker';

type DateRangeFieldProps = {
  id: string;
  label: string;
  from: string;
  to: string;
  invalid: boolean;
  disabled?: boolean;
  clearable?: boolean;
  onChange: (from: string, to: string) => void;
};

function parseContactDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return undefined;
  }
  return date;
}

function formatContactDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatContactLabel(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}. ${month}. ${day}.`;
}

function rangeLabel(from: string, to: string): string {
  const fromDate = parseContactDate(from);
  const toDate = parseContactDate(to);
  if (fromDate && toDate) {
    return `${formatContactLabel(fromDate)} ~ ${formatContactLabel(toDate)}`;
  }
  if (fromDate) {
    return `${formatContactLabel(fromDate)} ~ 종료일`;
  }
  if (toDate) {
    return `시작일 ~ ${formatContactLabel(toDate)}`;
  }
  return '기간을 선택하세요';
}

function selectedRange(from: string, to: string): DateRange | undefined {
  const fromDate = parseContactDate(from);
  const toDate = parseContactDate(to);
  if (!fromDate) {
    return undefined;
  }
  return { from: fromDate, to: toDate };
}

export function DateRangeField({
  id,
  label,
  from,
  to,
  invalid,
  disabled = false,
  clearable = true,
  onChange,
}: DateRangeFieldProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const skipSingleDayFill = useRef(false);
  const selected = selectedRange(from, to);
  const hasValue = from !== '' || to !== '';
  const waitingForEnd = from !== '' && to === '';

  function selectRange(range: DateRange | undefined): void {
    if (range?.from === undefined) {
      onChange('', '');
      return;
    }
    if (range.to === undefined) {
      onChange(formatContactDate(range.from), '');
      return;
    }
    onChange(formatContactDate(range.from), formatContactDate(range.to));
    closePopover();
  }

  function changeOpen(nextOpen: boolean): void {
    if (!nextOpen && !skipSingleDayFill.current && from !== '' && to === '') {
      onChange(from, from);
    }
    setOpen(nextOpen);
  }

  function closePopover(): void {
    skipSingleDayFill.current = true;
    setOpen(false);
    queueMicrotask(() => {
      skipSingleDayFill.current = false;
    });
  }

  function clearRange(): void {
    onChange('', '');
    closePopover();
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className={fieldLabel}>
        {label}
      </Label>
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            id={id}
            variant="outline"
            disabled={disabled}
            aria-invalid={invalid ? true : undefined}
            className={cn(
              'w-full justify-start px-3 font-normal',
              !hasValue && 'text-muted-foreground',
            )}
          >
            <CalendarIcon />
            {rangeLabel(from, to)}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="z-[60] w-auto p-0">
          <Calendar
            mode="range"
            resetOnSelect
            numberOfMonths={1}
            locale={ko}
            defaultMonth={selected?.from}
            selected={selected}
            onSelect={selectRange}
          />
          {waitingForEnd || (clearable && hasValue) ? (
            <div className="border-t border-border p-2">
              {waitingForEnd ? (
                <p className="px-2 py-1 text-center text-sm text-muted-foreground">
                  종료일을 선택하세요
                </p>
              ) : null}
              {clearable && hasValue ? (
                <Button type="button" variant="ghost" className="w-full" onClick={clearRange}>
                  기간 지우기
                </Button>
              ) : null}
            </div>
          ) : null}
        </PopoverContent>
      </Popover>
    </div>
  );
}
