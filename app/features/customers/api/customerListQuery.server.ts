import {
  MAX_CUSTOMER_KEYWORD_LENGTH,
  isCatalogOptionParam,
  parseCatalogOptionParam,
  parseCustomerDate,
  parseCustomerListView,
  parseCustomerSearchField,
  parseCustomerSortDirection,
  parseCustomerSortField,
} from '~/features/customers/type';

import type { CustomerListQuery } from '~/features/customers/api/customers.server';

const DATE_RANGE = 'range';

export type CustomerListQueryParse = CustomerListQuery | typeof DATE_RANGE | null;

function parsePage(value: string | null): number | null {
  if (value === null) {
    return 1;
  }
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }
  const page = Number(value);
  if (!Number.isSafeInteger(page)) {
    return null;
  }
  return page;
}

export function parseCustomerListQuery(url: URL): CustomerListQueryParse {
  const field = parseCustomerSearchField(url.searchParams.get('field'));
  const statusParam = url.searchParams.get('status');
  const sourceParam = url.searchParams.get('source');
  const caseTypeParam = url.searchParams.get('caseType');
  const from = parseCustomerDate(url.searchParams.get('from'));
  const to = parseCustomerDate(url.searchParams.get('to'));
  const page = parsePage(url.searchParams.get('page'));
  const sortField = parseCustomerSortField(url.searchParams.get('sort'));
  const sortDirection = parseCustomerSortDirection(url.searchParams.get('order'));
  const view = parseCustomerListView(url.searchParams.get('view'));
  const keyword = (url.searchParams.get('q') ?? '').trim();
  if (
    field === null ||
    page === null ||
    from === null ||
    to === null ||
    sortField === null ||
    sortDirection === null ||
    view === null ||
    !isCatalogOptionParam(statusParam) ||
    !isCatalogOptionParam(sourceParam) ||
    !isCatalogOptionParam(caseTypeParam)
  ) {
    return null;
  }
  if (keyword.length > MAX_CUSTOMER_KEYWORD_LENGTH) {
    return null;
  }
  if (from !== '' && to !== '' && from > to) {
    return DATE_RANGE;
  }
  return {
    field,
    keyword,
    statusId: parseCatalogOptionParam(statusParam),
    sourceId: parseCatalogOptionParam(sourceParam),
    caseTypeId: parseCatalogOptionParam(caseTypeParam),
    from,
    to,
    sortField,
    sortDirection,
    view,
    page,
  };
}

export function isCustomerListQuery(value: CustomerListQueryParse): value is CustomerListQuery {
  return value !== null && value !== DATE_RANGE;
}
