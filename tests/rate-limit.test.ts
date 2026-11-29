import { describe, expect, it } from 'vitest';

import { clientIpFromHeaders } from '@/lib/auth/rate-limit';

/** Les adresses TEST-NET (RFC 5737) et 2001:db8::/32 (RFC 3849) sont fictives. */
function headersOf(entries: Record<string, string>): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(entries)) {
    headers.set(name, value);
  }
  return headers;
}

describe('clientIpFromHeaders (ADR-017)', () => {
  it('en production, le marqueur Vercel prime sur un x-forwarded-for forgé', () => {
    const headers = headersOf({
      'x-vercel-id': 'd1-test',
      'x-vercel-forwarded-for': '203.0.113.9, 10.0.0.1',
      'x-forwarded-for': '198.51.100.77',
    });
    expect(clientIpFromHeaders(headers, true)).toBe('203.0.113.9');
  });

  it('en production, l’absence de marqueur Vercel échoue fermé', () => {
    expect(clientIpFromHeaders(headersOf({ 'x-forwarded-for': '203.0.113.9' }), true)).toBe(
      'unknown',
    );
    expect(
      clientIpFromHeaders(
        headersOf({
          'x-vercel-id': '   ',
          'x-vercel-forwarded-for': '203.0.113.9',
        }),
        true,
      ),
    ).toBe('unknown');
  });

  it('en production, une x-vercel-forwarded-for invalide échoue fermé', () => {
    expect(
      clientIpFromHeaders(
        headersOf({
          'x-vercel-id': 'd1-test',
          'x-vercel-forwarded-for': '203.0.113.0/24',
        }),
        true,
      ),
    ).toBe('unknown');
  });

  it('en développement, x-forwarded-for reste isolable et x-vercel-id est ignoré', () => {
    expect(
      clientIpFromHeaders(
        headersOf({
          'x-forwarded-for': '203.0.113.42, 10.0.0.1',
          'x-vercel-id': 'd1-test',
          'x-vercel-forwarded-for': '198.51.100.9',
        }),
        false,
      ),
    ).toBe('203.0.113.42');
    expect(
      clientIpFromHeaders(
        headersOf({
          'x-vercel-id': 'd1-test',
          'x-vercel-forwarded-for': '198.51.100.9',
        }),
        false,
      ),
    ).toBe('unknown');
  });

  it('normalise les IPv6 bracketées avec port et retire la zone dans les deux branches', () => {
    expect(
      clientIpFromHeaders(
        headersOf({
          'x-vercel-id': 'd1-test',
          'x-vercel-forwarded-for': '[2001:db8::1]:443',
        }),
        true,
      ),
    ).toBe('2001:db8::1');
    expect(
      clientIpFromHeaders(
        headersOf({
          'x-vercel-id': 'd1-test',
          'x-vercel-forwarded-for': '[fe80::1%eth0]:443',
        }),
        true,
      ),
    ).toBe('fe80::1');
    expect(clientIpFromHeaders(headersOf({ 'x-forwarded-for': '2001:db8::2%eth0' }), false)).toBe(
      '2001:db8::2',
    );
  });

  it('rejette les ports non bracketés, les crochets résiduels et les valeurs trop longues', () => {
    expect(clientIpFromHeaders(headersOf({ 'x-forwarded-for': '203.0.113.9:443' }), false)).toBe(
      'unknown',
    );
    expect(clientIpFromHeaders(headersOf({ 'x-forwarded-for': '2001:db8::1]' }), false)).toBe(
      'unknown',
    );
    expect(clientIpFromHeaders(headersOf({ 'x-forwarded-for': `${'1'.repeat(46)}` }), false)).toBe(
      'unknown',
    );
  });
});
