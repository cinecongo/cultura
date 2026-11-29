import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Client } from 'pg';
import {
  createRlsClient,
  enableRlsSession,
  setJwtUser,
  setAnonSession,
  resetRlsSession,
  closeRlsClient,
  deleteModerationLogs,
} from './setup';

// Comptes de test, distincts du seed fictif (P2.4).
const ACTEUR_A = '33333333-3333-3333-3333-333333333333';
const ACTEUR_B = '44444444-4444-4444-4444-444444444444';
const MEMBRE = '55555555-5555-5555-5555-555555555555';
const EDITEUR = '66666666-6666-6666-6666-666666666666';
const ADMIN = '11111111-1111-1111-1111-111111111111';
const TEST_UIDS = [ACTEUR_A, ACTEUR_B, MEMBRE, EDITEUR, ADMIN];

const FICHE_A = '77777777-7777-7777-7777-777777777777';
const FICHE_B = '77777777-7777-7777-7777-777777777778';
const CATEGORIE_TEST = '10000000-0000-4000-8000-000000000001';
const ANNONCE_A = '88888888-8888-8888-8888-888888888888';
const ANNONCE_PUBLIC = '99999999-9999-9999-9999-999999999999';
const EVENT_A = 'aaaaaaa1-aaaa-aaaa-aaaa-aaaaaaaaaaa1';
const EVENT_B = 'aaaaaaa2-aaaa-aaaa-aaaa-aaaaaaaaaaa2';
const ANNONCES_TEST = [ANNONCE_A, ANNONCE_PUBLIC];
const FICHES_TEST = [FICHE_A, FICHE_B];
const EVENTS_TEST = [EVENT_A, EVENT_B];
const LIKE_A = 'bbbbbbb1-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
const LIKE_MEMBRE = 'bbbbbbb2-bbbb-bbbb-bbbb-bbbbbbbbbbb2';
const LIKE_FAUX = 'bbbbbbb3-bbbb-bbbb-bbbb-bbbbbbbbbbb3';
const LOG_A = 'ccccccc1-cccc-cccc-cccc-ccccccccccc1';

/**
 * Nettoyage strictement ciblé sur les identifiants de test : le seed fictif
 * (P2.4) doit rester intact après la suite RLS.
 */
async function cleanupTestData(client: Client): Promise<void> {
  await client.query(
    `delete from public.likes
     where user_id = any($1::uuid[]) or annonce_id = any($2::uuid[]) or event_id = any($3::uuid[])`,
    [TEST_UIDS, ANNONCES_TEST, EVENTS_TEST],
  );
  await client.query(
    `delete from public.favorites
     where user_id = any($1::uuid[]) or annonce_id = any($2::uuid[]) or event_id = any($3::uuid[])`,
    [TEST_UIDS, ANNONCES_TEST, EVENTS_TEST],
  );
  await client.query(
    `delete from public.views
     where user_id = any($1::uuid[]) or annonce_id = any($2::uuid[]) or event_id = any($3::uuid[])`,
    [TEST_UIDS, ANNONCES_TEST, EVENTS_TEST],
  );
  await client.query(`delete from public.villes_suivies where user_id = any($1::uuid[])`, [
    TEST_UIDS,
  ]);
  await client.query(
    `delete from public.shares
     where user_id = any($1::uuid[]) or annonce_id = any($2::uuid[]) or event_id = any($3::uuid[])`,
    [TEST_UIDS, ANNONCES_TEST, EVENTS_TEST],
  );
  await client.query(
    `delete from public.clicks
     where annonce_id = any($1::uuid[]) or event_id = any($2::uuid[])`,
    [ANNONCES_TEST, EVENTS_TEST],
  );
  await client.query(
    `delete from public.signalements
     where user_id = any($1::uuid[]) or annonce_id = any($2::uuid[]) or event_id = any($3::uuid[])`,
    [TEST_UIDS, ANNONCES_TEST, EVENTS_TEST],
  );
  await deleteModerationLogs(client, ANNONCES_TEST, TEST_UIDS);
  await client.query(`delete from public.revendications_fiches where user_id = any($1::uuid[])`, [
    TEST_UIDS,
  ]);
  await client.query(`delete from public.events_acteurs where event_id = any($1::uuid[])`, [
    EVENTS_TEST,
  ]);
  await client.query(`delete from public.events where acteur_id = any($1::uuid[])`, [FICHES_TEST]);
  await client.query(
    `delete from public.annonces
      where id = any($1::uuid[]) or acteur_id = any($2::uuid[])`,
    [ANNONCES_TEST, FICHES_TEST],
  );
  await client.query(`delete from public.acteurs_culturels where id = any($1::uuid[])`, [
    FICHES_TEST,
  ]);
  await client.query(
    `delete from public.auth_rate_limits
      where key = any(array(select 'annonce:' || md5(u::text) from unnest($1::uuid[]) u))
         or key = any(array(select 'evenement:' || md5(u::text) from unnest($1::uuid[]) u))`,
    [TEST_UIDS],
  );
  await client.query(`delete from auth.users where id = any($1::uuid[])`, [TEST_UIDS]);
}

