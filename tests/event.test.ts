import { describe, expect, it } from 'vitest';

import { eventFeedbackFrom, eventFeedbackText, eventFieldFor } from '@/lib/event/feedback';
import { EVENT_FEEDBACK_KEYS } from '@/lib/event/keys';
import {
  eventCreateSchema,
  eventDataError,
  eventUtcIso,
  eventValidationError,
  type EventReferences,
} from '@/lib/data/events';
import { locales, t } from '@/lib/i18n';

const CATEGORIE = '10000000-0000-4000-8000-000000000001';
const REFS: EventReferences = {
  villes: ['Luanda', 'Benguela'],
  communes: ['Belas', 'Benguela'],
  categories: [{ id: CATEGORIE, nom: 'Jazz' }],
};

const VALID = {
  titre: 'Noite de jazz',
  description: 'Uma noite de jazz em Luanda.',
  date: '2026-12-15',
  heure: '19:00',
  ville: 'Luanda',
  commune: 'Belas',
  quartier: 'Alvalade',
  lieu: 'Casa da Cultura',
  categorie_id: CATEGORIE,
  gratuit: false,
  prix_kz: 1500,
  prix: 'estudantes',
  contact: '+244923000000',
  langue: 'pt',
} as const;

function errorKey(input: Record<string, unknown>): string {
  const parsed = eventCreateSchema(REFS).safeParse(input);
  if (parsed.success) throw new Error('Échec de validation attendu');
  return eventValidationError(parsed.error).key;
}

describe('conversion des dates P4.3', () => {
  it('convertit Luanda (UTC+1) en UTC sans dépendre du fuseau serveur', () => {
    expect(eventUtcIso('2026-12-15', '19:00')).toBe('2026-12-15T18:00:00.000Z');
    expect(eventUtcIso('2026-01-02', '00:30')).toBe('2026-01-01T23:30:00.000Z');
  });

  it('rejette une date ou une heure impossible', () => {
    expect(() => eventUtcIso('2026-13-99', '19:00')).toThrow();
    expect(() => eventUtcIso('2026-12-15', '25:00')).toThrow();
  });
});

describe('validation P4.3', () => {
  it('accepte un événement complet et payant', () => {
    expect(eventCreateSchema(REFS).safeParse(VALID).success).toBe(true);
  });

  it('accepte un événement gratuit sans texte de prix', () => {
    const parsed = eventCreateSchema(REFS).safeParse({
      ...VALID,
      gratuit: true,
      prix_kz: 0,
      prix: undefined,
      date_fin: '2026-12-15',
      heure_fin: '22:00',
    });
    expect(parsed.success).toBe(true);
  });

  it('refuse un prix incohérent dans les deux sens', () => {
    expect(errorKey({ ...VALID, gratuit: true })).toBe('validation.event.prix');
    expect(errorKey({ ...VALID, prix_kz: 0 })).toBe('validation.event.prix');
    expect(errorKey({ ...VALID, prix_kz: -1 })).toBe('validation.event.prix');
  });

  it('exige un quartier et un contact non vides', () => {
    expect(errorKey({ ...VALID, quartier: '   ' })).toBe('validation.event.quartier');
    expect(errorKey({ ...VALID, contact: '   ' })).toBe('validation.event.contact');
  });

  it('exige une fin complète et postérieure au début', () => {
    expect(errorKey({ ...VALID, date_fin: '2026-12-16' })).toBe('validation.event.dateFin');
    expect(errorKey({ ...VALID, date_fin: '2026-12-14', heure_fin: '20:00' })).toBe(
      'validation.event.dateFin',
    );
    expect(errorKey({ ...VALID, date_fin: '2026-12-15', heure_fin: '18:30' })).toBe(
      'validation.event.dateFin',
    );
  });

  it('refuse une ville, une commune ou une catégorie hors référentiel', () => {
    expect(errorKey({ ...VALID, ville: 'Paris' })).toBe('validation.event.ville');
    expect(errorKey({ ...VALID, commune: 'Inconnue' })).toBe('validation.event.commune');
    expect(errorKey({ ...VALID, categorie_id: '20000000-0000-4000-8000-000000000001' })).toBe(
      'validation.event.categorie',
    );
  });

  it('refuse une heure ou une langue invalide', () => {
    expect(errorKey({ ...VALID, heure: '24:00' })).toBe('validation.event.heure');
    expect(errorKey({ ...VALID, langue: 'es' })).toBe('validation.event.langue');
  });

  it('refuse une date calendaire impossible avant toute conversion', () => {
    expect(errorKey({ ...VALID, date: '2026-02-31' })).toBe('validation.event.date');
    expect(errorKey({ ...VALID, date_fin: '2026-04-31', heure_fin: '20:00' })).toBe(
      'validation.event.date',
    );
  });

  it('refuse un titre ou un lieu vide et signale un champ trop long', () => {
    expect(errorKey({ ...VALID, titre: '   ' })).toBe('validation.event.titre');
    expect(errorKey({ ...VALID, lieu: '   ' })).toBe('validation.event.lieu');
    expect(errorKey({ ...VALID, titre: 'a'.repeat(201) })).toBe('validation.event.tropLong');
  });

  it('ignore les champs dérivés même s’ils sont forgés', () => {
    const parsed = eventCreateSchema(REFS).safeParse({
      ...VALID,
      acteur_id: '00000000-0000-4000-8000-000000000001',
      statut: 'valide',
      origine: 'admin',
      slug: 'forge',
      role: 'admin',
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data).not.toHaveProperty('acteur_id');
    expect(parsed.data).not.toHaveProperty('statut');
    expect(parsed.data).not.toHaveProperty('origine');
    expect(parsed.data).not.toHaveProperty('slug');
    expect(parsed.data).not.toHaveProperty('role');
  });
});

describe('erreurs de données P4.3', () => {
  it('convertit les codes SQL en clés stables', () => {
    expect(eventDataError('23514').key).toBe('validation.event.invalidChoice');
    expect(eventDataError('23505').key).toBe('validation.event.invalidChoice');
    expect(eventDataError('42501').key).toBe('validation.event.acteur');
    expect(eventDataError('P0001').key).toBe('auth.error.generic');
  });
});

describe('feedback P4.3', () => {
  it('n’accepte que les clés déclarées', () => {
    expect(eventFeedbackFrom({ errorKey: 'validation.event.quartier' }).key).toBe(
      'validation.event.quartier',
    );
    expect(eventFeedbackFrom({ errorKey: 'message SQL brut' }).key).toBe('auth.error.generic');
    for (const key of EVENT_FEEDBACK_KEYS) {
      expect(() => eventFeedbackText('pt', { key })).not.toThrow();
      expect(() => eventFeedbackText('fr', { key })).not.toThrow();
      expect(() => eventFeedbackText('en', { key })).not.toThrow();
    }
  });

  it('rattache chaque erreur de champ au bon contrôle', () => {
    expect(eventFieldFor('validation.event.dateFin')).toBe('date_fin');
    expect(eventFieldFor('validation.event.acteur')).toBe('acteur');
    expect(eventFieldFor('auth.error.generic')).toBeNull();
  });

  it('traduit le nombre de doublons au pluriel', () => {
    for (const locale of locales) {
      expect(
        eventFeedbackText(locale, {
          key: 'auth.error.tooManyRequests',
          count: 20,
        }),
      ).toContain('20');
      expect(t(locale, 'eventCreate.duplicate.title').length).toBeGreaterThan(0);
    }
  });
});
