# ADR-010 — Annonces culturelles par format (P4.2)

- **Statut :** **Acceptée le 2026-11-28** par l'utilisateur (« Accepter + requalifier ») — contre-revue `architect` **FAVORABLE SOUS RÉSERVE** le 2026-11-28, cinq précisions intégrées ; le `db push` réel reste soumis à dry-run, sauvegarde `pg_dump` 17 et validation humaine écrite distincte
- **Date :** 2026-11-28
- **Décideurs :** validation humaine du 2026-11-28 (six formats, langue, statut) + revues indépendantes
- **Concerne :** P4.2 uniquement (P4.3–P4.6, P5.x et Gate G4 hors périmètre)
- **Documents liés :** cahier §4.5, §6, §10.1, §10.3 ; guide §6, §7, §9 ; `QUESTIONS.md` Q6, M7, T2, T5, T9, T10 ; ADR-003, ADR-004, ADR-005, ADR-006, ADR-009 ; `PROGRESS.md` section `[P4.2]`

---

## Contexte

`public.annonces` existe depuis la migration initiale (`supabase/migrations/20261127120000_init_cultura.sql:73-95`) avec : un CHECK de **sept** formats dont `evenement` (`:85-86`), `acteur_id` nullable (`:75`), `donnees jsonb` libre (`:83`), `slug text unique` (`:87`) et un `statut` par défaut `en_attente` (`:91-92`). La RLS autorise l'INSERT direct par tout acteur propriétaire ou `cree_par` de la fiche (`20261127120001_rls_cultura.sql:176-192`) et l'UPDATE sans protection des colonnes (`:194-227`). Une annonce n'est lisible publiquement que si `statut='valide'` (`:154-156`).

Sonde distante en lecture seule du 2026-11-28 : 6 annonces (**2 `actualite`, 3 `evenement`, 1 `exposition`**), toutes `valide`, **6/6 avec `donnees = NULL`**, **0 avec `acteur_id NULL`**. Les trois lignes `evenement` sont les annonces seed `60000000-0000-4000-8000-000000000001`, `…-0003` et `…-0004` (`supabase/seed.sql:67,69,70`) ; un like de seed référence la première (`:78-79`).

Décisions humaines du 2026-11-28 (`PROGRESS.md:1104-1107`) : six formats dans `annonces` et `evenement` renvoyé à P4.3/`events` ; langue `pt|fr|en` en `<select>` avec défaut sur l'interface ; `statut='en_attente'` jamais fourni par le client.

