import 'server-only';

import { z } from 'zod';

import type { ActorVerificationData, OwnVerification } from '@/lib/actor-verification/types';
import { authServerClient } from '@/lib/auth/clients';
import { AuthError } from '@/lib/auth/errors';

/**
 * P5.2 : vérification des acteurs (ADR-015).
 *
 * Le rôle n'est jamais accepté du client : la route vérifie `adminSpace` avant
 * d'appeler ce module, et la RPC relit `cultura_is_admin(v_uid)` en base. L'UID
 * administrateur, `verified_at` et `verified_by` sont dérivés côté base.
 * Aucun motif ni donnée personnelle n'est journalisé côté application.
 */

/** Limite borne la liste sans pagination (ADR-004 §4) : à arbitrer si elle grossit. */
const VERIFICATION_LIMIT = 50;

/** Lecture avec la session courante : les policies autorisent les fiches revendiquées. */
export async function actorsForVerification(): Promise<ActorVerificationData> {
  const { data, error } = await authServerClient()
    .from('acteurs_culturels')
    .select('id, nom, type, ville, verified, verified_at, created_at')
    .eq('statut_fiche', 'revendiquee')
    .not('user_id', 'is', null)
    .order('nom', { ascending: true })
    .limit(VERIFICATION_LIMIT);

  if (error) throw new AuthError(500, 'actorVerification.error.load');

  return {
    acteurs: (data ?? []).map((item) => ({
      id: item.id,
      nom: item.nom,
      type: item.type ?? '',
      ville: item.ville ?? '',
      verified: item.verified === true,
      verifiedAt: item.verified_at,
      createdAt: item.created_at,
    })),
  };
}

/** État du badge pour l'acteur connecté, lu avec sa propre session. */
export async function ownVerification(userId: string): Promise<OwnVerification | null> {
  const { data, error } = await authServerClient()
    .from('acteurs_culturels')
    .select('nom, verified, verified_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new AuthError(500, 'actorVerification.error.own');
  if (!data) return null;
  return {
    nom: data.nom,
    verified: data.verified === true,
    verifiedAt: data.verified_at,
  };
}

export const actorVerificationSchema = z
  .object({
    actorId: z.string().uuid(),
    verified: z.boolean(),
    motif: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((value) => value.verified || (value.motif?.length ?? 0) > 0, {
    message: 'motifRequis',
    path: ['motif'],
  })
  .refine((value) => !value.verified || !value.motif || value.motif.length === 0, {
    message: 'motifInterdit',
    path: ['motif'],
  });

export type ActorVerificationInput = z.infer<typeof actorVerificationSchema>;

/** zod → clé i18n stable : aucun détail technique n'atteint le navigateur. */
export function actorVerificationValidationError(result: z.ZodError): AuthError {
  const message = result.issues[0]?.message;
  if (message === 'motifRequis') return new AuthError(400, 'actorVerification.error.reason');
  if (message === 'motifInterdit') {
    return new AuthError(400, 'actorVerification.error.motifInterdit');
  }
  return new AuthError(400, 'actorVerification.error.invalid');
}

/** Code PostgREST → clé i18n ; aucun message SQL ni motif n'est journalisé. */
export function actorVerificationDataError(code: string | undefined): AuthError {
  if (code === '42501') return new AuthError(403, 'actorVerification.error.denied');
  if (code === '23514' || code === '22023') {
    return new AuthError(400, 'actorVerification.error.invalid');
  }
  return new AuthError(400, 'actorVerification.error.generic');
}

export async function setActorVerified(body: unknown): Promise<string> {
  const parsed = actorVerificationSchema.safeParse(body);
  if (!parsed.success) throw actorVerificationValidationError(parsed.error);

  const { data, error } = await authServerClient().rpc('set_actor_verified', {
    p_actor_id: parsed.data.actorId,
    p_verified: parsed.data.verified,
    // Chaîne vide pour la vérification : le SQL exige un motif vide ou nul.
    p_motif: parsed.data.motif ?? '',
  });
  if (error) throw actorVerificationDataError(error.code);
  return data;
}
