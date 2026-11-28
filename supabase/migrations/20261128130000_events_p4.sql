-- Cultura — P4.3 : événements créés par un acteur culturel.
--
-- Source : CULTURA_CAHIER_DES_CHARGES_v1.3 §6/§7.3/§10.1, ADR-011 (acceptée le
-- 2026-11-28), ADR-002 (UTC / Africa/Luanda), ADR-004 §8 (doublons),
-- ADR-005 (migration en ligne), ADR-006 (pg_dump natif).
--
-- Périmètre fermé : formulaire de création par un acteur dont la fiche est
-- `revendiquee`. Aucune fiche publique, navigation, modération, back-office,
-- co-affiche, embed, upload ni statistique (P4.4/P4.5/P5/P6).
--
-- Séquence : extension → backfill → colonnes et contraintes → index →
-- normalisation géographique → protection des champs dérivés → fermeture de
-- l'INSERT direct → limitation → RPC de création → RPC de doublons → grants.
-- Aucune migration appliquée n'est réécrite (ADR-005).

-- ---------------------------------------------------------------------------
-- 1. Extension trigram et droit d'exécution du wrapper de normalisation
-- ---------------------------------------------------------------------------
-- `pg_trgm` est fourni par Supabase (1.6) mais non installé. Il vit dans le
-- schéma dédié `extensions`, comme `unaccent` depuis P4.1. Le wrapper
-- `unaccent_norm` a été révoqué à PUBLIC en P4.1 : sans grant explicite, le
-- trigger de ville/commune et la recherche de doublons échoueraient en 42501.

create extension if not exists pg_trgm with schema extensions;

grant execute on function extensions.unaccent_norm(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Backfill et colonnes (aucune ligne existante n'est supprimée)
-- ---------------------------------------------------------------------------
-- Les 5 événements seed ont `prix_kz = 0`, `gratuit = true`, `commune` et
-- `categorie_id` renseignés, `quartier` et `contact` NULL. Le backfill rend les
-- colonnes non nullable sans inventer de donnée pour les champs libres.

update public.events set prix_kz = 0 where prix_kz is null;
update public.events set gratuit = false where gratuit is null;

alter table public.events add column updated_at timestamptz;
update public.events set updated_at = created_at where updated_at is null;
alter table public.events alter column updated_at set not null;
alter table public.events alter column updated_at set default now();

alter table public.events alter column prix_kz set not null;
alter table public.events alter column prix_kz set default 0;
alter table public.events alter column gratuit set not null;
alter table public.events alter column commune set not null;
alter table public.events alter column categorie_id set not null;

-- ---------------------------------------------------------------------------
-- 3. Contraintes SQL : dernière barrière (sans logique à trois valeurs piégeuse)
-- ---------------------------------------------------------------------------
-- `gratuit` et `prix_kz` sont NOT NULL : aucune comparaison `NULL = ...` ne
-- peut être acceptée par un CHECK. `prix`, `quartier`, `contact` et
-- `description` restent nullable pour les seed historiques, d'où les formes
-- explicites `colonne is null or ...`.

alter table public.events add constraint events_titre_p4_check
  check (pg_catalog.length(pg_catalog.btrim(titre)) between 1 and 200);

alter table public.events add constraint events_description_p4_check
  check (description is null or pg_catalog.length(description) <= 5000);

alter table public.events add constraint events_ville_p4_check
  check (pg_catalog.length(pg_catalog.btrim(ville)) between 1 and 80);

alter table public.events add constraint events_commune_p4_check
  check (pg_catalog.length(pg_catalog.btrim(commune)) between 1 and 80);

alter table public.events add constraint events_quartier_p4_check
  check (quartier is null or pg_catalog.length(pg_catalog.btrim(quartier)) between 1 and 80);

alter table public.events add constraint events_lieu_p4_check
  check (lieu is null or pg_catalog.length(pg_catalog.btrim(lieu)) between 1 and 120);

alter table public.events add constraint events_dates_p4_check
  check (date_fin is null or date_fin >= date_event);

alter table public.events add constraint events_prix_texte_p4_check
  check (prix is null or pg_catalog.length(pg_catalog.btrim(prix)) between 1 and 200);

alter table public.events add constraint events_prix_kz_p4_check
  check (prix_kz >= 0);

alter table public.events add constraint events_prix_coherence_p4_check
  check (
    (gratuit and prix_kz = 0 and (prix is null or pg_catalog.length(pg_catalog.btrim(prix)) = 0))
    or (not gratuit and prix_kz > 0)
  );

alter table public.events add constraint events_contact_p4_check
  check (contact is null or pg_catalog.length(pg_catalog.btrim(contact)) between 1 and 200);

alter table public.events add constraint events_slug_p4_check
  check (slug is not null and pg_catalog.length(pg_catalog.btrim(slug)) > 0);

-- ---------------------------------------------------------------------------
-- 4. Index : trigram et lecture de l'agenda (ADR-004 §8)
-- ---------------------------------------------------------------------------
-- L'expression de l'index est identique à celle de `find_similar_events`,
-- sinon le GIN ne serait pas utilisé. Tout est qualifié pour `search_path = ''`.

create index if not exists events_titre_trgm_p4_idx
  on public.events using gin
  (extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(titre))) extensions.gin_trgm_ops);

