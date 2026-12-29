import { isRecord } from '~/features/contracts/type';
import { ApiError, apiClient } from '~/lib/apiClient';

import type {
  ContractAction,
  ContractActionResponse,
  ContractDetail,
  RetainerApprovalList,
  RetainerReviewSubmission,
} from '~/features/contracts/type';

function isContractDetail(value: unknown): value is ContractDetail {
  return (
    isRecord(value) &&
    typeof value.customerId === 'string' &&
    typeof value.isAdmin === 'boolean' &&
    typeof value.cancelled === 'boolean' &&
    typeof value.contractedOn === 'string' &&
    typeof value.retainerFee === 'number' &&
    typeof value.receivedAmount === 'number' &&
    typeof value.refundedAmount === 'number' &&
    typeof value.netReceived === 'number' &&
    typeof value.balance === 'number' &&
    typeof value.settlementAmount === 'number' &&
    Array.isArray(value.pendingRefunds) &&
    Array.isArray(value.cancellations) &&
    Array.isArray(value.closedInstallments) &&
    Array.isArray(value.activeSchedule) &&
    Array.isArray(value.requests) &&
    Array.isArray(value.transactions) &&
    Array.isArray(value.audits) &&
    Array.isArray(value.correctionRequests)
  );
}

function isApprovalList(value: unknown): value is RetainerApprovalList {
  return isRecord(value) && typeof value.isAdmin === 'boolean' && Array.isArray(value.requests);
}

function isActionResponse(value: unknown): value is ContractActionResponse {
  return isRecord(value) && typeof value.id === 'string' && typeof value.pending === 'boolean';
}

export async function requestContractDetail(
  customerId: string,
  signal?: AbortSignal,
): Promise<ContractDetail> {
  const result = await apiClient(`/api/customers/${encodeURIComponent(customerId)}/contract`, {
    signal,
  });
  if (!result.ok || !isContractDetail(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestContractAction(
  customerId: string,
  action: ContractAction,
): Promise<ContractActionResponse> {
  const result = await apiClient(`/api/customers/${encodeURIComponent(customerId)}/contract`, {
    method: 'POST',
    body: action,
  });
  if (!result.ok || !isActionResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestRetainerApprovals(
  signal?: AbortSignal,
): Promise<RetainerApprovalList> {
  const result = await apiClient('/api/contracts/approvals', { signal });
  if (!result.ok || !isApprovalList(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestRetainerReview(
  requestId: string,
  submission: RetainerReviewSubmission,
): Promise<ContractActionResponse> {
  const result = await apiClient(`/api/contracts/approvals/${encodeURIComponent(requestId)}`, {
    method: 'POST',
    body: submission,
  });
  if (!result.ok || !isActionResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}
