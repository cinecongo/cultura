-- Cultura — P4.1 : profil acteur culturel (ADR-009 acceptée le 2026-11-28)
-- Dépend de : 20261127120000 (schéma), 20261127120001 (RLS),
--             20261127130001 (durcissement helpers), 20261127150000 (suppression de compte).
--
-- Règle : toute règle qui doit être vraie est portée par la base (ADR-004).
-- Aucun rôle, user_id, statut_fiche ou badge vérifié n'est accepté du client.

-- ---------------------------------------------------------------------------
-- 0. Normalisation des textes (schéma dédié des extensions Supabase)
-- ---------------------------------------------------------------------------

create schema if not exists extensions;
create extension if not exists unaccent with schema extensions;

-- `extensions.unaccent(text)` est STABLE (unaccent--1.1.sql, PostgreSQL 17) :
-- PostgreSQL refuse une fonction STABLE dans une expression d'index. Le
-- dictionnaire `unaccent` est figé par l'extension, d'où ce wrapper IMMUTABLE.
create or replace function extensions.unaccent_norm(p_value text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select extensions.unaccent(p_value);
$$;

revoke all on function extensions.unaccent_norm(text) from public;

-- ---------------------------------------------------------------------------
-- 1. Unicité du propriétaire et badge vérifié (ADR-009 art. 1 et 3)
-- ---------------------------------------------------------------------------

create unique index if not exists uq_acteurs_culturels_user_id
  on public.acteurs_culturels (user_id);

do $$
begin
  if not exists (
    select 1
      from pg_catalog.pg_constraint
     where conname = 'acteurs_verified_revendiquee_check'
       and conrelid = 'public.acteurs_culturels'::pg_catalog.regclass
  ) then
    alter table public.acteurs_culturels
      add constraint acteurs_verified_revendiquee_check
      check (statut_fiche <> 'geree_par_equipe' or verified is not true);
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. Détachement des cinq fiches fictives du seed (ADR-009 art. 2, correctif R1)
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- 3. Listes administratives de référence (M6, ADR-009 art. 10)
-- ---------------------------------------------------------------------------

create table if not exists public.villes (
  nom text primary key
);

create table if not exists public.communes (
  nom text primary key
);

alter table public.villes enable row level security;
alter table public.communes enable row level security;

drop policy if exists villes_select_public on public.villes;
create policy villes_select_public on public.villes
  for select to anon, authenticated using (true);

drop policy if exists villes_insert_admin on public.villes;
create policy villes_insert_admin on public.villes
  for insert to authenticated with check (public.cultura_is_admin());

drop policy if exists villes_update_admin on public.villes;
create policy villes_update_admin on public.villes
  for update to authenticated
  using (public.cultura_is_admin()) with check (public.cultura_is_admin());

drop policy if exists villes_delete_admin on public.villes;
create policy villes_delete_admin on public.villes
  for delete to authenticated using (public.cultura_is_admin());

drop policy if exists communes_select_public on public.communes;
create policy communes_select_public on public.communes
  for select to anon, authenticated using (true);

drop policy if exists communes_insert_admin on public.communes;
create policy communes_insert_admin on public.communes
  for insert to authenticated with check (public.cultura_is_admin());

drop policy if exists communes_update_admin on public.communes;
create policy communes_update_admin on public.communes
  for update to authenticated
  using (public.cultura_is_admin()) with check (public.cultura_is_admin());

drop policy if exists communes_delete_admin on public.communes;
create policy communes_delete_admin on public.communes
  for delete to authenticated using (public.cultura_is_admin());

create unique index if not exists uq_villes_norm
  on public.villes (extensions.unaccent_norm(lower(pg_catalog.btrim(nom))));

create unique index if not exists uq_communes_norm
  on public.communes (extensions.unaccent_norm(lower(pg_catalog.btrim(nom))));

-- Union cahier §7.3 + supabase/seed.sql, confirmée par l'utilisateur le 2026-11-28.
insert into public.villes (nom) values
  ('Luanda'), ('Benguela'), ('Huambo'), ('Cabinda'), ('Lubango'), ('Lobito'), ('Namibe')
on conflict (nom) do nothing;

insert into public.communes (nom) values
  ('Cazenga'), ('Viana'), ('Talatona'), ('Cacuaco'), ('Kilamba'),
  ('Luanda Sul'), ('Luanda Norte'), ('Huambo'), ('Benguela'), ('Lobito'), ('Namibe')
on conflict (nom) do nothing;

-- ---------------------------------------------------------------------------
-- 4. Propriétaire de la RPC : dérogation technique documentée (ADR-009 art. 7)
-- ---------------------------------------------------------------------------

create or replace function public.cultura_actor_rpc_owner()
returns pg_catalog.name
language sql
stable
set search_path = ''
as $$
  select pg_catalog.pg_get_userbyid(p.proowner)
    from pg_catalog.pg_proc p
   where p.oid = pg_catalog.to_regprocedure(
     'public.create_actor_profile(text,text,text,text,text,text,text,text,text,jsonb)'
   );
$$;

-- ---------------------------------------------------------------------------
-- 5. Protection de users.role (ADR-009 art. 7, ADR-003 §2)
-- ---------------------------------------------------------------------------

create or replace function public.cultura_protect_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    if not (
      current_user = 'service_role'
      or current_user = public.cultura_actor_rpc_owner()
      or public.cultura_is_admin()
    ) then
      raise exception 'Role non modifiable par ce compte'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_users_protect_role on public.users;
create trigger trg_users_protect_role
  before update on public.users
  for each row execute function public.cultura_protect_role();

-- ---------------------------------------------------------------------------
-- 6. Protection des champs privilégiés de la fiche (ADR-009 art. 6)
-- ---------------------------------------------------------------------------

create or replace function public.cultura_protect_actor_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_admin boolean := public.cultura_is_admin();
  v_editor boolean := public.cultura_is_editor();
begin
  -- La dérogation au propriétaire de la RPC est limitée aux champs
  -- `verified*` (besoin P3.4) : la RPC ne modifie ni user_id ni statut_fiche.
  if new.user_id is distinct from old.user_id
     or new.statut_fiche is distinct from old.statut_fiche then
    if not (v_admin or current_user = 'service_role') then
      raise exception 'Propriétaire et statut de fiche non modifiables'
        using errcode = '42501';
    end if;
  end if;

  if new.verified is distinct from old.verified
     or new.verified_at is distinct from old.verified_at
     or new.verified_by is distinct from old.verified_by then
    if not (
      v_admin
      or current_user = 'service_role'
      or current_user = public.cultura_actor_rpc_owner()
    ) then
      raise exception 'Badge vérifié réservé à l''équipe Cultura'
        using errcode = '42501';
    end if;
  end if;

  if new.cree_par is distinct from old.cree_par
     or new.source_url is distinct from old.source_url then
    if not (
      v_admin
      or (
        v_editor
        and new.source_url is distinct from old.source_url
        and new.cree_par is not distinct from old.cree_par
      )
    ) then
      raise exception 'Origine de la fiche non modifiable par ce compte'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_acteurs_protect_fields on public.acteurs_culturels;
create trigger trg_acteurs_protect_fields
  before update on public.acteurs_culturels
  for each row execute function public.cultura_protect_actor_fields();

-- ---------------------------------------------------------------------------
-- 7. Badge vérifié interdit sur une fiche gérée par l'équipe (ADR-003 §5)
-- ---------------------------------------------------------------------------

create or replace function public.cultura_check_actor_verified()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.statut_fiche = 'geree_par_equipe' and new.verified is true then
    raise exception 'Une fiche gérée par l''équipe Cultura ne peut pas être vérifiée'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_acteurs_check_verified on public.acteurs_culturels;
create trigger trg_acteurs_check_verified
  before insert or update on public.acteurs_culturels
  for each row execute function public.cultura_check_actor_verified();

-- ---------------------------------------------------------------------------
-- 8. Canonicalisation ville / commune (ADR-009 art. 10)
-- ---------------------------------------------------------------------------

create or replace function public.cultura_normalize_actor_geo()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ville text;
  v_commune text;
begin
  -- La canonisation ne porte que sur les colonnes géographiques : une mise à
  -- jour de `verified*` (P3.4) sur une fiche historique sans ville reste possible.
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
   where extensions.unaccent(lower(pg_catalog.btrim(v.nom))) =
         extensions.unaccent(lower(pg_catalog.btrim(new.ville)));
  if v_ville is null then
    raise exception 'Ville absente de la liste' using errcode = '23514';
  end if;
  new.ville := v_ville;

  if new.commune is not null then
    if pg_catalog.btrim(new.commune) = '' then
      raise exception 'Commune vide' using errcode = '23514';
    end if;
    select c.nom into v_commune
      from public.communes c
     where extensions.unaccent(lower(pg_catalog.btrim(c.nom))) =
           extensions.unaccent(lower(pg_catalog.btrim(new.commune)));
    if v_commune is null then
      raise exception 'Commune absente de la liste' using errcode = '23514';
    end if;
    new.commune := v_commune;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_acteurs_normalize_geo on public.acteurs_culturels;
create trigger trg_acteurs_normalize_geo
  before insert or update of ville, commune on public.acteurs_culturels
  for each row execute function public.cultura_normalize_actor_geo();

-- ---------------------------------------------------------------------------
-- 9. Helper cultura_is_acteur corrigé (ADR-009 art. 9)
-- ---------------------------------------------------------------------------

create or replace function public.cultura_is_acteur (uid uuid default auth.uid ())
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.acteurs_culturels a
     where a.user_id = uid
       and a.statut_fiche = 'revendiquee'
  );
