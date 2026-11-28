import { createAnnonce } from '@/lib/data/annonces';
import { assertApiSpaceAccess } from '@/lib/auth/guard';
import { AuthError, tooManyRequests } from '@/lib/auth/errors';
import { authJson, authErrorResponse, readJsonBody } from '@/lib/auth/http';
import { isAllowedPostOrigin } from '@/lib/auth/origin';
import { consumeRateLimit } from '@/lib/auth/rate-limit';
import { currentProfile } from '@/lib/auth/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * P4.2 : création d'annonce culturelle.
 *
 * L'origine, la session et le rôle sont vérifiés avant tout corps ; le rôle
 * est relu en base. Le statut `en_attente` et la fiche d'acteur sont imposés
 * par la RPC, jamais fournis par le client (ADR-010 §4/§6).
 */
export async function POST(request: Request) {
  try {
    if (!isAllowedPostOrigin(request)) throw new AuthError(403, 'auth.error.generic');
    const profile = await currentProfile();
    if (!profile) throw new AuthError(401, 'auth.error.generic');
    await assertApiSpaceAccess('actor');
    if (!(await consumeRateLimit('annonce', profile.id, 20, 3600))) {
      throw tooManyRequests(3600);
    }
    const body = await readJsonBody(request);
    const id = await createAnnonce(body);
    return authJson({ status: 'created', id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
