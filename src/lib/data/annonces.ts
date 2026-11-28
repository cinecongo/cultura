import 'server-only';

import { z } from 'zod';

import {
  ANNONCE_FIELD_ERROR_KEYS,
  ANNONCE_LANGUES,
  ANNONCE_MESSAGE_KEYS,
} from '@/lib/annonce/keys';
import { authServerClient } from '@/lib/auth/clients';
import { AuthError } from '@/lib/auth/errors';
import type { Json } from '@/lib/supabase/types';

/**
 * P4.2 : validation par format, puis création par RPC `create_annonce`.
 *
 * `acteur_id`, `statut`, `origine`, `slug`, `published_at`, `id` et `role` ne
 * sont jamais acceptés du client : chaque schéma `.strip()` les écarte et la
 * RPC les dérive côté base (ADR-010 §4). Aucun embed ni iframe : les URL
 * YouTube/Spotify sont seulement validées et stockées comme texte.
 */

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);
const SPOTIFY_HOSTS = new Set(['open.spotify.com']);

function allowedHttpsUrl(value: string, hosts: ReadonlySet<string>): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      hosts.has(url.hostname.toLowerCase()) &&
      url.username === '' &&
      url.password === '' &&
      url.pathname.length > 1
    );
  } catch {
    return false;
  }
}

const youtubeUrl = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((value) => allowedHttpsUrl(value, YOUTUBE_HOSTS), {
    message: 'lienNonAutorise',
  });

const spotifyUrl = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((value) => allowedHttpsUrl(value, SPOTIFY_HOSTS), {
    message: 'lienNonAutorise',
  });

