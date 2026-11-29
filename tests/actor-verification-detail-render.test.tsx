import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ActorVerificationFacts } from '@/components/moderation/actor-verification-list';
import type { ActorForVerification } from '@/lib/actor-verification/types';
import { formatDateTime, t, type Locale } from '@/lib/i18n';

/** P5.2 — le détail d'une fiche vérifiée doit rendre sans interpolation manquante. */
const VERIFIED_AT = '2026-11-29T12:22:55.206Z';
const verified: ActorForVerification = {
  id: 'b1111111-1111-4111-8111-111111111111',
  nom: 'Acteur vérifié',
  type: 'artiste',
  ville: 'Luanda',
  verified: true,
  verifiedAt: VERIFIED_AT,
  createdAt: '2026-11-28T10:00:00.000Z',
};

const render = (locale: Locale, selected: ActorForVerification) =>
  renderToStaticMarkup(<ActorVerificationFacts locale={locale} selected={selected} />);

describe('ActorVerificationFacts — détail d’une fiche vérifiée', () => {
  it('rend le libellé de date et la date serveur dans les trois langues', () => {
    for (const locale of ['pt', 'fr', 'en'] as const) {
      const html = render(locale, verified);
      expect(html).toContain(t(locale, 'actorVerification.date.label'));
      expect(html).toContain(formatDateTime(locale, new Date(VERIFIED_AT)));
      expect(html).not.toContain('{date}');
      expect(html).toContain('bg-ochre');
    }
  });

  it('masque la date tant que la fiche n’est pas vérifiée', () => {
    const html = render('fr', { ...verified, verified: false, verifiedAt: null });
    expect(html).not.toContain(t('fr', 'actorVerification.date.label'));
    expect(html).not.toContain('bg-ochre');
    expect(html).toContain(t('fr', 'actorVerification.status.notVerified'));
  });
});
