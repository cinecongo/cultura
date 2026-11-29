# ADR-013 — Upload d'image optimisé (P4.5)

- **Statut :** Accepté
- **Date :** 2026-11-29
- **Décideurs :** équipe Cultura + validation humaine reçue le 2026-11-29 (quatre arbitrages initiaux : périmètre « pipeline + route + aperçu », aucune intégration storage dans les champs `photo`/`image`, `sharp` en dépendance directe, upload réel avec test distant ; puis deux arbitrages après contre-revue : dérogation à ADR-003 §11 avec préfixe `user_id`, extension de P3.4 par `list()` du bucket). Aucun accord pour une migration, un changement de schéma ou la modification des formulaires P4.1–P4.3.
- **Concerne :** P4.5 (guide IA §P4, critère l.405), conséquence sur P3.4 (suppression de compte)
- **Documents liés :** cahier v1.3 §4.5, §6, §7.2, §7.9, §12 ; `AGENTS.md` §3/§7 ; `CULTURA_GUIDE_IA.md` §7.2, §7.4, §10 ; ADR-001 (dépassement de la taille maximale autorisée), **ADR-003 §11 remplacée par la présente ADR**, ADR-006 (connexion pooler), ADR-012 (précédent : composant réutilisable non câblé) ; `DESIGN.md` §5.3, §8.6, §8.8, §12, §13 ; `QUESTIONS.md` M5/M14 ; `PROGRESS.md` [P2.5]

## Contexte

P2.5 a créé le bucket privé `cultura-media` : 10 485 760 octets, MIME autorisés `image/webp`, `image/png`, `image/jpeg`, `image/avif`, aucune policy `storage.objects`, aucune URL signée (`PROGRESS.md` [P2.5]). La migration précise que la lecture signée viendrait en P4.5/P6.

P4.1 valide `users.photo` et P4.2/P4.3 valident `annonces.image` / `events.image` comme URL http(s) (`src/lib/data/acteurs.ts:56-59`). Ces champs ne peuvent donc pas recevoir un chemin storage sans modifier la validation zod **et** le `CHECK` SQL — ce qui n'est pas accordé en P4.5.

`sharp@0.35.5` est installé mais uniquement comme dépendance optionnelle de `next` (`package-lock.json`), sans garantie contractuelle pour le pipeline. `DESIGN.md:515-524` fixe 200 Ko par image de carte, 350 Ko pleine largeur, des dimensions réservées et un mode « Sem imagens ». Aucun `type="file"`, `FormData` ni helper d'upload n'existe dans `src/`.

Le socle API existant fournit : origine POST vérifiée (`src/lib/auth/origin.ts`), rôle relu en base (`src/lib/auth/guard.ts:52-58`), limitation par scope HMAC (`src/lib/auth/rate-limit.ts`) et erreurs i18n sans log (`src/lib/auth/http.ts`). Le client `service_role` `authAdminClient()` est `server-only` (`src/lib/auth/clients.ts:41-58`).

ADR-003 §11 (`DECISIONS/ADR-003-securite-roles-rls.md:126-132`) prévoyait trois buckets publics, une taille ≤ 2 Mo et un chemin `{acteur_id}/{uuid}.webp` dont le préfixe est le propriétaire de la fiche. P2.5 a déjà dérogé à cette section (bucket unique privé, 10 Mo) avec l'accord du `verifier`. La présente ADR **remplace formellement ADR-003 §11** pour le stockage d'images : dérogation validée le 2026-11-29, fondée sur `PROGRESS.md:702-705`, sans modifier le reste d'ADR-003 (rôles et RLS).

## Options étudiées

| Option | Avantages | Inconvénients | Verdict |
|---|---|---|---|
| A. Pipeline `server-only` seul, comme P4.4 | Aucune écriture distante, faible surface | Aucune preuve réelle d'upload ni d'aperçu ; critère du guide non satisfait | Rejetée |
| B. Pipeline + route + composant d'aperçu, sans intégration des formulaires ni du schéma | Satisfait le critère P4.5 ; surface réduite ; réutilisable en P6 | Nécessite `sharp` en dépendance directe et un nouveau scope de limitation ; image non encore persistée dans une fiche | **Retenue** |
| C. Pipeline + route + modification de `photo`/`image` et migration SQL | Images directement reliées aux annonces/événements | Change le schéma, les `CHECK`, les formulaires P4.1–P4.3 et les tests RLS ; hors périmètre accordé | Rejetée |
| D. Utiliser `sharp` transitive de Next | Zéro changement de `package.json` | Dépendance optionnelle non garantie ; version non contractualisée | Rejetée |
| E. Bucket public + URL stable | Pas de signature à gérer | Cite le guide §7.2 (bucket privé, noms générés) et P2.5 ; lecture anonyme impossible à révoquer | Rejetée |
| F. Table `media_uploads` pour tracer les objets | Cycle de vie explicite | Migration, RLS et tests supplémentaires ; hors périmètre accordé | Rejetée |

