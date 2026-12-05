-- Bajada de 031: vuelve EXACTAMENTE a las funciones de 028 (inscripción sólo antes del
-- inicio) y retira la tabla de salidas y las auxiliares nuevas.
-- ⚠️ Si alguien entró durante el torneo, al bajar seguiría en él y volvería a sumar desde
-- el inicio; y quienes salieron después del inicio perderían el registro de la salida.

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
       where x.user_id = p.user_id and d.estado = 'programada' and d.fecha between t.inicio and t.fin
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
    'inscripcion_efectiva', t.inscripcion_abierta and torneo_estado(t) = 'pendiente')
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
    'token', case when org and est = 'pendiente' then t.token end,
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

create or replace function torneo_invitacion(p_token text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := auth.uid(); t torneos; est text; n int; estado text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{8,32}$' then return jsonb_build_object('estado', 'invalido', 'con_sesion', yo is not null); end if;
  -- Prueba restringida (026): con sesión, sólo sus cuentas. Sin sesión se sigue viendo la
  -- invitación, para poder iniciar sesión y volver a ella; sumarse exige el área activa.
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
    when est in ('activo', 'en_revision') then 'empezado'
    when yo is not null and exists (select 1 from torneo_bloqueados where torneo_id = t.id and user_id = yo) then 'bloqueado'
    when not t.inscripcion_abierta then 'cerradas'
    when n >= torneo_limite('participantes') then 'lleno'
    when yo is not null and torneo_participaciones_abiertas(yo) >= torneo_limite('participaciones') then 'limite'
    else 'ok' end;
  if estado = 'cancelado' then return jsonb_build_object('estado', estado, 'con_sesion', yo is not null); end if;
  return jsonb_build_object('estado', estado, 'con_sesion', yo is not null,
    'torneo', jsonb_build_object('id', case when estado = 'ya_estas' then t.id end, 'juego', t.juego, 'nombre', t.nombre,
      'inicio', t.inicio, 'fin', t.fin, 'dias', t.fin - t.inicio + 1, 'participantes', n,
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
  if est <> 'pendiente' then raise exception 'torneo_empezado' using errcode = '55000'; end if;
  if not juegos_area_activa() then raise exception 'torneo_area_apagada' using errcode = '55000'; end if;
  if exists (select 1 from torneo_bloqueados where torneo_id = t.id and user_id = yo) then raise exception 'torneo_bloqueado' using errcode = '42501'; end if;
  if not t.inscripcion_abierta then raise exception 'torneo_inscripcion_cerrada' using errcode = '55000'; end if;
  if (select count(*) from torneo_participantes where torneo_id = t.id) >= torneo_limite('participantes') then raise exception 'torneo_completo' using errcode = '53400'; end if;
  perform torneo_candado_usuario(yo);
  perform torneo_cerrar_vencidos(yo);
  if torneo_participaciones_abiertas(yo) >= torneo_limite('participaciones') then raise exception 'torneo_limite_participaciones' using errcode = '53400'; end if;
  insert into torneo_participantes (torneo_id, user_id) values (t.id, yo);
  return jsonb_build_object('id', t.id, 'nuevo', true);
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
  return jsonb_build_object('antes_del_inicio', est = 'pendiente');
end $$;

create or replace function torneo_inscripciones(p_id uuid, p_abierta boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos := torneo_propio(p_id);
begin
  if torneo_estado(t) <> 'pendiente' then raise exception 'torneo_ya_empezo' using errcode = '55000'; end if;
  update torneos set inscripcion_abierta = coalesce(p_abierta, false) where id = p_id;
end $$;

create or replace function torneo_renovar_enlace(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos := torneo_propio(p_id); nuevo text := torneo_token();
begin
  if torneo_estado(t) <> 'pendiente' then raise exception 'torneo_ya_empezo' using errcode = '55000'; end if;
  update torneos set token = nuevo where id = p_id;
  return jsonb_build_object('token', nuevo);
end $$;

drop function if exists torneo_admite_ingresos(torneos);
drop function if exists torneo_desde(timestamptz, date);
drop table if exists torneo_salidas;
