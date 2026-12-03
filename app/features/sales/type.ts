export type SalesTeamOption = {
  id: string;
  name: string;
};

export type SalesMember = {
  id: string;
  name: string;
  sales: number;
  retentionRate: number | null;
};

export type SalesReport = {
  canSelectTeam: boolean;
  teams: SalesTeamOption[];
  team: SalesTeamOption | null;
  members: SalesMember[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isRate(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
}

function isSalesTeamOption(value: unknown): value is SalesTeamOption {
  if (!isRecord(value)) {
    return false;
  }
  return typeof value.id === 'string' && value.id.length > 0 && typeof value.name === 'string';
}

function isSalesMember(value: unknown): value is SalesMember {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    isCount(value.sales) &&
    isRate(value.retentionRate)
  );
}

export function isSalesReport(value: unknown): value is SalesReport {
  if (!isRecord(value) || typeof value.canSelectTeam !== 'boolean') {
    return false;
  }
  if (value.team !== null && !isSalesTeamOption(value.team)) {
    return false;
  }
  return (
    Array.isArray(value.teams) &&
    value.teams.every(isSalesTeamOption) &&
    Array.isArray(value.members) &&
    value.members.every(isSalesMember)
  );
}