function todayInLuanda(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Luanda',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()))
  .refine((value) => value >= todayInLuanda(), { message: 'datePassee' });

const titre = z.string().trim().min(1).max(200);
const langue = z.enum(ANNONCE_LANGUES);
const contenu = z.string().trim().min(1).max(5000);
const contenuFacultatif = z.string().trim().max(5000).optional();
const categorieId = z.string().uuid();

const actualiteSchema = z
  .object({
    format: z.literal('actualite'),
    titre,
    langue,
    contenu,
    categorie_id: categorieId,
    date: isoDate,
  })
  .strip();

const annonceOfficielleSchema = z
  .object({
    format: z.literal('annonce_officielle'),
    titre,
    langue,
    contenu,
    date: isoDate,
  })
  .strip();

const sortieMusicaleSchema = z
  .object({
    format: z.literal('sortie_musicale'),
    titre,
    langue,
    contenu: contenuFacultatif,
    date_sortie: isoDate,
    youtube_url: youtubeUrl.optional(),
    spotify_url: spotifyUrl.optional(),
  })
  .strip()
  .refine((value) => value.youtube_url !== undefined || value.spotify_url !== undefined, {
    message: 'lienAudioVideo',
  });

const videoSchema = z
  .object({
    format: z.literal('video'),
    titre,
    langue,
    contenu: contenuFacultatif,
    youtube_url: youtubeUrl,
    description_courte: z.string().trim().min(1).max(500),
  })
  .strip();

const filmSchema = z
  .object({
    format: z.literal('film'),
    titre,
    langue,
    contenu: contenuFacultatif,
    realisateur: z.string().trim().min(1).max(120),
    date_sortie: isoDate,
    lieu_projection: z.string().trim().min(1).max(120),
  })
  .strip();

const expositionSchema = z
  .object({
    format: z.literal('exposition'),
    titre,
    langue,
    contenu: contenuFacultatif,
    lieu: z.string().trim().min(1).max(120),
    date_debut: isoDate,
    date_fin: isoDate,
    description: z.string().trim().min(1).max(5000),
  })
  .strip()
  .refine((value) => value.date_fin >= value.date_debut, {
    message: 'datesExpositionOrdre',
  });

export const annonceCreateSchema = z.discriminatedUnion('format', [
  actualiteSchema,
  sortieMusicaleSchema,
  videoSchema,
  filmSchema,
  expositionSchema,
  annonceOfficielleSchema,
]);

export type AnnonceCreateInput = z.infer<typeof annonceCreateSchema>;

/** zod → clé i18n stable : aucun message technique n'atteint le client. */
export function annonceValidationError(result: z.ZodError): AuthError {
  const issue = result.issues[0];
  if (issue) {
    const messageKey =
      typeof issue.message === 'string' ? ANNONCE_MESSAGE_KEYS[issue.message] : undefined;
    if (messageKey) return new AuthError(400, messageKey);
    if (issue.code === 'too_big') return new AuthError(400, 'validation.annonce.tropLong');
    const field = String(issue.path[0] ?? '');
    const fieldKey = ANNONCE_FIELD_ERROR_KEYS[field];
    if (fieldKey) return new AuthError(400, fieldKey);
  }
  return new AuthError(400, 'validation.annonce.champsIncomplets');
}

/** Code PostgREST → AuthError générique, sans détail SQL ni donnée personnelle. */
export function annonceDataError(code: string | undefined): AuthError {
  if (code === '23514') return new AuthError(400, 'validation.annonce.invalidChoice');
  if (code === '23505') return new AuthError(409, 'validation.annonce.invalidChoice');
  return new AuthError(400, 'auth.error.generic');
}

/** Les champs spécifiques au format sont transmis dans `donnees`, jamais en colonne libre. */
function donneesFor(input: AnnonceCreateInput): Json {
  switch (input.format) {
    case 'actualite':
    case 'annonce_officielle':
      return { date: input.date };
    case 'sortie_musicale':
      return { date_sortie: input.date_sortie };
    case 'video':
      return { description_courte: input.description_courte };
    case 'film':
      return {
        realisateur: input.realisateur,
        date_sortie: input.date_sortie,
        lieu_projection: input.lieu_projection,
      };
    case 'exposition':
      return {
        lieu: input.lieu,
        date_debut: input.date_debut,
        date_fin: input.date_fin,
        description: input.description,
      };
  }
}

function urlFor(input: AnnonceCreateInput): {
  youtube_url?: string;
  spotify_url?: string;
} {
  if (input.format === 'video') return { youtube_url: input.youtube_url };
  if (input.format === 'sortie_musicale') {
    return {
      ...(input.youtube_url !== undefined ? { youtube_url: input.youtube_url } : {}),
      ...(input.spotify_url !== undefined ? { spotify_url: input.spotify_url } : {}),
    };
  }
  return {};
}

export async function createAnnonce(body: unknown): Promise<string> {
  const parsed = annonceCreateSchema.safeParse(body);
  if (!parsed.success) throw annonceValidationError(parsed.error);
  const input = parsed.data;
  const { data, error } = await authServerClient().rpc('create_annonce', {
    p_format: input.format,
    p_langue: input.langue,
    p_titre: input.titre,
    // `p_contenu` n'a pas de DEFAULT dans la RPC : l'argument est toujours fourni.
    // Chaîne vide pour les quatre formats où le contenu est facultatif (ADR-010 §4).
    p_contenu: input.contenu ?? '',
    p_donnees: donneesFor(input),
    ...(input.format === 'actualite' ? { p_categorie_id: input.categorie_id } : {}),
    ...urlFor(input),
  });
  if (error) throw annonceDataError(error.code);
  return data;
}

export type AnnonceCategorie = { readonly id: string; readonly nom: string };

/** Nom de la fiche possédée par le compte courant, affiché en lecture seule. */
export async function ownActorFicheNom(userId: string): Promise<string | null> {
  const { data, error } = await authServerClient()
    .from('acteurs_culturels')
    .select('nom')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data.nom;
}

/** Catégories de référence : valeurs de la base, jamais traduites (glossaire). */
export async function listCategories(): Promise<readonly AnnonceCategorie[]> {
  const { data, error } = await authServerClient()
    .from('categories')
    .select('id, nom')
    .order('nom', { ascending: true });
  if (error) throw new AuthError(400, 'auth.error.generic');
  return (data ?? []).map((row) => ({ id: row.id, nom: row.nom }));
}
