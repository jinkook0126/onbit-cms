import {
  deleteCustomer,
  readCustomer,
  updateCustomerStatus,
} from '~/features/customers/api/customers.server';
import { isCustomerStatusSubmission } from '~/features/customers/type';
import { jsonResponse } from '~/lib/jsonResponse.server';

import type { Route } from './+types/api.customer';

const INVALID_REQUEST_MESSAGE = '상담 고객 정보를 처리하지 못했습니다. 다시 시도하세요.';
const UNAUTHENTICATED_MESSAGE = '다시 로그인하세요.';
const FORBIDDEN_MESSAGE = '상담 고객을 볼 권한이 없습니다.';
const STATUS_FORBIDDEN_MESSAGE = '상담 상태를 변경할 권한이 없습니다.';
const NOT_FOUND_MESSAGE = '상담 고객을 찾을 수 없습니다.';
const READ_FAILED_MESSAGE = '상담 고객을 불러오지 못했습니다. 다시 시도하세요.';
const STATUS_FAILED_MESSAGE = '상담 상태를 변경하지 못했습니다. 다시 시도하세요.';
const DELETE_FORBIDDEN_MESSAGE = '상담 고객을 삭제할 권한이 없습니다.';
const DELETE_FAILED_MESSAGE = '상담 고객을 삭제하지 못했습니다. 다시 시도하세요.';
const RETAINED_STATUS_MESSAGE =
  '선택할 수 없는 상담 상태입니다. 수임은 수임 전환에서, 계약취소는 계약 취소에서 처리하세요.';
const RETAINED_LOCKED_MESSAGE =
  '계약이 있으면 상담 상태는 수임과 보류만 바꿀 수 있습니다. 계약취소 상태는 바꿀 수 없습니다.';

export async function loader({ request, params }: Route.LoaderArgs): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
  }

  const { result, headers } = await readCustomer(request, params.customerId);
  switch (result.status) {
    case 'ok':
      return jsonResponse(result.customer, 200, headers);
    case 'anonymous':
      return jsonResponse({ formError: UNAUTHENTICATED_MESSAGE }, 401, headers);
    case 'forbidden':
      return jsonResponse({ formError: FORBIDDEN_MESSAGE }, 403, headers);
    case 'not-found':
      return jsonResponse({ formError: NOT_FOUND_MESSAGE }, 404, headers);
    case 'failed':
      return jsonResponse({ formError: READ_FAILED_MESSAGE }, 500, headers);
    default: {
      const unreachable: never = result;
      return unreachable;
    }
  }
}

export async function action({ request, params }: Route.ActionArgs): Promise<Response> {
  if (request.method === 'DELETE') {
    const { result, headers } = await deleteCustomer(request, params.customerId);
    switch (result.status) {
      case 'ok':
        return jsonResponse({ id: params.customerId }, 200, headers);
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
  if (!isCustomerStatusSubmission(payload)) {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }

  const { result, headers } = await updateCustomerStatus(
    request,
    params.customerId,
    payload.statusId,
  );
  switch (result.status) {
    case 'ok':
      return jsonResponse({ status: result.customerStatus }, 200, headers);
    case 'anonymous':
      return jsonResponse({ formError: UNAUTHENTICATED_MESSAGE }, 401, headers);
    case 'forbidden':
      return jsonResponse({ formError: STATUS_FORBIDDEN_MESSAGE }, 403, headers);
    case 'not-found':
      return jsonResponse({ formError: NOT_FOUND_MESSAGE }, 404, headers);
    case 'invalid':
      return jsonResponse({ formError: RETAINED_STATUS_MESSAGE }, 400, headers);
    case 'locked':
      return jsonResponse({ formError: RETAINED_LOCKED_MESSAGE }, 400, headers);
    case 'failed':
      return jsonResponse({ formError: STATUS_FAILED_MESSAGE }, 500, headers);
    default: {
      const unreachable: never = result;
      return unreachable;
    }
  }
}
