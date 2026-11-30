-- SÓLO LOCAL. Permisos de las tablas del catálogo de plataformas y de la Agenda de
-- Estrenos en la base de `supabase start`.
--
-- POR QUÉ. supabase/schema.sql crea `providers`, `upcoming_content` y
-- `upcoming_content_providers` con RLS y la política «lectura pública», pero sin
-- GRANT: en Producción alcanza, porque el proyecto conserva los privilegios por
-- defecto VIEJOS de Supabase (anon y authenticated reciben SELECT sobre toda tabla
-- nueva de `public`). El stack local actual crea las tablas con ACL `Dxtm` para
-- anon, authenticated y service_role (sin SELECT, INSERT ni UPDATE; hallazgo
-- documentado en docs/medidas/2026-09-18-salas-etapa1.md). Sin esto, en local:
--   - /api/providers responde 500 «permission denied for table providers»;
--   - el sync (`tmdb-sync`, service role) no puede escribir esas tablas.
--
-- Concede exactamente lo que Producción ya tiene para estas tres tablas: lectura
-- para anon/authenticated (filtrada por la política) y escritura para service_role
-- (el sync). NO se corre en Producción.
grant select on public.providers, public.upcoming_content, public.upcoming_content_providers to anon, authenticated;
grant select, insert, update, delete on public.providers, public.upcoming_content, public.upcoming_content_providers to service_role;
