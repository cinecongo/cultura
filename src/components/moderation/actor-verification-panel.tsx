import 'server-only';

import Link from 'next/link';
import { Suspense } from 'react';

import { actorsForVerification } from '@/lib/data/actor-verification';
import { t, type Locale } from '@/lib/i18n';
import { routePath } from '@/lib/platform';

import { ActorVerificationList } from './actor-verification-list';
import { ActorVerificationSkeleton } from './actor-verification-skeleton';

/**
 * Section « vérification des acteurs » de l'espace admin existant (ADR-015).
 *
 * La garde a déjà décidé côté serveur dans `spacePage` : aucune donnée n'est
 * rendue pour un visiteur refusé. Le marqueur `data-space-content="adminSpace"`
 * est porté une seule fois par la page, autour de la file P5.1 et de cette
 * section. Lecture en streaming derrière un squelette ; l'erreur reste un état
 * simple, sans détail technique.
 */
export function ActorVerificationPanel({ locale }: { readonly locale: Locale }) {
  return (
    <section
      aria-labelledby="actor-verification-section-title"
      className="mt-12 border-t border-line pt-8"
    >
      <h2 id="actor-verification-section-title" className="type-h2 text-ink">
        {t(locale, 'actorVerification.title')}
      </h2>
      <Suspense fallback={<ActorVerificationSkeleton locale={locale} />}>
        <ActorVerificationData locale={locale} />
      </Suspense>
    </section>
  );
}

async function ActorVerificationData({ locale }: { readonly locale: Locale }) {
  let data: Awaited<ReturnType<typeof actorsForVerification>> | null = null;
  try {
    data = await actorsForVerification();
  } catch {
    data = null;
  }

  return data ? (
    <ActorVerificationList locale={locale} acteurs={data.acteurs} />
  ) : (
    <div className="border-t border-line pt-8">
      <p role="alert" className="type-body text-terracotta-text">
        {t(locale, 'actorVerification.error.load')}
      </p>
      <Link
        href={routePath(locale, { name: 'adminSpace' })}
        className="text-link mt-4 inline-block"
      >
        {t(locale, 'moderation.retry')}
      </Link>
    </div>
  );
}
