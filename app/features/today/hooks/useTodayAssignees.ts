import { useQuery } from '@tanstack/react-query';

import { requestTodayAssignees } from '~/features/today/api/todayApi';
import { todayQueryKeys } from '~/features/today/api/todayQuery';

import type { UseQueryResult } from '@tanstack/react-query';
import type { TodayAssignees } from '~/features/today/type';

export function useTodayAssignees(): UseQueryResult<TodayAssignees> {
  return useQuery({
    queryKey: todayQueryKeys.assignees(),
    queryFn: ({ signal }) => requestTodayAssignees(signal),
  });
}
