import type { PluralKey, StringKey } from '@/lib/i18n';

/** Valeurs autorisées par la contrainte SQL `acteurs_culturels.type`. */
export const ACTOR_TYPES = ['artiste', 'promoteur', 'salle', 'festival', 'organisation'] as const;
export type ActorType = (typeof ACTOR_TYPES)[number];

/**
 * Clés i18n partagées entre la couche données (serveur) et le formulaire
 * (navigateur). Aucune clé n'est construite dynamiquement (ADR-002 §1).
 */
export const ACTOR_FIELD_ERROR_KEYS: Readonly<Partial<Record<string, StringKey>>> = {
  nom: 'validation.actorProfile.nom',
  type: 'validation.actorProfile.type',
  ville: 'validation.actorProfile.ville',
  commune: 'validation.actorProfile.commune',
  bio: 'validation.actorProfile.bio',
  genre: 'validation.actorProfile.genre',
  photo: 'validation.actorProfile.photo',
  telephone: 'validation.actorProfile.telephone',
  email_contact: 'validation.actorProfile.email',
  liens: 'validation.actorProfile.liens',
};

/** Seules ces clés sont acceptées dans une réponse d'API, jamais un texte brut. */
export const ACTOR_FEEDBACK_KEYS: readonly (StringKey | PluralKey)[] = [
  'auth.error.generic',
  'auth.error.tooManyRequests',
  'validation.actorProfile.nom',
  'validation.actorProfile.type',
  'validation.actorProfile.ville',
  'validation.actorProfile.commune',
  'validation.actorProfile.bio',
  'validation.actorProfile.genre',
  'validation.actorProfile.photo',
  'validation.actorProfile.telephone',
  'validation.actorProfile.email',
  'validation.actorProfile.liens',
  'validation.actorProfile.alreadyExists',
  'validation.actorProfile.invalidChoice',
];
