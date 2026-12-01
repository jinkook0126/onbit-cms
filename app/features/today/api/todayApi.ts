import { isTodayAssignees, isTodayWork } from '~/features/today/type';
import { ApiError, apiClient } from '~/lib/apiClient';

import type { TodayAssignees, TodayWork } from '~/features/today/type';

export async function requestTodayAssignees(signal?: AbortSignal): Promise<TodayAssignees> {
  const result = await apiClient('/api/today/assignees', { signal });
  if (!result.ok || !isTodayAssignees(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestTodayWork(
  from: string,
  to: string,
  assigneeId: string,
  signal?: AbortSignal,
): Promise<TodayWork> {
  const search = new URLSearchParams({ from, to });
  if (assigneeId !== '') {
    search.set('assignee', assigneeId);
  }
  const result = await apiClient(`/api/today?${search.toString()}`, { signal });
  if (!result.ok || !isTodayWork(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}
