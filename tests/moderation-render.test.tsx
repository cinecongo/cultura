import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ModerationSkeleton } from '@/components/moderation/moderation-skeleton';
import { t, type Locale } from '@/lib/i18n';

/**
 * P5.1 — état de chargement réellement rendu (ADR-014 §4, DESIGN.md §8.8).
 * Aucun navigateur : le composant serveur est rendu en HTML statique.
 */
const render = (locale: Locale) => renderToStaticMarkup(<ModerationSkeleton locale={locale} />);

describe('ModerationSkeleton — rendu serveur', () => {
  it('réserve les dimensions de la file et annonce le chargement aux lecteurs d’écran', () => {
    const html = render('pt');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('class="sr-only"');
    expect(html).toContain(t('pt', 'moderation.loading'));
    expect(html).toContain('h-16');
    expect(html).toContain('md:grid-cols-[380px_1fr]');
    expect(html).not.toContain('spinner');
  });

  it('traduit le chargement dans les trois langues sans chaîne en dur', () => {
    for (const locale of ['pt', 'fr', 'en'] as const) {
      const html = render(locale);
      expect(html).toContain(t(locale, 'moderation.loading'));
    }
    expect(render('fr')).not.toContain('A carregar');
    expect(render('en')).not.toContain('Chargement');
  });
});
