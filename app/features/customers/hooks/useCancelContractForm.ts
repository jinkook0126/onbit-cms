import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { contractQueryKeys } from '~/features/contracts/api/contractQuery';
import { requestContractCancellation } from '~/features/customers/api/customerApi';
import { customerQueryKeys, replaceCustomerDetail } from '~/features/customers/api/customerQuery';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';
import { salesQueryKeys } from '~/features/sales/api/salesQuery';
import { todayQueryKeys } from '~/features/today/api/todayQuery';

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
  retainerFee: string;
  retainerChangeReason: string;
  fieldErrors?: ContractCancellationFieldErrors;
  formError?: string;
  isSubmitting: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  changeCancelledOn: (value: string) => void;
  changeReason: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  changeExpectedRefundAmount: (event: ChangeEvent<HTMLInputElement>) => void;
  changeRetainerFee: (value: string) => void;
  changeRetainerChangeReason: (value: string) => void;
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
  const [retainerFee, setRetainerFee] = useState('');
  const [retainerChangeReason, setRetainerChangeReason] = useState('');
  const mutation = useMutation({
    mutationFn: (submission: ContractCancellationSubmission) =>
      requestContractCancellation(customerId, submission),
    onSuccess: (response, variables) => {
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
      void queryClient.invalidateQueries({ queryKey: contractQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: todayQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: salesQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.installments(customerId) });
      setOpen(false);
      toast(
        variables.retainerFee
          ? '계약을 취소하고 총수임료 변경 승인을 요청했습니다.'
          : '계약을 취소했습니다.',
      );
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
    setRetainerFee('');
    setRetainerChangeReason('');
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
    mutation.mutate({
      cancelledOn,
      reason,
      expectedRefundAmount,
      ...(retainerFee !== '' ? { retainerFee, retainerChangeReason } : {}),
    });
  }

  return {
    open,
    cancelledOn,
    reason,
    expectedRefundAmount,
    retainerFee,
    retainerChangeReason,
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
    changeRetainerFee: (value) => {
      setRetainerFee(digitsOnly(value));
    },
    changeRetainerChangeReason: setRetainerChangeReason,
    submitCancellation,
  };
}