## Décision

1. **Pipeline `server-only` pur** (`src/lib/media/upload.ts`) : reçoit des octets et le MIME déclaré, vérifie la liste blanche et les **magic bytes** explicites par format (PNG `89 50 4E 47 0D 0A 1A 0A`, JPEG `FF D8 FF`, WebP `RIFF…WEBP`, AVIF `ftypavif`/`ftypavis`), refuse SVG/HTML/polyglottes, borne le flux **octet par octet à 8 Mio** (413 sans attendre `Content-Length`), puis convertit avec `sharp({ limitInputPixels: 12_000_000, failOn: 'error', animated: false })` : orientation EXIF appliquée, `resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })`, une seule frame, qualité réduite par paliers jusqu'à **≤ 200 Ko** (seuil le plus strict de `DESIGN.md:520`). La sortie est relue (`metadata.format === 'webp'`, `width`/`height` ≤ 1600) avant tout retour. Aucun nom de fichier client n'est utilisé, aucun appel réseau, aucune journalisation.
2. **`sharp` ajouté comme dépendance directe** à `package.json` à la version déjà installée `0.35.5` (lockfile mis à jour, aucune autre dépendance).
3. **Nom généré** : `{user_id du profil authentifié}/{crypto.randomUUID()}.webp` dans `cultura-media`. L'identifiant vient de `currentProfile()` relu en base, jamais du corps ni du nom de fichier. Ce préfixe remplace la règle ADR-003 §11 du `acteur_id` : P4.5 ne connaît pas encore de fiche reliée, et le garde `actorSpace` existant (`acteur`, `editeur`, `admin`) reste inchangé. Aucun `upsert`, aucun chemin relatif, aucun `..`, aucun octet d'entrée dans les métadonnées.
4. **Écriture et signature via `authAdminClient()`** (`service_role` serveur) : upload puis `createSignedUrl(..., 300)` pour un aperçu immédiat. Réponse : `{ path, previewUrl, expiresIn: 300, width, height }`, avec `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff` sur **toutes** les branches, y compris les erreurs. Le bucket reste privé, sans policy. L'URL signée n'est jamais journalisée ni stockée en base.
5. **Route web** `src/app/api/media/upload/route.web.ts` : `runtime = 'nodejs'`, `dynamic = 'force-dynamic'`, origine POST autorisée, `currentProfile()` + `assertApiSpaceAccess('actor')`, nouveau scope `mediaUpload` (10 uploads / heure par profil, ajouté à `src/lib/auth/rate-limit.ts:12-24` **et** à la purge `src/lib/account/data.ts:244-253`), lecture bornée du flux puis parsing du multipart sur les octets bornés, un seul champ `file` de type `File`. Les en-têtes `no-store`/`no-referrer`/`nosniff` sont ajoutés à `/api/media/:path*` dans `next.config.ts`. Aucune route mobile : le build `output: 'export'` n'exécute pas de POST.
6. **Composant client réutilisable** `src/components/media/image-upload-field.web.tsx` : `locale: Locale` explicite, endpoint lu dans l'export `mediaUploadEndpoint` ajouté à `src/lib/platform` (aucune URL en dur, aucun `process.env` dans le composant ; le garde AST interdit tout import de ce module depuis un `.mobile.tsx`), champ fichier 48 px, aperçu à dimensions réservées via `aspect-ratio` issu de `width`/`height`, états `idle` / `uploading` / `done` / `error`, messages et `alt` en PT/FR/EN via `t(locale, ...)`, `aria-live`, focus visible, rayon 0 sur l'image et 2 px sur le champ, aucune ombre (`.web.tsx` : absent de l'export mobile). Non câblé dans les formulaires P4.1–P4.3.
7. **Clés i18n ajoutées** dans `pt.ts`, `fr.ts`, `en.ts` (parité testée par `tests/i18n.test.ts`, garde `tests/copy-rules.test.ts`) : `mediaUpload.label`, `mediaUpload.hint`, `mediaUpload.change`, `mediaUpload.preview.alt`, `mediaUpload.state.uploading`, `mediaUpload.state.done`, `mediaUpload.error.title`, `mediaUpload.error.retry`, `mediaUpload.error.invalidType`, `mediaUpload.error.tooLarge`, `mediaUpload.error.malformed`, `mediaUpload.error.generic`, `mediaUpload.error.tooManyRequests` (pluriel). Serveur : seules ces clés et `auth.error.generic` sont renvoyées. Glossaire : « image téléversée / imagem carregada / uploaded image » et « aperçu / pré-visualização / preview ».
8. **Aucune intégration storage dans `photo`/`image` en P4.5.** L'URL signée est à court terme et n'est jamais stockée en base. Relier un chemin durable à une fiche, une annonce ou un événement demandera une ADR dédiée, une migration et un accord humain.
9. **Cycle de vie des objets (arbitrage du 2026-11-29)** : `collectStoragePaths()` (`src/lib/account/data.ts:211-228`) est étendue pour lister, via le client `service_role`, les objets du bucket dont le préfixe est le `user_id` du compte supprimé, en plus des chemins déjà collectés dans les colonnes. La liste est paginée (`list(prefix, { limit, offset })` jusqu'à liste vide) ; chaque chemin est reconstruit comme `${user_id}/${item.name}`, vérifié par préfixe puis repassé par `normalizeStoragePath()` avant `remove()`. Le commentaire « jamais par listing du bucket » (`:38-43`) est révisé en conséquence. Aucune table, aucune migration, aucun listing public : `remove()` reste serveur. Un test prouve **0 reliquat** après suppression de compte.
10. **Aucune autre modification** : pas de migration, pas de changement de schéma, pas de policy storage, pas de formulaire P4.1–P4.3, pas de modération ni de statistique.

## Conséquences

- Positives : fichier malveillant refusé avant traitement ; sortie WebP unique, bornée en taille (200 Ko) et en pixels ; bucket toujours privé ; aucun orphelin après suppression de compte ; aucune donnée personnelle ni URL signée dans les logs ; composant i18n et accessible réutilisable en P6.
- Négatives / coûts : ajout d'une dépendance directe, d'un scope de limitation et d'un `list()` dans la suppression de compte ; l'aperçu n'est consommé que par le composant autonome jusqu'à P6 ; l'URL signée expire (5 min) et ne doit pas être mise en cache ni partagée ; ADR-003 §11 est remplacée ; le plafond unique de 200 Ko s'applique aussi aux images pleine largeur, en renonçant au budget distinct de 350 Ko de `DESIGN.md:520`.
- Dette acceptée : (1) intégration du chemin storage dans `users.photo` / `annonces.image` / `events.image` via ADR + migration ultérieures ; (2) câblage du composant dans les formulaires et la fiche publique en P6 ; (3) décision en P6 sur la durée de signature et le cache des images rendues ; (4) budget data du mode « Sem imagens » à vérifier avec le rendu réel ; (5) capture 360 px et revue `designer-critic` différées : le composant n'est câblé dans aucune page en P4.5, la revue portera sur le balisage statique rendu et la checklist WCAG 2.1 AA, avec waiver écrit dans `PROGRESS.md`.

## Vérification

- `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run test`, `npm run test:rls` (dont le test réel de suppression sans reliquat) : 0 erreur.
- Tests du pipeline : MIME déclaré vs magic bytes, SVG, polyglotte, bombes de décompression, flux sans `Content-Length` > 8 Mio, sortie WebP ≤ 200 Ko, `width`/`height`, nom généré, aucune journalisation.
- Tests de rendu du composant (trois langues, aria, injection) et **garde AST `tests/media-upload-guard.test.ts`** : `server-only` du pipeline, aucun import de `authAdminClient` ni du pipeline depuis un client, aucun endpoint en dur, aucun import du composant `.web.tsx` depuis un fichier non-`.web.tsx`, aucune violation détectée par un fixture positif.
- Test réel `tests/storage/upload.test.ts` : montée d'un WebP généré dans `cultura-media` avec `service_role`, signature vérifiée par `fetch`, suppression dans un `try/finally`, aucune URL journalisée ; configuration du bucket inchangée ; `list()` paginé puis `remove()` prouvent 0 reliquat ; la clé HMAC `mediaUpload:<profile.id>` est absente de `auth_rate_limits` après purge.
- Assertions d'en-têtes sur les branches 200, 413 et 429 de la route : `no-store`, `no-referrer`, `nosniff`.
- `npm run build:web`, `npm run build:mobile`, `npm run check:bundles*`, `npm run secrets`, `npm run audit`, `git diff --check` : verts.
- `supabase db push --remote --dry-run --skip-vault` → `upToDate` ; `supabase migration list --remote` → 11/11 inchangé.
- Verdict `VALIDÉ` d'un `verifier` indépendant, rejeu intégral, avant tout `DONE`.

## Références

- `CULTURA_CAHIER_DES_CHARGES_v1.3.md` §4.5, §6, §7.2, §7.9, §12
- `CULTURA_GUIDE_IA.md` §7.2, §7.4, §10 (critère P4.5)
- `PROGRESS.md` [P2.5] et ouverture [P4.5]
- `DECISIONS/ADR-001-deux-cibles-build.md`, `ADR-003-securite-roles-rls.md` (§11 remplacé), `ADR-012-embeds-youtube-spotify.md`
- `DESIGN.md` §5.3, §8.6, §8.8, §12, §13
