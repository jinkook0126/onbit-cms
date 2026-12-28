export const contractQueryKeys = {
  all: ['contracts'] as const,
  detail: (customerId: string) => [...contractQueryKeys.all, 'detail', customerId] as const,
  approvals: () => [...contractQueryKeys.all, 'approvals'] as const,
};
