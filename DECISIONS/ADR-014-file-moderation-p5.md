# ADR-014 — File de modération P5.1

- **Statut :** Accepté
- **Date :** 2026-11-29
- **Décideurs :** validation humaine du 2026-11-29 (4 arbitrages, puis acceptation explicite « Accepter — implémenter P5.1 ») + revue `architect` FAVORABLE (`ses_dd9523705ffexoU6QetAdtMI8s`)
- **Concerne :** P5.1 (guide IA l.412), cahier §7.9
- **Documents liés :** cahier v1.3 §7.9 l.373-383 et §4/§7 garde-fous ; guide IA l.412 ; `DESIGN.md` §9.6 l.446-465 ; ADR-003 §6, ADR-004, ADR-007, ADR-010 §4, ADR-011 §4 ; `QUESTIONS.md` T3/T6/T8 ; `PROGRESS.md` réserve R2

## Contexte

- `annonces.statut` et `events.statut` ont déjà le domaine `brouillon | en_attente | valide | rejete`, défaut `en_attente` (`20261127120000_init_cultura.sql:91-92,121-122`). La lecture publique est limitée à `statut = 'valide'` ; les admin/éditeurs lisent et écrivent les contenus en attente (`20261127120001_rls_cultura.sql:154-174,231-246`).
- Les triggers `trg_annonces_protect_fields` et `trg_events_protect_fields` protègent `statut`, `origine`, `acteur_id`, `slug`, `published_at`/`source_url`/`annule`, `id`, `created_at`. Ils autorisent déjà `public.cultura_is_admin()`, `service_role` et les drapeaux transactionnels `cultura.annonce_moderation` / `cultura.event_moderation`, explicitement réservés par ADR-010 §4 et ADR-011 §4 à une RPC nommée qui devra exiger `cultura_is_admin()`. Aujourd'hui aucune fonction ne pose ces drapeaux.
- `moderation_log` existe (`id`, `admin_id`, `content_type in ('annonce','event','acteur','revendication')`, `content_id`, `action in ('valide','rejete','cree_editorial','modifie_editorial')`, `raison`, `created_at`) avec une seule policy INSERT réservée aux admin (`init:172-182`, `rls:337-341`). ADR-003 §6 (`PROGRESS.md:752,765`) exigeait en plus `REVOKE UPDATE, DELETE` et un trigger d'immutabilité : écart ouvert R2.
- Aucune RPC de décision, aucune interface admin fonctionnelle (les trois pages localisées délèguent à `spacePage('adminSpace', …)`), aucune clé i18n de modération. Le mailer ne connaît que `verify|reset|welcome` ; les emails de décision appartiennent à P5.5.
- Divergence de spécification arbitrée : guide IA l.412 « valider/refuser avec motif obligatoire », cahier l.377 « validation / refus avec motif », `DESIGN.md:459` « Motivo obrigatório ao recusar ». L'utilisateur a retenu le motif obligatoire **au refus seulement**.
- Autres arbitrages : une seule page admin avec deux sections (annonces/événements) et aperçu, sans nouvelle route ni garde ; immutabilité du journal corrigée dans la même migration ; aucune colonne `published_at` sur `events` (T6 reste ouverte).

## Options étudiées

| Option | Avantages | Inconvénients | Verdict |
|---|---|---|---|
| A — Une RPC `SECURITY DEFINER` par décision, journal inserté dans la même transaction | Rôle revu en base, drapeaux posés par une fonction nommée, décision et log atomiques, une seule surface à tester | Migration + types générés + route serveur | **Retenue** |
| B — Deux RPC (`valide_annonce`, `rejete_event`, …) | Noms explicites par type | Quatre fonctions quasi identiques, duplication des contrôles de motif et de rôle, dérive possible | Écartée |
| C — UPDATE direct via RLS admin + INSERT séparé depuis le client | Aucune RPC nouvelle | Deux allers-retours non atomiques ; le journal pourrait manquer ; le drapeau GUC ne serait posé par aucune fonction nommée, en contradiction avec ADR-010/011 | Écartée |
| D — Trigger-only : l'UPDATE du statut écrit le journal | Pas de code applicatif de décision | Le trigger ne peut pas distinguer motif utilisateur/motif système, contourne la validation zod et rend le refus sans motif possible | Écartée |

