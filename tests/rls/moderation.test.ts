import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Client } from 'pg';

import {
  closeRlsClient,
  createRlsClient,
  deleteModerationLogs,
  enableRlsSession,
  resetRlsSession,
  setJwtUser,
} from './setup';

const ADMIN = 'd1111111-1111-4111-8111-111111111111';
const ACTEUR = 'd2222222-2222-4222-8222-222222222222';
const MEMBRE = 'd3333333-3333-4333-8333-333333333333';
const EDITEUR = 'd4444444-4444-4444-8444-444444444444';
const FICHE = 'd5555555-5555-4555-8555-555555555555';
const ANNONCE = 'd6666666-6666-4666-8666-666666666666';
const ANNONCE_ATTENTE = 'd8888888-8888-4888-8888-888888888888';
const EVENT = 'd7777777-7777-4777-8777-777777777777';
const CATEGORIE = '10000000-0000-4000-8000-000000000001';
const UIDS = [ADMIN, ACTEUR, MEMBRE, EDITEUR];
const CONTENUS = [ANNONCE, ANNONCE_ATTENTE, EVENT];

async function cleanup(client: Client): Promise<void> {
  await deleteModerationLogs(client, CONTENUS, UIDS);
  await client.query(`delete from public.events where acteur_id = $1`, [FICHE]);
  await client.query(`delete from public.annonces where id = any($1::uuid[])`, [CONTENUS]);
  await client.query(`delete from public.acteurs_culturels where id = $1`, [FICHE]);
  await client.query(`delete from public.users where id = any($1::uuid[])`, [UIDS]);
  await client.query(`delete from auth.users where id = any($1::uuid[])`, [UIDS]);
}

