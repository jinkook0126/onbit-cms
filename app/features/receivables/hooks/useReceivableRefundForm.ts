import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { requestReceivableRefund } from '~/features/receivables/api/receivableApi';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';

import type { ChangeEvent } from 'react';
import type {
  ReceivableRefundFieldErrors,
  ReceivableRefundSubmission,
} from '~/features/receivables/type';

type ReceivableRefundFormState = {
  open: boolean;
  refundedOn: string;
  amount: string;
  fieldErrors?: ReceivableRefundFieldErrors;
  formError?: string;
  isSubmitting: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  changeRefundedOn: (value: string) => void;
  changeAmount: (event: ChangeEvent<HTMLInputElement>) => void;
  submitRefund: () => void;
};

const transportErrorMessage = '환불 완료를 저장하지 못했습니다. 다시 시도하세요.';
const amountDigitLimit = 10;

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '').slice(0, amountDigitLimit);
}

export function useReceivableRefundForm(
  customerId: string,
  initialAmount: string,
): ReceivableRefundFormState {
  const queryClient = useQueryClient();
  const submitLock = useRef(false);
  const [open, setOpen] = useState(false);
  const [refundedOn, setRefundedOn] = useState('');
  const [amount, setAmount] = useState(initialAmount);
  const mutation = useMutation({
    mutationFn: (submission: ReceivableRefundSubmission) =>
      requestReceivableRefund(customerId, submission),
    onSuccess: (response) => {
      if (response.id === undefined || response.fieldErrors || response.formError) {
        return;
      }
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.detail(customerId) });
      setOpen(false);
      toast('환불 완료로 바꿨습니다.');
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
    setRefundedOn('');
    setAmount(initialAmount);
    mutation.reset();
    setOpen(true);
  }

  function closeDialog(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    setOpen(false);
  }

  function submitRefund(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    submitLock.current = true;
    mutation.mutate({ refundedOn, amount });
  }

  return {
    open,
    refundedOn,
    amount,
    fieldErrors: response?.fieldErrors,
    formError: mutation.isError ? transportErrorMessage : response?.formError,
    isSubmitting: mutation.isPending,
    openDialog,
    closeDialog,
    changeRefundedOn: setRefundedOn,
    changeAmount: (event) => {
      setAmount(digitsOnly(event.target.value));
    },
    submitRefund,
  };
}
