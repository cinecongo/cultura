import 'server-only';

import Link from 'next/link';
import { Suspense } from 'react';

import { openSignalements } from '@/lib/data/signalement';
import { t, type Locale } from '@/lib/i18n';
import { routePath } from '@/lib/platform';

import { SignalementList } from './signalement-list';
import { SignalementSkeleton } from './signalement-skeleton';

/**
 * Section « signalements » de l'espace admin existant (ADR-016 §4).
 *
 * La garde a déjà décidé côté serveur dans `spacePage`. Le marqueur
 * `data-space-content="adminSpace"` reste porté une seule fois par la page.
 * Aucun UID de signalleur, aucun email et aucun motif technique ne sont rendus.
 */
export function SignalementPanel({ locale }: { readonly locale: Locale }) {
  return (
    <section
      aria-labelledby="signalement-section-title"
      data-testid="signalement-panel"
      className="mt-12 border-t border-line pt-8"
    >
      <h2 id="signalement-section-title" className="type-h2 text-ink">
        {t(locale, 'signalement.title')}
      </h2>
      <Suspense fallback={<SignalementSkeleton locale={locale} />}>
        <SignalementData locale={locale} />
      </Suspense>
    </section>
  );
}

async function SignalementData({ locale }: { readonly locale: Locale }) {
  let data: Awaited<ReturnType<typeof openSignalements>> | null = null;
  try {
    data = await openSignalements();
  } catch {
    data = null;
  }

  return data ? (
    <SignalementList locale={locale} signalements={data.signalements} />
  ) : (
    <div className="border-t border-line pt-8">
      <p role="alert" className="type-body text-terracotta-text">
        {t(locale, 'signalement.error.load')}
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
