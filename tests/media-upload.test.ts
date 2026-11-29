import { randomBytes } from 'node:crypto';

import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthError } from '@/lib/auth/errors';
import { authErrorResponse, authJson } from '@/lib/auth/http';
import {
  MAX_IMAGE_PIXELS,
  MAX_UPLOAD_BYTES,
  MAX_WEBP_BYTES,
  type ImageMimeType,
} from '@/lib/media/limits';
import { newStoragePath, prepareImage } from '@/lib/media/upload';

/**
 * P4.5 — pipeline d'upload (ADR-013 §Vérification). Les images sont générées
 * en mémoire avec la biblioth déjà installée : aucun fichier, aucun réseau.
 */

const UID = '11111111-2222-3333-4444-555555555555';

async function encoded(
  mime: Exclude<ImageMimeType, 'image/avif'>,
  width = 160,
  height = 120,
): Promise<Uint8Array> {
  const format = mime.slice(6) as 'webp' | 'png' | 'jpeg';
  const result = await sharp({
    create: { width, height, channels: 3, background: { r: 178, g: 63, b: 40 } },
  })
    [format]()
    .toBuffer();
  return new Uint8Array(result);
}

async function avif(width = 160, height = 120): Promise<Uint8Array> {
  const result = await sharp({
    create: { width, height, channels: 3, background: { r: 178, g: 63, b: 40 } },
  })
    .avif()
    .toBuffer();
  return new Uint8Array(result);
}