Quatre revues indépendantes ont été consultées avant toute écriture : `architect`/`db-security` (`ses_ddd2d6e83ffegbQImOOhvfhrsF`, **DÉFAVORABLE en l'état**, B1–B6), `security-reviewer` (`ses_ddd2d6e83ffdqX1nXvvlHyQVb3`, **FAVORABLE SOUS RÉSERVE**, B1–B3), `qa-tester` (`ses_ddd2d6e82ffeZZMvYbMFm7GEFF`, checklist), `designer-critic`/`i18n-auditor` (`ses_ddd2d6e80ffeITq4y9ut6Jq1Ov`, **FAVORABLE SOUS RÉSERVE**). La conception proposée initialement ne peut pas être acceptée telle quelle ; la présente ADR intègre l'intégralité des bloquants. La contre-revue du même agent `architect` sur cette ADR rend un verdict **FAVORABLE SOUS RÉSERVE** : B1–B6 sont levés, avec cinq précisions non bloquantes intégrées ci-dessous.

---

## Options étudiées

| Sujet | Option retenue | Rejetées et raison |
|---|---|---|
| Formats P4.2 | 6 formats, `evenement` interdit dans `annonces` (décision humaine, Q6/T2) | 7 formats : contredit Q6 et empiète sur P4.3 |
| Lignes `evenement` existantes | **Requalification ciblée par ID** vers `actualite`, sans suppression ni NULL | Clause grand-père `created_at` : exception permanente et seconde source de vérité ; `format=NULL` : perte de sémantique ; suppression : destructive et casserait le like de seed (ADR-005) |
| Chemin d'écriture | **RPC `create_annonce` uniquement** ; aucune policy INSERT pour `authenticated` | INSERT direct : aujourd'hui l'acteur peut s'auto-valider (`statut='valide'`), usurper `origine='equipe'` et choisir `slug`/`published_at` |
| Données par format | Colonnes `titre`, `contenu`, `categorie_id`, `youtube_url`, `spotify_url` + `donnees jsonb` à clés **snake_case** et valeurs non vides | `donnees` libre : `NULL ? 'date'` vaut `NULL`, donc un CHECK naïf passerait sur les 6 lignes existantes |
| Limitation | Scope TS `annonce` **et** garde-fou dans la RPC, tous deux à 20/heure par compte | TS seul : contournable par appel PostgREST direct à la RPC ; aucun garde-fou : flood possible depuis le web comme depuis l'APK |
| T9 / T5 | `acteur_id NOT NULL` et `updated_at timestamptz NOT NULL DEFAULT now()` appliqués maintenant, avec **trigger de rafraîchissement** de `updated_at` (T5) | Report : aucun blocage technique (0 ligne à `acteur_id NULL`) et la dette doit être tranchée, pas laissée conditionnelle ; colonne figée sans trigger = T5 seulement à moitié traité |

---

## Décision

### 1. Périmètre

P4.2 crée une **annonce culturelle** de l'un des six formats suivants : `actualite`, `sortie_musicale`, `video`, `film`, `exposition`, `annonce_officielle`. Aucune écriture dans `events` (P4.3), aucun embed ni iframe (P4.4), aucune image ni bucket (P4.5), aucune modération (P5.1), aucun back-office (P5.6), aucune revendication (P5.7), aucune statistique. La garde P3.2 reste inchangée.

### 2. Migration `20261128110000_annonces_p4.sql`

Une seule migration versionnée, non destructive, dans cet ordre :

1. `UPDATE public.annonces SET format = 'actualite' WHERE id IN (60000000-…-0001, 60000000-…-0003, 60000000-…-0004)` — les titres, contenus, catégories, statuts `valide`, `published_at` et les 6 annonces elles-mêmes sont conservés ; le like de seed reste valide.
2. Backfill `donnees` sur les 6 lignes existantes : `{"date": <jour de published_at en Africa/Luanda>}` pour les 5 `actualite` ; `{"lieu":"Ficta Galeria","date_debut":"2027-02-06","date_fin":"2027-02-06","description":<contenu>}` pour l'`exposition` 0006. Ces valeurs sont écrites dans la migration pour traçabilité, puis les contraintes sont validées.
3. `alter column acteur_id set not null`, `add column updated_at timestamptz not null default now()`.
4. Remplacement de `annonces_format_check` par `annonces_format_p4_check` : `format is not null and format in (6 valeurs)`.
5. Contraintes globales : `length(btrim(titre)) between 1 and 200`, `donnees is null or jsonb_typeof(donnees) = 'object'`, `slug is not null and length(btrim(slug)) > 0`, borne `octet_length(donnees::text) <= 4096`.
6. Contraintes par format (ci-dessous), avec `d(k)` = `donnees is not null and jsonb_typeof(donnees -> k) = 'string' and length(btrim(donnees ->> k)) > 0`.
7. `drop policy annonces_insert_acteur` : **aucune** policy INSERT pour `authenticated` sur `annonces` en P4.2.
8. Trigger `BEFORE UPDATE` protégeant les champs dérivés et rafraîchissant `updated_at` (§4).
9. RPC, fonction de limitation, `REVOKE`/`GRANT` (§3/§5).

Alignement dans le **même changement** : `supabase/seed.sql:67,69,70` (`evenement` → `actualite`, `donnees` renseigné sur les 6 lignes), `tests/rls/rls.test.ts:125,194` (format `actualite` **conforme aux contraintes** — `donnees.date` non vide, `categorie_id` et `slug` non vides — avec `statut` **inchangé** : `ANNONCE_A` reste `en_attente` et la tentative du membre aussi ; refus du membre renforcé en `code: '42501'`), `tests/e2e/account-data.e2e.ts:151-159` (fixture sans `format`/`contenu`/`slug` → `format='annonce_officielle'`, `contenu` non vide, `slug` non vide, `donnees.date`, minimum de 6 annonces inchangé). Aucune assertion supprimée ni assouplie.

### 3. Contraintes par format (dernière barrière SQL)

| Format | Colonnes | Clés `donnees` obligatoires (non vides) |
|---|---|---|
| `actualite` | `contenu` non vide, `categorie_id is not null` | `date` |
| `annonce_officielle` | `contenu` non vide | `date` |
| `sortie_musicale` | `youtube_url` ou `spotify_url` non vide ; `acteur_id` dérivé | `date_sortie` |
| `video` | `youtube_url` non vide | `description_courte` |
| `film` | — | `realisateur`, `date_sortie`, `lieu_projection` |
| `exposition` | — | `lieu`, `date_debut`, `date_fin`, `description` |

Les dates sont des textes ISO `AAAA-MM-JJ` (fuseau `Africa/Luanda` réservé aux événements, P4.3). Elles sont contraintes en SQL par le motif `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`, et l'exposition impose en outre `date_fin >= date_debut` (comparaison textuelle valide au format ISO) : la contrainte SQL reste la dernière barrière, zod ne faisant que donner un message de champ plus précis. « Acteur » d'une sortie musicale est la fiche dérivée de la session (`acteur_id`), pas une clé JSON contrôlée par le client. `description_courte` (vidéo) et `description` (exposition) restent deux clés distinctes. Aucune clé n'est dupliquée dans une colonne.

### 4. RPC `create_annonce` et protection UPDATE

- `SECURITY DEFINER`, `set search_path = ''`, tous objets qualifiés, motif de `create_actor_profile` (`20261128100000_profil_acteur_p4.sql:345-435`).
- `v_uid := auth.uid()` ; refus `42501` si `NULL` ou compte absent de `public.users`.
- Fiche sélectionnée `where a.user_id = v_uid and a.statut_fiche = 'revendiquee' for update`, avec verrou advisory : privilege dérivé de la base, jamais du corps ni des métadonnées JWT.
- **Aucun paramètre** `p_acteur_id`, `p_statut`, `p_origine`, `p_slug`, `p_published_at`, `p_created_at`, `p_id`, `p_role`. Valeurs fixées : `origine='acteur'`, `statut='en_attente'`, `published_at=null`, `source_url=null`, `acteur_id` = fiche verrouillée.
- `slug` généré côté SQL : titre normalisé (minuscules, séparateurs `-`, troncature 80) + suffixe de 10 hexadécimaux issu de `gen_random_uuid()` ; collision → `23505` mappé en erreur de validation générique, sans retry infini.
- Validation SQL des six formats, de `langue`, des longueurs (titre ≤ 200, contenu ≤ 5 000, URL ≤ 500, `donnees` ≤ 4 Ko) et du type objet de `donnees`, en plus du zod serveur.
- `p_contenu` est un argument **obligatoire** de la RPC (aucun `DEFAULT` SQL) : `createAnnonce()` le transmet toujours, avec une chaîne vide pour les quatre formats où le contenu est facultatif (`sortie_musicale`, `video`, `film`, `exposition`). Les types générés portent donc `p_contenu: string` (non optionnel). L'alternative `DEFAULT NULL` sur `p_contenu` est illégale tant que `p_donnees` (sans `DEFAULT`) le suit : il faudrait réordonner les paramètres, ce qui modifierait la liste des types d'entrée, imposerait un `DROP FUNCTION` de l'ancienne signature et invaliderait la vérification déjà faite en `BEGIN … ROLLBACK`. Elle est écartée pour conserver la signature vérifiée.
- `REVOKE ALL ... FROM PUBLIC, anon, authenticated` puis `GRANT EXECUTE ... TO authenticated`. Conséquence documentée : `service_role` n'a pas `EXECUTE` (comme pour P4.1) ; la route n'utilise que la session de l'utilisateur.
- Trigger `BEFORE UPDATE` : refus `42501` si `NEW.<col> IS DISTINCT FROM OLD.<col>` pour `statut`, `origine`, `acteur_id`, `slug`, `published_at`, `id`, `created_at`. **`updated_at` est exclu de cette liste** : le trigger pose `NEW.updated_at := pg_catalog.now()` en tête de fonction, conformément à T5 (`QUESTIONS.md:113`) — champ serveur-dérivé, jamais fourni par le client, mais rafraîchi à chaque UPDATE légitime.
- Exceptions P4.2 au trigger : `public.cultura_is_admin()`, l'identité serveur `current_user = 'service_role'` (jamais exposée au client ; nécessaire aux écritures d'outillage côté serveur) et, pour la future RPC de modération P5.1, un **drapeau transactionnel local** `set_config('cultura.annonce_moderation', '1', true)` posé uniquement par cette RPC nommée, qui devra en outre exiger `cultura_is_admin()`. Le trigger lit ce drapeau avec `coalesce(current_setting('cultura.annonce_moderation', true), '')` : drapeau absent ⇒ chaîne vide, jamais SQL NULL (sans ce `coalesce`, `if not (NULL)` ne déclenchait rien). Aucune exception `current_user = 'postgres'` et aucune copie de `cultura_actor_rpc_owner()` ; en P4.2 aucune fonction ne pose ce drapeau, donc aucun acteur ne peut l'exploiter. Les branches `cree_par` des policies SELECT/UPDATE ont été **supprimées** par la migration (plus strict que le texte initial qui les réservait au staff) : la lecture/écriture d'une annonce passe uniquement par la fiche possédée ou `cultura_is_editor()`.

