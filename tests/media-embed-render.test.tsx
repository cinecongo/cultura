import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { MediaEmbed } from '@/components/media/media-embed';

/**
 * P4.4 — le HTML réellement rendu (ADR-012 §3 et §Vérification). On vérifie le
 * `src` reconstruit, les attributs figés mot pour mot, le titre traduit et
 * l'absence de la moindre chaîne d'attaque dans le balisage.
 */

const YT = 'dQw4w9WgXcQ';
const SP = '3n3Ppam7vgaVa1iaRUc9Lp';
const SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-presentation';
const YOUTUBE_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
const SPOTIFY_ALLOW = 'encrypted-media; fullscreen; picture-in-picture';

const render = (url: string | null, locale: 'pt' | 'fr' | 'en' = 'pt') =>
  renderToStaticMarkup(<MediaEmbed url={url} locale={locale} />);

describe('MediaEmbed — rendu serveur', () => {
  it('construit l’iframe YouTube depuis l’identifiant seul', () => {
    const html = render(`https://www.youtube.com/watch?v=${YT}&evil=iframe`);

    expect(html).toContain(`src="https://www.youtube.com/embed/${YT}"`);
    expect(html).not.toContain('evil');
    expect(html).toContain('title="Integração YouTube"');
    expect(html).toContain(`sandbox="${SANDBOX}"`);
    expect(html).toContain(`allow="${YOUTUBE_ALLOW}"`);
    // React 19 conserve la casse de `referrerPolicy` dans le HTML statique.
    expect(html).toContain('referrerPolicy="strict-origin-when-cross-origin"');
    expect(html).toContain('loading="lazy"');
    // React 19 conserve la casse de `allowFullScreen` dans le HTML statique.
    expect(html).toContain('allowFullScreen=""');
    expect(html).not.toContain('dangerouslySetInnerHTML');
  });

  it('rend le titre dans les trois langues', () => {
    expect(render(`https://youtu.be/${YT}`, 'pt')).toContain('title="Integração YouTube"');
    expect(render(`https://youtu.be/${YT}`, 'fr')).toContain('title="Intégration YouTube"');
    expect(render(`https://youtu.be/${YT}`, 'en')).toContain('title="YouTube embed"');
  });

  it('construit l’iframe Spotify avec ses attributs propres', () => {
    const html = render(`https://open.spotify.com/track/${SP}?si=abc`);

    expect(html).toContain(`src="https://open.spotify.com/embed/track/${SP}"`);
    expect(html).not.toContain('si=abc');
    expect(html).toContain('title="Integração Spotify"');
    expect(html).toContain(`allow="${SPOTIFY_ALLOW}"`);
    expect(html).toContain(`sandbox="${SANDBOX}"`);
    expect(html).not.toContain('allowFullScreen');
  });

  it('ne rend rien pour une URL non embedable, sans message ni erreur', () => {
    for (const url of [null, '', 'https://www.youtube.com/@handle', 'javascript:alert(1)']) {
      expect(render(url), String(url)).toBe('');
    }
  });

  it('ne laisse passer aucune chaîne d’injection dans le balisage', () => {
    const html = render(
      'https://youtube.com@evil.example/watch?v=dQw4w9WgXcQ"><script>alert(1)</script>',
    );

    expect(html).toBe('');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('evil.example');
  });
});
