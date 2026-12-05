-- «Yump Play» · torneos: inscripción durante el torneo (pedido del dueño, 05/12/2026).
-- ADITIVA: una tabla nueva, una función auxiliar nueva y `create or replace` de funciones de
-- 028 con la MISMA firma (los permisos se conservan). No toca filas existentes.
--
-- QUÉ CAMBIA
--   - Inscripción: se puede entrar hasta el final del ÚLTIMO día (00:00 argentinas del día
--     siguiente), no sólo antes del inicio. Quien organiza puede cerrar y reabrir las
--     inscripciones dentro de ese plazo. Finalizando, terminado y cancelado: nadie entra.
--     Límites (50 por torneo, 10 participaciones), bloqueos y validaciones: iguales.
--   - Qué cuenta para quien entra tarde: los desafíos con fecha desde el DÍA ARGENTINO de su
--     incorporación hasta el último día. Los anteriores no. El del día de ingreso cuenta
--     aunque lo haya jugado antes de sumarse (cuenta la FECHA DEL DESAFÍO, como siempre).
--     No se juega otra partida ni se copia: son los mismos totales de 027. El ranking
--     general no cambia.
--     Quien ya estaba anotado antes del inicio no pierde nada: su fecha de ingreso es
--     anterior al inicio, así que su ventana sigue siendo el torneo entero. Hasta esta
--     migración nadie podía entrar después del inicio, así que ningún resultado existente
--     cambia (comprobado en Producción antes de aplicar).
--   - Salidas: después del inicio salir sigue siendo DEFINITIVO. Como ahora la inscripción
--     puede estar abierta durante el torneo, la salida posterior al inicio se REGISTRA en
--     `torneo_salidas` y `torneo_unirse` la rechaza. Antes del inicio no se registra: se
--     puede salir y volver mientras las inscripciones estén abiertas (regla aprobada).
--     Las salidas anteriores a esta migración no dejaron registro (028 borraba la fila).
--   - Bloqueos: quitar y desbloquear siguen siendo sólo antes del inicio, así que una persona
--     bloqueada no puede volver aunque las inscripciones se reabran. Nadie expulsa después
--     del inicio.
--   - Invitación: `torneo_invitacion` responde `ok` con `empezo: true` mientras el torneo está
--     en juego, `finalizando` en «Finalizando» y `salio` si salió después del inicio.
--     `torneo_ver` entrega el enlace a quien organiza mientras admita inscripciones.

create table if not exists torneo_salidas (
  torneo_id uuid not null references torneos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  salido_en timestamptz not null default clock_timestamp(),
  primary key (torneo_id, user_id)
);
alter table torneo_salidas enable row level security;
revoke all on torneo_salidas from public, anon, authenticated;

-- Primer día que cuenta para un participante: el inicio, o el día argentino en que se sumó
-- si fue después.
create or replace function torneo_desde(p_unido timestamptz, p_inicio date) returns date
language sql stable as $$
  select greatest(p_inicio, (p_unido at time zone 'America/Argentina/Buenos_Aires')::date)
$$;

-- ¿Admite incorporaciones ahora? Programado o en juego, y abiertas por quien organiza.
create or replace function torneo_admite_ingresos(t torneos) returns boolean
language sql stable as $$
  select t.inscripcion_abierta and torneo_estado(t) in ('pendiente', 'activo')
$$;

-- Los participantes ACTIVOS con sus sumas del período (0 partidas = sin puesto). Cada uno
-- suma desde su primer día (`torneo_desde`).
create or replace function torneo_totales(p_id uuid)
returns table (user_id uuid, aciertos int, us bigint, decimas bigint, partidas int, unido_en timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.user_id, coalesce(s.aciertos, 0)::int, coalesce(s.us, 0)::bigint,
         div(coalesce(s.us, 0) + 99999, 100000)::bigint, coalesce(s.partidas, 0)::int, p.unido_en
    from torneo_participantes p
    join torneos t on t.id = p.torneo_id
    left join lateral (
      select sum(x.aciertos) as aciertos, sum(x.us) as us, count(*) as partidas
        from trivia_partida_totales x join trivia_desafios d on d.id = x.desafio_id
       where x.user_id = p.user_id and d.estado = 'programada'
         and d.fecha between torneo_desde(p.unido_en, t.inicio) and t.fin
    ) s on true
   where p.torneo_id = p_id
$$;

create or replace function torneo_resumen(t torneos) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', t.id, 'juego', t.juego, 'nombre', t.nombre, 'duracion', t.duracion,
    'inicio', t.inicio, 'fin', t.fin, 'dias', t.fin - t.inicio + 1,
    'estado', torneo_estado(t), 'definitivo_desde', torneo_definitivo_desde(t.fin),
    'inscripcion_abierta', t.inscripcion_abierta,
    'inscripcion_efectiva', torneo_admite_ingresos(t))
