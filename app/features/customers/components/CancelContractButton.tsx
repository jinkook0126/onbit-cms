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
import { useCancelContractForm } from '~/features/customers/hooks/useCancelContractForm';
import { MAX_CANCEL_REASON_LENGTH } from '~/features/customers/type';
import { fieldLabel, sectionDescription } from '~/lib/styles';

import type { JSX, SubmitEvent } from 'react';

type CancelContractButtonProps = {
  customerId: string;
};

type OutsideEvent = {
  preventDefault: () => void;
  target: EventTarget | null;
};

function isDatePickerTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-slot="popover-content"]') !== null;
}

export function CancelContractButton({ customerId }: CancelContractButtonProps): JSX.Element {
  const form = useCancelContractForm(customerId);
  const reasonErrorId = 'contract-cancel-reason-error';

  function handleOpenChange(nextOpen: boolean): void {
    if (!nextOpen) {
      form.closeDialog();
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    form.submitCancellation();
  }

  function preventOutsideDismiss(event: OutsideEvent): void {
    if (form.isSubmitting || isDatePickerTarget(event.target)) {
      event.preventDefault();
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={form.openDialog}>
        계약취소
      </Button>
      <Dialog open={form.open} onOpenChange={handleOpenChange}>
        <DialogContent
          showCloseButton={!form.isSubmitting}
          onInteractOutside={preventOutsideDismiss}
          onPointerDownOutside={preventOutsideDismiss}
        >
          <form noValidate className="grid gap-4" onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>계약 취소</DialogTitle>
              <DialogDescription className={sectionDescription}>
                취소일, 취소 사유, 환불 예정액을 입력하세요. 입금이 없는 분납 일정은 삭제되고, 다음
                연락일은 비워집니다.
              </DialogDescription>
            </DialogHeader>
            <CustomerNextContactField
              id="contract-cancel-date"
              label="취소일"
              value={form.cancelledOn}
              invalid={form.fieldErrors?.cancelledOn !== undefined}
              message={form.fieldErrors?.cancelledOn}
              disabled={form.isSubmitting}
              clearable={false}
              onChange={form.changeCancelledOn}
            />
            <div className="grid gap-2">
              <Label htmlFor="contract-cancel-reason" className={fieldLabel}>
                취소 사유
              </Label>
              <Textarea
                id="contract-cancel-reason"
                name="reason"
                value={form.reason}
                rows={3}
                maxLength={MAX_CANCEL_REASON_LENGTH}
                aria-required
                disabled={form.isSubmitting}
                onChange={form.changeReason}
                aria-invalid={form.fieldErrors?.reason ? true : undefined}
                aria-describedby={form.fieldErrors?.reason ? reasonErrorId : undefined}
              />
              {form.fieldErrors?.reason ? (
                <p id={reasonErrorId} className="text-sm text-destructive">
                  {form.fieldErrors.reason}
                </p>
              ) : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="contract-cancel-refund" className={fieldLabel}>
                환불 예정액
              </Label>
              <Input
                id="contract-cancel-refund"
                name="expectedRefundAmount"
                inputMode="numeric"
                value={form.expectedRefundAmount}
                disabled={form.isSubmitting}
                autoComplete="off"
                aria-required
                aria-invalid={form.fieldErrors?.expectedRefundAmount ? true : undefined}
                aria-describedby={
                  form.fieldErrors?.expectedRefundAmount
                    ? 'contract-cancel-refund-error'
                    : undefined
                }
                onChange={form.changeExpectedRefundAmount}
              />
              {form.fieldErrors?.expectedRefundAmount ? (
                <p id="contract-cancel-refund-error" className="text-sm text-destructive">
                  {form.fieldErrors.expectedRefundAmount}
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
                {form.isSubmitting ? '취소 중...' : '계약 취소'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
