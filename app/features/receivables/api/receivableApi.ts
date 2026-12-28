import {
  isReceivableAdjustmentResponse,
  isReceivablePlanMemoListResponse,
  isReceivablePlanMemoResponse,
  isReceivableRefundResponse,
  isReceivableRestoreResponse,
  isReceivableCalendarResponse,
  isReceivableDetail,
  isReceivableInstallmentResponse,
  isReceivableListResponse,
  isReceivableScheduleAddResponse,
  isReceivableScheduleResponse,
  receivablePaymentFilterParam,
} from '~/features/receivables/type';
import { ApiError, apiClient } from '~/lib/apiClient';

import type {
  ReceivableAdjustmentResponse,
  ReceivableAdjustmentSubmission,
  ReceivablePlanMemoListResponse,
  ReceivablePlanMemoResponse,
  ReceivablePlanMemoSubmission,
  ReceivableRefundResponse,
  ReceivableRefundSubmission,
  ReceivableRestoreResponse,
  ReceivableRestoreSubmission,
  ReceivableCalendarParams,
  ReceivableCalendarResponse,
  ReceivableDetail,
  ReceivableInstallmentResponse,
  ReceivableInstallmentSubmission,
  ReceivableListParams,
  ReceivableListResponse,
  ReceivableScheduleAddResponse,
  ReceivableScheduleAddSubmission,
  ReceivableScheduleParams,
  ReceivableScheduleResponse,
} from '~/features/receivables/type';

const receivablesApiPath = '/api/receivables';

function receivablesPath(params: ReceivableListParams): string {
  const search = new URLSearchParams();
  if (params.field !== 'name') {
    search.set('field', params.field);
  }
  if (params.keyword !== '') {
    search.set('q', params.keyword);
  }
  if (params.from !== '') {
    search.set('from', params.from);
  }
  if (params.to !== '') {
    search.set('to', params.to);
  }
  const status = receivablePaymentFilterParam(params.status);
  if (status !== null) {
    search.set('status', status);
  }
  if (params.sort === 'asc') {
    search.set('sort', params.sort);
  }
  if (params.page > 1) {
    search.set('page', String(params.page));
  }
  const query = search.toString();
  if (query === '') {
    return receivablesApiPath;
  }
  return `${receivablesApiPath}?${query}`;
}

