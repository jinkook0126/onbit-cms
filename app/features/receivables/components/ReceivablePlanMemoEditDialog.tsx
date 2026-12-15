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
import { useReceivablePlanMemoEditForm } from '~/features/receivables/hooks/useReceivablePlanMemoEditForm';
import { MAX_PLAN_MEMO_CONTENT_LENGTH } from '~/features/receivables/type';
import { fieldLabel, sectionDescription } from '~/lib/styles';

import type { JSX, SubmitEvent } from 'react';
import type { ReceivablePlanMemo } from '~/features/receivables/type';

type ReceivablePlanMemoEditDialogProps = {
  customerId: string;
  memo: ReceivablePlanMemo;
  onClose: () => void;
};

export function ReceivablePlanMemoEditDialog({
  customerId,
  memo,
  onClose,
}: ReceivablePlanMemoEditDialogProps): JSX.Element {
  const {
    content,
    fieldErrors,
    formError,
    isSubmitting,
    canSave,
    closeDialog,
    changeContent,
    submitMemo,
  } = useReceivablePlanMemoEditForm(customerId, memo, onClose);
  const contentErrorId = 'plan-memo-edit-content-error';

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
            <DialogTitle>메모 수정</DialogTitle>
            <DialogDescription className={sectionDescription}>
              메모 내용을 수정하세요. 작성일은 바꾸지 않습니다.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="plan-memo-edit-content" className={fieldLabel}>
              내용
            </Label>
            <Textarea
              id="plan-memo-edit-content"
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
