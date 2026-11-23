-- «Yump Play» · trivia diaria: partidas competitivas, entrega de preguntas y
-- respuestas con el tiempo medido por el servidor (P-07 y P-02, aprobadas con
-- condiciones por el dueño el 22/11/2026), cierre de partidas (P-01 y P-04) y
-- circuito de tandas (E-03 y E-04), aprobados el 23/11/2026. docs/YUMP-PLAY.md.
--
-- 🔴 SÓLO LOCAL POR AHORA. NO APLICAR EN PRODUCCIÓN SIN AUTORIZACIÓN DEL DUEÑO, y
-- antes de aplicarla hay que verificar el límite real de ejecución (§12.4).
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
-- CIERRE DE PARTIDAS (P-01 y P-04, aprobadas el 23/11/2026)
-- ============================================================================
-- - El intento se consume al ENTREGARSE la pregunta 1 (`empezar` sólo crea la
--   fila; sin entregas, la partida no cuenta como jugada).
-- - El desafío de una fecha cierra a las 00:30 de Argentina del día siguiente
--   (`trivia_cierre`). Hasta ahí se puede continuar; la partida pertenece a la
--   fecha y al mes del desafío.
-- - El vencimiento efectivo de una pregunta nunca supera ese cierre:
--   vence_en = least(entregada_en + plazo, cierre).
-- - Desde el cierre no se entregan preguntas (`trivia_desafio_cerrado`) ni se
--   aceptan respuestas nuevas (vence_en ya es ≤ cierre). Las empezadas a tiempo
--   se respetan con el margen de cierre de P-07.
-- - Al cierre, cada pregunta sin respuesta válida —incluidas las nunca
--   entregadas— suma cero aciertos y el PLAZO COMPLETO del desafío (no el
--   vencimiento recortado). Las respuestas aceptadas se conservan. El cómputo lo
--   hace `trivia_resultado`; las nunca entregadas no se materializan como filas.
--
-- ============================================================================
-- TANDAS (E-03 y E-04, aprobadas el 23/11/2026)
-- ============================================================================
-- Una tanda es una fila de `trivia_desafios` con estado:
--   borrador → (marcar revisada) → revisada → (programar fecha) → programada.
-- - E-03: el mismo admin carga y revisa; programar EXIGE la revisión explícita.
--   Editar la tanda o una de sus preguntas (enunciado, opciones, correcta,
--   «lista») INVALIDA la revisión: vuelve a borrador y, si estaba programada,
--   queda desprogramada (programar exige revisión).
-- - E-04: PUBLICADA = programada y su día ya empezó (fecha <= hoy argentino). Se
--   deriva de la fecha: no hay tarea de publicación. Antes de su día se puede
--   editar o desprogramar. Publicada, ni la tanda ni las preguntas, opciones o
--   soluciones que usa se pueden modificar: los triggers lo rechazan.
-- - La explicación y la fuente de una pregunta publicada sí se pueden corregir:
--   no cambian las preguntas, las opciones ni la solución del desafío.
--
-- ============================================================================
-- DECISIONES PENDIENTES QUE ESTE ARCHIVO NO FIJA
-- ============================================================================
-- - D-06 plazo: va por desafío (`plazo_ms`, 20 s por defecto); el valor no está
--   decidido y el panel no lo edita.
-- - D-07 mezcla de opciones: `trivia_ordenar_opciones` mezcla al entregar. Si no
--   se aprueba, se reemplaza esa sola función.
-- - E-02 reuso: no se aplica ninguna regla (el panel sólo avisa).
-- - P-05 anulación, P-09 baja, E-05 archivo, E-06 numeración, E-07 interruptor:
--   no están modelados. `user_id` borra en cascada hasta decidir P-09.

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

