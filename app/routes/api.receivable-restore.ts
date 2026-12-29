import { resolveCustomerActor } from '~/features/customers/api/customerScope.server';
import { jsonResponse } from '~/lib/jsonResponse.server';

import type { Route } from './+types/api.receivable-restore';

const MESSAGE = '고객 상세에서 재수임일과 새 분납 일정을 입력해 재수임하세요.';

export function loader(): Response {
  return jsonResponse({ formError: MESSAGE }, 405);
}

export async function action({ request }: Route.ActionArgs): Promise<Response> {
  const { actor, headers } = await resolveCustomerActor(request);
  if (actor.status === 'anonymous') {
    return jsonResponse({ formError: '다시 로그인하세요.' }, 401, headers);
  }
  if (actor.status === 'forbidden') {
    return jsonResponse({ formError: '재수임으로 전환할 권한이 없습니다.' }, 403, headers);
  }
  return jsonResponse({ formError: MESSAGE }, 409, headers);
}
