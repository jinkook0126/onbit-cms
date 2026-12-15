import { readCustomerWorkbook } from '~/features/customers/api/customerExport.server';
import {
  isCustomerListQuery,
  parseCustomerListQuery,
} from '~/features/customers/api/customerListQuery.server';
import { jsonResponse } from '~/lib/jsonResponse.server';
import { mergeResponseHeaders } from '~/lib/supabase.server';

import type { Route } from './+types/api.customers-export';

const INVALID_REQUEST_MESSAGE = '상담 고객 목록을 내려받지 못했습니다. 다시 시도하세요.';
const UNAUTHENTICATED_MESSAGE = '다시 로그인하세요.';
const FORBIDDEN_MESSAGE = '상담 고객 목록을 내려받을 권한이 없습니다.';
const NOT_FOUND_MESSAGE = '회사를 찾을 수 없습니다.';
const READ_FAILED_MESSAGE = '상담 고객 목록을 내려받지 못했습니다. 다시 시도하세요.';
const DATE_RANGE_MESSAGE = '등록일 시작일은 종료일보다 늦을 수 없습니다.';

const exportHeaders = {
  'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'Content-Disposition': 'attachment; filename="customers.xlsx"',
  'Cache-Control': 'no-store',
};

export async function loader({ request }: Route.LoaderArgs): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
  }

  const query = parseCustomerListQuery(new URL(request.url));
  if (query === 'range') {
    return jsonResponse({ formError: DATE_RANGE_MESSAGE }, 400);
  }
  if (!isCustomerListQuery(query)) {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }

  const { result, headers } = await readCustomerWorkbook(request, query);
  switch (result.status) {
    case 'ok':
      return mergeResponseHeaders(
        new Response(result.body, { status: 200, headers: exportHeaders }),
        headers,
      );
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

export function action(): Response {
  return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
}
