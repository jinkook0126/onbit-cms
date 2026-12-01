import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { requestContractCancellation } from '~/features/customers/api/customerApi';
import { customerQueryKeys, replaceCustomerDetail } from '~/features/customers/api/customerQuery';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';

import type { ChangeEvent } from 'react';
import type {
  ContractCancellationFieldErrors,
  ContractCancellationSubmission,
} from '~/features/customers/type';

type CancelContractFormState = {
  open: boolean;
  cancelledOn: string;
  reason: string;
  expectedRefundAmount: string;
  fieldErrors?: ContractCancellationFieldErrors;
  formError?: string;
  isSubmitting: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  changeCancelledOn: (value: string) => void;
  changeReason: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  changeExpectedRefundAmount: (event: ChangeEvent<HTMLInputElement>) => void;
  submitCancellation: () => void;
};

const transportErrorMessage = '계약을 취소하지 못했습니다. 다시 시도하세요.';
const amountDigitLimit = 10;

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '').slice(0, amountDigitLimit);
}

export function useCancelContractForm(customerId: string): CancelContractFormState {
  const queryClient = useQueryClient();
  const submitLock = useRef(false);
  const [open, setOpen] = useState(false);
  const [cancelledOn, setCancelledOn] = useState('');
  const [reason, setReason] = useState('');
  const [expectedRefundAmount, setExpectedRefundAmount] = useState('');
  const mutation = useMutation({
    mutationFn: (submission: ContractCancellationSubmission) =>
      requestContractCancellation(customerId, submission),
    onSuccess: (response) => {
      if (response.status === undefined || response.fieldErrors || response.formError) {
        return;
      }
      replaceCustomerDetail(queryClient, customerId, { status: response.status });
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.detail(customerId) });
      void queryClient.invalidateQueries({
        queryKey: customerQueryKeys.consultations(customerId),
      });
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.summary(customerId) });
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.detail(customerId) });
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.schedules() });
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.calendars() });
      setOpen(false);
      toast('계약을 취소했습니다.');
    },
    onSettled: () => {
      submitLock.current = false;
    },
  });
  const response = mutation.isError ? undefined : mutation.data;

  function resetForm(): void {
    setCancelledOn('');
    setReason('');
    setExpectedRefundAmount('');
    mutation.reset();
  }

  function openDialog(): void {
    resetForm();
    setOpen(true);
  }

  function closeDialog(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    setOpen(false);
  }

  function submitCancellation(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    submitLock.current = true;
    mutation.mutate({ cancelledOn, reason, expectedRefundAmount });
  }

  return {
    open,
    cancelledOn,
    reason,
    expectedRefundAmount,
    fieldErrors: response?.fieldErrors,
    formError: mutation.isError ? transportErrorMessage : response?.formError,
    isSubmitting: mutation.isPending,
    openDialog,
    closeDialog,
    changeCancelledOn: setCancelledOn,
    changeReason: (event) => {
      setReason(event.target.value);
    },
    changeExpectedRefundAmount: (event) => {
      setExpectedRefundAmount(digitsOnly(event.target.value));
    },
    submitCancellation,
  };
}
