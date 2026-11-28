import 'server-only';

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { AuthShell } from '@/components/auth/auth-shell';
import { currentProfile } from '@/lib/auth/session';
import { hasOwnActorProfile, listCommunes, listVilles } from '@/lib/data/acteurs';
import { isLocale, t } from '@/lib/i18n';
import { routePath, segmentsFor } from '@/lib/platform';
import { pageMetadata } from '@/lib/seo';

import { ActorProfileForm } from './actor-profile-form';

type PageProps = { params: Promise<{ locale: string }> };

function guardSegment(rawLocale: string, segment: string) {
  if (!isLocale(rawLocale) || segmentsFor(rawLocale).actorCreate !== segment) notFound();
  return rawLocale;
}

/** Métadonnées publiques : aucune lecture de session ici. */
export function actorProfilePageMetadata(segment: string) {
  return async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale) || segmentsFor(locale).actorCreate !== segment) return {};
    return pageMetadata(
      locale,
      { name: 'actorCreate' },
      t(locale, 'meta.actorCreate.title'),
      t(locale, 'meta.actorCreate.description'),
    );
  };
}

/**
 * Écran de création de fiche. La garde de `actorSpace` reste inchangée : cette
 * page est ouverte à tout compte authentifié qui n'a pas encore de fiche, y
 * compris un `membre`. Un compte déjà acteur est renvoyé vers son espace.
 */
export function actorProfilePage(segment: string) {
  return async function Page({ params }: PageProps) {
    const { locale: rawLocale } = await params;
    const locale = guardSegment(rawLocale, segment);
    const profile = await currentProfile();

    if (!profile) redirect(routePath(locale, { name: 'signin' }));
    if (await hasOwnActorProfile(profile.id)) {
      redirect(routePath(locale, { name: 'actorSpace' }));
    }

    let villes: readonly string[] = [];
    let communes: readonly string[] = [];
    let loadError = false;
    try {
      [villes, communes] = await Promise.all([listVilles(), listCommunes()]);
      if (villes.length === 0) loadError = true;
    } catch {
      // Aucun détail technique : état d'erreur simple avec action de relecture.
      loadError = true;
    }

    return (
      <AuthShell
        locale={locale}
        route={{ name: 'actorCreate' }}
        title={t(locale, 'actorProfile.create.title')}
        lead={t(locale, 'actorProfile.create.lead')}
      >
        {loadError ? (
          <section className="mt-8 border-t border-line pt-8">
            <p role="alert" className="type-body text-terracotta-text">
              {t(locale, 'auth.error.generic')}
            </p>
            <Link
              href={routePath(locale, { name: 'actorCreate' })}
              className="text-link mt-4 inline-block"
            >
              {t(locale, 'auth.error.retry')}
            </Link>
          </section>
        ) : (
          <ActorProfileForm locale={locale} villes={villes} communes={communes} />
        )}
      </AuthShell>
    );
  };
}