-- Una tanda (y, publicada, el desafío de su fecha). `fecha` existe sólo si está
-- programada; `revisada_en`, sólo si ya no es borrador.
create table if not exists trivia_desafios (
  id bigint generated always as identity primary key,
  estado text not null default 'borrador' check (estado in ('borrador', 'revisada', 'programada')),
  fecha date unique,
  plazo_ms integer not null default 20000 check (plazo_ms between 1000 and 60000),
  revisada_en timestamptz,
  revisada_por uuid,
  programada_en timestamptz,
  programada_por uuid,
  creado_en timestamptz not null default now(),
  check ((estado = 'programada') = (fecha is not null)),
  check ((estado = 'borrador') = (revisada_en is null))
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
-- historia; retirar preguntas se decide con E-02.
grant select, insert, update on trivia_preguntas to authenticated;
drop policy if exists "trivia_preguntas las lee el admin con MFA" on trivia_preguntas;
create policy "trivia_preguntas las lee el admin con MFA" on trivia_preguntas for select to authenticated using (is_admin_mfa());
drop policy if exists "trivia_preguntas las crea el admin con MFA" on trivia_preguntas;
create policy "trivia_preguntas las crea el admin con MFA" on trivia_preguntas for insert to authenticated with check (is_admin_mfa());
drop policy if exists "trivia_preguntas las edita el admin con MFA" on trivia_preguntas;
create policy "trivia_preguntas las edita el admin con MFA" on trivia_preguntas for update to authenticated using (is_admin_mfa()) with check (is_admin_mfa());

-- ---------------------------------------------------------------------------
-- Ayudas
-- ---------------------------------------------------------------------------
create or replace function trivia_margen_cierre() returns interval
language sql immutable as $$ select interval '10 seconds' $$;

create or replace function trivia_hoy_ar() returns date
language sql stable as $$ select (now() at time zone 'America/Argentina/Buenos_Aires')::date $$;

-- P-04: el desafío de una fecha cierra a las 00:30 de Argentina del día siguiente.
create or replace function trivia_cierre(p_fecha date) returns timestamptz
language sql stable as $$ select ((p_fecha + 1)::timestamp + interval '30 minutes') at time zone 'America/Argentina/Buenos_Aires' $$;

-- E-04: publicada = programada y su día ya empezó. Se deriva de la fecha.
create or replace function trivia_tanda_publicada(d trivia_desafios) returns boolean
language sql stable set search_path = public, pg_temp as $$ select d.estado = 'programada' and d.fecha <= trivia_hoy_ar() $$;

-- D-07 (pendiente): mezcla por partida al entregar.
create or replace function trivia_ordenar_opciones(p_ids text[]) returns text[]
language sql volatile as $$ select array_agg(x order by random()) from unnest(p_ids) x $$;

-- Microsegundos exactos de un intervalo (extract de un intervalo es numeric).
create or replace function trivia_us(p interval) returns bigint
language sql immutable as $$ select (extract(epoch from p) * 1000000)::bigint $$;

-- E-03: una tanda editada pierde la revisión y, con ella, la programación.
create or replace function trivia_invalidar_revision(p_desafio bigint) returns void
language sql security definer set search_path = public, pg_temp as $$
  update trivia_desafios
     set estado = 'borrador', revisada_en = null, revisada_por = null, fecha = null, programada_en = null, programada_por = null
   where id = p_desafio and estado <> 'borrador';
$$;

-- ---------------------------------------------------------------------------
-- Triggers: inmutabilidad, publicación y revisión
-- ---------------------------------------------------------------------------
create or replace function trivia_preguntas_tocar() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin new.actualizada_en := now(); new.creada_en := old.creada_en; return new; end $$;
drop trigger if exists trivia_preguntas_tocar on trivia_preguntas;
create trigger trivia_preguntas_tocar before update on trivia_preguntas for each row execute function trivia_preguntas_tocar();

-- Una pregunta usada en una tanda PUBLICADA no cambia enunciado, opciones,
-- correcta ni «lista». En una tanda no publicada, cambiarlos invalida su revisión.
create or replace function trivia_preguntas_guardia() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare t bigint;
begin
  if (new.texto, new.opciones, new.correcta_id, new.lista) is not distinct from (old.texto, old.opciones, old.correcta_id, old.lista) then
    return new;
  end if;
  if exists (select 1 from trivia_desafio_preguntas dp join trivia_desafios d on d.id = dp.desafio_id
              where dp.pregunta_id = old.id and trivia_tanda_publicada(d)) then
    raise exception 'trivia_pregunta_publicada' using errcode = '55000';
  end if;
  for t in select desafio_id from trivia_desafio_preguntas where pregunta_id = old.id loop
    perform trivia_invalidar_revision(t);
  end loop;
  return new;
end $$;
drop trigger if exists trivia_preguntas_guardia on trivia_preguntas;
create trigger trivia_preguntas_guardia before update on trivia_preguntas for each row execute function trivia_preguntas_guardia();

-- Una tanda sólo lleva preguntas LISTAS.
create or replace function trivia_tanda_solo_listas() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (select lista from trivia_preguntas where id = new.pregunta_id) then
    raise exception 'trivia_pregunta_no_lista' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists trivia_tanda_solo_listas on trivia_desafio_preguntas;
create trigger trivia_tanda_solo_listas before insert or update on trivia_desafio_preguntas for each row execute function trivia_tanda_solo_listas();

-- Armar una tanda publicada: prohibido. Armar una no publicada: invalida la revisión.
create or replace function trivia_tanda_editada() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare did bigint; d trivia_desafios;
begin
  if tg_op = 'DELETE' then did := old.desafio_id; else did := new.desafio_id; end if;
  select * into d from trivia_desafios where id = did;
  if found and trivia_tanda_publicada(d) then raise exception 'trivia_tanda_publicada' using errcode = '55000'; end if;
  if tg_op = 'UPDATE' and old.desafio_id <> new.desafio_id then perform trivia_invalidar_revision(old.desafio_id); end if;
  perform trivia_invalidar_revision(did);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists trivia_tanda_editada on trivia_desafio_preguntas;
create trigger trivia_tanda_editada before insert or update or delete on trivia_desafio_preguntas for each row execute function trivia_tanda_editada();

-- Una tanda publicada no cambia de estado, fecha ni plazo, y no se borra. Una
-- con partidas tampoco se borra.
create or replace function trivia_desafios_guardia() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if trivia_tanda_publicada(old) or exists (select 1 from trivia_partidas where desafio_id = old.id) then
      raise exception 'trivia_tanda_publicada' using errcode = '55000';
    end if;
    return old;
  end if;
  if trivia_tanda_publicada(old) and (new.estado, new.fecha, new.plazo_ms) is distinct from (old.estado, old.fecha, old.plazo_ms) then
    raise exception 'trivia_tanda_publicada' using errcode = '55000';
  end if;
  return new;
end $$;
drop trigger if exists trivia_desafios_guardia on trivia_desafios;
create trigger trivia_desafios_guardia before update or delete on trivia_desafios for each row execute function trivia_desafios_guardia();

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

-- Crea la partida competitiva del desafío PUBLICADO de hoy, o devuelve la
-- existente (idempotente: nunca otra, nunca pisa la original). No entrega
-- preguntas: el intento se consume con la entrega de la pregunta 1 (P-01).
create or replace function trivia_empezar(p_desafio bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d trivia_desafios; p trivia_partidas; nueva boolean := false;
begin
  if auth.uid() is null then raise exception 'trivia_sin_sesion' using errcode = '28000'; end if;
  select * into d from trivia_desafios where id = p_desafio;
  if not found then raise exception 'trivia_desafio_inexistente' using errcode = 'P0002'; end if;
  if d.estado <> 'programada' or d.fecha <> trivia_hoy_ar() then raise exception 'trivia_desafio_no_vigente' using errcode = '55000'; end if;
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
-- respondida o vencida; una futura, nunca. Desde el cierre del desafío (P-04),
-- ninguna nueva; el vencimiento nunca supera el cierre.
create or replace function trivia_entregar(p_partida uuid, p_orden int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p trivia_partidas; d trivia_desafios; r trivia_respuestas; prev trivia_respuestas; ult int; ahora timestamptz; cierre timestamptz;
begin
  p := trivia_partida_propia(p_partida);
  perform 1 from trivia_partidas where id = p.id for update;   -- serializa entregas de la partida
  if p_orden is null or p_orden not between 1 and 5 then raise exception 'trivia_orden_invalido' using errcode = '22023'; end if;
  perform trivia_cerrar_vencidas(p.id);
  select * into r from trivia_respuestas where partida_id = p.id and orden = p_orden;
  if found then return trivia_pregunta_publica(r) || jsonb_build_object('reentrega', true, 'estado', r.estado); end if;

  select * into d from trivia_desafios where id = p.desafio_id;
  cierre := trivia_cierre(d.fecha);
  if clock_timestamp() >= cierre then raise exception 'trivia_desafio_cerrado' using errcode = '55000'; end if;

  select max(orden) into ult from trivia_respuestas where partida_id = p.id;
  if p_orden <> coalesce(ult, 0) + 1 then raise exception 'trivia_pregunta_futura' using errcode = '55000'; end if;
  if ult is not null then
    select * into prev from trivia_respuestas where partida_id = p.id and orden = ult;
    if prev.estado = 'entregada' and clock_timestamp() <= prev.vence_en then
      raise exception 'trivia_pregunta_en_curso' using errcode = '55000';
    end if;
  end if;

  ahora := clock_timestamp();
  insert into trivia_respuestas (partida_id, orden, pregunta_id, opciones_orden, entregada_en, vence_en)
  select p.id, p_orden, dp.pregunta_id,
         trivia_ordenar_opciones(array(select o->>'id' from jsonb_array_elements(q.opciones) o)),
         ahora, least(ahora + make_interval(secs => d.plazo_ms / 1000.0), cierre)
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
declare p trivia_partidas; d trivia_desafios; ahora timestamptz; filas jsonb; abiertas int;
begin
  p := trivia_partida_propia(p_partida);
  perform trivia_cerrar_vencidas(p.id);
  select * into d from trivia_desafios where id = p.desafio_id;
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
    'fecha', d.fecha, 'cierre', trivia_cierre(d.fecha), 'cerrada', ahora >= trivia_cierre(d.fecha),
    'terminada', jsonb_array_length(filas) = 5 and abiertas = 0);
end $$;

-- Resultado. Listo cuando las 5 se cerraron respondiendo o venciendo, o cuando
-- pasó el cierre del desafío más el margen (P-01/P-04). Las preguntas sin
-- respuesta válida, entregadas o no, suman cero aciertos y el plazo COMPLETO.
-- Tiempo total = suma exacta, redondeada UNA vez hacia arriba a décimas (P-07).
create or replace function trivia_resultado(p_partida uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p trivia_partidas; d trivia_desafios; n int; abiertas int; espera timestamptz; cierre timestamptz; ahora timestamptz;
  total bigint; aciertos int; sin_entregar int; detalle jsonb;
begin
  p := trivia_partida_propia(p_partida);
  perform trivia_cerrar_vencidas(p.id);
  select * into d from trivia_desafios where id = p.desafio_id;
  cierre := trivia_cierre(d.fecha);
  ahora := clock_timestamp();
  select count(*), count(*) filter (where estado = 'entregada'), max(vence_en) filter (where estado = 'entregada')
    into n, abiertas, espera from trivia_respuestas where partida_id = p.id;
  if n = 0 then
    -- Sin entregas el intento no se consumió (P-01): no hay resultado.
    return jsonb_build_object('listo', false, 'jugada', false, 'fecha', d.fecha, 'servidor_ahora', ahora);
  end if;
  if not ((n = 5 and abiertas = 0) or ahora > cierre + trivia_margen_cierre()) then
    return jsonb_build_object('listo', false, 'preguntas_cerradas', n - abiertas,
      'reintentar_desde', case when abiertas > 0 then espera + trivia_margen_cierre()
                               when ahora >= cierre then cierre + trivia_margen_cierre() end,
      'servidor_ahora', ahora);
  end if;
  select sum(case when r.estado = 'respondida' then trivia_us(r.recibida_en - r.entregada_en) else d.plazo_ms::bigint * 1000 end),
         count(*) filter (where r.estado = 'respondida' and r.opcion_id = q.correcta_id),
         count(*) filter (where r.orden is null),
         jsonb_agg(jsonb_build_object(
           'orden', dp.orden, 'texto', q.texto,
           'estado', case when r.estado = 'respondida' and r.opcion_id = q.correcta_id then 'correcta'
                          when r.estado = 'respondida' then 'incorrecta' else 'agotada' end,
           'entregada', r.orden is not null,
           'opcion', r.opcion_id, 'correcta', q.correcta_id, 'opciones', q.opciones,
           'explicacion', q.explicacion, 'fuente_nombre', q.fuente_nombre, 'fuente_url', q.fuente_url,
           'us', case when r.estado = 'respondida' then trivia_us(r.recibida_en - r.entregada_en) else d.plazo_ms::bigint * 1000 end)
         order by dp.orden)
    into total, aciertos, sin_entregar, detalle
    from trivia_desafio_preguntas dp
    join trivia_preguntas q on q.id = dp.pregunta_id
    left join trivia_respuestas r on r.partida_id = p.id and r.orden = dp.orden
   where dp.desafio_id = p.desafio_id;
  return jsonb_build_object('listo', true, 'fecha', d.fecha, 'aciertos', aciertos, 'total_us', total,
    'total_decimas', (total + 99999) / 100000, 'no_entregadas', sin_entregar, 'preguntas', detalle);
end $$;

-- El desafío PUBLICADO de hoy (día argentino), sin preguntas. Para invitados y
-- cuentas. Con sesión, informa si la cuenta ya tiene partida (P-10: la de la
-- cuenta tiene precedencia) y, hasta las 00:30, la partida del desafío
-- ANTERIOR que empezó (consumida) y todavía puede terminar (P-04).
create or replace function trivia_hoy() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare d trivia_desafios; ayer trivia_desafios; partida uuid; ant trivia_partidas; anterior jsonb; ahora timestamptz := clock_timestamp();
begin
  if auth.uid() is not null then
    select * into ayer from trivia_desafios where estado = 'programada' and fecha = trivia_hoy_ar() - 1;
    if found and ahora < trivia_cierre(ayer.fecha) then
      select * into ant from trivia_partidas where desafio_id = ayer.id and user_id = auth.uid();
      if found and exists (select 1 from trivia_respuestas where partida_id = ant.id)
         and not ((select count(*) from trivia_respuestas where partida_id = ant.id) = 5
                  and not exists (select 1 from trivia_respuestas where partida_id = ant.id and estado = 'entregada' and ahora <= vence_en)) then
        anterior := jsonb_build_object('partida', ant.id, 'desafio', ayer.id, 'fecha', ayer.fecha, 'cierre', trivia_cierre(ayer.fecha));
      end if;
    end if;
  end if;
  select * into d from trivia_desafios
   where estado = 'programada' and fecha = trivia_hoy_ar()
     and (select count(*) from trivia_desafio_preguntas dp where dp.desafio_id = trivia_desafios.id) = 5;
  if not found then return jsonb_build_object('hay_desafio', false, 'fecha', trivia_hoy_ar(), 'anterior', anterior); end if;
  if auth.uid() is not null then
    select id into partida from trivia_partidas where desafio_id = d.id and user_id = auth.uid();
  end if;
  return jsonb_build_object('hay_desafio', true, 'desafio', d.id, 'fecha', d.fecha, 'plazo_ms', d.plazo_ms, 'partida', partida, 'anterior', anterior);
end $$;

-- ---------------------------------------------------------------------------
-- Panel editorial: tandas (admin con MFA; el chequeo va adentro de cada función)
-- ---------------------------------------------------------------------------
create or replace function trivia_admin_exigir() returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_admin_mfa() then raise exception 'trivia_sin_permiso' using errcode = '42501'; end if;
end $$;

create or replace function trivia_admin_tanda_json(d trivia_desafios) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', d.id, 'estado', d.estado, 'fecha', d.fecha, 'plazo_ms', d.plazo_ms,
    'revisada_en', d.revisada_en, 'programada_en', d.programada_en,
    'publicada', trivia_tanda_publicada(d),
    'partidas', (select count(*) from trivia_partidas where desafio_id = d.id),
    'preguntas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'orden', dp.orden, 'id', q.id, 'texto', q.texto, 'lista', q.lista,
               'usada_en', (select coalesce(jsonb_agg(o.fecha order by o.fecha), '[]'::jsonb)
                              from trivia_desafio_preguntas odp join trivia_desafios o on o.id = odp.desafio_id
                             where odp.pregunta_id = q.id and o.id <> d.id and o.estado = 'programada'))
             order by dp.orden)
        from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id
       where dp.desafio_id = d.id), '[]'::jsonb));
