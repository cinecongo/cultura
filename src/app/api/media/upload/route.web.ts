import { z } from 'zod';

import { AuthError } from '@/lib/auth/errors';
import { canAccessSpace, spaceAccessError } from '@/lib/auth/guard';
import { authAdminClient } from '@/lib/auth/clients';
import { authErrorResponse, authJson } from '@/lib/auth/http';
import { isAllowedPostOrigin } from '@/lib/auth/origin';
import { consumeRateLimit } from '@/lib/auth/rate-limit';
import { currentProfile } from '@/lib/auth/session';
import {
  MAX_UPLOAD_BYTES,
  MULTIPART_OVERHEAD_BYTES,
  PREVIEW_URL_SECONDS,
  UPLOAD_RATE_LIMIT,
} from '@/lib/media/limits';
import { newStoragePath, prepareImage } from '@/lib/media/upload';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'cultura-media';
const MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD_BYTES;

/**
 * Lit le corps multipart avec une borne réelle sur les octets : l'en-tête
 * `Content-Length` est indicatif et peut être absent, donc le flux est compté
 * pendant la lecture et abandonné dès dépassement.
 */
async function readBoundedFile(request: Request): Promise<File> {
  const declaredLength = Number(request.headers.get('content-length') ?? Number.NaN);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
    throw new AuthError(413, 'mediaUpload.error.tooLarge');
  }

  const reader = request.body?.getReader();
  if (!reader) throw new AuthError(400, 'mediaUpload.error.malformed');

  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_REQUEST_BYTES) {
      await reader.cancel();
      throw new AuthError(413, 'mediaUpload.error.tooLarge');
    }
    chunks.push(value);
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let form: FormData;
  try {
    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.startsWith('multipart/form-data')) {
      throw new Error('invalid content type');
    }
    form = await new Response(body, { headers: { 'content-type': contentType } }).formData();
  } catch {
    throw new AuthError(400, 'mediaUpload.error.malformed');
  }

  const files = form.getAll('file');
  const parsed = z.object({ file: z.instanceof(File) }).safeParse({ file: files[0] });
  if (files.length !== 1 || !parsed.success) {
    throw new AuthError(400, 'mediaUpload.error.invalidType');
  }
  return parsed.data.file;
}

/** Upload d'image pour aperçu immédiat (ADR-013). Aucune écriture en base. */
export async function POST(request: Request) {
  try {
    if (!isAllowedPostOrigin(request)) {
      throw new AuthError(403, 'auth.error.generic');
    }

    const profile = await currentProfile();
    if (!profile) throw spaceAccessError(null);
    if (!canAccessSpace(profile.role, 'actorSpace')) {
      throw spaceAccessError(profile.role);
    }
    if (!(await consumeRateLimit('mediaUpload', profile.id, UPLOAD_RATE_LIMIT, 3600))) {
      throw new AuthError(429, 'mediaUpload.error.tooManyRequests', 3600);
    }

    const file = await readBoundedFile(request);
    const image = await prepareImage({
      bytes: new Uint8Array(await file.arrayBuffer()),
      declaredType: file.type,
    });

    const path = newStoragePath(profile.id);
    const admin = authAdminClient();
    const { error: uploadError } = await admin.storage.from(BUCKET).upload(path, image.bytes, {
      contentType: 'image/webp',
      // L'URL signée expire dans 5 min : l'objet ne doit pas être mis en cache.
      cacheControl: '0',
      upsert: false,
    });
    if (uploadError) throw new AuthError(400, 'auth.error.generic');

    const { data, error: signError } = await admin.storage
      .from(BUCKET)
      .createSignedUrl(path, PREVIEW_URL_SECONDS);
    if (signError || !data?.signedUrl) throw new AuthError(400, 'auth.error.generic');

    return authJson({
      path,
      previewUrl: data.signedUrl,
      expiresIn: PREVIEW_URL_SECONDS,
      width: image.width,
      height: image.height,
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
