export const salesQueryKeys = {
  all: ['sales'] as const,
  report: (from: string, to: string, teamId: string) =>
    [...salesQueryKeys.all, 'report', from, to, teamId] as const,
};
