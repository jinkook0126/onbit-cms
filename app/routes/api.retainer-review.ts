import { handleRetainerReview } from '~/features/contracts/api/contracts.server';
import { jsonResponse } from '~/lib/jsonResponse.server';

import type { Route } from './+types/api.retainer-review';

export function action({ request, params }: Route.ActionArgs): Promise<Response> | Response {
  if (request.method !== 'POST') {
    return jsonResponse({ formError: '지원하지 않는 요청입니다.' }, 405);
  }
  return handleRetainerReview(request, params.requestId);
}
