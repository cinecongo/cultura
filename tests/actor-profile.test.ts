import { describe, expect, it } from 'vitest';

import { feedbackFrom, feedbackText, fieldFor } from '@/lib/actor-profile/feedback';
import { ACTOR_FIELD_ERROR_KEYS } from '@/lib/actor-profile/keys';
import {
  actorProfileDataError,
  actorProfileSchema,
  actorProfileValidationError,
} from '@/lib/data/acteurs';
import { locales, t } from '@/lib/i18n';

const valid = {
  nom: 'Telma Lee',
  type: 'artiste',
  ville: 'Luanda',
  commune: 'Talatona',
  bio: 'Cantora de semba.',
  genre: 'Semba',
  photo: 'https://exemplo.cultura/foto.webp',
  telephone: '+244 923 000 111',
  email_contact: 'contacto@exemplo.cultura',
  liens: ['https://exemplo.cultura'],
};

describe('schéma de création de fiche (P4.1)', () => {
  it('accepte le profil complet et retire les champs privés envoyés par le client', () => {
    const result = actorProfileSchema.safeParse({
      ...valid,
      role: 'admin',
      user_id: '00000000-0000-0000-0000-000000000000',
      statut_fiche: 'geree_par_equipe',
      verified: true,
      verified_by: '00000000-0000-0000-0000-000000000000',
      cree_par: '00000000-0000-0000-0000-000000000000',
      source_url: 'https://exemplo.cultura',
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toEqual(valid);
    for (const key of [
      'role',
      'user_id',
      'statut_fiche',
      'verified',
      'verified_by',
      'cree_par',
      'source_url',
    ]) {
      expect(result.data).not.toHaveProperty(key);
    }
  });

  it('exige nom, type et ville', () => {
    for (const field of ['nom', 'type', 'ville'] as const) {
      const rest: Record<string, unknown> = { ...valid };
      delete rest[field];
      expect(actorProfileSchema.safeParse(rest).success).toBe(false);
    }
    expect(
      actorProfileSchema.safeParse({ ...valid, nom: '  ', ville: '  ', type: 'inconnu' }).success,
    ).toBe(false);
  });

  it('traite les champs optionnels vides comme absents', () => {
    const result = actorProfileSchema.safeParse({
      nom: 'Telma Lee',
      type: 'artiste',
      ville: 'Luanda',
      commune: '',
      bio: '   ',
      photo: '',
      telephone: '',
      email_contact: '',
      liens: [],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        nom: 'Telma Lee',
        type: 'artiste',
        ville: 'Luanda',
      });
    }
  });

  it('n’accepte que des URL http(s) et au plus cinq liens', () => {
    expect(actorProfileSchema.safeParse({ ...valid, liens: ['javascript:alert(1)'] }).success).toBe(
      false,
    );
    expect(actorProfileSchema.safeParse({ ...valid, photo: 'data:text/html,x' }).success).toBe(
      false,
    );
    expect(
      actorProfileSchema.safeParse({
        ...valid,
        liens: Array.from({ length: 6 }, (_, i) => `https://exemplo.cultura/${i}`),
      }).success,
    ).toBe(false);
  });

  it('refuse un type de fiche hors de la contrainte SQL', () => {
    expect(actorProfileSchema.safeParse({ ...valid, type: 'groupe' }).success).toBe(false);
  });

  it('exige un hôte dans les URL et un nombre minimal de chiffres au téléphone', () => {
    expect(actorProfileSchema.safeParse({ ...valid, photo: 'https://' }).success).toBe(false);
    expect(actorProfileSchema.safeParse({ ...valid, telephone: '+244 923 00' }).success).toBe(
      false,
    );
    expect(actorProfileSchema.safeParse({ ...valid, telephone: '.........' }).success).toBe(false);
  });
});

describe('retours d’API P4.1', () => {
  it('n’accepte que les clés déclarées et remplace une clé inconnue', () => {
    expect(feedbackFrom({ errorKey: 'validation.actorProfile.photo' }).key).toBe(
      'validation.actorProfile.photo',
    );
    expect(feedbackFrom({ errorKey: ' DROP TABLE users; --' }).key).toBe('auth.error.generic');
    expect(fieldFor('validation.actorProfile.email')).toBe('email_contact');
    expect(fieldFor('auth.error.generic')).toBeNull();
  });

  it('rend le délai 429 sous forme plurielle dans les trois langues', () => {
    const feedback = feedbackFrom({
      errorKey: 'auth.error.tooManyRequests',
      count: 3600,
    });
    for (const locale of locales) {
      const text = feedbackText(locale, feedback);
      expect(text.replace(/\D/g, '')).toContain('3600');
      expect(text).not.toContain('{');
    }
  });
});

describe('traduction des erreurs P4.1', () => {
  it('mappe chaque champ vers une clé fixe', () => {
    const result = actorProfileSchema.safeParse({ ...valid, telephone: 'abc' });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(actorProfileValidationError(result.error).key).toBe(ACTOR_FIELD_ERROR_KEYS.telephone);
  });

  it('traduit l’unicité en erreur de validation, sans code SQL', () => {
    expect(actorProfileDataError('23505').key).toBe('validation.actorProfile.alreadyExists');
    expect(actorProfileDataError('23514').key).toBe('validation.actorProfile.invalidChoice');
    expect(actorProfileDataError('42501').key).toBe('auth.error.generic');
  });

  it('fournit toutes les clés dans les trois langues', () => {
    for (const locale of locales) {
      for (const key of Object.values(ACTOR_FIELD_ERROR_KEYS)) {
        if (key) expect(t(locale, key)).not.toContain('{');
      }
      expect(t(locale, 'validation.actorProfile.alreadyExists')).not.toContain('{');
    }
  });
});
