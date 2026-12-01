export const todayQueryKeys = {
  all: ['today'] as const,
  assignees: () => [...todayQueryKeys.all, 'assignees'] as const,
  work: (from: string, to: string, assigneeId: string) =>
    [...todayQueryKeys.all, 'work', from, to, assigneeId] as const,
};
