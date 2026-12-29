import { useState } from 'react';

import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { RetainerApprovalCard } from '~/features/contracts/components/RetainerApprovalCard';
import { useRetainerApprovals } from '~/features/contracts/hooks/useContracts';
import { readQueryError } from '~/lib/formError';
import { pageAlert, pageSurface } from '~/lib/styles';

import type { JSX } from 'react';

export function RetainerApprovalBanner(): JSX.Element | null {
  const approvals = useRetainerApprovals();
  const [open, setOpen] = useState(false);

  if (approvals.isError) {
    return (
      <p role="alert" className={pageAlert}>
        {readQueryError(approvals.error, '총수임료 변경 승인 요청을 불러오지 못했습니다.')}
      </p>
    );
  }
  if (!approvals.data?.isAdmin) {
    return null;
  }
  const requests = approvals.data.requests;
  return (
    <>
      <section className={`${pageSurface} flex items-center justify-between gap-3 p-4`}>
        <Button
          type="button"
          variant="ghost"
          className="w-full justify-between"
          onClick={() => {
            setOpen(true);
          }}
        >
          <span>총수임료 변경 승인 대기</span>
          <span className="font-semibold tabular-nums">{requests.length}건</span>
        </Button>
      </section>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>총수임료 변경 승인 대기</DialogTitle>
            <DialogDescription>요청 내용과 변경 후 분납 일정을 확인하세요.</DialogDescription>
          </DialogHeader>
          {requests.length === 0 ? (
            <p className="text-sm text-muted-foreground">승인 대기 중인 요청이 없습니다.</p>
          ) : (
            <div className="grid gap-4">
              {requests.map((request) => (
                <RetainerApprovalCard
                  key={`${request.id}:${request.currentRequestedBalance}`}
                  request={request}
                />
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
