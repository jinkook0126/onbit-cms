import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { requestCompanyAllowedIpDelete } from '~/features/companies/api/companyApi';
import { companyQueryKeys } from '~/features/companies/api/companyQuery';

import type { UseMutationResult } from '@tanstack/react-query';

export function useCompanyAllowedIpDelete(
  companyId: string,
  onClose: () => void,
): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ipId: string) => requestCompanyAllowedIpDelete(companyId, ipId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: companyQueryKeys.detail(companyId) });
      toast('IP를 삭제했습니다.');
      onClose();
    },
  });
}
