-- Cultura — P4.2 : annonces culturelles par format.
--
-- Source : CULTURA_CAHIER_DES_CHARGES_v1.3 §6/§10.1, ADR-010 (acceptée le
-- 2026-11-28), ADR-005 (migration en ligne), ADR-006 (pg_dump natif).
--
-- Périmètre fermé : six formats dans `annonces`; `evenement` appartient à
-- `events` (P4.3). Aucun embed (P4.4), upload (P4.5), modération (P5.1),
-- back-office (P5.6), revendication (P5.7) ni statistique.
--
-- Séquence : requalification non destructive → backfill → colonnes →
-- contraintes → fermeture de l'INSERT direct → protection UPDATE →
-- limitation → RPC. Toutes les contraintes sont validées après backfill.

-- ---------------------------------------------------------------------------
-- 1. Trois annonces seed `evenement` requalifiées en `actualite` (ADR-010 §2)
-- ---------------------------------------------------------------------------
-- Aucune suppression, aucun `format = NULL` : titres, contenus, catégories,
-- statuts `valide`, `published_at`, slugs et le like de seed sont conservés.

update public.annonces
   set format = 'actualite'
 where id in (
   '60000000-0000-4000-8000-000000000001',
   '60000000-0000-4000-8000-000000000003',
   '60000000-0000-4000-8000-000000000004'
 );

-- ---------------------------------------------------------------------------
-- 2. Backfill de `donnees` avant la validation des contraintes (B4)
-- ---------------------------------------------------------------------------
-- `NULL ? 'date'` vaut NULL : une contrainte naïve laisserait passer les six
-- lignes existantes. On renseigne donc explicitement chaque ligne.

update public.annonces
   set donnees = pg_catalog.jsonb_build_object(
         'date', pg_catalog.to_char(published_at at time zone 'Africa/Luanda', 'YYYY-MM-DD')
       )
 where id in (
   '60000000-0000-4000-8000-000000000001',
   '60000000-0000-4000-8000-000000000002',
   '60000000-0000-4000-8000-000000000003',
   '60000000-0000-4000-8000-000000000004',
   '60000000-0000-4000-8000-000000000005'
 );

update public.annonces
   set donnees = pg_catalog.jsonb_build_object(
         'lieu', 'Ficta Galeria',
         'date_debut', '2027-02-06',
         'date_fin', '2027-02-06',
         'description', contenu
       )
 where id = '60000000-0000-4000-8000-000000000006';

-- ---------------------------------------------------------------------------
-- 3. Colonnes : propriétaire obligatoire et horodatage de mise à jour (T9/T5)
-- ---------------------------------------------------------------------------

alter table public.annonces alter column acteur_id set not null;

alter table public.annonces
  add column updated_at timestamptz not null default now();

-- ---------------------------------------------------------------------------
-- 4. Formats et contraintes globales (dernière barrière SQL)
-- ---------------------------------------------------------------------------

alter table public.annonces drop constraint if exists annonces_format_check;

alter table public.annonces add constraint annonces_format_p4_check
  check (
    format is not null
    and format in (
      'actualite', 'sortie_musicale', 'video', 'film', 'exposition', 'annonce_officielle'
    )
  );

alter table public.annonces add constraint annonces_titre_p4_check
  check (pg_catalog.length(pg_catalog.btrim(titre)) between 1 and 200);

alter table public.annonces add constraint annonces_donnees_p4_check
  check (
    donnees is null
    or (
      pg_catalog.jsonb_typeof(donnees) = 'object'
      and pg_catalog.octet_length(donnees::text) <= 4096
    )
  );

alter table public.annonces add constraint annonces_slug_p4_check
  check (slug is not null and pg_catalog.length(pg_catalog.btrim(slug)) > 0);

alter table public.annonces add constraint annonces_contenu_p4_check
  check (pg_catalog.length(contenu) <= 5000);

-- Liste blanche d'hôtes dès le stockage : aucun embed, aucune iframe (P4.4).
alter table public.annonces add constraint annonces_youtube_url_p4_check
  check (
    youtube_url is null
    or (
      pg_catalog.length(youtube_url) <= 500
      and (
        youtube_url ~* '^https://(www\.|m\.)?youtube\.com/[^\s]*$'
        or youtube_url ~* '^https://youtu\.be/[^\s]*$'
      )
    )
  );

alter table public.annonces add constraint annonces_spotify_url_p4_check
  check (
    spotify_url is null
    or (
      pg_catalog.length(spotify_url) <= 500
      and spotify_url ~* '^https://open\.spotify\.com/[^\s]*$'
    )
  );

-- ---------------------------------------------------------------------------
-- 5. Contraintes par format (B4)
-- ---------------------------------------------------------------------------
-- d(k) = donnees non NULL, clé de type chaîne et valeur non vide après btrim.

