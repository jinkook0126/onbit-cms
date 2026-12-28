import { isCatalogOptionRef } from '~/features/catalog/type';

import type { CatalogOptionRef } from '~/features/catalog/type';
import type { InstallmentKind } from '~/features/customers/type';

export const RECEIVABLE_PAGE_SIZE = 15;

export const receivableSearchFieldLabels = {
  name: '고객이름',
  assignee: '담당',
} as const;

export const receivableStatusLabels = {
  PAID: '완납',
  OVERDUE: '연체',
  SCHEDULED: '예정',
} as const;

export const receivablePaymentFilterLabels = {
  ALL: '전체',
  OVERDUE: '연체',
  SCHEDULED: '예정',
  PAID: '완납',
} as const;

export type ReceivableSearchField = keyof typeof receivableSearchFieldLabels;
export type ReceivableStatus = keyof typeof receivableStatusLabels;
export type ReceivablePaymentFilter = keyof typeof receivablePaymentFilterLabels;

export function receivableInstallmentStatus(
  promisedOn: string,
  remainingAmount: number,
  today: string,
): ReceivableStatus {
  if (remainingAmount === 0) {
    return 'PAID';
  }
  if (promisedOn < today) {
    return 'OVERDUE';
  }
  return 'SCHEDULED';
}

export function receivableDetailPath(customerId: string): string {
  return `/receivables/${customerId}`;
}

export type ReceivableListItem = {
  id: string;
  customerId: string;
  customerName: string;
  kind: InstallmentKind;
  sequence: number;
  promisedOn: string;
  scheduledAmount: number;
  remainingAmount: number;
  status: ReceivableStatus;
};

export type ReceivableListResponse = {
  receivables: ReceivableListItem[];
  page: number;
  pageSize: number;
  total: number;
};

export type ReceivableSort = 'asc' | 'desc';

export type ReceivableListParams = {
  field: ReceivableSearchField;
  keyword: string;
  from: string;
  to: string;
  status: ReceivablePaymentFilter;
  sort: ReceivableSort;
  page: number;
};

export function seoulCalendarToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function seoulMonthStart(today = seoulCalendarToday()): string {
  return `${today.slice(0, 7)}-01`;
}

export type ReceivableCustomerSummary = {
  id: string;
  name: string;
  caseType: CatalogOptionRef;
  totalRetainer: number;
  /// 계약서의 계약금. 실제 입금 누계와 다르다.
  deposit: number;
  depositReceived: number;
  installmentReceived: number;
  remainingRetainer: number;
  cancelled: boolean;
  previousRefundAmount: number;
  cancelledOn: string | null;
  cancelReason: string | null;
  expectedRefundAmount: number | null;
  refundedAmount: number | null;
  refundCompletedOn: string | null;
  adjustedRetainerFee: number | null;
  adjustmentPaidOn: string | null;
};

export function defaultAdjustedRetainer(totalRetainer: number, deposit: number): number {
  return Math.max(totalRetainer - deposit, 0);
}

export type ReceivablePlanItem = {
  id: string;
  kind: InstallmentKind;
  sequence: number;
  promisedOn: string;
  scheduledAmount: number;
  receivedAmount: number;
  remainingAmount: number;
  status: ReceivableStatus;
};

export const receivableCashflowDirectionLabels = {
  IN: '입금',
  OUT: '출금',
} as const;

export type ReceivableCashflowDirection = keyof typeof receivableCashflowDirectionLabels;

export type ReceivablePaymentItem = {
  id: string;
  transactedOn: string;
  direction: ReceivableCashflowDirection;
  schedule: string;
  amount: number;
};

export type ReceivableDetail = {
  customer: ReceivableCustomerSummary;
  plans: ReceivablePlanItem[];
  payments: ReceivablePaymentItem[];
};

export type ReceivableScheduleItem = {
  id: string;
  customerId: string;
  customerName: string;
  kind: InstallmentKind;
  sequence: number;
  status: ReceivableStatus;
};

