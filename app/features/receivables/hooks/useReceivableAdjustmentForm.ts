import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { contractQueryKeys } from '~/features/contracts/api/contractQuery';
import { customerQueryKeys } from '~/features/customers/api/customerQuery';
import { requestReceivableAdjustment } from '~/features/receivables/api/receivableApi';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';

import type { ChangeEvent } from 'react';
import type {
  ReceivableAdjustmentFieldErrors,
  ReceivableAdjustmentSubmission,
} from '~/features/receivables/type';

type ReceivableAdjustmentFormState = {
  open: boolean;
  adjustedRetainerFee: string;
  paidOn: string;
  reason: string;
  changeReason: (value: string) => void;
  fieldErrors?: ReceivableAdjustmentFieldErrors;
  formError?: string;
  isSubmitting: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  changeAdjustedRetainerFee: (event: ChangeEvent<HTMLInputElement>) => void;
  changePaidOn: (value: string) => void;
  submitAdjustment: () => void;
};

const transportErrorMessage = '조정 수임료를 저장하지 못했습니다. 다시 시도하세요.';
const amountDigitLimit = 10;

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '').slice(0, amountDigitLimit);
}

export function useReceivableAdjustmentForm(
  customerId: string,
  initialAdjustedRetainerFee: string,
  initialPaidOn: string,
): ReceivableAdjustmentFormState {
  const queryClient = useQueryClient();
  const submitLock = useRef(false);
  const [open, setOpen] = useState(false);
  const [adjustedRetainerFee, setAdjustedRetainerFee] = useState(initialAdjustedRetainerFee);
  const [paidOn, setPaidOn] = useState(initialPaidOn);
  const [reason, setReason] = useState('');
  const mutation = useMutation({
    mutationFn: (submission: ReceivableAdjustmentSubmission) =>
      requestReceivableAdjustment(customerId, submission),
    onSuccess: (response) => {
      if (response.id === undefined || response.fieldErrors || response.formError) {
        return;
      }
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.detail(customerId) });
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.schedules() });
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.calendars() });
      void queryClient.invalidateQueries({
        queryKey: customerQueryKeys.installments(customerId),
      });
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: contractQueryKeys.all });
      toast('조정 수임료 변경 승인을 요청했습니다.');
    },
    onSettled: () => {
      submitLock.current = false;
    },
  });
  const response = mutation.isError ? undefined : mutation.data;

  function openDialog(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    setAdjustedRetainerFee(initialAdjustedRetainerFee);
    setPaidOn(initialPaidOn);
    setReason('');
    mutation.reset();
    setOpen(true);
  }

  function closeDialog(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    setOpen(false);
  }

  function submitAdjustment(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    submitLock.current = true;
    mutation.mutate({ adjustedRetainerFee, paidOn, reason });
  }

  return {
    open,
    adjustedRetainerFee,
    paidOn,
    fieldErrors: response?.fieldErrors,
    formError: mutation.isError ? transportErrorMessage : response?.formError,
    isSubmitting: mutation.isPending,
    openDialog,
    closeDialog,
    changeAdjustedRetainerFee: (event) => {
      setAdjustedRetainerFee(digitsOnly(event.target.value));
    },
    changePaidOn: setPaidOn,
    reason,
    changeReason: setReason,
    submitAdjustment,
  };
}
