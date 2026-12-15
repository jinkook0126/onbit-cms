import {
  deleteReceivablePlanMemo,
  updateReceivablePlanMemo,
} from '~/features/receivables/api/receivablePlanMemos.server';
import { isReceivablePlanMemoSubmission } from '~/features/receivables/type';
import { jsonResponse } from '~/lib/jsonResponse.server';

import type { Route } from './+types/api.receivable-plan-memo';

const INVALID_REQUEST_MESSAGE = '분납계획 메모를 처리하지 못했습니다. 다시 시도하세요.';
const UNAUTHENTICATED_MESSAGE = '다시 로그인하세요.';
const FORBIDDEN_MESSAGE = '분납계획 메모를 수정할 권한이 없습니다.';
const DELETE_FORBIDDEN_MESSAGE = '분납계획 메모를 삭제할 권한이 없습니다.';
const NOT_FOUND_MESSAGE = '분납계획 메모를 찾을 수 없습니다.';
const UPDATE_FAILED_MESSAGE = '분납계획 메모를 수정하지 못했습니다. 다시 시도하세요.';
const DELETE_FAILED_MESSAGE = '분납계획 메모를 삭제하지 못했습니다. 다시 시도하세요.';

export function loader(): Response {
  return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
}

export async function action({ request, params }: Route.ActionArgs): Promise<Response> {
  if (request.method === 'DELETE') {
    const { result, headers } = await deleteReceivablePlanMemo(
      request,
      params.customerId,
      params.memoId,
    );
    switch (result.status) {
      case 'ok':
        return jsonResponse({ id: params.memoId }, 200, headers);
      case 'anonymous':
        return jsonResponse({ formError: UNAUTHENTICATED_MESSAGE }, 401, headers);
      case 'forbidden':
        return jsonResponse({ formError: DELETE_FORBIDDEN_MESSAGE }, 403, headers);
      case 'not-found':
        return jsonResponse({ formError: NOT_FOUND_MESSAGE }, 404, headers);
      case 'failed':
        return jsonResponse({ formError: DELETE_FAILED_MESSAGE }, 500, headers);
      default: {
        const unreachable: never = result;
        return unreachable;
      }
    }
  }

  if (request.method !== 'PATCH') {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }
  if (!isReceivablePlanMemoSubmission(payload)) {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }

  const { result, headers } = await updateReceivablePlanMemo(
    request,
    params.customerId,
    params.memoId,
    payload.content,
  );
  switch (result.status) {
    case 'ok':
      return jsonResponse({ id: result.id }, 200, headers);
    case 'invalid':
      return jsonResponse({ fieldErrors: result.fieldErrors }, 400, headers);
    case 'anonymous':
      return jsonResponse({ formError: UNAUTHENTICATED_MESSAGE }, 401, headers);
    case 'forbidden':
      return jsonResponse({ formError: FORBIDDEN_MESSAGE }, 403, headers);
    case 'not-found':
      return jsonResponse({ formError: NOT_FOUND_MESSAGE }, 404, headers);
    case 'failed':
      return jsonResponse({ formError: UPDATE_FAILED_MESSAGE }, 500, headers);
    default: {
      const unreachable: never = result;
      return unreachable;
    }
  }
}
