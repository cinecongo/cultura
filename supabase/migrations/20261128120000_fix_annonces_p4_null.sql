-- Cultura — P4.2 (correctif) : logique à trois valeurs des contraintes CHECK
-- et du trigger de protection.
--
-- La suite RLS jouée après le push de 20261128110000 a révélé deux défauts
-- réels, tous deux dus à la logique à trois valeurs de SQL :
--
-- 1. `jsonb_typeof(donnees -> 'cle')` vaut SQL NULL quand la clé est absente.
--    `NULL = 'string'` vaut NULL, et un CHECK accepte NULL : une annonce `film`
--    sans `date_sortie` était donc acceptée. La dernière barrière n'était pas
--    effective. On normalise le type avec `coalesce(..., '')`.
-- 2. `current_setting('cultura.annonce_moderation', true)` vaut SQL NULL quand
--    le drapeau n'est pas posé (cas normal en P4.2). `NULL = '1'` vaut NULL,
--    donc `if not (... )` vaut NULL et la protection UPDATE n'était jamais
--    déclenchée. On normalise avec `coalesce(..., '')`.
--
-- Ce fichier est une migration additive : 20261128110000 est déjà appliquée
-- et n'est pas modifiée. Périmètre inchangé, aucune nouvelle fonctionnalité.

-- ---------------------------------------------------------------------------
-- 1. Contraintes par format : clé absente ⇒ type normalisé en chaîne vide.
-- ---------------------------------------------------------------------------

alter table public.annonces drop constraint if exists annonces_actualite_p4_check;
alter table public.annonces add constraint annonces_actualite_p4_check
  check (
    format <> 'actualite'
    or (
      contenu is not null and pg_catalog.length(pg_catalog.btrim(contenu)) > 0
      and categorie_id is not null
      and donnees is not null
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'date'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date')) > 0
      and pg_catalog.btrim(donnees ->> 'date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    )
  );

alter table public.annonces drop constraint if exists annonces_annonce_officielle_p4_check;
alter table public.annonces add constraint annonces_annonce_officielle_p4_check
  check (
    format <> 'annonce_officielle'
    or (
      contenu is not null and pg_catalog.length(pg_catalog.btrim(contenu)) > 0
      and donnees is not null
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'date'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date')) > 0
      and pg_catalog.btrim(donnees ->> 'date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    )
  );

alter table public.annonces drop constraint if exists annonces_sortie_musicale_p4_check;
alter table public.annonces add constraint annonces_sortie_musicale_p4_check
  check (
    format <> 'sortie_musicale'
    or (
      (
        (youtube_url is not null and pg_catalog.length(pg_catalog.btrim(youtube_url)) > 0)
        or (spotify_url is not null and pg_catalog.length(pg_catalog.btrim(spotify_url)) > 0)
      )
      and donnees is not null
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'date_sortie'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date_sortie')) > 0
      and pg_catalog.btrim(donnees ->> 'date_sortie') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    )
  );

alter table public.annonces drop constraint if exists annonces_video_p4_check;
alter table public.annonces add constraint annonces_video_p4_check
  check (
    format <> 'video'
    or (
      youtube_url is not null and pg_catalog.length(pg_catalog.btrim(youtube_url)) > 0
      and donnees is not null
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'description_courte'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'description_courte')) > 0
    )
  );

alter table public.annonces drop constraint if exists annonces_film_p4_check;
alter table public.annonces add constraint annonces_film_p4_check
  check (
    format <> 'film'
    or (
      donnees is not null
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'realisateur'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'realisateur')) > 0
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'date_sortie'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date_sortie')) > 0
      and pg_catalog.btrim(donnees ->> 'date_sortie') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'lieu_projection'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'lieu_projection')) > 0
    )
  );

alter table public.annonces drop constraint if exists annonces_exposition_p4_check;
alter table public.annonces add constraint annonces_exposition_p4_check
  check (
    format <> 'exposition'
    or (
      donnees is not null
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'lieu'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'lieu')) > 0
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'date_debut'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date_debut')) > 0
      and pg_catalog.btrim(donnees ->> 'date_debut') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'date_fin'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'date_fin')) > 0
      and pg_catalog.btrim(donnees ->> 'date_fin') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      -- ISO AAAA-MM-JJ : la comparaison textuelle est aussi chronologique.
      and pg_catalog.btrim(donnees ->> 'date_fin') >= pg_catalog.btrim(donnees ->> 'date_debut')
      and coalesce(pg_catalog.jsonb_typeof(donnees -> 'description'), '') = 'string'
      and pg_catalog.length(pg_catalog.btrim(donnees ->> 'description')) > 0
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Trigger de protection : drapeau absent ⇒ chaîne vide, jamais NULL.
-- ---------------------------------------------------------------------------

create or replace function public.cultura_protect_annonce_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_moderation text := coalesce(
    pg_catalog.current_setting('cultura.annonce_moderation', true), ''
  );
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

-- Le trigger existant pointe déjà cette fonction : aucun DROP/RECREATE requis.
