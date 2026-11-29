import { randomUUID } from 'node:crypto';

import { afterAll, describe, expect, it } from 'vitest';
import type { Client } from 'pg';

import { closeRlsClient, createRlsClient, resetRlsSession } from './setup';

/** D1 / ADR-017 — atomicité et état des objets de la RPC de limitation. */
const FUNCTION_SIGNATURE = 'public.cultura_auth_rate_limit(text, integer, integer)';

async function serviceClient(): Promise<Client> {
  const client = await createRlsClient();
  await resetRlsSession(client);
  await client.query('set session characteristics as transaction isolation level read committed');
  await client.query("select set_config('request.jwt.claims', '{}', false)");
  await client.query('set role service_role');
  return client;
}

async function consume(client: Client, key: string, max: number, window = 60): Promise<boolean> {
  const result = await client.query(`select public.cultura_auth_rate_limit($1, $2, $3) as ok`, [
    key,
    max,
    window,
  ]);
  return result.rows[0].ok === true;
}

async function hits(client: Client, key: string): Promise<number> {
  const result = await client.query(`select hits from public.auth_rate_limits where key = $1`, [
    key,
  ]);
  return Number(result.rows[0]?.hits ?? -1);
}

const opened: Client[] = [];

afterAll(async () => {
  await Promise.all(opened.map((client) => closeRlsClient(client)));
  opened.length = 0;
});

async function track(client: Client): Promise<Client> {
  opened.push(client);
  return client;
}