/** Bruit par blocs : compressible, mais assez riche pour dépasser un aplat. */
async function noisyPng(width: number, height: number): Promise<Uint8Array> {
  const raw = Buffer.alloc(width * height * 3);
  const block = 16;
  for (let y = 0; y < height; y += block) {
    for (let x = 0; x < width; x += block) {
      const colour = randomBytes(3);
      for (let dy = 0; dy < block && y + dy < height; dy += 1) {
        for (let dx = 0; dx < block && x + dx < width; dx += 1) {
          const offset = ((y + dy) * width + (x + dx)) * 3;
          raw[offset] = colour[0] ?? 0;
          raw[offset + 1] = colour[1] ?? 0;
          raw[offset + 2] = colour[2] ?? 0;
        }
      }
    }
  }
  const result = await sharp(raw, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
  return new Uint8Array(result);
}

function keyOf(error: unknown): string | null {
  return error instanceof AuthError ? error.key : null;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('pipeline d’image WebP (P4.5)', () => {
  it('accepte les quatre formats de la liste blanche et ne rend jamais que du WebP', async () => {
    const inputs: readonly [string, Uint8Array][] = [
      ['image/png', await encoded('image/png')],
      ['image/jpeg', await encoded('image/jpeg')],
      ['image/webp', await encoded('image/webp')],
      ['image/avif', await avif()],
    ];

    for (const [mime, bytes] of inputs) {
      const image = await prepareImage({ bytes, declaredType: mime });
      expect(image.width).toBeGreaterThan(0);
      expect(image.height).toBeGreaterThan(0);
      expect(image.width).toBeLessThanOrEqual(1600);
      expect(image.height).toBeLessThanOrEqual(1600);
      expect(image.bytes.byteLength).toBeLessThanOrEqual(MAX_WEBP_BYTES);
      expect(Buffer.from(image.bytes.slice(0, 4)).toString('ascii')).toBe('RIFF');
      expect(Buffer.from(image.bytes.slice(8, 12)).toString('ascii')).toBe('WEBP');
    }
  });

  it('refuse un MIME hors liste blanche avant tout décodage', async () => {
    const bytes = await encoded('image/png');
    await expect(prepareImage({ bytes, declaredType: 'image/svg+xml' })).rejects.toMatchObject({
      key: 'mediaUpload.error.invalidType',
    });
    await expect(prepareImage({ bytes, declaredType: 'text/plain' })).rejects.toMatchObject({
      key: 'mediaUpload.error.invalidType',
    });
  });

  it('refuse un écart entre le MIME déclaré et les magic bytes', async () => {
    const png = await encoded('image/png');
    await expect(prepareImage({ bytes: png, declaredType: 'image/jpeg' })).rejects.toMatchObject({
      key: 'mediaUpload.error.malformed',
    });
    const webp = await encoded('image/webp');
    await expect(prepareImage({ bytes: webp, declaredType: 'image/png' })).rejects.toMatchObject({
      key: 'mediaUpload.error.malformed',
    });
  });

  it('refuse SVG, HTML et texte même quand ils se déclarent comme image', async () => {
    for (const raw of [
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      '<!doctype html><html><body>piège</body></html>',
      'texte simple',
    ]) {
      const bytes = new Uint8Array(Buffer.from(raw, 'utf8'));
      await expect(prepareImage({ bytes, declaredType: 'image/png' })).rejects.toMatchObject({
        key: 'mediaUpload.error.malformed',
      });
    }
  });

  it('refuse un polyglotte JPEG dont la charge utile est du HTML', async () => {
    const jpeg = await encoded('image/jpeg');
    const polyglot = new Uint8Array(jpeg.byteLength + 80);
    polyglot.set(jpeg, 0);
    polyglot.set(new Uint8Array(Buffer.from('<script>alert(1)</script>')), jpeg.byteLength);
    await expect(
      prepareImage({ bytes: polyglot, declaredType: 'image/jpeg' }),
    ).rejects.toMatchObject({ key: 'mediaUpload.error.malformed' });
  });

  it('refuse tout octet ajouté après la fin déclarée du format', async () => {
    const cases: readonly [Uint8Array, string][] = [
      [await encoded('image/png'), 'image/png'],
      [await encoded('image/webp'), 'image/webp'],
      [await avif(), 'image/avif'],
    ];
    for (const [bytes, declaredType] of cases) {
      const appended = new Uint8Array(bytes.byteLength + 4);
      appended.set(bytes, 0);
      appended.set(new Uint8Array(Buffer.from('<bgt')), bytes.byteLength);
      await expect(prepareImage({ bytes: appended, declaredType })).rejects.toMatchObject({
        key: 'mediaUpload.error.malformed',
      });
    }
  });

  it('refuse un WebP tronqué : la taille RIFF ne correspond pas aux octets', async () => {
    const webp = await encoded('image/webp');
    const truncated = webp.slice(0, webp.byteLength - 8);
    await expect(
      prepareImage({ bytes: truncated, declaredType: 'image/webp' }),
    ).rejects.toMatchObject({ key: 'mediaUpload.error.malformed' });
  });

  it('refuse une entrée au-dessus de 8 Mio sans décodage', async () => {
    const bytes = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    await expect(prepareImage({ bytes, declaredType: 'image/png' })).rejects.toMatchObject({
      status: 413,
      key: 'mediaUpload.error.tooLarge',
    });
  });

  it('refuse une bombe de décompression (PNG valide de 16 Mpx)', async () => {
    // PNG parfaitement formé, mais 4000 × 4000 = 16 Mpx > 12 Mpx : le garde
    // `limitInputPixels` est seul en cause, pas la structure du fichier.
    const bytes = await encoded('image/png', 4000, 4000);
    const metadata = await sharp(bytes).metadata();
    expect((metadata.width ?? 0) * (metadata.height ?? 0)).toBeGreaterThan(MAX_IMAGE_PIXELS);

    let caught: unknown = null;
    try {
      await prepareImage({ bytes, declaredType: 'image/png' });
    } catch (error) {
      caught = error;
    }
    expect(keyOf(caught)).toBe('mediaUpload.error.malformed');
  });

  it('réduit une image bruitée sous le plafond de 200 Ko', async () => {
    const image = await prepareImage({
      bytes: await noisyPng(1600, 1600),
      declaredType: 'image/png',
    });
    expect(image.bytes.byteLength).toBeLessThanOrEqual(MAX_WEBP_BYTES);
    expect(image.width).toBe(1600);
    expect(image.height).toBe(1600);
  });

  it('génère un chemin imprévisible, sans nom de fichier client', () => {
    const path = newStoragePath(UID);
    expect(path).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f-]{36}\.webp$/i,
    );
    expect(path.startsWith(`${UID}/`)).toBe(true);
    expect(path).not.toContain('photo');
    expect(() => newStoragePath('../evil')).toThrow(AuthError);
  });

  it('ne journalise ni octets, ni erreur, ni chemin', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await prepareImage({ bytes: await encoded('image/png'), declaredType: 'image/png' });
    await prepareImage({ bytes: new Uint8Array([1, 2, 3]), declaredType: 'image/png' }).catch(
      () => undefined,
    );
    newStoragePath(UID);
    expect(spy).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});

describe('en-têtes de la route média (ADR-013 §7)', () => {
  it('applique no-store, no-referrer et nosniff sur succès, 413 et 429', () => {
    const responses = [
      authJson({ ok: true }),
      authErrorResponse(new AuthError(413, 'mediaUpload.error.tooLarge')),
      authErrorResponse(new AuthError(429, 'mediaUpload.error.tooManyRequests', 3600)),
    ];
    for (const response of responses) {
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('referrer-policy')).toBe('no-referrer');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    }
  });
});
