import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { useReceivableRestore } from '~/features/receivables/hooks/useReceivableRestore';
import { formatWon } from '~/lib/money';

import type { JSX } from 'react';
import type { ReceivableDetail } from '~/features/receivables/type';

export function ReceivableRestoreDialog({ detail }: { detail: ReceivableDetail }): JSX.Element {
  const { customer } = detail;
  const restore = useReceivableRestore(customer);
  const adjustment = detail.plans.find((plan) => plan.kind === 'ADJUSTMENT');
  const refunded = customer.refundedAmount ?? 0;

  return (
    <>
      <Button type="button" size="sm" onClick={restore.openDialog}>
        다시 수임
      </Button>
      <Dialog
        open={restore.open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            restore.closeDialog();
          }
        }}
      >
        <DialogContent className="sm:max-w-md" showCloseButton={!restore.isSubmitting}>
          <DialogHeader>
            <DialogTitle>다시 수임</DialogTitle>
            <DialogDescription>
              {customer.name} 고객을 기존 계약일과 수임료를 유지한 채 수임으로 전환합니다. 취소할 때
              삭제된 분납 일정은 복구되지 않으므로 전환 후 필요한 일정을 추가하세요.
            </DialogDescription>
          </DialogHeader>
          {refunded > 0 || adjustment ? (
            <ul className="grid list-disc gap-2 pl-5 text-sm text-foreground">
              {refunded > 0 ? (
                <li>
                  환불 완료액 {formatWon(refunded)}은 입출금 내역에 남고, 환불액만큼 남은 수임료가
                  늘어납니다.
                </li>
              ) : null}
              {adjustment ? (
                <li>
                  {adjustment.receivedAmount > 0
                    ? `조정 수임료 중 받은 ${formatWon(adjustment.receivedAmount)}을 일반 회차로 전환합니다.`
                    : '입금이 없는 조정 수임료 일정은 삭제합니다. 환불된 입금 기록이 있으면 일반 회차로 보존합니다.'}
                </li>
              ) : null}
            </ul>
          ) : null}
          {restore.error ? (
            <p role="alert" className="text-sm text-destructive">
              {restore.error}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={restore.closeDialog}
              disabled={restore.isSubmitting}
            >
              닫기
            </Button>
            <Button
              type="button"
              onClick={restore.submit}
              disabled={restore.isSubmitting}
              aria-busy={restore.isSubmitting}
            >
              {restore.isSubmitting ? '전환 중...' : '수임으로 전환'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
