import 'server-only';

import { z } from 'zod';

import { ACTOR_FIELD_ERROR_KEYS, ACTOR_TYPES } from '@/lib/actor-profile/keys';
import { authServerClient } from '@/lib/auth/clients';
import { AuthError } from '@/lib/auth/errors';

/**
 * Accès aux fiches d'acteurs culturels (P4.1, ADR-009).
 *
 * `server-only` : aucun client Supabase n'atteint le navigateur. La création
 * passe par la RPC atomique, qui fixe `user_id`, `statut_fiche`, `verified` et
 * `role` côté base. Le schéma zod retire tout champ inconnu (`.strip()`) : un
 * corps contenant `role: 'admin'` est ignoré avant l'appel.
 */

/** Une URL distante valide : ni `javascript:`, ni `data:`, ni hôte absent. */
const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return (
          (url.protocol === 'https:' || url.protocol === 'http:') &&
          url.hostname.length > 0 &&
          url.username === '' &&
          url.password === ''
        );
      } catch {
        return false;
      }
    },
    { message: 'httpOnly' },
  );

/** Une chaîne vide vaut « absent » : les champs optionnels restent `undefined`. */
function optionalText(max: number) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(max).optional(),
  );
}

export const actorProfileSchema = z
  .object({
    nom: z.string().trim().min(2).max(80),
    type: z.enum(ACTOR_TYPES),
    ville: z.string().trim().min(1).max(80),
    commune: optionalText(80),
    bio: optionalText(2000),
    genre: optionalText(120),
    photo: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      httpUrl.optional(),
    ),
    telephone: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z
        .string()
        .trim()
        .min(5)
        .max(40)
        .regex(/^[+()\d\s.-]+$/, { message: 'telephoneFormat' })
        .refine((value) => (value.match(/\d/g) ?? []).length >= 9, {
          message: 'telephoneFormat',
        })
        .optional(),
    ),
    email_contact: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.email().max(254).optional(),
    ),
    liens: z.preprocess(
      (value) => (Array.isArray(value) && value.length === 0 ? undefined : value),
      z.array(httpUrl).max(5).optional(),
    ),
  })
  .strip();

export type ActorProfileInput = z.infer<typeof actorProfileSchema>;

/** Traduit un échec zod en clé stable : jamais la contrainte ni la valeur saisie. */
export function actorProfileValidationError(result: z.ZodError): AuthError {
  const paths = new Set(result.issues.map((issue) => String(issue.path[0] ?? '')));
  for (const [field, key] of Object.entries(ACTOR_FIELD_ERROR_KEYS)) {
    if (paths.has(field) && key) return new AuthError(400, key);
  }
  return new AuthError(400, 'auth.error.generic');
}

/** Unicité violée sous concurrence : erreur de validation, pas une fuite SQL. */
export function actorProfileDataError(code: string | undefined): AuthError {
  if (code === '23505') return new AuthError(409, 'validation.actorProfile.alreadyExists');
  if (code === '23514') return new AuthError(400, 'validation.actorProfile.invalidChoice');
  return new AuthError(400, 'auth.error.generic');
}

export async function createActorProfile(body: unknown): Promise<string> {
  const parsed = actorProfileSchema.safeParse(body);
  if (!parsed.success) throw actorProfileValidationError(parsed.error);

  const input = parsed.data;
  // Les types générés par PostgREST déclarent les arguments facultatifs en
  // `?: string` (sans `null`) : on omet les clés absentes plutôt que d'envoyer
  // `null`. La RPC applique alors son défaut SQL `null`, comportement identique.
  const { data, error } = await authServerClient().rpc('create_actor_profile', {
    p_nom: input.nom,
    p_type: input.type,
    p_ville: input.ville,
    ...(input.commune !== undefined ? { p_commune: input.commune } : {}),
    ...(input.bio !== undefined ? { p_bio: input.bio } : {}),
    ...(input.genre !== undefined ? { p_genre: input.genre } : {}),
    ...(input.photo !== undefined ? { p_photo: input.photo } : {}),
    ...(input.telephone !== undefined ? { p_telephone: input.telephone } : {}),
    ...(input.email_contact !== undefined ? { p_email_contact: input.email_contact } : {}),
    ...(input.liens !== undefined ? { p_liens: input.liens as string[] } : {}),
  });
  if (error) throw actorProfileDataError(error.code);
  return data;
}

async function listNames(table: 'villes' | 'communes'): Promise<readonly string[]> {
  const { data, error } = await authServerClient().from(table).select('nom').order('nom');
  if (error) throw new AuthError(400, 'auth.error.generic');
  return (data ?? []).map((row) => row.nom);
}

export function listVilles(): Promise<readonly string[]> {
  return listNames('villes');
}

export function listCommunes(): Promise<readonly string[]> {
  return listNames('communes');
}

/** Vrai si le compte possède déjà sa fiche : la création est alors fermée. */
export async function hasOwnActorProfile(userId: string): Promise<boolean> {
  const { data, error } = await authServerClient()
    .from('acteurs_culturels')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new AuthError(400, 'auth.error.generic');
  return data !== null;
}
