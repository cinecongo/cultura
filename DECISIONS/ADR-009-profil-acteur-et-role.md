# ADR-009 — Profil acteur culturel, unicité et passage au rôle `acteur`

- **Statut :** Accepté — décisions produit validées par l'utilisateur le 2026-11-28 (M3/M6/M13/M14) ; contre-revue indépendante favorable sous réserves le 2026-11-28 (session `ses_dde25a167ffeRrFLZhm9TxC1FL`), correctifs R1–R6 intégrés
- **Date :** 2026-11-28
- **Décideurs :** propriétaire du projet + architecte + `db-security` + `security-reviewer`
- **Concerne :** P4.1 (création de compte acteur + profil)
- **Documents liés :** cahier §4.5, §7.3, §7.4, §10.3 ; guide §7, §9 P4.1 ; ADR-003, ADR-004, ADR-005, ADR-006, ADR-008 ; `QUESTIONS.md` M3/M6/M13/M14/T11

## Contexte

Le socle P2/P3 fournit le schéma, les rôles, la garde `actorSpace` et l'i18n PT/FR/EN, mais aucune fonctionnalité de profil acteur n'existe. En particulier :

- `public.acteurs_culturels` n'a ni `UNIQUE(user_id)`, ni policy `INSERT`/`UPDATE`, ni lecture `anon`, alors que le cahier §4.3 autorise la consultation publique des profils ;
- le passage `membre` → `acteur` n'a aucun chemin explicite, alors que l'ADR-003 §1 interdit toute influence du client sur `role` ;
- `public.cultura_is_acteur()` filtre aujourd'hui `statut_fiche <> 'revendiquee'` (`20261127130001_auth_hardening.sql:45-50`), ce qui qualifie à l'inverse une fiche **non** revendiquée ;
- les champs `ville`/`commune` sont du texte libre, sans table de référence ;
- la revendication d'une fiche existante est explicitement renvoyée en P5.7 par le guide §9.

Une première revue indépendante (session `ses_dde25a167ffeRrFLZhm9TxC1FL`, 2026-11-28) a rendu un **avis défavorable** avec sept bloquants (B1–B7). Les corrections ci-dessous les intègrent ; aucune n'ajoute de fonctionnalité hors P4.1. Une contre-revue du même agent a rendu un **avis favorable sous réserves** ; les correctifs R1–R6 sont intégrés dans le texte présent.

## Options étudiées

| Option | Avantages | Inconvénients | Verdict |
|---|---|---|---|
| A — Écriture directe du client via RLS, avec `role` envoyé par le formulaire | Simple, aucune fonction serveur | Le rôle devient modifiable par l'utilisateur ; viole ADR-003 §1/§2 et le guide §7 | **Rejetée** |
| B — RPC atomique `create_actor_profile()` + RLS propriétaire pour les modifications ultérieures | Rôle jamais lu du client ; atomicité fiche + rôle ; la règle d'unicité reste en base ; modifications simples couvertes par la RLS | Migration et fonction à reluer ; trigger de protection des champs privés nécessaire | **Retenue** |
| C — Création de fiche puis validation manuelle du rôle par l'admin, sans RPC | Conforme à la lecture littérale du cahier §4.5 « puis vérifié par l'admin » | L'espace acteur reste inaccessible au créateur ; la vérification (`verified`) est une autre action que le rôle, et P4.1 doit être utilisable | **Rejetée** (arbitrage utilisateur) |
| D — Anticiper la revendication de fiche existante (P5.7) dans P4.1 | Évite deux parcours proches | Hors périmètre du guide ; ajouterait une surface d'usurpation avant les tests dédiés | **Rejetée** |

## Décision

