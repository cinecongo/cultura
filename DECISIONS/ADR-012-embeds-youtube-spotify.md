# ADR-012 — Embeds YouTube/Spotify sécurisés

- **Statut :** Accepté
- **Date :** 2026-11-28
- **Décideurs :** équipe Cultura + validation humaine reçue le 2026-11-28 (« Oui, accepter (recommandé) »), valant arbitrage M19 et M20 ; aucun accord pour une migration ou un accès distant
- **Concerne :** P4.4 (guide IA §P4), préparation du rendu public P6
- **Documents liés :** cahier v1.3 §4.5, §6, §7.5, §7.9 ; `AGENTS.md` §3/§7 ; `CULTURA_GUIDE_IA.md` §3/§7/§10 ; ADR-010 (validation et stockage des URL) ; ADR-002 (i18n) ; `DESIGN.md` §9.5

## Contexte

P4.2 valide déjà les URL `youtube_url` et `spotify_url` avec des listes blanches (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be` ; `open.spotify.com`), les stocke en texte dans `annonces.youtube_url` / `annonces.spotify_url` et les protège par des `CHECK` SQL et des gardes dans la RPC `create_annonce`. Aucun embed n'est rendu à ce stade : le code commente explicitement « aucun embed ni iframe » (`src/lib/data/annonces.ts:19-20`), et le rendu public (fiche d'acteur, page de détail) relève de P6 (`DESIGN.md` §9.5, `QUESTIONS.md` M18).

`AGENTS.md` §7 impose : « Embeds YouTube/Spotify : liste blanche de domaines + identifiant extrait côté serveur. Jamais d'iframe depuis une URL libre. » Le guide IA fixe pour P4.4 : « URL hors liste blanche refusée ; test d'injection. »

Il n'existe aucun composant d'embed, aucun utilitaire d'extraction d'identifiant et aucune dépendance de sanitisation HTML (`dompurify` absent). Les URL stockées sont de la donnée utilisateur : leur seule validation à l'écriture ne suffit pas à garantir un `src` d'iframe sûr à la lecture (la donnée peut être ancienne, modifiée hors application ou issue d'une migration).

## Options étudiées

| Option | Avantages | Inconvénients | Verdict |
|---|---|---|---|
| A — Extraction serveur de l'identifiant + iframe construite à partir de l'ID seul | Conforme à `AGENTS.md` §7 ; aucun `src` libre ; réutilisable en P6 ; testable sans page publique | Petit module de parsing à maintenir si les formats d'URL évoluent | **Retenue** |
| B — `iframe src={urlStockee}` après simple contrôle du domaine | Très court | L'URL reste libre (query, fragment, chemin, attributs) ; contraire à `AGENTS.md` §7 ; risque d'injection | Rejetée |
| C — Sanitisation HTML avec DOMPurify | Traite le HTML arbitraire | Nouvelle dépendance ; n'extrait pas l'ID ; ne répond pas à l'exigence « jamais d'iframe depuis une URL libre » | Rejetée |
| D — Créer dès maintenant la fiche publique qui affiche l'embed | Donne un résultat visible | Hors périmètre P4.4 (P6), introduirait navigation et lecture publique non décidées | Rejetée |

## Décision

1. **Périmètre fermé.** P4.4 fournit un extracteur serveur et un composant d'affichage sécurisé réutilisables. Aucune page publique, aucune fiche d'acteur, aucune navigation, aucun lien ajouté par Cultura (les liens internes du lecteur tiers restent les siens), aucune modification des formulaires P4.2, aucune migration, aucun changement de schéma, aucune dépendance ajoutée, aucune route ni layout (donc aucune contrainte de génération statique ou de `globalNotFound`). Le point d'insertion visualisé au `DESIGN.md` §9.5 reste P6. L'acceptation humaine de la présente ADR vaut arbitrage des questions M19 et M20 (`QUESTIONS.md`).
2. **Extraction serveur obligatoire.** Un module `server-only` `src/lib/media/embed.ts` transforme une URL en `{ kind, id }` ou `null`. Aucun identifiant n'est exposé brut au navigateur sous forme d'URL libre.
   - **Contrôle lexical strict avant `new URL()` :** préfixe exact `https://`, autorité exacte parmi les cinq hôtes ci-dessous immédiatement suivie de `/`, sans `@`, sans `:` dans l'autorité (**y compris `:443`, que WHATWG normalise pourtant à `port === ''`**), sans `https:/\`, sans point final de domaine, sans homoglyphe ni punycode. `new URL()` ne sert qu'à lire `pathname` et `searchParams` après ce contrôle ; il n'est jamais la source de la décision d'autorisation.
   - **YouTube :** hôte exact dans `youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be` ; formes acceptées `/watch?v=ID`, `/embed/ID`, `/shorts/ID`, `/live/ID` et `youtu.be/ID` ; identifiant exactement `^[A-Za-z0-9_-]{11}$`. Les autres paramètres et fragments sont ignorés : seul l'ID est conservé.
   - **Spotify :** hôte exact `open.spotify.com` ; chemin `/{track|episode|album|playlist|artist|show}/ID` avec identifiant exactement `^[A-Za-z0-9]{22}$`.
   - **Toute autre valeur donne `null`** : `javascript:`, `data:`, `http:`, `//hote/...`, `:443`, `https:/\youtube.com/...`, `youtube.com.`, `youtube.com@evil`, `user:pass@…`, domaine parent ou suffixe tel que `youtube.com.evil.example`, homoglyphe/punycode, ID trop court ou trop long, chemin imbriqué, et a fortiori un HTML ou un attribut. Retour `null` ⇒ **emplacement vide, sans message technique, sans erreur et sans journalisation de donnée personnelle**.
   - **Écriture plus large que lecture :** les gardes P4.2 (`src/lib/data/annonces.ts:26-39`, migration `20261128110000_annonces_p4.sql:103-105,408-410`) acceptent aussi la racine `/`, les playlists, les `@handle`, les chemins `intl-fr/...` et des identifiants de longueur quelconque. Une telle URL est **valide à l'écriture mais non embedable en lecture** : elle donne `null` et un emplacement vide. Alignement de la liste d'écriture hors périmètre P4.4 ; il nécessiterait une ADR ultérieure et une nouvelle migration. C'est l'objet de l'arbitrage M19.
3. **Iframe construite, jamais copiée.** Un composant serveur `src/components/media/media-embed.tsx` reçoit explicitement `url` **et** `locale: Locale` (motif existant `src/components/time-ruler.tsx:29-34`), sans inférence depuis les en-têtes ou cookies et sans défaut implicite. Il appelle l'extracteur et ne rend une `<iframe>` que si l'extraction réussit ; le titre est résolu par `t(locale, 'media.embed.youtube' | 'media.embed.spotify')`. Le `src` est exclusivement :
   - `https://www.youtube.com/embed/{id}` (domaine officiel déjà dans la liste blanche P4.2, pas de `youtube-nocookie.com` non validé ici) ;
   - `https://open.spotify.com/embed/{kind}/{id}`.
   Attributs fixes et vérifiables :
   - `sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"` : l'iframe est **cross-origin**, donc `allow-scripts` est nécessaire au lecteur, `allow-same-origin` ne concerne que l'origine du lecteur (elle ne donne aucun accès à l'origine de Cultura), `allow-popups` sert aux liens « ouvrir sur YouTube/Spotify » et `allow-presentation` au cast. Sont interdits `allow-top-navigation`, `allow-popups-to-escape-sandbox`, `allow-downloads` et `allow-forms`.
   - `allow` exact : YouTube `accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share` ; Spotify `encrypted-media; fullscreen; picture-in-picture`.
   - `referrerPolicy="strict-origin-when-cross-origin"`, `loading="lazy"`, `allowFullScreen` **pour YouTube uniquement**.
   Aucun `dangerouslySetInnerHTML`, aucun style ou attribut dynamique autre que l'ID validé et le titre traduit. Le composant ne s'auto-hydrate pas, ne contient pas `'use client'` et n'est pas importé dans un composant client.
4. **Stockage inchangé.** Les `CHECK` SQL et la RPC de P4.2 restent la dernière barrière à l'écriture ; P4.4 ajoute une barrière indépendante à la lecture. Aucune migration n'est écrite ni poussée, aucun type régénéré, aucune donnée existante modifiée.
5. **i18n et vocabulaire.** Deux clés de titre d'embed par langue (`media.embed.youtube`, `media.embed.spotify`), parité stricte PT/FR/EN, zéro texte en dur. Vocabulaire « intégration YouTube/Spotify » / « integração YouTube/Spotify » / « YouTube/Spotify embed » ajouté au glossaire. Aucun terme interdit de `copy-rules`.

## Conséquences

- Positives : respect strict de `AGENTS.md` §7 ; un `src` d'iframe ne peut jamais contenir une URL fournie par un acteur ; test d'injection rejouable sans dépendance à une page non encore construite ; composant prêt pour P6.
- Négatives / coûts : deux chemins de validation distincts (écriture P4.2, lecture P4.4) à maintenir ; les URL valides à l'écriture mais non embedables (playlists, `@handle`, racine, identifiants hors format) produisent un emplacement vide, sans erreur ni log — **et non pas une URL invalide au sens de P4.2** ; aligner les deux listes demanderait une nouvelle ADR et une migration.
- Dette acceptée : le rendu effectif sur la fiche d'acteur et la page de détail reste P6 ; aucune police d'affichage, limitation de bande passante ou gestion du consentement (RGPD) n'est traitée ici ; `youtube-nocookie.com` n'est pas adopté faute de validation de domaine complémentaire.

## Vérification

- Unitaires : formes d'URL valides (toutes les variantes listées) → `{ kind, id }` exact ; table d'URL hostiles (`javascript:`, `data:`, `http:`, `youtube.com.evil.example`, `user:pass@…`, `:443`, `https:/\youtube.com/...`, `youtube.com.`, `youtube.com@evil`, punycode, ID invalide, chemin imbriqué, HTML injecté) → `null` ; aucun appel réseau.
- Rendu serveur (`renderToStaticMarkup`) : `src` reconstruit depuis l'ID, assertions **exactes** sur `sandbox`, `allow` par plateforme, `referrerPolicy`, `loading`, `title` (PT/FR/EN) et `allowfullscreen` (YouTube uniquement) ; absence de `dangerouslySetInnerHTML` ; absence de la chaîne d'attaque dans le HTML ; rien rendu pour une URL non embedable.
- Gardes : parité i18n PT/FR/EN (`tests/i18n.test.ts`), AST sans texte en dur ni terme interdit (`tests/copy-rules.test.ts`). Les gardes de bundles existantes (`check:bundles:web` / `:mobile`) sont maintenues **pour leur objet réel** (secrets, plugins natifs, pages exportées) : elles ne détectent ni `iframe`, ni URL libre, ni `'use client'`. Une garde source AST complémentaire exige : aucun fichier `'use client'` n'importe `embed.ts` ni `media-embed.tsx`, aucun `dangerouslySetInnerHTML`, et tout `src` d'iframe construit uniquement dans `media-embed.tsx` depuis l'ID validé.
- Non-régression : suites complètes rejouées, builds web/mobile, `secrets`, `audit`, `git diff --check`, migrations 11/11 et dry-run inchangé.
- Revue indépendante `architect` avant implémentation, puis revues de code/QA/design, puis verdict `verifier` neuf. `DONE` uniquement sur **VALIDÉ** ; Gate G4 reste ouvert (P4.5 et P4.6 `TODO`).

## Références

- `CULTURA_CAHIER_DES_CHARGES_v1.3.md` §4.5, §6, §7.5, §7.9
- `CULTURA_GUIDE_IA.md` §P4.4 (l.404), §3, §7, §10
- `AGENTS.md` §3, §6, §7
- `DECISIONS/ADR-010-annonces-culturelles-par-format.md` §4 (RPC), §6 et « Conséquences » (dette d'extraction, l.106)
- `src/lib/data/annonces.ts:19-57,189-245` et `supabase/migrations/20261128110000_annonces_p4.sql:96-116,354-420`
- `src/components/time-ruler.tsx:29-34`, `scripts/check-mobile-bundles.cjs:45-48`
- `DESIGN.md` §9.5, `QUESTIONS.md` M18, M19, M20
