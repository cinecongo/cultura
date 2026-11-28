import { AuthError, tooManyRequests } from '@/lib/auth/errors';
import { authErrorResponse, authJson, readJsonBody } from '@/lib/auth/http';
import { isAllowedPostOrigin } from '@/lib/auth/origin';
import { consumeRateLimit } from '@/lib/auth/rate-limit';
import { currentProfile } from '@/lib/auth/session';
import { createActorProfile } from '@/lib/data/acteurs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Création de la fiche d'acteur (P4.1). Le rôle n'est jamais lu du corps :
 * `currentProfile()` le relit en base et la RPC le fixe côté serveur.
 * Aucun `service_role` ici : la RPC s'exécute avec la session de l'utilisateur.
 */
export async function POST(request: Request) {
  try {
    if (!isAllowedPostOrigin(request)) {
      throw new AuthError(403, 'auth.error.generic');
    }

    const profile = await currentProfile();
    if (!profile) throw new AuthError(401, 'auth.error.generic');

    if (!(await consumeRateLimit('actorProfile', profile.id, 5, 3600))) {
      throw tooManyRequests(3600);
    }

    const body = await readJsonBody(request);
    await createActorProfile(body);

    return authJson({ status: 'created' });
  } catch (error) {
    return authErrorResponse(error);
  }
}