export type ReceivableScheduleResponse = {
  receivables: ReceivableScheduleItem[];
};

export type ReceivableScheduleParams = {
  date: string;
  name: string;
};

export type ReceivableCalendarDay = {
  date: string;
  totalAmount: number;
  customerName: string;
  extraCount: number;
  overdue: boolean;
};

export type ReceivableCalendarResponse = {
  days: ReceivableCalendarDay[];
};

export type ReceivableCalendarParams = {
  month: string;
  name: string;
};

const receivableSearchFields = Object.keys(receivableSearchFieldLabels);
const receivableStatuses = Object.keys(receivableStatusLabels);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isNullableCount(value: unknown): value is number | null {
  return value === null || isCount(value);
}

function isDateText(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isNullableDateText(value: unknown): value is string | null {
  return value === null || isDateText(value);
}

function isNullableText(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

export function isReceivableSearchField(value: string): value is ReceivableSearchField {
  return receivableSearchFields.includes(value);
}

function isReceivableStatus(value: unknown): value is ReceivableStatus {
  return typeof value === 'string' && receivableStatuses.includes(value);
}

function isInstallmentKind(value: unknown): value is InstallmentKind {
  return value === 'DEPOSIT' || value === 'INSTALLMENT' || value === 'ADJUSTMENT';
}

function isReceivableListItem(value: unknown): value is ReceivableListItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.customerId === 'string' &&
    typeof value.customerName === 'string' &&
    isInstallmentKind(value.kind) &&
    isCount(value.sequence) &&
    isDateText(value.promisedOn) &&
    isCount(value.scheduledAmount) &&
    isCount(value.remainingAmount) &&
    isReceivableStatus(value.status)
  );
}

export function isReceivableListResponse(value: unknown): value is ReceivableListResponse {
  if (
    !isRecord(value) ||
    !Array.isArray(value.receivables) ||
    typeof value.page !== 'number' ||
    typeof value.pageSize !== 'number' ||
    typeof value.total !== 'number'
  ) {
    return false;
  }
  return value.receivables.every(isReceivableListItem);
}

function isReceivableCustomerSummary(value: unknown): value is ReceivableCustomerSummary {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isCatalogOptionRef(value.caseType) &&
    isCount(value.totalRetainer) &&
    isCount(value.deposit) &&
    isCount(value.depositReceived) &&
    isCount(value.installmentReceived) &&
    isCount(value.remainingRetainer) &&
    typeof value.cancelled === 'boolean' &&
    isCount(value.previousRefundAmount) &&
    isNullableDateText(value.cancelledOn) &&
    isNullableText(value.cancelReason) &&
    isNullableCount(value.expectedRefundAmount) &&
    isNullableCount(value.refundedAmount) &&
    isNullableDateText(value.refundCompletedOn) &&
    isNullableCount(value.adjustedRetainerFee) &&
    isNullableDateText(value.adjustmentPaidOn)
  );
}

function isReceivablePlanItem(value: unknown): value is ReceivablePlanItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    isInstallmentKind(value.kind) &&
    isCount(value.sequence) &&
    isDateText(value.promisedOn) &&
    isCount(value.scheduledAmount) &&
    isCount(value.receivedAmount) &&
    isCount(value.remainingAmount) &&
    isReceivableStatus(value.status)
  );
}

function isReceivableCashflowDirection(value: unknown): value is ReceivableCashflowDirection {
  return value === 'IN' || value === 'OUT';
}

function isReceivablePaymentItem(value: unknown): value is ReceivablePaymentItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    isDateText(value.transactedOn) &&
    isReceivableCashflowDirection(value.direction) &&
    typeof value.schedule === 'string' &&
    value.schedule.length > 0 &&
    isCount(value.amount)
  );
}

