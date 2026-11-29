/**
 * P4.5 — limites d'upload partagées entre le pipeline serveur et le champ
 * d'aperçu (ADR-013 §1 et §6). Ce module est volontairement sans `server-only` :
 * le navigateur doit pouvoir refuser un fichier trop gros avant l'envoi.
 *
 * Aucune de ces constantes n'est une politique de sécurité à elle seule : le
 * pipeline serveur revérifie tout, octet par octet, avant traitement.
 */

/** Taille maximale du fichier source envoyé (sous la limite du bucket, 10 Mo). */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** Marge maximale pour les frontières et en-têtes du corps multipart. */
export const MULTIPART_OVERHEAD_BYTES = 16 * 1024;

/** Borne de décodage : refuse les images dont la surface dépasse 12 Mpx. */
export const MAX_IMAGE_PIXELS = 12_000_000;

/** Côté maximal après redimensionnement. */
export const MAX_IMAGE_EDGE = 1600;

/** Plafond de sortie : le seuil le plus strict de DESIGN.md §13. */
export const MAX_WEBP_BYTES = 200 * 1024;

/** Durée de vie d'une URL signée d'aperçu, en secondes. */
export const PREVIEW_URL_SECONDS = 300;

/** Nombre maximal d'uploads par profil et par fenêtre d'une heure. */
export const UPLOAD_RATE_LIMIT = 10;

export const IMAGE_MIME_TYPES = ['image/webp', 'image/png', 'image/jpeg', 'image/avif'] as const;

export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];

export function isImageMimeType(value: unknown): value is ImageMimeType {
  return typeof value === 'string' && (IMAGE_MIME_TYPES as readonly string[]).includes(value);
}

/** Attribut `accept` du champ fichier : même liste que la politique serveur. */
export const IMAGE_ACCEPT = IMAGE_MIME_TYPES.join(',');
