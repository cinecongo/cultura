import 'server-only';

import { Suspense } from 'react';

import { VerifiedBadge } from '@/components/moderation/verified-badge';
import { currentProfile } from '@/lib/auth/session';
import { ownVerification } from '@/lib/data/actor-verification';
import { formatDateTime, t, type Locale } from '@/lib/i18n';
import type { OwnVerification } from '@/lib/actor-verification/types';

/**
 * État du badge dans l'espace acteur (ADR-015 §3).
 *
 * L'acteur voit uniquement sa propre fiche : aucune donnée d'un autre acteur
 * n'est lue ici. Le marqueur `data-space-content="actorSpace"` remplace celui
 * que `spacePage` rendait quand la page n'avait pas de contenu autorisé.
 */
export function OwnVerificationPanel({ locale }: { readonly locale: Locale }) {
  return (
    <div data-space-content="actorSpace" className="mt-8">
      <section aria-labelledby="own-verification-title" className="border-t border-line pt-8">
        <h2 id="own-verification-title" className="type-h2 text-ink">
          {t(locale, 'actorVerification.own.title')}
        </h2>
        <Suspense
          fallback={
            <div aria-busy="true" aria-live="polite" className="mt-4">
              <span className="sr-only">{t(locale, 'actorVerification.loading')}</span>
              <div className="h-4 w-40 bg-sand" aria-hidden="true" />
              <div className="mt-2 h-4 w-28 bg-sand" aria-hidden="true" />
              <div className="mt-2 h-4 w-48 bg-sand" aria-hidden="true" />
            </div>
          }
        >
          <OwnVerificationData locale={locale} />
        </Suspense>
      </section>
    </div>
  );
}

async function OwnVerificationData({ locale }: { readonly locale: Locale }) {
  const profile = await currentProfile();
  if (!profile) return <OwnError locale={locale} />;

  // La lecture est la seule opération susceptible d'échouer : le rendu reste
  // hors du `try/catch` (règle react-hooks/error-boundaries).
  let own: OwnVerification | null | undefined;
  try {
    own = await ownVerification(profile.id);
  } catch {
    own = undefined;
  }

  if (own === undefined) return <OwnError locale={locale} />;
  if (own === null) {
    return <p className="type-body mt-4 text-stone">{t(locale, 'actorVerification.own.none')}</p>;
  }

  const date = own.verifiedAt ? new Date(own.verifiedAt) : null;
  return (
    <div className="mt-4">
      <p className="type-body text-ink">{own.nom}</p>
      <VerifiedBadge
        locale={locale}
        verified={own.verified}
        testId="actor-verification-own-seal"
        unverifiedKey="actorVerification.own.unverified"
      />
      {own.verified && date && !Number.isNaN(date.getTime()) ? (
        <p className="type-meta mt-2 text-stone">
          {t(locale, 'actorVerification.own.date', { date: formatDateTime(locale, date) })}
        </p>
      ) : null}
    </div>
  );
}

function OwnError({ locale }: { readonly locale: Locale }) {
  return (
    <p role="alert" className="type-body mt-4 text-terracotta-text">
      {t(locale, 'actorVerification.error.own')}
    </p>
  );
}
