import { t, tp, type Locale, type PluralKey, type StringKey } from '@/lib/i18n';

/**
 * P4.5 — traduction des réponses d'erreur de l'upload (ADR-013 §7).
 * Seules les clés déclarées sont acceptées : aucun texte brut du serveur
 * n'atteint le navigateur.
 */

export type MediaFeedback = { readonly key: StringKey | PluralKey; readonly count?: number };

export const MEDIA_FEEDBACK_KEYS: readonly (StringKey | PluralKey)[] = [
  'mediaUpload.error.invalidType',
  'mediaUpload.error.tooLarge',
  'mediaUpload.error.malformed',
  'mediaUpload.error.generic',
  'mediaUpload.error.tooManyRequests',
  'auth.error.generic',
  'auth.error.offline',
  'auth.error.retry',
];

export function mediaFeedbackFrom(payload: unknown): MediaFeedback {
  const raw =
    typeof payload === 'object' && payload !== null && 'errorKey' in payload
      ? (payload as { errorKey: unknown }).errorKey
      : null;
  const key = MEDIA_FEEDBACK_KEYS.find((candidate) => candidate === raw);
  if (!key) return { key: 'auth.error.generic' };
  if (key === 'mediaUpload.error.tooManyRequests' || key === 'auth.error.tooManyRequests') {
    const count =
      typeof payload === 'object' && payload !== null && 'count' in payload
        ? (payload as { count: unknown }).count
        : null;
    return { key, count: typeof count === 'number' ? count : 3600 };
  }
  return { key };
}

export function mediaFeedbackText(locale: Locale, feedback: MediaFeedback): string {
  return feedback.key === 'mediaUpload.error.tooManyRequests' ||
    feedback.key === 'auth.error.tooManyRequests'
    ? tp(locale, feedback.key as PluralKey, feedback.count ?? 3600)
    : t(locale, feedback.key as StringKey);
}
