import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { toast } from 'sonner';

import {
  requestContractAction,
  requestContractDetail,
  requestRetainerApprovals,
  requestRetainerReview,
} from '~/features/contracts/api/contractApi';
import { contractQueryKeys } from '~/features/contracts/api/contractQuery';
import { customerQueryKeys } from '~/features/customers/api/customerQuery';
import { receivableQueryKeys } from '~/features/receivables/api/receivableQuery';
import { salesQueryKeys } from '~/features/sales/api/salesQuery';
import { todayQueryKeys } from '~/features/today/api/todayQuery';
import { ApiError } from '~/lib/apiClient';
import { readFormError } from '~/lib/formError';

import type { UseQueryResult } from '@tanstack/react-query';
import type {
  ContractAction,
  ContractActionResponse,
  ContractDetail,
  RetainerApprovalList,
  RetainerReviewSubmission,
} from '~/features/contracts/type';

export function useContractDetail(customerId: string): UseQueryResult<ContractDetail> {
  return useQuery({
    queryKey: contractQueryKeys.detail(customerId),
    queryFn: ({ signal }) => requestContractDetail(customerId, signal),
    enabled: customerId !== '',
  });
}

export function useRetainerApprovals(): UseQueryResult<RetainerApprovalList> {
  return useQuery({
    queryKey: contractQueryKeys.approvals(),
    queryFn: ({ signal }) => requestRetainerApprovals(signal),
  });
}

type ContractMutationState<T> = {
  submit: (input: T) => void;
  isPending: boolean;
  error: string | undefined;
  reset: () => void;
};

function useContractMutation<T>(
  mutationFn: (input: T) => Promise<ContractActionResponse>,
  onSuccess: () => void,
): ContractMutationState<T> {
  const queryClient = useQueryClient();
  const lock = useRef(false);
  const mutation = useMutation({
    mutationFn,
    onSuccess: (response) => {
      toast(response.pending ? '회사 관리자에게 승인을 요청했습니다.' : '처리했습니다.');
      onSuccess();
    },
    onSettled: async () => {
      lock.current = false;
      await Promise.all(
        [
          contractQueryKeys.all,
          customerQueryKeys.all,
          receivableQueryKeys.all,
          salesQueryKeys.all,
          todayQueryKeys.all,
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
  let error: string | undefined;
  if (mutation.isError) {
    error =
      mutation.error instanceof ApiError
        ? (readFormError(mutation.error.body) ?? '처리하지 못했습니다. 다시 시도하세요.')
        : '처리하지 못했습니다. 다시 시도하세요.';
  }
  return {
    submit: (input) => {
      if (lock.current) {
        return;
      }
      lock.current = true;
      mutation.mutate(input);
    },
    isPending: mutation.isPending,
    error,
    reset: () => {
      mutation.reset();
    },
  };
}

export function useContractAction(
  customerId: string,
  onSuccess: () => void,
): ContractMutationState<ContractAction> {
  return useContractMutation(
    (input: ContractAction) => requestContractAction(customerId, input),
    onSuccess,
  );
}

export function useRetainerReview(
  requestId: string,
  onSuccess: () => void,
): ContractMutationState<RetainerReviewSubmission> {
  return useContractMutation(
    (input: RetainerReviewSubmission) => requestRetainerReview(requestId, input),
    onSuccess,
  );
}
