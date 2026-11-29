import { randomUUID } from 'node:crypto';

import { describe, expect, it, vi } from 'vitest';

import {
  filterOwnedStoragePaths,
  listUploadPaths,
  removeStorageObjects,
  type AccountAdmin,
} from '@/lib/account/data';
import { AuthError } from '@/lib/auth/errors';

/**
 * P4.5 — cycle de vie des objets d'aperçu (ADR-013 §9). Le client Storage est
 * remplacé par un bouchon : la pagination, l'échec fermé et le filtre de
 * propriété sont prouvés sans réseau, en complément du test distant réel.
 */

const USER = randomUUID();
const OTHER = randomUUID();
const FICHE = randomUUID();
const ANNONCE = randomUUID();
const EVENT = randomUUID();

function fakeAdmin(list: ReturnType<typeof vi.fn>, remove = vi.fn()) {
  return {
    admin: {
      storage: {
        from: () => ({ list, remove }),
      },
    } as unknown as AccountAdmin,
    remove,
  };
}

function page(from: number, count: number): { readonly name: string }[] {
  return Array.from({ length: count }, (_, index) => ({ name: `${from + index}.webp` }));
}

describe('cycle de vie des objets d’aperçu (P4.5)', () => {
  it('pagine au-delà de 200 objets, rejette les noms hostiles et supprime exactement la liste', async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({ data: page(0, 200), error: null })
      .mockResolvedValueOnce({
        data: [
          ...page(200, 5),
          { name: '../victime.webp' },
          { name: 'evil%2fsecret.webp' },
          { name: 'x?token=abc' },
        ],
        error: null,
      });
    const { admin, remove } = fakeAdmin(list);

    const paths = await listUploadPaths(admin, USER);
    expect(paths).toHaveLength(205);
    expect(paths).toContain(`${USER}/204.webp`);
    expect(paths.some((path) => !path.startsWith(`${USER}/`))).toBe(false);
    expect(paths.some((path) => path.includes('victime') || path.includes('secret'))).toBe(false);
    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenNthCalledWith(
      1,
      `${USER}/`,
      expect.objectContaining({ limit: 200, offset: 0 }),
    );
    expect(list).toHaveBeenNthCalledWith(
      2,
      `${USER}/`,
      expect.objectContaining({ limit: 200, offset: 200 }),
    );

    remove.mockResolvedValueOnce({ error: null });
    await removeStorageObjects(admin, paths);
    expect(remove).toHaveBeenCalledWith(paths);
  });

  it('échoue fermé sur une erreur de listing, sans jamais supprimer le compte', async () => {
    const list = vi.fn().mockResolvedValue({ data: null, error: new Error('indisponible') });
    const { admin, remove } = fakeAdmin(list);
    await expect(listUploadPaths(admin, USER)).rejects.toMatchObject({
      status: 400,
      key: 'auth.error.generic',
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it('refuse une pagination tronquée à 50 pages pleines', async () => {
    const list = vi.fn().mockResolvedValue({ data: page(0, 200), error: null });
    const { admin } = fakeAdmin(list);
    await expect(listUploadPaths(admin, USER)).rejects.toBeInstanceOf(AuthError);
    expect(list).toHaveBeenCalledTimes(50);
  });

  it('refuse un identifiant de compte invalide', async () => {
    const list = vi.fn();
    const { admin } = fakeAdmin(list);
    await expect(listUploadPaths(admin, '../../evil')).rejects.toBeInstanceOf(AuthError);
    expect(list).not.toHaveBeenCalled();
  });

  it('ne supprime que les chemins appartenant au compte', () => {
    const allowed = [
      `${USER}/aperçu.webp`,
      `users/${USER}/photo.webp`,
      `acteurs/${FICHE}/photo.webp`,
      `annonces/${ANNONCE}/image.webp`,
      `events/${EVENT}/image.webp`,
    ];
    const hostile = [
      `${OTHER}/aperçu.webp`,
      `users/${OTHER}/photo.webp`,
      `acteurs/${OTHER}/photo.webp`,
      `annonces/${OTHER}/image.webp`,
      `events/${OTHER}/image.webp`,
      'acteurs/pas-un-uuid/photo.webp',
      'uploads/photo.webp',
    ];
    expect(
      filterOwnedStoragePaths([...allowed, ...hostile], {
        userId: USER,
        ficheIds: [FICHE],
        annonceIds: [ANNONCE],
        eventIds: [EVENT],
      }),
    ).toEqual(allowed);
    expect(
      filterOwnedStoragePaths([`${USER}/x.webp`], {
        userId: '../../evil',
        ficheIds: [],
        annonceIds: [],
        eventIds: [],
      }),
    ).toEqual([]);
  });
});
