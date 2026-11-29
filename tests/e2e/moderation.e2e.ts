import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { t, type Locale } from '../../src/lib/i18n';
import { closeRlsClient, createRlsClient, deleteModerationLogs } from '../rls/setup';
import { testAdminClient } from './support/role-fixtures';

/** P5.1 : file d'administration, décision atomique et motif au refus (ADR-014). */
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
const CATEGORIE = '10000000-0000-4000-8000-000000000001';
const OUTBOX_DIR = join(process.cwd(), 'test-results');

const createdIds: string[] = [];
const createdContent: { table: 'annonces' | 'events'; id: string }[] = [];
const createdFiches: string[] = [];

test.afterEach(async () => {
  // Le journal est immuable par construction : la fenêtre de break-glass de
  // tests/rls/setup.ts est réutilisée ici, avant la suppression des comptes
  // référencés par `moderation_log.admin_id`. Aucune donnée utilisateur réelle.
  const uidNettoyage = createdIds.splice(0);
  if (uidNettoyage.length > 0) {
    const journal = await createRlsClient();
    try {
      await deleteModerationLogs(journal, [], uidNettoyage);
    } finally {
      await closeRlsClient(journal);
    }
  }

  const admin = testAdminClient();
  for (const item of createdContent.splice(0)) {
    try {
      await admin.from(item.table).delete().eq('id', item.id);
    } catch {
      // Nettoyage best effort : aucune erreur ni jeton imprimé.
    }
  }
  for (const fiche of createdFiches.splice(0)) {
    try {
      await admin.from('acteurs_culturels').delete().eq('id', fiche);
    } catch {
      // Nettoyage best effort.
    }
  }
  for (const id of uidNettoyage) {
    try {
      await admin.auth.admin.deleteUser(id);
    } catch {
      // Nettoyage best effort : aucune erreur ni jeton imprimé.
    }
  }
});

function newEmail(): string {
  return `moderation-${Date.now()}-${randomUUID().slice(0, 8)}@example.test`;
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

async function prepareAdmin(page: Page): Promise<string> {
  const email = newEmail();
  const admin = testAdminClient();
  const created = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  expect(created.error, 'compte admin de test créé').toBeNull();
  const id = created.data.user?.id;
  expect(id, 'identifiant du compte de test').toBeTruthy();
  createdIds.push(id as string);

  const profile = await admin.from('users').upsert(
    {
      id: id as string,
      nom: 'Admin P5',
      email,
      role: 'admin',
      langue_preferee: 'fr',
    },
    { onConflict: 'id' },
  );
  expect(profile.error, 'profil admin relu en base').toBeNull();

  await page.goto(`/fr/${SIGNIN_SEGMENTS.fr}`);
  await hydratedForm(page);
  await page.getByLabel('Adresse email').fill(email);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/fr\/compte\/?$/, { timeout: 10_000 });
  return id as string;
}

async function seedPending(page: Page): Promise<{ annonce: string; event: string }> {
  const admin = testAdminClient();
  const ficheId = randomUUID();
  const insertedFiche = await admin.from('acteurs_culturels').insert({
    id: ficheId,
    nom: 'Acteur P5 e2e',
    type: 'artiste',
    ville: 'Luanda',
    statut_fiche: 'revendiquee',
  });
  expect(insertedFiche.error, 'fiche de test créée').toBeNull();
  createdFiches.push(ficheId);

  const annonceId = randomUUID();
  const eventId = randomUUID();
  const annonce = await admin.from('annonces').insert({
    id: annonceId,
    acteur_id: ficheId,
    titre: 'Annonce e2e P5.1',
    contenu: 'Annonce culturelle fictive de test.',
    langue: 'pt',
    format: 'actualite',
    origine: 'acteur',
    statut: 'en_attente',
    slug: `annonce-p5-e2e-${annonceId.slice(0, 8)}`,
    categorie_id: CATEGORIE,
    donnees: { date: '2027-06-01' },
  });
  expect(annonce.error, 'annonce en attente créée').toBeNull();
  createdContent.push({ table: 'annonces', id: annonceId });

  const event = await admin.from('events').insert({
    id: eventId,
    acteur_id: ficheId,
    titre: 'Événement e2e P5.1',
    description: 'Événement fictif de test.',
    ville: 'Luanda',
    commune: 'Luanda Sul',
    quartier: 'Alvalade',
    date_event: '2027-06-10T18:00:00Z',
    slug: `event-p5-e2e-${eventId.slice(0, 8)}`,
    origine: 'acteur',
    statut: 'en_attente',
    categorie_id: CATEGORIE,
    contact: '+244923000000',
    prix_kz: 0,
    gratuit: true,
    langue: 'fr',
  });
  expect(event.error, 'événement en attente créé').toBeNull();
  createdContent.push({ table: 'events', id: eventId });

  await page.goto(`/fr/${ADMIN_SEGMENTS.fr}`);
  return { annonce: annonceId, event: eventId };
}

