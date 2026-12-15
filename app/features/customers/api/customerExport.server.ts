import ExcelJS from 'exceljs';

import { readAllCustomers } from '~/features/customers/api/customers.server';
import { formatCustomerPhone } from '~/features/customers/type';
import { errorCodeLabel } from '~/lib/error.server';
import { formatWon } from '~/lib/money';

import type { CustomerListQuery } from '~/features/customers/api/customers.server';
import type { CustomerListItem } from '~/features/customers/type';

const missingValue = '미정';

const exportHeaders = [
  '고객이름',
  '연락처',
  '유입처',
  '담당',
  '상담상태',
  '등록날짜',
  '수임날짜',
  '총 수임료',
  '사건유형',
  '다음 상담일',
  '상담이력',
] as const;

export type CustomerWorkbookResult =
  | { status: 'ok'; body: ArrayBuffer }
  | { status: 'anonymous' }
  | { status: 'forbidden' }
  | { status: 'not-found' }
  | { status: 'failed' };

function displayDate(value: string | null): string {
  if (!value) {
    return missingValue;
  }
  const datePart = value.split('T')[0] ?? value;
  const [year, month, day] = datePart.split('-');
  if (!year || !month || !day) {
    return value;
  }
  return `${year}. ${month}. ${day}.`;
}

function displayText(value: string | null): string {
  if (!value || value.trim() === '') {
    return missingValue;
  }
  return value;
}

function exportRow(customer: CustomerListItem): string[] {
  return [
    customer.name,
    formatCustomerPhone(customer.phone),
    customer.source.name,
    displayText(customer.assigneeName),
    customer.status.name,
    displayDate(customer.registeredOn),
    displayDate(customer.contractedOn),
    customer.retainerFee === null ? missingValue : formatWon(customer.retainerFee),
    displayText(customer.caseType?.name ?? null),
    displayDate(customer.nextContactOn),
    displayText(customer.latestConsultation),
  ];
}

function toArrayBuffer(value: Uint8Array | ArrayBuffer): ArrayBuffer {
  const view = value instanceof Uint8Array ? value : new Uint8Array(value);
  const copy = new ArrayBuffer(view.byteLength);
  new Uint8Array(copy).set(view);
  return copy;
}

export async function readCustomerWorkbook(
  request: Request,
  query: CustomerListQuery,
): Promise<{ result: CustomerWorkbookResult; headers: Headers }> {
  const { result, headers } = await readAllCustomers(request, query);
  if (result.status !== 'ok') {
    return { result, headers };
  }

  try {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('상담고객');
    sheet.columns = exportHeaders.map((header, index) => ({
      header,
      width: index === exportHeaders.length - 1 ? 40 : 16,
    }));
    sheet.getRow(1).font = { bold: true };
    sheet.getColumn(2).numFmt = '@';
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    for (const customer of result.customers) {
      sheet.addRow(exportRow(customer));
    }
    const buffer = await workbook.xlsx.writeBuffer();
    return { result: { status: 'ok', body: toArrayBuffer(buffer) }, headers };
  } catch (error) {
    console.error('상담 고객 엑셀을 만들지 못했습니다.', errorCodeLabel(error));
    return { result: { status: 'failed' }, headers };
  }
}
