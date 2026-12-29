import { handleRetainerApprovals } from '~/features/contracts/api/contracts.server';

import type { Route } from './+types/api.retainer-approvals';

export function loader({ request }: Route.LoaderArgs): Promise<Response> {
  return handleRetainerApprovals(request);
}
