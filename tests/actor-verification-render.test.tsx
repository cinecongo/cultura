import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { VerifiedBadge } from '@/components/moderation/verified-badge';
import { ActorVerificationSkeleton } from '@/components/moderation/actor-verification-skeleton';
import { locales, t, type Locale } from '@/lib/i18n';

/**
 * P5.2 — rendu serveur du squelette et du sceau (ADR-015 §4, DESIGN.md §8.7/§8.8).
 * Aucun navigateur : les composants serveur sont rendus en HTML statique.
 */
const renderSkeleton = (locale: Locale) =>
  renderToStaticMarkup(<ActorVerificationSkeleton locale={locale} />);

const renderBadge = (locale: Locale, verified: boolean) =>
  renderToStaticMarkup(
    <VerifiedBadge locale={locale} verified={verified} testId="actor-verification-seal" />,
  );

describe('ActorVerificationSkeleton — rendu serveur', () => {
  it('réserve les dimensions de la liste et annonce le chargement', () => {
    const html = renderSkeleton('pt');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('class="sr-only"');
    expect(html).toContain(t('pt', 'actorVerification.loading'));
    expect(html).toContain('h-16');
    expect(html).toContain('md:grid-cols-[380px_1fr]');
    expect(html).not.toContain('spinner');
  });

  it('traduit le chargement dans les trois langues sans chaîne en dur', () => {
    for (const locale of locales) {
      expect(renderSkeleton(locale)).toContain(t(locale, 'actorVerification.loading'));
    }
    expect(renderSkeleton('fr')).not.toContain('A carregar');
    expect(renderSkeleton('en')).not.toContain('Chargement');
  });
});

describe('VerifiedBadge — sceau et libellé', () => {
  it('associe toujours un libellé i18n au sceau ochre, jamais la couleur seule', () => {
    const html = renderBadge('pt', true);
    expect(html).toContain('data-testid="actor-verification-seal"');
    expect(html).toContain('bg-ochre');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain(t('pt', 'actorVerification.badge'));
    expect(html).not.toContain('bg-green');
  });

  it('affiche « non vérifié » par libellé sans sceau quand le badge est absent', () => {
    const html = renderBadge('fr', false);
    expect(html).not.toContain('data-testid="actor-verification-seal"');
    expect(html).not.toContain('bg-ochre');
    expect(html).toContain(t('fr', 'actorVerification.status.notVerified'));
  });

  it('traduit le badge et son absence dans les trois langues', () => {
    for (const locale of locales) {
      expect(renderBadge(locale, true)).toContain(t(locale, 'actorVerification.badge'));
      expect(renderBadge(locale, false)).toContain(
        t(locale, 'actorVerification.status.notVerified'),
      );
    }
    expect(renderBadge('en', true)).not.toContain('Vérifié');
  });
});
