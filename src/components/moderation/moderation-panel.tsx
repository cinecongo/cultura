import 'server-only';

import Link from 'next/link';
import { Suspense } from 'react';

import { pendingModeration } from '@/lib/data/moderation';
import { t, type Locale } from '@/lib/i18n';
import { routePath } from '@/lib/platform';

import { ModerationQueue } from './moderation-queue';
import { ModerationSkeleton } from './moderation-skeleton';

/**
 * Contenu de l'espace admin (P5.1). La garde a déjà décidé côté serveur dans
 * `spacePage` : aucun contenu de file n'est rendu pour un visiteur refusé.
 * La lecture est streaming derrière un squelette qui réserve les dimensions
 * (ADR-014 §4) ; l'erreur reste un état simple, sans détail technique ni journal.
 */
export function ModerationPanel({ locale }: { readonly locale: Locale }) {
  // Le marqueur `data-space-content="adminSpace"` est porté une seule fois par
  // la page, autour de la file P5.1 et de la vérification P5.2 (ADR-015 §3).
  return (
    <Suspense fallback={<ModerationSkeleton locale={locale} />}>
      <ModerationQueueData locale={locale} />
    </Suspense>
  );
}

async function ModerationQueueData({ locale }: { readonly locale: Locale }) {
  let queue: Awaited<ReturnType<typeof pendingModeration>> | null = null;
  try {
    queue = await pendingModeration();
  } catch {
    queue = null;
  }

  return queue ? (
    <ModerationQueue locale={locale} annonces={queue.annonces} events={queue.events} />
  ) : (
    <section className="border-t border-line pt-8">
      <p role="alert" className="type-body text-terracotta-text">
        {t(locale, 'moderation.error.load')}
      </p>
      <Link
        href={routePath(locale, { name: 'adminSpace' })}
        className="text-link mt-4 inline-block"
      >
        {t(locale, 'moderation.retry')}
      </Link>
    </section>
  );
}
