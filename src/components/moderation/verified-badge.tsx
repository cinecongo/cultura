import { t, type Locale } from '@/lib/i18n';

/**
 * Sceau « vérifié » (ADR-015 §4, DESIGN.md §8.7 et §9.5).
 *
 * Le libellé porte l'information : le sceau `ochre` 16 px n'est jamais le seul
 * signal, et aucune couleur verte n'est utilisée pour un badge attribué.
 */
export function VerifiedBadge({
  locale,
  verified,
  testId,
  unverifiedKey = 'actorVerification.status.notVerified',
}: {
  readonly locale: Locale;
  readonly verified: boolean;
  readonly testId?: string;
  readonly unverifiedKey?:
    'actorVerification.status.notVerified' | 'actorVerification.own.unverified';
}) {
  return (
    <span className="type-meta inline-flex items-center gap-2 text-ink">
      {verified ? (
        <span
          data-testid={testId}
          aria-hidden="true"
          className="inline-block h-4 w-4 rounded-full bg-ochre"
        />
      ) : null}
      {t(locale, verified ? 'actorVerification.badge' : unverifiedKey)}
    </span>
  );
}
