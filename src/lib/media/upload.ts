import 'server-only';

import { randomUUID } from 'node:crypto';

import sharp from 'sharp';

import { AuthError } from '@/lib/auth/errors';
import { isUuid } from '@/lib/ids';

import {
  isImageMimeType,
  MAX_IMAGE_EDGE,
  MAX_IMAGE_PIXELS,
  MAX_UPLOAD_BYTES,
  MAX_WEBP_BYTES,
  type ImageMimeType,
} from './limits';

/**
 * P4.5 — pipeline d'image téléversée (ADR-013 §1).
 *
 * Fonction pure : aucun accès réseau, aucun nom de fichier client, aucune
 * journalisation. Le MIME déclaré n'est qu'une indication ; la décision est
 * prise sur les octets (magic bytes et encadrement complet), puis confirmée
 * sur les métadonnées libvips et sur la sortie WebP elle-même.
 */

export type PreparedImage = {
  readonly bytes: Uint8Array;
  readonly width: number;
  readonly height: number;
};

const QUALITIES = [82, 74, 66, 58] as const;

function startsWith(bytes: Uint8Array, offset: number, expected: readonly number[]): boolean {
  if (offset < 0 || offset + expected.length > bytes.length) return false;
  return expected.every((byte, index) => bytes[offset + index] === byte);
}

function ascii(bytes: Uint8Array, offset: number, expected: string): boolean {
  if (offset < 0 || offset + expected.length > bytes.length) return false;
  for (let index = 0; index < expected.length; index += 1) {
    if (bytes[offset + index] !== expected.charCodeAt(index)) return false;
  }
  return true;
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** Empreinte binaire stricte, avant tout décodage par libvips. */
function matchesSignature(bytes: Uint8Array, mime: ImageMimeType): boolean {
  switch (mime) {
    case 'image/png':
      return startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/jpeg':
      return startsWith(bytes, 0, [0xff, 0xd8, 0xff]);
    case 'image/webp':
      return ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP');
    case 'image/avif':
      return ascii(bytes, 4, 'ftyp') && (ascii(bytes, 8, 'avif') || ascii(bytes, 8, 'avis'));
  }
}

/**
 * Refuse tout octet ajouté après la fin du format : un polyglotte JPEG/HTML
 * n'est pas « neutralisé » puis réencodé, il est rejeté (ADR-013 §1).
 */
function hasExactFraming(bytes: Uint8Array, mime: ImageMimeType): boolean {
  switch (mime) {
    case 'image/png':
      return startsWith(
        bytes,
        bytes.length - 12,
        [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82],
      );
    case 'image/jpeg':
      return (
        bytes.length >= 4 && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9
      );
    case 'image/webp': {
      if (!matchesSignature(bytes, mime)) return false;
      return viewOf(bytes).getUint32(4, true) === bytes.length - 8;
    }
    case 'image/avif': {
      const view = viewOf(bytes);
      let offset = 0;
      let sawMeta = false;
      while (offset + 8 <= bytes.length) {
        const size = view.getUint32(offset);
        if (size < 8 || offset + size > bytes.length) return false;
        if (ascii(bytes, offset + 4, 'meta')) sawMeta = true;
        offset += size;
      }
      return offset === bytes.length && sawMeta;
    }
  }
}

function matchesDecodedFormat(mime: ImageMimeType, format: string | undefined): boolean {
  if (mime === 'image/avif') return format === 'avif' || format === 'heif';
  return format === mime.slice('image/'.length);
}

function invalidType(): AuthError {
  return new AuthError(400, 'mediaUpload.error.invalidType');
}

function malformed(): AuthError {
  return new AuthError(400, 'mediaUpload.error.malformed');
}

/**
 * Convertit une image acceptée en un WebP unique, borné à 200 Ko et 1600 px.
 * Une entrée invalide lève `AuthError` : la route ne renvoie que sa clé i18n.
 */
export async function prepareImage(input: {
  readonly bytes: Uint8Array;
  readonly declaredType: string;
}): Promise<PreparedImage> {
  const { bytes, declaredType } = input;

  if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new AuthError(413, 'mediaUpload.error.tooLarge');
  }
  if (!isImageMimeType(declaredType)) throw invalidType();
  if (!matchesSignature(bytes, declaredType) || !hasExactFraming(bytes, declaredType)) {
    throw malformed();
  }

  const options = {
    limitInputPixels: MAX_IMAGE_PIXELS,
    failOn: 'error' as const,
    animated: false,
  };

  let source;
  try {
    source = await sharp(bytes, options).metadata();
  } catch {
    throw malformed();
  }
  if (
    source.width === undefined ||
    source.height === undefined ||
    source.width < 1 ||
    source.height < 1 ||
    source.width * source.height > MAX_IMAGE_PIXELS ||
    !matchesDecodedFormat(declaredType, source.format) ||
    (source.pages !== undefined && source.pages > 1)
  ) {
    throw malformed();
  }

  // Un seul décodage : chaque palier de qualité clone le pipeline déjà ouvert.
  const pipeline = (() => {
    try {
      return sharp(bytes, options).rotate().resize({
        width: MAX_IMAGE_EDGE,
        height: MAX_IMAGE_EDGE,
        fit: 'inside',
        withoutEnlargement: true,
      });
    } catch {
      throw malformed();
    }
  })();

  for (const quality of QUALITIES) {
    let result;
    try {
      result = await pipeline
        .clone()
        .webp({ quality, effort: 4 })
        .toBuffer({ resolveWithObject: true });
    } catch {
      throw malformed();
    }

    const { data, info } = result;
    const output = new Uint8Array(data);
    if (
      info.format !== 'webp' ||
      info.width < 1 ||
      info.height < 1 ||
      info.width > MAX_IMAGE_EDGE ||
      info.height > MAX_IMAGE_EDGE ||
      !hasExactFraming(output, 'image/webp')
    ) {
      throw malformed();
    }
    if (output.byteLength <= MAX_WEBP_BYTES) {
      return { bytes: output, width: info.width, height: info.height };
    }
  }

  throw new AuthError(413, 'mediaUpload.error.tooLarge');
}

/**
 * Chemin du bucket : `{user_id}/{uuid}.webp`. Le préfixe vient de la session
 * relu en base (ADR-013 §3), jamais du nom de fichier reçu.
 */
export function newStoragePath(userId: string): string {
  if (!isUuid(userId)) throw new AuthError(400, 'auth.error.generic');
  return `${userId}/${randomUUID()}.webp`;
}
