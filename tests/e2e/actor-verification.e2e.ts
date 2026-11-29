import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { t, type Locale } from '../../src/lib/i18n';
import { closeRlsClient, createRlsClient, deleteModerationLogs } from '../rls/setup';
import { testAdminClient } from './support/role-fixtures';

/** P5.2 : vérification des acteurs culturels par l'admin, badge dans l'espace acteur (ADR-015). */
const PASSWORD = 'PalavraPass12';
const ADMIN_SEGMENTS: Record<Locale, string> = {
  pt: 'espacoadmin',
  fr: 'espaceadmin',
  en: 'adminspace',
};
const ACTOR_SEGMENTS: Record<Locale, string> = {
  pt: 'espacoagente',
  fr: 'espaceacteur',
  en: 'actorspace',
};
const SIGNIN_SEGMENTS: Record<Locale, string> = {
  pt: 'entrar',
  fr: 'connexion',
  en: 'signin',
};
const ACCOUNT_SEGMENTS: Record<Locale, string> = {
  pt: 'conta',
  fr: 'compte',
  en: 'account',
};
const BASE_URL = `http://localhost:${process.env.E2E_PORT ?? 4319}`;
const OUTBOX_DIR = join(process.cwd(), 'test-results');

const createdIds: string[] = [];
const createdFiches: string[] = [];
let ficheId = '';

test.afterEach(async () => {
  const uids = createdIds.splice(0);
  const fiches = createdFiches.splice(0);
  const journal = await createRlsClient();
  try {
    await deleteModerationLogs(journal, fiches, uids);
  } finally {
    await closeRlsClient(journal);
  }
  const admin = testAdminClient();
  // Les fiches survivent à la suppression du compte : elles sont supprimées
  // explicitement pour ne pas polluer la liste de la décision suivante.
  for (const fiche of fiches) {
    try {
      await admin.from('acteurs_culturels').delete().eq('id', fiche);
    } catch {
      // Nettoyage best effort.
    }
  }
  for (const id of uids) {
    try {
      await admin.auth.admin.deleteUser(id);
    } catch {
      // Nettoyage best effort : aucune erreur ni jeton imprimé.
    }
  }
});

function newEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${randomUUID().slice(0, 8)}@example.test`;
}

async function isolate(page: Page): Promise<void> {
  const [a, b, c] = randomBytes(3);
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': `10.${a}.${b}.${c}` });
}

async function hydratedForm(page: Page): Promise<void> {
  try {
    await page
      .locator('form[data-hydrated="true"]')
      .waitFor({ state: 'attached', timeout: 15_000 });
  } catch {
    await page.reload();
    await page.locator('form[data-hydrated="true"]').waitFor({ state: 'attached' });
  }
}

async function createAccount(email: string, role: 'admin' | 'acteur'): Promise<string> {
  const admin = testAdminClient();
  const created = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  expect(created.error, 'compte de test créé').toBeNull();
  const id = created.data.user?.id as string;
  expect(id, 'identifiant du compte de test').toBeTruthy();
  createdIds.push(id);

  const profile = await admin.from('users').upsert(
    {
      id,
      nom: role === 'admin' ? 'Admin P5.2' : 'Acteur P5.2',
      email,
      role,
      langue_preferee: 'fr',
    },
    { onConflict: 'id' },
  );
  expect(profile.error, 'profil relu en base').toBeNull();
  return id;
}

async function signin(page: Page, locale: Locale, email: string): Promise<void> {
  await page.goto(`/${locale}/${SIGNIN_SEGMENTS[locale]}`);
  await hydratedForm(page);
  await page.getByLabel(t(locale, 'auth.field.email')).fill(email);
  await page.getByLabel(t(locale, 'auth.field.password')).fill(PASSWORD);
  await page.getByRole('button', { name: t(locale, 'auth.signin.submit') }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/${ACCOUNT_SEGMENTS[locale]}/?$`), {
    timeout: 10_000,
  });
}

async function seed(page: Page): Promise<{ adminEmail: string; actorEmail: string }> {
  const adminEmail = newEmail('admin-p52');
  const actorEmail = newEmail('acteur-p52');
  const actorId = await createAccount(actorEmail, 'acteur');
  await createAccount(adminEmail, 'admin');

  ficheId = randomUUID();
  const inserted = await testAdminClient().from('acteurs_culturels').insert({
    id: ficheId,
    user_id: actorId,
    nom: 'Acteur vérifié e2e P5.2',
    type: 'artiste',
    ville: 'Luanda',
    statut_fiche: 'revendiquee',
    verified: false,
  });
  expect(inserted.error, 'fiche revendiquée de test créée').toBeNull();
  createdFiches.push(ficheId);

  await signin(page, 'fr', adminEmail);
  await page.goto(`/fr/${ADMIN_SEGMENTS.fr}`);
  return { adminEmail, actorEmail };
}

