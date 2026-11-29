import { assertApiSpaceAccess } from '@/lib/auth/guard';
import { AuthError, tooManyRequests } from '@/lib/auth/errors';
import { authErrorResponse, authJson, readJsonBody } from '@/lib/auth/http';
import { isAllowedPostOrigin } from '@/lib/auth/origin';
import { consumeRateLimit } from '@/lib/auth/rate-limit';
import { currentProfile } from '@/lib/auth/session';
import { traiterSignalement } from '@/lib/data/signalement';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * P5.3 : traitement d'un signalement par l'équipe admin (ADR-016).
 *
 * Ordre fixe : origine → session → rôle relu en base → limitation → zod → RPC.
 * La RPC impose à nouveau `cultura_is_admin(auth.uid())` et journalise la
 * décision dans la même transaction, sans réécrire le motif du signalement.
 */
export async function POST(request: Request) {
  try {
    if (!isAllowedPostOrigin(request)) throw new AuthError(403, 'auth.error.generic');
    const profile = await currentProfile();
    if (!profile) throw new AuthError(401, 'auth.error.generic');
    await assertApiSpaceAccess('admin');
    if (!(await consumeRateLimit('signalementTraitement', profile.id, 60, 60))) {
      throw tooManyRequests(60);
    }

    const body = await readJsonBody(request);
    const id = await traiterSignalement(body);
    return authJson({ status: 'traitee', id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
