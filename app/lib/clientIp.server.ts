import { normalizeIpAddress } from '~/lib/ipAddress.server';

function firstHeaderValue(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const first = value.split(',')[0]?.trim().replace(/^"|"$/g, '') ?? '';
  return first === '' ? null : first;
}

function readHeaderIp(request: Request, name: string): string | null {
  const normalized = normalizeIpAddress(firstHeaderValue(request.headers.get(name)) ?? '');
  return normalized;
}

/// 프록시가 넘긴 클라이언트 IP. 개발 서버는 소켓 주소를 x-real-ip에 넣으므로 그 값을 먼저 본다.
export function readClientIp(request: Request): string | null {
  const headerNames =
    process.env.NODE_ENV === 'production'
      ? ['cf-connecting-ip', 'x-real-ip', 'x-forwarded-for']
      : ['x-real-ip', 'cf-connecting-ip', 'x-forwarded-for'];

  for (const name of headerNames) {
    const address = readHeaderIp(request, name);
    if (address) {
      return address;
    }
  }
  return null;
}
