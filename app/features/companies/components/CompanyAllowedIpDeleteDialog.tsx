import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { useCompanyAllowedIpDelete } from '~/features/companies/hooks/useCompanyAllowedIpDelete';

import type { JSX } from 'react';
import type { CompanyAllowedIp } from '~/features/companies/type';

type CompanyAllowedIpDeleteDialogProps = {
  companyId: string;
  allowedIp: CompanyAllowedIp | null;
  onClose: () => void;
};

export function CompanyAllowedIpDeleteDialog({
  companyId,
  allowedIp,
  onClose,
}: CompanyAllowedIpDeleteDialogProps): JSX.Element {
  const deletion = useCompanyAllowedIpDelete(companyId, onClose);

  function handleOpenChange(nextOpen: boolean): void {
    if (!nextOpen && !deletion.isPending) {
      onClose();
    }
  }

  function deleteIp(): void {
    if (!allowedIp || deletion.isPending) {
      return;
    }
    deletion.mutate(allowedIp.id);
  }

  return (
    <Dialog open={allowedIp !== null} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" showCloseButton={!deletion.isPending}>
        <DialogHeader>
          <DialogTitle>접근 IP 삭제</DialogTitle>
          <DialogDescription>
            {allowedIp
              ? `${allowedIp.address} 주소를 허용 목록에서 삭제합니다.`
              : '접근 IP를 삭제합니다.'}
          </DialogDescription>
        </DialogHeader>
        {deletion.isError ? (
          <p className="text-sm text-destructive" role="alert">
            IP를 삭제하지 못했습니다. 다시 시도하세요.
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={deletion.isPending}>
            취소
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={deleteIp}
            disabled={deletion.isPending || allowedIp === null}
            aria-busy={deletion.isPending}
          >
            {deletion.isPending ? '삭제 중...' : '삭제'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
