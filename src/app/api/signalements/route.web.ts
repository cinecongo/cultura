import { AuthError, tooManyRequests } from '@/lib/auth/errors';
import { authErrorResponse, authJson, readJsonBody } from '@/lib/auth/http';
import { isAllowedPostOrigin } from '@/lib/auth/origin';
import { clientIp, consumeRateLimit } from '@/lib/auth/rate-limit';
import { currentProfile } from '@/lib/auth/session';
import { createSignalement } from '@/lib/data/signalement';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * P5.3 : création publique d'un signalement (ADR-016).
 *
 * Ordre fixe : origine → session facultative → limitation → zod → RPC serveur.
 * Aucun UID n'est accepté dans le corps : `currentProfile()` est relu en base et
 * injecté dans la RPC. La clé `service_role` et l'ACL rendent la limitation non
 * contournable par un appel PostgREST direct.
 */
export async function POST(request: Request) {
  try {
    if (!isAllowedPostOrigin(request)) throw new AuthError(403, 'auth.error.generic');
    const profile = await currentProfile();
    const identifier = profile?.id ?? clientIp(request);
    if (!(await consumeRateLimit('signalementCreate', identifier, 5, 600))) {
      throw tooManyRequests(600);
    }

    const body = await readJsonBody(request);
    const id = await createSignalement(body, profile?.id ?? null);
    return authJson({ status: 'signale', id }, 201);
  } catch (error) {
    return authErrorResponse(error);
  }
}
