# ADR-011 — Événements créés par un acteur culturel

- **Statut :** Accepté (validation humaine écrite le 2026-11-28, réponse « Oui, accepter (recommandé) » à la question d'acceptation de l'ADR ; cet accord ne couvre pas le `db push`, qui fera l'objet d'une validation séparée)
- **Date :** 2026-11-28
- **Décideurs :** utilisateur humain (quatre arbitrages du 2026-11-28) ; `architect` (contre-revue) ; `db-security`, `frontend-builder`, `qa-tester` (implémentation) ; `verifier` indépendant (verdict final, pas décideur)
- **Concerne :** phase P4.3 du guide IA
- **Documents liés :** cahier §6, §7.3, §10.1, §12.2 ; guide IA §P4.3, §6 ; ADR-002 (fuseau), ADR-003 (sécurité/RLS), ADR-004 §8 (doublons), ADR-005 (migrations), ADR-006 (connexion base), ADR-009 (fiches), ADR-010 (symétrie `annonces`) ; `DESIGN.md` §8 ; Q6, T2, T5, T6, T17, M6, M7, M8, M16–M18 ; `PROGRESS.md` §[P4.3]

## Contexte

- `public.events` et `public.events_acteurs` existent depuis P2.1 (`20261127120000_init_cultura.sql:97-130`). Le cahier §6 impose les champs de l'événement ; le guide P4.3 exige ville/commune/quartier, date, heure, prix, contact, détection de doublon, stockage UTC et affichage `Africa/Luanda`.
- La RLS initiale (`20261127120001_rls_cultura.sql:248-281`) autorise encore un `INSERT` direct et un `UPDATE` par l'acteur propriétaire : `statut`, `origine`, `slug`, `annule`, `acteur_id` et `id` restent modifiables. Une sonde en lecture seule confirme `has_table_privilege('authenticated','public.events','INSERT'|'UPDATE') = true`. P4.2 a fermé cette voie pour `annonces` (RPC seule + trigger de protection) ; P4.3 doit être symétrique.
- La même sonde constate : 5 événements seed, tous `statut='valide'`, `ville`/`commune` dans le référentiel P4.1, `prix_kz=0`, `gratuit=true`, `quartier=NULL`, aucun doublon, aucun trigger ni `updated_at`, aucune extension `pg_trgm` (`unaccent` est installée dans le schéma `extensions`), aucune ligne dans `events_acteurs`.
- Le trigger P4.1 de normalisation géographique ne couvre que `acteurs_culturels` ; `events.ville`/`commune` sont du texte libre. `pg_trgm` est disponible (`1.6`, non installée) et le schéma `extensions` existe ; une sonde en transaction annulée a validé la création de l'extension, l'opclass `extensions.gin_trgm_ops`, l'opérateur `OPERATOR(extensions.%)` et une recherche sous `search_path=''`.
- ADR-004 §8 définit déjà la règle de doublon : `find_similar_events(titre, date, lieu)`, similarité `pg_trgm`, même jour, ± 2 h, même ville, avertissement non bloquant, signalement en file admin (file absente avant P5.1).
- Quatre règles métier sont explicitement arbitrées par l'utilisateur le 2026-11-28 : RPC seule ; listes P4.1 pour ville/commune ; gratuit ou `prix_kz` entier ; formulaire seul, sans fiche publique ni navigation.

## Options étudiées

| Décision | Option retenue | Autre option écartée | Raison |
|---|---|---|---|
| Écriture | RPC `create_evenement` `SECURITY DEFINER`, INSERT direct fermé | INSERT direct sous RLS | Champs privilégiés non dérivables du corps par l'acteur ; symétrie P4.2 |
| Ville / commune | `select` sur le référentiel P4.1 + normalisation en base | Texte libre | Évite les variantes de noms ; M6 déjà tranchée pour les fiches |
| Prix | `gratuit` + `prix_kz > 0` sinon, `prix` texte facultatif | Texte libre seul / entier seul | M8 confirmée, triable et formatable en Kz |
| Interface | Formulaire de création seulement | Fiche publique + navigation | P6 hors périmètre P4.3 |
| Doublon | `find_similar_events` en `pg_trgm`, avertissement non bloquant | Report à P5.1 | ADR-004 §8 et guide P4.3 l'exigent déjà |
| `published_at` (T6) | Reporté à P5.1 | Ajout immédiat | Aucune publication n'a lieu en P4.3 ; les 5 seed `valide` n'ont pas de date de publication |
| Co-affiche (T17) | Reportée à la phase qui ouvrira l'écriture de `events_acteurs` | `CHECK` intertable | PostgreSQL interdit à un `CHECK` de référencer `events` ; la table est lecture seule en P4.3 |

