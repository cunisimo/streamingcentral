-- «Yump Play» · trivia diaria: partidas competitivas, entrega de preguntas y
-- respuestas con el tiempo medido por el servidor (P-07 y P-02, aprobadas con
-- condiciones por el dueño el 22/11/2026; docs/YUMP-PLAY.md).
--
-- 🔴 SÓLO LOCAL POR AHORA. NO APLICAR EN PRODUCCIÓN SIN AUTORIZACIÓN DEL DUEÑO.
-- Numeración: 023 y 024 los usa la rama de música (todavía no en `main`) y 025
-- es «¿Sabías que?». Se confirma el número contra `main` antes de integrar.
--
-- ============================================================================
-- QUÉ INSTANTE SE MIDE (P-07, punto 1)
-- ============================================================================
-- La base no ve la red. `clock_timestamp()` como PRIMERA sentencia de la
-- función registra el INICIO DE EJECUCIÓN en PostgreSQL. Antes de ese instante
-- pasaron la subida por la red, el gateway, PostgREST, la espera de conexión del
-- pool, el BEGIN y la carga de los claims: todo eso cuenta para el jugador. Lo
-- que pasa DESPUÉS (validar, esperar un bloqueo de fila, escribir, confirmar)
-- no cuenta. Ningún tiempo del cliente entra en esta base.
--
-- ============================================================================
-- PRIMERA RESPUESTA ATÓMICA (P-07, punto 3)
-- ============================================================================
-- La elección y su tiempo se fijan con UNA sentencia condicionada:
--   update … where estado = 'entregada' and t0 <= vence_en
-- Dos sentencias sobre la misma fila: la segunda espera el bloqueo y, en READ
-- COMMITTED, reevalúa la condición sobre la versión confirmada; ya no encuentra
-- 'entregada' y no escribe. Un trigger hace además inmutable toda fila que dejó
-- de estar 'entregada', así que ni un error de la función puede pisarla.
--
-- CIERRE DE VENCIDAS: una pregunta vencida y sin respuesta se marca 'agotada'
-- recién cuando pasó vence_en + trivia_margen_cierre() (10 s), que es mayor que
-- el statement_timeout de `authenticated` (8 s en Supabase, comprobado en local).
-- Así un cierre nunca le gana a un `trivia_responder` que empezó a tiempo y
-- todavía no escribió. Antes del margen, la vencida ya habilita la siguiente.
--
-- ============================================================================
-- DECISIONES PENDIENTES QUE ESTE ARCHIVO NO FIJA
-- ============================================================================
-- - D-06 plazo: va por desafío (`plazo_ms`, 20 s por defecto); el valor no está
--   decidido.
-- - D-07 mezcla de opciones: `trivia_ordenar_opciones` mezcla al entregar. Si no
--   se aprueba, se reemplaza esa sola función.
-- - P-01 abandono, P-04 cambio de día, P-05 anulación, P-09 baja: no están
--   modelados. `empezar` sólo admite el desafío del día argentino; entregar y
--   responder no miran el día. `user_id` borra en cascada hasta decidir P-09.
-- - E-01…E-07 (banco, tandas, publicación, numeración, interruptor): el panel
--   editorial no está; las tandas de prueba se cargan como postgres.

-- Banco de preguntas. Un BORRADOR puede estar incompleto; una pregunta LISTA
-- tiene enunciado, 4 opciones y la correcta (las reglas finas viven en
-- lib/trivia/editorial-nucleo.ts). La fuente NO es obligatoria acá: E-01 está
-- pendiente. Sólo el admin con MFA lee y escribe (policies abajo): las
-- correctas nunca son legibles para la app.
create table if not exists trivia_preguntas (
  id uuid primary key default gen_random_uuid(),
  texto text not null default '' check (char_length(texto) <= 220),
  opciones jsonb not null default '[]' check (jsonb_typeof(opciones) = 'array' and jsonb_array_length(opciones) <= 4),
  correcta_id text,
  explicacion text not null default '' check (char_length(explicacion) <= 400),
  fuente_nombre text check (char_length(fuente_nombre) <= 120),
  fuente_url text check (char_length(fuente_url) <= 500 and fuente_url ~ '^https?://'),
  titulos jsonb not null default '[]' check (jsonb_typeof(titulos) = 'array' and jsonb_array_length(titulos) <= 4),
  lista boolean not null default false,
  creada_en timestamptz not null default now(),
  actualizada_en timestamptz not null default now(),
  check (not lista or (char_length(texto) >= 1 and jsonb_array_length(opciones) = 4 and correcta_id is not null)),
  check (correcta_id is null or opciones @> jsonb_build_array(jsonb_build_object('id', correcta_id)))
);

