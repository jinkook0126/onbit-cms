import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { customerQueryKeys } from '~/features/customers/api/customerQuery';
import { requestReceivableInstallmentDelete } from '~/features/receivables/api/receivableApi';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';
import { todayQueryKeys } from '~/features/today/api/todayQuery';

import type { UseMutationResult } from '@tanstack/react-query';

export function useReceivableInstallmentDelete(
  customerId: string,
  onDeleted: () => void,
): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (installmentId: string) =>
      requestReceivableInstallmentDelete(customerId, installmentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.detail(customerId) });
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.schedules() });
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.calendars() });
      void queryClient.invalidateQueries({
        queryKey: customerQueryKeys.installments(customerId),
      });
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.summary(customerId) });
      void queryClient.invalidateQueries({ queryKey: todayQueryKeys.all });
      toast('분납 일정을 삭제했습니다.');
      onDeleted();
    },
  });
}
