import { describe, expect, it } from 'vitest';

import {
  signalementCreateSchema,
  signalementDataError,
  signalementTraitementDataError,
  signalementTraitementSchema,
  signalementTraitementValidationError,
  signalementValidationError,
} from '@/lib/data/signalement';
import { locales, t, type StringKey } from '@/lib/i18n';
import { pt } from '@/lib/i18n/messages/pt';

const ANNONCE_ID = '99999999-9999-4999-8999-999999999999';
const EVENT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SIGNALEMENT_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function creationFailureKey(body: unknown): string {
  const parsed = signalementCreateSchema.safeParse(body);
  if (parsed.success) throw new Error('Échec de validation attendu');
  return signalementValidationError(parsed.error).key;
}

function traitementFailureKey(body: unknown): string {
  const parsed = signalementTraitementSchema.safeParse(body);
  if (parsed.success) throw new Error('Échec de validation attendu');
  return signalementTraitementValidationError(parsed.error).key;
}

describe('file de signalements P5.3 (ADR-016)', () => {
  it('accepte exactement une cible et normalise le motif', () => {
    const annonce = signalementCreateSchema.parse({
      annonceId: ANNONCE_ID,
      motif: '  Anúncio duplicado.  ',
    });
    expect(annonce).toMatchObject({ annonceId: ANNONCE_ID, motif: 'Anúncio duplicado.' });
    expect(signalementCreateSchema.safeParse({ eventId: EVENT_ID, motif: 'Motif' }).success).toBe(
      true,
    );
  });

  it('refuse l’absence de cible, les deux cibles et les champs dérivés forgés', () => {
    expect(creationFailureKey({ motif: 'Motif' })).toBe('signalement.error.cible');
    expect(creationFailureKey({ annonceId: ANNONCE_ID, eventId: EVENT_ID, motif: 'Motif' })).toBe(
      'signalement.error.cible',
    );
    expect(
      creationFailureKey({
        annonceId: ANNONCE_ID,
        motif: 'Motif',
        userId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      }),
    ).toBe('signalement.error.invalid');
    expect(
      creationFailureKey({
        annonceId: ANNONCE_ID,
        motif: 'Motif',
        statut: 'traitee',
      }),
    ).toBe('signalement.error.invalid');
  });

  it('borne le motif à 1…1000 caractères', () => {
    expect(creationFailureKey({ annonceId: ANNONCE_ID, motif: '   ' })).toBe(
      'signalement.error.invalid',
    );
    expect(creationFailureKey({ annonceId: ANNONCE_ID, motif: 'x'.repeat(1001) })).toBe(
      'signalement.error.invalid',
    );
    expect(traitementFailureKey({ signalementId: SIGNALEMENT_ID, motif: '   ' })).toBe(
      'signalement.error.reason',
    );
  });

  it('impose un identifiant de signalement valide au traitement', () => {
    expect(
      signalementTraitementSchema.safeParse({ signalementId: SIGNALEMENT_ID, motif: 'Traité' })
        .success,
    ).toBe(true);
    expect(traitementFailureKey({ signalementId: 'pas-un-uuid', motif: 'Traité' })).toBe(
      'signalement.error.invalid',
    );
    expect(
      traitementFailureKey({ signalementId: SIGNALEMENT_ID, motif: 'Traité', statut: 'traitee' }),
    ).toBe('signalement.error.reason');
  });

  it('mappe les codes base vers des clés i18n sans détail SQL ni motif', () => {
    expect(signalementDataError('42501').key).toBe('signalement.error.denied');
    expect(signalementDataError('42501').status).toBe(403);
    expect(signalementDataError('23514').key).toBe('signalement.error.invalid');
    expect(signalementDataError('23505').key).toBe('signalement.error.invalid');
    expect(signalementDataError(undefined).key).toBe('signalement.error.creation');
    expect(signalementTraitementDataError('23514').key).toBe('signalement.error.invalid');
    expect(signalementTraitementDataError('42501').status).toBe(403);
    expect(signalementTraitementDataError(undefined).key).toBe('signalement.error.generic');
  });

  it('fournit chaque clé de retour dans les trois langues', () => {
    const keys = [
      'signalement.error.cible',
      'signalement.error.invalid',
      'signalement.error.denied',
      'signalement.error.creation',
      'signalement.error.reason',
      'signalement.error.generic',
      'signalement.success.signale',
      'signalement.success.traite',
      'signalement.cible.indisponible',
    ] as const satisfies readonly StringKey[];

    for (const key of keys) {
      expect(Object.keys(pt)).toContain(key);
      for (const locale of locales) {
        expect(t(locale, key).length).toBeGreaterThan(0);
      }
    }
  });
});
