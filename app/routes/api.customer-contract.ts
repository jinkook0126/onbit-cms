import { handleContractRequest } from '~/features/contracts/api/contracts.server';

import type { Route } from './+types/api.customer-contract';

export function loader({ request, params }: Route.LoaderArgs): Promise<Response> {
  return handleContractRequest(request, params.customerId);
}

export function action({ request, params }: Route.ActionArgs): Promise<Response> {
  return handleContractRequest(request, params.customerId);
}
