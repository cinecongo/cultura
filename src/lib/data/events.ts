import 'server-only';

import { z } from 'zod';

import { AuthError } from '@/lib/auth/errors';
import { authServerClient } from '@/lib/auth/clients';
import { listCategories } from '@/lib/data/annonces';
import { listCommunes, listVilles } from '@/lib/data/acteurs';
import { EVENT_LANGUES, EVENT_MESSAGE_KEYS, EVENT_FIELD_ERROR_KEYS } from '@/lib/event/keys';
import type { Database } from '@/lib/supabase/types';

/**
 * P4.3 : validation puis création d'un événement culturel par la RPC.
 *
 * `acteur_id`, `statut`, `origine`, `slug`, `id` et `role` ne sont jamais
 * acceptés du client : `.strip()` les écarte et la RPC les dérive en base
 * (ADR-011 §4). La date et l'heure sont saisies dans le fuseau de Luanda
 * (UTC+1 fixe, ADR-002) puis converties en UTC avant tout appel SQL.
 */

/** Décalage fixe de `Africa/Luanda` : aucun passage à l'heure d'été (ADR-002). */
export const LUANDA_OFFSET = '+01:00';

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  // `new Date('2026-02-31')` déborde silencieusement en mars : on exige un
  // aller-retour exact pour refuser les dates calendaires impossibles.
  .refine(
    (value) => {
      const parsed = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    },
    { message: 'dateInvalide' },
  );

const localTime = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'heureInvalide' });

/** Date locale + heure locale → instant UTC, une seule conversion serveur. */
export function eventUtcIso(date: string, heure: string): string {
  const instant = new Date(`${date}T${heure}:00${LUANDA_OFFSET}`);
  if (Number.isNaN(instant.getTime())) {
    throw new AuthError(400, 'validation.event.date');
  }
  return instant.toISOString();
}

export type EventCategory = { readonly id: string; readonly nom: string };
export type EventReferences = {
  readonly villes: readonly string[];
  readonly communes: readonly string[];
  readonly categories: readonly EventCategory[];
};

/** Valeurs du référentiel P4.1/P4.2, lues en base puis passées à zod. */
export async function eventReferences(): Promise<EventReferences> {
  const [villes, communes, categories] = await Promise.all([
    listVilles(),
    listCommunes(),
    listCategories(),
  ]);
  return {
    villes,
    communes,
    categories: categories.map((category) => ({ id: category.id, nom: category.nom })),
  };
}

export function eventCreateSchema(refs: EventReferences) {
  return z
    .object({
      titre: z.string().trim().min(1).max(200),
      description: z.string().trim().max(5000).optional(),
      date: isoDate,
      heure: localTime,
      date_fin: isoDate.optional(),
      heure_fin: localTime.optional(),
      ville: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .refine((value) => refs.villes.includes(value), {
          message: 'villeReference',
        }),
      commune: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .refine((value) => refs.communes.includes(value), {
          message: 'communeReference',
        }),
      quartier: z.string().trim().min(1).max(80),
      lieu: z.string().trim().min(1).max(120),
      categorie_id: z
        .string()
        .uuid()
        .refine((value) => refs.categories.some((category) => category.id === value), {
          message: 'categorieReference',
        }),
      gratuit: z.boolean(),
      prix_kz: z.number().int().min(0).max(1_000_000),
      prix: z.string().trim().max(200).optional(),
      contact: z.string().trim().min(1).max(200),
      langue: z.enum(EVENT_LANGUES),
      confirmation: z.boolean().optional(),
    })
    .strip()
    .refine((value) => (value.date_fin === undefined) === (value.heure_fin === undefined), {
      message: 'dateFinIncomplete',
      path: ['date_fin'],
    })
    .refine(
      (value) => {
        if (value.date_fin === undefined || value.heure_fin === undefined) return true;
        return eventUtcIso(value.date_fin, value.heure_fin) >= eventUtcIso(value.date, value.heure);
      },
      { message: 'datesOrdre', path: ['date_fin'] },
    )
    .refine(
      (value) => {
        if (value.gratuit) return value.prix_kz === 0 && !value.prix;
        return value.prix_kz > 0;
      },
      { message: 'prixIncoherent', path: ['prix_kz'] },
    );
}

export type EventCreateInput = z.infer<ReturnType<typeof eventCreateSchema>>;

/** zod → clé i18n stable : aucun message technique n'atteint le client. */
export function eventValidationError(result: z.ZodError): AuthError {
  const issue = result.issues[0];
  if (issue) {
    const messageKey =
      typeof issue.message === 'string' ? EVENT_MESSAGE_KEYS[issue.message] : undefined;
    if (messageKey) return new AuthError(400, messageKey);
    if (issue.code === 'too_big') return new AuthError(400, 'validation.event.tropLong');
    const field = String(issue.path[0] ?? '');
    const fieldKey = EVENT_FIELD_ERROR_KEYS[field];
    if (fieldKey) return new AuthError(400, fieldKey);
  }
  return new AuthError(400, 'validation.event.champsIncomplets');
}

/** Code PostgREST → AuthError générique, sans détail SQL ni donnée personnelle. */
export function eventDataError(code: string | undefined): AuthError {
  if (code === '23514' || code === '23505') {
    return new AuthError(400, 'validation.event.invalidChoice');
  }
  if (code === '42501') return new AuthError(403, 'validation.event.acteur');
  return new AuthError(400, 'auth.error.generic');
}

type CreateArgs = Database['public']['Functions']['create_evenement']['Args'];
type SimilarEvent = {
  readonly id: string;
  readonly titre: string;
  readonly date_event: string;
  readonly ville: string;
};

export async function createEvenement(input: EventCreateInput): Promise<string> {
  // Les trois arguments optionnels sont transmis explicitement : la RPC n'a
  // pas de DEFAULT et PostgREST accepte `null` pour un paramètre nullable.
  const args = {
    p_titre: input.titre,
    p_description: input.description ?? null,
    p_date_event: eventUtcIso(input.date, input.heure),
    p_date_fin:
      input.date_fin && input.heure_fin ? eventUtcIso(input.date_fin, input.heure_fin) : null,
    p_ville: input.ville,
    p_commune: input.commune,
    p_quartier: input.quartier,
    p_lieu: input.lieu,
    p_categorie_id: input.categorie_id,
    p_prix: input.prix ?? null,
    p_prix_kz: input.gratuit ? 0 : input.prix_kz,
    p_gratuit: input.gratuit,
    p_contact: input.contact,
    p_langue: input.langue,
  } as unknown as CreateArgs;

  const { data, error } = await authServerClient().rpc('create_evenement', args);
  if (error) throw eventDataError(error.code);
  return data;
}

/** Avertissement de doublon : aucun signalement n'est écrit avant P5.1. */
export async function findSimilarEvents(
  titre: string,
  dateUtc: string,
  ville: string,
): Promise<readonly SimilarEvent[]> {
  const { data, error } = await authServerClient().rpc('find_similar_events', {
    p_titre: titre,
    p_date_event: dateUtc,
    p_lieu: ville,
  });
  if (error) throw eventDataError(error.code);
  return (data ?? []) as readonly SimilarEvent[];
}

/** Fiche du compte courant : le formulaire exige `revendiquee`, comme la RPC. */
export async function ownEventActorFiche(
  userId: string,
): Promise<{ readonly nom: string; readonly revendiquee: boolean } | null> {
  const { data, error } = await authServerClient()
    .from('acteurs_culturels')
    .select('nom, statut_fiche')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return { nom: data.nom, revendiquee: data.statut_fiche === 'revendiquee' };
}
