import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { t, type Locale } from '../../src/lib/i18n';
import { closeRlsClient, createRlsClient, deleteModerationLogs } from '../rls/setup';
import { testAdminClient } from './support/role-fixtures';

/** P5.3 — file de signalements : création publique, traitement admin et limitation (ADR-016). */
const PASSWORD = 'PalavraPass12';
const ADMIN_SEGMENTS: Record<Locale, string> = {
  pt: 'espacoadmin',
  fr: 'espaceadmin',
  en: 'adminspace',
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
const createdTargets: string[] = [];
const createdFiches: string[] = [];
const CATEGORIE = '10000000-0000-4000-8000-000000000001';
let annonceId = '';
let eventId = '';

test.afterEach(async () => {
  const admin = testAdminClient();
  await admin.from('signalements').delete().in('annonce_id', createdTargets);
  await admin.from('signalements').delete().in('event_id', createdTargets);

  const journal = await createRlsClient();
  try {
    await deleteModerationLogs(journal, createdTargets, createdIds);
  } finally {
    await closeRlsClient(journal);
  }

  await admin.from('events').delete().in('id', createdTargets);
  await admin.from('annonces').delete().in('id', createdTargets);
  createdTargets.splice(0);

  for (const fiche of createdFiches.splice(0)) {
    await admin.from('acteurs_culturels').delete().eq('id', fiche);
  }

  for (const id of createdIds.splice(0)) {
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

async function isolate(page: Page): Promise<string> {
  const [a, b, c] = randomBytes(3);
  const ip = `10.${a}.${b}.${c}`;
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': ip });
  return ip;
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

async function createUser(email: string, role: 'admin' | 'membre'): Promise<void> {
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
      nom: `Utilisateur P5.3 ${role}`,
      email,
      role,
      langue_preferee: 'fr',
    },
    { onConflict: 'id' },
  );
  expect(profile.error, 'profil relu en base').toBeNull();
}

function fileItems(page: Page) {
  return page.getByTestId('signalement-panel').getByTestId('signalement-item');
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

async function seed(page: Page): Promise<void> {
  const email = newEmail('admin-p53');
  await createUser(email, 'admin');

  annonceId = randomUUID();
  eventId = randomUUID();
  const ficheId = randomUUID();
  const admin = testAdminClient();
  const fiche = await admin.from('acteurs_culturels').insert({
    id: ficheId,
    statut_fiche: 'revendiquee',
    nom: 'Acteur P5.3',
    type: 'artiste',
    ville: 'Luanda',
    commune: 'Cazenga',
  });
  expect(fiche.error, 'fiche d’acteur de test créée').toBeNull();
  createdFiches.push(ficheId);

  const annonce = await admin.from('annonces').insert({
    id: annonceId,
    acteur_id: ficheId,
    titre: 'Anúncio cultural P5.3',
    contenu: 'Conteúdo de teste',
    format: 'annonce_officielle',
    langue: 'pt',
    categorie_id: CATEGORIE,
    donnees: { date: '2027-01-01' },
    slug: `p53-${annonceId}`,
    origine: 'acteur',
    statut: 'valide',
  });
  expect(annonce.error, 'annonce culturelle valide créée').toBeNull();
  createdTargets.push(annonceId);
  const event = await admin.from('events').insert({
    id: eventId,
    acteur_id: ficheId,
    titre: 'Evento P5.3',
    ville: 'Luanda',
    commune: 'Cazenga',
    date_event: new Date().toISOString(),
    categorie_id: CATEGORIE,
    prix_kz: 0,
    gratuit: true,
    slug: `p53-${eventId}`,
    origine: 'acteur',
    langue: 'pt',
    statut: 'valide',
  });
  expect(event.error, 'événement valide créé').toBeNull();
  createdTargets.push(eventId);

  await signin(page, 'fr', email);
  await page.goto(`/fr/${ADMIN_SEGMENTS.fr}`);
}

async function publicReport(context: BrowserContext, ip: string, body: unknown) {
  return context.request.post('/api/signalements', {
    headers: { Origin: BASE_URL, 'x-forwarded-for': ip },
    data: body,
  });
}

test('signalement anonyme visible en admin, traité avec motif et tracé', async ({
  browser,
  page,
}) => {
  test.slow();
  const ip = await isolate(page);
  await seed(page);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('fr', 'auth.admin.title'));
  await expect(page.locator('[data-space-content="adminSpace"]')).toBeVisible();
  await expect(page.getByRole('heading', { name: t('fr', 'signalement.title') })).toBeVisible();
  await expect(fileItems(page)).toHaveCount(0);
  await page.screenshot({ path: join(OUTBOX_DIR, 'p5-3-signalements-fr-vide.png') });

  const anonymous = await browser.newContext({ baseURL: BASE_URL, locale: 'pt-PT' });
  const reportId: string = await (async () => {
    try {
      await anonymous.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
      const response = await publicReport(anonymous, ip, {
        annonceId,
        motif: '  Anúncio duplicado.  ',
      });
      expect(response.status(), 'création publique anonyme').toBe(201);
      const payload = (await response.json()) as { readonly id: string; readonly status: string };
      expect(payload.status).toBe('signale');
      return payload.id;
    } finally {
      await anonymous.close();
    }
  })();

  const admin = testAdminClient();
  const row = await admin
    .from('signalements')
    .select('statut, motif, user_id')
    .eq('id', reportId)
    .maybeSingle();
  expect(row.data).toMatchObject({ statut: 'ouvert', motif: 'Anúncio duplicado.', user_id: null });

  await page.reload();
  await expect(fileItems(page)).toHaveCount(1);
  await fileItems(page).click();
  await expect(page.getByText('Anúncio duplicado.', { exact: true })).toBeVisible();
  await expect(page.getByText('Anúncio cultural P5.3', { exact: true }).first()).toBeVisible();
  await page.screenshot({ path: join(OUTBOX_DIR, 'p5-3-signalements-fr-detail.png') });

  // Une origine étrangère est refusée avant la lecture du corps.
  const crossOrigin = await page.request.post('/api/signalements/traiter', {
    headers: { Origin: 'https://exemple.invalid' },
    data: { signalementId: reportId, motif: 'Motif' },
  });
  expect(crossOrigin.status()).toBe(403);

  const crossOriginCreate = await page.request.post('/api/signalements', {
    headers: { Origin: 'https://exemple.invalid' },
    data: { annonceId, motif: 'Origine étrangère' },
  });
  expect(crossOriginCreate.status()).toBe(403);

  // Le motif de traitement est exigé par la validation serveur.
  const withoutReason = await page.request.post('/api/signalements/traiter', {
    headers: { Origin: BASE_URL },
    data: { signalementId: reportId, motif: '   ' },
  });
  expect(withoutReason.status()).toBe(400);
  expect(((await withoutReason.json()) as { readonly errorKey: string }).errorKey).toBe(
    'signalement.error.reason',
  );

  await page.getByTestId('signalement-traitement-motif').fill('  Conteúdo verificado.  ');
  await page.getByTestId('signalement-traiter').click();
  await expect(page.getByTestId('signalement-feedback')).toHaveText(
    t('fr', 'signalement.success.traite'),
  );
  await expect(fileItems(page)).toHaveCount(0);

  expect(
    (await admin.from('signalements').select('statut, motif').eq('id', reportId).maybeSingle())
      .data,
  ).toMatchObject({ statut: 'traitee', motif: 'Anúncio duplicado.' });
  const journal = await admin
    .from('moderation_log')
    .select('action, raison, content_type, content_id, admin_id')
    .eq('content_id', annonceId);
  expect(journal.data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        action: 'traite_signalement',
        raison: 'Conteúdo verificado.',
        content_type: 'annonce',
        content_id: annonceId,
      }),
    ]),
  );
});