create table if not exists trivia_desafios (
  id bigint generated always as identity primary key,
  fecha date not null unique,
  plazo_ms integer not null default 20000 check (plazo_ms between 1000 and 60000),
  creado_en timestamptz not null default now()
);

create table if not exists trivia_desafio_preguntas (
  desafio_id bigint not null references trivia_desafios (id) on delete cascade,
  orden smallint not null check (orden between 1 and 5),
  pregunta_id uuid not null references trivia_preguntas (id),
  primary key (desafio_id, orden),
  unique (desafio_id, pregunta_id)
);

-- Una partida competitiva por desafío y cuenta, en cualquier dispositivo (P-10).
create table if not exists trivia_partidas (
  id uuid primary key default gen_random_uuid(),
  desafio_id bigint not null references trivia_desafios (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  creada_en timestamptz not null default clock_timestamp(),
  unique (desafio_id, user_id)
);

create table if not exists trivia_respuestas (
  partida_id uuid not null references trivia_partidas (id) on delete cascade,
  orden smallint not null check (orden between 1 and 5),
  pregunta_id uuid not null references trivia_preguntas (id),
  opciones_orden text[] not null check (cardinality(opciones_orden) = 4),
  entregada_en timestamptz not null,
  vence_en timestamptz not null,
  estado text not null default 'entregada' check (estado in ('entregada', 'respondida', 'agotada')),
  opcion_id text,
  recibida_en timestamptz,
  id_intento uuid,
  primary key (partida_id, orden),
  check (vence_en > entregada_en),
  check ((estado = 'respondida') = (opcion_id is not null and recibida_en is not null and id_intento is not null)),
  check (estado <> 'respondida' or (recibida_en >= entregada_en and recibida_en <= vence_en)),
  check (estado <> 'respondida' or opcion_id = any (opciones_orden))
);

-- Cerradas, como las salas: RLS sin políticas y sin privilegios directos. Todo
-- pasa por funciones `security definer`.
alter table trivia_preguntas enable row level security;
alter table trivia_desafios enable row level security;
alter table trivia_desafio_preguntas enable row level security;
alter table trivia_partidas enable row level security;
alter table trivia_respuestas enable row level security;
revoke all on trivia_preguntas, trivia_desafios, trivia_desafio_preguntas, trivia_partidas, trivia_respuestas from anon, authenticated;

-- Banco de preguntas: lo lee y escribe SÓLO el admin con MFA (is_admin_mfa(),
-- el mismo criterio que «¿Sabías que?» y el Top). Sin DELETE: el banco guarda
-- historia; retirar preguntas se decide con E-02/E-04.
grant select, insert, update on trivia_preguntas to authenticated;
drop policy if exists "trivia_preguntas las lee el admin con MFA" on trivia_preguntas;
create policy "trivia_preguntas las lee el admin con MFA" on trivia_preguntas for select to authenticated using (is_admin_mfa());
drop policy if exists "trivia_preguntas las crea el admin con MFA" on trivia_preguntas;
create policy "trivia_preguntas las crea el admin con MFA" on trivia_preguntas for insert to authenticated with check (is_admin_mfa());
drop policy if exists "trivia_preguntas las edita el admin con MFA" on trivia_preguntas;
create policy "trivia_preguntas las edita el admin con MFA" on trivia_preguntas for update to authenticated using (is_admin_mfa()) with check (is_admin_mfa());

create or replace function trivia_preguntas_tocar() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin new.actualizada_en := now(); new.creada_en := old.creada_en; return new; end $$;
drop trigger if exists trivia_preguntas_tocar on trivia_preguntas;
create trigger trivia_preguntas_tocar before update on trivia_preguntas for each row execute function trivia_preguntas_tocar();

-- Una tanda sólo lleva preguntas LISTAS. Las reglas de la tanda (revisión,
-- publicación, reuso) esperan E-02, E-03 y E-04.
create or replace function trivia_tanda_solo_listas() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if not (select lista from trivia_preguntas where id = new.pregunta_id) then
    raise exception 'trivia_pregunta_no_lista' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists trivia_tanda_solo_listas on trivia_desafio_preguntas;
create trigger trivia_tanda_solo_listas before insert or update on trivia_desafio_preguntas for each row execute function trivia_tanda_solo_listas();

-- Lo entregado no cambia, y lo respondido o agotado ya no cambia nunca.
create or replace function trivia_respuestas_inmutable() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if old.estado <> 'entregada' then raise exception 'trivia_respuesta_cerrada' using errcode = '55000'; end if;
  if new.partida_id is distinct from old.partida_id or new.orden is distinct from old.orden
     or new.pregunta_id is distinct from old.pregunta_id or new.opciones_orden is distinct from old.opciones_orden
     or new.entregada_en is distinct from old.entregada_en or new.vence_en is distinct from old.vence_en then
    raise exception 'trivia_entrega_inmutable' using errcode = '55000';
  end if;
  return new;
end $$;
drop trigger if exists trivia_respuestas_inmutable on trivia_respuestas;
create trigger trivia_respuestas_inmutable before update on trivia_respuestas
  for each row execute function trivia_respuestas_inmutable();

-- ---------------------------------------------------------------------------
-- Ayudas
-- ---------------------------------------------------------------------------
create or replace function trivia_margen_cierre() returns interval
language sql immutable as $$ select interval '10 seconds' $$;

create or replace function trivia_hoy_ar() returns date
language sql stable as $$ select (now() at time zone 'America/Argentina/Buenos_Aires')::date $$;

-- D-07 (pendiente): mezcla por partida al entregar.
create or replace function trivia_ordenar_opciones(p_ids text[]) returns text[]
language sql volatile as $$ select array_agg(x order by random()) from unnest(p_ids) x $$;

-- Microsegundos exactos de un intervalo (extract de un intervalo es numeric).
create or replace function trivia_us(p interval) returns bigint
language sql immutable as $$ select (extract(epoch from p) * 1000000)::bigint $$;

-- La partida de la sesión, o error. Ajena e inexistente dan el MISMO error.
create or replace function trivia_partida_propia(p_partida uuid) returns trivia_partidas
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p trivia_partidas;
begin
  if auth.uid() is null then raise exception 'trivia_sin_sesion' using errcode = '28000'; end if;
  select * into p from trivia_partidas where id = p_partida and user_id = auth.uid();
  if not found then raise exception 'trivia_partida_inexistente' using errcode = 'P0002'; end if;
  return p;
end $$;

-- Marca 'agotada' lo vencido hace más que el margen. Nunca toca una pregunta
-- que todavía podría estar recibiendo una respuesta empezada a tiempo.
create or replace function trivia_cerrar_vencidas(p_partida uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  update trivia_respuestas set estado = 'agotada'
   where partida_id = p_partida and estado = 'entregada'
     and vence_en + trivia_margen_cierre() < clock_timestamp();
$$;

-- Lo que se le muestra al jugador de una pregunta entregada: SIN la correcta.
create or replace function trivia_pregunta_publica(r trivia_respuestas) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'orden', r.orden,
    'texto', q.texto,
    'opciones', (select jsonb_agg(jsonb_build_object('id', o->>'id', 'texto', o->>'texto') order by array_position(r.opciones_orden, o->>'id'))
                   from jsonb_array_elements(q.opciones) o),
    'entregada_en', r.entregada_en,
    'vence_en', r.vence_en,
    'plazo_ms', (trivia_us(r.vence_en - r.entregada_en) / 1000),
    'servidor_ahora', clock_timestamp())
  from trivia_preguntas q where q.id = r.pregunta_id;
$$;

-- ---------------------------------------------------------------------------
-- Funciones para la app (authenticated)
-- ---------------------------------------------------------------------------

-- Crea la partida competitiva del desafío de hoy, o devuelve la existente
-- (idempotente: nunca otra, nunca pisa la original). No entrega preguntas.
create or replace function trivia_empezar(p_desafio bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d trivia_desafios; p trivia_partidas; nueva boolean := false;
begin
  if auth.uid() is null then raise exception 'trivia_sin_sesion' using errcode = '28000'; end if;
  select * into d from trivia_desafios where id = p_desafio;
  if not found then raise exception 'trivia_desafio_inexistente' using errcode = 'P0002'; end if;
  if d.fecha <> trivia_hoy_ar() then raise exception 'trivia_desafio_no_vigente' using errcode = '55000'; end if;
  if (select count(*) from trivia_desafio_preguntas where desafio_id = d.id) <> 5 then
    raise exception 'trivia_desafio_incompleto' using errcode = '55000';
  end if;
  insert into trivia_partidas (desafio_id, user_id) values (d.id, auth.uid())
    on conflict (desafio_id, user_id) do nothing returning * into p;
  if found then nueva := true; else select * into p from trivia_partidas where desafio_id = d.id and user_id = auth.uid(); end if;
  return jsonb_build_object('partida', p.id, 'nueva', nueva, 'plazo_ms', d.plazo_ms);
end $$;

-- Entrega la pregunta `p_orden`. Pedirla de nuevo devuelve la MISMA, con el
-- mismo inicio y vencimiento. La siguiente sale sólo si la actual está
-- respondida o vencida; una futura, nunca.
create or replace function trivia_entregar(p_partida uuid, p_orden int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p trivia_partidas; d trivia_desafios; r trivia_respuestas; prev trivia_respuestas; ult int; ahora timestamptz;
begin
  p := trivia_partida_propia(p_partida);
  perform 1 from trivia_partidas where id = p.id for update;   -- serializa entregas de la partida
  if p_orden is null or p_orden not between 1 and 5 then raise exception 'trivia_orden_invalido' using errcode = '22023'; end if;
  perform trivia_cerrar_vencidas(p.id);
  select * into r from trivia_respuestas where partida_id = p.id and orden = p_orden;
  if found then return trivia_pregunta_publica(r) || jsonb_build_object('reentrega', true, 'estado', r.estado); end if;

  select max(orden) into ult from trivia_respuestas where partida_id = p.id;
  if p_orden <> coalesce(ult, 0) + 1 then raise exception 'trivia_pregunta_futura' using errcode = '55000'; end if;
  if ult is not null then
    select * into prev from trivia_respuestas where partida_id = p.id and orden = ult;
    if prev.estado = 'entregada' and clock_timestamp() <= prev.vence_en then
      raise exception 'trivia_pregunta_en_curso' using errcode = '55000';
    end if;
  end if;

  select * into d from trivia_desafios where id = p.desafio_id;
  ahora := clock_timestamp();
  insert into trivia_respuestas (partida_id, orden, pregunta_id, opciones_orden, entregada_en, vence_en)
  select p.id, p_orden, dp.pregunta_id,
         trivia_ordenar_opciones(array(select o->>'id' from jsonb_array_elements(q.opciones) o)),
         ahora, ahora + make_interval(secs => d.plazo_ms / 1000.0)
    from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id
   where dp.desafio_id = p.desafio_id and dp.orden = p_orden
  returning * into r;
  return trivia_pregunta_publica(r) || jsonb_build_object('reentrega', false, 'estado', r.estado);
end $$;

-- Fija la primera respuesta de la pregunta, de forma atómica. No dice si acertó.
create or replace function trivia_responder(p_partida uuid, p_orden int, p_opcion text, p_id_intento uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t0 timestamptz := clock_timestamp();   -- PRIMERA sentencia: inicio de ejecución en PostgreSQL
  r trivia_respuestas;
begin
  perform trivia_partida_propia(p_partida);
  if p_id_intento is null then raise exception 'trivia_intento_invalido' using errcode = '22023'; end if;

  update trivia_respuestas
     set estado = 'respondida', opcion_id = p_opcion, recibida_en = t0, id_intento = p_id_intento
   where partida_id = p_partida and orden = p_orden
     and estado = 'entregada' and t0 <= vence_en and p_opcion = any (opciones_orden)
  returning * into r;
  if found then
    return jsonb_build_object('resultado', 'aceptada', 'orden', r.orden, 'opcion', r.opcion_id,
      'recibida_en', r.recibida_en, 'ms', trivia_us(r.recibida_en - r.entregada_en) / 1000.0);
  end if;

  select * into r from trivia_respuestas where partida_id = p_partida and orden = p_orden;
  if not found then raise exception 'trivia_pregunta_no_entregada' using errcode = '55000'; end if;
  if p_opcion is null or not (p_opcion = any (r.opciones_orden)) then raise exception 'trivia_opcion_invalida' using errcode = '22023'; end if;
  if r.estado = 'respondida' then
    return jsonb_build_object(
      'resultado', case when r.id_intento = p_id_intento and r.opcion_id = p_opcion then 'recuperada' else 'ya_respondida' end,
      'orden', r.orden, 'opcion', r.opcion_id, 'recibida_en', r.recibida_en,
      'ms', trivia_us(r.recibida_en - r.entregada_en) / 1000.0);
  end if;
  return jsonb_build_object('resultado', 'fuera_de_plazo', 'orden', r.orden, 'vence_en', r.vence_en, 't0', t0);
end $$;

-- Estado de la partida para reanudar o resolver una respuesta sin confirmar.
-- No revela correctas ni enunciados.
create or replace function trivia_estado(p_partida uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p trivia_partidas; ahora timestamptz; filas jsonb; abiertas int;
begin
  p := trivia_partida_propia(p_partida);
  perform trivia_cerrar_vencidas(p.id);
  ahora := clock_timestamp();
  select coalesce(jsonb_agg(jsonb_build_object(
           'orden', orden,
           'estado', case when estado = 'entregada' and ahora > vence_en then 'vencida' else estado end,
           'opcion', opcion_id, 'entregada_en', entregada_en, 'vence_en', vence_en, 'recibida_en', recibida_en)
         order by orden), '[]'::jsonb),
         count(*) filter (where estado = 'entregada')
    into filas, abiertas
    from trivia_respuestas where partida_id = p.id;
  return jsonb_build_object('partida', p.id, 'preguntas', filas, 'servidor_ahora', ahora,
    'terminada', jsonb_array_length(filas) = 5 and abiertas = 0);
end $$;

-- Resultado final: sólo con las 5 cerradas. Tiempo total = suma de los tiempos
-- exactos del servidor, redondeada UNA vez hacia arriba a décimas (P-07, punto 4).
create or replace function trivia_resultado(p_partida uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p trivia_partidas; n int; abiertas int; espera timestamptz; total bigint; aciertos int; detalle jsonb;
begin
  p := trivia_partida_propia(p_partida);
  perform trivia_cerrar_vencidas(p.id);
  select count(*), count(*) filter (where estado = 'entregada'), max(vence_en) filter (where estado = 'entregada')
    into n, abiertas, espera from trivia_respuestas where partida_id = p.id;
  if n < 5 or abiertas > 0 then
    return jsonb_build_object('listo', false, 'preguntas_cerradas', n - abiertas,
      'reintentar_desde', case when abiertas > 0 then espera + trivia_margen_cierre() end,
      'servidor_ahora', clock_timestamp());
  end if;
  select sum(case when r.estado = 'respondida' then trivia_us(r.recibida_en - r.entregada_en)
                  else trivia_us(r.vence_en - r.entregada_en) end),
         count(*) filter (where r.estado = 'respondida' and r.opcion_id = q.correcta_id),
         jsonb_agg(jsonb_build_object(
           'orden', r.orden, 'texto', q.texto,
           'estado', case when r.estado = 'agotada' then 'agotada' when r.opcion_id = q.correcta_id then 'correcta' else 'incorrecta' end,
           'opcion', r.opcion_id, 'correcta', q.correcta_id, 'opciones', q.opciones,
           'explicacion', q.explicacion, 'fuente_nombre', q.fuente_nombre, 'fuente_url', q.fuente_url,
           'us', case when r.estado = 'respondida' then trivia_us(r.recibida_en - r.entregada_en) else trivia_us(r.vence_en - r.entregada_en) end)
         order by r.orden)
    into total, aciertos, detalle
    from trivia_respuestas r join trivia_preguntas q on q.id = r.pregunta_id
   where r.partida_id = p.id;
  return jsonb_build_object('listo', true, 'aciertos', aciertos, 'total_us', total,
    'total_decimas', (total + 99999) / 100000, 'preguntas', detalle);
end $$;

-- El desafío de hoy (día argentino), sin preguntas. Para invitados y cuentas.
-- ⚠️ PROVISIONAL hasta decidir E-04 (publicación): «hay desafío» = existe uno
-- para la fecha con sus 5 preguntas. Si E-04 decide otra cosa, cambia sólo esta
-- función. Con sesión, informa si la cuenta ya tiene partida (P-10: la
-- competitiva de la cuenta tiene precedencia), sin crearla.
create or replace function trivia_hoy() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare d trivia_desafios; partida uuid;
begin
  select * into d from trivia_desafios
   where fecha = trivia_hoy_ar()
     and (select count(*) from trivia_desafio_preguntas dp where dp.desafio_id = trivia_desafios.id) = 5;
  if not found then return jsonb_build_object('hay_desafio', false, 'fecha', trivia_hoy_ar()); end if;
  if auth.uid() is not null then
    select id into partida from trivia_partidas where desafio_id = d.id and user_id = auth.uid();
  end if;
  return jsonb_build_object('hay_desafio', true, 'desafio', d.id, 'fecha', d.fecha, 'plazo_ms', d.plazo_ms, 'partida', partida);
end $$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
revoke all on function trivia_hoy() from public;
grant execute on function trivia_hoy() to anon, authenticated;
revoke all on function trivia_respuestas_inmutable() from public, anon, authenticated;
revoke all on function trivia_preguntas_tocar() from public, anon, authenticated;
revoke all on function trivia_tanda_solo_listas() from public, anon, authenticated;
revoke all on function trivia_margen_cierre() from public, anon, authenticated;
revoke all on function trivia_hoy_ar() from public, anon, authenticated;
revoke all on function trivia_ordenar_opciones(text[]) from public, anon, authenticated;
revoke all on function trivia_us(interval) from public, anon, authenticated;
revoke all on function trivia_partida_propia(uuid) from public, anon, authenticated;
revoke all on function trivia_cerrar_vencidas(uuid) from public, anon, authenticated;
revoke all on function trivia_pregunta_publica(trivia_respuestas) from public, anon, authenticated;
revoke all on function trivia_empezar(bigint) from public, anon;
revoke all on function trivia_entregar(uuid, int) from public, anon;
revoke all on function trivia_responder(uuid, int, text, uuid) from public, anon;
revoke all on function trivia_estado(uuid) from public, anon;
revoke all on function trivia_resultado(uuid) from public, anon;
grant execute on function trivia_empezar(bigint) to authenticated;
grant execute on function trivia_entregar(uuid, int) to authenticated;
grant execute on function trivia_responder(uuid, int, text, uuid) to authenticated;
grant execute on function trivia_estado(uuid) to authenticated;
grant execute on function trivia_resultado(uuid) to authenticated;
