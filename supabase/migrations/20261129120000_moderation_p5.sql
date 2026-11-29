-- Cultura — P5.1 : file de modération (ADR-014 acceptée le 2026-11-29).
--
-- Périmètre fermé : annonces et événements en attente, validation ou refus
-- avec motif au refus seulement, trace dans `moderation_log`. Aucun badge
-- vérifié (P5.2), signalement (P5.3), email (P5.5) ni back-office (P5.6).
--
-- Le rôle est relu en base par `cultura_is_admin`, jamais déduit du JWT,
-- d'un cookie ou de métadonnées. Décision et journal sont atomiques.

-- ---------------------------------------------------------------------------
-- 1. Décision atomique
-- ---------------------------------------------------------------------------
-- `coalesce` sur chaque paramètre textuel : en SQL, `NULL not in (...)` vaut
-- NULL et laisserait passer la dernière barrière (leçon P4.2, ADR-010 §4).
-- Les drapeaux transactionnels sont posés puis **effacés** juste après
-- l'UPDATE : `set_config(..., true)` est local à la transaction, pas à la
-- fonction ; une transaction englobante ne doit pas hériter de l'exception.

create or replace function public.moderate_content(
  p_content_type text,
  p_content_id uuid,
  p_action text,
  p_motif text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_flag text;
  v_statut text;
begin
  if v_uid is null or not public.cultura_is_admin(v_uid) then
    raise exception 'Décision de modération réservée à l''administrateur'
      using errcode = '42501';
  end if;

  if coalesce(p_content_type, '') not in ('annonce', 'event') then
    raise exception 'Type de contenu non autorisé' using errcode = '23514';
  end if;
  if coalesce(p_action, '') not in ('valide', 'rejete') then
    raise exception 'Action non autorisée' using errcode = '23514';
  end if;
  if p_content_id is null then
    raise exception 'Identifiant requis' using errcode = '23514';
  end if;

  if p_action = 'rejete' then
    if pg_catalog.length(pg_catalog.btrim(coalesce(p_motif, ''))) < 1
       or pg_catalog.length(pg_catalog.btrim(coalesce(p_motif, ''))) > 1000 then
      raise exception 'Motif de refus requis' using errcode = '23514';
    end if;
  elsif coalesce(pg_catalog.btrim(p_motif), '') <> '' then
    raise exception 'Motif interdit à la validation' using errcode = '23514';
  end if;

  v_flag := case p_content_type
    when 'annonce' then 'cultura.annonce_moderation'
    else 'cultura.event_moderation'
  end;
  perform pg_catalog.set_config(v_flag, '1', true);

  if p_content_type = 'annonce' then
    select statut into v_statut
      from public.annonces
     where id = p_content_id
       for update;
    if coalesce(v_statut, '') <> 'en_attente' then
      raise exception 'Contenu déjà traité' using errcode = '23514';
    end if;
    if p_action = 'valide' then
      update public.annonces
         set statut = 'valide', published_at = pg_catalog.now()
       where id = p_content_id;
    else
      update public.annonces
         set statut = 'rejete', published_at = null
       where id = p_content_id;
    end if;
  else
    select statut into v_statut
      from public.events
     where id = p_content_id
       for update;
    if coalesce(v_statut, '') <> 'en_attente' then
      raise exception 'Contenu déjà traité' using errcode = '23514';
    end if;
    update public.events
       set statut = p_action
     where id = p_content_id;
  end if;

  perform pg_catalog.set_config(v_flag, '', true);

  insert into public.moderation_log (
    id, admin_id, content_type, content_id, action, raison
  ) values (
    pg_catalog.gen_random_uuid(),
    v_uid,
    p_content_type,
    p_content_id,
    p_action,
    case when p_action = 'rejete' then pg_catalog.btrim(p_motif) else null end
  );

  return p_content_id;
end;
$$;

revoke all on function public.moderate_content(text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.moderate_content(text, uuid, text, text)
  to authenticated;

-- `service_role` reste un outil de confiance (BYPASSRLS, ADR-004 §2) : aucun
-- chemin applicatif ne l'utilise pour décider. Retrait d'un éventuel grant
-- direct afin que la RPC ne soit pas appelable en dehors d'une session admin.
do $$
begin
  if pg_catalog.has_function_privilege('service_role', 'public.moderate_content(text, uuid, text, text)', 'EXECUTE') then
    revoke all on function public.moderate_content(text, uuid, text, text) from service_role;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Journal réellement insertion seule (réserve R2, ADR-003 §6)
-- ---------------------------------------------------------------------------
-- Aucune exception de rôle : la correction d'une ligne passe par une migration
-- de break-glass auditée qui supprime et recrée le trigger, jamais par un rôle
-- applicatif. `TRUNCATE` ne déclenche pas de trigger sur les lignes : REVOKE
-- explicite en complément.

create or replace function public.cultura_moderation_log_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Journal de modération immuable' using errcode = '42501';
end;
$$;

drop trigger if exists moderation_log_immutable on public.moderation_log;
create trigger moderation_log_immutable
  before update or delete on public.moderation_log
  for each row execute function public.cultura_moderation_log_immutable();

revoke update, delete, truncate on public.moderation_log
  from public, anon, authenticated;