describe('RLS — matrice anonyme / membre / acteur A / acteur B / éditeur / admin (P2.3)', () => {
  let client: Client;

  beforeAll(async () => {
    client = await createRlsClient();

    // Le rôle de connexion porte `rolbypassrls=true` : nettoyage et seed sans RLS.
    await cleanupTestData(client);

    const seedAuth = async (uid: string, email: string, role: string): Promise<void> => {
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
    };

    await seedAuth(ACTEUR_A, 'acteur.a@acteur.cultura', 'acteur');
    await seedAuth(ACTEUR_B, 'acteur.b@acteur.cultura', 'acteur');
    await seedAuth(MEMBRE, 'membre@personne.cultura', 'membre');
    await seedAuth(EDITEUR, 'editeur@cultura.ao', 'editeur');
    await seedAuth(ADMIN, 'admin@cultura.ao', 'admin');

    await client.query(
      `insert into public.acteurs_culturels (id, user_id, statut_fiche, nom, type, ville, verified)
       values ($1, $2, 'geree_par_equipe', 'Acteur Test A', 'artiste', 'Luanda', false)
       on conflict (id) do nothing`,
      [FICHE_A, ACTEUR_A],
    );

    await client.query(
      `insert into public.acteurs_culturels (id, user_id, statut_fiche, nom, type, ville, verified)
       values ($1, $2, 'revendiquee', 'Acteur Test B', 'artiste', 'Luanda', false)
       on conflict (id) do nothing`,
      [FICHE_B, ACTEUR_B],
    );

    // Format conforme aux contraintes P4.2 ; `statut` reste inchangé.
    await client.query(
      `insert into public.annonces (id, acteur_id, titre, contenu, langue, format, origine, statut, published_at, slug, categorie_id, donnees)
       values ($1, $2, 'Concert Test', 'Contenu fictif de test.', 'pt', 'actualite', 'acteur', 'en_attente', null,
               'annonce-rls-a', $3, '{"date":"2027-01-15"}'::jsonb)
       on conflict (id) do nothing`,
      [ANNONCE_A, FICHE_A, CATEGORIE_TEST],
    );

    await client.query(
      `insert into public.annonces (id, acteur_id, titre, contenu, langue, format, origine, statut, published_at, slug, categorie_id, donnees)
       values ($1, $2, 'Annonce Publique Test', 'Contenu fictif de test.', 'pt', 'actualite', 'acteur', 'valide', now(),
               'annonce-rls-publique', $3, '{"date":"2027-01-16"}'::jsonb)
       on conflict (id) do nothing`,
      [ANNONCE_PUBLIC, FICHE_A, CATEGORIE_TEST],
    );

    await client.query(
      `insert into public.likes (id, user_id, annonce_id)
       values ($1, $2, $3)
       on conflict (id) do nothing`,
      [LIKE_A, ACTEUR_A, ANNONCE_PUBLIC],
    );

    // Bascule sur `authenticated` : les policies RLS sont maintenant évaluées.
    await enableRlsSession(client);
  });

  afterAll(async () => {
    await resetRlsSession(client);
    await cleanupTestData(client);
    await closeRlsClient(client);
  });

  const countAnnonce = async (id: string): Promise<number> => {
    const result = await client.query(
      `select count(*)::int as n from public.annonces where id = $1`,
      [id],
    );
    return Number(result.rows[0].n);
  };

  it('lecture anonyme : une annonce validée est visible, une annonce en attente ne l’est pas', async () => {
    await setAnonSession(client);
    expect(await countAnnonce(ANNONCE_PUBLIC)).toBe(1);
    expect(await countAnnonce(ANNONCE_A)).toBe(0);
  });

  it('lecture membre : aucune annonce en attente visible', async () => {
    await setJwtUser(client, MEMBRE);
    expect(await countAnnonce(ANNONCE_A)).toBe(0);
  });

  it('lecture acteur : le propriétaire voit son annonce en attente, l’acteur B non', async () => {
    await setJwtUser(client, ACTEUR_A);
    expect(await countAnnonce(ANNONCE_A)).toBe(1);

    await setJwtUser(client, ACTEUR_B);
    expect(await countAnnonce(ANNONCE_A)).toBe(0);
  });

  it('lecture équipe : éditeur et admin voient l’annonce en attente', async () => {
    await setJwtUser(client, EDITEUR);
    expect(await countAnnonce(ANNONCE_A)).toBe(1);

    await setJwtUser(client, ADMIN);
    expect(await countAnnonce(ANNONCE_A)).toBe(1);
  });

  it('création directe : membre, acteur et éditeur sont refusés (aucune policy INSERT)', async () => {
    const insert = `insert into public.annonces
      (id, acteur_id, titre, contenu, langue, format, origine, statut, slug, categorie_id, donnees)
      values ($1, $2, 'Interdite', 'Contenu fictif de test.', 'pt', 'actualite', 'acteur', 'valide',
              'insertion-interdite', $3, '{"date":"2027-01-17"}'::jsonb)`;
    for (const [uid, label] of [
      [MEMBRE, 'membre'],
      [ACTEUR_A, 'acteur propriétaire'],
      [EDITEUR, 'éditeur'],
    ] as const) {
      await setJwtUser(client, uid);
      await expect(
        client.query(insert, [`ddddddd1-dddd-dddd-dddd-ddddddddddd1`, FICHE_A, CATEGORIE_TEST]),
        `${label} ne peut pas insérer directement`,
      ).rejects.toMatchObject({ code: '42501' });
    }
  });

  it('RPC : un acteur revendiqué crée une annonce en attente, sans champ forgé', async () => {
    await setJwtUser(client, ACTEUR_B);
    const cree = await client.query(
      `select public.create_annonce(
         'actualite'::text, 'pt'::text, 'Annonce RPC Test'::text,
         'Contenu fictif de test.'::text, '{"date":"2027-02-10"}'::jsonb,
         $1::uuid, null::text, null::text
       ) as id`,
      [CATEGORIE_TEST],
    );
    expect(cree.rowCount).toBe(1);
    const row = await client.query(
      `select acteur_id, origine, statut, slug, published_at, updated_at, format, langue
         from public.annonces where id = $1`,
      [cree.rows[0].id],
    );
    expect(row.rows[0]).toMatchObject({
      acteur_id: FICHE_B,
      origine: 'acteur',
      statut: 'en_attente',
      format: 'actualite',
      langue: 'pt',
    });
    expect(row.rows[0].slug).toMatch(/^annonce-rpc-test-[0-9a-f]{10}$/);
    expect(row.rows[0].published_at).toBeNull();
    expect(row.rows[0].updated_at).not.toBeNull();
  });

  it('RPC : les six formats sont créables avec des données conformes', async () => {
    await setJwtUser(client, ACTEUR_B);
    const cas: readonly (readonly [string, string, string, readonly unknown[]])[] = [
      ['actualite', 'Contenu.', '{"date":"2027-03-01"}', [CATEGORIE_TEST, null, null]],
      ['annonce_officielle', 'Contenu.', '{"date":"2027-03-02"}', [null, null, null]],
      [
        'sortie_musicale',
        '',
        '{"date_sortie":"2027-03-03"}',
        [null, null, 'https://open.spotify.com/track/1234567890'],
      ],
      [
        'video',
        '',
        '{"description_courte":"Description."}',
        [null, 'https://www.youtube.com/watch?v=abcdefghijk', null],
      ],
      [
        'film',
        '',
        '{"realisateur":"Realisateur.","date_sortie":"2027-03-04","lieu_projection":"Salle."}',
        [null, null, null],
      ],
      [
        'exposition',
        '',
        '{"lieu":"Galeria.","date_debut":"2027-03-05","date_fin":"2027-03-06","description":"Description."}',
        [null, null, null],
      ],
    ];
    for (const [format, contenu, donnees, params] of cas) {
      const cree = await client.query(
        `select public.create_annonce($1::text, 'pt'::text, $2::text, $3::text, $4::jsonb, $5::uuid, $6::text, $7::text) as id`,
        [format, `Annonce ${format}`, contenu, donnees, ...params],
      );
      expect(cree.rowCount, format).toBe(1);
      const row = await client.query(
        `select format, statut, acteur_id, origine, published_at
           from public.annonces where id = $1`,
        [cree.rows[0].id],
      );
      expect(row.rows[0], format).toMatchObject({
        format,
        statut: 'en_attente',
        acteur_id: FICHE_B,
        origine: 'acteur',
        published_at: null,
      });
    }
  });

  it('RPC : les champs par format manquants sont rejetés par la contrainte SQL', async () => {
    await setJwtUser(client, ACTEUR_B);
    const incomplets: readonly (readonly [string, string, readonly unknown[]])[] = [
      // Contenu non vide : le refus doit venir de la clé JSON manquante,
      // pas d'une autre contrainte (régression de la logique à trois valeurs).
      ['film', '{"realisateur":"Realisateur."}', [null, null, null]],
      [
        'exposition',
        '{"lieu":"Galeria.","date_debut":"2027-03-08","date_fin":"2027-03-07","description":"Description."}',
        [null, null, null],
      ],
      ['actualite', '{}', [CATEGORIE_TEST, null, null]],
    ];
    for (const [format, donnees, params] of incomplets) {
      await expect(
        client.query(
          `select public.create_annonce($1::text, 'pt'::text, $2::text, 'Contenu.', $3::jsonb, $4::uuid, $5::text, $6::text)`,
          [format, `Incomplet ${format}`, donnees, ...params],
        ),
        `${format} incomplet devrait être refusé par le CHECK`,
      ).rejects.toMatchObject({ code: '23514' });
    }
  });

  it('RPC : les formats interdits, langues et champs invalides sont refusés', async () => {
    await setJwtUser(client, ACTEUR_B);
    const appels: [string, unknown[], string][] = [
      [
        `select public.create_annonce('evenement', 'pt', 'Interdite', 'Contenu.', '{"date":"2027-02-11"}'::jsonb, $1, null, null)`,
        [CATEGORIE_TEST],
        '23514',
      ],
      [
        `select public.create_annonce('actualite', 'es', 'Langue invalide', 'Contenu.', '{"date":"2027-02-11"}'::jsonb, $1, null, null)`,
        [CATEGORIE_TEST],
        '23514',
      ],
      [
        `select public.create_annonce('actualite', 'pt', 'Donnees vides', 'Contenu.', '{}'::jsonb, $1, null, null)`,
        [CATEGORIE_TEST],
        '23514',
      ],
      [
        `select public.create_annonce('video', 'pt', 'Lien libre', 'Contenu.', '{"description_courte":"Desc."}'::jsonb, null, 'https://evil.example/v', null)`,
        [],
        '23514',
      ],
      [
        `select public.create_annonce('actualite', 'pt', '', 'Contenu.', '{"date":"2027-02-11"}'::jsonb, $1, null, null)`,
        [CATEGORIE_TEST],
        '23514',
      ],
    ];
    for (const [sql, params, code] of appels) {
      await expect(client.query(sql, params)).rejects.toMatchObject({ code });
    }
  });

  it('RPC : un membre et une fiche non revendiquée ne peuvent pas créer', async () => {
    await setJwtUser(client, MEMBRE);
    await expect(
      client.query(
        `select public.create_annonce('actualite', 'pt', 'Sans fiche', 'Contenu.', '{"date":"2027-02-12"}'::jsonb, $1, null, null)`,
        [CATEGORIE_TEST],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    await setJwtUser(client, ACTEUR_A);
    await expect(
      client.query(
        `select public.create_annonce('actualite', 'pt', 'Fiche equipe', 'Contenu.', '{"date":"2027-02-12"}'::jsonb, $1, null, null)`,
        [CATEGORIE_TEST],
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('limitation : la RPC refuse la 21ᵉ création de la fenêtre', async () => {
    // Fenêtre isolée : `authenticated` est refusé en DELETE sur auth_rate_limits
    // (politique B6) ; la purge doit donc tourner avec le rôle de connexion.
    await resetRlsSession(client);
    await client.query(
      `delete from public.auth_rate_limits where key = 'annonce:' || pg_catalog.md5($1::text)`,
      [MEMBRE],
    );
    await setJwtUser(client, MEMBRE);
    for (let i = 0; i < 20; i++) {
      const ok = await client.query(`select public.cultura_annonce_rate_limit($1) as ok`, [MEMBRE]);
      expect(ok.rows[0].ok).toBe(true);
    }
    const refus = await client.query(`select public.cultura_annonce_rate_limit($1) as ok`, [
      MEMBRE,
    ]);
    expect(refus.rows[0].ok).toBe(false);
  });

  it('limitation : la 21ᵉ création est refusée par la RPC elle-même', async () => {
    // Fenêtre isolée : `authenticated` est refusé en DELETE sur auth_rate_limits
    // (politique B6) ; la purge doit donc tourner avec le rôle de connexion.
    await resetRlsSession(client);
    await client.query(
      `delete from public.auth_rate_limits where key = 'annonce:' || pg_catalog.md5($1::text)`,
      [ACTEUR_B],
    );
    await setJwtUser(client, ACTEUR_B);
    for (let i = 0; i < 20; i++) {
      const cree = await client.query(
        `select public.create_annonce('actualite'::text, 'pt'::text, $1::text, 'Contenu.',
           '{"date":"2027-03-10"}'::jsonb, $2::uuid, null::text, null::text) as id`,
        [`Limitation ${i}`, CATEGORIE_TEST],
      );
      expect(cree.rowCount, `création ${i + 1}`).toBe(1);
    }
    await expect(
      client.query(
        `select public.create_annonce('actualite'::text, 'pt'::text, 'Vingt et unième'::text,
           'Contenu.', '{"date":"2027-03-10"}'::jsonb, $1::uuid, null::text, null::text)`,
        [CATEGORIE_TEST],
      ),
      'la 21ᵉ création doit être refusée par la RPC',
    ).rejects.toMatchObject({ code: '42501', message: expect.stringContaining('Limite') });
  });

  it('UPDATE : les champs dérivés sont protégés, updated_at est rafraîchi', async () => {
    await setJwtUser(client, ACTEUR_A);
    const avant = await client.query(`select updated_at from public.annonces where id = $1`, [
      ANNONCE_A,
    ]);
    const proteges: [string, string][] = [
      ['statut', `'valide'`],
      ['origine', `'equipe'`],
      ['acteur_id', `'${FICHE_B}'`],
      ['slug', `'forge'`],
      ['published_at', `now()`],
      ['created_at', `now()`],
      ['id', `'ddddddd2-dddd-dddd-dddd-ddddddddddd2'`],
    ];
    for (const [colonne, valeur] of proteges) {
      await expect(
        client.query(`update public.annonces set ${colonne} = ${valeur} where id = $1`, [
          ANNONCE_A,
        ]),
        `${colonne} ne doit pas être modifiable`,
      ).rejects.toMatchObject({ code: '42501' });
    }
    const apres = await client.query(
      `update public.annonces set titre = 'Concert Test' where id = $1`,
      [ANNONCE_A],
    );
    expect(apres.rowCount).toBe(1);
    const horodatage = await client.query(`select updated_at from public.annonces where id = $1`, [
      ANNONCE_A,
    ]);
    expect(horodatage.rows[0].updated_at.getTime()).toBeGreaterThan(
      avant.rows[0].updated_at.getTime(),
    );
  });

  /**
   * Appel RPC P4.3 avec des valeurs par défaut conformes, surchargeables pour
   * exercer les gardes SQL sans jamais toucher aux champs dérivés.
   */
  const appelerCreationEvenement = (
    champs: Partial<{
      titre: string;
      description: string | null;
      date_event: string;
      date_fin: string | null;
      ville: string;
      commune: string;
      quartier: string;
      lieu: string;
      categorie_id: string;
      prix: string | null;
      prix_kz: number;
      gratuit: boolean;
      contact: string;
      langue: string;
    }> = {},
  ) =>
    client.query(
      `select public.create_evenement(
         $1, $2, $3::timestamptz, $4::timestamptz, $5, $6, $7, $8,
         $9::uuid, $10, $11, $12, $13, $14
       ) as id`,
      [
        champs.titre ?? 'Événement Test',
        champs.description ?? null,
        champs.date_event ?? '2027-01-15T18:00:00Z',
        champs.date_fin ?? null,
        champs.ville ?? 'Luanda',
        champs.commune ?? 'Luanda Sul',
        champs.quartier ?? 'Alvalade',
        champs.lieu ?? 'Casa da Cultura',
        champs.categorie_id ?? CATEGORIE_TEST,
        champs.prix ?? null,
        champs.prix_kz ?? 0,
        champs.gratuit ?? true,
        champs.contact ?? '+244923000000',
        champs.langue ?? 'pt',
      ],
    );

  it('création d’événement : la RPC dérive la fiche et refuse l’INSERT direct', async () => {
    // L’INSERT direct est fermé, y compris avec des champs dérivés forgés.
    await setJwtUser(client, ACTEUR_B);
    await expect(
      client.query(
        `insert into public.events (id, acteur_id, titre, ville, commune, date_event, slug, origine, statut, categorie_id, quartier, contact, prix_kz, gratuit, langue)
         values ($1, $2, 'Événement Test B', 'Luanda', 'Luanda Sul', now(), 'forge', 'acteur', 'en_attente', $3, 'Alvalade', '+244923000000', 0, true, 'pt')`,
        [EVENT_B, FICHE_B, CATEGORIE_TEST],
      ),
    ).rejects.toMatchObject({ code: '42501' });

    // La RPC ignore tout `acteur_id` forgé : elle lit la fiche revendiquée
    // du compte courant (FICHE_B appartient à l’acteur B).
    const cree = await client.query(
      `select public.create_evenement($1, $2, now()::timestamptz, null::timestamptz,
                                      $3, $4, $5, $6, $7, null::text, 0, true, $8, $9) as id`,
      [
        'Événement Test B',
        'Description fictive de test.',
        'Luanda',
        'Luanda Sul',
        'Alvalade',
        'Casa da Cultura',
        CATEGORIE_TEST,
        '+244923000000',
        'pt',
      ],
    );
    const id = cree.rows[0].id;
    expect(id).toBeTruthy();
    const ligne = await client.query(
      `select acteur_id, origine, statut, slug from public.events where id = $1`,
      [id],
    );
    expect(ligne.rows[0].acteur_id).toBe(FICHE_B);
    expect(ligne.rows[0].origine).toBe('acteur');
    expect(ligne.rows[0].statut).toBe('en_attente');
    expect(ligne.rows[0].slug).not.toBe('forge');
  });

  it('contraintes SQL P4.3 : référentiels et cohérence refusés en 23514', async () => {
    await setJwtUser(client, ACTEUR_B);
    await expect(appelerCreationEvenement({ ville: 'Paris' })).rejects.toMatchObject({
      code: '23514',
    });
    await expect(appelerCreationEvenement({ commune: 'Inconnue' })).rejects.toMatchObject({
      code: '23514',
    });
    await expect(appelerCreationEvenement({ quartier: '   ' })).rejects.toMatchObject({
      code: '23514',
    });
    await expect(appelerCreationEvenement({ contact: '   ' })).rejects.toMatchObject({
      code: '23514',
    });
    await expect(
      appelerCreationEvenement({ gratuit: false, prix_kz: 0, prix: 'invitation' }),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      appelerCreationEvenement({ date_fin: '2027-01-14T18:00:00Z' }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('événement : champs dérivés protégés en 42501, titre modifiable', async () => {
    await setJwtUser(client, ACTEUR_B);
    const cree = await appelerCreationEvenement({ titre: 'Événement Protégé' });
    const id = cree.rows[0].id as string;
    const tentatives: readonly (readonly [string, string])[] = [
      ['statut', "'valide'"],
      ['origine', "'equipe'"],
      ['acteur_id', `'${FICHE_A}'`],
      ['slug', "'forge'"],
      ['source_url', "'https://exemple.test'"],
      ['annule', 'true'],
      ['created_at', "'2020-01-01T00:00:00Z'"],
      ['id', `'${EVENT_A}'`],
    ];
    for (const [colonne, valeur] of tentatives) {
      await expect(
        client.query(`update public.events set ${colonne} = ${valeur} where id = $1`, [id]),
        `${colonne} ne doit pas être modifiable`,
      ).rejects.toMatchObject({ code: '42501' });
    }
    const modification = await client.query(
      `update public.events set titre = 'Événement Modifié' where id = $1`,
      [id],
    );
    expect(modification.rowCount).toBe(1);
  });

  it('événement : un membre sans fiche revendiquée est refusé en 42501', async () => {
    await setJwtUser(client, MEMBRE);
    await expect(appelerCreationEvenement({ titre: 'Tentative Membre' })).rejects.toMatchObject({
      code: '42501',
    });
  });

  it('limitation SQL : la vingt et unième création d’événement est refusée', async () => {
    // Fenêtre isolée : les tests précédents ont consommé des tentatives. La
    // purge se fait avec le rôle de connexion, aucune policy DELETE n'étant
    // ouverte aux membres sur `auth_rate_limits`.
    await resetRlsSession(client);
    await client.query(
      `delete from public.auth_rate_limits where key = 'evenement:' || md5($1::text)`,
      [ACTEUR_B],
    );
    await setJwtUser(client, ACTEUR_B);
    for (let i = 0; i < 20; i += 1) {
      const reponse = await appelerCreationEvenement({ titre: `Limite SQL ${i}` });
      expect(reponse.rows[0].id, `création ${i}`).toBeTruthy();
    }
    await expect(appelerCreationEvenement({ titre: 'Limite SQL 21' })).rejects.toMatchObject({
      code: '42501',
    });
  });

  it('modification : un acteur ne modifie pas une annonce dont il n’est pas propriétaire', async () => {
    await setJwtUser(client, ACTEUR_B);
    const bUpdate = await client.query(
      `update public.annonces set titre = 'Hameçon Test' where id = $1`,
      [ANNONCE_A],
    );
    expect(bUpdate.rowCount).toBe(0);

    await setJwtUser(client, ACTEUR_A);
    const aUpdate = await client.query(
      `update public.annonces set titre = 'Concert Test' where id = $1`,
      [ANNONCE_A],
    );
    expect(aUpdate.rowCount).toBe(1);
  });

  it('suppression : aucune policy delete n’est ouverte aux acteurs sur les annonces', async () => {
    await setJwtUser(client, ACTEUR_A);
    const del = await client.query(`delete from public.annonces where id = $1`, [ANNONCE_A]);
    expect(del.rowCount).toBe(0);
  });

  it('rôle : un éditeur ne peut pas modifier users.role, un admin le peut', async () => {
    await setJwtUser(client, EDITEUR);
    const editeurUpdate = await client.query(
      `update public.users set role = 'admin' where id = $1`,
      [MEMBRE],
    );
    expect(editeurUpdate.rowCount).toBe(0);

    await setJwtUser(client, ADMIN);
    const adminUpdate = await client.query(
      `update public.users set role = 'editeur' where id = $1`,
      [MEMBRE],
    );
    expect(adminUpdate.rowCount).toBe(1);

    const revert = await client.query(`update public.users set role = 'membre' where id = $1`, [
      MEMBRE,
    ]);
    expect(revert.rowCount).toBe(1);
  });

  it('likes : un membre agit seulement avec son propre compte', async () => {
    await setJwtUser(client, MEMBRE);
    const insert = await client.query(
      `insert into public.likes (id, user_id, annonce_id) values ($1, $2, $3)`,
      [LIKE_MEMBRE, MEMBRE, ANNONCE_PUBLIC],
    );
    expect(insert.rowCount).toBe(1);

    await expect(
      client.query(`insert into public.likes (id, user_id, annonce_id) values ($1, $2, $3)`, [
        LIKE_FAUX,
        ACTEUR_A,
        ANNONCE_PUBLIC,
      ]),
    ).rejects.toThrow();

    const delOwn = await client.query(`delete from public.likes where id = $1`, [LIKE_MEMBRE]);
    expect(delOwn.rowCount).toBe(1);

    const delOther = await client.query(`delete from public.likes where id = $1`, [LIKE_A]);
    expect(delOther.rowCount).toBe(0);
  });

  it('moderation_log : insertion admin autorisée, modification et suppression interdites', async () => {
    await setJwtUser(client, MEMBRE);
    await expect(
      client.query(
        `insert into public.moderation_log (id, admin_id, content_type, content_id, action)
         values ($1, $2, 'annonce', $3, 'valide')`,
        ['ddddddd2-dddd-dddd-dddd-ddddddddddd2', MEMBRE, ANNONCE_A],
      ),
    ).rejects.toThrow();

    await setJwtUser(client, ADMIN);
    const insert = await client.query(
      `insert into public.moderation_log (id, admin_id, content_type, content_id, action)
       values ($1, $2, 'annonce', $3, 'valide')`,
      [LOG_A, ADMIN, ANNONCE_A],
    );
    expect(insert.rowCount).toBe(1);

    // Depuis P5.1, UPDATE/DELETE sont retirés à `authenticated` : l'ACL refuse
    // avec 42501 avant même l'évaluation des policies RLS.
    await expect(
      client.query(`update public.moderation_log set raison = 'modifié' where id = $1`, [LOG_A]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      client.query(`delete from public.moderation_log where id = $1`, [LOG_A]),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('auth_rate_limits : aucune lecture ni écriture pour anon et authenticated', async () => {
    const key = 'cle-hmac-de-test-auth-rate-limits';

    await setAnonSession(client);
    const anonRead = await client.query(
      `select count(*)::int as n from public.auth_rate_limits where key = $1`,
      [key],
    );
    expect(anonRead.rows[0].n).toBe(0);
    await expect(
      client.query(
        `insert into public.auth_rate_limits (key, window_start, hits) values ($1, now(), 1)`,
        [key],
      ),
    ).rejects.toThrow();
    await expect(
      client.query(`select public.cultura_auth_rate_limit($1, 5, 3600)`, [key]),
    ).rejects.toThrow();

    await setJwtUser(client, MEMBRE);
    const memberRead = await client.query(
      `select count(*)::int as n from public.auth_rate_limits where key = $1`,
      [key],
    );
    expect(memberRead.rows[0].n).toBe(0);
    await expect(
      client.query(
        `insert into public.auth_rate_limits (key, window_start, hits) values ($1, now(), 1)`,
        [key],
      ),
    ).rejects.toThrow();
    await expect(
      client.query(`select public.cultura_auth_rate_limit($1, 5, 3600)`, [key]),
    ).rejects.toThrow();

    // Le rôle service_role (bypass RLS) est le seul à pouvoir consommer la RPC.
    await resetRlsSession(client);
    const rpc = await client.query(`select public.cultura_auth_rate_limit($1, 5, 3600) as ok`, [
      key,
    ]);
    expect(rpc.rows[0].ok).toBe(true);
    await client.query(`delete from public.auth_rate_limits where key = $1`, [key]);
  });
});
