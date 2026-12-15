import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import {
  requestCompanyAllowedIpCreate,
  requestCompanyAllowedIpUpdate,
} from '~/features/companies/api/companyApi';
import { companyQueryKeys } from '~/features/companies/api/companyQuery';

import type { ChangeEvent } from 'react';
import type {
  CompanyAllowedIp,
  CompanyAllowedIpFieldErrors,
  CompanyAllowedIpSubmission,
} from '~/features/companies/type';

type CompanyAllowedIpFormState = {
  address: string;
  fieldErrors?: CompanyAllowedIpFieldErrors;
  formError?: string;
  isSubmitting: boolean;
  canSave: boolean;
  closeDialog: () => void;
  changeAddress: (event: ChangeEvent<HTMLInputElement>) => void;
  submitAddress: () => void;
};

const MAX_ADDRESS_LENGTH = 15;

export function useCompanyAllowedIpForm(
  companyId: string,
  allowedIp: CompanyAllowedIp | null,
  onClose: () => void,
): CompanyAllowedIpFormState {
  const queryClient = useQueryClient();
  const submitLock = useRef(false);
  const [address, setAddress] = useState(allowedIp?.address ?? '');
  const mutation = useMutation({
    mutationFn: (submission: CompanyAllowedIpSubmission) =>
      allowedIp
        ? requestCompanyAllowedIpUpdate(companyId, allowedIp.id, submission)
        : requestCompanyAllowedIpCreate(companyId, submission),
    onSuccess: (response) => {
      if (!response.allowedIp || response.fieldErrors || response.formError) {
        return;
      }
      void queryClient.invalidateQueries({ queryKey: companyQueryKeys.detail(companyId) });
      toast(allowedIp ? 'IP를 수정했습니다.' : 'IP를 등록했습니다.');
      onClose();
    },
    onSettled: () => {
      submitLock.current = false;
    },
  });
  const response = mutation.isError ? undefined : mutation.data;
  const transportErrorMessage = allowedIp
    ? 'IP를 수정하지 못했습니다. 다시 시도하세요.'
    : 'IP를 등록하지 못했습니다. 다시 시도하세요.';

  function closeDialog(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    onClose();
  }

  function changeAddress(event: ChangeEvent<HTMLInputElement>): void {
    setAddress(event.currentTarget.value.slice(0, MAX_ADDRESS_LENGTH));
  }

  function submitAddress(): void {
    if (submitLock.current || mutation.isPending || address.trim() === '') {
      return;
    }
    submitLock.current = true;
    mutation.mutate({ address: address.trim() });
  }

  return {
    address,
    fieldErrors: response?.fieldErrors,
    formError: mutation.isError ? transportErrorMessage : response?.formError,
    isSubmitting: mutation.isPending,
    canSave: address.trim() !== '' && !mutation.isPending,
    closeDialog,
    changeAddress,
    submitAddress,
  };
}