export async function requestReceivableList(
  params: ReceivableListParams,
  signal?: AbortSignal,
): Promise<ReceivableListResponse> {
  const result = await apiClient(receivablesPath(params), { signal });
  if (!result.ok || !isReceivableListResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestReceivableDetail(
  customerId: string,
  signal?: AbortSignal,
): Promise<ReceivableDetail> {
  const result = await apiClient(`${receivablesApiPath}/${customerId}`, { signal });
  if (!result.ok || !isReceivableDetail(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

function receivableSchedulePath(params: ReceivableScheduleParams): string {
  const search = new URLSearchParams();
  search.set('date', params.date);
  if (params.name !== '') {
    search.set('name', params.name);
  }
  return `${receivablesApiPath}/schedule?${search.toString()}`;
}

export async function requestReceivableAdjustment(
  customerId: string,
  submission: ReceivableAdjustmentSubmission,
): Promise<ReceivableAdjustmentResponse> {
  const result = await apiClient(`${receivablesApiPath}/${customerId}/adjustment`, {
    method: 'POST',
    body: submission,
  });
  if (!isReceivableAdjustmentResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestReceivableRefund(
  customerId: string,
  submission: ReceivableRefundSubmission,
): Promise<ReceivableRefundResponse> {
  const result = await apiClient(`${receivablesApiPath}/${customerId}/refund`, {
    method: 'POST',
    body: submission,
  });
  if (!isReceivableRefundResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestReceivableRestore(
  customerId: string,
  submission: ReceivableRestoreSubmission,
): Promise<ReceivableRestoreResponse> {
  const result = await apiClient(
    `${receivablesApiPath}/${encodeURIComponent(customerId)}/restore`,
    {
      method: 'POST',
      body: submission,
    },
  );
  if (!isReceivableRestoreResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  if (!result.ok && result.body.formError === undefined) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestReceivableScheduleAdd(
  customerId: string,
  submission: ReceivableScheduleAddSubmission,
): Promise<ReceivableScheduleAddResponse> {
  const result = await apiClient(`${receivablesApiPath}/${customerId}/installments`, {
    method: 'POST',
    body: submission,
  });
  if (!isReceivableScheduleAddResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestReceivableInstallmentDelete(
  customerId: string,
  installmentId: string,
): Promise<void> {
  const result = await apiClient(
    `${receivablesApiPath}/${customerId}/installments/${encodeURIComponent(installmentId)}`,
    { method: 'DELETE' },
  );
  if (!result.ok) {
    throw new ApiError(result.status, result.body);
  }
}

export async function requestReceivableInstallment(
  customerId: string,
  installmentId: string,
  submission: ReceivableInstallmentSubmission,
): Promise<ReceivableInstallmentResponse> {
  const result = await apiClient(
    `${receivablesApiPath}/${customerId}/installments/${encodeURIComponent(installmentId)}`,
    { method: 'PATCH', body: submission },
  );
  if (!isReceivableInstallmentResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

function receivableCalendarPath(params: ReceivableCalendarParams): string {
  const search = new URLSearchParams();
  search.set('month', params.month);
  if (params.name !== '') {
    search.set('name', params.name);
  }
  return `${receivablesApiPath}/calendar?${search.toString()}`;
}

export async function requestReceivableCalendar(
  params: ReceivableCalendarParams,
  signal?: AbortSignal,
): Promise<ReceivableCalendarResponse> {
  const result = await apiClient(receivableCalendarPath(params), { signal });
  if (!result.ok || !isReceivableCalendarResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

function receivablePlanMemosPath(customerId: string): string {
  return `${receivablesApiPath}/${encodeURIComponent(customerId)}/plan-memos`;
}

export async function requestReceivablePlanMemos(
  customerId: string,
  signal?: AbortSignal,
): Promise<ReceivablePlanMemoListResponse> {
  const result = await apiClient(receivablePlanMemosPath(customerId), { signal });
  if (!result.ok || !isReceivablePlanMemoListResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestReceivablePlanMemoCreate(
  customerId: string,
  submission: ReceivablePlanMemoSubmission,
): Promise<ReceivablePlanMemoResponse> {
  const result = await apiClient(receivablePlanMemosPath(customerId), {
    method: 'POST',
    body: submission,
  });
  if (!isReceivablePlanMemoResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestReceivablePlanMemoUpdate(
  customerId: string,
  memoId: string,
  submission: ReceivablePlanMemoSubmission,
): Promise<ReceivablePlanMemoResponse> {
  const result = await apiClient(
    `${receivablePlanMemosPath(customerId)}/${encodeURIComponent(memoId)}`,
    { method: 'PATCH', body: submission },
  );
  if (!isReceivablePlanMemoResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}

export async function requestReceivablePlanMemoDelete(
  customerId: string,
  memoId: string,
): Promise<void> {
  const result = await apiClient(
    `${receivablePlanMemosPath(customerId)}/${encodeURIComponent(memoId)}`,
    { method: 'DELETE' },
  );
  if (!result.ok) {
    throw new ApiError(result.status, result.body);
  }
}

export async function requestReceivableSchedule(
  params: ReceivableScheduleParams,
  signal?: AbortSignal,
): Promise<ReceivableScheduleResponse> {
  const result = await apiClient(receivableSchedulePath(params), { signal });
  if (!result.ok || !isReceivableScheduleResponse(result.body)) {
    throw new ApiError(result.status, result.body);
  }
  return result.body;
}
