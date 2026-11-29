import 'server-only';

import { z } from 'zod';

import { authServerClient } from '@/lib/auth/clients';
import { AuthError } from '@/lib/auth/errors';
import type { ModerationQueueData } from '@/lib/moderation/types';

/**
 * P5.1 : lecture de la file et décision par la RPC nommée (ADR-014).
 *
 * Le rôle n'est jamais accepté du client : la route vérifie `adminSpace`
 * avant d'appeler ce module, et la RPC relit `cultura_is_admin()` en base.
 * `statut`, `published_at`, `admin_id` et `id` du journal ne sont jamais
 * transmis : ils sont dérivés côté base.
 */

/** Limite borne la file sans pagination (ADR-004 §4) : à arbitrer si elle grossit. */
const QUEUE_LIMIT = 50;

/** Lecture avec la session courante : les policies admin autorisent `en_attente`. */
export async function pendingModeration(): Promise<ModerationQueueData> {
  const client = authServerClient();
  const [annoncesResult, eventsResult] = await Promise.all([
    client
      .from('annonces')
      .select('id, titre, contenu, format, langue, acteur_id, created_at')
      .eq('statut', 'en_attente')
      .order('created_at', { ascending: true })
      .limit(QUEUE_LIMIT),
    client
      .from('events')
      .select('id, titre, description, date_event, ville, commune, lieu, acteur_id, created_at')
      .eq('statut', 'en_attente')
      .order('created_at', { ascending: true })
      .limit(QUEUE_LIMIT),
  ]);

  if (annoncesResult.error || eventsResult.error) {
    throw new AuthError(500, 'moderation.error.load');
  }

  const annonces = annoncesResult.data ?? [];
  const events = eventsResult.data ?? [];
  const acteurIds = [
    ...new Set([
      ...annonces.map((item) => item.acteur_id),
      ...events.flatMap((item) => (item.acteur_id ? [item.acteur_id] : [])),
    ]),
  ];

  let noms = new Map<string, string>();
  if (acteurIds.length > 0) {
    const { data, error } = await client
      .from('acteurs_culturels')
      .select('id, nom')
      .in('id', acteurIds);
    if (error) throw new AuthError(500, 'moderation.error.load');
    noms = new Map((data ?? []).map((item) => [item.id, item.nom] as const));
  }

  return {
    annonces: annonces.map((item) => ({
      id: item.id,
      titre: item.titre,
      contenu: item.contenu ?? '',
      format: item.format ?? '',
      langue: item.langue,
      acteurNom: noms.get(item.acteur_id) ?? '',
      createdAt: item.created_at,
    })),
    events: events.map((item) => ({
      id: item.id,
      titre: item.titre,
      description: item.description ?? '',
      dateEvent: item.date_event,
      ville: item.ville,
      commune: item.commune,
      lieu: item.lieu ?? '',
      acteurNom: item.acteur_id ? (noms.get(item.acteur_id) ?? '') : '',
      createdAt: item.created_at,
    })),
  };
}

export const moderationDecisionSchema = z
  .object({
    contentType: z.enum(['annonce', 'event']),
    contentId: z.string().uuid(),
    action: z.enum(['valide', 'rejete']),
    motif: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((value) => value.action !== 'rejete' || (value.motif?.length ?? 0) > 0, {
    message: 'motifRequis',
    path: ['motif'],
  })
  .refine((value) => value.action !== 'valide' || !value.motif || value.motif.length === 0, {
    message: 'motifInterdit',
    path: ['motif'],
  });

export type ModerationDecisionInput = z.infer<typeof moderationDecisionSchema>;

/** zod → clé i18n stable : aucun détail technique n'atteint le navigateur. */
export function moderationValidationError(result: z.ZodError): AuthError {
  const message = result.issues[0]?.message;
  if (message === 'motifRequis') return new AuthError(400, 'moderation.error.reason');
  if (message === 'motifInterdit') return new AuthError(400, 'moderation.error.motifInterdit');
  return new AuthError(400, 'moderation.error.invalid');
}

/** Code PostgREST → clé i18n ; aucun message SQL ni motif n'est journalisé. */
export function moderationDataError(code: string | undefined): AuthError {
  if (code === '42501') return new AuthError(403, 'moderation.error.denied');
  if (code === '23514' || code === '22023') {
    return new AuthError(400, 'moderation.error.invalid');
  }
  return new AuthError(400, 'moderation.error.generic');
}

export async function moderateContent(body: unknown): Promise<string> {
  const parsed = moderationDecisionSchema.safeParse(body);
  if (!parsed.success) throw moderationValidationError(parsed.error);

  const { data, error } = await authServerClient().rpc('moderate_content', {
    p_content_type: parsed.data.contentType,
    p_content_id: parsed.data.contentId,
    p_action: parsed.data.action,
    // Chaîne vide pour la validation : le SQL exige un motif vide ou nul.
    p_motif: parsed.data.motif ?? '',
  });
  if (error) throw moderationDataError(error.code);
  return data;
}
