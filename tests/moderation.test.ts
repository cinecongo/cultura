import { describe, expect, it } from 'vitest';

import {
  moderationDataError,
  moderationDecisionSchema,
  moderationValidationError,
} from '@/lib/data/moderation';
import { locales, t, type StringKey } from '@/lib/i18n';
import { pt } from '@/lib/i18n/messages/pt';

const CONTENT_ID = '88888888-8888-8888-8888-888888888888';

function failureKey(body: unknown): string {
  const parsed = moderationDecisionSchema.safeParse(body);
  if (parsed.success) throw new Error('Échec de validation attendu');
  return moderationValidationError(parsed.error).key;
}

describe('décision de modération (P5.1, ADR-014)', () => {
  it('accepte une validation sans motif et un refus avec motif', () => {
    expect(
      moderationDecisionSchema.safeParse({
        contentType: 'annonce',
        contentId: CONTENT_ID,
        action: 'valide',
      }).success,
    ).toBe(true);
    expect(
      moderationDecisionSchema.safeParse({
        contentType: 'event',
        contentId: CONTENT_ID,
        action: 'rejete',
        motif: '  Contenu non conforme aux règles éditoriales.  ',
      }).success,
    ).toBe(true);
  });

  it('normalise le motif et refuse un motif vide au rejet', () => {
    const parsed = moderationDecisionSchema.parse({
      contentType: 'annonce',
      contentId: CONTENT_ID,
      action: 'rejete',
      motif: '  Motif valide  ',
    });
    expect(parsed.motif).toBe('Motif valide');
    expect(failureKey({ contentType: 'annonce', contentId: CONTENT_ID, action: 'rejete' })).toBe(
      'moderation.error.reason',
    );
    expect(
      failureKey({
        contentType: 'annonce',
        contentId: CONTENT_ID,
        action: 'rejete',
        motif: '   ',
      }),
    ).toBe('moderation.error.reason');
  });

  it('refuse un motif à la validation et tout champ dérivé forgé', () => {
    expect(
      failureKey({
        contentType: 'annonce',
        contentId: CONTENT_ID,
        action: 'valide',
        motif: 'note interne',
      }),
    ).toBe('moderation.error.motifInterdit');
    expect(
      failureKey({
        contentType: 'annonce',
        contentId: CONTENT_ID,
        action: 'valide',
        statut: 'valide',
      }),
    ).toBe('moderation.error.invalid');
    expect(
      failureKey({
        contentType: 'annonce',
        contentId: CONTENT_ID,
        action: 'valide',
        admin_id: '11111111-1111-1111-1111-111111111111',
      }),
    ).toBe('moderation.error.invalid');
  });

  it('refuse un identifiant invalide et un motif trop long', () => {
    expect(failureKey({ contentType: 'event', contentId: 'pas-un-uuid', action: 'valide' })).toBe(
      'moderation.error.invalid',
    );
    expect(
      failureKey({
        contentType: 'annonce',
        contentId: CONTENT_ID,
        action: 'rejete',
        motif: 'x'.repeat(1001),
      }),
    ).toBe('moderation.error.invalid');
  });

  it('mappe les codes base vers des clés i18n sans détail SQL', () => {
    expect(moderationDataError('42501').key).toBe('moderation.error.denied');
    expect(moderationDataError('42501').status).toBe(403);
    expect(moderationDataError('23514').key).toBe('moderation.error.invalid');
    expect(moderationDataError('22023').key).toBe('moderation.error.invalid');
    expect(moderationDataError(undefined).key).toBe('moderation.error.generic');
  });

  it('fournit chaque clé de retour dans les trois langues', () => {
    const keys = [
      'moderation.error.reason',
      'moderation.error.motifInterdit',
      'moderation.error.invalid',
      'moderation.error.denied',
      'moderation.error.generic',
      'moderation.success.valide',
      'moderation.success.rejete',
    ] as const satisfies readonly StringKey[];

    for (const key of keys) {
      expect(Object.keys(pt)).toContain(key);
      for (const locale of locales) {
        expect(t(locale, key).length).toBeGreaterThan(0);
      }
    }
  });
});
