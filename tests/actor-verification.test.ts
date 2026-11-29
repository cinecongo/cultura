import { describe, expect, it } from 'vitest';

import {
  actorVerificationDataError,
  actorVerificationSchema,
  actorVerificationValidationError,
} from '@/lib/data/actor-verification';
import { locales, t, type StringKey } from '@/lib/i18n';
import { pt } from '@/lib/i18n/messages/pt';

const ACTOR_ID = '99999999-9999-4999-8999-999999999999';

function failureKey(body: unknown): string {
  const parsed = actorVerificationSchema.safeParse(body);
  if (parsed.success) throw new Error('Échec de validation attendu');
  return actorVerificationValidationError(parsed.error).key;
}

describe('vérification d’un acteur culturel (P5.2, ADR-015)', () => {
  it('accepte une pose sans motif et un retrait avec motif', () => {
    expect(actorVerificationSchema.safeParse({ actorId: ACTOR_ID, verified: true }).success).toBe(
      true,
    );
    expect(
      actorVerificationSchema.safeParse({
        actorId: ACTOR_ID,
        verified: false,
        motif: '  Fiche revendiquée à tort.  ',
      }).success,
    ).toBe(true);
  });

  it('normalise le motif et impose un motif au retrait seulement', () => {
    const parsed = actorVerificationSchema.parse({
      actorId: ACTOR_ID,
      verified: false,
      motif: '  Motif valide  ',
    });
    expect(parsed.motif).toBe('Motif valide');
    expect(failureKey({ actorId: ACTOR_ID, verified: false })).toBe(
      'actorVerification.error.reason',
    );
    expect(failureKey({ actorId: ACTOR_ID, verified: false, motif: '   ' })).toBe(
      'actorVerification.error.reason',
    );
    expect(failureKey({ actorId: ACTOR_ID, verified: true, motif: 'note interne' })).toBe(
      'actorVerification.error.motifInterdit',
    );
  });

  it('rejette les champs dérivés forgés, un UUID invalide et un motif trop long', () => {
    expect(
      failureKey({
        actorId: ACTOR_ID,
        verified: false,
        motif: 'Motif',
        adminId: '11111111-1111-1111-1111-111111111111',
      }),
    ).toBe('actorVerification.error.invalid');
    expect(
      failureKey({
        actorId: ACTOR_ID,
        verified: false,
        motif: 'Motif',
        verifiedAt: new Date().toISOString(),
      }),
    ).toBe('actorVerification.error.invalid');
    expect(failureKey({ actorId: 'pas-un-uuid', verified: true })).toBe(
      'actorVerification.error.invalid',
    );
    expect(failureKey({ actorId: ACTOR_ID, verified: false, motif: 'x'.repeat(1001) })).toBe(
      'actorVerification.error.invalid',
    );
  });

  it('mappe les codes base vers des clés i18n sans détail SQL ni motif', () => {
    expect(actorVerificationDataError('42501').key).toBe('actorVerification.error.denied');
    expect(actorVerificationDataError('42501').status).toBe(403);
    expect(actorVerificationDataError('23514').key).toBe('actorVerification.error.invalid');
    expect(actorVerificationDataError('22023').key).toBe('actorVerification.error.invalid');
    expect(actorVerificationDataError(undefined).key).toBe('actorVerification.error.generic');
  });

  it('fournit chaque clé de retour dans les trois langues', () => {
    const keys = [
      'actorVerification.error.reason',
      'actorVerification.error.motifInterdit',
      'actorVerification.error.invalid',
      'actorVerification.error.denied',
      'actorVerification.error.generic',
      'actorVerification.success.verify',
      'actorVerification.success.revoke',
    ] as const satisfies readonly StringKey[];

    for (const key of keys) {
      expect(Object.keys(pt)).toContain(key);
      for (const locale of locales) {
        expect(t(locale, key).length).toBeGreaterThan(0);
      }
    }
  });
});
