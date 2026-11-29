import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SignalementSkeleton } from '@/components/moderation/signalement-skeleton';
import { locales, t, type Locale } from '@/lib/i18n';

/** P5.3 — rendu serveur du squelette de la file (ADR-016 §4, DESIGN.md §9.6). */
const renderSkeleton = (locale: Locale) =>
  renderToStaticMarkup(<SignalementSkeleton locale={locale} />);

describe('SignalementSkeleton — rendu serveur', () => {
  it('réserve les dimensions de la file et annonce le chargement', () => {
    const html = renderSkeleton('pt');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('class="sr-only"');
    expect(html).toContain(t('pt', 'signalement.loading'));
    expect(html).toContain('h-16');
    expect(html).toContain('md:grid-cols-[380px_1fr]');
    expect(html).not.toContain('spinner');
  });

  it('traduit le chargement dans les trois langues sans chaîne en dur', () => {
    for (const locale of locales) {
      expect(renderSkeleton(locale)).toContain(t(locale, 'signalement.loading'));
    }
    expect(renderSkeleton('fr')).not.toContain('A carregar');
    expect(renderSkeleton('en')).not.toContain('Chargement');
  });
});