describe('RLS / RPC — compteur de limitation atomique (ADR-017)', () => {
  it('applique p_max = 1 sans confondre rejet et acceptation au seuil', async () => {
    const client = await track(await serviceClient());
    const key = `d1-${randomUUID()}`;
    try {
      expect(await consume(client, key, 1)).toBe(true);
      expect(await consume(client, key, 1)).toBe(false);
      expect(await hits(client, key)).toBe(1);
    } finally {
      await client.query(`delete from public.auth_rate_limits where key = $1`, [key]);
    }
  });

  it('n’autorise que p_max tentatives sous requêtes concurrentes', async () => {
    const key = `d1-${randomUUID()}`;
    const clients: Client[] = [];
    try {
      // Six connexions suffisent à prouver l'ADR-017 (5 autorisations, 1 rejet)
      // en restant sous la limite de 15 sessions du pooler partagé avec les
      // huit autres fichiers RLS exécutés en parallèle. Elles sont libérées
      // dès la fin du test, pas seulement dans `afterAll`.
      for (let i = 0; i < 6; i += 1) {
        clients.push(await serviceClient());
      }
      const results = await Promise.all(clients.map((client) => consume(client, key, 5)));
      expect(results.filter((ok) => ok)).toHaveLength(5);
      expect(results.filter((ok) => !ok)).toHaveLength(1);
      expect(await hits(clients[0] as Client, key)).toBe(5);
    } finally {
      if (clients.length > 0) {
        await clients[0]?.query(`delete from public.auth_rate_limits where key = $1`, [key]);
      }
      await Promise.all(clients.map((client) => closeRlsClient(client)));
    }
  });

  it('remet la fenêtre à une tentative après expiration', async () => {
    const client = await track(await serviceClient());
    const key = `d1-${randomUUID()}`;
    try {
      expect(await consume(client, key, 5, 60)).toBe(true);
      await client.query(
        `update public.auth_rate_limits
            set window_start = now() - interval '120 seconds'
          where key = $1`,
        [key],
      );
      expect(await consume(client, key, 5, 60)).toBe(true);
      expect(await hits(client, key)).toBe(1);
    } finally {
      await client.query(`delete from public.auth_rate_limits where key = $1`, [key]);
    }
  });

  it('refuse les paramètres invalides sans créer de ligne', async () => {
    const client = await track(await serviceClient());
    const key = `d1-${randomUUID()}`;
    const invalid = await client.query(
      `select
         public.cultura_auth_rate_limit(null::text, 1, 60) as no_key,
         public.cultura_auth_rate_limit($1, 0, 60) as no_max,
         public.cultura_auth_rate_limit($1, 1001, 60) as max_too_high,
         public.cultura_auth_rate_limit($1, 1, 86401) as window_too_high`,
      [key],
    );
    expect(invalid.rows[0]).toEqual({
      no_key: false,
      no_max: false,
      max_too_high: false,
      window_too_high: false,
    });
    const count = await client.query(
      `select count(*)::int as n from public.auth_rate_limits where key = $1`,
      [key],
    );
    expect(count.rows[0].n).toBe(0);
  });

  it('préserve les deux policies de refus, l’ACL et la signature atomique de la RPC', async () => {
    const client = await track(await serviceClient());
    const rls = await client.query(
      `select relrowsecurity from pg_class where oid = 'public.auth_rate_limits'::regclass`,
    );
    expect(rls.rows[0].relrowsecurity).toBe(true);

    const policies = await client.query(
      `select polname,
              pg_get_expr(polqual, polrelid) as using_expr,
              pg_get_expr(polwithcheck, polrelid) as check_expr
         from pg_policy
        where polrelid = 'public.auth_rate_limits'::regclass
        order by polname`,
    );
    expect(policies.rows).toEqual([
      {
        polname: 'auth_rate_limits_deny_anon',
        using_expr: 'false',
        check_expr: 'false',
      },
      {
        polname: 'auth_rate_limits_deny_authenticated',
        using_expr: 'false',
        check_expr: 'false',
      },
    ]);

    const object = await client.query(
      `select prosecdef, proconfig, prorettype = 'boolean'::regtype as returns_boolean,
              pg_get_function_arguments(oid) as arguments,
              obj_description(oid, 'pg_proc') as commentaire,
              proacl is not null as has_acl,
              (select count(*)::int from pg_proc p
                 join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'cultura_auth_rate_limit') as total
         from pg_proc where oid = $1::regprocedure`,
      [FUNCTION_SIGNATURE],
    );
    expect(object.rows[0].prosecdef).toBe(true);
    expect(JSON.stringify(object.rows[0].proconfig)).toBe('["search_path=\\"\\""]');
    expect(object.rows[0].returns_boolean).toBe(true);
    expect(object.rows[0].arguments).toBe('p_key text, p_max integer, p_window_seconds integer');
    expect(object.rows[0].commentaire).toBe(
      'Limite les tentatives auth par clé et fenêtre ; exécution réservée à service_role.',
    );
    expect(object.rows[0].has_acl).toBe(true);
    expect(object.rows[0].total).toBe(1);

    const executees = await client.query(
      `select coalesce(array_agg(distinct grantee::regrole::text order by grantee::regrole::text), '{}'::text[]) as roles
         from aclexplode((select proacl from pg_proc where oid = $1::regprocedure))
        where privilege_type = 'EXECUTE'`,
      [FUNCTION_SIGNATURE],
    );
    // `postgres` est le propriétaire de la fonction : son EXECUTE est inhérent
    // à la propriété, pas un grant applicatif. Aucun autre rôle que le
    // service_role ne doit figurer dans l'ACL.
    expect(executees.rows[0].roles).toEqual(['postgres', 'service_role']);

    const constraints = await client.query(
      `select conname from pg_constraint
        where conrelid = 'public.auth_rate_limits'::regclass
          and conname in ('auth_rate_limits_key_not_empty', 'auth_rate_limits_hits_positive')
        order by conname`,
    );
    expect(constraints.rows.map((row) => row.conname)).toEqual([
      'auth_rate_limits_hits_positive',
      'auth_rate_limits_key_not_empty',
    ]);

    const acl = await client.query(
      `select
         has_function_privilege('service_role', $1, 'EXECUTE') as service_role,
         has_function_privilege('anon', $1, 'EXECUTE') as anon,
         has_function_privilege('authenticated', $1, 'EXECUTE') as authenticated,
         has_table_privilege('anon', 'public.auth_rate_limits', 'SELECT') as anon_select,
         has_table_privilege('authenticated', 'public.auth_rate_limits', 'SELECT') as authenticated_select,
         has_table_privilege('service_role', 'public.auth_rate_limits', 'SELECT') as service_select`,
      [FUNCTION_SIGNATURE],
    );
    expect(acl.rows[0].service_role).toBe(true);
    expect(acl.rows[0].anon).toBe(false);
    expect(acl.rows[0].authenticated).toBe(false);
    expect(acl.rows[0].anon_select).toBe(true);
    expect(acl.rows[0].authenticated_select).toBe(true);
    expect(acl.rows[0].service_select).toBe(true);

    const definition = await client.query(
      `select pg_get_functiondef($1::regprocedure) as definition`,
      [FUNCTION_SIGNATURE],
    );
    const sql = String(definition.rows[0].definition);
    expect(sql).toContain('on conflict');
    expect(sql).toContain('returning true');
    expect(sql).toMatch(/where existing\.window_start/);
    expect(sql).not.toContain('select window_start, hits into');
  });
});
