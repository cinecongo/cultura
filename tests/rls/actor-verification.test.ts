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

/** P5.2 — RPC de vérification des acteurs (ADR-015), preuves RLS en base distante. */
const ADMIN = 'e1111111-1111-4111-8111-111111111111';
const ACTEUR = 'e2222222-2222-4222-8222-222222222222';
const MEMBRE = 'e3333333-3333-4333-8333-333333333333';
const EDITEUR = 'e4444444-4444-4444-8444-444444444444';
const FICHE = 'e5555555-5555-4555-8555-555555555555';
const FICHE_EQUIPE = 'e6666666-6666-4666-8666-666666666666';
const FICHE_SANS_PROPRIETAIRE = 'e7777777-7777-4777-8777-777777777777';
const UIDS = [ADMIN, ACTEUR, MEMBRE, EDITEUR];
const FICHES = [FICHE, FICHE_EQUIPE, FICHE_SANS_PROPRIETAIRE];

async function cleanup(client: Client): Promise<void> {
  await deleteModerationLogs(client, FICHES, UIDS);
  await client.query(`delete from public.acteurs_culturels where id = any($1::uuid[])`, [FICHES]);
  await client.query(`delete from public.users where id = any($1::uuid[])`, [UIDS]);
  await client.query(`delete from auth.users where id = any($1::uuid[])`, [UIDS]);
}

