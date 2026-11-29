import { assertApiSpaceAccess } from '@/lib/auth/guard';
import { AuthError, tooManyRequests } from '@/lib/auth/errors';
import { authJson, authErrorResponse, readJsonBody } from '@/lib/auth/http';
import { isAllowedPostOrigin } from '@/lib/auth/origin';
import { consumeRateLimit } from '@/lib/auth/rate-limit';
import { currentProfile } from '@/lib/auth/session';
import { setActorVerified } from '@/lib/data/actor-verification';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * P5.2 : vérification d'un acteur culturel (ADR-015).
 *
 * Ordre fixe : origine → session → rôle relu en base → limitation → zod → RPC.
 * Aucun rôle, UID ni état dérivé n'est accepté en dehors du corps validé ; la
 * RPC impose à nouveau `cultura_is_admin(v_uid)` et l'atomicité du journal.
 */
export async function POST(request: Request) {
  try {
    if (!isAllowedPostOrigin(request)) throw new AuthError(403, 'auth.error.generic');
    const profile = await currentProfile();
    if (!profile) throw new AuthError(401, 'auth.error.generic');
    await assertApiSpaceAccess('admin');
    if (!(await consumeRateLimit('actorVerification', profile.id, 60, 60))) {
      throw tooManyRequests(60);
    }

    const body = await readJsonBody(request);
    const id = await setActorVerified(body);
    return authJson({ status: 'verified', id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