1. **Unicité (M3/T11, B3c) :** index unique `uq_acteurs_culturels_user_id` sur `public.acteurs_culturels(user_id)`, créé avec `if not exists` (l'index non unique `idx_acteurs_user` existe déjà). `NULL` reste autorisé : plusieurs fiches `geree_par_equipe` peuvent exister sans propriétaire. Avant migration : `select user_id, count(*) ... having count(*) > 1` doit renvoyer 0 ligne.
2. **Fiches existantes (B5, R1) :** seules les **cinq fiches fictives du seed** sont détachées, par `id`, sans toucher à une éventuelle fixture résiduelle :

   ```sql
   update public.acteurs_culturels
      set user_id = null
    where statut_fiche = 'geree_par_equipe'
      and user_id is not null
      and id in (
        '40000000-0000-4000-8000-000000000001',
        '40000000-0000-4000-8000-000000000002',
        '40000000-0000-4000-8000-000000000003',
        '40000000-0000-4000-8000-000000000004',
        '40000000-0000-4000-8000-000000000005'
      );
   ```

   `supabase/seed.sql` est aligné. Aucun `CHECK` global `statut_fiche = 'geree_par_equipe' ⇒ user_id is null` : la fixture `FICHE_A` de `tests/rls/rls.test.ts` est créée en `beforeAll`, **après** la migration, et reste donc concernée par les tests de propriété.
3. **Badge vérifié (B4a) :** `CHECK (statut_fiche <> 'geree_par_equipe' or verified is not true)` ajouté à la table, doublé d'un trigger qui refuse tout passage à `verified = true` sur une fiche gérée par l'équipe. Les fiches seedées et la fixture RLS ont `verified = false` : aucun impact.
4. **Chemin de création (M13, B3) :** une seule fonction `public.create_actor_profile(...)`, `SECURITY DEFINER`, `SET search_path = ''`, tous objets qualifiés. `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon, authenticated` puis `GRANT EXECUTE ... TO authenticated` (le défaut `PUBLIC` doit être retiré). Garde `v_uid := auth.uid()` avec refus si `NULL` et vérification de l'existence de `public.users`. Verrouillage `pg_advisory_xact_lock(hashtext(v_uid::text))` puis `select role into v_role from public.users where id = v_uid for update` avant l'insertion, pour rendre l'unicité atomicité-safe. Insertion explicite de `statut_fiche = 'revendiquee'`, `user_id = v_uid`, `verified = false`, `verified_at = null`, `verified_by = null`, `cree_par = null`, `source_url = null`. `update public.users set role = 'acteur' where id = v_uid and role = 'membre'` (rôle lu dans `public.users`, jamais dans le JWT). Aucun paramètre `role`, `user_id`, `statut_fiche`, `verified`, `verified_at`, `verified_by`, `cree_par` ni `source_url` exposé. Le code `23505` est traduit en erreur de **validation** par la couche données (pas de nouveau code `AppError`).
5. **Insertion par l'équipe (B4b, R3) :** policy `acteurs_insert_staff ... for insert to authenticated with check (public.cultura_is_editor() and statut_fiche = 'geree_par_equipe' and user_id is null and verified is not true and source_url is not null and length(btrim(source_url)) > 0)`. L'admin peut aussi passer par `service_role`. Aucune policy `INSERT` n'est ouverte au propriétaire : la RPC reste son seul chemin de création.
6. **Modification ultérieure (B2) :** policy `UPDATE` propriétaire sur `acteurs_culturels` avec `USING (user_id = (select auth.uid()))` et `WITH CHECK (user_id = (select auth.uid()))`. Un trigger `BEFORE UPDATE` compare chaque colonne protégée (`user_id`, `statut_fiche`, `verified`, `verified_at`, `verified_by`, `cree_par`, `source_url`) avec `IS DISTINCT FROM`. Refus aux clients `anon`/`authenticated` non privilégiés ; **exceptions** : `service_role` et le propriétaire de la RPC pour `verified*` (nécessaire à la suppression de compte P3.4, `20261127150000_account_deletion_hardening.sql:72-77`), `public.cultura_is_editor()` pour `source_url` seul (ADR-003 §5), admin pour l'ensemble.
7. **Protection du rôle (B1, R5) :** trigger `BEFORE UPDATE` sur `public.users`, avec `NEW.role IS DISTINCT FROM OLD.role`. Autorisation déterminée par le **rôle DB courant** ou `public.cultura_is_admin()` — jamais par `auth.role()` ni `request.jwt.claim.role` (les tests RLS n'injectent que `{"sub": uid}`). Sont autorisés : `service_role` (fixture `setTestRole`), `public.cultura_is_admin()`, et `current_user = pg_get_userbyid(proowner)` de la RPC (dérogation technique `postgres`, documentée ici, limitée au **proowner de la signature exacte** de `create_actor_profile(...)`). `editeur` est refusé. La RPC s'exécutant en `SECURITY DEFINER`, le JWT reste `authenticated` mais `current_user` devient le propriétaire de la fonction : la garde doit donc accepter ce `current_user`, sinon le passage `membre → acteur` échoue en bloc. Un `DELETE` en cascade (P3.4) ne déclenche pas ce trigger. Tout changement de signature de la RPC impose la mise à jour du trigger.
8. **Lecture publique (B4, R1) :** policy `SELECT ... to anon, authenticated using (true)` sur `acteurs_culturels`, sans retirer `acteurs_select_team`/`acteurs_select_claimant` (redondantes mais inoffensives). La RLS étant row-level, les colonnes privées (`cree_par`, `verified_by`, `source_url`, `email_contact`, `telephone`) ne sont **pas** rendues par l'interface publique P4.1 ; un durcissement par `GRANT SELECT (colonnes)` ou vue est une réserve, pas une modification de cette étape.
9. **Helper corrigé (R3 de la première revue) :** `public.cultura_is_acteur(uid)` reconnaît un acteur uniquement si `a.user_id = uid and a.statut_fiche = 'revendiquee'` (plus de `join` redondant sur `users`, garanti par la FK). Il reste `SECURITY DEFINER`, `STABLE`, objets qualifiés, `REVOKE ... FROM PUBLIC` + `GRANT EXECUTE ... TO authenticated`, et n'est jamais appelé depuis une policy lisant `acteurs_culturels` (pas de récursion).
10. **Listes géographiques (M6, B6) :** tables `public.villes` et `public.communes` avec RLS activée, `SELECT ... to anon, authenticated using (true)` et `INSERT/UPDATE/DELETE ... to authenticated using/with check (public.cultura_is_admin())`. Seed = **union** des valeurs du cahier §7.3 (`Luanda`, `Benguela`, `Huambo`, `Cabinda`, `Lubango` ; `Cazenga`, `Viana`, `Talatona`, `Cacuaco`, `Kilamba`) et de `supabase/seed.sql` (`Lobito`, `Namibe`, `Luanda Sul`, `Luanda Norte`, …), **confirmée par l'utilisateur le 2026-11-28** comme liste de travail P4.1 après la réserve B2 de la revue design/i18n. Index uniques sur forme normalisée. Les colonnes `ville`/`commune` restent `TEXT` ; un trigger compare `extensions.unaccent(lower(btrim(valeur)))` à la forme normalisée de la table et **réécrit la valeur canonique** dans `NEW`, en acceptant `commune = NULL` mais refusant la chaîne vide. Qualification `extensions.unaccent` obligatoire sous `search_path = ''` ; à vérifier sur la base distante avant migration. Audit des valeurs déjà en base (`ville`, `commune`) avant migration, avec backfill canonique ou rapport accepté dans `PROGRESS.md`. Le trigger ne touche que `acteurs_culturels` (`events` relève de P4.3).
11. **Champs obligatoires (M14) :** `nom`, `type`, `ville` ; les autres champs du cahier §7.4 sont optionnels et validés s'ils sont fournis. Aucun upload d'image (P4.5), aucun embed (P4.4), aucune statistique, aucune mention de revendication de fiche existante (P5.7) dans cette étape. `verified` reste fixé par l'admin.
12. **Accès données :** la création passe par une route serveur (`*.web.ts`) avec session serveur + zod `.strip()`. Aucun composant n'importe `@supabase/*`. La lecture/écriture ultérieure passe par `src/lib/data/acteurs.ts` (`server-only`), avec erreurs traduites sans détail technique et mapping `23505` → validation.
13. **Aucune dérogation de périmètre ni d'accès client (R4) :** les exceptions serveur des articles 6 et 7 ne sont pas des dérogations. `service_role` reste côté serveur ; aucune table sans RLS ; `moderation_log` reste insertion seule ; la suppression de compte (P3.4) continue de supprimer la fiche et **doit rester verte** après le trigger de l'article 6.

## Conséquences

- Positives : parcours acteur utilisable dès P4.1, rôle non modifiable par le client, unicité garantie en base et sous concurrence, fiches publiques lisibles, listes géographiques canonicalisées, comportements P3.4/e2e/RLS préservés.
- Négatives / coûts : une migration supplémentaire sur la base distante, trois triggers, une RPC et deux tables de référence à tester ; les cinq fiches fictives du seed sont détachées de leur `user_id` (audit humain requis avant exécution).
- Dette acceptée : liste villes/communes non exhaustive ; colonnes privées exposées en lecture par RLS row-level ; `liens jsonb` validé en zod uniquement ; pas d'upload ni d'embed (P4.5/P4.4) ; `updated_at` sur `acteurs_culturels` reste une dette T5 ; écart préexistant `users` sans policy `UPDATE` propriétaire (R7) non corrigé ici.

## Vérification

| Preuve | Commande / contrôle | Attendu |
|---|---|---|
| Séquence ADR-005/006 (R2) | `project-ref` vérifié ; `pg_dump` PostgreSQL 17 installé hors dépôt, sauvegarde dans `%USERPROFILE%\.cultura\backups\avant-push.sql` ; exemption ADR-006:31 consignée dans `PROGRESS.md` tant qu'aucune donnée réelle n'est en base ; revue `db-security`/`security-reviewer` **avant** validation humaine et `db push` | ref `exsemqskhkgfsogdtvpz`, jamais `supabase db dump` |
| Schéma appliqué | `npx supabase db push --dry-run --remote` puis `npx supabase migration list --remote` | instructions attendues puis `upToDate: true`, local = distant |
| Unicité et doublons | requête pré-migration + test RLS : second `create_actor_profile` pour le même compte | 0 doublon avant, refus `23505` après |
| Rôle | test RLS : appel RPC par un `membre`, puis modification directe de `role` par `authenticated` et `editeur` | `acteur` via RPC, refus direct |
| Régression P3.4 (B2, R6) | `npm run test:rls -- tests/rls/account-deletion.test.ts` | suppression d'un compte avec fiche vérifiée toujours verte |
| Régression e2e (B1) | `npm run test:e2e` complet | `setTestRole` via `service_role` toujours fonctionnel |
| Propriété | test RLS : le propriétaire modifie sa fiche ; un autre acteur échoue | 1 ligne modifiée / 0 ligne |
| Champs privés | test RLS : `verified = true`, `user_id` d'autrui, `statut_fiche`, `source_url` édité par `editeur` | refus sauf exceptions documentées |
| Badge vérifié (B4a) | test RLS : fiche `geree_par_equipe` avec `verified = true` | refus par `CHECK` et trigger |
| Insertion équipe (B4b, R3) | test RLS : `editeur` insère une fiche `geree_par_equipe` avec `source_url` et sans `user_id` | 1 ligne ; sans `source_url` refusé ; `membre` refusé |
| Géographie (B6) | test RLS : `luanda` puis `LUANDA` en entrée, `ville = 'Paris'`, `commune = ''` | valeur canonique `Luanda` stockée, refus des deux derniers |
| Helper | test RLS : `cultura_is_acteur()` sur fiche revendiquée vs gérée par l'équipe | vrai / faux |
| Introspection | `pg_get_functiondef`, `routine_privileges`, `pg_trigger`, `pg_constraint`, `pg_policies`, `rowsecurity` | `prosecdef`, `search_path=""`, `EXECUTE` à `authenticated` seulement, 0 table sans RLS |
| Parcours | `npm run test:e2e` | membre devient acteur, membre refusé, 3 langues |
| Régressions (R6) | `npm test`, `npm run test:rls`, `npm run check:bundles:web`, `npm run check:bundles:mobile`, deux builds séquentiels, `npm run secrets`, `npm run audit` | 0 échec |
| Revue | `architect`, `db-security`, `security-reviewer`, `designer-critic`, `i18n-auditor`, `qa-tester`, puis `verifier` | avis favorables **avant** `db push`, verdict `VALIDÉ` avant `DONE` |

## Historique de revue

| Date | Session | Avis | Traitement |
|---|---|---|---|
| 2026-11-28 | `ses_dde25a167ffeRrFLZhm9TxC1FL` | **Défavorable** — B1 trigger `role`, B2 trigger `acteurs`, B3 RPC (grant/uid/concurrence), B4 contrainte `verified` + `INSERT` staff, B5 fiches seed rattachées à tort, B6 géographie non canonicalisée, B7 séquence ADR-005/006 | Corrections intégrées aux articles 1–13 et à la table de vérification |
| 2026-11-28 | `ses_dde2545ffffezHy0vtPaPZ4eiv` (`qa-tester`) | Stratégie de tests applicable | Corrections intégrées au plan : fichier réel `playwright.config.ts`, nettoyage fiche avant `auth.users`, effacement explicite des claims JWT après `rollback`, cible `postgres`/`service_role` autorisée par les triggers |
| 2026-11-28 | `ses_dde257447ffed8E88XJsDjcthn` (design/i18n) | **Sous réserves** — ADR non acceptée, source géographique non arbitrée | ADR acceptée ce jour ; arbitrage M6 (union) confirmé par l'utilisateur et consigné |
| 2026-11-28 (contre-revue) | `ses_dde25a167ffeRrFLZhm9TxC1FL` | **Favorable sous réserves** — B1–B4/B6 traités, B5/B7 partiels | R1 (détachement ciblé sur les 5 fiches seed) et R2 (backup `pg_dump` + exemption ADR-006:31) intégrés ; R3–R6 consignés dans `PROGRESS.md` ; ADR acceptée |

## Références

- `CULTURA_CAHIER_DES_CHARGES_v1.3.md` §4.5, §7.3, §7.4, §10.1, §10.3
- `CULTURA_GUIDE_IA.md` §7, §9 P4.1, §10.3
- `DECISIONS/ADR-003-securite-roles-rls.md` §1, §2, §4, §5, §8
- `DECISIONS/ADR-004-acces-donnees.md`
- `DECISIONS/ADR-005-migrations-en-ligne.md` §3
- `DECISIONS/ADR-006-connexion-base-sans-docker.md`
- `QUESTIONS.md` M3, M6, M13, M14, T11
- `PROGRESS.md` section `[P4.1]`
