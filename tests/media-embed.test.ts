import { describe, expect, it, vi } from 'vitest';

import { extractEmbed } from '@/lib/media/embed';

/**
 * P4.4 — la barrière de lecture (ADR-012 §2). Les URL ci-dessous sont telles
 * que P4.2 peut les stocker : la validation d'écriture est plus large, donc
 * certaines sont valides en base mais non embedables ici.
 */

const YT = 'dQw4w9WgXcQ';
const SP = '3n3Ppam7vgaVa1iaRUc9Lp';

const youtube = (id: string) => ({ kind: 'youtube', id });
const spotify = (id: string, media = 'track') => ({ kind: 'spotify', media, id });

describe('extractEmbed — formes acceptées', () => {
  it('extrait un identifiant YouTube de toutes les formes prévues', () => {
    const urls = [
      `https://www.youtube.com/watch?v=${YT}`,
      `https://youtube.com/watch?v=${YT}`,
      `https://m.youtube.com/watch?v=${YT}`,
      `https://youtu.be/${YT}`,
      `https://www.youtube.com/embed/${YT}`,
      `https://www.youtube.com/shorts/${YT}`,
      `https://www.youtube.com/live/${YT}`,
      `https://www.youtube.com/watch?t=30&v=${YT}`,
      `https://youtu.be/${YT}?t=30#fragment`,
    ];

    for (const url of urls) expect(extractEmbed(url), url).toEqual(youtube(YT));
  });

  it('extrait un identifiant Spotify des six types d’élément', () => {
    const medias = ['track', 'episode', 'album', 'playlist', 'artist', 'show'] as const;

    for (const media of medias) {
      expect(extractEmbed(`https://open.spotify.com/${media}/${SP}?si=abc`), media).toEqual(
        spotify(SP, media),
      );
    }
  });

  it('ne conserve que l’identifiant, jamais l’URL ni ses paramètres', () => {
    const ref = extractEmbed(`https://www.youtube.com/watch?v=${YT}&evil=iframe`);
    expect(ref).toEqual(youtube(YT));
    expect(JSON.stringify(ref)).not.toContain('https://');
    expect(JSON.stringify(ref)).not.toContain('evil');
  });
});

describe('extractEmbed — refus et injection', () => {
  const hostile: (string | null | undefined)[] = [
    null,
    undefined,
    '',
    'javascript:alert(1)',
    'data:text/html,<iframe src="https://evil.example"></iframe>',
    `http://www.youtube.com/watch?v=${YT}`,
    `//www.youtube.com/watch?v=${YT}`,
    `https://youtube.com:443/watch?v=${YT}`,
    `https:/\\youtube.com/watch?v=${YT}`,
    'https://youtube.com./watch?v=dQw4w9WgXcQ',
    `https://youtube.com@evil.example/watch?v=${YT}`,
    `https://evil.example@youtube.com/watch?v=${YT}`,
    `https://user:pass@youtube.com/watch?v=${YT}`,
    `https://youtube.com.evil.example/watch?v=${YT}`,
    `https://youtubé.com/watch?v=${YT}`,
    `https://xn--youtub-cja.com/watch?v=${YT}`,
    `https://WWW.YOUTUBE.COM/watch?v=${YT}`,
    `https://www.youtube.com/watch?v=${YT}${YT}`,
    `https://youtu.be/${YT}/extra`,
    `https://www.youtube.com/embed/${YT}/extra`,
    `https://www.youtube.com/shorts/${YT}/extra`,
    `https://www.youtube.com/live/${YT}/extra`,
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/',
    'https://www.youtube.com/@handle',
    'https://www.youtube.com/playlist?list=abc',
    `https://www.youtube.com/intl-fr/watch?v=${YT}`,
    `https://open.spotify.com/track/short`,
    `https://open.spotify.com/track/${SP}/extra`,
    `https://open.spotify.com/embed/track/${SP}`,
    `https://open.spotify.com:443/track/${SP}`,
    'https://youtu.be',
    `<iframe src="https://www.youtube.com/watch?v=${YT}"></iframe>`,
    `https://www.youtube.com/watch?v=${YT}%22%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E`,
  ];

  it('refuse toute URL hors liste blanche ou hors format', () => {
    for (const url of hostile) expect(extractEmbed(url), String(url)).toBeNull();
  });

  it('ne fait jamais d’appel réseau', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      throw new Error('Appel réseau interdit par P4.4');
    });

    try {
      for (const url of [
        `https://www.youtube.com/watch?v=${YT}`,
        `https://open.spotify.com/track/${SP}`,
        ...hostile,
      ]) {
        extractEmbed(url);
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