describe('RLS — décision de modération P5.1 (ADR-014)', () => {
  let client: Client;

  beforeAll(async () => {
    client = await createRlsClient();
    await cleanup(client);

    for (const [uid, email, role] of [
      [ADMIN, 'admin.p5@cultura.ao', 'admin'],
      [ACTEUR, 'acteur.p5@cultura.ao', 'acteur'],
      [MEMBRE, 'membre.p5@cultura.ao', 'membre'],
      [EDITEUR, 'editeur.p5@cultura.ao', 'editeur'],
    ] as const) {
      await client.query(
        `insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, last_sign_in_at)
         values ($1, 'authenticated', 'authenticated', $2, 'x', now(), now(), now(), now())
         on conflict (id) do nothing`,
        [uid, email],
      );
      await client.query(
        `insert into public.users (id, nom, email, role, langue_preferee)
         values ($1, $2, $3, $4, 'pt')
         on conflict (id) do nothing`,
        [uid, email, email, role],
      );
    }

    await client.query(
      `insert into public.acteurs_culturels (id, user_id, statut_fiche, nom, type, ville, verified)
       values ($1, $2, 'revendiquee', 'Acteur P5', 'artiste', 'Luanda', false)
       on conflict (id) do nothing`,
      [FICHE, ACTEUR],
    );

    for (const [id, titre] of [
      [ANNONCE, 'Annonce P5 à valider'],
      [ANNONCE_ATTENTE, 'Annonce P5 en attente'],
    ] as const) {
      await client.query(
        `insert into public.annonces (id, acteur_id, titre, contenu, langue, format, origine, statut, published_at, slug, categorie_id, donnees)
         values ($1, $2, $3, 'Contenu fictif de test.', 'pt', 'actualite', 'acteur', 'en_attente', null, $4, $5, '{"date":"2027-01-15"}'::jsonb)
         on conflict (id) do nothing`,
        [id, FICHE, titre, `annonce-p5-${id.slice(0, 8)}`, CATEGORIE],
      );
    }

    await client.query(
      `insert into public.events (id, acteur_id, titre, description, ville, commune, quartier, date_event, slug, origine, statut, categorie_id, contact, prix_kz, gratuit, langue)
       values ($1, $2, 'Événement P5', 'Description fictive.', 'Luanda', 'Luanda Sul', 'Alvalade', now(), 'event-p5', 'acteur', 'en_attente', $3, '+244923000000', 0, true, 'pt')
       on conflict (id) do nothing`,
      [EVENT, FICHE, CATEGORIE],
    );

    await enableRlsSession(client);
  });

  afterAll(async () => {
    await resetRlsSession(client);
    await cleanup(client);
    await closeRlsClient(client);
  });

  const decide = (type: string | null, id: string, action: string | null, motif?: string | null) =>
    client.query('select public.moderate_content($1, $2, $3, $4) as id', [
      type,
      id,
      action,
      motif ?? null,
    ]);

  const statut = async (type: 'annonces' | 'events', id: string): Promise<string> => {
    const result = await client.query(`select statut from public.${type} where id = $1`, [id]);
    return String(result.rows[0]?.statut ?? '');
  };

  const logs = async (contentId: string) => {
    await resetRlsSession(client);
    try {
      return (
        await client.query(
          `select action, raison, admin_id from public.moderation_log where content_id = $1`,
          [contentId],
        )
      ).rows;
    } finally {
      await setJwtUser(client, ADMIN);
    }
  };

  it('refuse la décision aux non-admin, même avec le drapeau transactionnel posé à la main', async () => {
    for (const uid of [MEMBRE, ACTEUR, EDITEUR]) {
      await setJwtUser(client, uid);
      await expect(decide('annonce', ANNONCE_ATTENTE, 'valide')).rejects.toMatchObject({
        code: '42501',
      });
    }
    // Un rôle forgé dans les claims JWT est ignoré : seule la table `users`
    // fait foi, y compris quand le drapeau transactionnel est posé à la main.
    await client.query("select set_config('request.jwt.claims', $1, false)", [
      JSON.stringify({ sub: MEMBRE, role: 'admin', app_metadata: { role: 'admin' } }),
    ]);
    await client.query("select set_config('cultura.annonce_moderation', '1', false)");
    await expect(decide('annonce', ANNONCE_ATTENTE, 'valide')).rejects.toMatchObject({
      code: '42501',
    });
    await client.query("select set_config('cultura.annonce_moderation', '', false)");
    // Le test précédent a remplacé les claims : on rétablit une session qui
    // peut lire les annonces en attente avant de vérifier l'absence d'effet.
    await setJwtUser(client, ADMIN);
    expect(await statut('annonces', ANNONCE_ATTENTE)).toBe('en_attente');
  });

  it('valide une annonce et journalise sans motif', async () => {
    await setJwtUser(client, ADMIN);
    const result = await decide('annonce', ANNONCE, 'valide');
    expect(result.rows[0].id).toBe(ANNONCE);

    await resetRlsSession(client);
    const ligne = await client.query(
      `select statut, published_at from public.annonces where id = $1`,
      [ANNONCE],
    );
    expect(ligne.rows[0].statut).toBe('valide');
    expect(ligne.rows[0].published_at).not.toBeNull();
    await setJwtUser(client, ADMIN);

    expect(await logs(ANNONCE)).toMatchObject([
      { action: 'valide', raison: null, admin_id: ADMIN },
    ]);
  });

  it('refuse un événement avec motif normalisé et sans published_at ajouté', async () => {
    await setJwtUser(client, ADMIN);
    await decide('event', EVENT, 'rejete', '  Hors agenda culturel.  ');
    expect(await statut('events', EVENT)).toBe('rejete');
    expect(await logs(EVENT)).toMatchObject([
      { action: 'rejete', raison: 'Hors agenda culturel.', admin_id: ADMIN },
    ]);

    await resetRlsSession(client);
    const colonnes = await client.query(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'events' and column_name = 'published_at'`,
    );
    expect(colonnes.rows).toHaveLength(0);
    await setJwtUser(client, ADMIN);
  });

  it('refuse une seconde décision sur un contenu déjà traité', async () => {
    await setJwtUser(client, ADMIN);
    await expect(decide('annonce', ANNONCE, 'valide')).rejects.toMatchObject({ code: '23514' });
    await expect(await logs(ANNONCE)).toHaveLength(1);
  });

  it('impose les gardes NULL et le motif au refus (dernière barrière SQL)', async () => {
    await setJwtUser(client, ADMIN);
    await expect(decide('annonce', ANNONCE_ATTENTE, 'rejete')).rejects.toMatchObject({
      code: '23514',
    });
    await expect(decide('annonce', ANNONCE_ATTENTE, 'rejete', '   ')).rejects.toMatchObject({
      code: '23514',
    });
    await expect(
      decide('annonce', ANNONCE_ATTENTE, 'valide', 'note interne'),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(decide(null, ANNONCE_ATTENTE, 'valide')).rejects.toMatchObject({ code: '23514' });
    await expect(decide('annonce', ANNONCE_ATTENTE, null)).rejects.toMatchObject({ code: '23514' });
    expect(await statut('annonces', ANNONCE_ATTENTE)).toBe('en_attente');
  });

  it('journal insertion seule : UPDATE/DELETE interdits même hors RLS, TRUNCATE interdit au client', async () => {
    await setJwtUser(client, ADMIN);
    // Le REVOKE P5.1 refuse UPDATE/DELETE à `authenticated` avant même la RLS :
    // l'accès est refusé par 42501, et non plus seulement masqué par une policy.
    await expect(
      client.query(`update public.moderation_log set raison = 'modifié'`),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(client.query(`delete from public.moderation_log`)).rejects.toMatchObject({
      code: '42501',
    });

    // Le client authentifié ne lit pas le journal : aucune policy SELECT.
    const visibles = await client.query(`select id from public.moderation_log`);
    expect(visibles.rows).toHaveLength(0);
    await expect(client.query(`truncate public.moderation_log`)).rejects.toThrow();

    // En contournant la RLS, le trigger d'immutabilité reste la dernière barrière.
    await resetRlsSession(client);
    await expect(
      client.query(`update public.moderation_log set raison = 'modifié'`),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(client.query(`delete from public.moderation_log`)).rejects.toMatchObject({
      code: '42501',
    });
  });
});