test('file visible en trois langues, validation et refus avec motif', async ({ page }) => {
  test.slow();
  await isolate(page);
  await prepareAdmin(page);
  const ids = await seedPending(page);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('fr', 'auth.admin.title'));
  await expect(page.locator('[data-space-content="adminSpace"]')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: t('fr', 'moderation.section.annonces') }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: t('fr', 'moderation.section.events') }),
  ).toBeVisible();
  await expect(page.getByTestId('moderation-annonce')).toHaveCount(1);
  await expect(page.getByTestId('moderation-event')).toHaveCount(1);
  await page.screenshot({ path: join(OUTBOX_DIR, 'p5-1-file-moderation-fr.png') });

  // Une origine étrangère est refusée avant même la lecture du corps.
  const crossOrigin = await page.request.post('/api/moderation', {
    headers: { Origin: 'https://exemple.invalid' },
    data: {
      contentType: 'annonce',
      contentId: ids.annonce,
      action: 'valide',
    },
  });
  expect(crossOrigin.status()).toBe(403);
  expect((await crossOrigin.json()).errorKey).toBeTruthy();

  // Validation de l'annonce : aucun motif demandé, retrait de la file.
  await page.getByTestId('moderation-annonce').click();
  await expect(page.getByRole('heading', { name: 'Annonce e2e P5.1' })).toBeVisible();
  // Statut rendu par libellé ET point coloré : jamais la couleur seule (ADR-014 §4).
  const status = page.locator('dt', { has: page.getByTestId('moderation-status-dot') });
  await expect(page.getByTestId('moderation-status-dot')).toHaveClass(/bg-ochre/);
  await expect(status).toContainText(t('fr', 'moderation.status.enAttente'));
  await page.getByTestId('moderation-validate').click();
  await expect(page.getByTestId('moderation-feedback')).toHaveText(
    t('fr', 'moderation.success.valide'),
  );
  await expect(page.getByTestId('moderation-annonce')).toHaveCount(0);

  // Refus de l'événement : le motif est exigé avant tout appel API.
  await page.getByTestId('moderation-event').click();
  await page.getByTestId('moderation-reject').click();
  await expect(page.getByTestId('moderation-feedback')).toHaveText(
    t('fr', 'moderation.error.reason'),
  );
  await page.getByTestId('moderation-motif').fill('Hors agenda culturel.');
  await page.getByTestId('moderation-reject').click();
  await expect(page.getByTestId('moderation-feedback')).toHaveText(
    t('fr', 'moderation.success.rejete'),
  );
  await expect(page.getByTestId('moderation-event')).toHaveCount(0);

  const admin = testAdminClient();
  const annonce = await admin
    .from('annonces')
    .select('statut, published_at')
    .eq('id', ids.annonce)
    .maybeSingle();
  expect(annonce.data?.statut).toBe('valide');
  expect(annonce.data?.published_at).not.toBeNull();
  const event = await admin.from('events').select('statut').eq('id', ids.event).maybeSingle();
  expect(event.data?.statut).toBe('rejete');
  const journal = await admin
    .from('moderation_log')
    .select('content_type, action, raison')
    .in('content_id', [ids.annonce, ids.event]);
  expect(journal.data).toHaveLength(2);
  expect(journal.data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ content_type: 'annonce', action: 'valide', raison: null }),
      expect.objectContaining({
        content_type: 'event',
        action: 'rejete',
        raison: 'Hors agenda culturel.',
      }),
    ]),
  );
});

test('les sections de la file sont traduites en portugais et en anglais', async ({ page }) => {
  test.slow();
  await isolate(page);
  await prepareAdmin(page);
  await seedPending(page);

  for (const locale of ['pt', 'en'] as const) {
    await page.goto(`/${locale}/${ADMIN_SEGMENTS[locale]}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t(locale, 'auth.admin.title'));
    await expect(
      page.getByRole('heading', { name: t(locale, 'moderation.section.annonces') }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: t(locale, 'moderation.section.events') }),
    ).toBeVisible();
    await page.screenshot({ path: join(OUTBOX_DIR, `p5-1-file-moderation-${locale}.png`) });
  }
});
