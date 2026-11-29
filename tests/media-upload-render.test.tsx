import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import {
  ImageUploadField,
  readPreview,
  UploadError,
} from '@/components/media/image-upload-field.web';
import { mediaFeedbackFrom, mediaFeedbackText } from '@/lib/media/feedback';
import { IMAGE_ACCEPT } from '@/lib/media/limits';

/**
 * P4.5 — balisage réellement rendu et validation de la réponse serveur
 * (ADR-013 §6 et §10). Aucun navigateur n'est nécessaire : le composant est
 * rendu en HTML statique, comme le reste de l'application.
 */

const ORIGIN = 'https://project.supabase.co';
const render = (locale: 'pt' | 'fr' | 'en') =>
  renderToStaticMarkup(<ImageUploadField locale={locale} id="visuel" />);

describe('ImageUploadField — rendu statique', () => {
  it('rend un champ fichier accessible, sans aperçu tant que rien n’est envoyé', () => {
    const html = render('pt');
    expect(html).toContain('type="file"');
    expect(html).toContain('name="file"');
    expect(html).toContain(`accept="${IMAGE_ACCEPT}"`);
    expect(html).toContain('for="visuel"');
    expect(html).toContain('id="visuel-hint"');
    expect(html).toContain('aria-describedby="visuel-hint"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('/api/media/upload');
  });

  it('rend les trois langues sans chaine en dur', () => {
    expect(render('pt')).toContain('Imagem');
    expect(render('pt')).toContain('Formatos: WebP');
    expect(render('fr')).toContain('Formats : WebP');
    expect(render('en')).toContain('Formats: WebP');
    expect(render('fr')).not.toContain('Formatos:');
    expect(render('en')).not.toContain('Imagem');
  });

  it('rend un état d’erreur avec message, titre et reprise actionnable', () => {
    for (const locale of ['pt', 'fr', 'en'] as const) {
      const html = renderToStaticMarkup(
        <UploadError
          locale={locale}
          id="visuel-error"
          feedback={{ key: 'mediaUpload.error.malformed' }}
        />,
      );
      expect(html).toContain('id="visuel-error"');
      expect(html).toContain('role="alert"');
      expect(html).toContain('aria-live="assertive"');
      expect(html).toContain('<button');
      expect(html).toContain('min-h-11');
    }
    const pt = renderToStaticMarkup(
      <UploadError
        locale="pt"
        id="visuel-error"
        feedback={{ key: 'mediaUpload.error.malformed' }}
      />,
    );
    expect(pt).toContain('Não foi possível preparar a imagem.');
    expect(pt).toContain('Tentar novamente');
    expect(pt).toContain('O ficheiro não é uma imagem válida.');
  });

  it('n’accepte comme aperçu qu’une URL signée https du projet', () => {
    const good = {
      previewUrl: `${ORIGIN}/storage/v1/object/sign/cultura-media/a/b.webp?token=x`,
      width: 640,
      height: 427,
    };
    expect(readPreview(good, ORIGIN)).toEqual({
      url: good.previewUrl,
      width: 640,
      height: 427,
    });
    expect(readPreview({ ...good, previewUrl: 'javascript:alert(1)' }, ORIGIN)).toBeNull();
    expect(readPreview({ ...good, previewUrl: 'http://project.supabase.co/x' }, ORIGIN)).toBeNull();
    expect(
      readPreview(
        { ...good, previewUrl: 'https://hote-tier.test/storage/v1/object/sign/x' },
        ORIGIN,
      ),
    ).toBeNull();
    expect(
      readPreview({ ...good, previewUrl: `${ORIGIN}/storage/v1/object/public/x` }, ORIGIN),
    ).toBeNull();
    expect(readPreview({ ...good, width: 0 }, ORIGIN)).toBeNull();
    expect(readPreview({ ...good, height: Number.NaN }, ORIGIN)).toBeNull();
    expect(readPreview(null, ORIGIN)).toBeNull();
  });
});

describe('retours d’erreur de l’upload (P4.5)', () => {
  it('n’accepte que les clés déclarées', () => {
    expect(mediaFeedbackFrom({ errorKey: 'mediaUpload.error.tooLarge' }).key).toBe(
      'mediaUpload.error.tooLarge',
    );
    expect(mediaFeedbackFrom({ errorKey: 'console.log(1)' }).key).toBe('auth.error.generic');
    expect(mediaFeedbackFrom({ errorKey: 'auth.error.retry' }).key).toBe('auth.error.generic');
    expect(mediaFeedbackFrom(null).key).toBe('auth.error.generic');
  });

  it('résout le pluriel et traduit les messages dans les trois langues', () => {
    const feedback = mediaFeedbackFrom({
      errorKey: 'mediaUpload.error.tooManyRequests',
      count: 3600,
    });
    expect(mediaFeedbackText('pt', feedback)).toContain('segundos');
    for (const locale of ['pt', 'fr', 'en'] as const) {
      expect(
        mediaFeedbackText(locale, { key: 'mediaUpload.error.malformed' }).length,
      ).toBeGreaterThan(0);
    }
  });
});
