import { readCustomerReminders } from '~/features/customers/api/customerReminders.server';
import { jsonResponse } from '~/lib/jsonResponse.server';
import { isUuid } from '~/lib/uuid.server';

import type { Route } from './+types/api.customer-reminders';

const INVALID_REQUEST_MESSAGE = '통화 예약 알림을 처리하지 못했습니다. 다시 시도하세요.';
const UNAUTHENTICATED_MESSAGE = '다시 로그인하세요.';
const FORBIDDEN_MESSAGE = '통화 예약 알림을 볼 권한이 없습니다.';
const READ_FAILED_MESSAGE = '통화 예약 알림을 불러오지 못했습니다. 다시 시도하세요.';
const ASSIGNEE_MESSAGE = '조회 대상을 다시 선택하세요.';

function readAssigneeId(
  value: string | null,
): { ok: true; assigneeId: string | null } | { ok: false } {
  if (value === null || value === '' || value === 'all') {
    return { ok: true, assigneeId: null };
  }
  if (!isUuid(value)) {
    return { ok: false };
  }
  return { ok: true, assigneeId: value };
}

export async function loader({ request }: Route.LoaderArgs): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
  }

  const assignee = readAssigneeId(new URL(request.url).searchParams.get('assignee'));
  if (!assignee.ok) {
    return jsonResponse({ formError: ASSIGNEE_MESSAGE }, 400);
  }

  const { result, headers } = await readCustomerReminders(request, assignee.assigneeId);
  switch (result.status) {
    case 'ok':
      return jsonResponse({ reminders: result.reminders }, 200, headers);
    case 'anonymous':
      return jsonResponse({ formError: UNAUTHENTICATED_MESSAGE }, 401, headers);
    case 'forbidden':
      return jsonResponse({ formError: FORBIDDEN_MESSAGE }, 403, headers);
    case 'invalid':
      return jsonResponse({ formError: ASSIGNEE_MESSAGE }, 400, headers);
    case 'failed':
      return jsonResponse({ formError: READ_FAILED_MESSAGE }, 500, headers);
    default: {
      const unreachable: never = result;
      return unreachable;
    }
  }
}
