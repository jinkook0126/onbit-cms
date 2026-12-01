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
import { CustomerNextContactField } from '~/features/customers/components/CustomerNextContactField';
import { useReceivableRefundForm } from '~/features/receivables/hooks/useReceivableRefundForm';
import { fieldLabel, sectionDescription } from '~/lib/styles';

import type { JSX, SubmitEvent } from 'react';

type ReceivableRefundDialogProps = {
  customerId: string;
  amount: string;
};

type OutsideEvent = {
  preventDefault: () => void;
  target: EventTarget | null;
};

function isDatePickerTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-slot="popover-content"]') !== null;
}

export function ReceivableRefundDialog({
  customerId,
  amount,
}: ReceivableRefundDialogProps): JSX.Element {
  const form = useReceivableRefundForm(customerId, amount);

  function handleOpenChange(nextOpen: boolean): void {
    if (nextOpen) {
      form.openDialog();
      return;
    }
    form.closeDialog();
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    form.submitRefund();
  }

  function preventOutsideDismiss(event: OutsideEvent): void {
    if (form.isSubmitting || isDatePickerTarget(event.target)) {
      event.preventDefault();
    }
  }

  return (
    <>
      <Button type="button" variant="destructive" size="sm" onClick={form.openDialog}>
        환불 완료
      </Button>
      <Dialog open={form.open} onOpenChange={handleOpenChange}>
        <DialogContent
          showCloseButton={!form.isSubmitting}
          onInteractOutside={preventOutsideDismiss}
          onPointerDownOutside={preventOutsideDismiss}
        >
          <form noValidate className="grid gap-4" onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>환불 완료</DialogTitle>
              <DialogDescription className={sectionDescription}>
                환불일과 환불액을 입력하면 환불 예정액이 환불완료로 바뀝니다.
              </DialogDescription>
            </DialogHeader>
            <CustomerNextContactField
              id="receivable-refund-date"
              label="환불일"
              value={form.refundedOn}
              invalid={form.fieldErrors?.refundedOn !== undefined}
              message={form.fieldErrors?.refundedOn}
              disabled={form.isSubmitting}
              clearable={false}
              onChange={form.changeRefundedOn}
            />
            <div className="grid gap-2">
              <Label htmlFor="receivable-refund-amount" className={fieldLabel}>
                환불액
              </Label>
              <Input
                id="receivable-refund-amount"
                name="amount"
                inputMode="numeric"
                value={form.amount}
                disabled={form.isSubmitting}
                autoComplete="off"
                aria-required
                aria-invalid={form.fieldErrors?.amount ? true : undefined}
                aria-describedby={
                  form.fieldErrors?.amount ? 'receivable-refund-amount-error' : undefined
                }
                onChange={form.changeAmount}
              />
              {form.fieldErrors?.amount ? (
                <p id="receivable-refund-amount-error" className="text-sm text-destructive">
                  {form.fieldErrors.amount}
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
                onClick={form.closeDialog}
                disabled={form.isSubmitting}
              >
                닫기
              </Button>
              <Button type="submit" disabled={form.isSubmitting} aria-busy={form.isSubmitting}>
                {form.isSubmitting ? '저장 중...' : '환불 완료'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