$$;

create or replace function torneo_ver(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := torneo_exigir_sesion(); t torneos; org boolean; part boolean; est text;
begin
  perform torneo_cerrar(p_id);
  perform torneo_cerrar_vencidos_global();
  select * into t from torneos where id = p_id;
  if not found or t.cancelado_en is not null then raise exception 'torneo_inexistente' using errcode = 'P0002'; end if;
  part := exists (select 1 from torneo_participantes where torneo_id = t.id and user_id = yo)
       or exists (select 1 from torneo_clasificacion_final where torneo_id = t.id and user_id = yo);
  org := t.organizador = yo;
  if not part and not org then raise exception 'torneo_sin_acceso' using errcode = '42501'; end if;
  est := torneo_estado(t);
  if est in ('activo', 'en_revision') then perform torneo_totalizar_periodo(t.inicio, t.fin); end if;
  return torneo_resumen(t) || jsonb_build_object(
    'hoy', trivia_hoy_ar(),
    'organizador', trivia_persona(t.organizador) || jsonb_build_object('yo', org),
    'soy_organizador', org,
    'participo', exists (select 1 from torneo_participantes where torneo_id = t.id and user_id = yo),
    'mi_desde', (select torneo_desde(p.unido_en, t.inicio) from torneo_participantes p where p.torneo_id = t.id and p.user_id = yo),
    'token', case when org and est in ('pendiente', 'activo') then t.token end,
    'participantes', (select count(*) from torneo_participantes where torneo_id = t.id),
    'max_participantes', torneo_limite('participantes'),
    'filas', torneo_filas(t, org and est <> 'terminado'),
    'con_premio', t.con_premio,
    'campeones', (select coalesce(jsonb_agg(jsonb_build_object('aciertos', c.aciertos, 'decimas', c.decimas, 'yo', c.user_id = yo)
                    || trivia_persona(c.user_id) order by c.id), '[]'::jsonb) from torneo_campeones c where c.torneo_id = t.id),
    'bloqueados', case when org and est = 'pendiente' then (
                    select coalesce(jsonb_agg(jsonb_build_object('id', b.user_id) || trivia_persona(b.user_id) order by b.bloqueado_en), '[]'::jsonb)
                      from torneo_bloqueados b where b.torneo_id = t.id) end);
end $$;

-- La invitación de un enlace. Sin sesión muestra lo justo para decidir (nombre,
-- fechas, quién invita y cuántos hay); nunca la lista de participantes.
create or replace function torneo_invitacion(p_token text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := auth.uid(); t torneos; est text; n int; estado text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{8,32}$' then return jsonb_build_object('estado', 'invalido', 'con_sesion', yo is not null); end if;
  if yo is not null and not juegos_lectura_permitida() then raise exception 'torneo_area_apagada' using errcode = '55000'; end if;
  select * into t from torneos where token = p_token;
  if not found then return jsonb_build_object('estado', 'invalido', 'con_sesion', yo is not null); end if;
  if yo is not null then perform torneo_cerrar(t.id); perform torneo_cerrar_vencidos_global(); select * into t from torneos where id = t.id; end if;
  est := torneo_estado(t);
  n := (select count(*) from torneo_participantes where torneo_id = t.id);
  estado := case
    when est = 'cancelado' then 'cancelado'
    when yo is not null and exists (select 1 from torneo_participantes where torneo_id = t.id and user_id = yo) then 'ya_estas'
    when est = 'terminado' then 'terminado'
    when est = 'en_revision' then 'finalizando'
    when yo is not null and exists (select 1 from torneo_bloqueados where torneo_id = t.id and user_id = yo) then 'bloqueado'
    when yo is not null and exists (select 1 from torneo_salidas where torneo_id = t.id and user_id = yo) then 'salio'
    when not t.inscripcion_abierta then 'cerradas'
    when n >= torneo_limite('participantes') then 'lleno'
    when yo is not null and torneo_participaciones_abiertas(yo) >= torneo_limite('participaciones') then 'limite'
    else 'ok' end;
  if estado = 'cancelado' then return jsonb_build_object('estado', estado, 'con_sesion', yo is not null); end if;
  return jsonb_build_object('estado', estado, 'con_sesion', yo is not null,
    'torneo', jsonb_build_object('id', case when estado = 'ya_estas' then t.id end, 'juego', t.juego, 'nombre', t.nombre,
      'inicio', t.inicio, 'fin', t.fin, 'dias', t.fin - t.inicio + 1, 'participantes', n,
      'empezo', est = 'activo', 'hoy', trivia_hoy_ar(),
      'max_participantes', torneo_limite('participantes'), 'organizador', trivia_persona(t.organizador)));
end $$;

create or replace function torneo_unirse(p_token text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := torneo_exigir_sesion(); t torneos; est text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{8,32}$' then raise exception 'torneo_enlace_invalido' using errcode = '22023'; end if;
  select * into t from torneos where token = p_token for update;
  if not found then raise exception 'torneo_enlace_invalido' using errcode = 'P0002'; end if;
  if exists (select 1 from torneo_participantes where torneo_id = t.id and user_id = yo) then return jsonb_build_object('id', t.id, 'nuevo', false); end if;
  est := torneo_estado(t);
  if est = 'cancelado' then raise exception 'torneo_enlace_invalido' using errcode = '55000'; end if;
  -- Hasta el final del último día (Argentina): `activo` vale mientras trivia_hoy_ar() <= fin.
  if est not in ('pendiente', 'activo') then raise exception 'torneo_inscripcion_finalizada' using errcode = '55000'; end if;
  if not juegos_area_activa() then raise exception 'torneo_area_apagada' using errcode = '55000'; end if;
  if exists (select 1 from torneo_bloqueados where torneo_id = t.id and user_id = yo) then raise exception 'torneo_bloqueado' using errcode = '42501'; end if;
  if exists (select 1 from torneo_salidas where torneo_id = t.id and user_id = yo) then raise exception 'torneo_salida_definitiva' using errcode = '42501'; end if;
  if not t.inscripcion_abierta then raise exception 'torneo_inscripcion_cerrada' using errcode = '55000'; end if;
  if (select count(*) from torneo_participantes where torneo_id = t.id) >= torneo_limite('participantes') then raise exception 'torneo_completo' using errcode = '53400'; end if;
  perform torneo_candado_usuario(yo);
  perform torneo_cerrar_vencidos(yo);
  if torneo_participaciones_abiertas(yo) >= torneo_limite('participaciones') then raise exception 'torneo_limite_participaciones' using errcode = '53400'; end if;
  insert into torneo_participantes (torneo_id, user_id) values (t.id, yo);
  return jsonb_build_object('id', t.id, 'nuevo', true, 'desde', torneo_desde(clock_timestamp(), t.inicio));
end $$;

create or replace function torneo_salir(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := torneo_exigir_sesion(); t torneos; est text;
begin
  select * into t from torneos where id = p_id for update;
  if not found or not exists (select 1 from torneo_participantes where torneo_id = p_id and user_id = yo) then
    raise exception 'torneo_sin_acceso' using errcode = '42501';
  end if;
  est := torneo_estado(t);
  if est in ('terminado', 'cancelado') or clock_timestamp() >= torneo_definitivo_desde(t.fin) then raise exception 'torneo_terminado' using errcode = '55000'; end if;
  if t.organizador = yo then raise exception 'torneo_organizador_debe_transferir' using errcode = '55000'; end if;
  delete from torneo_participantes where torneo_id = p_id and user_id = yo;
  -- Después del inicio es definitivo: queda registrado para que no pueda volver a entrar.
  if est <> 'pendiente' then insert into torneo_salidas (torneo_id, user_id) values (p_id, yo) on conflict do nothing; end if;
  return jsonb_build_object('antes_del_inicio', est = 'pendiente');
end $$;

create or replace function torneo_inscripciones(p_id uuid, p_abierta boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos := torneo_propio(p_id);
begin
  if torneo_estado(t) not in ('pendiente', 'activo') then raise exception 'torneo_inscripcion_finalizada' using errcode = '55000'; end if;
  update torneos set inscripcion_abierta = coalesce(p_abierta, false) where id = p_id;
end $$;

create or replace function torneo_renovar_enlace(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos := torneo_propio(p_id); nuevo text := torneo_token();
begin
  if torneo_estado(t) not in ('pendiente', 'activo') then raise exception 'torneo_inscripcion_finalizada' using errcode = '55000'; end if;
  update torneos set token = nuevo where id = p_id;
  return jsonb_build_object('token', nuevo);
end $$;

revoke all on function torneo_desde(timestamptz, date) from public, anon, authenticated;
revoke all on function torneo_admite_ingresos(torneos) from public, anon, authenticated;
