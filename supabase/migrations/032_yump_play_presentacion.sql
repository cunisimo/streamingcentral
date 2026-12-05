-- «Yump Play»: presentación de lanzamiento («¡Llegó Yump Play!»), pedido del dueño 05/12/2026.
--
-- ADITIVA: dos tablas nuevas, una función nueva y `create or replace` de `juegos_estado()`
-- con la MISMA firma (los permisos se conservan y se vuelven a declarar). No toca filas
-- existentes. Depende de 026 (`juegos_area_activa`) y 029 (forma actual de `juegos_estado`).
--
-- QUÉ AGREGA
--   - `juegos_presentaciones`: el interruptor PÚBLICO de cada presentación. La de este
--     lanzamiento (`yump-play-1.4`) nace APAGADA. Encenderla = `update … set activa = true`
--     (sólo por SQL, como `juegos_acceso_prueba`); no hace falta un AAB nuevo ni un deploy.
--   - `juegos_presentaciones_vistas`: «ya la vio», POR CUENTA (una vez por usuario aunque
--     cambie de dispositivo). El invitado se registra en el dispositivo (localStorage), no acá.
--   - `juegos_estado()` suma dos datos a los de 029, sin llamadas nuevas (el Home ya la consulta
--     para el banner):
--       `presentacion`: el interruptor público de la presentación vigente;
--       `presentacion_vista`: si la cuenta que consulta ya la vio (false sin sesión).
--   - `juegos_presentacion_vista()`: marca la vigente como vista para la cuenta que llama.
--     Idempotente. Sin sesión no hace nada (devuelve false).
--
-- LO QUE NO DECIDE LA BASE: si el popup se dibuja. Eso lo resuelve el cliente con estos datos
-- y con el acceso (`acceso`, 029): sólo donde Yump Play está activo para quien mira, sólo en
-- el Home y nunca sobre el onboarding, una partida, una ficha o una entrada por invitación.
-- La compilación de prueba de Android puede ignorar el interruptor público (bandera de BUILD)
-- para revisarla antes de encenderla; la web y el AAB definitivo, no.

create table if not exists juegos_presentaciones (
  clave text primary key check (clave ~ '^[a-z0-9.-]{3,40}$'),
  activa boolean not null default false,
  actualizado_en timestamptz not null default now()
);
insert into juegos_presentaciones (clave) values ('yump-play-1.4') on conflict (clave) do nothing;

create table if not exists juegos_presentaciones_vistas (
  user_id uuid not null references auth.users (id) on delete cascade,
  clave text not null references juegos_presentaciones (clave) on delete cascade,
  visto_en timestamptz not null default now(),
  primary key (user_id, clave)
);

-- Cerradas: RLS sin políticas y sin privilegios directos. Todo pasa por las funciones.
alter table juegos_presentaciones enable row level security;
alter table juegos_presentaciones_vistas enable row level security;
revoke all on juegos_presentaciones, juegos_presentaciones_vistas from anon, authenticated;

create or replace function juegos_estado() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'yump_play', juegos_area_publica(),
    'acceso', juegos_area_activa(),
    'presentacion', coalesce((select activa from juegos_presentaciones where clave = 'yump-play-1.4'), false),
    'presentacion_vista', auth.uid() is not null and exists (
      select 1 from juegos_presentaciones_vistas where user_id = auth.uid() and clave = 'yump-play-1.4'
    )
  )
$$;
revoke all on function juegos_estado() from public;
grant execute on function juegos_estado() to anon, authenticated;

create or replace function juegos_presentacion_vista() returns boolean
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then
    return false;
  end if;
  insert into juegos_presentaciones_vistas (user_id, clave)
  values (auth.uid(), 'yump-play-1.4')
  on conflict (user_id, clave) do nothing;
  return true;
end;
$$;
revoke all on function juegos_presentacion_vista() from public, anon;
grant execute on function juegos_presentacion_vista() to authenticated;