create index if not exists events_statut_date_p4_idx
  on public.events (statut, date_event, id);

create index if not exists events_statut_ville_date_p4_idx
  on public.events (statut, ville, date_event);

-- ---------------------------------------------------------------------------
-- 5. Normalisation ville / commune (référentiel P4.1)
-- ---------------------------------------------------------------------------
-- Fonction dédiée : le trigger P4.1 ne couvre que `acteurs_culturels` et n'est
-- pas modifié. Court-circuit si les deux valeurs sont inchangées (modèle P4.1).

create or replace function public.cultura_normalize_event_geo()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ville text;
  v_commune text;
begin
  if tg_op = 'UPDATE'
     and new.ville is not distinct from old.ville
     and new.commune is not distinct from old.commune then
    return new;
  end if;

  if new.ville is null or pg_catalog.btrim(new.ville) = '' then
    raise exception 'Ville obligatoire' using errcode = '23514';
  end if;
  select v.nom into v_ville
    from public.villes v
   where extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(v.nom))) =
         extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(new.ville)));
  if v_ville is null then
    raise exception 'Ville absente de la liste' using errcode = '23514';
  end if;
  new.ville := v_ville;

  if new.commune is null or pg_catalog.btrim(new.commune) = '' then
    raise exception 'Commune obligatoire' using errcode = '23514';
  end if;
  select c.nom into v_commune
    from public.communes c
   where extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(c.nom))) =
         extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(new.commune)));
  if v_commune is null then
    raise exception 'Commune absente de la liste' using errcode = '23514';
  end if;
  new.commune := v_commune;

  return new;
end;
$$;

drop trigger if exists trg_events_normalize_geo on public.events;
create trigger trg_events_normalize_geo
  before insert or update of ville, commune on public.events
  for each row execute function public.cultura_normalize_event_geo();

-- ---------------------------------------------------------------------------
-- 6. Protection des champs dérivés et horodatage
-- ---------------------------------------------------------------------------
-- Le drapeau transactionnel `cultura.event_moderation` est réservé à la RPC
-- nommée de P5.1 (qui exigera cultura_is_admin()). `coalesce` dès l'origine :
-- `current_setting(..., true)` vaut NULL quand le drapeau n'est pas posé, et
-- `NULL = '1'` laisserait la protection inactive (leçon P4.2).
-- Aucune fonction P4.3 ne pose ce drapeau.

create or replace function public.cultura_protect_event_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_moderation text := coalesce(
    pg_catalog.current_setting('cultura.event_moderation', true), ''
  );
begin
  new.updated_at := pg_catalog.now();

  if new.id is distinct from old.id
     or new.acteur_id is distinct from old.acteur_id
     or new.statut is distinct from old.statut
     or new.origine is distinct from old.origine
     or new.slug is distinct from old.slug
     or new.source_url is distinct from old.source_url
     or new.annule is distinct from old.annule
     or new.created_at is distinct from old.created_at then
    if not (
      public.cultura_is_admin()
      or current_user = 'service_role'
      or v_moderation = '1'
    ) then
      raise exception 'Champ réservé à l''équipe Cultura non modifiable'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_events_protect_fields on public.events;
create trigger trg_events_protect_fields
  before update on public.events
  for each row execute function public.cultura_protect_event_fields();

-- ---------------------------------------------------------------------------
-- 7. Fermeture de l'INSERT direct et resserrement des branches SELECT/UPDATE
-- ---------------------------------------------------------------------------
-- `cultura_is_editor()` couvre déjà les administrateurs. La policy SELECT
-- publique `statut = 'valide'` reste inchangée. Aucune policy DELETE n'est
-- ouverte, comme pour les annonces.

drop policy if exists events_insert_acteur on public.events;

drop policy if exists events_select_acteur on public.events;
create policy events_select_acteur on public.events
  for select to authenticated
  using (
    public.cultura_is_editor()
    or exists (
      select 1
        from public.acteurs_culturels a
        join public.users u on u.id = a.user_id
       where a.id = events.acteur_id and u.id = auth.uid()
    )
  );

