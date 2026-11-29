import { Client } from 'pg';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Client de test pour la politique RLS (P2.3).
 *
 * Construit une connexion au pooler Supabase du projet courant (pas de Docker :
 * voir DECISIONS/ADR-006). Les politiques RLS lisent l'utilisateur via
 * `auth.uid()`, qui dérive de la GUC `request.jwt.claims` : on y injecte le
 * `sub` du compte testé avant chaque requête.
 *
 * Le rôle `postgres.<ref>` porte `rolbypassrls=true` (mesuré sur `cultura-dev`),
 * ce qui neutralise toute évaluation de RLS. On bascule donc via `set role` sur
 * le rôle `authenticated` (membre de `postgres`, `rolbypassrls=false`) pour que
 * les policies soient réellement pris en compte.
 */

const ENV_FILE = join(process.cwd(), '.env.local');

function loadEnvLocal(): void {
  if (!existsSync(ENV_FILE)) {
    return;
  }
  const content = readFileSync(ENV_FILE, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^([A-Z_]+)=(.*)$/);
    if (!match) {
      continue;
    }
    const key = match[1] as string;
    const value = match[2] as string;
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

export const RLS_TEST_HOST = process.env.SUPABASE_DB_HOST ?? 'aws-1-eu-west-1.pooler.supabase.com';
export const RLS_TEST_PORT = Number(process.env.SUPABASE_DB_PORT ?? 5432);
export const RLS_TEST_DATABASE = process.env.SUPABASE_DB_NAME ?? 'postgres';
export const RLS_TEST_USER = `postgres.${process.env.SUPABASE_PROJECT_ID ?? 'exsemqskhkgfsogdtvpz'}`;
export const RLS_TEST_PASSWORD = process.env.SUPABASE_DB_PASSWORD ?? '';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export async function createRlsClient(): Promise<Client> {
  const client = new Client({
    host: RLS_TEST_HOST,
    port: RLS_TEST_PORT,
    database: RLS_TEST_DATABASE,
    user: RLS_TEST_USER,
    password: RLS_TEST_PASSWORD,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15_000,
  });
  await client.connect();
  return client;
}

/**
 * Active l'évaluation RLS sur le client : le rôle `postgres.<ref>` biaisé
 * (`rolbypassrls=true`) est temporairement remplacé par le rôle `authenticated`
 * (membre de `postgres`, `rolbypassrls=false`) pour que les policies s'appliquent.
 */
export async function enableRlsSession(client: Client): Promise<void> {
  await client.query('set role authenticated');
}

export async function setJwtUser(client: Client, uid: string): Promise<void> {
  if (!isUuid(uid)) {
    throw new Error('uid invalide pour le JWT de test');
  }
  // `reset role` garantit que la bascule fonctionne aussi après un test anonyme.
  await client.query('reset role');
  await client.query('set role authenticated');
  await client.query("select set_config('request.jwt.claims', $1, false)", [
    JSON.stringify({ sub: uid }),
  ]);
}

/** Session anonyme : rôle `anon`, sans `sub` dans les claims JWT. */
export async function setAnonSession(client: Client): Promise<void> {
  await client.query('reset role');
  await client.query("select set_config('request.jwt.claims', $1, false)", ['{}']);
  await client.query('set role anon');
}

/** Reviens au rôle de connexion (`bypassrls`) pour le nettoyage. */
export async function resetRlsSession(client: Client): Promise<void> {
  await client.query('reset role');
}

/**
 * Nettoyage des lignes de journal créées par les tests (ADR-003 §6, ADR-014).
 *
 * Le trigger d'immutabilité n'a aucune exception de rôle en production : les
 * fixtures de test passent donc par une fenêtre de break-glass locale à la
 * transaction, sans modifier le schéma de façon permanente. Aucun role
 * applicatif n'est impliqué et aucune ligne de journal utilisateur n'est
 * supprimée : seules les données des UUID de test sont visées.
 */
export async function deleteModerationLogs(
  client: Client,
  contentIds: readonly string[],
  adminIds: readonly string[],
): Promise<void> {
  if (contentIds.length === 0 && adminIds.length === 0) return;
  await client.query('begin');
  try {
    await client.query(
      'alter table public.moderation_log disable trigger moderation_log_immutable',
    );
    await client.query(
      `delete from public.moderation_log
        where content_id = any($1::uuid[]) or admin_id = any($2::uuid[])`,
      [contentIds, adminIds],
    );
    await client.query('alter table public.moderation_log enable trigger moderation_log_immutable');
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  }
}

export async function closeRlsClient(client: Client): Promise<void> {
  await client.end();
}
