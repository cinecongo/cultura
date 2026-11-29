-- Cultura — P5.3 : file de signalements (ADR-016 acceptée le 2026-11-29).
--
-- Périmètre fermé : création ouverte à tous via une RPC appelée par le serveur
-- seul (limitation de débit non contournable), traitement par l'admin, lecture
-- par l'admin sans retirer la lecture propre. Aucune page publique, email,
-- revendication, retrait, tableau de bord, back-office, changement de rôle ni
-- franchissement du Gate G5.
--
-- La clé `service_role` reste un secret serveur : aucun appel PostgREST public
-- ne peut atteindre `create_signalement`. Le rôle est relu en base par
-- `cultura_is_admin(v_uid)` pour le traitement, jamais déduit du JWT.

-- ---------------------------------------------------------------------------
-- 1. Extension de la contrainte d'action du journal
-- ---------------------------------------------------------------------------
-- Comme en ADR-015 : la contrainte est résolue par introspection, avec une
-- correspondance exacte. Un `DROP IF EXISTS` sur un nom deviné réussirait en
-- silence et laisserait la contrainte restrictive en place.

do $$
declare
  v_constraint text;
  v_count integer;
begin
  select count(*)
    into v_count
    from pg_catalog.pg_constraint c
   where c.conrelid = 'public.moderation_log'::pg_catalog.regclass
     and c.contype = 'c'
     and pg_catalog.pg_get_constraintdef(c.oid) like '%action%';

  if v_count <> 1 then
    raise exception 'Contrainte action introuvable ou ambiguë sur public.moderation_log'
      using errcode = '42704';
  end if;

  select c.conname
    into v_constraint
    from pg_catalog.pg_constraint c
   where c.conrelid = 'public.moderation_log'::pg_catalog.regclass
     and c.contype = 'c'
     and pg_catalog.pg_get_constraintdef(c.oid) like '%action%';

  execute pg_catalog.format(
    'alter table public.moderation_log drop constraint %I, add constraint moderation_log_action_check check (action in (''valide'', ''rejete'', ''cree_editorial'', ''modifie_editorial'', ''verifie'', ''revoque'', ''traite_signalement''))',
    v_constraint
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Création d'un signalement (serveur uniquement)
-- ---------------------------------------------------------------------------
-- `p_user_id` est injecté par la route depuis `currentProfile()?.id`, jamais lu
-- dans le corps JSON. Sous `service_role`, `auth.uid()` est nul : aucune garde
-- d'égalité n'est applicable ici (second avis `architect`, 2026-11-29). La clé
-- secrète et l'ACL sont la barrière ; l'existence du signalleur est vérifiée en
-- base pour refuser un UID forgé par un appel serveur accidentel.

create or replace function public.create_signalement(
  p_annonce_id uuid,
  p_event_id uuid,
  p_motif text,
  p_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_motif text := pg_catalog.btrim(p_motif);
  v_id uuid := pg_catalog.gen_random_uuid();
  v_statut text;
begin
  if pg_catalog.num_nonnulls(p_annonce_id, p_event_id) <> 1 then
    raise exception 'Une cible unique est requise' using errcode = '23514';
  end if;

  if coalesce(pg_catalog.length(v_motif), 0) < 1
     or pg_catalog.length(v_motif) > 1000 then
    raise exception 'Motif de signalement requis (1 à 1000 caractères)'
      using errcode = '23514';
  end if;

  if p_user_id is not null
     and not exists (select 1 from public.users u where u.id = p_user_id) then
    raise exception 'Signalneur inconnu' using errcode = '23514';
  end if;

  if p_annonce_id is not null then
    select statut into v_statut
      from public.annonces
     where id = p_annonce_id;
  else
    select statut into v_statut
      from public.events
     where id = p_event_id;
  end if;

  if coalesce(v_statut, '') <> 'valide' then
    raise exception 'Contenu non signalable' using errcode = '23514';
  end if;

  insert into public.signalements (id, annonce_id, event_id, user_id, motif, statut)
  values (v_id, p_annonce_id, p_event_id, p_user_id, v_motif, 'ouvert');

  return v_id;
end;
$$;

revoke all on function public.create_signalement(uuid, uuid, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.create_signalement(uuid, uuid, text, uuid)
  to service_role;

-- ---------------------------------------------------------------------------
-- 3. Traitement administratif (décision et journal atomiques)
-- ---------------------------------------------------------------------------
-- Aucune policy UPDATE ne peut être limitée aux colonnes : le traitement passe
-- par cette RPC et l'écriture directe est retirée aux rôles applicatifs.
-- Le motif du signalement n'est jamais réécrit, seul `statut` change.

create or replace function public.traiter_signalement(
  p_signalement_id uuid,
  p_motif text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_motif text := pg_catalog.btrim(p_motif);
  v_statut text;
  v_annonce_id uuid;
  v_event_id uuid;
begin
  if v_uid is null or not public.cultura_is_admin(v_uid) then
    raise exception 'Traitement réservé à l''administrateur'
      using errcode = '42501';
  end if;

  if p_signalement_id is null then
    raise exception 'Signalement requis' using errcode = '23514';
  end if;

  if coalesce(pg_catalog.length(v_motif), 0) < 1
     or pg_catalog.length(v_motif) > 1000 then
    raise exception 'Motif de traitement requis (1 à 1000 caractères)'
      using errcode = '23514';
  end if;

  select statut, annonce_id, event_id
    into v_statut, v_annonce_id, v_event_id
    from public.signalements
   where id = p_signalement_id
     for update;

  if coalesce(v_statut, '') = '' then
    raise exception 'Signalement introuvable' using errcode = '23514';
  end if;
  if v_statut <> 'ouvert' then
    raise exception 'Signalement déjà traité' using errcode = '23514';
  end if;

  update public.signalements
     set statut = 'traitee'
   where id = p_signalement_id;

  insert into public.moderation_log (
    id, admin_id, content_type, content_id, action, raison
  ) values (
    pg_catalog.gen_random_uuid(),
    v_uid,
    case when v_annonce_id is not null then 'annonce' else 'event' end,
    coalesce(v_annonce_id, v_event_id),
    'traite_signalement',
    v_motif
  );

  return p_signalement_id;
end;
$$;

revoke all on function public.traiter_signalement(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.traiter_signalement(uuid, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Lecture équipe et verrouillage des écritures table
-- ---------------------------------------------------------------------------
-- `signalements_select_own` est conservé par arbitrage humain. Aucune policy
-- SELECT n'est ajoutée au journal : la trace reste write-only.

drop policy if exists "signalements_insert" on public.signalements;
drop policy if exists "signalements_update_admin" on public.signalements;

drop policy if exists "signalements_select_admin" on public.signalements;

create policy "signalements_select_admin" on public.signalements
  for select to authenticated
  using (public.cultura_is_admin());

revoke insert, update on public.signalements
  from public, anon, authenticated, service_role;

-- ROLLBACK DOCUMENTÉ (manuel, validation humaine requise, hors flux normal) :
-- begin;
-- drop function if exists public.traiter_signalement(uuid, text);
-- drop function if exists public.create_signalement(uuid, uuid, text, uuid);
-- drop policy if exists "signalements_select_admin" on public.signalements;
-- create policy "signalements_insert" on public.signalements
--   for insert to authenticated with check (motif is not null);
-- create policy "signalements_update_admin" on public.signalements
--   for update to authenticated
--   using (public.cultura_is_admin()) with check (public.cultura_is_admin());
-- grant insert, update on public.signalements to anon, authenticated; -- selon l'état historique attendu
-- -- Restaurer moderation_log_action_check aux 6 valeurs pré-P5.3 via introspection pg_constraint.
-- rollback; -- valider d'abord en transaction ; appliquer seulement par migration de correction auditée.