## Décision

1. **Une RPC nommée** `public.moderate_content(p_content_type text, p_content_id uuid, p_action text, p_motif text)` :
   - `SECURITY DEFINER`, `set search_path = ''`, tous objets qualifiés, sur le modèle de `create_annonce` / `create_evenement`.
   - Refus `42501` si `auth.uid()` est nul ou si `public.cultura_is_admin()` est faux ; le rôle est relu en base, jamais déduit du JWT, d'un cookie ou de métadonnées.
   - `coalesce(p_content_type,'') in ('annonce','event')` et `coalesce(p_action,'') in ('valide','rejete')` (valeurs exactes de la contrainte `moderation_log.content_type`) ; le test porte sur `coalesce` car un `NULL` rendrait la comparaison SQL `NULL` et laisserait passer la dernière barrière (leçon P4.2, `ADR-010:105`). Aucun paramètre `statut`, `published_at`, `admin_id`, `created_at` ni `id` : tous sont dérivés côté serveur.
   - `p_action = 'rejete'` exige `coalesce(pg_catalog.btrim(p_motif),'') <> ''` et `length(coalesce(pg_catalog.btrim(p_motif),'')) <= 1000` ; `p_action = 'valide'` exige un motif nul ou vide et journalise `raison = NULL`. Au refus, `raison = pg_catalog.btrim(p_motif)` : le motif stocké est normalisé, jamais le texte brut bourré d'espaces. Dernière barrière SQL en plus du zod serveur.
   - Pose le drapeau transactionnel correspondant au type (`cultura.annonce_moderation` ou `cultura.event_moderation`) avec `set_config(..., '1', true)`, verrouille la ligne `FOR UPDATE`, refuse `23514` si la ligne n'existe pas ou n'est pas `en_attente`, puis pose `statut = p_action`. Pour une annonce seulement, `published_at = now()` à la validation et `NULL` au refus. Aucune colonne ajoutée aux événements. Le drapeau est **remis à `''` juste après l'UPDATE** (le trigger a déjà joué) et avant l'INSERT du log : `set_config(...,'1',true)` est local à la transaction, pas à la fonction, et une transaction englobante pourrait sinon laisser l'exception active après le retour. Toute exception annule ensemble statut, log et drapeau.
   - Insère dans la même transaction une ligne `moderation_log` avec `admin_id = auth.uid()`, `content_type`, `content_id`, `action`, `raison`, `created_at` (default). Aucun UPDATE ni DELETE du journal.
   - `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon, authenticated` puis `GRANT EXECUTE ... TO authenticated` ; la route web appelle la RPC avec la session de l'administrateur, jamais `service_role`. `service_role` (BYPASSRLS et exception `current_user = 'service_role'` des triggers) reste un contournement de confiance réservé à l'outillage, interdit en P5.1 et couvert par les gardes de build ADR-004 §2 ; la migration vérifie les grants directs et ajoute un `REVOKE` explicite si un grant à `service_role` existe.
2. **Immutabilité du journal** dans la même migration : `REVOKE UPDATE, DELETE, TRUNCATE ON public.moderation_log FROM PUBLIC, anon, authenticated` et trigger `BEFORE UPDATE OR DELETE` levant une exception `42501`, sans exception de rôle. La policy INSERT admin existante reste la seule voie d'écriture **pour les rôles applicatifs** ; `TRUNCATE` n'est pas couvert par un trigger sur les lignes, d'où le REVOKE explicite. Toute correction exceptionnelle passe par une migration dédiée, auditable, qui supprime et recrée le trigger (break-glass), jamais par un rôle applicatif en production.
3. **Route et interface** : aucune nouvelle **route de page** ; les trois pages de l'espace admin existant restent inchangées. Une seule route API d'espace admin (`assertApiSpaceAccess('admin')` sur le modèle de `src/app/api/annonces/route.web.ts:22`) : origine → session → rôle relu en base → zod → RPC. Composant unique avec deux sections (annonces puis événements), liste + aperçu + formulaire de motif au refus. Aucun email, aucun badge `verified`, aucun signalement, aucun back-office, aucun tableau de bord.
4. **États** : vide, chargement, erreur et succès traités ; statut rendu par libellé **et** point coloré (`DESIGN.md:273-278`) ; toutes les chaînes en PT/FR/EN par clés i18n, vocabulaire imposé (« annonce culturelle », « acteur culturel », « fiche », jamais « publication » ni « post »).
5. **Navigation clavier `J/K/V/R` et lignes du wireframe** : les lignes « Revendicação » (`DESIGN.md:455`) et « Denúncia » (`:456`) ainsi que les raccourcis `J/K/V/R` (`:465`) sont exclus de P5.1 (P5.3/P5.7/P5.8). Les raccourcis ne sont pas un critère d'acceptation ; à arbitrer en revue design s'ils n'entrent pas en conflit avec les raccourcis globaux existants.

