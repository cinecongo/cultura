import { t, type Locale } from '@/lib/i18n';
import { extractEmbed } from '@/lib/media/embed';

/**
 * P4.4 — intégration YouTube/Spotify (ADR-012 §3).
 *
 * Composant serveur : aucun `'use client'`, aucune hydratation, aucun HTML
 * injecté. Le `src` est reconstruit depuis l'identifiant validé côté serveur ;
 * l'URL stockée n'est jamais copiée dans le navigateur. Une URL non embedable
 * rend un emplacement vide, sans message ni erreur.
 */

const SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-presentation';
const YOUTUBE_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
const SPOTIFY_ALLOW = 'encrypted-media; fullscreen; picture-in-picture';

export type MediaEmbedProps = {
  /** URL telle que stockée par P4.2 ; peut être nulle ou non embedable. */
  readonly url: string | null;
  /** Langue explicite : aucune inférence depuis les en-têtes ou cookies. */
  readonly locale: Locale;
};

export function MediaEmbed({ url, locale }: MediaEmbedProps) {
  const ref = extractEmbed(url);
  if (ref === null) return null;

  return (
    <iframe
      src={
        ref.kind === 'youtube'
          ? `https://www.youtube.com/embed/${ref.id}`
          : `https://open.spotify.com/embed/${ref.media}/${ref.id}`
      }
      title={t(locale, ref.kind === 'youtube' ? 'media.embed.youtube' : 'media.embed.spotify')}
      loading="lazy"
      referrerPolicy="strict-origin-when-cross-origin"
      sandbox={SANDBOX}
      allow={ref.kind === 'youtube' ? YOUTUBE_ALLOW : SPOTIFY_ALLOW}
      allowFullScreen={ref.kind === 'youtube'}
    />
  );
}
