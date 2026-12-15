import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { requestReceivablePlanMemoDelete } from '~/features/receivables/api/receivableApi';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';

import type { UseMutationResult } from '@tanstack/react-query';

export function useReceivablePlanMemoDelete(
  customerId: string,
  onDeleted: () => void,
): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memoId: string) => requestReceivablePlanMemoDelete(customerId, memoId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: receivableQueryKeys.planMemos(customerId) });
      toast('분납계획 메모를 삭제했습니다.');
      onDeleted();
    },
  });
}
