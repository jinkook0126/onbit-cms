const wonFormat = new Intl.NumberFormat('ko-KR');

export function formatWon(amount: number): string {
  return `${wonFormat.format(amount)}원`;
}

export function formatGroupedAmount(value: string): string {
  if (value === '') {
    return '';
  }
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) {
    return value;
  }
  return wonFormat.format(amount);
}
