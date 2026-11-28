import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { t, type Locale } from '../../src/lib/i18n';
import { testAdminClient } from './support/role-fixtures';

/** P4.1 : formulaire en trois langues, soumission en français, membre → acteur. */
const OUTBOX = join(process.cwd(), 'test-results', 'mail-outbox.jsonl');
const PASSWORD = 'PalavraPass12';
const CREATE_SEGMENTS: Record<Locale, string> = {
  pt: 'criarfiche',
  fr: 'creerfiche',
  en: 'createprofile',
};
const createdIds: string[] = [];

type OutboxEntry = { readonly to: string; readonly template: string; readonly body: string };

test.afterEach(async () => {
  const admin = testAdminClient();
  for (const id of createdIds.splice(0)) {
    try {
      // La fiche référence users sans cascade : on la supprime avant le compte.
      await admin.from('acteurs_culturels').delete().eq('user_id', id);
      await admin.auth.admin.deleteUser(id);
    } catch {
      // Nettoyage best effort : aucune erreur ni jeton imprimé.
    }
  }
});

function newEmail(): string {
  return `actor-${Date.now()}-${randomUUID().slice(0, 8)}@example.test`;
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

async function lastLink(email: string, template: string): Promise<string> {
  const raw = existsSync(OUTBOX) ? readFileSync(OUTBOX, 'utf8') : '';
  const entries = raw
    .split(/\r?\n/)
    .filter((line) => line.length > 0)
    .flatMap((line): OutboxEntry[] => {
      try {
        return [JSON.parse(line) as OutboxEntry];
      } catch {
        return [];
      }
    })
    .reverse();
  const message = entries.find((entry) => entry.to === email && entry.template === template);
  expect(message, `email « ${template} » du compte de test`).toBeTruthy();
  const link = /https?:\/\/\S+/.exec(message?.body ?? '')?.[0];
  expect(link, 'lien du message').toBeTruthy();
  return link as string;
}

async function prepareMember(page: Page): Promise<string> {
  const email = newEmail();
  await page.goto('/fr/creercompte');
  await hydratedForm(page);
  await page.getByLabel('Nom').fill('Maria Silva');
  await page.getByLabel('Adresse email').fill(email);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Créer un compte' }).click();
  await expect(page.locator('p[role="status"], p[role="alert"]')).toContainText(
    'Nous avons envoyé un lien',
  );

  // Enregistrer l'identifiant dès que le compte existe : un échec ultérieur
  // ne laisse pas de compte orphelin (la fiche est supprimée avant le compte).
  const admin = testAdminClient();
  const found = await admin.from('users').select('id').eq('email', email).maybeSingle();
  expect(found.data?.id, 'compte de test présent').toBeTruthy();
  const id = found.data!.id as string;
  createdIds.push(id);

  await page.goto(await lastLink(email, 'verify'));
  await hydratedForm(page);
  await expect(page.locator('p[role="status"], p[role="alert"]')).toContainText(
    'Adresse email confirmée',
  );

  await page.goto('/fr/connexion');
  await hydratedForm(page);
  await page.getByLabel('Adresse email').fill(email);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/fr\/compte\/?$/, { timeout: 10_000 });
  return id;
}

test('le formulaire est disponible en trois langues et le membre devient acteur', async ({
  page,
}) => {
  // Parcours long : inscription + confirmation par email + trois langues +
  // sondes API + soumission. 30 s sont insuffisantes au premier compile.
  test.slow();
  await isolate(page);
  await prepareMember(page);

  for (const locale of ['pt', 'fr', 'en'] as const) {
    await page.goto(`/${locale}/${CREATE_SEGMENTS[locale]}`);
    await hydratedForm(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      t(locale, 'actorProfile.create.title'),
    );
    await expect(page.getByLabel(t(locale, 'actorProfile.field.ville'))).toBeVisible();
  }

  // Sondes API directes : origine absente → 403 ; champ privé ignoré mais URL
  // interdite → 400 avec une clé i18n, jamais un détail SQL.
  const api = new URL('/api/actor-profile', page.url()).toString();
  const noOrigin = await page.context().request.post(api, {
    data: { nom: 'Telma Lee', type: 'artiste', ville: 'Luanda' },
  });
  expect(noOrigin.status()).toBe(403);

  const badUrl = await page.context().request.post(api, {
    headers: { origin: new URL(page.url()).origin },
    data: {
      nom: 'Telma Lee',
      type: 'artiste',
      ville: 'Luanda',
      role: 'admin',
      photo: 'javascript:alert(1)',
    },
  });
  expect(badUrl.status()).toBe(400);
  expect((await badUrl.json()).errorKey).toBe('validation.actorProfile.photo');

  await page.goto('/fr/creerfiche');
  await hydratedForm(page);
  await page.getByLabel(t('fr', 'actorProfile.field.nom')).fill('Telma Lee');
  await page.getByLabel(t('fr', 'actorProfile.field.type')).selectOption('artiste');
  await page.getByLabel(t('fr', 'actorProfile.field.ville')).selectOption({ label: 'Luanda' });
  await page.getByLabel(t('fr', 'actorProfile.field.commune')).selectOption({ label: 'Talatona' });
  await page.getByLabel(t('fr', 'actorProfile.field.bio')).fill('Cantora de semba.');
  await page.getByLabel(t('fr', 'actorProfile.field.telephone')).fill('+244 923 000 111');
  await page.getByLabel(t('fr', 'actorProfile.field.email')).fill('contacto@exemplo.cultura');
  await page.getByLabel(t('fr', 'actorProfile.field.liens')).fill('https://exemplo.cultura');
  await page.getByRole('button', { name: t('fr', 'actorProfile.submit') }).click();

  await expect(page.locator('[role="status"]')).toContainText(t('fr', 'actorProfile.success'));
  await expect(page.getByRole('link', { name: t('fr', 'actorProfile.successLink') })).toBeVisible();

  await page.goto('/fr/espaceacteur');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('fr', 'auth.actor.title'));
});
