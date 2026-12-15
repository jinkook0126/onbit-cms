import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { Label } from '~/components/ui/label';
import { Textarea } from '~/components/ui/textarea';
import { useReceivablePlanMemoCreateForm } from '~/features/receivables/hooks/useReceivablePlanMemoCreateForm';
import { MAX_PLAN_MEMO_CONTENT_LENGTH } from '~/features/receivables/type';
import { fieldLabel, sectionDescription } from '~/lib/styles';

import type { JSX, SubmitEvent } from 'react';

type ReceivablePlanMemoCreateDialogProps = {
  customerId: string;
  onClose: () => void;
};

export function ReceivablePlanMemoCreateDialog({
  customerId,
  onClose,
}: ReceivablePlanMemoCreateDialogProps): JSX.Element {
  const {
    content,
    fieldErrors,
    formError,
    isSubmitting,
    canSave,
    closeDialog,
    changeContent,
    submitMemo,
  } = useReceivablePlanMemoCreateForm(customerId, onClose);
  const contentErrorId = 'plan-memo-create-content-error';

  function handleOpenChange(nextOpen: boolean): void {
    if (!nextOpen) {
      closeDialog();
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    submitMemo();
  }

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent showCloseButton={!isSubmitting}>
        <form noValidate className="grid gap-4" onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>메모 입력</DialogTitle>
            <DialogDescription className={sectionDescription}>
              분납계획 메모 내용을 입력하세요.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="plan-memo-create-content" className={fieldLabel}>
              내용
            </Label>
            <Textarea
              id="plan-memo-create-content"
              name="content"
              value={content}
              maxLength={MAX_PLAN_MEMO_CONTENT_LENGTH}
              aria-required
              disabled={isSubmitting}
              onChange={changeContent}
              aria-invalid={fieldErrors?.content ? true : undefined}
              aria-describedby={fieldErrors?.content ? contentErrorId : undefined}
            />
            {fieldErrors?.content ? (
              <p id={contentErrorId} className="text-sm text-destructive">
                {fieldErrors.content}
              </p>
            ) : null}
          </div>
          {formError ? (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeDialog} disabled={isSubmitting}>
              취소
            </Button>
            <Button type="submit" disabled={!canSave} aria-busy={isSubmitting}>
              {isSubmitting ? '저장 중...' : '저장'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