## Décision

### 1. Migration unique et additive

Une migration `20261128130000_events_p4.sql`, jamais une réécriture d'une migration appliquée. Séquence : sauvegarde et preflight → extension/index trigram → privilège d'exécution de `unaccent_norm` → normalisation géo → contraintes prix/dates → `updated_at` → fermeture INSERT et policies → trigger de protection → limitation → RPC de création et RPC de doublons → types régénérés depuis la base.

### 2. Contraintes SQL (dernière barrière, sans piège à trois valeurs)

- `prix_kz integer not null default 0 check (prix_kz >= 0)`, `gratuit boolean not null default false` (backfill explicite des 5 seed).
- `gratuit = true` ⇒ `prix_kz = 0` et (`prix is null` ou `length(btrim(prix)) = 0`) ; `gratuit = false` ⇒ `prix_kz > 0`. `prix` texte ≤ 200 caractères. `gratuit` et `prix_kz` sont `NOT NULL` après backfill ; `prix` reste volontairement nullable, d'où la forme explicite `prix is null or length(btrim(prix)) = 0`. Aucun `NULL = ...` ne peut être accepté par un CHECK.
- `date_fin is null or date_fin >= date_event`. Aucune contrainte de futur : la saisie différée est légitime.
- `titre`, `ville`, `commune`, `lieu`, `categorie_id`, `contact`, `date_event` non vides ; `commune` et `categorie_id` passent `NOT NULL` (les 5 seed les portent déjà) ; `contact` reste nullable en SQL pour les 5 seed historiques mais est exigé non vide par la RPC et le formulaire (même motif que `quartier`) ; `langue` dans `pt/fr/en` (déjà contrainte). `quartier` reste **nullable en SQL** pour ne pas inventer la donnée manquante des 5 seed, mais **obligatoire et non vide dans le formulaire** (zod) **et dans la RPC** (garde `23514`, §4), comme l'impose le cahier §6 : la nullable historique ne doit pas devenir un contournement par appel PostgREST direct.
- `updated_at timestamptz not null default now()` (T5), rafraîchi par le trigger. `published_at` (T6) reste une dette documentée, à lier à la file de modération P5.1.
- T17 est **reportée** : `events_acteurs` reste en lecture seule pour tous les rôles non-`service_role` (`20261127120001_rls_cultura.sql:283-287`) ; la contrainte d'exclusion de l'organisateur sera posée avec l'ouverture de l'écriture de la co-affiche.

### 3. Géographie et fuseau

