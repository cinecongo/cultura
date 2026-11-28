import type { PluralKey, StringKey } from '@/lib/i18n';

/** Six formats P4.2 (Q6/T2) : `evenement` appartient à `events` en P4.3. */
export const ANNONCE_FORMATS = [
  'actualite',
  'sortie_musicale',
  'video',
  'film',
  'exposition',
  'annonce_officielle',
] as const;
export type AnnonceFormat = (typeof ANNONCE_FORMATS)[number];

export const ANNONCE_LANGUES = ['pt', 'fr', 'en'] as const;
export type AnnonceLangue = (typeof ANNONCE_LANGUES)[number];

/** Table explicite : aucune clé i18n composée à partir de la valeur du format. */
export const ANNONCE_FORMAT_KEYS: Readonly<Record<AnnonceFormat, StringKey>> = {
  actualite: 'annonceCreate.format.actualite',
  sortie_musicale: 'annonceCreate.format.sortie_musicale',
  video: 'annonceCreate.format.video',
  film: 'annonceCreate.format.film',
  exposition: 'annonceCreate.format.exposition',
  annonce_officielle: 'annonceCreate.format.annonce_officielle',
};

/** Champs du formulaire → clé d'erreur stable renvoyée par l'API. */
export const ANNONCE_FIELD_ERROR_KEYS: Readonly<Partial<Record<string, StringKey>>> = {
  format: 'validation.annonce.format',
  langue: 'validation.annonce.langue',
  titre: 'validation.annonce.titre',
  contenu: 'validation.annonce.contenu',
  categorie_id: 'validation.annonce.categorie',
  date: 'validation.annonce.date',
  acteur: 'validation.annonce.acteur',
  date_sortie: 'validation.annonce.dateSortie',
  youtube_url: 'validation.annonce.youtubeUrl',
  spotify_url: 'validation.annonce.lienAudioVideo',
  description_courte: 'validation.annonce.descriptionCourte',
  realisateur: 'validation.annonce.realisateur',
  lieu_projection: 'validation.annonce.lieuProjection',
  lieu: 'validation.annonce.lieu',
  date_debut: 'validation.annonce.datesExposition',
  date_fin: 'validation.annonce.datesExposition',
  description: 'validation.annonce.description',
};

/** Messages internes de la validation zod → clés i18n ; jamais de texte brut. */
export const ANNONCE_MESSAGE_KEYS: Readonly<Record<string, StringKey>> = {
  formatInvalide: 'validation.annonce.formatInvalide',
  langueInvalide: 'validation.annonce.langueInvalide',
  champsIncomplets: 'validation.annonce.champsIncomplets',
  datePassee: 'validation.annonce.datePassee',
  datesExpositionOrdre: 'validation.annonce.datesExpositionOrdre',
  lienNonAutorise: 'validation.annonce.lienNonAutorise',
  lienAudioVideo: 'validation.annonce.lienAudioVideo',
  tropLong: 'validation.annonce.tropLong',
  invalidChoice: 'validation.annonce.invalidChoice',
};

/** Seules ces clés sont acceptées dans une réponse d'API. */
export const ANNONCE_FEEDBACK_KEYS: readonly (StringKey | PluralKey)[] = [
  'auth.error.generic',
  'auth.error.tooManyRequests',
  'validation.annonce.format',
  'validation.annonce.langue',
  'validation.annonce.titre',
  'validation.annonce.contenu',
  'validation.annonce.categorie',
  'validation.annonce.date',
  'validation.annonce.datePassee',
  'validation.annonce.acteur',
  'validation.annonce.dateSortie',
  'validation.annonce.lienAudioVideo',
  'validation.annonce.youtubeUrl',
  'validation.annonce.descriptionCourte',
  'validation.annonce.realisateur',
  'validation.annonce.lieuProjection',
  'validation.annonce.lieu',
  'validation.annonce.datesExposition',
  'validation.annonce.datesExpositionOrdre',
  'validation.annonce.description',
  'validation.annonce.champsIncomplets',
  'validation.annonce.formatInvalide',
  'validation.annonce.langueInvalide',
  'validation.annonce.lienNonAutorise',
  'validation.annonce.tropLong',
  'validation.annonce.invalidChoice',
];
