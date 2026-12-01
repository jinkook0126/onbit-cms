import { completeReceivableRefund } from '~/features/receivables/api/receivableRefund.server';
import { isReceivableRefundSubmission } from '~/features/receivables/type';
import { jsonResponse } from '~/lib/jsonResponse.server';

import type { Route } from './+types/api.receivable-refund';

const INVALID_REQUEST_MESSAGE = '환불 완료를 처리하지 못했습니다. 다시 시도하세요.';
const UNAUTHENTICATED_MESSAGE = '다시 로그인하세요.';
const FORBIDDEN_MESSAGE = '환불 완료를 저장할 권한이 없습니다.';
const UNAVAILABLE_MESSAGE = '환불 예정액이 있는 계약 취소 고객만 환불 완료로 바꿀 수 있습니다.';
const NOT_FOUND_MESSAGE = '분납 고객을 찾을 수 없습니다.';
const FAILED_MESSAGE = '환불 완료를 저장하지 못했습니다. 다시 시도하세요.';

export function loader(): Response {
  return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
}

export async function action({ request, params }: Route.ActionArgs): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }
  if (!isReceivableRefundSubmission(payload)) {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }

  const { result, headers } = await completeReceivableRefund(request, params.customerId, payload);
  switch (result.status) {
    case 'ok':
      return jsonResponse({ id: result.id }, 200, headers);
    case 'invalid':
      return jsonResponse({ fieldErrors: result.fieldErrors }, 400, headers);
    case 'unavailable':
      return jsonResponse({ formError: UNAVAILABLE_MESSAGE }, 400, headers);
    case 'anonymous':
      return jsonResponse({ formError: UNAUTHENTICATED_MESSAGE }, 401, headers);
    case 'forbidden':
      return jsonResponse({ formError: FORBIDDEN_MESSAGE }, 403, headers);
    case 'not-found':
      return jsonResponse({ formError: NOT_FOUND_MESSAGE }, 404, headers);
    case 'failed':
      return jsonResponse({ formError: FAILED_MESSAGE }, 500, headers);
    default: {
      const unreachable: never = result;
      return unreachable;
    }
  }
}