### 5. limitation de débit (B6)

- Nouveau scope TS `annonce` dans `RateLimitScope`, consommé par la route web avec la clé HMAC existante : 20 créations / heure / compte.
- Fonction `public.cultura_annonce_rate_limit()` `SECURITY DEFINER`, `search_path = ''`, clé `annonce:` + `md5(auth.uid()::text)` (md5 au lieu de `hashtext` : calculable côté serveur avec `node:crypto` pour la purge P3.4, sans exposer l'identifiant en clair), fenêtre 20/heure dans `public.auth_rate_limits`. `public.auth_rate_limits` possède deux policies de **refus** pour `anon` et `authenticated` (`20261127130001_auth_hardening.sql:53-59`) : la fonction doit rester **propriétaire** du rôle de migration (`SECURITY DEFINER`) pour les contourner — sans `FORCE ROW LEVEL SECURITY`, le propriétaire n'est pas soumis à RLS. `REVOKE` d'`EXECUTE` à `PUBLIC`/`anon`, `GRANT EXECUTE` à `authenticated`, appelée en tête de `create_annonce`. Ainsi un appel PostgREST direct à la RPC ne contourne pas la limite.
- Décision « double cible » : le web et l'APK passent par la même route serveur ; aucune RPC d'écriture supplémentaire n'est exposée au bundle mobile. Aucun secret ni `service_role` dans le client.
- Purge P3.4 : `purgeAccountRateLimits()` (`src/lib/account/data.ts:234-253`) reçoit les **deux** clés du compte pour ce scope — `rateLimitKey('annonce', profile.id)` (HMAC TS) et `annonce:` + `md5(profile.id)` (calculée côté serveur avec `node:crypto`, identique à la clé SQL `pg_catalog.md5(uid::text)`) — afin qu'aucune fenêtre ne subsiste après la suppression du compte.

### 6. Validation serveur, route et interface

- `src/lib/data/annonces.ts` (`server-only`) : un zod par format, `.strip()` systématique, refus de chaque champ obligatoire manquant, `.max()` sur tous les textes, URL https avec hôte dans une liste blanche explicite (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be` ; `open.spotify.com`), refus de `userinfo`, longueur ≤ 500. Aucun embed, aucune iframe, aucun extraction d'ID en P4.2 (P4.4).
- `src/app/api/annonces/route.web.ts` : `isAllowedPostOrigin` → `currentProfile()` (rôle relu en base) → limitation `annonce` → `readJsonBody` → couche données → réponse générique. Aucun rôle ni champ dérivé accepté du corps.
- Pages `(actor)` localisées `criaranuncio` / `creerannonce` / `createannouncement`, derrière une fiche possédée (`hasOwnActorProfile`) ; un compte sans fiche est renvoyé vers `actorCreate`. Garde P3.2 intacte.
- Formulaire dynamique : table explicite des six libellés de format (jamais de clé composée), `<select>` de langue pré-rempli sur l'interface, champs par format, annonce `aria-live` du changement de format sans réinitialiser les autres valeurs, `fieldset`/`legend`, `aria-invalid`/`aria-describedby`, états vides/chargement/succès/erreur/429.
- Copie : six libellés de format, libellés de champs et erreurs PT/FR/EN, clés fixes `annonceCreate.*`, `validation.annonce.*`, `meta.annonceCreate.*`. Action = « Soumettre pour validation » (`GLOSSAIRE.md:61`), **jamais** « Publier » avant modération. Aucun texte en dur ; `cultural professional` / `cultural announcement` en EN ; réutilisation des clés `language.*` ; zéro clé dynamique.

---

## Conséquences

- Positives : chemin d'écriture unique et auditable, `statut='en_attente'` effectivement imposé, contraintes SQL non contournables par `NULL`, limitation valable pour le web comme pour un appel direct, six formats cohérents avec Q6/T2, seed et fixtures alignés.
- Négatives / coûts : l'INSERT direct `authenticated` sur `annonces` disparaît — P5.6 devra créer sa propre RPC éditoriale ; les fixtures de test sont modifiées sans affaiblir leurs assertions ; trois annonces seed changent de format (`evenement` → `actualite`) mais restent visibles et inchangées par ailleurs.
- Correctif post-push (2026-11-28) : la suite RLS a révélé que `jsonb_typeof(donnees -> 'cle')` vaut **SQL NULL** pour une clé absente et que `NULL = 'string'` vaut NULL — un CHECK accepte NULL, donc les contraintes par format laissaient passer les champs manquants. Même défaut pour le trigger : `current_setting('cultura.annonce_moderation', true)` NULL rendait `if not (v_moderation = '1')` NULL et la protection UPDATE inactive. La migration additive `20261128120000_fix_annonces_p4_null.sql` normalise les deux avec `coalesce(..., '')` ; la migration déjà appliquée n'est pas réécrite. L'assertion « non contournables par NULL » ne devient vraie qu'après ce correctif.
- Dette acceptée : aucune modération en P4.2 (P5.1) ; pas d'embed (P4.4) ni d'upload (P4.5) ; extraction d'identifiant YouTube/Spotify renvoyée à P4.4 ; `contenu` stocké en texte brut, à échapper au rendu ; trois copies EN « cultural actor » préexistantes non corrigées ici (dette déjà consignée `PROGRESS.md:1093`).

---

## Vérification

- `supabase db push --remote --dry-run --skip-vault` puis sauvegarde `pg_dump` 17 natif hors dépôt et **validation humaine écrite** avant le push réel ; `supabase migration list --remote` = 9/9 après `20261128110000`, puis **10/10** après le correctif `20261128120000` ; types régénérés depuis la base (`supabase gen types typescript --remote --schema public --schema auth`), jamais édités à la main — le pont pré-push avait été vérifié exact, le diff de régénération ne portant que sur `acteur_id` (non-null), `updated_at` et le BOM.
- Sondes SQL : 0 annonce `evenement`, 0 `donnees NULL`, 0 `acteur_id NULL`, contraintes et trigger présents, `updated_at` rafraîchi par UPDATE, aucune policy INSERT `authenticated`, `prosecdef`/`search_path` de la RPC, `EXECUTE` retiré à `PUBLIC`/`anon` et accordé à `authenticated`.
- Tests : ≈36 cas unitaires (chaque champ obligatoire retiré un par un, `.strip()`, URL, dates, i18n), tests RLS distants (lecture `valide` seul, usurpation, `42501` champ par champ, `23514` par format, `42501` INSERT direct, `23505`, limitation, aucune table sans RLS), parcours e2e PT/FR/EN avec sondes API 403/400.
- Non-régression intégrale : `format:check`, `typecheck`, `lint`, `npm test` (159/159 + nouveaux cas), `test:rls` (32/32 + nouveaux cas), `test:e2e` (36/36 + nouveaux parcours), builds web/mobile, gardes de bundles 21/21, `secrets`, `audit`, `git diff --check`, puis verdict `verifier` indépendant avant tout `DONE`.

---

## Références

- `CULTURA_CAHIER_DES_CHARGES_v1.3.md:228-242,502-521,671-682`
- `CULTURA_GUIDE_IA.md:212-248,252-277,399-408`
- `DECISIONS/ADR-003-securite-roles-rls.md`, `ADR-004-acces-donnees.md`, `ADR-005-migrations-en-ligne.md`, `ADR-006-connexion-base-sans-docker.md`, `ADR-009-profil-acteur-et-role.md`
- `QUESTIONS.md:57,92-93,110,113,117-118`
- `PROGRESS.md` section `[P4.2]`
- Revues : `ses_ddd2d6e83ffegbQImOOhvfhrsF` (initiale + contre-revue), `ses_ddd2d6e83ffdqX1nXvvlHyQVb3`, `ses_ddd2d6e82ffeZZMvYbMFm7GEFF`, `ses_ddd2d6e80ffeITq4y9ut6Jq1Ov`
