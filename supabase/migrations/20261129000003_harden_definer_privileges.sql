-- =============================================================================
-- BRENKI SHOP — Migración Fase 1 (Parte 3: Endurecimiento de privilegios DEFINER)
-- Archivo: 20261129000003_harden_definer_privileges.sql
-- Propósito:
--   1. Revocar EXECUTE en `anon` sobre `public.is_admin()` (ninguna política
--      `TO anon` la invoca; evita exponer `/rest/v1/rpc/is_admin` sin sesión).
--   2. Revocar EXECUTE en `PUBLIC`, `anon` y `authenticated` sobre la función de
--      sistema `public.rls_auto_enable()` si existe en la instancia de Supabase.
-- =============================================================================

BEGIN;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    INNER JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'rls_auto_enable'
      AND p.pronargs = 0
  ) THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated';
  END IF;
END;
$$;

COMMIT;
