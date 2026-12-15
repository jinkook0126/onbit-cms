import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { useReceivablePlanMemoDelete } from '~/features/receivables/hooks/useReceivablePlanMemoDelete';

import type { JSX } from 'react';
import type { ReceivablePlanMemo } from '~/features/receivables/type';

type ReceivablePlanMemoDeleteDialogProps = {
  customerId: string;
  memo: ReceivablePlanMemo | null;
  onClose: () => void;
};

export function ReceivablePlanMemoDeleteDialog({
  customerId,
  memo,
  onClose,
}: ReceivablePlanMemoDeleteDialogProps): JSX.Element {
  const deletion = useReceivablePlanMemoDelete(customerId, onClose);

  function handleOpenChange(nextOpen: boolean): void {
    if (!nextOpen && !deletion.isPending) {
      onClose();
    }
  }

  function deleteMemo(): void {
    if (!memo || deletion.isPending) {
      return;
    }
    deletion.mutate(memo.id);
  }

  return (
    <Dialog open={memo !== null} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" showCloseButton={!deletion.isPending}>
        <DialogHeader>
          <DialogTitle>메모 삭제</DialogTitle>
          <DialogDescription>이 분납계획 메모를 삭제합니다.</DialogDescription>
        </DialogHeader>
        {deletion.isError ? (
          <p className="text-sm text-destructive" role="alert">
            분납계획 메모를 삭제하지 못했습니다. 다시 시도하세요.
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={deletion.isPending}>
            취소
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={deleteMemo}
            disabled={deletion.isPending || memo === null}
            aria-busy={deletion.isPending}
          >
            {deletion.isPending ? '삭제 중...' : '삭제'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
