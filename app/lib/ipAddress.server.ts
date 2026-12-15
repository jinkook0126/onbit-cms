import { isIP } from 'node:net';

const IPV4_MAPPED_MARK = 'ffff';

function stripDecorations(value: string): string {
  let address = value.trim().toLowerCase();
  if (address.startsWith('[') && address.endsWith(']')) {
    address = address.slice(1, -1);
  }
  const zoneIndex = address.indexOf('%');
  if (zoneIndex !== -1) {
    address = address.slice(0, zoneIndex);
  }
  return address;
}

function parseGroups(part: string): string[] | null {
  if (part === '') {
    return [];
  }

  const result: string[] = [];
  for (const group of part.split(':')) {
    if (group.includes('.')) {
      if (isIP(group) !== 4) {
        return null;
      }
      const octets = group.split('.').map((octet) => Number(octet));
      if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet))) {
        return null;
      }
      const [first = 0, second = 0, third = 0, fourth = 0] = octets;
      result.push(((first << 8) | second).toString(16).padStart(4, '0'));
      result.push(((third << 8) | fourth).toString(16).padStart(4, '0'));
      continue;
    }
    if (!/^[0-9a-f]{1,4}$/.test(group)) {
      return null;
    }
    result.push(group.padStart(4, '0'));
  }
  return result;
}

function expandIpv6(address: string): string[] | null {
  const halves = address.split('::');
  if (halves.length > 2) {
    return null;
  }

  const head = parseGroups(halves[0] ?? '');
  if (!head) {
    return null;
  }
  if (halves.length === 1) {
    return head.length === 8 ? head : null;
  }

  const tail = parseGroups(halves[1] ?? '');
  if (!tail) {
    return null;
  }
  const missing = 8 - head.length - tail.length;
  if (missing < 1) {
    return null;
  }
  return [...head, ...Array.from({ length: missing }, () => '0000'), ...tail];
}

function ipv4FromWords(high: string, low: string): string | null {
  const highValue = Number.parseInt(high, 16);
  const lowValue = Number.parseInt(low, 16);
  if (!Number.isInteger(highValue) || !Number.isInteger(lowValue)) {
    return null;
  }
  return `${(highValue >> 8) & 255}.${highValue & 255}.${(lowValue >> 8) & 255}.${lowValue & 255}`;
}

function isIpv6Loopback(groups: string[]): boolean {
  return groups.every((group, index) => group === (index === 7 ? '0001' : '0000'));
}

function ipv4FromIpv6(groups: string[]): string | null {
  if (groups.every((group) => group === '0000')) {
    return null;
  }
  if (isIpv6Loopback(groups)) {
    return '127.0.0.1';
  }

  const isMapped =
    groups.slice(0, 5).every((group) => group === '0000') && groups[5] === IPV4_MAPPED_MARK;
  const isCompatible = groups.slice(0, 6).every((group) => group === '0000');
  if (!isMapped && !isCompatible) {
    return null;
  }
  return ipv4FromWords(groups[6] ?? '', groups[7] ?? '');
}

/// 허용 목록과 요청 IP를 IPv4 문자열로 맞춘다.
/// ::1과 IPv4-mapped IPv6는 127.0.0.1 같은 IPv4로 바꾸고, 그 외 IPv6는 받지 않는다.
export function normalizeIpAddress(value: string): string | null {
  const address = stripDecorations(value);
  if (address === '') {
    return null;
  }
  if (isIP(address) === 4) {
    return address;
  }
  if (isIP(address) !== 6) {
    return null;
  }

  const groups = expandIpv6(address);
  if (!groups) {
    return null;
  }
  return ipv4FromIpv6(groups);
}
