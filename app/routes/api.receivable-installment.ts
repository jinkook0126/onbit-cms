import {
  deleteReceivableInstallment,
  updateReceivableInstallment,
} from '~/features/receivables/api/receivableInstallment.server';
import { isReceivableInstallmentSubmission } from '~/features/receivables/type';
import { jsonResponse } from '~/lib/jsonResponse.server';

import type { Route } from './+types/api.receivable-installment';

const INVALID_REQUEST_MESSAGE = '분납 일정을 처리하지 못했습니다. 다시 시도하세요.';
const UNAUTHENTICATED_MESSAGE = '다시 로그인하세요.';
const FORBIDDEN_MESSAGE = '분납 일정을 변경할 권한이 없습니다.';
const NOT_FOUND_MESSAGE = '분납 일정을 찾을 수 없습니다.';
const SAVE_FAILED_MESSAGE = '예정일과 예정액을 변경하지 못했습니다. 다시 시도하세요.';
const DELETE_FORBIDDEN_MESSAGE = '분납 일정을 삭제할 권한이 없습니다.';
const DELETE_PAID_MESSAGE = '수납액이 있는 일정은 삭제할 수 없습니다.';
const DELETE_FAILED_MESSAGE = '분납 일정을 삭제하지 못했습니다. 다시 시도하세요.';

export function loader(): Response {
  return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
}

export async function action({ request, params }: Route.ActionArgs): Promise<Response> {
  if (request.method === 'DELETE') {
    const { result, headers } = await deleteReceivableInstallment(
      request,
      params.customerId,
      params.installmentId,
    );
    switch (result.status) {
      case 'ok':
        return jsonResponse({ id: result.id }, 200, headers);
      case 'paid':
        return jsonResponse({ formError: DELETE_PAID_MESSAGE }, 409, headers);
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
  if (!isReceivableInstallmentSubmission(payload)) {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }

  const { result, headers } = await updateReceivableInstallment(
    request,
    params.customerId,
    params.installmentId,
    payload,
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
      return jsonResponse({ formError: SAVE_FAILED_MESSAGE }, 500, headers);
    default: {
      const unreachable: never = result;
      return unreachable;
    }
  }
}
