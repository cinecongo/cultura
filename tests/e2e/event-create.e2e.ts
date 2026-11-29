import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { t, tp, type Locale } from '../../src/lib/i18n';
import { testAdminClient } from './support/role-fixtures';

/** P4.3 : création d'événement par un acteur, doublon non bloquant et limite. */
const OUTBOX = join(process.cwd(), 'test-results', 'mail-outbox.jsonl');
const PASSWORD = 'PalavraPass12';
const CREATE_SEGMENTS: Record<Locale, string> = {
  pt: 'criarevento',
  fr: 'creerevenement',
  en: 'createevent',
};
const CATEGORIE = '10000000-0000-4000-8000-000000000001';
const createdIds: string[] = [];
const createdFiches: string[] = [];
const createdEvents: string[] = [];

type OutboxEntry = { readonly to: string; readonly template: string; readonly body: string };

test.afterEach(async () => {
  const admin = testAdminClient();
  for (const event of createdEvents.splice(0)) {
    try {
      await admin.from('events').delete().eq('id', event);
    } catch {
      // Nettoyage best effort : aucune erreur ni jeton imprimé.
    }
  }
  for (const fiche of createdFiches.splice(0)) {
    try {
      await admin.from('events').delete().eq('acteur_id', fiche);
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
      await admin.from('auth_rate_limits').delete().in('key', rateLimitKeys(id));
    } catch {
      // Nettoyage best effort : aucune erreur ni jeton imprimé.
    }
  }
});

/** Les deux fenêtres de limitation : HMAC TS et md5 SQL, sans journaliser le secret. */
function rateLimitKeys(userId: string): string[] {
  const secret = process.env.AUTH_RATE_LIMIT_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  return [
    createHmac('sha256', secret).update(`evenement:${userId.trim().toLowerCase()}`).digest('hex'),
    'evenement:' + createHash('md5').update(userId).digest('hex'),
  ];
}

