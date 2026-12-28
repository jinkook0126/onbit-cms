export type ContractScheduleItem = {
  promisedOn: string;
  amount: number;
};

export type ContractScheduleDraft = {
  key: string;
  promisedOn: string;
  amount: string;
};

export function toScheduleDrafts(schedule: ContractScheduleItem[]): ContractScheduleDraft[] {
  return schedule.map((item) => ({
    key: crypto.randomUUID(),
    promisedOn: item.promisedOn,
    amount: String(item.amount),
  }));
}

export function fromScheduleDrafts(drafts: ContractScheduleDraft[]): ContractScheduleItem[] {
  return drafts.map((item) => ({
    promisedOn: item.promisedOn,
    amount: /^\d+$/.test(item.amount) ? Number(item.amount) : 0,
  }));
}

export function scheduleDraftError(
  drafts: ContractScheduleDraft[],
  balance: number,
): string | undefined {
  if (
    drafts.some(
      (item) =>
        item.promisedOn === '' ||
        !/^\d+$/.test(item.amount) ||
        Number(item.amount) < 1 ||
        Number(item.amount) > 2_000_000_000,
    )
  ) {
    return '각 회차의 예정일과 1원 이상의 금액을 입력하세요.';
  }
  const sum = drafts.reduce((total, item) => total + Number(item.amount), 0);
  if (sum !== balance) {
    return '분납 금액의 합계가 잔액과 일치해야 합니다.';
  }
  return undefined;
}

export function contractToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function formatContractTime(value: string): string {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
}

export type RetainerChangeSource = 'DIRECT' | 'PROFILE' | 'CANCELLATION' | 'RESTORE' | 'ADJUSTMENT';

export const retainerChangeSourceLabels: Record<string, string> = {
  DIRECT: '수임료 변경',
  PROFILE: '고객 수정',
  CANCELLATION: '계약취소',
  RESTORE: '재수임',
  ADJUSTMENT: '조정 수임료',
};

export type ContractTransactionType =
  'PAYMENT' | 'PAYMENT_REFUND' | 'CONTRACT_REFUND' | 'PREVIOUS_CONTRACT_REFUND';

export const contractTransactionLabels: Record<ContractTransactionType, string> = {
  PAYMENT: '수납',
  PAYMENT_REFUND: '수납 건 환불',
  CONTRACT_REFUND: '계약취소 환불',
  PREVIOUS_CONTRACT_REFUND: '이전 계약취소 환불',
};

export const contractAuditActionLabels: Record<string, string> = {
  CANCEL: '계약취소',
  RESTORE: '재수임',
  FEE_CHANGE: '총수임료 변경',
  REFUND_COMPLETE: '환불 완료',
  REFUND_DISMISS: '환불 예정 종료',
  CORRECT: '거래 정정',
  VOID: '거래 취소',
  RESCHEDULE: '분납 일정 재등록',
};

export const contractAuditResultLabels: Record<string, string> = {
  PENDING: '승인 대기',
  APPROVED: '승인',
  REJECTED: '반려',
  COMPLETED: '완료',
  CORRECTED: '정정 완료',
  VOIDED: '취소 완료',
};

export type RetainerChangeView = {
  id: string;
  customerId: string;
  customerName: string;
  source: string;
  previousAmount: number;
  requestedAmount: number;
  previousBalance: number;
  requestedBalance: number;
  currentNetReceived: number;
  currentBalance: number;
  currentRequestedBalance: number;
  settlementAmount: number;
  cancelled: boolean;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedBy: string;
  processedBy: string | null;
  createdAt: string;
  processedAt: string | null;
  reviewNote: string | null;
  schedule: ContractScheduleItem[];
  suggestedSchedule: ContractScheduleItem[];
  restoredOn: string | null;
};

export type ContractPendingRefund = {
  id: string;
  cancelledOn: string;
  expectedRefundAmount: number;
  current: boolean;
};

