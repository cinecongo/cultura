import { assertApiSpaceAccess } from '@/lib/auth/guard';
import { AuthError, tooManyRequests } from '@/lib/auth/errors';
import { authJson, authErrorResponse, readJsonBody } from '@/lib/auth/http';
import { isAllowedPostOrigin } from '@/lib/auth/origin';
import { consumeRateLimit } from '@/lib/auth/rate-limit';
import { currentProfile } from '@/lib/auth/session';
import { moderateContent } from '@/lib/data/moderation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * P5.1 : décision de modération (ADR-014).
 *
 * Ordre fixe : origine → session → rôle relu en base → limitation → zod → RPC.
 * Aucun rôle, statut ou motif dérivé n'est accepté en dehors du corps validé ;
 * la RPC impose à nouveau `cultura_is_admin()` et l'atomicité du journal.
 */
export async function POST(request: Request) {
  try {
    if (!isAllowedPostOrigin(request)) throw new AuthError(403, 'auth.error.generic');
    const profile = await currentProfile();
    if (!profile) throw new AuthError(401, 'auth.error.generic');
    await assertApiSpaceAccess('admin');
    if (!(await consumeRateLimit('moderation', profile.id, 60, 60))) {
      throw tooManyRequests(60);
    }

    const body = await readJsonBody(request);
    const id = await moderateContent(body);
    return authJson({ status: 'moderated', id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
