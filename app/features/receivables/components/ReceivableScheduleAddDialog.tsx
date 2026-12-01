import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { GroupedAmountInput } from '~/components/ui/grouped-amount-input';
import { Label } from '~/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { CustomerNextContactField } from '~/features/customers/components/CustomerNextContactField';
import { useReceivableScheduleAddForm } from '~/features/receivables/hooks/useReceivableScheduleAddForm';
import { fieldLabel, sectionDescription } from '~/lib/styles';

import type { JSX, SubmitEvent } from 'react';

type ReceivableScheduleAddDialogProps = {
  customerId: string;
  hasDeposit: boolean;
  hasPayment: boolean;
};

const PAYMENT_EXISTS_MESSAGE = '입금 내역이 있으면 분납 일정을 추가할 수 없습니다.';

type OutsideEvent = {
  preventDefault: () => void;
  target: EventTarget | null;
};

const scheduleKinds = [
  { value: 'DEPOSIT', label: '계약금' },
  { value: 'INSTALLMENT', label: '분납' },
] as const;

function isDatePickerTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-slot="popover-content"]') !== null;
}

export function ReceivableScheduleAddDialog({
  customerId,
  hasDeposit,
  hasPayment,
}: ReceivableScheduleAddDialogProps): JSX.Element {
  const form = useReceivableScheduleAddForm(customerId, hasDeposit);

  function handleOpenChange(nextOpen: boolean): void {
    if (hasPayment) {
      return;
    }
    if (nextOpen) {
      form.openDialog();
      return;
    }
    form.closeDialog();
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    form.submitSchedule();
  }

  function preventOutsideDismiss(event: OutsideEvent): void {
    if (form.isSubmitting || isDatePickerTarget(event.target)) {
      event.preventDefault();
    }
  }

  return (
    <>
      <span className="inline-flex" title={hasPayment ? PAYMENT_EXISTS_MESSAGE : undefined}>
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={hasPayment}
          onClick={form.openDialog}
        >
          일정 추가
        </Button>
      </span>
      <Dialog open={form.open} onOpenChange={handleOpenChange}>
        <DialogContent
          showCloseButton={!form.isSubmitting}
          onInteractOutside={preventOutsideDismiss}
          onPointerDownOutside={preventOutsideDismiss}
        >
          <form noValidate className="grid gap-4" onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>일정 추가</DialogTitle>
              <DialogDescription className={sectionDescription}>
                계약금 또는 분납 회차를 한 건 추가합니다. 예정일과 예정액을 입력하세요.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="receivable-schedule-kind" className={fieldLabel}>
                구분
              </Label>
              <Select
                value={form.kind === '' ? undefined : form.kind}
                disabled={form.isSubmitting}
                onValueChange={form.changeKind}
              >
                <SelectTrigger
                  id="receivable-schedule-kind"
                  className="w-full"
                  aria-invalid={form.fieldErrors?.kind ? true : undefined}
                  aria-describedby={
                    form.fieldErrors?.kind ? 'receivable-schedule-kind-error' : undefined
                  }
                >
                  <SelectValue placeholder="구분을 선택하세요" />
                </SelectTrigger>
                <SelectContent>
                  {scheduleKinds.map((option) => (
                    <SelectItem
                      key={option.value}
                      value={option.value}
                      disabled={option.value === 'DEPOSIT' && hasDeposit}
                    >
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.fieldErrors?.kind ? (
                <p id="receivable-schedule-kind-error" className="text-sm text-destructive">
                  {form.fieldErrors.kind}
                </p>
              ) : null}
            </div>
            <CustomerNextContactField
              id="receivable-schedule-date"
              label="예정일"
              value={form.promisedOn}
              invalid={form.fieldErrors?.promisedOn !== undefined}
              message={form.fieldErrors?.promisedOn}
              disabled={form.isSubmitting}
              clearable={false}
              onChange={form.changePromisedOn}
            />
            <div className="grid gap-2">
              <Label htmlFor="receivable-schedule-amount" className={fieldLabel}>
                예정액
              </Label>
              <GroupedAmountInput
                id="receivable-schedule-amount"
                name="scheduledAmount"
                value={form.scheduledAmount}
                disabled={form.isSubmitting}
                autoComplete="off"
                aria-invalid={form.fieldErrors?.scheduledAmount ? true : undefined}
                aria-describedby={
                  form.fieldErrors?.scheduledAmount ? 'receivable-schedule-amount-error' : undefined
                }
                onChange={form.changeScheduledAmount}
              />
              {form.fieldErrors?.scheduledAmount ? (
                <p id="receivable-schedule-amount-error" className="text-sm text-destructive">
                  {form.fieldErrors.scheduledAmount}
                </p>
              ) : null}
            </div>
            {form.formError ? (
              <p role="alert" className="text-sm text-destructive">
                {form.formError}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={form.isSubmitting}
                onClick={form.closeDialog}
              >
                취소
              </Button>
              <Button type="submit" disabled={form.isSubmitting} aria-busy={form.isSubmitting}>
                {form.isSubmitting ? '추가 중...' : '추가'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