export function isReceivableDetail(value: unknown): value is ReceivableDetail {
  if (
    !isRecord(value) ||
    !isReceivableCustomerSummary(value.customer) ||
    !Array.isArray(value.plans) ||
    !Array.isArray(value.payments)
  ) {
    return false;
  }
  return value.plans.every(isReceivablePlanItem) && value.payments.every(isReceivablePaymentItem);
}

function isReceivableScheduleItem(value: unknown): value is ReceivableScheduleItem {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.customerId === 'string' &&
    typeof value.customerName === 'string' &&
    isInstallmentKind(value.kind) &&
    isCount(value.sequence) &&
    isReceivableStatus(value.status)
  );
}

export function isReceivableScheduleResponse(value: unknown): value is ReceivableScheduleResponse {
  if (!isRecord(value) || !Array.isArray(value.receivables)) {
    return false;
  }
  return value.receivables.every(isReceivableScheduleItem);
}

function isReceivableCalendarDay(value: unknown): value is ReceivableCalendarDay {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isDateText(value.date) &&
    isCount(value.totalAmount) &&
    typeof value.customerName === 'string' &&
    value.customerName.length > 0 &&
    isCount(value.extraCount) &&
    typeof value.overdue === 'boolean'
  );
}

export function isReceivableCalendarResponse(value: unknown): value is ReceivableCalendarResponse {
  if (!isRecord(value) || !Array.isArray(value.days)) {
    return false;
  }
  return value.days.every(isReceivableCalendarDay);
}

export function parseReceivableSearchField(value: string | null): ReceivableSearchField | null {
  if (value === null) {
    return 'name';
  }
  if (isReceivableSearchField(value)) {
    return value;
  }
  return null;
}

const receivablePaymentFilterParams = {
  OVERDUE: 'overdue',
  SCHEDULED: 'scheduled',
  PAID: 'paid',
} as const;

function isCalendarDate(value: string): boolean {
  if (!isDateText(value)) {
    return false;
  }
  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function parseReceivableDate(value: string | null): string | null {
  if (value === null || value === '') {
    return '';
  }
  if (!isCalendarDate(value)) {
    return null;
  }
  return value;
}

export function parseReceivableSort(value: string | null): ReceivableSort | null {
  if (value === null || value === '') {
    return 'desc';
  }
  if (value === 'asc' || value === 'desc') {
    return value;
  }
  return null;
}

export function parseReceivablePaymentFilter(value: string | null): ReceivablePaymentFilter | null {
  if (value === null || value === '') {
    return 'ALL';
  }
  if (value === receivablePaymentFilterParams.OVERDUE) {
    return 'OVERDUE';
  }
  if (value === receivablePaymentFilterParams.SCHEDULED) {
    return 'SCHEDULED';
  }
  if (value === receivablePaymentFilterParams.PAID) {
    return 'PAID';
  }
  return null;
}

export function receivablePaymentFilterParam(status: ReceivablePaymentFilter): string | null {
  if (status === 'ALL') {
    return null;
  }
  return receivablePaymentFilterParams[status];
}

export type ReceivableScheduleAddFieldErrors = {
  kind?: string;
  promisedOn?: string;
  scheduledAmount?: string;
};

export type ReceivableScheduleAddSubmission = {
  kind: string;
  promisedOn: string;
  scheduledAmount: string;
};

export type ReceivableScheduleAddResponse = {
  id?: string;
  fieldErrors?: ReceivableScheduleAddFieldErrors;
  formError?: string;
};

const receivableScheduleAddErrorKeys = ['kind', 'promisedOn', 'scheduledAmount'] as const;

function isReceivableScheduleAddFieldErrors(
  value: unknown,
): value is ReceivableScheduleAddFieldErrors {
  if (!isRecord(value)) {
    return false;
  }
  return receivableScheduleAddErrorKeys.every(
    (key) => value[key] === undefined || typeof value[key] === 'string',
  );
}

export function isReceivableScheduleAddSubmission(
  value: unknown,
): value is ReceivableScheduleAddSubmission {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.kind === 'string' &&
    typeof value.promisedOn === 'string' &&
    typeof value.scheduledAmount === 'string'
  );
}