export type ContractTransaction = {
  id: string;
  type: ContractTransactionType;
  amount: number;
  date: string;
  reason: string | null;
  actor: string | null;
  voided: boolean;
};

export type ContractAuditView = {
  id: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  requestedBy: string;
  processedBy: string | null;
  beforeAmount: number | null;
  afterAmount: number | null;
  beforeOn: string | null;
  afterOn: string | null;
  reason: string;
  result: string;
  createdAt: string;
};

export type ContractDetail = {
  customerId: string;
  isAdmin: boolean;
  cancelled: boolean;
  contractedOn: string;
  restoredOn: string | null;
  retainerFee: number;
  receivedAmount: number;
  refundedAmount: number;
  netReceived: number;
  balance: number;
  settlementAmount: number;
  closedAmount: number;
  expectedRefundAmount: number;
  cancellation: {
    cancelledOn: string;
    reason: string;
    expectedRefundAmount: number;
    refundedAmount: number | null;
    refundCompletedOn: string | null;
    refundVoided: boolean;
    refundDismissed: boolean;
  } | null;
  pendingRefunds: ContractPendingRefund[];
  cancellations: {
    id: string;
    cancelledOn: string;
    reason: string;
    restoredOn: string | null;
    expectedRefundAmount: number;
    refundedAmount: number | null;
    refundVoided: boolean;
  }[];
  closedInstallments: {
    id: string;
    label: string;
    promisedOn: string;
    scheduledAmount: number;
    receivedAmount: number;
    closedAmount: number;
    closedOn: string;
    closedReason: string;
  }[];
  activeSchedule: ContractScheduleItem[];
  requests: RetainerChangeView[];
  transactions: ContractTransaction[];
  audits: ContractAuditView[];
  correctionRequests: ContractAuditView[];
};

export type RetainerApprovalList = {
  isAdmin: boolean;
  requests: RetainerChangeView[];
};

export type ContractAction =
  | {
      action: 'request-fee';
      amount: number;
      reason: string;
      schedule?: ContractScheduleItem[];
    }
  | {
      action: 'restore';
      restoredOn: string;
      amount: number;
      reason: string;
      schedule: ContractScheduleItem[];
    }
  | {
      action: 'correct';
      transactionType: ContractTransactionType;
      transactionId: string;
      operation: 'CORRECT' | 'VOID';
      amount: number;
      date: string;
      reason: string;
    }
  | {
      action: 'review-correction';
      requestId: string;
      decision: 'APPROVED' | 'REJECTED';
      note: string;
    }
  | {
      action: 'complete-refund';
      refundId: string;
      amount: number;
      date: string;
    }
  | {
      action: 'dismiss-refund';
      refundId: string;
      reason: string;
    }
  | {
      action: 'reschedule';
      schedule: ContractScheduleItem[];
      reason: string;
    };

export type RetainerReviewSubmission = {
  decision: 'APPROVED' | 'REJECTED';
  note: string;
  schedule?: ContractScheduleItem[];
};

export type ContractActionResponse = {
  id: string;
  pending: boolean;
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function calculateContractBalance(total: number, netReceived: number): number {
  return Math.max(total - netReceived, 0);
}

export function splitContractSchedule(
  balance: number,
  firstDate: string,
  count: number,
): ContractScheduleItem[] {
  if (balance <= 0 || count < 1) {
    return [];
  }
  const size = Math.min(count, balance);
  const base = Math.floor(balance / size);
  const remainder = balance % size;
  const [year = 1970, month = 1, day = 1] = firstDate.split('-').map(Number);
  return Array.from({ length: size }, (_, index) => {
    const lastDay = new Date(Date.UTC(year, month + index, 0)).getUTCDate();
    const date = new Date(Date.UTC(year, month - 1 + index, Math.min(day, lastDay)));
    return {
      promisedOn: firstDate === '' ? '' : date.toISOString().slice(0, 10),
      amount: base + (index === size - 1 ? remainder : 0),
    };
  });
}
