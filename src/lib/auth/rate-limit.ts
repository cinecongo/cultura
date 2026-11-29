import 'server-only';

import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';

import type { SupabaseClient } from '@supabase/supabase-js';

import { getServerEnv } from '@/lib/env.server';
import type { Database } from '@/lib/supabase/types';
import { authAdminClient } from './clients';
import { AuthError } from './errors';

export type RateLimitScope =
  | 'signup'
  | 'signin'
  | 'reset'
  | 'resend'
  | 'password'
  | 'callback'
  | 'roles'
  | 'actorProfile'
  | 'annonce'
  | 'evenement'
  | 'mediaUpload'
  | 'moderation'
  | 'actorVerification'
  | 'signalementCreate'
  | 'signalementTraitement'
  | 'accountExport'
  | 'accountDelete';

/**
 * Clé de fenêtre opacifiée par HMAC : ni IP ni email en clair dans la table.
 * La clé de service_role sert de repli au secret dédié, sans jamais être
 * journalisée ni sérialisée.
 */
export function rateLimitKey(scope: RateLimitScope, identifier: string): string {
  const env = getServerEnv();
  const secret = env.AUTH_RATE_LIMIT_SECRET ?? env.SUPABASE_SERVICE_ROLE_KEY;
  return createHmac('sha256', secret)
    .update(`${scope}:${identifier.trim().toLowerCase()}`)
    .digest('hex');
}

/**
 * Normalise la première valeur d'un en-tête d'IP transmis par un proxy.
 * `unknown` est volontairement utilisé comme valeur de repli : aucune IP
 * invalide ou forgée ne devient un identifiant de limitation distinct.
 */
function normalizedProxyIp(value: string | null): string {
  let token = value?.split(',')[0]?.trim() ?? '';
  if (!token) return 'unknown';

  if (token.startsWith('[')) {
    const closing = token.indexOf(']');
    if (closing === -1) return 'unknown';
    const suffix = token.slice(closing + 1).trim();
    if (suffix !== '' && !/^:\d+$/.test(suffix)) return 'unknown';
    token = token.slice(1, closing);
  } else if (token.includes('[') || token.includes(']')) {
    return 'unknown';
  }

  const zone = token.indexOf('%');
  if (zone !== -1) token = token.slice(0, zone);
  token = token.trim();

  if (
    !token ||
    token.length > 45 ||
    token.includes('/') ||
    /\s/.test(token) ||
    token.includes('[') ||
    token.includes(']') ||
    isIP(token) === 0
  ) {
    return 'unknown';
  }
  return token;
}

/**
 * Source d'IP de confiance (ADR-017). En production, seul le marqueur fourni
 * par Vercel autorise la lecture de `x-vercel-forwarded-for` ; sans marqueur,
 * l'échec est fermé. En développement, `x-forwarded-for` reste disponible pour
 * les tests locaux et ne peut pas être confondu avec la branche production.
 */
export function clientIpFromHeaders(headers: Headers, isProduction: boolean): string {
  if (isProduction) {
    if (!(headers.get('x-vercel-id') ?? '').trim()) return 'unknown';
    return normalizedProxyIp(headers.get('x-vercel-forwarded-for'));
  }
  return normalizedProxyIp(headers.get('x-forwarded-for'));
}

/** Adresse IP d'origine : le proxy la fournit, jamais le client de navigation. */
export function clientIp(request: Request): string {
  return clientIpFromHeaders(request.headers, process.env.NODE_ENV === 'production');
}

type RateClient = SupabaseClient<Database, 'public'>;

/**
 * Consomme une tentative. Retourne `false` si la fenêtre est pleine ; une
 * erreur RPC fait échouer la requête (échec fermé, aucun contournement).
 */
export async function consumeRateLimit(
  scope: RateLimitScope,
  identifier: string,
  max: number,
  windowSeconds: number,
  client: RateClient = authAdminClient(),
): Promise<boolean> {
  const { data, error } = await client.rpc('cultura_auth_rate_limit', {
    p_key: rateLimitKey(scope, identifier),
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new AuthError(400, 'auth.error.generic');
  return data === true;
}
