import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  allowedOrigin: true,
  allowedRate: true,
  profile: {
    id: '11111111-2222-3333-4444-555555555555',
    email: 'acteur@example.test',
    role: 'acteur' as const,
    langue_preferee: 'fr' as const,
    emailConfirmedAt: null as string | null,
  },
  uploads: [] as { path: string; options: Record<string, unknown> }[],
  signedUrl: 'https://project.supabase.co/storage/v1/object/sign/cultura-media/a/b.webp?token=x',
}));

vi.mock('@/lib/auth/session', () => ({
  currentProfile: vi.fn(async () => state.profile),
}));
vi.mock('@/lib/auth/origin', () => ({
  isAllowedPostOrigin: vi.fn(() => state.allowedOrigin),
}));
vi.mock('@/lib/auth/rate-limit', () => ({
  consumeRateLimit: vi.fn(async () => state.allowedRate),
  rateLimitKey: vi.fn(() => 'opaque'),
}));
vi.mock('@/lib/auth/clients', () => ({
  authAdminClient: vi.fn(() => ({
    storage: {
      from: () => ({
        upload: vi.fn(async (path: string, _bytes: unknown, options: Record<string, unknown>) => {
          state.uploads.push({ path, options });
          return { error: null };
        }),
        createSignedUrl: vi.fn(async () => ({ data: { signedUrl: state.signedUrl }, error: null })),
      }),
    },
  })),
}));

import { POST } from '@/app/api/media/upload/route.web';

/**
 * P4.5 — handlers réels de la route (ADR-013 §7). Les dépendances d'infrastructure
 * sont des bouchons, mais le corps multipart, la borne de flux, le pipeline et
 * les réponses sont exécutés pour de vrai.
 */

const ORIGIN = 'https://cultura.test';
const HEADERS = ['cache-control', 'referrer-policy', 'x-content-type-options'] as const;

function assertHeaders(response: Response): void {
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  expect(HEADERS).toHaveLength(3);
}

async function pngBody(): Promise<FormData> {
  const bytes = await sharp({
    create: { width: 12, height: 8, channels: 3, background: { r: 178, g: 63, b: 40 } },
  })
    .png()
    .toBuffer();
  const form = new FormData();
  form.append('file', new File([new Uint8Array(bytes)], 'photo.png', { type: 'image/png' }));
  return form;
}

function fileRequest(form: FormData): Request {
  return new Request(`${ORIGIN}/api/media/upload`, {
    method: 'POST',
    headers: { origin: ORIGIN },
    body: form,
  });
}

beforeEach(() => {
  state.allowedOrigin = true;
  state.allowedRate = true;
  state.uploads.length = 0;
});

describe('route POST /api/media/upload (P4.5)', () => {
  it('répond 200 avec un chemin généré, une URL signée et les en-têtes', async () => {
    const response = await POST(fileRequest(await pngBody()));
    expect(response.status).toBe(200);
    assertHeaders(response);
    const body = (await response.json()) as {
      path: string;
      previewUrl: string;
      expiresIn: number;
      width: number;
      height: number;
    };
    expect(body.path).toMatch(new RegExp(`^${state.profile.id}/[0-9a-f-]{36}\\.webp$`, 'i'));
    expect(body.previewUrl).toBe(state.signedUrl);
    expect(body.expiresIn).toBe(300);
    expect(body.width).toBe(12);
    expect(body.height).toBe(8);
    expect(state.uploads).toHaveLength(1);
    expect(state.uploads[0]?.options).toMatchObject({
      contentType: 'image/webp',
      cacheControl: '0',
    });
  });

  it('répond 413 sur Content-Length annoncé hors limite, sans décodage', async () => {
    const request = new Request(`${ORIGIN}/api/media/upload`, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-length': '90000000' },
      body: 'court',
    });
    const response = await POST(request);
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ errorKey: 'mediaUpload.error.tooLarge' });
    assertHeaders(response);
    expect(state.uploads).toHaveLength(0);
  });

  it('répond 413 sur un flux sans Content-Length qui dépasse 8 Mio', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let index = 0; index < 9; index += 1) {
          controller.enqueue(new Uint8Array(1024 * 1024));
        }
        controller.close();
      },
    });
    const request = new Request(`${ORIGIN}/api/media/upload`, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'multipart/form-data; boundary=x' },
      body: stream,
      // Node/undici exige le mode half pour un corps streamé.
      ...({ duplex: 'half' } as Record<string, string>),
    });
    const response = await POST(request);
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ errorKey: 'mediaUpload.error.tooLarge' });
    assertHeaders(response);
    expect(state.uploads).toHaveLength(0);
  });

  it('répond 429 avec la clé plurielle et le compteur', async () => {
    state.allowedRate = false;
    const response = await POST(fileRequest(await pngBody()));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      errorKey: 'mediaUpload.error.tooManyRequests',
      count: 3600,
    });
    assertHeaders(response);
    expect(state.uploads).toHaveLength(0);
  });

  it('répond 403 sur une origine refusée', async () => {
    state.allowedOrigin = false;
    const response = await POST(fileRequest(await pngBody()));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ errorKey: 'auth.error.generic' });
    assertHeaders(response);
  });

  it('ne journalise ni chemin signé ni contenu de requête', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await POST(fileRequest(await pngBody()));
    expect(spy).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    spy.mockRestore();
    warn.mockRestore();
    error.mockRestore();
  });
});