alter table public.annonces add constraint annonces_actualite_p4_check
  check (
    format <> 'actualite'
    or (
      contenu is not null and pg_catalog.length(pg_catalog.btrim(contenu)) > 0
      and categorie_id is not null
      and donnees is not null
      and pg_catalog.jsonb_typeof(donnees -> 'date') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date')) > 0
      and pg_catalog.btrim(donnees ->> 'date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    )
  );

alter table public.annonces add constraint annonces_annonce_officielle_p4_check
  check (
    format <> 'annonce_officielle'
    or (
      contenu is not null and pg_catalog.length(pg_catalog.btrim(contenu)) > 0
      and donnees is not null
      and pg_catalog.jsonb_typeof(donnees -> 'date') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date')) > 0
      and pg_catalog.btrim(donnees ->> 'date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    )
  );

alter table public.annonces add constraint annonces_sortie_musicale_p4_check
  check (
    format <> 'sortie_musicale'
    or (
      (
        (youtube_url is not null and pg_catalog.length(pg_catalog.btrim(youtube_url)) > 0)
        or (spotify_url is not null and pg_catalog.length(pg_catalog.btrim(spotify_url)) > 0)
      )
      and donnees is not null
      and pg_catalog.jsonb_typeof(donnees -> 'date_sortie') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date_sortie')) > 0
      and pg_catalog.btrim(donnees ->> 'date_sortie') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    )
  );

alter table public.annonces add constraint annonces_video_p4_check
  check (
    format <> 'video'
    or (
      youtube_url is not null and pg_catalog.length(pg_catalog.btrim(youtube_url)) > 0
      and donnees is not null
      and pg_catalog.jsonb_typeof(donnees -> 'description_courte') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'description_courte')) > 0
    )
  );

alter table public.annonces add constraint annonces_film_p4_check
  check (
    format <> 'film'
    or (
      donnees is not null
      and pg_catalog.jsonb_typeof(donnees -> 'realisateur') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'realisateur')) > 0
      and pg_catalog.jsonb_typeof(donnees -> 'date_sortie') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date_sortie')) > 0
      and pg_catalog.btrim(donnees ->> 'date_sortie') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and pg_catalog.jsonb_typeof(donnees -> 'lieu_projection') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'lieu_projection')) > 0
    )
  );

alter table public.annonces add constraint annonces_exposition_p4_check
  check (
    format <> 'exposition'
    or (
      donnees is not null
      and pg_catalog.jsonb_typeof(donnees -> 'lieu') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'lieu')) > 0
      and pg_catalog.jsonb_typeof(donnees -> 'date_debut') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date_debut')) > 0
      and pg_catalog.btrim(donnees ->> 'date_debut') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and pg_catalog.jsonb_typeof(donnees -> 'date_fin') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date_fin')) > 0
      and pg_catalog.btrim(donnees ->> 'date_fin') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      -- ISO AAAA-MM-JJ : la comparaison textuelle est aussi chronologique.
      and pg_catalog.btrim(donnees ->> 'date_fin') >= pg_catalog.btrim(donnees ->> 'date_debut')
      and pg_catalog.jsonb_typeof(donnees -> 'description') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'description')) > 0
    )
  );

-- ---------------------------------------------------------------------------
-- 6. Fermeture de l'INSERT direct et restriction des branches `cree_par` (B1/B2)
-- ---------------------------------------------------------------------------

drop policy if exists annonces_insert_acteur on public.annonces;

drop policy if exists annonces_select_acteur on public.annonces;
create policy annonces_select_acteur on public.annonces
  for select to authenticated
  using (
    exists (
      select 1
        from public.acteurs_culturels a
        join public.users u on u.id = a.user_id
       where a.id = annonces.acteur_id and u.id = auth.uid()
    )
    or public.cultura_is_editor()
  );

