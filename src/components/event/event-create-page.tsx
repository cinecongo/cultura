import 'server-only';

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { BenefitsNote } from '@/components/actor/benefits-note';
import { AuthShell } from '@/components/auth/auth-shell';
import { canAccessSpace } from '@/lib/auth/guard';
import { currentProfile } from '@/lib/auth/session';
import { eventReferences, ownEventActorFiche } from '@/lib/data/events';
import { isLocale, t } from '@/lib/i18n';
import { routePath, segmentsFor } from '@/lib/platform';
import { pageMetadata } from '@/lib/seo';

import { EventCreateForm } from './event-create-form';

type PageProps = { params: Promise<{ locale: string }> };

function guardSegment(rawLocale: string, segment: string) {
  if (!isLocale(rawLocale) || segmentsFor(rawLocale).eventCreate !== segment) notFound();
  return rawLocale;
}

/** Métadonnées publiques : aucune lecture de session ici. */
export function eventCreatePageMetadata(segment: string) {
  return async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale) || segmentsFor(locale).eventCreate !== segment) return {};
    return pageMetadata(
      locale,
      { name: 'eventCreate' },
      t(locale, 'meta.eventCreate.title'),
      t(locale, 'meta.eventCreate.description'),
    );
  };
}

/**
 * Écran de création d'événement culturel (P4.3). La fiche doit être
 * `revendiquee`, exactement comme l'exige la RPC : une fiche gérée par l'équipe
 * ne permet pas de créer d'événement (ADR-011 §4).
 */
export function eventCreatePage(segment: string) {
  return async function Page({ params }: PageProps) {
    const { locale: rawLocale } = await params;
    const locale = guardSegment(rawLocale, segment);
    const profile = await currentProfile();

    if (!profile) redirect(routePath(locale, { name: 'signin' }));
    if (!canAccessSpace(profile.role, 'actorSpace')) {
      redirect(routePath(locale, { name: 'actorCreate' }));
    }

    let references: Awaited<ReturnType<typeof eventReferences>> | null = null;
    let fiche: Awaited<ReturnType<typeof ownEventActorFiche>> = null;
    let loadError = false;
    try {
      fiche = await ownEventActorFiche(profile.id);
    } catch {
      loadError = true;
    }
    // Hors du `try` : `redirect()` lève une exception Next attendue, qui ne
    // doit jamais être confondue avec une panne de lecture.
    if (!loadError && !fiche?.revendiquee) redirect(routePath(locale, { name: 'actorCreate' }));
    const acteurNom = fiche?.nom ?? null;

    if (!loadError) {
      try {
        references = await eventReferences();
        if (references.villes.length === 0 || references.communes.length === 0) loadError = true;
      } catch {
        // Aucun détail technique : état d'erreur simple avec action de relecture.
        loadError = true;
      }
    }

    return (
      <AuthShell
        locale={locale}
        route={{ name: 'eventCreate' }}
        title={t(locale, 'eventCreate.create.title')}
        lead={t(locale, 'eventCreate.create.lead')}
      >
        <BenefitsNote locale={locale} variant="publication" withRule={false} />
        {loadError || !acteurNom || !references ? (
          <section className="mt-8 border-t border-line pt-8">
            <p role="alert" className="type-body text-terracotta-text">
              {t(locale, 'auth.error.generic')}
            </p>
            <Link
              href={routePath(locale, { name: 'eventCreate' })}
              className="text-link mt-4 inline-block"
            >
              {t(locale, 'auth.error.retry')}
            </Link>
          </section>
        ) : (
          <EventCreateForm
            locale={locale}
            villes={references.villes}
            communes={references.communes}
            categories={references.categories}
            acteurNom={acteurNom}
          />
        )}
      </AuthShell>
    );
  };
}