export function isReceivableScheduleAddResponse(
  value: unknown,
): value is ReceivableScheduleAddResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.id !== undefined && typeof value.id !== 'string') {
    return false;
  }
  if (value.formError !== undefined && typeof value.formError !== 'string') {
    return false;
  }
  if (value.fieldErrors !== undefined && !isReceivableScheduleAddFieldErrors(value.fieldErrors)) {
    return false;
  }
  return true;
}

export type ReceivableInstallmentFieldErrors = {
  promisedOn?: string;
  scheduledAmount?: string;
};

export type ReceivableInstallmentSubmission = {
  promisedOn: string;
  scheduledAmount: string;
};

export type ReceivableInstallmentResponse = {
  id?: string;
  fieldErrors?: ReceivableInstallmentFieldErrors;
  formError?: string;
};

const receivableInstallmentErrorKeys = ['promisedOn', 'scheduledAmount'] as const;

function isReceivableInstallmentFieldErrors(
  value: unknown,
): value is ReceivableInstallmentFieldErrors {
  if (!isRecord(value)) {
    return false;
  }
  return receivableInstallmentErrorKeys.every(
    (key) => value[key] === undefined || typeof value[key] === 'string',
  );
}

export function isReceivableInstallmentSubmission(
  value: unknown,
): value is ReceivableInstallmentSubmission {
  if (!isRecord(value)) {
    return false;
  }
  return typeof value.promisedOn === 'string' && typeof value.scheduledAmount === 'string';
}

export function isReceivableInstallmentResponse(
  value: unknown,
): value is ReceivableInstallmentResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.id !== undefined && typeof value.id !== 'string') {
    return false;
  }
  if (value.formError !== undefined && typeof value.formError !== 'string') {
    return false;
  }
  if (value.fieldErrors !== undefined && !isReceivableInstallmentFieldErrors(value.fieldErrors)) {
    return false;
  }
  return true;
}

export type ReceivableAdjustmentFieldErrors = {
  adjustedRetainerFee?: string;
  paidOn?: string;
};

export type ReceivableAdjustmentSubmission = {
  adjustedRetainerFee: string;
  paidOn: string;
};

export type ReceivableAdjustmentResponse = {
  id?: string;
  fieldErrors?: ReceivableAdjustmentFieldErrors;
  formError?: string;
};

const receivableAdjustmentErrorKeys = ['adjustedRetainerFee', 'paidOn'] as const;

function isReceivableAdjustmentFieldErrors(
  value: unknown,
): value is ReceivableAdjustmentFieldErrors {
  if (!isRecord(value)) {
    return false;
  }
  return receivableAdjustmentErrorKeys.every(
    (key) => value[key] === undefined || typeof value[key] === 'string',
  );
}

export function isReceivableAdjustmentSubmission(
  value: unknown,
): value is ReceivableAdjustmentSubmission {
  if (!isRecord(value)) {
    return false;
  }
  return receivableAdjustmentErrorKeys.every((key) => typeof value[key] === 'string');
}

export function isReceivableAdjustmentResponse(
  value: unknown,
): value is ReceivableAdjustmentResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.id !== undefined && typeof value.id !== 'string') {
    return false;
  }
  if (value.formError !== undefined && typeof value.formError !== 'string') {
    return false;
  }
  if (value.fieldErrors !== undefined && !isReceivableAdjustmentFieldErrors(value.fieldErrors)) {
    return false;
  }
  return true;
}

export type ReceivableRefundFieldErrors = {
  refundedOn?: string;
  amount?: string;
};

export type ReceivableRefundSubmission = {
  refundedOn: string;
  amount: string;
};

export type ReceivableRefundResponse = {
  id?: string;
  fieldErrors?: ReceivableRefundFieldErrors;
  formError?: string;
};

const receivableRefundErrorKeys = ['refundedOn', 'amount'] as const;

