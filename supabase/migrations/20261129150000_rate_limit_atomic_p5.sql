-- Cultura — D1 : compteur de limitation de débit atomique (ADR-017).
--
-- Remplace UNIQUEMENT la définition de public.cultura_auth_rate_limit.
-- Aucune donnée, policy, contrainte, index ou grant de table n'est modifié.
-- Les deux policies de refus existantes (auth_rate_limits_deny_anon et
-- auth_rate_limits_deny_authenticated) restent en place ; l'accès continue de
-- passer par cette fonction SECURITY DEFINER exécutable par `service_role` seul.
--
-- Retour arrière : rejouer la définition précédente de la RPC depuis
-- supabase/migrations/20261127130000_auth_rate_limit.sql:23-75 (Git) avec ses
-- REVOKE/GRANT, sans restauration de données. ADR-017 référence cette migration.

create or replace function public.cultura_auth_rate_limit(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed boolean := false;
  v_now timestamptz := now();
begin
  if p_key is null or length(p_key) = 0 or length(p_key) > 200 then
    return false;
  end if;
  if p_max is null or p_max < 1 or p_max > 1000 then
    return false;
  end if;
  if p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    return false;
  end if;

  -- Une seule instruction d'écriture : la clé est verrouillée par le conflit.
  -- La clause WHERE distingue le rejet (fenêtre active et hits >= p_max) d'une
  -- acceptation qui porte hits à p_max : sans ligne renvoyée, v_allowed reste
  -- false. Le RETURNING true n'est jamais déduit de l'état final de la ligne.
  insert into public.auth_rate_limits as existing (key, window_start, hits)
  values (p_key, v_now, 1)
  on conflict (key) do update
    set window_start = case
          when existing.window_start < v_now - make_interval(secs => p_window_seconds)
            then v_now
          else existing.window_start
        end,
        hits = case
          when existing.window_start < v_now - make_interval(secs => p_window_seconds)
            then 1
          else existing.hits + 1
        end
    where existing.window_start < v_now - make_interval(secs => p_window_seconds)
       or existing.hits < p_max
  returning true into v_allowed;

  return coalesce(v_allowed, false);
end;
$$;

-- Les droits sont rejoués explicitement : `create or replace` conserve les ACL
-- existantes, mais l'ADR-017 exige une vérification indépendante de ce périmètre.
revoke all on function public.cultura_auth_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.cultura_auth_rate_limit(text, integer, integer)
  to service_role;

comment on function public.cultura_auth_rate_limit(text, integer, integer) is
  'Limite les tentatives auth par clé et fenêtre ; exécution réservée à service_role.';
