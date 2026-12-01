import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { customerQueryKeys } from '~/features/customers/api/customerQuery';
import { requestReceivableScheduleAdd } from '~/features/receivables/api/receivableApi';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';
import { todayQueryKeys } from '~/features/today/api/todayQuery';

import type { ChangeEvent } from 'react';
import type {
  ReceivableScheduleAddFieldErrors,
  ReceivableScheduleAddSubmission,
} from '~/features/receivables/type';

type ReceivableScheduleAddFormState = {
  open: boolean;
  kind: string;
  promisedOn: string;
  scheduledAmount: string;
  fieldErrors?: ReceivableScheduleAddFieldErrors;
  formError?: string;
  isSubmitting: boolean;
  openDialog: () => void;
  closeDialog: () => void;
  changeKind: (kind: string) => void;
  changePromisedOn: (value: string) => void;
  changeScheduledAmount: (event: ChangeEvent<HTMLInputElement>) => void;
  submitSchedule: () => void;
};

const transportErrorMessage = '분납 일정을 추가하지 못했습니다. 다시 시도하세요.';
const amountDigitLimit = 10;

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '').slice(0, amountDigitLimit);
}

export function useReceivableScheduleAddForm(
  customerId: string,
  hasDeposit: boolean,
): ReceivableScheduleAddFormState {
  const queryClient = useQueryClient();
  const submitLock = useRef(false);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(hasDeposit ? 'INSTALLMENT' : 'DEPOSIT');
  const [promisedOn, setPromisedOn] = useState('');
  const [scheduledAmount, setScheduledAmount] = useState('');
  const mutation = useMutation({
    mutationFn: (submission: ReceivableScheduleAddSubmission) =>
      requestReceivableScheduleAdd(customerId, submission),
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
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.summary(customerId) });
      void queryClient.invalidateQueries({ queryKey: todayQueryKeys.all });
      setOpen(false);
      toast('분납 일정을 추가했습니다.');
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
    setKind(hasDeposit ? 'INSTALLMENT' : 'DEPOSIT');
    setPromisedOn('');
    setScheduledAmount('');
    mutation.reset();
    setOpen(true);
  }

  function closeDialog(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    setOpen(false);
  }

  function submitSchedule(): void {
    if (submitLock.current || mutation.isPending) {
      return;
    }
    submitLock.current = true;
    mutation.mutate({ kind, promisedOn, scheduledAmount });
  }

  return {
    open,
    kind,
    promisedOn,
    scheduledAmount,
    fieldErrors: response?.fieldErrors,
    formError: mutation.isError ? transportErrorMessage : response?.formError,
    isSubmitting: mutation.isPending,
    openDialog,
    closeDialog,
    changeKind: setKind,
    changePromisedOn: setPromisedOn,
    changeScheduledAmount: (event) => {
      setScheduledAmount(digitsOnly(event.target.value));
    },
    submitSchedule,
  };
}