function newEmail(): string {
  return `event-${Date.now()}-${randomUUID().slice(0, 8)}@example.test`;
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

async function prepareActor(
  page: Page,
): Promise<{ readonly ficheId: string; readonly userId: string }> {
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
  const apiMembre = new URL('/api/evenements', page.url()).toString();
  const refusMembre = await page.context().request.post(apiMembre, {
    headers: { origin: new URL(page.url()).origin },
    data: { titre: 'Membre refusé' },
  });
  expect(refusMembre.status(), 'un membre ne peut pas créer d’événement').toBe(403);

  await page.goto(`/fr/${CREATE_SEGMENTS.fr}`);
  await expect(page).toHaveURL(/\/fr\/creerfiche\/?$/, { timeout: 10_000 });

  // La fiche P4.1 est `revendiquee`, comme l'exige la RPC P4.3.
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
    .select('id, statut_fiche')
    .eq('user_id', userId)
    .maybeSingle();
  expect(stored.data?.statut_fiche).toBe('revendiquee');
  const ficheId = stored.data!.id as string;
  createdFiches.push(ficheId);
  return { ficheId, userId };
}

function apiBody(titre: string, overrides: Record<string, unknown> = {}) {
  return {
    titre,
    description: 'Description fictive de test.',
    date: '2027-06-12',
    heure: '19:00',
    ville: 'Luanda',
    commune: 'Talatona',
    quartier: 'Alvalade',
    lieu: 'Casa da Cultura',
    categorie_id: CATEGORIE,
    gratuit: true,
    prix_kz: 0,
    contact: '+244923000000',
    langue: 'fr',
    ...overrides,
  };
}

test('formulaire en trois langues, doublon averti, dérivation en base et limite à 20', async ({
  page,
}) => {
  test.slow();
  await isolate(page);
  const { ficheId, userId } = await prepareActor(page);

  for (const locale of ['pt', 'fr', 'en'] as const) {
    await page.goto(`/${locale}/${CREATE_SEGMENTS[locale]}`);
    await hydratedForm(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      t(locale, 'eventCreate.create.title'),
    );
    await expect(
      page.getByRole('heading', { level: 2, name: t(locale, 'actor.benefits.title') }),
    ).toBeVisible();
    // P4.6 : preuve visuelle de l'encart à 360 px et sur desktop (guide §10.1).
    if (locale === 'pt') {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.screenshot({
        path: join(process.cwd(), 'test-results', 'p4-6-event-pt-360.png'),
        fullPage: true,
      });
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.screenshot({
        path: join(process.cwd(), 'test-results', 'p4-6-event-pt-desktop.png'),
        fullPage: true,
      });
    }
    await expect(page.getByLabel(t(locale, 'eventCreate.field.titre'))).toBeVisible();
    await expect(page.getByLabel(t(locale, 'eventCreate.field.langue'))).toHaveValue(locale);
    await expect(page.getByText('Telma Lee')).toBeVisible();
  }

  const admin = testAdminClient();
  const api = new URL('/api/evenements', page.url()).toString();
  const origin = new URL(page.url()).origin;

  const noOrigin = await page.context().request.post(api, { data: apiBody('Sans origine') });
  expect(noOrigin.status()).toBe(403);

  const badPrice = await page.context().request.post(api, {
    headers: { origin },
    data: apiBody('Prix incohérent', { gratuit: false, prix_kz: 0 }),
  });
  expect(badPrice.status()).toBe(400);
  expect((await badPrice.json()).errorKey).toBe('validation.event.prix');

  const badQuartier = await page.context().request.post(api, {
    headers: { origin },
    data: apiBody('Sans quartier', { quartier: '   ' }),
  });
  expect(badQuartier.status()).toBe(400);
  expect((await badQuartier.json()).errorKey).toBe('validation.event.quartier');

  // Champs dérivés forgés : la zod les écarte et la RPC les dérive en base.
  const viaApi = await page.context().request.post(api, {
    headers: { origin },
    data: apiBody('Sonde API P4.3', {
      acteur_id: '11111111-1111-4111-8111-111111111111',
      statut: 'valide',
      origine: 'equipe',
      slug: 'forge',
      updated_at: '2020-01-01T00:00:00Z',
    }),
  });
  expect(viaApi.status()).toBe(200);
  const created = (await viaApi.json()) as { id: string };
  createdEvents.push(created.id);

  // Le pont forgé → base est vérifié sur la ligne réellement créée, pas
  // seulement sur le nettoyage : aucune valeur forgée ne doit survivre.
  const forgée = await admin
    .from('events')
    .select('acteur_id, origine, statut, slug, created_at, updated_at')
    .eq('id', created.id)
    .maybeSingle();
  expect(forgée.error).toBeNull();
  expect(forgée.data?.acteur_id).toBe(ficheId);
  expect(forgée.data?.origine).toBe('acteur');
  expect(forgée.data?.statut).toBe('en_attente');
  expect(forgée.data?.slug).not.toBe('forge');
  expect(forgée.data?.slug).toMatch(/^[a-z0-9-]+-[0-9a-f]{10}$/);
  expect(forgée.data?.created_at).not.toBe('2020-01-01T00:00:00Z');
  expect(forgée.data?.updated_at).toBeTruthy();

  // Événement publié proche : le formulaire doit avertir, puis créer malgré tout.
  const doublon = await admin
    .from('events')
    .insert({
      id: randomUUID(),
      acteur_id: ficheId,
      titre: 'Noite de Jazz ao Vivo',
      description: 'Événement publié de test.',
      ville: 'Luanda',
      commune: 'Talatona',
      quartier: 'Alvalade',
      lieu: 'Casa da Cultura',
      date_event: '2027-06-12T18:00:00Z',
      prix_kz: 0,
      gratuit: true,
      contact: '+244923000000',
      categorie_id: CATEGORIE,
      slug: 'noite-de-jazz-ao-vivo',
      origine: 'acteur',
      langue: 'fr',
      annule: false,
      statut: 'valide',
    })
    .select('id')
    .single();
  expect(doublon.error).toBeNull();
  createdEvents.push(doublon.data!.id as string);

  await page.goto(`/fr/${CREATE_SEGMENTS.fr}`);
  await hydratedForm(page);
  await page.getByLabel(t('fr', 'eventCreate.field.titre')).fill('Noite de Jazz ao Vivo');
  await page.getByLabel(t('fr', 'eventCreate.field.date')).fill('2027-06-12');
  await page.getByLabel(t('fr', 'eventCreate.field.heure')).fill('19:00');
  await page.getByLabel(t('fr', 'eventCreate.field.ville')).selectOption('Luanda');
  await page.getByLabel(t('fr', 'eventCreate.field.commune')).selectOption('Talatona');
  await page.getByLabel(t('fr', 'eventCreate.field.quartier')).fill('Alvalade');
  await page.getByLabel(t('fr', 'eventCreate.field.lieu')).fill('Casa da Cultura');
  await page.getByLabel(t('fr', 'eventCreate.field.categorie')).selectOption({ label: 'Musique' });
  await page.getByLabel(t('fr', 'eventCreate.field.contact')).fill('+244923000000');
  await page.getByLabel(t('fr', 'eventCreate.field.gratuit')).check();
  await page.getByRole('button', { name: t('fr', 'eventCreate.submit') }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: t('fr', 'eventCreate.duplicate.title') }),
  ).toBeVisible();
  await expect(page.getByText(tp('fr', 'eventCreate.duplicate.count', 1))).toBeVisible();

  await page.getByRole('button', { name: t('fr', 'eventCreate.duplicate.confirm') }).click();
  await expect(
    page.getByRole('heading', { name: t('fr', 'eventCreate.success.title') }),
  ).toBeVisible();

  const rows = await admin
    .from('events')
    .select(
      'id, titre, acteur_id, origine, statut, ville, commune, quartier, contact, prix_kz, prix, gratuit, langue, date_event, slug, updated_at',
    )
    .eq('acteur_id', ficheId);
  expect(rows.error).toBeNull();
  const viaFormulaire = (rows.data ?? []).find(
    (row) => row.titre === 'Noite de Jazz ao Vivo' && row.statut === 'en_attente',
  );
  expect(viaFormulaire, 'événement créé après confirmation du doublon').toBeTruthy();
  expect(viaFormulaire!.acteur_id).toBe(ficheId);
  expect(viaFormulaire!.origine).toBe('acteur');
  expect(viaFormulaire!.statut).toBe('en_attente');
  expect(viaFormulaire!.ville).toBe('Luanda');
  expect(viaFormulaire!.commune).toBe('Talatona');
  expect(viaFormulaire!.quartier).toBe('Alvalade');
  expect(viaFormulaire!.contact).toBe('+244923000000');
  expect(viaFormulaire!.prix_kz).toBe(0);
  expect(viaFormulaire!.prix).toBeNull();
  expect(viaFormulaire!.gratuit).toBe(true);
  expect(viaFormulaire!.langue).toBe('fr');
  expect(viaFormulaire!.date_event).toBe('2027-06-12T18:00:00+00:00');
  expect(viaFormulaire!.slug).not.toBe('forge');
  expect(viaFormulaire!.slug).toMatch(/^noite-de-jazz-ao-vivo-[0-9a-f]{10}$/);
  expect(viaFormulaire!.updated_at).toBeTruthy();

  // Fenêtre TS et fenêtre SQL purgées : le compteur ne dépend pas des appels
  // précédents du test (corps invalide, doublon, confirmation…).
  const purge = await admin.from('auth_rate_limits').delete().in('key', rateLimitKeys(userId));
  expect(purge.error).toBeNull();

  // Vingt créations réussies, puis refus de la vingt et unième par la couche TS
  // avant même la lecture du corps.
  for (let i = 0; i < 20; i += 1) {
    const reponse = await page.context().request.post(api, {
      headers: { origin },
      data: apiBody(`Sonde limite ${i}`),
    });
    expect(reponse.status(), `création ${i}`).toBe(200);
    const payload = (await reponse.json()) as { id: string };
    createdEvents.push(payload.id);
  }
  const limite = await page.context().request.post(api, {
    headers: { origin },
    data: apiBody('Vingt et unième événement'),
  });
  expect(limite.status()).toBe(429);
  expect((await limite.json()).errorKey).toBe('auth.error.tooManyRequests');
});