describe('RLS — vérification des acteurs P5.2 (ADR-015)', () => {
  let client: Client;

  beforeAll(async () => {
    client = await createRlsClient();
    await cleanup(client);

    for (const [uid, email, role] of [
      [ADMIN, 'admin.p52@cultura.ao', 'admin'],
      [ACTEUR, 'acteur.p52@cultura.ao', 'acteur'],
      [MEMBRE, 'membre.p52@cultura.ao', 'membre'],
      [EDITEUR, 'editeur.p52@cultura.ao', 'editeur'],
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
       values ($1, $2, 'revendiquee', 'Acteur P5.2', 'artiste', 'Luanda', false)
       on conflict (id) do nothing`,
      [FICHE, ACTEUR],
    );
    await client.query(
      `insert into public.acteurs_culturels (id, user_id, statut_fiche, nom, type, ville, verified)
       values ($1, $2, 'geree_par_equipe', 'Fiche équipe P5.2', 'artiste', 'Luanda', false)
       on conflict (id) do nothing`,
      [FICHE_EQUIPE, MEMBRE],
    );
    await client.query(
      `insert into public.acteurs_culturels (id, user_id, statut_fiche, nom, type, ville, verified)
       values ($1, null, 'revendiquee', 'Fiche sans propriétaire P5.2', 'artiste', 'Luanda', false)
       on conflict (id) do nothing`,
      [FICHE_SANS_PROPRIETAIRE],
    );

    await enableRlsSession(client);
  });

  afterAll(async () => {
    await resetRlsSession(client);
    await cleanup(client);
    await closeRlsClient(client);
  });

  const decide = (id: string | null, verified: boolean | null, motif?: string | null) =>
    client.query('select public.set_actor_verified($1, $2, $3) as id', [
      id,
      verified,
      motif ?? null,
    ]);

  const etat = async (id: string) => {
    await resetRlsSession(client);
    try {
      const result = await client.query(
        `select verified, verified_at, verified_by from public.acteurs_culturels where id = $1`,
        [id],
      );
      return result.rows[0] as
        { verified: boolean; verified_at: string | null; verified_by: string | null } | undefined;
    } finally {
      await setJwtUser(client, ADMIN);
    }
  };

  const logs = async (id: string) => {
    await resetRlsSession(client);
    try {
      return (
        await client.query(
          `select action, raison, admin_id from public.moderation_log where content_id = $1`,
          [id],
        )
      ).rows;
    } finally {
      await setJwtUser(client, ADMIN);
    }
  };

  it('refuse la RPC aux non-admin, y compris avec des claims JWT forgés', async () => {
    for (const uid of [MEMBRE, ACTEUR, EDITEUR]) {
      await setJwtUser(client, uid);
      await expect(decide(FICHE, true)).rejects.toMatchObject({ code: '42501' });
    }
    await client.query("select set_config('request.jwt.claims', $1, false)", [
      JSON.stringify({ sub: MEMBRE, role: 'admin', app_metadata: { role: 'admin' } }),
    ]);
    await expect(decide(FICHE, true)).rejects.toMatchObject({ code: '42501' });
    // Le rôle forgé n'a rien modifié : l'état est relu hors RLS ci-dessous.
    await setJwtUser(client, ADMIN);
    expect(await etat(FICHE)).toMatchObject({ verified: false });
    expect(await logs(FICHE)).toHaveLength(0);
  });

  it('impose les gardes NULL, la fiche existante et l’éligibilité', async () => {
    await setJwtUser(client, ADMIN);
    await expect(decide(null, true)).rejects.toMatchObject({ code: '23514' });
    await expect(decide(FICHE, null)).rejects.toMatchObject({ code: '23514' });
    await expect(decide('88888888-8888-4888-8888-888888888888', true)).rejects.toMatchObject({
      code: '23514',
    });
    await expect(decide(FICHE_EQUIPE, true)).rejects.toMatchObject({ code: '23514' });
    await expect(decide(FICHE_SANS_PROPRIETAIRE, true)).rejects.toMatchObject({ code: '23514' });
    expect(await etat(FICHE)).toMatchObject({ verified: false });
    expect(await logs(FICHE)).toHaveLength(0);
  });

  it('pose le badge sans motif et trace la décision de façon atomique', async () => {
    await setJwtUser(client, ADMIN);
    const result = await decide(FICHE, true);
    expect(result.rows[0].id).toBe(FICHE);
    expect(await etat(FICHE)).toMatchObject({
      verified: true,
      verified_at: expect.any(Date),
      verified_by: ADMIN,
    });
    expect(await logs(FICHE)).toMatchObject([{ action: 'verifie', raison: null, admin_id: ADMIN }]);
  });

  it('refuse une seconde pose et un motif fourni à la pose', async () => {
    await setJwtUser(client, ADMIN);
    await expect(decide(FICHE, true)).rejects.toMatchObject({ code: '23514' });
    await expect(decide(FICHE_EQUIPE, true, 'motif interdit')).rejects.toMatchObject({
      code: '23514',
    });
    expect(await logs(FICHE)).toHaveLength(1);
  });

  it('exige un motif au retrait, le normalise et efface verified_at/verified_by', async () => {
    await setJwtUser(client, ADMIN);
    await expect(decide(FICHE, false)).rejects.toMatchObject({ code: '23514' });
    await expect(decide(FICHE, false, '   ')).rejects.toMatchObject({ code: '23514' });
    await expect(decide(FICHE, false, 'x'.repeat(1001))).rejects.toMatchObject({ code: '23514' });

    await decide(FICHE, false, '  Fiche revendiquée à tort.  ');
    expect(await etat(FICHE)).toMatchObject({
      verified: false,
      verified_at: null,
      verified_by: null,
    });
    expect(await logs(FICHE)).toMatchObject([
      { action: 'verifie', raison: null, admin_id: ADMIN },
      { action: 'revoque', raison: 'Fiche revendiquée à tort.', admin_id: ADMIN },
    ]);
  });

  it('refuse un retrait sur un état déjà appliqué, y compris verified NULL', async () => {
    await setJwtUser(client, ADMIN);
    await expect(decide(FICHE, false, 'déjà retiré')).rejects.toMatchObject({ code: '23514' });
    await expect(decide(FICHE_SANS_PROPRIETAIRE, false, 'jamais vérifié')).rejects.toMatchObject({
      code: '23514',
    });
    expect(await logs(FICHE)).toHaveLength(2);
  });

  it('ne donne aucun UPDATE direct à l’admin et garde le journal en écriture seule', async () => {
    await setJwtUser(client, ADMIN);
    // Aucune policy UPDATE n'autorise l'admin : 0 ligne, même si la fonction
    // bénéficie de la dérogation `proowner` du trigger `verified*`.
    const direct = await client.query(
      `update public.acteurs_culturels set verified = true where id = $1`,
      [FICHE],
    );
    expect(direct.rowCount).toBe(0);
    expect(await etat(FICHE)).toMatchObject({ verified: false });

    await expect(
      client.query(`update public.moderation_log set raison = 'modifié'`),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(client.query(`delete from public.moderation_log`)).rejects.toMatchObject({
      code: '42501',
    });
    const visibles = await client.query(`select id from public.moderation_log`);
    expect(visibles.rows).toHaveLength(0);

    // Dette héritée d'ADR-009/option F (consignée dans PROGRESS.md) : la seule
    // policy UPDATE est `acteurs_update_owner`. Un admin propriétaire d'une
    // fiche pourrait donc écrire `verified` en direct, sans journal. P5.2 ne
    // modifie pas ce trigger et documente la surface au lieu d'en figer le vice.
    await resetRlsSession(client);
    const policies = await client.query(
      `select policyname, cmd from pg_catalog.pg_policies
        where schemaname = 'public' and tablename = 'acteurs_culturels' and cmd = 'UPDATE'`,
    );
    await setJwtUser(client, ADMIN);
    expect(policies.rows).toEqual([{ policyname: 'acteurs_update_owner', cmd: 'UPDATE' }]);
  });

  it('empêche un acteur de modifier lui-même son badge', async () => {
    await setJwtUser(client, ACTEUR);
    // La policy autorise l'acteur sur sa fiche, mais le trigger `verified*`
    // refuse l'écriture d'un champ attribué par l'équipe Cultura seulement.
    await expect(
      client.query(
        `update public.acteurs_culturels set verified = true, verified_by = $1 where id = $2`,
        [ACTEUR, FICHE],
      ),
    ).rejects.toMatchObject({ code: '42501' });
    expect(await etat(FICHE)).toMatchObject({ verified: false, verified_by: null });
  });

  it('sérialise deux décisions concurrentes en une seule ligne de journal', async () => {
    await setJwtUser(client, ADMIN);
    const rival = await createRlsClient();
    try {
      await enableRlsSession(rival);
      await setJwtUser(rival, ADMIN);
      const results = await Promise.allSettled([
        client.query('select public.set_actor_verified($1, $2, $3)', [FICHE, true, null]),
        rival.query('select public.set_actor_verified($1, $2, $3)', [FICHE, true, null]),
      ]);
      expect(results.filter((item) => item.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((item) => item.status === 'rejected')).toHaveLength(1);
      expect(await logs(FICHE)).toHaveLength(3);
    } finally {
      await resetRlsSession(rival);
      await closeRlsClient(rival);
    }
  });

  it('vérifie la fonction sans privilege PUBLIC, anon ni service_role et sans UPDATE de users.role', async () => {
    await setJwtUser(client, ADMIN);
    const probe = await client.query(
      `select p.prosecdef,
              p.proconfig is not null and array_to_string(p.proconfig, '') like '%search_path=%' as chemin,
              pg_catalog.pg_get_userbyid(p.proowner) = pg_catalog.pg_get_userbyid(
                (select proowner from pg_catalog.pg_proc
                  where oid = 'public.create_actor_profile(text, text, text, text, text, text, text, text, text, jsonb)'::pg_catalog.regprocedure)
              ) as meme_proprietaire,
              pg_catalog.pg_get_functiondef(p.oid) as definition
         from pg_catalog.pg_proc p
        where p.oid = 'public.set_actor_verified(uuid, boolean, text)'::pg_catalog.regprocedure`,
    );
    expect(probe.rows[0]).toMatchObject({
      prosecdef: true,
      chemin: true,
      meme_proprietaire: true,
    });
    expect(probe.rows[0].definition).not.toMatch(/update\s+public\.users|update\s+users/i);

    await resetRlsSession(client);
    const grants = await client.query(
      `select pg_catalog.has_function_privilege('public', 'public.set_actor_verified(uuid, boolean, text)', 'EXECUTE') as public_role,
              pg_catalog.has_function_privilege('service_role', 'public.set_actor_verified(uuid, boolean, text)', 'EXECUTE') as service,
              pg_catalog.has_function_privilege('anon', 'public.set_actor_verified(uuid, boolean, text)', 'EXECUTE') as anon,
              pg_catalog.has_function_privilege('authenticated', 'public.set_actor_verified(uuid, boolean, text)', 'EXECUTE') as auth`,
    );
    await setJwtUser(client, ADMIN);
    expect(grants.rows[0]).toMatchObject({
      public_role: false,
      service: false,
      anon: false,
      auth: true,
    });
  });
});
