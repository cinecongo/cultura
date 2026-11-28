import 'server-only';

/**
 * P4.4 — extraction d'un identifiant d'intégration (ADR-012 §2).
 *
 * La valeur stockée par P4.2 est de la donnée utilisateur : on ne construit
 * jamais un `src` d'iframe à partir de cette chaîne. Le contrôle d'autorité est
 * **lexical et strict**, avant `new URL()` : WHATWG normalise silencieusement
 * `:443`, les majuscules d'hôte ou les séquences `https:/\`, ce qui élargirait
 * la liste blanche au-delà de ce que l'ADR autorise.
 *
 * `new URL()` ne sert qu'à lire `pathname` et `searchParams` après ce contrôle.
 * Une URL valide à l'écriture mais non embedable (playlist, `@handle`, racine,
 * identifiant hors format) donne `null` : l'appelant rend un emplacement vide,
 * sans erreur ni journalisation.
 */

export type SpotifyMedia = 'track' | 'episode' | 'album' | 'playlist' | 'artist' | 'show';

export type EmbedRef =
  | { readonly kind: 'youtube'; readonly id: string }
  | { readonly kind: 'spotify'; readonly media: SpotifyMedia; readonly id: string };

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);
const SPOTIFY_HOST = 'open.spotify.com';

const YOUTUBE_ID_SOURCE = '[A-Za-z0-9_-]{11}';
const SPOTIFY_ID_SOURCE = '[A-Za-z0-9]{22}';
const YOUTUBE_ID = new RegExp(`^${YOUTUBE_ID_SOURCE}$`);
const SHORT_YOUTUBE_PATH = new RegExp(`^/(${YOUTUBE_ID_SOURCE})$`);
const YOUTUBE_PATH = new RegExp(`^/(?:embed|shorts|live)/(${YOUTUBE_ID_SOURCE})$`);
const SPOTIFY_PATH = new RegExp(
  `^/(track|episode|album|playlist|artist|show)/(${SPOTIFY_ID_SOURCE})$`,
);

function authorityPrefix(value: string): { host: string; rest: string } | null {
  for (const host of YOUTUBE_HOSTS) {
    const prefix = `https://${host}/`;
    if (value.startsWith(prefix)) {
      return { host, rest: value.slice(prefix.length) };
    }
  }

  const spotifyPrefix = `https://${SPOTIFY_HOST}/`;
  if (value.startsWith(spotifyPrefix)) {
    return { host: SPOTIFY_HOST, rest: value.slice(spotifyPrefix.length) };
  }

  return null;
}

/** Analyse sans jamais faire de réseau ni faire confiance à l'entrée. */
export function extractEmbed(url: string | null | undefined): EmbedRef | null {
  if (typeof url !== 'string' || url.length === 0) return null;

  // Préfixe exact : exclut `@`, `:443`, `https:/\`, point final de domaine,
  // homoglyphes/punycode, `http:`, `javascript:`, `data:` et `//hote/…`.
  const authority = authorityPrefix(url);
  if (authority === null) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  // Défense en profondeur : l'URL analysée doit décrire exactement la même
  // autorité que le contrôle lexical, sans port, sans identifiant utilisateur.
  if (
    parsed.protocol !== 'https:' ||
    parsed.host !== authority.host ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.port !== ''
  ) {
    return null;
  }

  if (authority.rest.length === 0) return null;

  if (authority.host === 'youtu.be') {
    const id = SHORT_YOUTUBE_PATH.exec(parsed.pathname)?.[1];
    return id === undefined ? null : { kind: 'youtube', id };
  }

  if (authority.host === SPOTIFY_HOST) {
    const match = SPOTIFY_PATH.exec(parsed.pathname);
    const media = match?.[1];
    const id = match?.[2];
    if (media === undefined || id === undefined) return null;
    return { kind: 'spotify', media: media as SpotifyMedia, id };
  }

  if (parsed.pathname === '/watch') {
    const id = parsed.searchParams.get('v');
    if (id !== null && YOUTUBE_ID.test(id)) return { kind: 'youtube', id };
  }

  const id = YOUTUBE_PATH.exec(parsed.pathname)?.[1];
  return id === undefined ? null : { kind: 'youtube', id };
}