test('pose sans motif puis retrait avec motif, tracés et visibles dans l’espace admin', async ({
  browser,
  page,
}) => {
  test.slow();
  await isolate(page);
  const { actorEmail } = await seed(page);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('fr', 'auth.admin.title'));
  await expect(page.locator('[data-space-content="adminSpace"]')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: t('fr', 'actorVerification.title') }),
  ).toBeVisible();
  await expect(page.getByTestId('actor-verification-item')).toHaveCount(1);
  await expect(page.getByTestId('actor-verification-list-seal')).toHaveCount(0);
  await page.screenshot({ path: join(OUTBOX_DIR, 'p5-2-verification-fr.png') });

  // Une origine étrangère est refusée avant la lecture du corps.
  const crossOrigin = await page.request.post('/api/actor-verification', {
    headers: { Origin: 'https://exemple.invalid' },
    data: { actorId: ficheId, verified: true },
  });
  expect(crossOrigin.status()).toBe(403);

  await page.getByTestId('actor-verification-item').click();
  await expect(page.getByTestId('actor-verification-seal')).toHaveCount(0);
  await page.getByTestId('actor-verification-verify').click();
  await expect(page.getByTestId('actor-verification-feedback')).toHaveText(
    t('fr', 'actorVerification.success.verify'),
  );
  await expect(page.getByTestId('actor-verification-seal')).toHaveCount(1);

  const admin = testAdminClient();
  let fiche = await admin
    .from('acteurs_culturels')
    .select('verified, verified_at, verified_by')
    .eq('id', ficheId)
    .maybeSingle();
  expect(fiche.data?.verified).toBe(true);
  expect(fiche.data?.verified_at).not.toBeNull();
  expect(fiche.data?.verified_by).toBeTruthy();

  // Le retrait exige un motif avant tout appel.
  await page.getByTestId('actor-verification-revoke').click();
  await expect(page.getByTestId('actor-verification-feedback')).toHaveText(
    t('fr', 'actorVerification.error.reason'),
  );
  await page.getByTestId('actor-verification-motif').fill('  Fiche revendiquée à tort.  ');
  await page.getByTestId('actor-verification-revoke').click();
  await expect(page.getByTestId('actor-verification-feedback')).toHaveText(
    t('fr', 'actorVerification.success.revoke'),
  );
  await expect(page.getByTestId('actor-verification-seal')).toHaveCount(0);

  fiche = await admin
    .from('acteurs_culturels')
    .select('verified, verified_at, verified_by')
    .eq('id', ficheId)
    .maybeSingle();
  expect(fiche.data).toMatchObject({ verified: false, verified_at: null, verified_by: null });

  const journal = await admin
    .from('moderation_log')
    .select('content_type, action, raison')
    .eq('content_id', ficheId);
  expect(journal.data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ content_type: 'acteur', action: 'verifie', raison: null }),
      expect.objectContaining({
        content_type: 'acteur',
        action: 'revoque',
        raison: 'Fiche revendiquée à tort.',
      }),
    ]),
  );

  // L'état retiré est également visible par l'acteur dans son propre espace.
  const context = await browser.newContext({ baseURL: BASE_URL, locale: 'fr-FR' });
  try {
    const actorPage = await context.newPage();
    await signin(actorPage, 'fr', actorEmail);
    await actorPage.goto(`/fr/${ACTOR_SEGMENTS.fr}`);
    await expect(
      actorPage.getByRole('heading', { name: t('fr', 'actorVerification.own.title') }),
    ).toBeVisible();
    await expect(
      actorPage.getByText(t('fr', 'actorVerification.own.unverified'), { exact: true }),
    ).toBeVisible();
    await expect(actorPage.getByTestId('actor-verification-own-seal')).toHaveCount(0);
    await expect(actorPage.getByText(/Vérifiée le/)).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('section traduite en PT/EN et badge visible par l’acteur dans son espace', async ({
  browser,
  page,
}) => {
  test.slow();
  await isolate(page);
  const { actorEmail } = await seed(page);

  for (const locale of ['pt', 'en'] as const) {
    await page.goto(`/${locale}/${ADMIN_SEGMENTS[locale]}`);
    await expect(
      page.getByRole('heading', { name: t(locale, 'actorVerification.title') }),
    ).toBeVisible();
    await expect(page.getByTestId('actor-verification-item')).toHaveCount(1);
    await page.screenshot({ path: join(OUTBOX_DIR, `p5-2-verification-${locale}.png`) });
  }

  // Décision posée avec l'origine locale, comme un navigateur le ferait.
  const decision = await page.request.post('/api/actor-verification', {
    headers: { Origin: BASE_URL },
    data: { actorId: ficheId, verified: true },
  });
  expect(decision.status()).toBe(200);

  const context = await browser.newContext({ baseURL: BASE_URL, locale: 'fr-FR' });
  try {
    const actorPage = await context.newPage();
    await signin(actorPage, 'fr', actorEmail);
    await actorPage.goto(`/fr/${ACTOR_SEGMENTS.fr}`);
    await expect(actorPage.getByRole('heading', { level: 1 })).toHaveText(
      t('fr', 'auth.actor.title'),
    );
    await expect(actorPage.locator('[data-space-content="actorSpace"]')).toBeVisible();
    await expect(
      actorPage.getByRole('heading', { name: t('fr', 'actorVerification.own.title') }),
    ).toBeVisible();
    await expect(actorPage.getByTestId('actor-verification-own-seal')).toHaveClass(/bg-ochre/);
    await expect(
      actorPage.getByText(t('fr', 'actorVerification.badge'), { exact: true }),
    ).toBeVisible();
    await expect(actorPage.getByText(/Vérifiée le/)).toBeVisible();
    await actorPage.screenshot({ path: join(OUTBOX_DIR, 'p5-2-badge-acteur-fr.png') });
  } finally {
    await context.close();
  }
});

/** Garde de non-régression de la limitation de débit du nouveau scope. */
test('la vérification est limitée à 60 décisions par minute', async ({ page }) => {
  test.slow();
  await isolate(page);
  await seed(page);

  const responses = await Promise.all(
    Array.from({ length: 62 }, () =>
      page.request.post('/api/actor-verification', {
        headers: { Origin: BASE_URL },
        data: { actorId: ficheId, verified: true },
      }),
    ),
  );
  const statuses = responses.map((response) => response.status());
  expect(statuses.filter((status) => status === 200)).toHaveLength(1);
  expect(statuses).toContain(429);
});
