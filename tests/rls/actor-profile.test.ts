import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Client } from 'pg';

import {
  closeRlsClient,
  createRlsClient,
  enableRlsSession,
  setAnonSession,
  setJwtUser,
} from './setup';

/**
 * P4.1 — profil acteur (ADR-009). Comptes et fiches dédiés, distincts du seed
 * et des fixtures P2.3/P3.4. Le nettoyage cible uniquement ces identifiants.
 */
const CANDIDATE = 'aaaa1111-1111-4111-8111-111111111111';
const OWNER = 'aaaa2222-2222-4222-8222-222222222222';
const USURPER = 'aaaa3333-3333-4333-8333-333333333333';
const EDITEUR = 'aaaa4444-4444-4444-8444-444444444444';
const ADMIN = 'aaaa5555-5555-4555-8555-555555555555';
const GEO = 'aaaa6666-6666-4666-8666-666666666666';
const CONCURRENT = 'aaaa7777-7777-4777-8777-777777777777';
const UIDS = [CANDIDATE, OWNER, USURPER, EDITEUR, ADMIN, GEO, CONCURRENT];

const FICHE_OWN = 'bbbb1111-1111-4111-8111-111111111111';
const FICHE_STAFF = 'bbbb2222-2222-4222-8222-222222222222';
const FICHE_STAFF_USER = 'bbbb3333-3333-4333-8333-333333333333';
const FICHES = [
  FICHE_OWN,
  FICHE_STAFF,
  FICHE_STAFF_USER,
  'bbbb4444-4444-4444-8444-444444444444',
  'bbbb5555-5555-4555-8555-555555555555',
  'bbbb6666-6666-4666-8666-666666666666',
];

async function cleanup(client: Client): Promise<void> {
  await client.query('reset role');
  await client.query("select set_config('request.jwt.claims', '{}', false)");
  await client.query(`delete from public.acteurs_culturels where id = any($1::uuid[])`, [FICHES]);
  await client.query(`delete from public.acteurs_culturels where user_id = any($1::uuid[])`, [
    UIDS,
  ]);
  await client.query(`delete from auth.users where id = any($1::uuid[])`, [UIDS]);
}

/** Rôle DB privilégié, mais claims JWT d'un compte métier : teste le trigger. */
async function setPrivilegedClaims(client: Client, uid: string): Promise<void> {
  await setJwtUser(client, uid);
  await client.query('reset role');
}

