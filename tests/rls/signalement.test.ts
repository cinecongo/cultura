import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Client } from 'pg';

import {
  closeRlsClient,
  createRlsClient,
  deleteModerationLogs,
  enableRlsSession,
  resetRlsSession,
  setAnonSession,
  setJwtUser,
} from './setup';

/** P5.3 — file de signalements (ADR-016), preuves RLS en base distante. */
const ADMIN = 'f1111111-1111-4111-8111-111111111111';
const MEMBRE = 'f2222222-2222-4222-8222-222222222222';
const ACTEUR = 'f3333333-3333-4333-8333-333333333333';
const EDITEUR = 'f4444444-4444-4444-8444-444444444444';
const INCONNU = 'f5555555-5555-4555-8555-555555555555';
const FICHE = 'f5111111-5111-4111-8111-511111111111';
const CATEGORIE = '10000000-0000-4000-8000-000000000001';
const ANNONCE = 'f6111111-6111-4111-8111-611111111111';
const ANNONCE_ATTENTE = 'f6211111-6211-4211-8211-621111111111';
const EVENT = 'f7111111-7111-4111-8111-711111111111';
const EVENT_ATTENTE = 'f7211111-7211-4211-8211-721111111111';
const UIDS = [ADMIN, MEMBRE, ACTEUR, EDITEUR];
const TARGETS = [ANNONCE, ANNONCE_ATTENTE, EVENT, EVENT_ATTENTE];

async function cleanup(client: Client): Promise<void> {
  await deleteModerationLogs(client, TARGETS, UIDS);
  await client.query(
    `delete from public.signalements where annonce_id = any($1::uuid[])
     or event_id = any($1::uuid[]) or user_id = any($2::uuid[])`,
    [TARGETS, UIDS],
  );
  await client.query(`delete from public.events where id = any($1::uuid[])`, [TARGETS]);
  await client.query(`delete from public.annonces where id = any($1::uuid[])`, [TARGETS]);
  await client.query(`delete from public.acteurs_culturels where id = $1`, [FICHE]);
  await client.query(`delete from public.users where id = any($1::uuid[])`, [UIDS]);
  await client.query(`delete from auth.users where id = any($1::uuid[])`, [UIDS]);
}

async function asService(client: Client): Promise<void> {
  await resetRlsSession(client);
  await client.query("select set_config('request.jwt.claims', '{}', false)");
  await client.query('set role service_role');
}

const cree = (
  client: Client,
  annonceId: string | null,
  eventId: string | null,
  motif: string,
  userId: string | null,
) =>
  client.query('select public.create_signalement($1, $2, $3, $4) as id', [
    annonceId,
    eventId,
    motif,
    userId,
  ]);

const traite = (client: Client, id: string | null, motif: string | null) =>
  client.query('select public.traiter_signalement($1, $2) as id', [id, motif]);

async function etat(client: Client, id: string) {
  await resetRlsSession(client);
  try {
    const result = await client.query(
      `select statut, motif, user_id, annonce_id, event_id from public.signalements where id = $1`,
      [id],
    );
    return result.rows[0] as
      | {
          statut: string;
          motif: string;
          user_id: string | null;
          annonce_id: string | null;
          event_id: string | null;
        }
      | undefined;
  } finally {
    await setJwtUser(client, ADMIN);
  }
}

async function journal(client: Client, contentId: string) {
  await resetRlsSession(client);
  try {
    return (
      await client.query(
        `select action, raison, admin_id, content_type from public.moderation_log where content_id = $1`,
        [contentId],
      )
    ).rows;
  } finally {
    await setJwtUser(client, ADMIN);
  }
}

