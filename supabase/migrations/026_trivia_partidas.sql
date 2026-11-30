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
-- RESTO DE LA ETAPA 1 (aprobado por el dueño el 24/11/2026)
-- ============================================================================
-- - P-03: el reloj no se pausa; la siguiente espera a que el jugador continúe.
-- - P-05: anulación con motivo obligatorio antes del cierre mensual
--   (`trivia_admin_anular`). Excluye su acierto y su tiempo para todos y el
--   resultado la muestra como anulada. Cierre mensual (P-06, aprobada el
--   24/11/2026): 00:00 del día 2 del mes siguiente, hora argentina.
-- - D-06: 20 s por pregunta; el plazo no cambia dentro de un mes (se valida al
--   programar).
-- - D-07: opciones mezcladas por partida; recuperar una pregunta conserva su orden.
-- - E-01: la fuente es opcional (si hay URL, se valida).
-- - E-02: una pregunta vuelve a usarse recién 180 días después (o antes) de otra
--   publicación suya; se valida al programar. Sin reciclado automático.
-- - E-05: archivo de tandas cuyo período competitivo terminó, sin escribir.
-- - E-07: interruptor remoto (`juegos_config`). Apagado: sin acceso, sin
--   intentos nuevos (empezar y la PRIMERA entrega, también del invitado) y sin
--   archivo. Las partidas ya empezadas pueden seguir hasta el cierre del
--   desafío; respuestas y resultados propios se resuelven siempre.
-- - P-10: invitado sin escribir en la base, con un token firmado con HMAC
--   (pgcrypto) y un secreto guardado en una tabla cerrada (`juegos_secretos`):
--   no hace falta una variable nueva en Vercel.
-- - Pendientes para la etapa 2: P-09 (`user_id` borra en cascada), E-06, P-11, D-04.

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
  -- P-05: anulación (una sola vez, con motivo).
  anulada_en timestamptz,
  anulada_motivo text check (char_length(anulada_motivo) between 1 and 300),
  anulada_por uuid,
  primary key (desafio_id, orden),
  unique (desafio_id, pregunta_id),
  check ((anulada_en is null) = (anulada_motivo is null))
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

-- E-07: interruptor remoto del área. Apagada hasta que el dueño la habilite.
create table if not exists juegos_config (
  clave text primary key check (clave in ('yump_play')),
  activo boolean not null default false,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid
);
insert into juegos_config (clave) values ('yump_play') on conflict (clave) do nothing;

-- P-10: secreto del token del invitado. Nadie fuera de las funciones lo lee.
create table if not exists juegos_secretos (
  nombre text primary key,
  valor bytea not null
);
insert into juegos_secretos (nombre, valor) values ('invitado', extensions.gen_random_bytes(32)) on conflict (nombre) do nothing;
-- PRUEBA RESTRINGIDA (30/11/2026, pedido del dueño): mientras esta tabla tenga filas y el
-- interruptor público esté apagado, Yump Play funciona SÓLO para estas cuentas. Para todas
-- las demás (y sin sesión) el área está apagada, y además el ranking, la vitrina y ver una
-- invitación con sesión quedan cerrados. Vacía (lo normal), las reglas son exactamente las
-- de E-07: no cambia nada. Abrir al público = encender el interruptor (`juegos_admin_area`)
-- y vaciar la tabla. Se administra sólo por SQL (sin función expuesta).
create table if not exists juegos_acceso_prueba (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nota text check (char_length(nota) <= 80),
  agregado_en timestamptz not null default now()
);
alter table juegos_config enable row level security;
alter table juegos_secretos enable row level security;
alter table juegos_acceso_prueba enable row level security;
revoke all on juegos_config, juegos_secretos, juegos_acceso_prueba from anon, authenticated;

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

