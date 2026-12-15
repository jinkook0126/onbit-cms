import {
  deleteCompanyAllowedIp,
  updateCompanyAllowedIp,
} from '~/features/companies/api/companyIps.server';
import { isCompanyAllowedIpSubmission } from '~/features/companies/type';
import { jsonResponse } from '~/lib/jsonResponse.server';

import type { Route } from './+types/api.company-ip';

const INVALID_REQUEST_MESSAGE = '접근 IP를 처리하지 못했습니다. 다시 시도하세요.';
const UNAUTHENTICATED_MESSAGE = '다시 로그인하세요.';
const FORBIDDEN_MESSAGE = '회사를 관리할 권한이 없습니다.';
const NOT_FOUND_MESSAGE = '접근 IP를 찾을 수 없습니다.';
const UPDATE_FAILED_MESSAGE = '접근 IP를 수정하지 못했습니다. 다시 시도하세요.';
const DELETE_FAILED_MESSAGE = '접근 IP를 삭제하지 못했습니다. 다시 시도하세요.';

export function loader(): Response {
  return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
}

export async function action({ request, params }: Route.ActionArgs): Promise<Response> {
  if (request.method === 'PATCH') {
    return updateIp(request, params.companyId, params.ipId);
  }
  if (request.method === 'DELETE') {
    return deleteIp(request, params.companyId, params.ipId);
  }
  return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 405);
}

async function updateIp(request: Request, companyId: string, ipId: string): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }
  if (!isCompanyAllowedIpSubmission(payload)) {
    return jsonResponse({ formError: INVALID_REQUEST_MESSAGE }, 400);
  }

  const { result, headers } = await updateCompanyAllowedIp(
    request,
    companyId,
    ipId,
    payload.address,
  );
  switch (result.status) {
    case 'ok':
      return jsonResponse({ allowedIp: result.allowedIp }, 200, headers);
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

async function deleteIp(request: Request, companyId: string, ipId: string): Promise<Response> {
  const { result, headers } = await deleteCompanyAllowedIp(request, companyId, ipId);
  switch (result.status) {
    case 'ok':
      return jsonResponse({}, 200, headers);
    case 'anonymous':
      return jsonResponse({ formError: UNAUTHENTICATED_MESSAGE }, 401, headers);
    case 'forbidden':
      return jsonResponse({ formError: FORBIDDEN_MESSAGE }, 403, headers);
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