## Conséquences

- Positives : décision et trace atomiques ; rôle revu en base ; drapeaux de modération enfin portés puis effacés par la fonction prévue ; réserve R2 comblée ; aucune donnée personnelle ni motif dans les journaux applicatifs (le motif n'est stocké que dans `moderation_log.raison`, normalisé).
- Négatives / coûts : une migration supplémentaire (12e) avec suppression/recréation de fonction et grant, régénération des types Supabase, nouveaux tests RLS et e2e, nouvelle surface i18n ; toute correction du journal nécessite désormais une migration de break-glass auditée.
- Dette acceptée : T6 (`events.published_at`) reste ouverte ; T3/T8 (actions de journal supplémentaires, traçabilité des signalements/retrait) relèvent de P5.3/P5.8 ; emails de décision à P5.5 ; relecture PT-AO Q7 toujours différée à P8.4.

## Vérification

- Séquence ADR-005 §3 : contrôle du `project-ref` et du projet lié, dry-run d'abord, `supabase db dump` hors dépôt, revue `db-security`, validation humaine écrite avant `db push` réel, puis `supabase db push --remote --dry-run --skip-vault` et `supabase migration list --remote` (12/12 attendu) ; types régénérés et `npm run typecheck`.
- Sondes SQL en lecture seule : `prosecdef = true` et `proconfig` contenant `search_path=''` sur la RPC ; `has_function_privilege` pour `PUBLIC`/`anon`/`authenticated`/`service_role` ; `has_table_privilege` sur `moderation_log` pour UPDATE/DELETE/TRUNCATE ; existence du trigger d'immutabilité.
- Tests RLS : refus de la RPC pour membre/acteur/éditeur, pour un admin dont le rôle est forgé, et pour un membre qui pose lui-même le GUC ; refus de `p_content_type NULL`, `p_action NULL` et motif vide au rejet (leçons NULL) ; refus de motif à la validation ; refus d'une décision sur contenu déjà traité ; UPDATE/DELETE/TRUNCATE du journal impossibles ; lecture du journal interdite au client.
- Tests e2e : file visible en trois langues dans l'espace admin ; valider/refuser une annonce et un événement ; motif exigé au refus ; contenu traité retiré de la file et visible publiquement seulement après validation.
- `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:rls`, `npm run test:e2e`, `build:web`, `check:bundles:web`, `build:mobile`, `check:bundles:mobile`, `secrets`, `audit`, `git diff --check` ; verdict `verifier` indépendant avant `DONE`.

## Références

- `CULTURA_CAHIER_DES_CHARGES_v1.3.md` §7.9 l.373-383, garde-fous l.192-198
- `CULTURA_GUIDE_IA.md` l.412, §4, §6, §7, §10.1/10.3
- `DESIGN.md` §9.6 l.446-465, §4 états et statuts
- `DECISIONS/ADR-003-securite-roles-rls.md` §6 l.85-90 ; ADR-004 §4 ; ADR-005 §3 ; ADR-007 ; ADR-010 §4 l.82 ; ADR-011 §4 l.54
- `QUESTIONS.md` T3 l.116, T6 l.119, T8 l.121 ; `PROGRESS.md` R2 l.752,765
