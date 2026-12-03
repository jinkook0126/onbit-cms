import { isSalesReport } from '~/features/sales/type';
import { ApiError, apiClient } from '~/lib/apiClient';

import type { SalesReport } from '~/features/sales/type';

export async function requestSalesReport(
  from: string,
  to: string,
  teamId: string,
  signal?: AbortSignal,
): Promise<SalesReport> {
  const search = new URLSearchParams({ from, to });
  if (teamId !== '') {
    search.set('team', teamId);
  }
  const result = await apiClient(`/api/sales?${search.toString()}`, { signal });
  if (!result.ok || !isSalesReport(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}
