import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { t, type Locale } from '../../src/lib/i18n';
import { testAdminClient } from './support/role-fixtures';

/** P4.2 : annonces par format, garde acteur et soumission pour validation. */
const OUTBOX = join(process.cwd(), 'test-results', 'mail-outbox.jsonl');
const PASSWORD = 'PalavraPass12';
const CREATE_SEGMENTS: Record<Locale, string> = {
  pt: 'criaranuncio',
  fr: 'creerannonce',
  en: 'createannouncement',
};
const createdIds: string[] = [];
const createdFiches: string[] = [];

type OutboxEntry = { readonly to: string; readonly template: string; readonly body: string };

test.afterEach(async () => {
  const admin = testAdminClient();
  for (const fiche of createdFiches.splice(0)) {
    try {
      await admin.from('annonces').delete().eq('acteur_id', fiche);
      await admin.from('acteurs_culturels').delete().eq('id', fiche);
    } catch {
      // Nettoyage best effort : aucune erreur ni jeton imprimé.
    }
  }
  for (const id of createdIds.splice(0)) {
    try {
      await admin.auth.admin.deleteUser(id);
    } catch {
      // Nettoyage best effort : aucune erreur ni jeton imprimé.
    }
    try {
      const cle = 'annonce:' + createHash('md5').update(id).digest('hex');
      await admin.from('auth_rate_limits').delete().eq('key', cle);
    } catch {
      // Nettoyage best effort : aucune erreur ni jeton imprimé.
    }
  }
});

