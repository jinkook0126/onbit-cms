import { redirect } from 'react-router';

import { authenticatedUserContext } from '~/features/auth/api/auth.server';
import { SalesPage } from '~/features/sales/components/SalesPage';
import { shellMenuBreadcrumb } from '~/features/shell/breadcrumb';
import { currentShellNavItem } from '~/features/shell/nav';

import type { JSX } from 'react';
import type { Route } from './+types/sales';

export const handle = shellMenuBreadcrumb;

export function loader({ context }: Route.LoaderArgs): null {
  const user = context.get(authenticatedUserContext);
  if (user?.role === 'SUPER_ADMIN') {
    throw redirect('/settings');
  }
  return null;
}

export function meta({ location }: Route.MetaArgs): Route.MetaDescriptors {
  const label = currentShellNavItem(location.pathname)?.label ?? '매출관리';
  return [{ title: `${label} | 온빛 CMS` }];
}

export default function Sales(): JSX.Element {
  return <SalesPage />;
}
