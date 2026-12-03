import { useQuery } from '@tanstack/react-query';

import { requestSalesReport } from '~/features/sales/api/salesApi';
import { salesQueryKeys } from '~/features/sales/api/salesQuery';

import type { UseQueryResult } from '@tanstack/react-query';
import type { SalesReport } from '~/features/sales/type';

export function useSalesReport(
  from: string,
  to: string,
  teamId: string,
  enabled = true,
): UseQueryResult<SalesReport> {
  return useQuery({
    queryKey: salesQueryKeys.report(from, to, teamId),
    queryFn: ({ signal }) => requestSalesReport(from, to, teamId, signal),
    enabled,
  });
}
