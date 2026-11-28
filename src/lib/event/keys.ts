import type { PluralKey, StringKey } from '@/lib/i18n';

/** Langues du contenu P4.3 : mêmes valeurs que P4.1/P4.2, jamais traduites. */
export const EVENT_LANGUES = ['pt', 'fr', 'en'] as const;
export type EventLangue = (typeof EVENT_LANGUES)[number];

export const LANGUAGE_KEYS: Readonly<Record<EventLangue, StringKey>> = {
  pt: 'language.pt',
  fr: 'language.fr',
  en: 'language.en',
};

/** Champs du formulaire → clé d'erreur stable renvoyée par l'API. */
export const EVENT_FIELD_ERROR_KEYS: Readonly<Partial<Record<string, StringKey>>> = {
  titre: 'validation.event.titre',
  description: 'validation.event.description',
  date: 'validation.event.date',
  heure: 'validation.event.heure',
  date_fin: 'validation.event.dateFin',
  heure_fin: 'validation.event.heure',
  ville: 'validation.event.ville',
  commune: 'validation.event.commune',
  quartier: 'validation.event.quartier',
  lieu: 'validation.event.lieu',
  categorie_id: 'validation.event.categorie',
  prix_kz: 'validation.event.prix',
  prix: 'validation.event.prix',
  contact: 'validation.event.contact',
  langue: 'validation.event.langue',
  acteur: 'validation.event.acteur',
};

/** Messages internes de la validation zod → clés i18n ; jamais de texte brut. */
export const EVENT_MESSAGE_KEYS: Readonly<Record<string, StringKey>> = {
  dateInvalide: 'validation.event.date',
  heureInvalide: 'validation.event.heure',
  datesOrdre: 'validation.event.dateFin',
  dateFinIncomplete: 'validation.event.dateFin',
  villeReference: 'validation.event.ville',
  communeReference: 'validation.event.commune',
  categorieReference: 'validation.event.categorie',
  quartierVide: 'validation.event.quartier',
  prixIncoherent: 'validation.event.prix',
  tropLong: 'validation.event.tropLong',
  invalidChoice: 'validation.event.invalidChoice',
};

/** Seules ces clés sont acceptées dans une réponse d'erreur d'API. */
export const EVENT_FEEDBACK_KEYS: readonly (StringKey | PluralKey)[] = [
  'auth.error.generic',
  'auth.error.tooManyRequests',
  'validation.event.titre',
  'validation.event.description',
  'validation.event.date',
  'validation.event.heure',
  'validation.event.dateFin',
  'validation.event.ville',
  'validation.event.commune',
  'validation.event.quartier',
  'validation.event.lieu',
  'validation.event.categorie',
  'validation.event.prix',
  'validation.event.contact',
  'validation.event.langue',
  'validation.event.acteur',
  'validation.event.champsIncomplets',
  'validation.event.tropLong',
  'validation.event.invalidChoice',
];