function isReceivableRefundFieldErrors(value: unknown): value is ReceivableRefundFieldErrors {
  if (!isRecord(value)) {
    return false;
  }
  return receivableRefundErrorKeys.every(
    (key) => value[key] === undefined || typeof value[key] === 'string',
  );
}

export function isReceivableRefundSubmission(value: unknown): value is ReceivableRefundSubmission {
  if (!isRecord(value)) {
    return false;
  }
  return receivableRefundErrorKeys.every((key) => typeof value[key] === 'string');
}

export const MAX_PLAN_MEMO_CONTENT_LENGTH = 1000;

export type ReceivablePlanMemo = {
  id: string;
  content: string;
  createdAt: string;
};

export type ReceivablePlanMemoListResponse = {
  memos: ReceivablePlanMemo[];
};

export type ReceivablePlanMemoFieldErrors = {
  content?: string;
};

export type ReceivablePlanMemoSubmission = {
  content: string;
};

export type ReceivablePlanMemoResponse = {
  id?: string;
  fieldErrors?: ReceivablePlanMemoFieldErrors;
  formError?: string;
};

function isReceivablePlanMemo(value: unknown): value is ReceivablePlanMemo {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.content === 'string' &&
    typeof value.createdAt === 'string'
  );
}

export function isReceivablePlanMemoListResponse(
  value: unknown,
): value is ReceivablePlanMemoListResponse {
  if (!isRecord(value) || !Array.isArray(value.memos)) {
    return false;
  }
  return value.memos.every(isReceivablePlanMemo);
}

function isReceivablePlanMemoFieldErrors(value: unknown): value is ReceivablePlanMemoFieldErrors {
  if (!isRecord(value)) {
    return false;
  }
  return value.content === undefined || typeof value.content === 'string';
}

export function isReceivablePlanMemoSubmission(
  value: unknown,
): value is ReceivablePlanMemoSubmission {
  return isRecord(value) && typeof value.content === 'string';
}

export function isReceivablePlanMemoResponse(value: unknown): value is ReceivablePlanMemoResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.id !== undefined && typeof value.id !== 'string') {
    return false;
  }
  if (value.formError !== undefined && typeof value.formError !== 'string') {
    return false;
  }
  if (value.fieldErrors !== undefined && !isReceivablePlanMemoFieldErrors(value.fieldErrors)) {
    return false;
  }
  return true;
}

export function isReceivableRefundResponse(value: unknown): value is ReceivableRefundResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.id !== undefined && typeof value.id !== 'string') {
    return false;
  }
  if (value.formError !== undefined && typeof value.formError !== 'string') {
    return false;
  }
  if (value.fieldErrors !== undefined && !isReceivableRefundFieldErrors(value.fieldErrors)) {
    return false;
  }
  return true;
}

export type ReceivableRestoreSubmission = {
  cancelledOn: string;
  cancelReason: string | null;
  expectedRefundAmount: number | null;
  refundedAmount: number | null;
  refundCompletedOn: string | null;
  adjustedRetainerFee: number | null;
  adjustmentPaidOn: string | null;
};

export function isReceivableRestoreSubmission(
  value: unknown,
): value is ReceivableRestoreSubmission {
  return (
    isRecord(value) &&
    isDateText(value.cancelledOn) &&
    isNullableText(value.cancelReason) &&
    isNullableCount(value.expectedRefundAmount) &&
    isNullableCount(value.refundedAmount) &&
    isNullableDateText(value.refundCompletedOn) &&
    isNullableCount(value.adjustedRetainerFee) &&
    isNullableDateText(value.adjustmentPaidOn)
  );
}

export type ReceivableRestoreResponse = {
  id?: string;
  formError?: string;
};

export function isReceivableRestoreResponse(value: unknown): value is ReceivableRestoreResponse {
  return (
    isRecord(value) &&
    (value.id === undefined || typeof value.id === 'string') &&
    (value.formError === undefined || typeof value.formError === 'string')
  );
}
