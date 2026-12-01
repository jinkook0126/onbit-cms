import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { installmentScheduleLabel } from '~/features/customers/type';
import { useReceivableInstallmentDelete } from '~/features/receivables/hooks/useReceivableInstallmentDelete';
import { ApiError } from '~/lib/apiClient';

import type { JSX } from 'react';
import type { ReceivablePlanItem } from '~/features/receivables/type';

type ReceivableInstallmentDeleteDialogProps = {
  customerId: string;
  plan: ReceivablePlanItem | null;
  onClose: () => void;
};

function deleteErrorMessage(error: Error): string {
  if (error instanceof ApiError && error.status === 409) {
    return '수납액이 있는 일정은 삭제할 수 없습니다.';
  }
  return '분납 일정을 삭제하지 못했습니다. 다시 시도하세요.';
}

export function ReceivableInstallmentDeleteDialog({
  customerId,
  plan,
  onClose,
}: ReceivableInstallmentDeleteDialogProps): JSX.Element {
  const deletion = useReceivableInstallmentDelete(customerId, onClose);
  const label = plan ? installmentScheduleLabel(plan) : '일정';

  function handleOpenChange(nextOpen: boolean): void {
    if (!nextOpen && !deletion.isPending) {
      onClose();
    }
  }

  function deleteInstallment(): void {
    if (!plan || deletion.isPending) {
      return;
    }
    deletion.mutate(plan.id);
  }

  return (
    <Dialog open={plan !== null} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" showCloseButton={!deletion.isPending}>
        <DialogHeader>
          <DialogTitle>일정 삭제</DialogTitle>
          <DialogDescription>
            {label} 일정을 삭제합니다. 수납액이 없는 일정만 삭제할 수 있습니다.
          </DialogDescription>
        </DialogHeader>
        {deletion.isError ? (
          <p className="text-sm text-destructive" role="alert">
            {deleteErrorMessage(deletion.error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={deletion.isPending}>
            취소
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={deleteInstallment}
            disabled={deletion.isPending || plan === null}
            aria-busy={deletion.isPending}
          >
            {deletion.isPending ? '삭제 중...' : '삭제'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
