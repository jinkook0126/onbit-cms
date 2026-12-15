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
import { useCompanyAllowedIpForm } from '~/features/companies/hooks/useCompanyAllowedIpForm';
import { fieldLabel, sectionDescription } from '~/lib/styles';

import type { JSX, SubmitEvent } from 'react';
import type { CompanyAllowedIp } from '~/features/companies/type';

type CompanyAllowedIpFormDialogProps = {
  companyId: string;
  allowedIp: CompanyAllowedIp | null;
  onClose: () => void;
};

function preventDialogDismiss(event: { preventDefault: () => void }): void {
  event.preventDefault();
}

export function CompanyAllowedIpFormDialog({
  companyId,
  allowedIp,
  onClose,
}: CompanyAllowedIpFormDialogProps): JSX.Element {
  const {
    address,
    fieldErrors,
    formError,
    isSubmitting,
    canSave,
    closeDialog,
    changeAddress,
    submitAddress,
  } = useCompanyAllowedIpForm(companyId, allowedIp, onClose);
  const editing = allowedIp !== null;
  const addressErrorId = 'company-allowed-ip-address-error';

  function handleOpenChange(nextOpen: boolean): void {
    if (!nextOpen) {
      closeDialog();
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    submitAddress();
  }

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={!isSubmitting}
        onFocusOutside={preventDialogDismiss}
        onInteractOutside={isSubmitting ? preventDialogDismiss : undefined}
        onPointerDownOutside={isSubmitting ? preventDialogDismiss : undefined}
      >
        <form noValidate className="grid gap-4" onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{editing ? '접근 IP 수정' : '접근 IP 등록'}</DialogTitle>
            <DialogDescription className={sectionDescription}>
              이 회사 계정이 로그인할 수 있는 IPv4 주소를 입력하세요.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="company-allowed-ip-address" className={fieldLabel}>
              IP
            </Label>
            <Input
              id="company-allowed-ip-address"
              name="address"
              value={address}
              autoComplete="off"
              spellCheck={false}
              placeholder="127.0.0.1"
              className="font-mono font-medium"
              maxLength={15}
              aria-required
              disabled={isSubmitting}
              onChange={changeAddress}
              aria-invalid={fieldErrors?.address ? true : undefined}
              aria-describedby={fieldErrors?.address ? addressErrorId : undefined}
            />
            {fieldErrors?.address ? (
              <p id={addressErrorId} className="text-sm text-destructive">
                {fieldErrors.address}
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