-- P-06 (aprobada por el dueño el 24/11/2026): el mes de una fecha queda DEFINITIVO
-- a las 00:00 del día 2 del mes siguiente, hora argentina. Hasta entonces se puede
-- anular (P-05) y el ranking de ese mes está «en revisión», sin premio. Las
-- partidas del último día ya cerraron a las 00:30 del día 1 (P-04).
create or replace function trivia_cierre_mensual(p_fecha date) returns timestamptz
language sql stable as $$ select ((date_trunc('month', p_fecha) + interval '1 month')::date + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires' $$;

-- E-07. El interruptor PÚBLICO (lo que muestra el Home y el panel).
create or replace function juegos_area_publica() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select activo from juegos_config where clave = 'yump_play'), false)
$$;
-- Si el área está activa PARA QUIEN LLAMA: el interruptor público o, durante la prueba
-- restringida, una cuenta de `juegos_acceso_prueba`. Es la compuerta de empezar, de la
-- primera entrega (también del invitado), del archivo y de crear o sumarse a un torneo.
create or replace function juegos_area_activa() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select juegos_area_publica()
      or exists (select 1 from juegos_acceso_prueba where user_id = auth.uid())
$$;
-- Lecturas abiertas (ranking, vitrina, invitación con sesión): permitidas salvo durante la
-- prueba restringida, donde sólo las ven sus cuentas. Sin filas en la tabla, siempre true.
create or replace function juegos_lectura_permitida() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select juegos_area_publica()
      or not exists (select 1 from juegos_acceso_prueba)
      or exists (select 1 from juegos_acceso_prueba where user_id = auth.uid())
$$;

-- P-10: base64url y firma HMAC-SHA256 del token del invitado.
create or replace function trivia_b64url(b bytea) returns text
language sql immutable as $$ select translate(replace(encode(b, 'base64'), E'\n', ''), '+/=', '-_') $$;
create or replace function trivia_b64url_dec(t text) returns bytea
language sql immutable as $$ select decode(rpad(translate(t, '-_', '+/'), ((length(t) + 3) / 4) * 4, '='), 'base64') $$;
create or replace function trivia_inv_firmar(p jsonb) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select trivia_b64url(convert_to(p::text, 'UTF8')) || '.' ||
         trivia_b64url(extensions.hmac(convert_to(p::text, 'UTF8'), (select valor from juegos_secretos where nombre = 'invitado'), 'sha256'))
