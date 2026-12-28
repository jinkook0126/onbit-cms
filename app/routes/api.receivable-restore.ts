import { restoreCustomerContract } from '~/features/customers/api/customerContractRestore.server';
import { isReceivableRestoreSubmission } from '~/features/receivables/type';
import { jsonResponse } from '~/lib/jsonResponse.server';

import type { Route } from './+types/api.receivable-restore';

const INVALID_REQUEST_MESSAGE = '재수임을 처리하지 못했습니다. 다시 시도하세요.';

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
  if (!isReceivableRestoreSubmission(payload)) {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }

  const { result, headers } = await restoreCustomerContract(request, params.customerId, payload);
  switch (result.status) {
    case 'ok':
      return jsonResponse({ id: result.id }, 200, headers);
    case 'unavailable':
      return jsonResponse(
        { formError: '계약 상태가 변경되었습니다. 창을 닫고 내용을 다시 확인하세요.' },
        409,
        headers,
      );
    case 'limit':
      return jsonResponse(
        { formError: '분납 회차가 120회여서 조정 수임료를 일반 회차로 전환할 수 없습니다.' },
        400,
        headers,
      );
    case 'anonymous':
      return jsonResponse({ formError: '다시 로그인하세요.' }, 401, headers);
    case 'forbidden':
      return jsonResponse({ formError: '재수임으로 전환할 권한이 없습니다.' }, 403, headers);
    case 'not-found':
      return jsonResponse({ formError: '분납 고객을 찾을 수 없습니다.' }, 404, headers);
    case 'failed':
      return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 500, headers);
    default: {
      const unreachable: never = result;
      return unreachable;
    }
  }
}
