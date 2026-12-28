import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { customerQueryKeys } from '~/features/customers/api/customerQuery';
import { requestReceivableRestore } from '~/features/receivables/api/receivableApi';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';
import { salesQueryKeys } from '~/features/sales/api/salesQuery';
import { todayQueryKeys } from '~/features/today/api/todayQuery';

import type { ReceivableCustomerSummary } from '~/features/receivables/type';

type ReceivableRestoreState = {
  open: boolean;
  isSubmitting: boolean;
  error: string | undefined;
  openDialog: () => void;
  closeDialog: () => void;
  submit: () => void;
};

const fallbackError = '재수임을 처리하지 못했습니다. 다시 시도하세요.';

export function useReceivableRestore(customer: ReceivableCustomerSummary): ReceivableRestoreState {
  const queryClient = useQueryClient();
  const submitLock = useRef(false);
  const [open, setOpen] = useState(false);

  function invalidate(): void {
    void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.all });
    void queryClient.invalidateQueries({ queryKey: customerQueryKeys.all });
    void queryClient.invalidateQueries({ queryKey: todayQueryKeys.all });
    void queryClient.invalidateQueries({ queryKey: salesQueryKeys.all });
  }

  const mutation = useMutation({
    mutationFn: () => {
      if (customer.cancelledOn === null) {
        throw new Error(fallbackError);
      }
      return requestReceivableRestore(customer.id, {
        cancelledOn: customer.cancelledOn,
        cancelReason: customer.cancelReason,
        expectedRefundAmount: customer.expectedRefundAmount,
        refundedAmount: customer.refundedAmount,
        refundCompletedOn: customer.refundCompletedOn,
        adjustedRetainerFee: customer.adjustedRetainerFee,
        adjustmentPaidOn: customer.adjustmentPaidOn,
      });
    },
    onSuccess: (response) => {
      invalidate();
      if (response.id !== undefined && response.formError === undefined) {
        setOpen(false);
        toast('수임으로 다시 전환했습니다.');
      }
    },
    onError: invalidate,
    onSettled: () => {
      submitLock.current = false;
    },
  });

  function openDialog(): void {
    mutation.reset();
    setOpen(true);
  }

  function closeDialog(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    setOpen(false);
  }

  function submit(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    submitLock.current = true;
    mutation.mutate();
  }

  return {
    open,
    isSubmitting: mutation.isPending,
    error: mutation.isError ? fallbackError : mutation.data?.formError,
    openDialog,
    closeDialog,
    submit,
  };
}