$$;

-- Tandas sin fecha (borradores y revisadas) y las programadas del rango.
create or replace function trivia_admin_tandas(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform trivia_admin_exigir();
  return jsonb_build_object('hoy', trivia_hoy_ar(), 'tandas', coalesce((
    select jsonb_agg(trivia_admin_tanda_json(d) order by d.fecha nulls first, d.id)
      from trivia_desafios d where d.fecha is null or d.fecha between p_desde and p_hasta), '[]'::jsonb));
end $$;

create or replace function trivia_admin_crear_tanda() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d trivia_desafios;
begin
  perform trivia_admin_exigir();
  insert into trivia_desafios default values returning * into d;
  return trivia_admin_tanda_json(d);
end $$;

-- Arma la tanda con hasta 5 preguntas LISTAS, en ese orden. Reemplaza lo que
-- hubiera e invalida la revisión (E-03). Publicada, no se puede (E-04).
create or replace function trivia_admin_armar(p_desafio bigint, p_preguntas uuid[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d trivia_desafios;
begin
  perform trivia_admin_exigir();
  select * into d from trivia_desafios where id = p_desafio for update;
  if not found then raise exception 'trivia_tanda_inexistente' using errcode = 'P0002'; end if;
  if trivia_tanda_publicada(d) then raise exception 'trivia_tanda_publicada' using errcode = '55000'; end if;
  if cardinality(p_preguntas) > 5 or (select count(distinct x) from unnest(p_preguntas) x) <> cardinality(p_preguntas) then
    raise exception 'trivia_tanda_invalida' using errcode = '22023';
  end if;
  delete from trivia_desafio_preguntas where desafio_id = d.id;
  insert into trivia_desafio_preguntas (desafio_id, orden, pregunta_id)
  select d.id, i, x from unnest(p_preguntas) with ordinality as t(x, i);
  perform trivia_invalidar_revision(d.id);
  select * into d from trivia_desafios where id = p_desafio;
  return trivia_admin_tanda_json(d);
end $$;

-- E-03: marcar revisada exige las 5 preguntas, todas listas.
create or replace function trivia_admin_marcar_revisada(p_desafio bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d trivia_desafios;
begin
  perform trivia_admin_exigir();
  select * into d from trivia_desafios where id = p_desafio for update;
  if not found then raise exception 'trivia_tanda_inexistente' using errcode = 'P0002'; end if;
  if d.estado <> 'borrador' then return trivia_admin_tanda_json(d); end if;
  if (select count(*) filter (where q.lista) from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id where dp.desafio_id = d.id) <> 5 then
    raise exception 'trivia_tanda_incompleta' using errcode = '55000';
  end if;
  update trivia_desafios set estado = 'revisada', revisada_en = now(), revisada_por = auth.uid() where id = d.id returning * into d;
  return trivia_admin_tanda_json(d);
end $$;

-- E-03/E-04: programar exige revisión y una fecha futura libre.
create or replace function trivia_admin_programar(p_desafio bigint, p_fecha date) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d trivia_desafios;
begin
  perform trivia_admin_exigir();
  select * into d from trivia_desafios where id = p_desafio for update;
  if not found then raise exception 'trivia_tanda_inexistente' using errcode = 'P0002'; end if;
  if d.estado = 'programada' then raise exception 'trivia_tanda_ya_programada' using errcode = '55000'; end if;
  if d.estado <> 'revisada' then raise exception 'trivia_tanda_sin_revisar' using errcode = '55000'; end if;
  if p_fecha is null or p_fecha <= trivia_hoy_ar() then raise exception 'trivia_fecha_no_futura' using errcode = '22023'; end if;
  if exists (select 1 from trivia_desafios where fecha = p_fecha) then raise exception 'trivia_fecha_ocupada' using errcode = '23505'; end if;
  update trivia_desafios set estado = 'programada', fecha = p_fecha, programada_en = now(), programada_por = auth.uid()
   where id = d.id returning * into d;
  return trivia_admin_tanda_json(d);
end $$;

-- E-04: antes de su día se puede desprogramar (conserva la revisión).
create or replace function trivia_admin_desprogramar(p_desafio bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d trivia_desafios;
begin
  perform trivia_admin_exigir();
  select * into d from trivia_desafios where id = p_desafio for update;
  if not found then raise exception 'trivia_tanda_inexistente' using errcode = 'P0002'; end if;
  if d.estado <> 'programada' then raise exception 'trivia_tanda_no_programada' using errcode = '55000'; end if;
  if trivia_tanda_publicada(d) then raise exception 'trivia_tanda_publicada' using errcode = '55000'; end if;
  update trivia_desafios set estado = 'revisada', fecha = null, programada_en = null, programada_por = null
   where id = d.id returning * into d;
  return trivia_admin_tanda_json(d);
end $$;

-- Borra una tanda sin programar y sin partidas.
create or replace function trivia_admin_borrar_tanda(p_desafio bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare d trivia_desafios;
begin
  perform trivia_admin_exigir();
  select * into d from trivia_desafios where id = p_desafio for update;
  if not found then return; end if;
  if d.estado = 'programada' then raise exception 'trivia_tanda_programada' using errcode = '55000'; end if;
  delete from trivia_desafios where id = d.id;
end $$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
revoke all on function trivia_hoy() from public;
grant execute on function trivia_hoy() to anon, authenticated;
revoke all on function trivia_respuestas_inmutable() from public, anon, authenticated;
revoke all on function trivia_preguntas_tocar() from public, anon, authenticated;
revoke all on function trivia_preguntas_guardia() from public, anon, authenticated;
revoke all on function trivia_tanda_solo_listas() from public, anon, authenticated;
revoke all on function trivia_tanda_editada() from public, anon, authenticated;
revoke all on function trivia_desafios_guardia() from public, anon, authenticated;
revoke all on function trivia_invalidar_revision(bigint) from public, anon, authenticated;
revoke all on function trivia_margen_cierre() from public, anon, authenticated;
revoke all on function trivia_hoy_ar() from public, anon, authenticated;
revoke all on function trivia_cierre(date) from public, anon, authenticated;
revoke all on function trivia_tanda_publicada(trivia_desafios) from public, anon, authenticated;
revoke all on function trivia_ordenar_opciones(text[]) from public, anon, authenticated;
revoke all on function trivia_us(interval) from public, anon, authenticated;
revoke all on function trivia_partida_propia(uuid) from public, anon, authenticated;
revoke all on function trivia_cerrar_vencidas(uuid) from public, anon, authenticated;
revoke all on function trivia_pregunta_publica(trivia_respuestas) from public, anon, authenticated;
revoke all on function trivia_admin_exigir() from public, anon, authenticated;
revoke all on function trivia_admin_tanda_json(trivia_desafios) from public, anon, authenticated;
revoke all on function trivia_empezar(bigint) from public, anon;
revoke all on function trivia_entregar(uuid, int) from public, anon;
revoke all on function trivia_responder(uuid, int, text, uuid) from public, anon;
revoke all on function trivia_estado(uuid) from public, anon;
revoke all on function trivia_resultado(uuid) from public, anon;
revoke all on function trivia_admin_tandas(date, date) from public, anon;
revoke all on function trivia_admin_crear_tanda() from public, anon;
revoke all on function trivia_admin_armar(bigint, uuid[]) from public, anon;
revoke all on function trivia_admin_marcar_revisada(bigint) from public, anon;
revoke all on function trivia_admin_programar(bigint, date) from public, anon;
revoke all on function trivia_admin_desprogramar(bigint) from public, anon;
revoke all on function trivia_admin_borrar_tanda(bigint) from public, anon;
grant execute on function trivia_empezar(bigint) to authenticated;
grant execute on function trivia_entregar(uuid, int) to authenticated;
grant execute on function trivia_responder(uuid, int, text, uuid) to authenticated;
grant execute on function trivia_estado(uuid) to authenticated;
grant execute on function trivia_resultado(uuid) to authenticated;
grant execute on function trivia_admin_tandas(date, date) to authenticated;
grant execute on function trivia_admin_crear_tanda() to authenticated;
grant execute on function trivia_admin_armar(bigint, uuid[]) to authenticated;
grant execute on function trivia_admin_marcar_revisada(bigint) to authenticated;
grant execute on function trivia_admin_programar(bigint, date) to authenticated;
grant execute on function trivia_admin_desprogramar(bigint) to authenticated;
grant execute on function trivia_admin_borrar_tanda(bigint) to authenticated;
