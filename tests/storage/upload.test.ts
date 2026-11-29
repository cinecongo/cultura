import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { listUploadPaths, purgeAccountRateLimits, removeStorageObjects } from '@/lib/account/data';
import { rateLimitKey } from '@/lib/auth/rate-limit';
import type { Database } from '@/lib/supabase/types';

/**
 * P4.5 — preuve réelle contre le bucket privé (ADR-013 §Vérification).
 * La clé de service n'est utilisée que côté test : jamais exposée, jamais
 * affichée. L'objet est supprimé dans un `finally`, même en cas d'échec.
 * Aucune URL signée n'est journalisée.
 */

const ENV_FILE = join(process.cwd(), '.env.local');

function loadEnv(): void {
  if (!existsSync(ENV_FILE)) return;
  for (const line of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z_]+)=(.*)$/);
    if (match && process.env[match[1] as string] === undefined) {
      process.env[match[1] as string] = match[2];
    }
  }
}

loadEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const BUCKET = 'cultura-media';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('upload réel et cycle de vie (P4.5)', () => {
  it('téléverse un WebP, signe l’aperçu, puis ne laisse aucun reliquat', async () => {
    const admin = createClient<Database>(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const userId = randomUUID();
    const path = `${userId}/${randomUUID()}.webp`;
    const bytes = await sharp({
      create: { width: 12, height: 8, channels: 3, background: { r: 178, g: 63, b: 40 } },
    })
      .webp()
      .toBuffer();

    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      const uploaded = await admin.storage.from(BUCKET).upload(path, bytes, {
        contentType: 'image/webp',
        cacheControl: '0',
        upsert: false,
      });
      expect(uploaded.error).toBeNull();

      const signed = await admin.storage.from(BUCKET).createSignedUrl(path, 300);
      expect(signed.error).toBeNull();
      expect(typeof signed.data?.signedUrl).toBe('string');
      const response = await fetch(signed.data?.signedUrl ?? 'https://invalid.test/');
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('image/webp');
      expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(0);
      expect(log).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();

      const listed = await listUploadPaths(admin, userId);
      expect(listed).toContain(path);
      await removeStorageObjects(admin, listed);
      expect(await listUploadPaths(admin, userId)).toEqual([]);

      const email = `upload-test-${userId}@example.test`;
      await purgeAccountRateLimits(admin, { id: userId, email });
      const key = rateLimitKey('mediaUpload', userId);
      const remaining = await admin.from('auth_rate_limits').select('key').eq('key', key);
      expect(remaining.error).toBeNull();
      expect(remaining.data?.length ?? 0).toBe(0);
    } finally {
      await removeStorageObjects(admin, [path]);
    }
  });

  it('laisse la configuration du bucket privé inchangée', async () => {
    const response = await fetch(`${url}/storage/v1/bucket/${BUCKET}`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
    expect(response.status).toBe(200);
    const bucket = (await response.json()) as {
      public: boolean;
      file_size_limit: number;
      allowed_mime_types: string[];
    };
    expect(bucket.public).toBe(false);
    expect(bucket.file_size_limit).toBe(10_485_760);
    expect(bucket.allowed_mime_types).toEqual(
      expect.arrayContaining(['image/webp', 'image/png', 'image/jpeg', 'image/avif']),
    );
  });
});
