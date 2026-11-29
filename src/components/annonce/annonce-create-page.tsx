import 'server-only';

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { BenefitsNote } from '@/components/actor/benefits-note';
import { AuthShell } from '@/components/auth/auth-shell';
import { canAccessSpace } from '@/lib/auth/guard';
import { currentProfile } from '@/lib/auth/session';
import { hasOwnActorProfile } from '@/lib/data/acteurs';
import { listCategories, ownActorFicheNom } from '@/lib/data/annonces';
import { isLocale, t } from '@/lib/i18n';
import { routePath, segmentsFor } from '@/lib/platform';
import { pageMetadata } from '@/lib/seo';

import { AnnonceCreateForm } from './annonce-create-form';

type PageProps = { params: Promise<{ locale: string }> };

function guardSegment(rawLocale: string, segment: string) {
  if (!isLocale(rawLocale) || segmentsFor(rawLocale).annonceCreate !== segment) notFound();
  return rawLocale;
}

/** Métadonnées publiques : aucune lecture de session ici. */
export function annonceCreatePageMetadata(segment: string) {
  return async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { locale } = await params;
    if (!isLocale(locale) || segmentsFor(locale).annonceCreate !== segment) return {};
    return pageMetadata(
      locale,
      { name: 'annonceCreate' },
      t(locale, 'meta.annonceCreate.title'),
      t(locale, 'meta.annonceCreate.description'),
    );
  };
}

/**
 * Écran de création d'annonce culturelle (P4.2). La garde `actorSpace` est
 * exigée en plus de la possession d'une fiche : un `membre` est renvoyé vers
 * la création de fiche, exactement comme sur l'API.
 */
export function annonceCreatePage(segment: string) {
  return async function Page({ params }: PageProps) {
    const { locale: rawLocale } = await params;
    const locale = guardSegment(rawLocale, segment);
    const profile = await currentProfile();

    if (!profile) redirect(routePath(locale, { name: 'signin' }));
    if (!canAccessSpace(profile.role, 'actorSpace') || !(await hasOwnActorProfile(profile.id))) {
      redirect(routePath(locale, { name: 'actorCreate' }));
    }

    let categories: readonly { readonly id: string; readonly nom: string }[] = [];
    let acteurNom: string | null = null;
    let loadError = false;
    try {
      [categories, acteurNom] = await Promise.all([listCategories(), ownActorFicheNom(profile.id)]);
      if (categories.length === 0 || !acteurNom) loadError = true;
    } catch {
      // Aucun détail technique : état d'erreur simple avec action de relecture.
      loadError = true;
    }

    return (
      <AuthShell
        locale={locale}
        route={{ name: 'annonceCreate' }}
        title={t(locale, 'annonceCreate.create.title')}
        lead={t(locale, 'annonceCreate.create.lead')}
      >
        <BenefitsNote locale={locale} variant="publication" withRule={false} />
        {loadError || !acteurNom ? (
          <section className="mt-8 border-t border-line pt-8">
            <p role="alert" className="type-body text-terracotta-text">
              {t(locale, 'auth.error.generic')}
            </p>
            <Link
              href={routePath(locale, { name: 'annonceCreate' })}
              className="text-link mt-4 inline-block"
            >
              {t(locale, 'auth.error.retry')}
            </Link>
          </section>
        ) : (
          <AnnonceCreateForm locale={locale} categories={categories} acteurNom={acteurNom} />
        )}
      </AuthShell>
    );
  };
}