test('section traduite PT/EN et signalement d’événement visible en admin', async ({
  browser,
  page,
}) => {
  test.slow();
  const ip = await isolate(page);
  await seed(page);

  for (const locale of ['pt', 'en'] as const) {
    await page.goto(`/${locale}/${ADMIN_SEGMENTS[locale]}`);
    await expect(page.getByRole('heading', { name: t(locale, 'signalement.title') })).toBeVisible();
    await page.screenshot({ path: join(OUTBOX_DIR, `p5-3-signalements-${locale}.png`) });
  }

  const anonymous = await browser.newContext({ baseURL: BASE_URL, locale: 'fr-FR' });
  try {
    await anonymous.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    const response = await publicReport(anonymous, ip, {
      eventId,
      motif: 'Evento cancelado',
    });
    expect(response.status()).toBe(201);
  } finally {
    await anonymous.close();
  }

  await page.goto(`/fr/${ADMIN_SEGMENTS.fr}`);
  await expect(fileItems(page)).toHaveCount(1);
  await fileItems(page).click();
  await expect(page.getByText('Evento P5.3', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(t('fr', 'signalement.item.event'), { exact: true })).toBeVisible();
});

test('un membre connecté ne peut pas traiter un signalement', async ({ page }) => {
  test.slow();
  const ip = await isolate(page);
  await seed(page);

  const memberEmail = newEmail('membre-p53');
  await createUser(memberEmail, 'membre');
  await signin(page, 'fr', memberEmail);

  const created = await page.request.post('/api/signalements', {
    headers: { Origin: BASE_URL, 'x-forwarded-for': ip },
    data: { eventId, motif: 'Signalement d’un membre' },
  });
  expect(created.status()).toBe(201);
  const reportId = ((await created.json()) as { readonly id: string }).id;

  const refused = await page.request.post('/api/signalements/traiter', {
    headers: { Origin: BASE_URL },
    data: { signalementId: reportId, motif: 'Décision forgée' },
  });
  expect(refused.status()).toBe(403);
  // La garde HTTP refuse avant la RPC : la clé générique est délibérément
  // identique aux autres refus d'accès, sans indice sur le rôle attendu.
  expect(((await refused.json()) as { readonly errorKey: string }).errorKey).toBe(
    'auth.error.generic',
  );
});

/** Garde de non-régression de la limitation de débit anonyme (5 / 10 min). */
test('la création publique est limitée à 5 signalements par fenêtre', async ({ browser }) => {
  test.slow();
  const [a, b, c] = randomBytes(3);
  const ip = `10.${a}.${b}.${c}`;
  const cible = randomUUID();
  const admin = testAdminClient();
  const event = await admin.from('events').insert({
    id: cible,
    titre: 'Evento limite P5.3',
    ville: 'Luanda',
    commune: 'Cazenga',
    date_event: new Date().toISOString(),
    categorie_id: CATEGORIE,
    prix_kz: 0,
    gratuit: true,
    slug: `p53-limite-${cible}`,
    origine: 'acteur',
    langue: 'pt',
    statut: 'valide',
  });
  expect(event.error, 'événement de limitation créé').toBeNull();
  createdTargets.push(cible);

  const context = await browser.newContext({ baseURL: BASE_URL, locale: 'pt-PT' });
  try {
    await context.setExtraHTTPHeaders({ 'x-forwarded-for': ip });
    // Séquentiel : ce scénario prouve le seuil 5 / 600 s en développement.
    // L'atomicité sous requêtes parallèles est prouvée par
    // tests/rls/rate-limit.test.ts (ADR-017).
    const responses = [];
    for (let i = 0; i < 7; i += 1) {
      responses.push(
        await publicReport(context, ip, { eventId: cible, motif: 'Motif de limitation' }),
      );
    }
    const statuses = responses.map((response) => response.status());
    expect(statuses.filter((status) => status === 201)).toHaveLength(5);
    expect(statuses).toContain(429);
  } finally {
    await context.close();
  }
});