drop policy if exists annonces_update_acteur on public.annonces;
create policy annonces_update_acteur on public.annonces
  for update to authenticated
  using (
    public.cultura_is_editor()
    or exists (
      select 1
        from public.acteurs_culturels a
        join public.users u on u.id = a.user_id
       where a.id = annonces.acteur_id and u.id = auth.uid()
    )
  )
  with check (
    public.cultura_is_editor()
    or exists (
      select 1
        from public.acteurs_culturels a
        join public.users u on u.id = a.user_id
       where a.id = annonces.acteur_id and u.id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- 7. Protection des champs dérivés et horodatage (B2, T5)
-- ---------------------------------------------------------------------------
-- `updated_at` est exclu de la liste protégée : le trigger le rafraîchit.
-- Le drapeau local `cultura.annonce_moderation` est le seul point d'extension
-- pour la RPC de modération P5.1, qui devra en outre exiger cultura_is_admin().
-- Aucune fonction P4.2 ne pose ce drapeau.

create or replace function public.cultura_protect_annonce_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_moderation text := pg_catalog.current_setting('cultura.annonce_moderation', true);
begin
  new.updated_at := pg_catalog.now();

  if new.statut is distinct from old.statut
     or new.origine is distinct from old.origine
     or new.acteur_id is distinct from old.acteur_id
     or new.slug is distinct from old.slug
     or new.published_at is distinct from old.published_at
     or new.id is distinct from old.id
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

drop trigger if exists trg_annonces_protect_fields on public.annonces;
create trigger trg_annonces_protect_fields
  before update on public.annonces
  for each row execute function public.cultura_protect_annonce_fields();

-- ---------------------------------------------------------------------------
-- 8. Limitation de débit côté base (B6)
-- ---------------------------------------------------------------------------
-- Deux policies de refus existent sur `auth_rate_limits` pour anon et
-- authenticated (20261127130001_auth_hardening.sql:53-59) : la fonction reste
-- propriétaire du rôle de migration (SECURITY DEFINER), comme
-- `cultura_auth_rate_limit`.

create or replace function public.cultura_annonce_rate_limit(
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
  -- md5 (et non hashtext) : clé opaque calculable côté serveur pour la purge P3.4.
  v_key := 'annonce:' || pg_catalog.md5(p_uid::text);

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

revoke all on function public.cultura_annonce_rate_limit (uuid)
  from public, anon, authenticated;
grant execute on function public.cultura_annonce_rate_limit (uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Création atomique de l'annonce (B5)
-- ---------------------------------------------------------------------------
-- Aucun paramètre dérivé côté serveur n'est accepté : ni acteur_id, ni statut,
-- ni origine, ni slug, ni published_at, ni created_at, ni id, ni rôle.

create or replace function public.create_annonce(
  p_format text,
  p_langue text,
  p_titre text,
  p_contenu text,
  p_donnees jsonb,
  p_categorie_id uuid default null,
  p_youtube_url text default null,
  p_spotify_url text default null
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

  if p_format is null or p_langue is null or p_titre is null or p_donnees is null then
    raise exception 'Champs obligatoires manquants' using errcode = '23514';
  end if;
  if p_format not in (
    'actualite', 'sortie_musicale', 'video', 'film', 'exposition', 'annonce_officielle'
  ) then
    raise exception 'Format non autorisé' using errcode = '23514';
  end if;
  if p_langue not in ('pt', 'fr', 'en') then
    raise exception 'Langue non autorisée' using errcode = '23514';
  end if;
  if pg_catalog.length(pg_catalog.btrim(p_titre)) < 1
     or pg_catalog.length(pg_catalog.btrim(p_titre)) > 200 then
    raise exception 'Titre invalide' using errcode = '23514';
  end if;
  if pg_catalog.length(p_contenu) > 5000 then
    raise exception 'Contenu trop long' using errcode = '23514';
  end if;
  if pg_catalog.jsonb_typeof(p_donnees) <> 'object'
     or pg_catalog.octet_length(p_donnees::text) > 4096 then
    raise exception 'Données du format invalides' using errcode = '23514';
  end if;
  if p_youtube_url is not null
     and (
       pg_catalog.length(p_youtube_url) > 500
       or not (
         p_youtube_url ~* '^https://(www\.|m\.)?youtube\.com/[^\s]*$'
         or p_youtube_url ~* '^https://youtu\.be/[^\s]*$'
       )
     ) then
    raise exception 'Adresse YouTube non autorisée' using errcode = '23514';
  end if;
  if p_spotify_url is not null
     and (
       pg_catalog.length(p_spotify_url) > 500
       or not (p_spotify_url ~* '^https://open\.spotify\.com/[^\s]*$')
     ) then
    raise exception 'Adresse Spotify non autorisée' using errcode = '23514';
  end if;

  if not public.cultura_annonce_rate_limit(v_uid) then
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
    v_slug := 'annonce';
  end if;
  v_slug := v_slug || '-'
         || pg_catalog.substr(
              pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''),
              1,
              10
            );

  insert into public.annonces (
    id, acteur_id, titre, contenu, youtube_url, spotify_url, langue,
    donnees, categorie_id, format, slug, origine, source_url, statut,
    published_at, created_at, updated_at
  ) values (
    pg_catalog.gen_random_uuid(),
    v_acteur_id,
    pg_catalog.btrim(p_titre),
    p_contenu,
    pg_catalog.btrim(p_youtube_url),
    pg_catalog.btrim(p_spotify_url),
    p_langue,
    p_donnees,
    p_categorie_id,
    p_format,
    v_slug,
    'acteur',
    null,
    'en_attente',
    null,
    pg_catalog.now(),
    pg_catalog.now()
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_annonce(
  text, text, text, text, jsonb, uuid, text, text
) from public, anon, authenticated;
grant execute on function public.create_annonce(
  text, text, text, text, jsonb, uuid, text, text
) to authenticated;
