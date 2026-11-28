import {
  createEvenement,
  eventCreateSchema,
  eventReferences,
  eventUtcIso,
  eventValidationError,
  findSimilarEvents,
} from '@/lib/data/events';
import { assertApiSpaceAccess } from '@/lib/auth/guard';
import { AuthError, tooManyRequests } from '@/lib/auth/errors';
import { authJson, authErrorResponse, readJsonBody } from '@/lib/auth/http';
import { isAllowedPostOrigin } from '@/lib/auth/origin';
import { consumeRateLimit } from '@/lib/auth/rate-limit';
import { currentProfile } from '@/lib/auth/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * P4.3 : création d'événement culturel par un acteur culturel.
 *
 * L'origine, la session et le rôle sont vérifiés avant tout corps ; la fiche
 * `revendiquee`, le statut `en_attente` et le slug sont imposés par la RPC
 * (ADR-011 §4). Un doublon donne un avertissement : la seconde soumission,
 * avec `confirmation: true`, crée l'événement sans écrire de signalement.
 */
export async function POST(request: Request) {
  try {
    if (!isAllowedPostOrigin(request)) throw new AuthError(403, 'auth.error.generic');
    const profile = await currentProfile();
    if (!profile) throw new AuthError(401, 'auth.error.generic');
    await assertApiSpaceAccess('actor');
    if (!(await consumeRateLimit('evenement', profile.id, 20, 3600))) {
      throw tooManyRequests(3600);
    }

    const body = await readJsonBody(request);
    const refs = await eventReferences();
    const parsed = eventCreateSchema(refs).safeParse(body);
    if (!parsed.success) throw eventValidationError(parsed.error);
    const input = parsed.data;

    if (!input.confirmation) {
      const similaires = await findSimilarEvents(
        input.titre,
        eventUtcIso(input.date, input.heure),
        input.ville,
      );
      if (similaires.length > 0) {
        return authJson({ status: 'duplicate', candidates: similaires });
      }
    }

    const id = await createEvenement(input);
    return authJson({ status: 'created', id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
