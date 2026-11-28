import { ANNONCE_FEEDBACK_KEYS, ANNONCE_FIELD_ERROR_KEYS } from '@/lib/annonce/keys';
import { t, tp, type Locale, type PluralKey, type StringKey } from '@/lib/i18n';

export type AnnonceFeedback = { readonly key: StringKey | PluralKey; readonly count?: number };

/** Seules les clés déclarées sont acceptées : jamais un texte brut du serveur. */
export function annonceFeedbackFrom(payload: unknown): AnnonceFeedback {
  const raw =
    typeof payload === 'object' && payload !== null && 'errorKey' in payload
      ? (payload as { errorKey: unknown }).errorKey
      : null;
  const key = ANNONCE_FEEDBACK_KEYS.find((candidate) => candidate === raw);
  if (!key) return { key: 'auth.error.generic' };
  if (key === 'auth.error.tooManyRequests') {
    const count =
      typeof payload === 'object' && payload !== null && 'count' in payload
        ? (payload as { count: unknown }).count
        : null;
    return { key, count: typeof count === 'number' ? count : 3600 };
  }
  return { key };
}

/** `auth.error.tooManyRequests` est pluriel : le délai est passé en paramètre. */
export function annonceFeedbackText(locale: Locale, feedback: AnnonceFeedback): string {
  return feedback.key === 'auth.error.tooManyRequests'
    ? tp(locale, feedback.key as PluralKey, feedback.count ?? 3600)
    : t(locale, feedback.key as StringKey);
}

/** Champ du formulaire auquel rattacher l'erreur, ou null pour une erreur globale. */
export function annonceFieldFor(key: StringKey | PluralKey): string | null {
  for (const [field, fieldKey] of Object.entries(ANNONCE_FIELD_ERROR_KEYS)) {
    if (fieldKey === key) return field;
  }
  return null;
}