$$;
create or replace function trivia_inv_leer(t text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare partes text[]; datos bytea;
begin
  partes := string_to_array(coalesce(t, ''), '.');
  if cardinality(partes) <> 2 or length(t) > 8000 then raise exception 'trivia_token_invalido' using errcode = '22023'; end if;
  begin
    datos := trivia_b64url_dec(partes[1]);
    if trivia_b64url_dec(partes[2]) <> extensions.hmac(datos, (select valor from juegos_secretos where nombre = 'invitado'), 'sha256') then
      raise exception 'trivia_token_invalido' using errcode = '22023';
    end if;
    return convert_from(datos, 'UTF8')::jsonb;
  exception when others then
    raise exception 'trivia_token_invalido' using errcode = '22023';
  end;
end $$;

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
  if tg_op = 'UPDATE' and (new.desafio_id, new.orden, new.pregunta_id) is not distinct from (old.desafio_id, old.orden, old.pregunta_id) then
    -- Anulación (P-05): se escribe una sola vez y no invalida la revisión.
    if old.anulada_en is not null then raise exception 'trivia_ya_anulada' using errcode = '55000'; end if;
    return new;
  end if;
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
  if not juegos_area_activa() then raise exception 'trivia_area_apagada' using errcode = '55000'; end if;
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
  -- E-07: con el área apagada no empieza ningún intento nuevo (la primera entrega
  -- lo consume, P-01). Las partidas ya empezadas siguen hasta el cierre.
  if ult is null and not juegos_area_activa() then raise exception 'trivia_area_apagada' using errcode = '55000'; end if;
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

-- Cálculo del resultado, compartido por la cuenta y el invitado. `r` es un
-- objeto por orden: {"1": {"op": "<id>" | null, "us": <µs> | null}, …}; falta la
-- clave = nunca se entregó. Sin respuesta válida (op null o sin entregar) suma 0
-- aciertos y el plazo COMPLETO (P-01). Una pregunta ANULADA (P-05) no suma
-- acierto ni tiempo a nadie y se muestra con su motivo. Total = suma exacta,
-- redondeada UNA vez hacia arriba a décimas (P-07).
create or replace function trivia_calcular_resultado(d trivia_desafios, r jsonb) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with x as (
    select dp.orden, dp.anulada_en is not null as anulada, dp.anulada_motivo, q.*,
           r ? dp.orden::text as entregada,
           r -> dp.orden::text ->> 'op' as op,
           (r -> dp.orden::text ->> 'us')::bigint as us_resp
      from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id
     where dp.desafio_id = d.id
  ), y as (
    select x.*, case when op is not null then us_resp else d.plazo_ms::bigint * 1000 end as us,
           case when anulada then 'anulada' when op is null then 'agotada' when op = correcta_id then 'correcta' else 'incorrecta' end as est
      from x
  )
  select jsonb_build_object(
    'listo', true, 'fecha', d.fecha,
    'aciertos', count(*) filter (where est = 'correcta'),
    'total_us', coalesce(sum(us) filter (where not anulada), 0)::bigint,
    -- div(): división ENTERA. sum(bigint) es numeric y con «/» daría decimales.
    'total_decimas', div(coalesce(sum(us) filter (where not anulada), 0) + 99999, 100000)::bigint,
    'no_entregadas', count(*) filter (where not entregada),
    'anuladas', count(*) filter (where anulada),
    'preguntas', jsonb_agg(jsonb_build_object(
      'orden', orden, 'texto', texto, 'estado', est, 'entregada', entregada,
      'opcion', op, 'correcta', correcta_id, 'opciones', opciones,
      'explicacion', explicacion, 'fuente_nombre', fuente_nombre, 'fuente_url', fuente_url,
      'titulos', titulos, 'motivo_anulacion', anulada_motivo,
      'us', case when anulada then null else us end) order by orden))
  from y;
$$;

-- Resultado de la cuenta. Listo cuando las 5 se cerraron respondiendo o
-- venciendo, o cuando pasó el cierre del desafío más el margen (P-01/P-04).
create or replace function trivia_resultado(p_partida uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p trivia_partidas; d trivia_desafios; n int; abiertas int; espera timestamptz; cierre timestamptz; ahora timestamptz; r jsonb;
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
  select coalesce(jsonb_object_agg(orden::text, jsonb_build_object(
           'op', case when estado = 'respondida' then opcion_id end,
           'us', case when estado = 'respondida' then trivia_us(recibida_en - entregada_en) end)), '{}'::jsonb)
    into r from trivia_respuestas where partida_id = p.id;
  return trivia_calcular_resultado(d, r);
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
  if not found then return jsonb_build_object('activa', juegos_area_activa(), 'hay_desafio', false, 'fecha', trivia_hoy_ar(), 'anterior', anterior); end if;
  if auth.uid() is not null then
    select id into partida from trivia_partidas where desafio_id = d.id and user_id = auth.uid();
  end if;
  return jsonb_build_object('activa', juegos_area_activa(), 'hay_desafio', true, 'desafio', d.id, 'fecha', d.fecha,
    'plazo_ms', d.plazo_ms, 'partida', partida, 'anterior', anterior);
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
    'se_puede_anular', trivia_tanda_publicada(d) and clock_timestamp() < trivia_cierre_mensual(d.fecha),
    'partidas', (select count(*) from trivia_partidas where desafio_id = d.id),
    'preguntas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'orden', dp.orden, 'id', q.id, 'texto', q.texto, 'lista', q.lista,
               'anulada_en', dp.anulada_en, 'anulada_motivo', dp.anulada_motivo,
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
  -- D-06: el plazo no cambia dentro de un campeonato mensual.
  if exists (select 1 from trivia_desafios o where o.estado = 'programada' and o.id <> d.id
              and date_trunc('month', o.fecha) = date_trunc('month', p_fecha) and o.plazo_ms <> d.plazo_ms) then
    raise exception 'trivia_plazo_distinto_en_el_mes' using errcode = '55000';
  end if;
  -- E-02: una pregunta vuelve a usarse recién 180 días después de otra publicación
  -- suya (antes o después de esta fecha). Elegirla ya fue la selección explícita.
  if exists (select 1 from trivia_desafio_preguntas dp
               join trivia_desafio_preguntas odp on odp.pregunta_id = dp.pregunta_id and odp.desafio_id <> dp.desafio_id
               join trivia_desafios o on o.id = odp.desafio_id
              where dp.desafio_id = d.id and o.estado = 'programada' and abs(o.fecha - p_fecha) < 180) then
    raise exception 'trivia_reuso_antes_de_180' using errcode = '55000';
  end if;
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

-- P-05: anula una pregunta de una tanda publicada, con motivo, antes del cierre mensual.
create or replace function trivia_admin_anular(p_desafio bigint, p_orden int, p_motivo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d trivia_desafios; motivo text := btrim(coalesce(p_motivo, ''));
begin
  perform trivia_admin_exigir();
  select * into d from trivia_desafios where id = p_desafio;
  if not found then raise exception 'trivia_tanda_inexistente' using errcode = 'P0002'; end if;
  if not trivia_tanda_publicada(d) then raise exception 'trivia_tanda_no_publicada' using errcode = '55000'; end if;
  if clock_timestamp() >= trivia_cierre_mensual(d.fecha) then raise exception 'trivia_mes_cerrado' using errcode = '55000'; end if;
  if char_length(motivo) not between 1 and 300 then raise exception 'trivia_motivo_obligatorio' using errcode = '22023'; end if;
  if exists (select 1 from trivia_desafio_preguntas where desafio_id = d.id and orden = p_orden and anulada_en is not null) then
    raise exception 'trivia_ya_anulada' using errcode = '55000';
  end if;
  update trivia_desafio_preguntas set anulada_en = now(), anulada_motivo = motivo, anulada_por = auth.uid()
   where desafio_id = d.id and orden = p_orden;
  if not found then raise exception 'trivia_orden_invalido' using errcode = '22023'; end if;
  return trivia_admin_tanda_json(d);
end $$;

-- E-07: interruptor del área (admin con MFA) y estado público.
create or replace function juegos_admin_area(p_activo boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform trivia_admin_exigir();
  update juegos_config set activo = coalesce(p_activo, false), actualizado_en = now(), actualizado_por = auth.uid() where clave = 'yump_play';
  return jsonb_build_object('yump_play', juegos_area_publica());
end $$;
-- El acceso del Home sigue al interruptor PÚBLICO: la prueba restringida no lo enciende.
create or replace function juegos_estado() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$ select jsonb_build_object('yump_play', juegos_area_publica()) $$;

-- ---------------------------------------------------------------------------
-- Archivo (E-05): tandas cuyo período competitivo terminó. Se juegan sin
-- escribir y sin ranking; sus soluciones ya son públicas.
-- ---------------------------------------------------------------------------
create or replace function trivia_archivo_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not juegos_area_activa() then raise exception 'trivia_area_apagada' using errcode = '55000'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('desafio', d.id, 'fecha', d.fecha) order by d.fecha desc)
    from (select * from trivia_desafios
           where estado = 'programada' and clock_timestamp() >= trivia_cierre(fecha)
           order by fecha desc limit 60) d), '[]'::jsonb);
end $$;
create or replace function trivia_archivo_tanda(p_desafio bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare d trivia_desafios;
begin
  if not juegos_area_activa() then raise exception 'trivia_area_apagada' using errcode = '55000'; end if;
  select * into d from trivia_desafios where id = p_desafio;
  if not found or d.estado <> 'programada' or clock_timestamp() < trivia_cierre(d.fecha) then
    raise exception 'trivia_archivo_no_disponible' using errcode = '55000';
  end if;
  return jsonb_build_object('desafio', d.id, 'fecha', d.fecha, 'plazo_ms', d.plazo_ms, 'preguntas', (
    select jsonb_agg(jsonb_build_object(
             'orden', dp.orden, 'texto', q.texto, 'opciones', q.opciones, 'correcta', q.correcta_id,
             'explicacion', q.explicacion, 'fuente_nombre', q.fuente_nombre, 'fuente_url', q.fuente_url,
             'titulos', q.titulos, 'anulada', dp.anulada_en is not null, 'motivo_anulacion', dp.anulada_motivo) order by dp.orden)
      from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id where dp.desafio_id = d.id));
end $$;

-- ---------------------------------------------------------------------------
-- Invitado (P-10): sin escribir en la base. El estado viaja en un token firmado
-- con HMAC; la hora de entrega y el vencimiento los fija el servidor y el
-- cliente no los puede alterar sin el secreto. El bloqueo diario es LOCAL (el
-- cliente, lib/trivia/intentos-nucleo.ts); un token viejo se puede reenviar, y
-- eso sólo puede falsear el resultado del propio invitado, que no cuenta.
-- ---------------------------------------------------------------------------
create or replace function trivia_inv_pregunta(d trivia_desafios, p_orden int, o jsonb, e timestamptz, x timestamptz) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'orden', p_orden, 'texto', q.texto,
    'opciones', (select jsonb_agg(jsonb_build_object('id', op->>'id', 'texto', op->>'texto') order by k.i)
                   from jsonb_array_elements_text(o) with ordinality k(id, i)
                   join jsonb_array_elements(q.opciones) op on op->>'id' = k.id),
    'entregada_en', e, 'vence_en', x, 'plazo_ms', trivia_us(x - e) / 1000, 'servidor_ahora', clock_timestamp())
  from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id
  where dp.desafio_id = d.id and dp.orden = p_orden;
$$;

create or replace function trivia_invitado_entregar(p_token text, p_orden int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p jsonb; d trivia_desafios; r jsonb := '{}'::jsonb; n int; ahora timestamptz; cierre timestamptz; ids text[]; nuevo jsonb;
begin
  if p_token is null or p_token = '' then
    if p_orden is distinct from 1 then raise exception 'trivia_pregunta_futura' using errcode = '55000'; end if;
    if not juegos_area_activa() then raise exception 'trivia_area_apagada' using errcode = '55000'; end if;
    select * into d from trivia_desafios where estado = 'programada' and fecha = trivia_hoy_ar();
    if not found or (select count(*) from trivia_desafio_preguntas where desafio_id = d.id) <> 5 then
      raise exception 'trivia_desafio_no_vigente' using errcode = '55000';
    end if;
  else
    p := trivia_inv_leer(p_token);
    select * into d from trivia_desafios where id = (p->>'d')::bigint;
    if not found then raise exception 'trivia_token_invalido' using errcode = '22023'; end if;
    n := (p->>'n')::int; r := p->'r';
    if p_orden = n then   -- la misma pregunta, con el mismo reloj y el mismo orden de opciones
      return trivia_inv_pregunta(d, n, p->'o', (p->>'e')::timestamptz, (p->>'x')::timestamptz)
             || jsonb_build_object('reentrega', true, 'token', p_token);
    end if;
    if p_orden is distinct from n + 1 or p_orden > 5 then raise exception 'trivia_pregunta_futura' using errcode = '55000'; end if;
    if not (r ? n::text) then
      if clock_timestamp() <= (p->>'x')::timestamptz then raise exception 'trivia_pregunta_en_curso' using errcode = '55000'; end if;
      r := r || jsonb_build_object(n::text, jsonb_build_object('op', null, 'us', null));   -- venció: agotada
    end if;
  end if;
  cierre := trivia_cierre(d.fecha);
  if clock_timestamp() >= cierre then raise exception 'trivia_desafio_cerrado' using errcode = '55000'; end if;
  select trivia_ordenar_opciones(array(select o->>'id' from trivia_desafio_preguntas dp join trivia_preguntas q on q.id = dp.pregunta_id,
                                       jsonb_array_elements(q.opciones) o where dp.desafio_id = d.id and dp.orden = p_orden)) into ids;
  ahora := clock_timestamp();
  nuevo := jsonb_build_object('v', 1, 'd', d.id, 'f', d.fecha, 'n', p_orden, 'e', ahora,
             'x', least(ahora + make_interval(secs => d.plazo_ms / 1000.0), cierre), 'o', to_jsonb(ids), 'r', r);
  return trivia_inv_pregunta(d, p_orden, nuevo->'o', ahora, (nuevo->>'x')::timestamptz)
         || jsonb_build_object('reentrega', false, 'token', trivia_inv_firmar(nuevo));
end $$;

create or replace function trivia_invitado_responder(p_token text, p_opcion text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  t0 timestamptz := clock_timestamp();   -- PRIMERA sentencia: inicio de ejecución en PostgreSQL
  p jsonb; n int; r jsonb; previa jsonb; resultado text; us bigint;
begin
  p := trivia_inv_leer(p_token);
  n := (p->>'n')::int; r := p->'r';
  if r ? n::text then
    previa := r -> n::text;
    return jsonb_build_object('resultado', case when previa->>'op' is null then 'fuera_de_plazo'
                                                 when previa->>'op' = p_opcion then 'recuperada' else 'ya_respondida' end,
                              'orden', n, 'opcion', previa->>'op', 'token', p_token);
  end if;
  if p_opcion is null or not (p->'o' ? p_opcion) then raise exception 'trivia_opcion_invalida' using errcode = '22023'; end if;
  if t0 <= (p->>'x')::timestamptz then
    us := trivia_us(t0 - (p->>'e')::timestamptz);
    r := r || jsonb_build_object(n::text, jsonb_build_object('op', p_opcion, 'us', us));
    resultado := 'aceptada';
  else
    r := r || jsonb_build_object(n::text, jsonb_build_object('op', null, 'us', null));
    resultado := 'fuera_de_plazo';
  end if;
  return jsonb_build_object('resultado', resultado, 'orden', n, 'opcion', case when resultado = 'aceptada' then p_opcion end,
                            'ms', us / 1000.0, 'token', trivia_inv_firmar(p || jsonb_build_object('r', r)));
end $$;

create or replace function trivia_invitado_resultado(p_token text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p jsonb; d trivia_desafios; n int; r jsonb; cerradas int; cierre timestamptz; ahora timestamptz := clock_timestamp();
begin
  p := trivia_inv_leer(p_token);
  select * into d from trivia_desafios where id = (p->>'d')::bigint;
  if not found then raise exception 'trivia_token_invalido' using errcode = '22023'; end if;
  n := (p->>'n')::int; r := p->'r'; cierre := trivia_cierre(d.fecha);
  if not (r ? n::text) and ahora > (p->>'x')::timestamptz then
    r := r || jsonb_build_object(n::text, jsonb_build_object('op', null, 'us', null));
  end if;
  select count(*) into cerradas from jsonb_object_keys(r);
  if cerradas < 5 and ahora < cierre then
    return jsonb_build_object('listo', false, 'preguntas_cerradas', cerradas,
      'reintentar_desde', case when not (r ? n::text) then (p->>'x')::timestamptz end, 'servidor_ahora', ahora);
  end if;
  return trivia_calcular_resultado(d, r);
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
-- Público (invitados y cuentas): estado del área, archivo e invitado.
revoke all on function juegos_estado() from public;
revoke all on function trivia_archivo_lista() from public;
revoke all on function trivia_archivo_tanda(bigint) from public;
revoke all on function trivia_invitado_entregar(text, int) from public;
revoke all on function trivia_invitado_responder(text, text) from public;
revoke all on function trivia_invitado_resultado(text) from public;
grant execute on function juegos_estado() to anon, authenticated;
grant execute on function trivia_archivo_lista() to anon, authenticated;
grant execute on function trivia_archivo_tanda(bigint) to anon, authenticated;
grant execute on function trivia_invitado_entregar(text, int) to anon, authenticated;
grant execute on function trivia_invitado_responder(text, text) to anon, authenticated;
grant execute on function trivia_invitado_resultado(text) to anon, authenticated;
-- Internas.
revoke all on function trivia_cierre_mensual(date) from public, anon, authenticated;
revoke all on function juegos_area_activa() from public, anon, authenticated;
revoke all on function juegos_area_publica() from public, anon, authenticated;
revoke all on function juegos_lectura_permitida() from public, anon, authenticated;
revoke all on function trivia_b64url(bytea) from public, anon, authenticated;
revoke all on function trivia_b64url_dec(text) from public, anon, authenticated;
revoke all on function trivia_inv_firmar(jsonb) from public, anon, authenticated;
revoke all on function trivia_inv_leer(text) from public, anon, authenticated;
revoke all on function trivia_inv_pregunta(trivia_desafios, int, jsonb, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function trivia_calcular_resultado(trivia_desafios, jsonb) from public, anon, authenticated;
-- Panel.
revoke all on function trivia_admin_anular(bigint, int, text) from public, anon;
revoke all on function juegos_admin_area(boolean) from public, anon;
grant execute on function trivia_admin_anular(bigint, int, text) to authenticated;
grant execute on function juegos_admin_area(boolean) to authenticated;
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