- Trigger `BEFORE INSERT OR UPDATE OF ville, commune` (court-circuit si les deux valeurs sont inchangées, modèle P4.1) canonisation vers `public.villes`/`public.communes` avec `extensions.unaccent_norm(lower(btrim(...)))`. Une valeur absente du référentiel est refusée (`23514`).
- `extensions.unaccent_norm(text)` reste **révoquée à `public` et `anon`**, mais reçoit `GRANT EXECUTE ... TO authenticated` dans la migration P4.3 : sans ce droit, le trigger et la fonction de doublons échoueraient en `42501`. C'est une fonction pure, sans lecture de données.
- Le formulaur envoie une date locale et une heure locale ; la conversion en `timestamptz` UTC se fait côté serveur avec le décalage fixe `+01:00` de `Africa/Luanda` (ADR-002, sans heure d'été). L'affichage utilise les helpers `Intl` existants (`timeZone: 'Africa/Luanda'`).

### 4. RLS et écriture

- Suppression de `events_insert_acteur` : aucun `INSERT` direct pour `authenticated`. Les policies SELECT/UPDATE sont resserrées sur le modèle de `20261128110000_annonces_p4.sql:215-248` (admin/éditeur/propriétaire de la fiche) ; la policy SELECT publique `statut='valide'` reste inchangée.
- Le trigger `trg_events_protect_fields` protège `id`, `acteur_id`, `statut`, `origine`, `slug`, `source_url`, `created_at`, `annule` et rafraîchit `updated_at`. Exceptions : `public.cultura_is_admin()`, `current_user = 'service_role'` (serveur uniquement) et le drapeau transactionnel futur `cultura.event_moderation`, lu avec `coalesce(current_setting('cultura.event_moderation', true), '')` — la leçon P4.2 sur le GUC NULL est appliquée dès l'origine. **Aucune fonction P4.3 ne pose ce drapeau** : il est réservé à la RPC nommée de P5.1, qui devra exiger `cultura_is_admin()`.
- `create_evenement` est `SECURITY DEFINER`, `search_path = ''`, avec exactement 14 paramètres, tous obligatoires et transmis explicitement depuis TypeScript : `p_titre`, `p_description`, `p_date_event` (date + heure converties en UTC), `p_date_fin`, `p_ville`, `p_commune`, `p_quartier`, `p_lieu`, `p_categorie_id`, `p_prix`, `p_prix_kz`, `p_gratuit`, `p_contact`, `p_langue` (langue de l'interface, cahier §6:242). Aucun paramètre de champ dérivé.
- La RPC dérive `acteur_id` de la fiche `revendiquee` de la session sous `pg_advisory_xact_lock` **et** `FOR UPDATE`, fixe `origine='acteur'`, `statut='en_attente'`, `source_url=NULL`, `annule=false`, génère le slug (titre normalisé + 10 hexadécimaux) ; une collision `23505` est mappée en erreur de validation générique, sans retry infini. Refus `42501` si `auth.uid()` absent, fiche absente ou non revendiquée ; le rôle `membre` est refusé **en amont** par la garde `actorSpace` de l'API web (§6), la RPC dérivant l'accès de la seule fiche revendiquée de la session. Refus `23514` si `length(btrim(p_quartier)) = 0` ou `length(btrim(p_contact)) = 0`, ou si un champ « non vide » est vide (dernière barrière SQL, leçon P4.2).
- Limitation 20 créations/heure en deux couches : `RateLimitScope += 'evenement'`, `consumeRateLimit('evenement', uid, 20, 3600)` dans l'API web (le mobile passe par la même route serveur) et RPC `cultura_event_rate_limit()` avec clé `'evenement:' || md5(uid)` (opaque mais calculable côté serveur pour la purge P3.4, qui couvre aussi la clé HMAC TS). La fonction reste propriétaire du rôle de migration à cause des deux policies de refus sur `auth_rate_limits`. La garde P3.2 est inchangée (un `membre` reste refusé sur `actorSpace` et l'API).
- **Matrice de grants** : `REVOKE ALL ON FUNCTION ... FROM public, anon, authenticated` puis `GRANT EXECUTE ... TO authenticated` pour `create_evenement` et `cultura_event_rate_limit` ; `find_similar_events` est révoquée à `public` et `anon` et accordée seulement à `authenticated` (les événements `valide` restent lisibles publiquement par la policy SELECT existante).

### 5. Doublons

- `create extension if not exists pg_trgm with schema extensions` ; index GIN sur `extensions.unaccent_norm(lower(pg_catalog.btrim(titre))) extensions.gin_trgm_ops`. La même expression est utilisée dans la requête, sinon l'index ne serait pas employé.
- `find_similar_events(p_titre text, p_date_event timestamptz, p_lieu text)` en `SECURITY INVOKER`, `search_path = ''`, avec `extensions.similarity(...)`, `OPERATOR(extensions.%)`, `pg_catalog.timezone('Africa/Luanda', ...)` et opclass qualifiée. Ici `p_lieu` désigne la **ville** normalisée du cahier/ADR-004 : même ville normalisée, `pg_catalog.timezone('Africa/Luanda', date_event)::date = pg_catalog.timezone('Africa/Luanda', p_date_event)::date` **et** `abs(extract(epoch from date_event - p_date_event)) <= 7200` (les deux conditions évitent qu'un écart de ± 2 h franchisse minuit), similarité de titre ≥ 0,3, au plus 5 candidats `statut='valide'`.
- Avertissement non bloquant : l'acteur peut confirmer ; aucun signalement automatique n'est écrit avant P5.1 (pas de file de modération en P4.3).

### 6. Application et i18n

- `src/lib/data/events.ts` (`server-only`) : zod `.strip()`, refus de `quartier` vide, conversion heure locale → UTC, appel RPC, mapping d'erreurs ; `src/app/api/evenements/route.web.ts` : origine → session → garde `actorSpace` (P3.2 inchangée) → limitation → corps → RPC ; composants `src/components/event/*` et trois pages localisées `criarevento` / `creerevenement` / `createevent` (segments sans tiret, comme P4.2, pour respecter le garde-fou `^[a-z]*$`).
- Clés fixes `eventCreate.*`, `validation.event.*`, `meta.eventCreate.*` dans PT/FR/EN, parité stricte, zéro texte en dur ni clé dynamique. Vocabulaire : « événement culturel » / « cultural event », jamais « publication » ni « post ». Aucune modification de la dette EN P4.1 « cultural actor ».
- `DESIGN.md` §8 : états vides, chargement et erreur ; checklist WCAG 2.1 AA du repli `AGENTS.md` §5. Aucune fiche publique, aucun lien de navigation, aucun embed/upload/statistique : ces phases restent P6/P4.4/P4.5.

### 7. Tests

- Unitaires : zod par champ (`ville` et `commune` du référentiel, `quartier` vide refusé, prix/gratuit, `date_fin`, heure locale → UTC), mapping d'erreurs, garde P3.2.
- RLS : création RPC par l'acteur, refus `membre`, refus d'INSERT direct, champs dérivés protégés en `42501`, 21ᵉ création refusée par la RPC, `ville`/`commune` hors référentiel refusées, doublon détecté puis création confirmée possible, collision slug `23505`, GUC absent ⇒ `42501`, `quartier=NULL` des 5 seed préservé.
- E2E : parcours formulaire en trois langues, champs dérivés forgés **ignorés puis dérivés en base** (ligne relue par son identifiant), avertissement de doublon non bloquant, vingt-et-unième création refusée.
- Baseline non régressive : 174 unitaires, 40 RLS, 37 e2e, **0 occurrence interdite** dans les bundles web et mobile (`npm run check:bundles:web` **et** `npm run check:bundles:mobile`), dry-run à jour, migrations 11/11.

## Conséquences

- Positives : `events` cesse d'être une voie d'écriture contournable ; cohérence avec P4.2 et avec le référentiel P4.1 ; prix affichable en Kz ; doublons signalés sans bloquer la saisie ; fuseau appliqué une seule fois côté serveur.
- Négatives / coûts : extension `pg_trgm` et index GIN ajoutés en production ; `ACCESS EXCLUSIVE` bref pendant la validation des contraintes ; l'INSERT direct disparaît pour `authenticated`, P5.6 devra passer par une RPC éditoriale dédiée ; 14 paramètres de RPC transmis explicitement depuis TypeScript.
- Dette acceptée : `published_at` (T6) et la file de signalement des doublons relèvent de P5.1 ; T17 (contrainte de co-affiche) reportée à l'ouverture de l'écriture de `events_acteurs` ; la visibilité publique de `events_acteurs` reste limitée à l'équipe, alors que ADR-003 §4 (ligne 64) la prévoit publique si l'événement est lisible — dette P6 ; `quartier` obligatoire au formulaire mais nullable en SQL pour les 5 seed historiques ; fiche publique et navigation relèvent de P6 ; dette EN P4.1 inchangée.

## Vérification

- Contre-revue `architect` **avant** implantation (reçue le 2026-11-28, trois bloquants corrigés ici) ; **acceptation humaine de l'ADR** puis **validation humaine écrite distincte** du `db push` (deux accords séparés, comme en P4.2).
- Preflight en lecture seule : versions de migration, `pg_trgm` disponible, 5 seed conformes, 0 doublon, 0 ligne `events_acteurs`, villes/communes du référentiel.
- Validation de la migration en `BEGIN … ROLLBACK` : refus prix/gratuit incohérent, refus `date_fin < date_event`, refus ville/commune hors référentiel, refus `quartier` vide, création RPC conforme acceptée, champs protégés refusés en `42501`, doublon détecté, collision slug `23505`.
- Sauvegarde `pg_dump` 17 hors dépôt, `db push` autorisé, `migration list --remote` 11/11, dry-run `upToDate:true`, types régénérés via CLI.
- Rejeu intégral après push : `format:check`, `lint`, `typecheck`, `test`, `test:rls`, `test:e2e`, `build:web`, `build:mobile`, les deux gardes de bundles, `secrets`, `audit`, `git diff --check`.
- Revue de code indépendante puis **verdict final** `verifier` neuf : `DONE` uniquement sur **VALIDÉ** ; Gate G4 reste ouvert.

## Références

- `CULTURA_CAHIER_DES_CHARGES_v1.3.md` §6, §7.3, §10.1, §12.2
- `CULTURA_GUIDE_IA.md` §P4.3, §6 ; `DESIGN.md` §8 ; `AGENTS.md` §3, §5, §7
- `DECISIONS/ADR-002-i18n.md`, `ADR-003-securite-roles-rls.md`, `ADR-004-acces-donnees.md` §8, `ADR-005-migrations-en-ligne.md`, `ADR-006-connexion-base-sans-docker.md`, `ADR-009-profil-acteur-et-role.md`, `ADR-010-annonces-culturelles-par-format.md`
- `QUESTIONS.md` Q6, T2, T5, T6, T17, M6, M7, M8, M16–M18
- `PROGRESS.md` §[P4.3] Événements — ouverture