$$;

revoke all on function public.cultura_is_acteur (uuid) from public, anon, authenticated;
grant execute on function public.cultura_is_acteur (uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Création atomique du profil acteur (ADR-009 art. 4)
-- ---------------------------------------------------------------------------

create or replace function public.create_actor_profile(
  p_nom text,
  p_type text,
  p_ville text,
  p_commune text default null,
  p_bio text default null,
  p_genre text default null,
  p_photo text default null,
  p_telephone text default null,
  p_email_contact text default null,
  p_liens jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Session requise' using errcode = '42501';
  end if;
  if not exists (select 1 from public.users where id = v_uid) then
    raise exception 'Compte inconnu' using errcode = '42501';
  end if;

  -- Dernière barrière SQL : la validation zod ne protège que la cible web.
  if p_nom is null or p_type is null or p_ville is null then
    raise exception 'Champs obligatoires manquants' using errcode = '23514';
  end if;
  if pg_catalog.length(pg_catalog.btrim(p_nom)) < 2
     or pg_catalog.length(pg_catalog.btrim(p_nom)) > 80 then
    raise exception 'Nom de fiche invalide' using errcode = '23514';
  end if;
  if p_type not in ('artiste', 'promoteur', 'salle', 'festival', 'organisation') then
    raise exception 'Type de fiche invalide' using errcode = '23514';
  end if;
  -- `coalesce` est une construction SQL (pas une fonction de pg_catalog).
  if coalesce(pg_catalog.length(p_bio), 0) > 2000
     or coalesce(pg_catalog.length(p_genre), 0) > 120
     or coalesce(pg_catalog.length(p_photo), 0) > 500
     or coalesce(pg_catalog.length(p_telephone), 0) > 40
     or coalesce(pg_catalog.length(p_email_contact), 0) > 254 then
    raise exception 'Champ facultatif trop long' using errcode = '23514';
  end if;
  if p_liens is not null
     and (
       pg_catalog.jsonb_typeof(p_liens) <> 'array'
       or pg_catalog.jsonb_array_length(p_liens) > 5
     ) then
    raise exception 'Liste de liens invalide' using errcode = '23514';
  end if;

  -- Les deux appels concurrents passent la vérification initiale : on les
  -- sérialise par compte, puis on verrouille la ligne users.role.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_uid::text));
  select role into v_role from public.users where id = v_uid for update;

  if exists (select 1 from public.acteurs_culturels where user_id = v_uid) then
    raise exception 'Une fiche est déjà liée à ce compte' using errcode = '23505';
  end if;

  insert into public.acteurs_culturels (
    id, user_id, statut_fiche, cree_par, source_url,
    nom, type, bio, ville, commune, photo, telephone, email_contact, genre, liens,
    verified, verified_at, verified_by
  ) values (
    pg_catalog.gen_random_uuid(), v_uid, 'revendiquee', null, null,
    pg_catalog.btrim(p_nom), p_type, p_bio, p_ville, p_commune,
    p_photo, p_telephone, p_email_contact, p_genre, p_liens,
    false, null, null
  )
  returning id into v_id;

  if v_role = 'membre' then
    update public.users set role = 'acteur' where id = v_uid and role = 'membre';
  end if;

  return v_id;
end;
$$;

revoke all on function public.create_actor_profile(
  text, text, text, text, text, text, text, text, text, jsonb
) from public, anon, authenticated;
grant execute on function public.create_actor_profile(
  text, text, text, text, text, text, text, text, text, jsonb
) to authenticated;

-- ---------------------------------------------------------------------------
-- 11. Policies de lecture publique, d'insertion équipe et de modification propriétaire
-- ---------------------------------------------------------------------------

drop policy if exists acteurs_select_public on public.acteurs_culturels;
create policy acteurs_select_public on public.acteurs_culturels
  for select to anon, authenticated using (true);

drop policy if exists acteurs_insert_staff on public.acteurs_culturels;
create policy acteurs_insert_staff on public.acteurs_culturels
  for insert to authenticated
  with check (
    public.cultura_is_editor()
    and statut_fiche = 'geree_par_equipe'
    and user_id is null
    and verified is not true
    and source_url is not null
    and length(pg_catalog.btrim(source_url)) > 0
  );

drop policy if exists acteurs_update_owner on public.acteurs_culturels;
create policy acteurs_update_owner on public.acteurs_culturels
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