describe('RLS — profil acteur, unicité et rôle (P4.1)', () => {
  let client: Client;
  let parallel: Client;

  beforeAll(async () => {
    client = await createRlsClient();
    await cleanup(client);

    for (const [uid, email, role] of [
      [CANDIDATE, 'candidat@p4test.cultura', 'membre'],
      [OWNER, 'proprietaire@p4test.cultura', 'acteur'],
      [USURPER, 'usurpateur@p4test.cultura', 'acteur'],
      [EDITEUR, 'editeur@p4test.cultura', 'editeur'],
      [ADMIN, 'admin@p4test.cultura', 'admin'],
      [GEO, 'geo@p4test.cultura', 'membre'],
      [CONCURRENT, 'concurrence@p4test.cultura', 'membre'],
    ] as const) {
      await client.query(
        `insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, last_sign_in_at)
         values ($1, 'authenticated', 'authenticated', $2, 'x', now(), now(), now(), now())`,
        [uid, email],
      );
      await client.query(
        `insert into public.users (id, nom, email, role, langue_preferee)
         values ($1, $2, $3, $4, 'pt')`,
        [uid, email, email, role],
      );
    }

    await client.query(
      `insert into public.acteurs_culturels (id, user_id, statut_fiche, nom, type, ville, verified)
       values ($1, $2, 'revendiquee', 'Fiche Propriétaire', 'artiste', 'Luanda', false)`,
      [FICHE_OWN, OWNER],
    );
    await client.query(
      `insert into public.acteurs_culturels (id, statut_fiche, nom, type, ville, source_url, verified)
       values ($1, 'geree_par_equipe', 'Fiche Équipe', 'organisation', 'Benguela', 'https://source.cultura/fiche', false)`,
      [FICHE_STAFF],
    );
    // Cas exact du helper inversé : fiche gérée par l'équipe mais liée à un compte.
    await client.query(
      `insert into public.acteurs_culturels (id, user_id, statut_fiche, nom, type, ville, source_url, verified)
       values ($1, $2, 'geree_par_equipe', 'Fiche Équipe Liée', 'salle', 'Huambo', 'https://source.cultura/liee', false)`,
      [FICHE_STAFF_USER, USURPER],
    );

    parallel = await createRlsClient();
    await enableRlsSession(client);
    await enableRlsSession(parallel);
  });

  afterAll(async () => {
    await cleanup(client);
    await closeRlsClient(parallel);
    await closeRlsClient(client);
  });

  it('crée la fiche et élève le membre au rôle acteur en une seule RPC', async () => {
    await setJwtUser(client, CANDIDATE);
    const created = await client.query(
      `select public.create_actor_profile('Telma Lee', 'artiste', 'luanda', 'Talatona', null, 'Semba', null, null, null, null) as id`,
    );
    const id = created.rows[0].id as string;
    expect(id).toMatch(/^[0-9a-f-]{36}$/);

    const fiche = await client.query(
      `select user_id, statut_fiche, verified, verified_at, verified_by, cree_par, source_url, ville, commune
         from public.acteurs_culturels where id = $1`,
      [id],
    );
    expect(fiche.rows[0]).toMatchObject({
      user_id: CANDIDATE,
      statut_fiche: 'revendiquee',
      verified: false,
      verified_at: null,
      verified_by: null,
      cree_par: null,
      source_url: null,
      ville: 'Luanda',
      commune: 'Talatona',
    });

    const role = await client.query(`select role from public.users where id = $1`, [CANDIDATE]);
    expect(role.rows[0].role).toBe('acteur');
  });

  it('refuse une seconde fiche pour le même compte (unicité 23505)', async () => {
    await setJwtUser(client, CANDIDATE);
    await expect(
      client.query(
        `select public.create_actor_profile('Autre nom', 'salle', 'Luanda', null, null, null, null, null, null, null)`,
      ),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('sérialise deux créations concurrentes : une fiche, un 23505', async () => {
    await setJwtUser(client, CONCURRENT);
    await setJwtUser(parallel, CONCURRENT);
    const calls = await Promise.allSettled([
      client.query(
        `select public.create_actor_profile('Concurrence A', 'artiste', 'Luanda', null, null, null, null, null, null, null)`,
      ),
      parallel.query(
        `select public.create_actor_profile('Concurrence B', 'salle', 'Luanda', null, null, null, null, null, null, null)`,
      ),
    ]);
    expect(calls.filter((call) => call.status === 'fulfilled')).toHaveLength(1);
    const rejected = calls.find((call) => call.status === 'rejected');
    expect(rejected, 'exactement un appel concurrent refusé').toBeDefined();
    if (rejected?.status === 'rejected') {
      expect(rejected.reason).toMatchObject({ code: '23505' });
    }
    await client.query('reset role');
    await client.query("select set_config('request.jwt.claims', '{}', false)");
    const count = await client.query(
      `select count(*)::int as n from public.acteurs_culturels where user_id = $1`,
      [CONCURRENT],
    );
    expect(count.rows[0].n).toBe(1);
    // Nettoyage ciblé : les autres fixtures du bloc restent intactes.
    await client.query(`delete from public.acteurs_culturels where user_id = $1`, [CONCURRENT]);
    await enableRlsSession(parallel);
    await enableRlsSession(client);
  });

  it('refuse toute modification directe de users.role', async () => {
    // Seule la policy `users_update_admin` autorise UPDATE sur public.users :
    // pour un membre ou un éditeur, la RLS filtre la ligne avant le trigger
    // `trg_users_protect_role` (deuxième barrière). Refus effectif : 0 ligne.
    await setJwtUser(client, CANDIDATE);
    const member = await client.query(`update public.users set role = 'admin' where id = $1`, [
      CANDIDATE,
    ]);
    expect(member.rowCount).toBe(0);

    await setJwtUser(client, EDITEUR);
    const editor = await client.query(`update public.users set role = 'admin' where id = $1`, [
      OWNER,
    ]);
    expect(editor.rowCount).toBe(0);

    await setPrivilegedClaims(client, CANDIDATE);
    const role = await client.query(`select role from public.users where id = $1`, [CANDIDATE]);
    expect(role.rows[0].role).toBe('acteur');
  });

  it('réserve la modification de la fiche à son propriétaire', async () => {
    await setPrivilegedClaims(client, OWNER);
    const before = await client.query(`select bio from public.acteurs_culturels where id = $1`, [
      FICHE_OWN,
    ]);
    expect(before.rows).toHaveLength(1);

    await setJwtUser(client, OWNER);
    const own = await client.query(
      `update public.acteurs_culturels set bio = 'Biographie modifiée' where id = $1`,
      [FICHE_OWN],
    );
    expect(own.rowCount).toBe(1);

    await setJwtUser(client, USURPER);
    const other = await client.query(
      `update public.acteurs_culturels set bio = 'Usurpation' where id = $1`,
      [FICHE_OWN],
    );
    expect(other.rowCount).toBe(0);

    await setPrivilegedClaims(client, OWNER);
    const after = await client.query(`select bio from public.acteurs_culturels where id = $1`, [
      FICHE_OWN,
    ]);
    expect(after.rows[0].bio).toBe('Biographie modifiée');
  });

  it('protège les champs privilégiés contre le propriétaire', async () => {
    await setJwtUser(client, OWNER);
    // Un paramètre lié en trop fait échouer le bind (08P01) avant le trigger :
    // chaque requête reçoit exactement ses propres paramètres.
    const cases: Array<[string, string[]]> = [
      [`update public.acteurs_culturels set verified = true where id = $1`, [FICHE_OWN]],
      [`update public.acteurs_culturels set user_id = $2 where id = $1`, [FICHE_OWN, USURPER]],
      [
        `update public.acteurs_culturels set statut_fiche = 'geree_par_equipe' where id = $1`,
        [FICHE_OWN],
      ],
      [
        `update public.acteurs_culturels set source_url = 'https://exemple.cultura' where id = $1`,
        [FICHE_OWN],
      ],
    ];
    for (const [sql, params] of cases) {
      await expect(client.query(sql, params)).rejects.toMatchObject({ code: '42501' });
    }
  });

  it('réserve l’insertion de fiche d’équipe à l’éditeur avec source_url', async () => {
    await setJwtUser(client, EDITEUR);
    const valid = await client.query(
      `insert into public.acteurs_culturels (id, statut_fiche, nom, type, ville, source_url)
       values ($1, 'geree_par_equipe', 'Fiche Éditoriale', 'salle', 'Huambo', 'https://source.cultura/nouvelle')`,
      ['bbbb4444-4444-4444-8444-444444444444'],
    );
    expect(valid.rowCount).toBe(1);

    await expect(
      client.query(
        `insert into public.acteurs_culturels (id, statut_fiche, nom, type, ville)
         values ($1, 'geree_par_equipe', 'Sans source', 'salle', 'Huambo')`,
        ['bbbb5555-5555-4555-8555-555555555555'],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    await setJwtUser(client, CANDIDATE);
    await expect(
      client.query(
        `insert into public.acteurs_culturels (id, statut_fiche, nom, type, ville, source_url)
         values ($1, 'geree_par_equipe', 'Refusé', 'salle', 'Huambo', 'https://source.cultura/refuse')`,
        ['bbbb6666-6666-4666-8666-666666666666'],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    await setPrivilegedClaims(client, CANDIDATE);
    for (const id of [
      'bbbb5555-5555-4555-8555-555555555555',
      'bbbb6666-6666-4666-8666-666666666666',
    ]) {
      const absent = await client.query(
        `select count(*)::int as n from public.acteurs_culturels where id = $1`,
        [id],
      );
      expect(absent.rows[0].n).toBe(0);
    }
  });

  it('refuse le badge vérifié sur une fiche gérée par l’équipe', async () => {
    // Aucune policy UPDATE staff : on teste le trigger avec les claims admin
    // sous le rôle DB privilégié, comme le chemin service_role de P3.4.
    await setPrivilegedClaims(client, ADMIN);
    await expect(
      client.query(`update public.acteurs_culturels set verified = true where id = $1`, [
        FICHE_STAFF,
      ]),
    ).rejects.toMatchObject({ code: '23514' });

    // Les triggers BEFORE s'exécutent par ordre alphabétique :
    // `trg_acteurs_check_verified` (23514) précède `trg_acteurs_protect_fields`.
    // Sous rôle DB privilégié, `current_user` est aussi le propriétaire de la
    // RPC : la dérogation `verified*` s'applique, donc 42501 est inatteignable.
    // Le refus par un non-admin sur sa propre fiche est testé plus haut (42501).
    await setPrivilegedClaims(client, EDITEUR);
    await expect(
      client.query(`update public.acteurs_culturels set verified = true where id = $1`, [
        FICHE_STAFF,
      ]),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('refuse une ville absente, une commune vide et canonise la casse', async () => {
    await setJwtUser(client, GEO);
    await expect(
      client.query(
        `select public.create_actor_profile('Paris Act', 'artiste', 'Paris', null, null, null, null, null, null, null)`,
      ),
    ).rejects.toMatchObject({ code: '23514' });

    await expect(
      client.query(
        `select public.create_actor_profile('Sans Ville', 'artiste', null, null, null, null, null, null, null, null)`,
      ),
    ).rejects.toMatchObject({ code: '23514' });

    await expect(
      client.query(
        `select public.create_actor_profile('Commune Vide', 'artiste', 'Luanda', '', null, null, null, null, null, null)`,
      ),
    ).rejects.toMatchObject({ code: '23514' });

    await expect(
      client.query(
        `select public.create_actor_profile('X', 'artiste', 'Luanda', null, null, null, null, null, null, null)`,
      ),
    ).rejects.toMatchObject({ code: '23514' });

    await client.query(
      `select public.create_actor_profile('Geo Act', 'artiste', 'LUANDA', 'talatona', null, null, null, null, null, null)`,
    );
    const result = await client.query(
      `select ville, commune from public.acteurs_culturels where user_id = $1`,
      [GEO],
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ ville: 'Luanda', commune: 'Talatona' });
  });

  it('ne qualifie d’acteur que le propriétaire d’une fiche revendiquée', async () => {
    await setJwtUser(client, OWNER);
    const owner = await client.query(`select public.cultura_is_acteur() as ok`);
    expect(owner.rows[0].ok).toBe(true);

    await setJwtUser(client, USURPER);
    const staffOwner = await client.query(`select public.cultura_is_acteur() as ok`);
    expect(staffOwner.rows[0].ok).toBe(false);

    await setJwtUser(client, EDITEUR);
    const editor = await client.query(`select public.cultura_is_acteur() as ok`);
    expect(editor.rows[0].ok).toBe(false);
  });

  it('expose la lecture publique sans exposer l’exécution de la RPC à anon', async () => {
    await setAnonSession(client);
    const read = await client.query(`select count(*)::int as n from public.acteurs_culturels`);
    expect(read.rows[0].n).toBeGreaterThan(0);

    await expect(
      client.query(
        `select public.create_actor_profile('Anon', 'artiste', 'Luanda', null, null, null, null, null, null, null)`,
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('introspecte RPC, privilèges et RLS', async () => {
    await setJwtUser(client, OWNER);
    const fn = await client.query(
      `select p.prosecdef, p.proconfig,
              (select string_agg(rp.grantee, ',' order by rp.grantee)
                 from information_schema.routine_privileges rp
                where rp.routine_schema = 'public'
                  and rp.routine_name = 'create_actor_profile'
                  and rp.privilege_type = 'EXECUTE'
                   -- routine_privileges inclut le propriétaire : on ne vérifie
                   -- que les grantees explicites, le owner étant déjà prouvé.
                   and rp.grantee <> public.cultura_actor_rpc_owner()) as grantees,
              pg_catalog.has_function_privilege(
                'public',
                'public.create_actor_profile(text,text,text,text,text,text,text,text,text,jsonb)',
                'execute'
              ) as public_can_execute,
              pg_catalog.has_function_privilege(
                'authenticated',
                'public.create_actor_profile(text,text,text,text,text,text,text,text,text,jsonb)',
                'execute'
              ) as authenticated_can_execute
         from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'create_actor_profile'`,
    );
    expect(fn.rows[0].prosecdef).toBe(true);
    expect(fn.rows[0].proconfig).toContain('search_path=""');
    expect(fn.rows[0].grantees).toBe('authenticated');
    expect(fn.rows[0].public_can_execute).toBe(false);
    expect(fn.rows[0].authenticated_can_execute).toBe(true);

    const guards = await client.query(
      `select
         (select string_agg(t.tgname, ',' order by t.tgname)
            from pg_trigger t
           where t.tgrelid = 'public.acteurs_culturels'::regclass and not t.tgisinternal) as actor_triggers,
         (select string_agg(c.conname, ',' order by c.conname)
            from pg_constraint c
           where c.conrelid = 'public.acteurs_culturels'::regclass
             and c.conname = 'acteurs_verified_revendiquee_check') as actor_checks,
          -- CREATE UNIQUE INDEX ne crée pas de ligne pg_constraint : on
          -- vérifie l'unicité côté pg_index, pas côté contrainte de table.
          (select string_agg(ix.relname, ',' order by ix.relname)
             from pg_index i
            join pg_class ix on ix.oid = i.indexrelid
            where i.indrelid = 'public.acteurs_culturels'::regclass
              and i.indisunique
              and ix.relname = 'uq_acteurs_culturels_user_id') as actor_unique_indexes,
         (select string_agg(p.policyname, ',' order by p.policyname)
            from pg_policies p
           where p.schemaname = 'public' and p.tablename = 'acteurs_culturels'
             and p.policyname in ('acteurs_select_public', 'acteurs_insert_staff', 'acteurs_update_owner')) as actor_policies,
         (select t.tgname
            from pg_trigger t
           where t.tgrelid = 'public.users'::regclass
             and t.tgname = 'trg_users_protect_role' and not t.tgisinternal) as role_trigger`,
    );
    // string_agg évite l'ambiguïté des tableaux PG renvoyés comme chaînes par
    // node-postgres (`{a,b}`), tout en gardant un ordre déterministe.
    expect(guards.rows[0].actor_triggers).toBe(
      'trg_acteurs_check_verified,trg_acteurs_normalize_geo,trg_acteurs_protect_fields',
    );
    expect(guards.rows[0].actor_checks).toBe('acteurs_verified_revendiquee_check');
    expect(guards.rows[0].actor_unique_indexes).toBe('uq_acteurs_culturels_user_id');
    expect(guards.rows[0].actor_policies).toBe(
      'acteurs_insert_staff,acteurs_select_public,acteurs_update_owner',
    );
    expect(guards.rows[0].role_trigger).toBe('trg_users_protect_role');

    const withoutRls = await client.query(
      `select c.relname from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(withoutRls.rows).toEqual([]);
  });
});
