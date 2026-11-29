import 'server-only';

import { z } from 'zod';

import { authAdminClient, authServerClient } from '@/lib/auth/clients';
import { AuthError } from '@/lib/auth/errors';
import type { SignalementData } from '@/lib/signalement/types';

/**
 * P5.3 : file de signalements (ADR-016).
 *
 * La création passe par une RPC exécutée avec `service_role` côté serveur : la
 * clé secrète et l'ACL rendent la limitation de débit non contournable. `p_user_id`
 * est injecté par la route depuis `currentProfile()`, jamais lu dans le corps.
 * Le traitement relit le rôle en base dans la RPC. Aucun motif, UID ni IP n'est
 * journalisé côté application.
 */

/** Limite borne la file sans pagination (ADR-004 §4) : à arbitrer si elle grossit. */
const QUEUE_LIMIT = 50;

/** Lecture avec la session courante : policies `select_admin` et `select_own`. */
export async function openSignalements(): Promise<SignalementData> {
  const client = authServerClient();
  const result = await client
    .from('signalements')
    .select('id, annonce_id, event_id, motif, created_at')
    .eq('statut', 'ouvert')
    .order('created_at', { ascending: true })
    .limit(QUEUE_LIMIT);

  if (result.error) throw new AuthError(500, 'signalement.error.load');

  const items = result.data ?? [];
  const annonceIds = [
    ...new Set(items.flatMap((item) => (item.annonce_id ? [item.annonce_id] : []))),
  ];
  const eventIds = [...new Set(items.flatMap((item) => (item.event_id ? [item.event_id] : [])))];

  const [annonces, events] = await Promise.all([
    annonceIds.length
      ? client.from('annonces').select('id, titre').in('id', annonceIds)
      : Promise.resolve({ data: [], error: null }),
    eventIds.length
      ? client.from('events').select('id, titre').in('id', eventIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (annonces.error || events.error) throw new AuthError(500, 'signalement.error.load');

  const titres = new Map<string, string>([
    ...(annonces.data ?? []).map((item) => [item.id, item.titre] as const),
    ...(events.data ?? []).map((item) => [item.id, item.titre] as const),
  ]);

  return {
    signalements: items.map((item) => {
      const contentId = item.annonce_id ?? item.event_id ?? '';
      return {
        id: item.id,
        contentType: item.annonce_id ? ('annonce' as const) : ('event' as const),
        cibleTitre: titres.get(contentId) ?? '',
        motif: item.motif,
        createdAt: item.created_at,
      };
    }),
  };
}

export const signalementCreateSchema = z
  .object({
    annonceId: z.string().uuid().optional(),
    eventId: z.string().uuid().optional(),
    motif: z.string().trim().min(1).max(1000),
  })
  .strict()
  .refine((value) => Number(Boolean(value.annonceId)) + Number(Boolean(value.eventId)) === 1, {
    message: 'cibleRequise',
    path: ['annonceId'],
  });

export type SignalementCreateInput = z.infer<typeof signalementCreateSchema>;

export const signalementTraitementSchema = z
  .object({
    signalementId: z.string().uuid(),
    motif: z.string().trim().min(1).max(1000),
  })
  .strict();

export type SignalementTraitementInput = z.infer<typeof signalementTraitementSchema>;

/** zod → clé i18n stable : aucun détail technique n'atteint le navigateur. */
export function signalementValidationError(result: z.ZodError): AuthError {
  if (result.issues.some((issue) => issue.message === 'cibleRequise')) {
    return new AuthError(400, 'signalement.error.cible');
  }
  return new AuthError(400, 'signalement.error.invalid');
}

export function signalementTraitementValidationError(result: z.ZodError): AuthError {
  if (result.issues.some((issue) => issue.path[0] === 'signalementId')) {
    return new AuthError(400, 'signalement.error.invalid');
  }
  return new AuthError(400, 'signalement.error.reason');
}

/** Code PostgREST → clé i18n ; aucun message SQL ni motif n'est journalisé. */
export function signalementDataError(code: string | undefined): AuthError {
  if (code === '42501') return new AuthError(403, 'signalement.error.denied');
  if (code === '23514' || code === '22023' || code === '23505') {
    return new AuthError(400, 'signalement.error.invalid');
  }
  return new AuthError(400, 'signalement.error.creation');
}

export function signalementTraitementDataError(code: string | undefined): AuthError {
  if (code === '42501') return new AuthError(403, 'signalement.error.denied');
  // Un motif vide ou trop long est déjà rejeté par zod : ici, 23514/22023
  // signalent un signalement absent ou déjà traité, pas un motif manquant.
  if (code === '23514' || code === '22023') {
    return new AuthError(400, 'signalement.error.invalid');
  }
  return new AuthError(400, 'signalement.error.generic');
}

export async function createSignalement(body: unknown, userId: string | null): Promise<string> {
  const parsed = signalementCreateSchema.safeParse(body);
  if (!parsed.success) throw signalementValidationError(parsed.error);

  const { data, error } = await authAdminClient().rpc('create_signalement', {
    p_annonce_id: parsed.data.annonceId ?? null,
    p_event_id: parsed.data.eventId ?? null,
    p_motif: parsed.data.motif,
    p_user_id: userId,
  });
  if (error) throw signalementDataError(error.code);
  return data;
}

export async function traiterSignalement(body: unknown): Promise<string> {
  const parsed = signalementTraitementSchema.safeParse(body);
  if (!parsed.success) throw signalementTraitementValidationError(parsed.error);

  const { data, error } = await authServerClient().rpc('traiter_signalement', {
    p_signalement_id: parsed.data.signalementId,
    p_motif: parsed.data.motif,
  });
  if (error) throw signalementTraitementDataError(error.code);
  return data;
}