drop policy if exists events_update_acteur on public.events;
create policy events_update_acteur on public.events
  for update to authenticated
  using (
    public.cultura_is_editor()
    or exists (
      select 1
        from public.acteurs_culturels a
        join public.users u on u.id = a.user_id
       where a.id = events.acteur_id and u.id = auth.uid()
    )
  )
  with check (
    public.cultura_is_editor()
    or exists (
      select 1
        from public.acteurs_culturels a
        join public.users u on u.id = a.user_id
       where a.id = events.acteur_id and u.id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- 8. Limitation de débit côté base
-- ---------------------------------------------------------------------------
-- Deux policies de refus existent sur `auth_rate_limits` pour anon et
-- authenticated : la fonction reste propriétaire du rôle de migration
-- (SECURITY DEFINER), comme `cultura_annonce_rate_limit`. Clé md5 opaque mais
-- calculable côté serveur pour la purge P3.4.

create or replace function public.cultura_event_rate_limit(
  p_uid uuid default auth.uid ()
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_start timestamptz;
  v_hits integer;
begin
  if p_uid is null then
    return false;
  end if;
  v_key := 'evenement:' || pg_catalog.md5(p_uid::text);

  select window_start, hits into v_start, v_hits
    from public.auth_rate_limits
   where key = v_key;

  if v_start is null
     or v_start < pg_catalog.now() - pg_catalog.make_interval(secs => 3600) then
    insert into public.auth_rate_limits (key, window_start, hits)
    values (v_key, pg_catalog.now(), 1)
    on conflict (key) do update
      set window_start = excluded.window_start, hits = 1;
    return true;
  end if;

  if v_hits >= 20 then
    return false;
  end if;

  update public.auth_rate_limits set hits = hits + 1 where key = v_key;
  return true;
end;
$$;

revoke all on function public.cultura_event_rate_limit(uuid)
  from public, anon, authenticated;
grant execute on function public.cultura_event_rate_limit(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Création atomique de l'événement
-- ---------------------------------------------------------------------------
-- 14 paramètres, tous transmis explicitement. Aucun champ dérivé n'est accepté
-- du client : ni id, acteur_id, statut, origine, slug, source_url, annule,
-- created_at, updated_at ni rôle. La fiche doit être `revendiquee`.

create or replace function public.create_evenement(
  p_titre text,
  p_description text,
  p_date_event timestamptz,
  p_date_fin timestamptz,
  p_ville text,
  p_commune text,
  p_quartier text,
  p_lieu text,
  p_categorie_id uuid,
  p_prix text,
  p_prix_kz integer,
  p_gratuit boolean,
  p_contact text,
  p_langue text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_acteur_id uuid;
  v_slug text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Session requise' using errcode = '42501';
  end if;
  if not exists (select 1 from public.users where id = v_uid) then
    raise exception 'Compte inconnu' using errcode = '42501';
  end if;

  if p_titre is null or p_date_event is null or p_ville is null
     or p_commune is null or p_quartier is null or p_lieu is null
     or p_categorie_id is null or p_prix_kz is null or p_gratuit is null
     or p_contact is null or p_langue is null then
    raise exception 'Champs obligatoires manquants' using errcode = '23514';
  end if;

  if pg_catalog.length(pg_catalog.btrim(p_titre)) < 1
     or pg_catalog.length(pg_catalog.btrim(p_titre)) > 200
     or pg_catalog.length(pg_catalog.btrim(p_ville)) < 1
     or pg_catalog.length(pg_catalog.btrim(p_ville)) > 80
     or pg_catalog.length(pg_catalog.btrim(p_commune)) < 1
     or pg_catalog.length(pg_catalog.btrim(p_commune)) > 80
     or pg_catalog.length(pg_catalog.btrim(p_quartier)) < 1
     or pg_catalog.length(pg_catalog.btrim(p_quartier)) > 80
     or pg_catalog.length(pg_catalog.btrim(p_lieu)) < 1
     or pg_catalog.length(pg_catalog.btrim(p_lieu)) > 120
     or pg_catalog.length(pg_catalog.btrim(p_contact)) < 1
     or pg_catalog.length(pg_catalog.btrim(p_contact)) > 200 then
    raise exception 'Champ invalide' using errcode = '23514';
  end if;

  if p_description is not null and pg_catalog.length(p_description) > 5000 then
    raise exception 'Description trop longue' using errcode = '23514';
  end if;
  if p_prix is not null and pg_catalog.length(pg_catalog.btrim(p_prix)) > 200 then
    raise exception 'Prix trop long' using errcode = '23514';
  end if;
  if p_langue not in ('pt', 'fr', 'en') then
    raise exception 'Langue non autorisée' using errcode = '23514';
  end if;
  if p_date_fin is not null and p_date_fin < p_date_event then
    raise exception 'Ordre des dates invalide' using errcode = '23514';
  end if;
  if p_prix_kz < 0
     or (p_gratuit and (p_prix_kz <> 0 or (p_prix is not null and pg_catalog.btrim(p_prix) <> '')))
     or (not p_gratuit and p_prix_kz = 0) then
    raise exception 'Prix incohérent' using errcode = '23514';
  end if;

  if not public.cultura_event_rate_limit(v_uid) then
    raise exception 'Limite de création atteinte' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_uid::text));

  select a.id into v_acteur_id
    from public.acteurs_culturels a
   where a.user_id = v_uid
     and a.statut_fiche = 'revendiquee'
   for update;

  if v_acteur_id is null then
    raise exception 'Fiche d''acteur revendiquée requise' using errcode = '42501';
  end if;

  v_slug := pg_catalog.btrim(
    pg_catalog.regexp_replace(
      pg_catalog.substr(
        extensions.unaccent(pg_catalog.lower(pg_catalog.btrim(p_titre))),
        1,
        80
      ),
      '[^a-z0-9]+',
      '-',
      'g'
    ),
    '-'
  );
  if v_slug = '' then
    v_slug := 'evento';
  end if;
  v_slug := v_slug || '-'
         || pg_catalog.substr(
              pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''),
              1,
              10
            );

  insert into public.events (
    id, acteur_id, titre, description, ville, commune, quartier, lieu,
    date_event, date_fin, prix, prix_kz, gratuit, contact, image,
    categorie_id, slug, origine, source_url, langue, annule, statut,
    created_at, updated_at
  ) values (
    pg_catalog.gen_random_uuid(),
    v_acteur_id,
    pg_catalog.btrim(p_titre),
    nullif(pg_catalog.btrim(p_description), ''),
    pg_catalog.btrim(p_ville),
    pg_catalog.btrim(p_commune),
    pg_catalog.btrim(p_quartier),
    pg_catalog.btrim(p_lieu),
    p_date_event,
    p_date_fin,
    nullif(pg_catalog.btrim(p_prix), ''),
    p_prix_kz,
    p_gratuit,
    pg_catalog.btrim(p_contact),
    null,
    p_categorie_id,
    v_slug,
    'acteur',
    null,
    p_langue,
    false,
    'en_attente',
    pg_catalog.now(),
    pg_catalog.now()
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_evenement(
  text, text, timestamptz, timestamptz, text, text, text, text, uuid,
  text, integer, boolean, text, text
) from public, anon, authenticated;
grant execute on function public.create_evenement(
  text, text, timestamptz, timestamptz, text, text, text, text, uuid,
  text, integer, boolean, text, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Détection de doublons : avertissement, jamais un blocage (ADR-004 §8)
-- ---------------------------------------------------------------------------
-- `SECURITY INVOKER` : la policy SELECT publique limite les candidats aux
-- événements `statut = 'valide'`. `p_lieu` désigne la ville. La même journée
-- est calculée à Africa/Luanda et la fenêtre ± 2 h évite qu'un écart franchisse
-- minuit. Aucun signalement n'est écrit avant P5.1.

create or replace function public.find_similar_events(
  p_titre text,
  p_date_event timestamptz,
  p_lieu text
)
returns table (id uuid, titre text, date_event timestamptz, ville text)
language sql
stable
security invoker
set search_path = ''
set pg_trgm.similarity_threshold = 0.3
as $$
  select e.id, e.titre, e.date_event, e.ville
    from public.events e
   where e.statut = 'valide'
     and e.annule = false
     and extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(e.ville))) =
         extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(p_lieu)))
     and pg_catalog.timezone('Africa/Luanda', e.date_event)::date =
         pg_catalog.timezone('Africa/Luanda', p_date_event)::date
     and abs(extract(epoch from (e.date_event - p_date_event))) <= 7200
     and extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(e.titre)))
         operator(extensions.%) extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(p_titre)))
     and extensions.similarity(
           extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(e.titre))),
           extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(p_titre)))
         ) >= 0.3
   order by extensions.similarity(
              extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(e.titre))),
              extensions.unaccent_norm(pg_catalog.lower(pg_catalog.btrim(p_titre)))
            ) desc
   limit 5;
$$;

revoke all on function public.find_similar_events(text, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.find_similar_events(text, timestamptz, text)
  to authenticated;
