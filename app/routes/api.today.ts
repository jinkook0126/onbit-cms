import { readTodayWork } from '~/features/today/api/today.server';
import { parseTodayDate } from '~/features/today/type';
import { jsonResponse } from '~/lib/jsonResponse.server';
import { isUuid } from '~/lib/uuid.server';

import type { Route } from './+types/api.today';

const INVALID_REQUEST_MESSAGE = '오늘의 업무를 처리하지 못했습니다. 다시 시도하세요.';
const UNAUTHENTICATED_MESSAGE = '다시 로그인하세요.';
const FORBIDDEN_MESSAGE = '오늘의 업무를 볼 권한이 없습니다.';
const NOT_FOUND_MESSAGE = '회사를 찾을 수 없습니다.';
const READ_FAILED_MESSAGE = '오늘의 업무를 불러오지 못했습니다. 다시 시도하세요.';
const DATE_RANGE_MESSAGE = '시작일은 종료일보다 늦을 수 없습니다.';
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

  const url = new URL(request.url);
  const from = parseTodayDate(url.searchParams.get('from'));
  const to = parseTodayDate(url.searchParams.get('to'));
  if (from === null || to === null || from === '' || to === '') {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }
  if (from > to) {
    return jsonResponse({ formError: DATE_RANGE_MESSAGE }, 400);
  }
  const assignee = readAssigneeId(url.searchParams.get('assignee'));
  if (!assignee.ok) {
    return jsonResponse({ formError: ASSIGNEE_MESSAGE }, 400);
  }

  const { result, headers } = await readTodayWork(request, {
    from,
    to,
    assigneeId: assignee.assigneeId,
  });
  switch (result.status) {
    case 'ok':
      return jsonResponse(
        {
          totalRetainer: result.totalRetainer,
          receivedAmount: result.receivedAmount,
          refundedAmount: result.refundedAmount,
          processedCount: result.processedCount,
          retainedCount: result.retainedCount,
          cancelledCount: result.cancelledCount,
          retentionRate: result.retentionRate,
          overdueCustomerCount: result.overdueCustomerCount,
          deposits: result.deposits,
          overdueCustomers: result.overdueCustomers,
          upcomingPayments: result.upcomingPayments,
        },
        200,
        headers,
      );
    case 'anonymous':
      return jsonResponse({ formError: UNAUTHENTICATED_MESSAGE }, 401, headers);
    case 'forbidden':
      return jsonResponse({ formError: FORBIDDEN_MESSAGE }, 403, headers);
    case 'invalid':
      return jsonResponse({ formError: ASSIGNEE_MESSAGE }, 400, headers);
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
