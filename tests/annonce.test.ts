import { describe, expect, it } from 'vitest';

import { annonceFeedbackFrom, annonceFeedbackText, annonceFieldFor } from '@/lib/annonce/feedback';
import { ANNONCE_FEEDBACK_KEYS, ANNONCE_FORMATS, type AnnonceFormat } from '@/lib/annonce/keys';
import { annonceCreateSchema, annonceDataError, annonceValidationError } from '@/lib/data/annonces';
import { locales, tp } from '@/lib/i18n';

function futureDate(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const CATEGORIE = '10000000-0000-4000-8000-000000000001';

function errorKey(parsed: ReturnType<typeof annonceCreateSchema.safeParse>): string {
  if (parsed.success) throw new Error('Échec de validation attendu');
  return annonceValidationError(parsed.error).key;
}

const VALID: Record<string, Record<string, unknown>> = {
  actualite: {
    format: 'actualite',
    langue: 'pt',
    titre: 'Concert de semba',
    contenu: 'Une annonce culturelle de test.',
    categorie_id: CATEGORIE,
    date: futureDate(20),
  },
  annonce_officielle: {
    format: 'annonce_officielle',
    langue: 'fr',
    titre: 'Annonce officielle de test',
    contenu: 'Une annonce culturelle de test.',
    date: futureDate(21),
  },
  sortie_musicale: {
    format: 'sortie_musicale',
    langue: 'en',
    titre: 'Single de test',
    date_sortie: futureDate(22),
    spotify_url: 'https://open.spotify.com/track/1234567890abcdef',
  },
  video: {
    format: 'video',
    langue: 'pt',
    titre: 'Vidéo de test',
    youtube_url: 'https://www.youtube.com/watch?v=abcdefghijk',
    description_courte: 'Description courte de test.',
  },
  film: {
    format: 'film',
    langue: 'fr',
    titre: 'Film de test',
    realisateur: 'Realisateur fictif',
    date_sortie: futureDate(23),
    lieu_projection: 'Cinéma fictif',
  },
  exposition: {
    format: 'exposition',
    langue: 'en',
    titre: 'Exposition de test',
    lieu: 'Galeria fictícia',
    date_debut: futureDate(24),
    date_fin: futureDate(30),
    description: 'Description de test.',
  },
};

describe('schéma de création d’annonce culturelle (P4.2)', () => {
  it('accepte exactement les six formats autorisés', () => {
    expect(ANNONCE_FORMATS).toEqual([
      'actualite',
      'sortie_musicale',
      'video',
      'film',
      'exposition',
      'annonce_officielle',
    ]);
    for (const format of ANNONCE_FORMATS) {
      const result = annonceCreateSchema.safeParse(VALID[format]);
      expect(result.success, `${format} devrait être accepté`).toBe(true);
    }
  });

  it('retire les champs privilégiés et les champs d’un autre format', () => {
    const result = annonceCreateSchema.safeParse({
      ...VALID.actualite,
      statut: 'valide',
      acteur_id: '11111111-1111-4111-8111-111111111111',
      origine: 'equipe',
      published_at: '2026-01-01T00:00:00Z',
      role: 'admin',
      youtube_url: 'https://www.youtube.com/watch?v=abcdefghijk',
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    for (const champ of ['statut', 'acteur_id', 'origine', 'published_at', 'role', 'youtube_url']) {
      expect(result.data).not.toHaveProperty(champ);
    }
  });

  it('refuse le format evenement réservé à events en P4.3', () => {
    const result = annonceCreateSchema.safeParse({ ...VALID.actualite, format: 'evenement' });
    expect(result.success).toBe(false);
    expect(errorKey(result)).toBe('validation.annonce.format');
  });

  it('refuse les langues hors pt/fr/en', () => {
    const result = annonceCreateSchema.safeParse({ ...VALID.actualite, langue: 'es' });
    expect(result.success).toBe(false);
    expect(errorKey(result)).toBe('validation.annonce.langue');
  });

  it('refuse une date passée', () => {
    const result = annonceCreateSchema.safeParse({
      ...VALID.actualite,
      date: '2020-01-01',
    });
    expect(result.success).toBe(false);
    expect(errorKey(result)).toBe('validation.annonce.datePassee');
  });

  it('n’accepte que les hôtes YouTube et Spotify autorisés en https', () => {
    const interdits = [
      'javascript:alert(1)',
      'http://youtu.be/abcdefghijk',
      'https://evil.example/video',
      'https://youtube.com.evil.example/video',
      'https://open.spotify.com',
    ];
    for (const lien of interdits) {
      const video = annonceCreateSchema.safeParse({
        ...VALID.video,
        youtube_url: lien,
      });
      expect(video.success, `${lien} devrait être refusé pour vidéo`).toBe(false);
      const sortie = annonceCreateSchema.safeParse({
        ...VALID.sortie_musicale,
        spotify_url: lien,
      });
      expect(sortie.success, `${lien} devrait être refusé pour sortie`).toBe(false);
    }
  });

  it('exige au moins un lien audio/vidéo pour une sortie musicale', () => {
    const result = annonceCreateSchema.safeParse({
      format: 'sortie_musicale',
      langue: 'fr',
      titre: 'Sans lien',
      date_sortie: futureDate(25),
    });
    expect(result.success).toBe(false);
    expect(errorKey(result)).toBe('validation.annonce.lienAudioVideo');
  });

  it('exige un ordre chronologique sur les dates d’exposition', () => {
    const result = annonceCreateSchema.safeParse({
      ...VALID.exposition,
      date_debut: futureDate(30),
      date_fin: futureDate(24),
    });
    expect(result.success).toBe(false);
    expect(errorKey(result)).toBe('validation.annonce.datesExpositionOrdre');
  });
});

const OBLIGATOIRES: Readonly<Record<AnnonceFormat, readonly string[]>> = {
  actualite: ['titre', 'langue', 'contenu', 'categorie_id', 'date'],
  annonce_officielle: ['titre', 'langue', 'contenu', 'date'],
  sortie_musicale: ['titre', 'langue', 'date_sortie'],
  video: ['titre', 'langue', 'youtube_url', 'description_courte'],
  film: ['titre', 'langue', 'realisateur', 'date_sortie', 'lieu_projection'],
  exposition: ['titre', 'langue', 'lieu', 'date_debut', 'date_fin', 'description'],
};

describe('champs obligatoires par format (P4.2)', () => {
  it('refuse chaque champ obligatoire retiré un par un', () => {
    for (const format of ANNONCE_FORMATS) {
      for (const champ of OBLIGATOIRES[format]) {
        const candidat: Record<string, unknown> = { ...VALID[format] };
        delete candidat[champ];
        const result = annonceCreateSchema.safeParse(candidat);
        expect(result.success, `${format} sans ${champ} devrait être refusé`).toBe(false);
      }
    }
  });

  it('refuse un titre de plus de 200 caractères', () => {
    const result = annonceCreateSchema.safeParse({ ...VALID.actualite, titre: 'a'.repeat(201) });
    expect(result.success).toBe(false);
    expect(errorKey(result)).toBe('validation.annonce.tropLong');
  });

  it('accepte les quatre formats à contenu facultatif sans contenu', () => {
    for (const format of ['sortie_musicale', 'video', 'film', 'exposition'] as const) {
      const candidat: Record<string, unknown> = { ...VALID[format] };
      delete candidat.contenu;
      expect(annonceCreateSchema.safeParse(candidat).success, format).toBe(true);
    }
  });
});

describe('erreurs et feedback d’annonce (P4.2)', () => {
  it('mappe les codes PostgREST sans détail technique', () => {
    expect(annonceDataError('23514').key).toBe('validation.annonce.invalidChoice');
    expect(annonceDataError('23505').key).toBe('validation.annonce.invalidChoice');
    expect(annonceDataError('23505').status).toBe(409);
    expect(annonceDataError('42501').key).toBe('auth.error.generic');
    expect(annonceDataError(undefined).key).toBe('auth.error.generic');
  });

  it('n’accepte que les clés déclarées dans une réponse d’API', () => {
    expect(annonceFeedbackFrom({ errorKey: 'validation.annonce.titre' }).key).toBe(
      'validation.annonce.titre',
    );
    expect(annonceFeedbackFrom({ errorKey: 'DROP TABLE annonces' }).key).toBe('auth.error.generic');
    expect(annonceFeedbackFrom({ errorKey: 'auth.error.tooManyRequests', count: 3600 })).toEqual({
      key: 'auth.error.tooManyRequests',
      count: 3600,
    });
  });

  it('rattache l’erreur au bon champ et rend une clé traduite', () => {
    expect(annonceFieldFor('validation.annonce.categorie')).toBe('categorie_id');
    expect(annonceFieldFor('auth.error.generic')).toBeNull();
    for (const locale of locales) {
      for (const key of ANNONCE_FEEDBACK_KEYS) {
        const text = annonceFeedbackText(locale, { key, count: 3600 });
        expect(text.length).toBeGreaterThan(0);
        expect(text).not.toContain('{');
      }
    }
    expect(annonceFeedbackText('fr', { key: 'auth.error.tooManyRequests', count: 3600 })).toBe(
      tp('fr', 'auth.error.tooManyRequests', 3600),
    );
  });
});