describe('RLS — file de signalements P5.3 (ADR-016)', () => {
  let client: Client;

  beforeAll(async () => {
    client = await createRlsClient();
    await cleanup(client);

    for (const [uid, email, role] of [
      [ADMIN, 'admin.p53@cultura.ao', 'admin'],
      [MEMBRE, 'membre.p53@cultura.ao', 'membre'],
      [ACTEUR, 'acteur.p53@cultura.ao', 'acteur'],
      [EDITEUR, 'editeur.p53@cultura.ao', 'editeur'],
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
      `insert into public.acteurs_culturels (id, user_id, statut_fiche, nom, type, ville, commune)
       values ($1, $2, 'revendiquee', 'Acteur P5.3', 'artiste', 'Luanda', 'Cazenga')
       on conflict (id) do nothing`,
      [FICHE, ACTEUR],
    );
    await client.query(
      `insert into public.annonces
         (id, acteur_id, titre, contenu, format, langue, categorie_id, donnees, slug, origine, statut)
       values
         ($1, $3, 'Anúncio válido P5.3', 'Conteúdo', 'annonce_officielle', 'pt', $4,
          '{"date":"2027-01-01"}'::jsonb, 'p53-valido', 'acteur', 'valide'),
         ($2, $3, 'Anúncio pendente P5.3', 'Conteúdo', 'annonce_officielle', 'pt', $4,
          '{"date":"2027-01-02"}'::jsonb, 'p53-pendente', 'acteur', 'en_attente')
       on conflict (id) do nothing`,
      [ANNONCE, ANNONCE_ATTENTE, FICHE, CATEGORIE],
    );
    await client.query(
      `insert into public.events
         (id, acteur_id, titre, ville, commune, date_event, categorie_id,
          prix_kz, gratuit, slug, origine, langue, statut)
       values
         ($1, $3, 'Evento válido P5.3', 'Luanda', 'Cazenga', now(), $4,
          0, true, 'p53-evento-valido', 'acteur', 'pt', 'valide'),
         ($2, $3, 'Evento pendente P5.3', 'Luanda', 'Cazenga', now(), $4,
          0, true, 'p53-evento-pendente', 'acteur', 'pt', 'en_attente')
       on conflict (id) do nothing`,
      [EVENT, EVENT_ATTENTE, FICHE, CATEGORIE],
    );

    await enableRlsSession(client);
  });

  afterAll(async () => {
    await resetRlsSession(client);
    await cleanup(client);
    await closeRlsClient(client);
  });

  it('refuse l’appel direct de create_signalement à anon et authenticated', async () => {
    await setAnonSession(client);
    await expect(cree(client, ANNONCE, null, 'Motif', null)).rejects.toMatchObject({
      code: '42501',
    });
    for (const uid of [MEMBRE, ACTEUR, EDITEUR, ADMIN]) {
      await setJwtUser(client, uid);
      await expect(cree(client, ANNONCE, null, 'Motif', uid)).rejects.toMatchObject({
        code: '42501',
      });
    }
  });

  it('impose cible unique, motif borné, cible valide et signalleur existant', async () => {
    await asService(client);
    await expect(cree(client, null, null, 'Motif', null)).rejects.toMatchObject({ code: '23514' });
    await expect(cree(client, ANNONCE, EVENT, 'Motif', null)).rejects.toMatchObject({
      code: '23514',
    });
    await expect(cree(client, ANNONCE, null, '   ', null)).rejects.toMatchObject({ code: '23514' });
    await expect(cree(client, ANNONCE, null, 'x'.repeat(1001), null)).rejects.toMatchObject({
      code: '23514',
    });
    await expect(
      cree(client, 'f8999999-9999-4999-8999-999999999999', null, 'Motif', null),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(cree(client, ANNONCE_ATTENTE, null, 'Motif', null)).rejects.toMatchObject({
      code: '23514',
    });
    await expect(cree(client, null, EVENT_ATTENTE, 'Motif', null)).rejects.toMatchObject({
      code: '23514',
    });
    await expect(cree(client, ANNONCE, null, 'Motif', INCONNU)).rejects.toMatchObject({
      code: '23514',
    });
  });

  it('crée pour un anonyme et pour un membre, en dérivant statut et motif', async () => {
    await asService(client);
    const anonyme = await cree(client, ANNONCE, null, '  Signalement anonyme  ', null);
    const idAnonyme = anonyme.rows[0].id as string;
    expect(idAnonyme).toBeTruthy();
    expect(await etat(client, idAnonyme)).toMatchObject({
      statut: 'ouvert',
      motif: 'Signalement anonyme',
      user_id: null,
      annonce_id: ANNONCE,
    });

    // `etat` repasse en session authentifiée : on revient en service_role pour
    // chaque appel RPC de création, comme le fait la route en production.
    await asService(client);
    const connecte = await cree(client, null, EVENT, 'Signalement connecté', MEMBRE);
    const idConnecte = connecte.rows[0].id as string;
    expect(await etat(client, idConnecte)).toMatchObject({
      statut: 'ouvert',
      user_id: MEMBRE,
      event_id: EVENT,
    });

    await asService(client);
    // Un signalement anonyme n'est pas dédupliqué (NULL distinct) : la limite
    // de débit de la route est la seule barrière (dette documentée ADR-016).
    await expect(cree(client, ANNONCE, null, 'Doublon anonyme', null)).resolves.toBeTruthy();
    // L'index unique porte sur (user_id, annonce_id) : le premier signalement
    // connecté sur cette annonce est créé avant de tester le doublon.
    await expect(
      cree(client, ANNONCE, null, 'Premier signalement connecté annonce', MEMBRE),
    ).resolves.toBeTruthy();
    await expect(cree(client, ANNONCE, null, 'Doublon connecté', MEMBRE)).rejects.toMatchObject({
      code: '23505',
    });

    await setJwtUser(client, ADMIN);
    expect(
      (
        await client.query(`select id from public.signalements where id = any($1::uuid[])`, [
          [idAnonyme, idConnecte],
        ])
      ).rows,
    ).toHaveLength(2);
  });

  it('réserve la lecture à l’équipe et conserve la lecture propre', async () => {
    await asService(client);
    const propre = await cree(client, ANNONCE, null, 'Signalement de l’acteur', ACTEUR);
    const idPropre = propre.rows[0].id as string;

    await setJwtUser(client, ADMIN);
    expect(
      (await client.query(`select id from public.signalements where id = $1`, [idPropre])).rows,
    ).toHaveLength(1);

    await setJwtUser(client, ACTEUR);
    expect(
      (await client.query(`select id from public.signalements where id = $1`, [idPropre])).rows,
    ).toHaveLength(1);

    for (const uid of [MEMBRE, EDITEUR]) {
      await setJwtUser(client, uid);
      expect(
        (await client.query(`select id from public.signalements where id = $1`, [idPropre])).rows,
      ).toHaveLength(0);
    }
  });

  it('refuse le traitement aux non-admin, y compris avec des claims forgés', async () => {
    await asService(client);
    const cible = await cree(client, null, EVENT, 'À traiter', null);
    const id = cible.rows[0].id as string;

    for (const uid of [MEMBRE, ACTEUR, EDITEUR]) {
      await setJwtUser(client, uid);
      await expect(traite(client, id, 'Motif')).rejects.toMatchObject({ code: '42501' });
    }
    await client.query("select set_config('request.jwt.claims', $1, false)", [
      JSON.stringify({ sub: MEMBRE, role: 'admin', app_metadata: { role: 'admin' } }),
    ]);
    await expect(traite(client, id, 'Motif')).rejects.toMatchObject({ code: '42501' });

    expect(await etat(client, id)).toMatchObject({ statut: 'ouvert' });
    expect(await journal(client, EVENT)).toHaveLength(0);
  });

  it('exige un motif, verrouille le double traitement et journalise la décision', async () => {
    await asService(client);
    const cible = await cree(client, ANNONCE, null, '  Motif initial  ', null);
    const id = cible.rows[0].id as string;

    await setJwtUser(client, ADMIN);
    await expect(traite(client, null, 'Motif')).rejects.toMatchObject({ code: '23514' });
    await expect(
      traite(client, 'f9888888-8888-4888-8888-888888888888', 'Motif'),
    ).rejects.toMatchObject({
      code: '23514',
    });
    await expect(traite(client, id, '  ')).rejects.toMatchObject({ code: '23514' });
    await expect(traite(client, id, 'x'.repeat(1001))).rejects.toMatchObject({ code: '23514' });

    expect((await traite(client, id, '  Décision admin  ')).rows[0].id).toBe(id);
    expect(await etat(client, id)).toMatchObject({
      statut: 'traitee',
      motif: 'Motif initial',
      annonce_id: ANNONCE,
    });
    expect(await journal(client, ANNONCE)).toMatchObject([
      {
        action: 'traite_signalement',
        raison: 'Décision admin',
        admin_id: ADMIN,
        content_type: 'annonce',
      },
    ]);
    await expect(traite(client, id, 'Second motif')).rejects.toMatchObject({ code: '23514' });
  });

  it('garde le journal en écriture seule et interdit INSERT/UPDATE directs', async () => {
    await setJwtUser(client, ADMIN);
    await expect(
      client.query(`select count(*)::int as total from public.moderation_log`),
    ).resolves.toMatchObject({ rows: [{ total: 0 }] });
    await expect(
      client.query(
        `insert into public.signalements (id, annonce_id, motif) values ($1, $2, 'Direct')`,
        ['f9777777-7777-4777-8777-777777777777', ANNONCE],
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      client.query(`update public.signalements set statut = 'traitee' where annonce_id = $1`, [
        ANNONCE,
      ]),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
