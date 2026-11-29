-- Cultura — P5.2 : vérification des acteurs et badge (ADR-015 acceptée le 2026-11-29).
--
-- Périmètre fermé : seul l'administrateur pose ou retire `verified`, sur une
-- fiche revendiquée liée à un compte. Aucune policy UPDATE admin, aucun GUC,
-- aucun email (P5.5), aucune page publique (P6.4) ni changement de rôle.
--
-- Le rôle est relu en base par `cultura_is_admin(v_uid)`, jamais déduit du JWT,
-- d'un cookie ou de métadonnées. L'UID vient de `auth.uid()` et n'est jamais un
-- paramètre client. Décision et journal sont atomiques.

-- ---------------------------------------------------------------------------
-- 1. Extension de la contrainte d'action du journal
-- ---------------------------------------------------------------------------
-- La contrainte inline de l'initialisation porte le nom automatique
-- `moderation_log_action_check`. On la résout par introspection plutôt que de
-- deviner un nom : un `DROP IF EXISTS` sur un nom erroné réussirait en silence
-- et laisserait la contrainte restrictive en place (revue `architect`, 2026-11-29).
-- Les quatre valeurs historiques sont conservées ; le trigger d'immutabilité et
-- les REVOKE de P5.1 ne sont pas modifiés.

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
    'alter table public.moderation_log drop constraint %I, add constraint moderation_log_action_check check (action in (''valide'', ''rejete'', ''cree_editorial'', ''modifie_editorial'', ''verifie'', ''revoque''))',
    v_constraint
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Décision atomique de vérification
-- ---------------------------------------------------------------------------
-- Le `SECURITY DEFINER` hérite de la dérogation `proowner` des triggers
-- `verified*` et `trg_users_protect_role` : la garde admin ci-dessous est la
-- seule barrière réelle et doit rester la première instruction du `BEGIN`.
-- La RPC ne met jamais à jour `users.role`, `user_id` ni `statut_fiche`.

create or replace function public.set_actor_verified(
  p_actor_id uuid,
  p_verified boolean,
  p_motif text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_motif text := pg_catalog.btrim(p_motif);
  v_statut_fiche text;
  v_owner uuid;
  v_verified boolean;
begin
  if v_uid is null or not public.cultura_is_admin(v_uid) then
    raise exception 'Vérification réservée à l''administrateur'
      using errcode = '42501';
  end if;

  if p_actor_id is null or p_verified is null then
    raise exception 'Fiche et décision requises' using errcode = '23514';
  end if;

  if p_verified then
    if coalesce(v_motif, '') <> '' then
      raise exception 'Motif interdit à la vérification' using errcode = '23514';
    end if;
  else
    if pg_catalog.length(coalesce(v_motif, '')) < 1
       or pg_catalog.length(v_motif) > 1000 then
      raise exception 'Motif de retrait requis' using errcode = '23514';
    end if;
  end if;

  select statut_fiche, user_id, verified
    into v_statut_fiche, v_owner, v_verified
    from public.acteurs_culturels
   where id = p_actor_id
     for update;

  if v_statut_fiche is null then
    raise exception 'Fiche introuvable' using errcode = '23514';
  end if;
  if v_statut_fiche <> 'revendiquee' or v_owner is null then
    raise exception 'Fiche non éligible au badge' using errcode = '23514';
  end if;
  if coalesce(v_verified, false) = p_verified then
    raise exception 'État de vérification déjà appliqué' using errcode = '23514';
  end if;

  if p_verified then
    update public.acteurs_culturels
       set verified = true,
           verified_at = pg_catalog.now(),
           verified_by = v_uid
     where id = p_actor_id;
  else
    update public.acteurs_culturels
       set verified = false,
           verified_at = null,
           verified_by = null
     where id = p_actor_id;
  end if;

  insert into public.moderation_log (
    id, admin_id, content_type, content_id, action, raison
  ) values (
    pg_catalog.gen_random_uuid(),
    v_uid,
    'acteur',
    p_actor_id,
    case when p_verified then 'verifie' else 'revoque' end,
    case when p_verified then null else v_motif end
  );

  return p_actor_id;
end;
$$;

revoke all on function public.set_actor_verified(uuid, boolean, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_actor_verified(uuid, boolean, text)
  to authenticated;
