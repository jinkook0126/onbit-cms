import { useQuery } from '@tanstack/react-query';

import { requestReceivablePlanMemos } from '~/features/receivables/api/receivableApi';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';

import type { UseQueryResult } from '@tanstack/react-query';
import type { ReceivablePlanMemoListResponse } from '~/features/receivables/type';

export function useReceivablePlanMemos(
  customerId: string,
): UseQueryResult<ReceivablePlanMemoListResponse> {
  return useQuery({
    queryKey: receivableQueryKeys.planMemos(customerId),
    queryFn: ({ signal }) => requestReceivablePlanMemos(customerId, signal),
    enabled: customerId !== '',
  });
}