function newEmail(): string {
  return `annonce-${Date.now()}-${randomUUID().slice(0, 8)}@example.test`;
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

async function prepareActor(page: Page): Promise<{ userId: string; ficheId: string }> {
  const email = newEmail();
  await page.goto('/fr/creercompte');
  await hydratedForm(page);
  await page.getByLabel('Nom').fill('Telma Lee');
  await page.getByLabel('Adresse email').fill(email);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Créer un compte' }).click();
  await expect(page.locator('p[role="status"], p[role="alert"]')).toContainText(
    'Nous avons envoyé un lien',
  );

  const admin = testAdminClient();
  const found = await admin.from('users').select('id').eq('email', email).maybeSingle();
  expect(found.data?.id, 'compte de test présent').toBeTruthy();
  const userId = found.data!.id as string;
  createdIds.push(userId);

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

  // Garde P3.2 sur l'API : un membre sans fiche est refusé avant lecture du corps.
  const apiMembre = new URL('/api/annonces', page.url()).toString();
  const refusMembre = await page.context().request.post(apiMembre, {
    headers: { origin: new URL(page.url()).origin },
    data: {
      format: 'actualite',
      langue: 'fr',
      titre: 'Membre refusé',
      contenu: 'Contenu de test.',
      categorie_id: '10000000-0000-4000-8000-000000000001',
      date: '2027-04-01',
    },
  });
  expect(refusMembre.status(), 'un membre ne peut pas créer d’annonce').toBe(403);

  // Garde P3.2 inchangée : un membre sans fiche est renvoyé vers la création.
  await page.goto(`/fr/${CREATE_SEGMENTS.fr}`);
  await expect(page).toHaveURL(/\/fr\/creerfiche\/?$/, { timeout: 10_000 });

  // La fiche est créée par la RPC P4.1 : le rôle passe de `membre` à `acteur`.
  const fiche = await page
    .context()
    .request.post(new URL('/api/actor-profile', page.url()).toString(), {
      headers: { origin: new URL(page.url()).origin },
      data: {
        nom: 'Telma Lee',
        type: 'artiste',
        ville: 'Luanda',
        commune: 'Talatona',
      },
    });
  expect(fiche.status(), 'création de la fiche').toBe(200);
  const stored = await admin
    .from('acteurs_culturels')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();
  expect(stored.data?.id, 'fiche de test présente').toBeTruthy();
  const ficheId = stored.data!.id as string;
  createdFiches.push(ficheId);

  return { userId, ficheId };
}

test('formulaire en trois langues, champs par format et soumission pour validation', async ({
  page,
}) => {
  test.slow();
  await isolate(page);
  const { ficheId } = await prepareActor(page);

  for (const locale of ['pt', 'fr', 'en'] as const) {
    await page.goto(`/${locale}/${CREATE_SEGMENTS[locale]}`);
    await hydratedForm(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      t(locale, 'annonceCreate.create.title'),
    );
    await expect(
      page.getByRole('heading', { level: 2, name: t(locale, 'actor.benefits.title') }),
    ).toBeVisible();
    // P4.6 : preuve visuelle de l'encart à 360 px et sur desktop (guide §10.1).
    if (locale === 'pt') {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.screenshot({
        path: join(process.cwd(), 'test-results', 'p4-6-annonce-pt-360.png'),
        fullPage: true,
      });
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.screenshot({
        path: join(process.cwd(), 'test-results', 'p4-6-annonce-pt-desktop.png'),
        fullPage: true,
      });
    }
    await expect(page.getByLabel(t(locale, 'annonceCreate.field.format'))).toBeVisible();
    await expect(page.getByLabel(t(locale, 'annonceCreate.field.langue'))).toHaveValue(locale);
    await expect(page.getByText(t(locale, 'annonceCreate.empty.title'))).toBeVisible();
  }

  // Le changement de format ne réinitialise pas le titre et annonce le changement.
  await page.goto(`/fr/${CREATE_SEGMENTS.fr}`);
  await hydratedForm(page);
  const titre = page.getByLabel(t('fr', 'annonceCreate.field.titre'));
  await page.getByLabel(t('fr', 'annonceCreate.field.format')).selectOption('video');
  await titre.fill('Vidéo de semba');
  await expect(page.getByLabel(t('fr', 'annonceCreate.field.youtubeUrl'))).toBeVisible();
  await expect(page.getByLabel(t('fr', 'annonceCreate.field.realisateur'))).toHaveCount(0);
  await page.getByLabel(t('fr', 'annonceCreate.field.format')).selectOption('film');
  await expect(titre).toHaveValue('Vidéo de semba');
  await expect(page.getByLabel(t('fr', 'annonceCreate.field.realisateur'))).toBeVisible();

  // Sondes API : origine absente → 403 ; URL libre et champs privilégiés → 400
  // avec une clé i18n, jamais un détail SQL.
  const api = new URL('/api/annonces', page.url()).toString();
  const noOrigin = await page.context().request.post(api, {
    data: {
      format: 'actualite',
      langue: 'fr',
      titre: 'Sans origine',
      contenu: 'Contenu de test.',
      categorie_id: '10000000-0000-4000-8000-000000000001',
      date: '2027-04-01',
    },
  });
  expect(noOrigin.status()).toBe(403);

  const badUrl = await page.context().request.post(api, {
    headers: { origin: new URL(page.url()).origin },
    data: {
      format: 'video',
      langue: 'fr',
      titre: 'Lien interdit',
      youtube_url: 'javascript:alert(1)',
      description_courte: 'Description de test.',
      statut: 'valide',
      acteur_id: '11111111-1111-4111-8111-111111111111',
    },
  });
  expect(badUrl.status()).toBe(400);
  expect((await badUrl.json()).errorKey).toBe('validation.annonce.lienNonAutorise');

  const viaApi = await page.context().request.post(api, {
    headers: { origin: new URL(page.url()).origin },
    data: {
      format: 'actualite',
      langue: 'fr',
      titre: 'Annonce API forgée',
      contenu: 'Contenu de test.',
      categorie_id: '10000000-0000-4000-8000-000000000001',
      date: '2027-04-01',
      statut: 'valide',
      acteur_id: '11111111-1111-4111-8111-111111111111',
      origine: 'equipe',
      slug: 'forge',
      published_at: '2026-01-01T00:00:00Z',
    },
  });
  expect(viaApi.status()).toBe(200);

  // Soumission via l'interface en français : le statut reste `en_attente` et
  // la fiche est dérivée côté base, malgré les champs forgés de la sonde.
  await page.goto(`/fr/${CREATE_SEGMENTS.fr}`);
  await hydratedForm(page);
  await page.getByLabel(t('fr', 'annonceCreate.field.format')).selectOption('actualite');
  await page.getByLabel(t('fr', 'annonceCreate.field.langue')).selectOption('pt');
  await page.getByLabel(t('fr', 'annonceCreate.field.titre')).fill('Annonce e2e P4.2');
  await page
    .getByLabel(t('fr', 'annonceCreate.field.categorie'))
    .selectOption({ label: 'Musique' });
  await page.getByLabel(t('fr', 'annonceCreate.field.date')).fill('2027-05-12');
  await page
    .getByLabel(t('fr', 'annonceCreate.field.contenu'))
    .fill('Annonce culturelle fictive de test.');
  await page.getByRole('button', { name: t('fr', 'annonceCreate.submit') }).click();
  await expect(
    page.getByRole('heading', { name: t('fr', 'annonceCreate.success.title') }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: t('fr', 'annonceCreate.success.action') }),
  ).toBeVisible();

  const admin = testAdminClient();
  const rows = await admin
    .from('annonces')
    .select(
      'id, titre, acteur_id, origine, statut, format, langue, donnees, youtube_url, published_at, slug',
    )
    .eq('acteur_id', ficheId);
  expect(rows.error).toBeNull();
  expect(rows.data?.length).toBe(2);
  for (const row of rows.data ?? []) {
    expect(row.acteur_id).toBe(ficheId);
    expect(row.origine).toBe('acteur');
    expect(row.statut).toBe('en_attente');
    expect(row.published_at).toBeNull();
  }
  const viaSonde = (rows.data ?? []).find((row) => row.titre === 'Annonce API forgée');
  expect(viaSonde, 'annonce créée par la sonde API').toBeTruthy();
  expect(viaSonde!.format).toBe('actualite');
  expect(viaSonde!.langue).toBe('fr');
  expect(viaSonde!.acteur_id).toBe(ficheId);
  expect(viaSonde!.origine).toBe('acteur');
  expect(viaSonde!.statut).toBe('en_attente');
  expect(viaSonde!.published_at).toBeNull();
  expect(viaSonde!.slug).not.toBe('forge');
  expect(viaSonde!.slug).toMatch(/^annonce-api-forgee-[0-9a-f]{10}$/);

  const viaFormulaire = (rows.data ?? []).find((row) => row.titre === 'Annonce e2e P4.2');
  expect(viaFormulaire, 'annonce créée par le formulaire').toBeTruthy();
  expect(viaFormulaire!.format).toBe('actualite');
  expect(viaFormulaire!.langue).toBe('pt');
  expect(viaFormulaire!.donnees).toMatchObject({ date: '2027-05-12' });
  expect(viaFormulaire!.youtube_url).toBeNull();
});
