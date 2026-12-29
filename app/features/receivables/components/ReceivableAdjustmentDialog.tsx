import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { Textarea } from '~/components/ui/textarea';
import { CustomerNextContactField } from '~/features/customers/components/CustomerNextContactField';
import { useReceivableAdjustmentForm } from '~/features/receivables/hooks/useReceivableAdjustmentForm';
import { fieldLabel, sectionDescription } from '~/lib/styles';

import type { JSX, SubmitEvent } from 'react';

type ReceivableAdjustmentDialogProps = {
  customerId: string;
  adjustedRetainerFee: string;
  paidOn: string;
  saved: boolean;
};

type OutsideEvent = {
  preventDefault: () => void;
  target: EventTarget | null;
};

function isDatePickerTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-slot="popover-content"]') !== null;
}

export function ReceivableAdjustmentDialog({
  customerId,
  adjustedRetainerFee,
  paidOn,
  saved,
}: ReceivableAdjustmentDialogProps): JSX.Element {
  const form = useReceivableAdjustmentForm(customerId, adjustedRetainerFee, paidOn);

  function handleOpenChange(nextOpen: boolean): void {
    if (saved) {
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
    form.submitAdjustment();
  }

  function preventOutsideDismiss(event: OutsideEvent): void {
    if (form.isSubmitting || isDatePickerTarget(event.target)) {
      event.preventDefault();
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={saved}
        title={saved ? '조정 수임료가 이미 저장되었습니다.' : undefined}
        onClick={form.openDialog}
      >
        조정 수임료
      </Button>
      <Dialog open={form.open} onOpenChange={handleOpenChange}>
        <DialogContent
          showCloseButton={!form.isSubmitting}
          onInteractOutside={preventOutsideDismiss}
          onPointerDownOutside={preventOutsideDismiss}
        >
          <form noValidate className="grid gap-4" onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>조정 수임료</DialogTitle>
              <DialogDescription className={sectionDescription}>
                계약취소 후 추가로 받을 금액입니다. 회사 관리자가 승인하면 기존 인정 수납액에 이
                금액을 더한 값으로 총수임료가 변경되고 분납 일정이 등록됩니다.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="receivable-adjusted-fee" className={fieldLabel}>
                조정 수임료
              </Label>
              <Input
                id="receivable-adjusted-fee"
                name="adjustedRetainerFee"
                inputMode="numeric"
                value={form.adjustedRetainerFee}
                disabled={form.isSubmitting}
                autoComplete="off"
                aria-required
                aria-invalid={form.fieldErrors?.adjustedRetainerFee ? true : undefined}
                aria-describedby={
                  form.fieldErrors?.adjustedRetainerFee
                    ? 'receivable-adjusted-fee-error'
                    : undefined
                }
                onChange={form.changeAdjustedRetainerFee}
              />
              {form.fieldErrors?.adjustedRetainerFee ? (
                <p id="receivable-adjusted-fee-error" className="text-sm text-destructive">
                  {form.fieldErrors.adjustedRetainerFee}
                </p>
              ) : null}
            </div>
            <CustomerNextContactField
              id="receivable-adjustment-paid-on"
              label="입금일"
              value={form.paidOn}
              invalid={form.fieldErrors?.paidOn !== undefined}
              message={form.fieldErrors?.paidOn}
              disabled={form.isSubmitting}
              clearable={false}
              onChange={form.changePaidOn}
            />
            <div className="grid gap-2">
              <Label htmlFor="receivable-adjustment-reason" className={fieldLabel}>
                변경 사유
              </Label>
              <Textarea
                id="receivable-adjustment-reason"
                rows={2}
                maxLength={500}
                value={form.reason}
                disabled={form.isSubmitting}
                aria-required
                onChange={(event) => {
                  form.changeReason(event.currentTarget.value);
                }}
              />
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
                onClick={form.closeDialog}
                disabled={form.isSubmitting}
              >
                닫기
              </Button>
              <Button type="submit" disabled={form.isSubmitting} aria-busy={form.isSubmitting}>
                {form.isSubmitting ? '저장 중...' : '저장'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
