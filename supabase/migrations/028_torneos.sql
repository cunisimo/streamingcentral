-- «Yump Play» · etapa 3: torneos privados de Trivia Yump y «Mi vitrina».
-- Reglas APROBADAS por el dueño el 27/11/2026 (docs/YUMP-PLAY-ETAPA3.md §1 y §3).
--
-- 🔴 SÓLO LOCAL POR AHORA. NO APLICAR EN PRODUCCIÓN SIN AUTORIZACIÓN DEL DUEÑO.
-- Depende de 026 (partidas) y 027 (totales por partida, persona pública, premios).
--
-- ============================================================================
-- QUÉ ES UN TORNEO
-- ============================================================================
-- Se crea directamente y se invita a ESE torneo: no hay grupos ni inscripción en
-- torneos futuros. Cada torneo tiene sus participantes, su enlace renovable, su
-- organización, su clasificación y su campeón.
--   - Duración: 7 días, 15 días o el mes calendario siguiente completo.
--   - 7 y 15 días empiezan a las 00:00 (Argentina) de un día POSTERIOR a la
--     creación, como mucho 14 días después. El mes empieza el día 1 siguiente.
--   - Quien organiza participa desde la creación. Las inscripciones cierran
--     solas al empezar; antes, quien organiza puede cerrarlas y reabrirlas.
--
-- ============================================================================
-- DE DÓNDE SALE LA CLASIFICACIÓN (sin duplicar partidas)
-- ============================================================================
-- De `trivia_partida_totales` (027): el total de CADA partida competitiva,
-- escrito una vez cuando su resultado queda listo. Un torneo suma los totales de
-- sus participantes cuyos DESAFÍOS tienen fecha dentro del torneo. Es la misma
-- partida del ranking general: no se juega otra ni se copia. Invitados y archivo
-- no escriben partidas, así que no suman. Orden: más aciertos; a igualdad, menos
-- décimas, con la regla de 027 (suma de microsegundos exactos, redondeada UNA vez
-- hacia arriba a décimas). Empate exacto = mismo puesto (`rank()`).
--
-- ============================================================================
-- ESTADOS Y CIERRE AUTOMÁTICO
-- ============================================================================
--   pendiente (Programado) · antes de las 00:00 del primer día.
--   activo (En juego)      · del primer día al último.
--   en_revision («Finalizando») · desde las 00:00 del día siguiente al último
--       hasta las 00:00 del SEGUNDO día posterior (Argentina). Tabla provisional;
--       una anulación de 026 se incorpora (borra los totales del desafío y la
--       próxima lectura los rehace).
--   terminado · `torneo_cerrar` congeló la clasificación en
--       `torneo_clasificacion_final` y otorgó la medalla. Una anulación posterior
--       ya no la toca. Las partidas del último día cerraron a las 00:30 del día
--       siguiente (P-04), así que al cierre no queda ninguna respuesta pendiente.
--   cancelado · sólo antes del inicio.
-- CÓMO SE DISPARA EL CIERRE (sin pg_cron ni servicios nuevos, como `trivia_cerrar_mes`):
--   - AL CONSULTAR: cualquier lectura de torneos o de Mi vitrina de CUALQUIER cuenta
--     cierra primero los vencidos de quien consulta (todos) y, además, hasta 20
--     vencidos de cualquier otra persona (barrido global, los más viejos primero).
--     No depende de quien organiza ni de que el campeón abra el torneo: al abrir
--     Mi vitrina o Mis torneos, el campeón ve su medalla aunque nadie más haya entrado.
--   - EL RESULTADO NO DEPENDE DE CUÁNDO SE CIERRA. Después de las 00:00 del segundo día
--     no puede entrar ni salir nadie ni aparecer partidas nuevas del período; lo único
--     que podría cambiarlo son una anulación o una baja de cuenta, y las dos cierran
--     ANTES los torneos vencidos afectados (triggers `torneo_antes_de_anular` y
--     `torneo_antes_de_baja`). Así el cierre tardío da lo mismo que uno puntual.
--   - Si NADIE consulta, el torneo queda sin la marca `cerrado_en` en la base, pero
--     ninguna pantalla lo muestra sin cerrarlo antes.
-- Candado por torneo + marca `cerrado_en` + claves únicas: reintentos y ejecuciones
-- simultáneas no duplican medallas.
-- Hay medalla sólo si al menos DOS participantes distintos tienen alguna partida
-- competitiva válida (con entregas) del período; anotarse sin jugar no alcanza.
-- El campeón lo determina Yump: no hay ninguna función para elegirlo.
--
-- ============================================================================
-- SALIDA, EXPULSIÓN, ORGANIZACIÓN Y BAJA DE CUENTA
-- ============================================================================
--   - Salir: antes del inicio se puede volver con el enlace si las inscripciones
--     siguen abiertas; después del inicio es definitivo (las inscripciones ya
--     cerraron). En un terminado no se sale. Los resultados generales no cambian.
--   - Quitar (con bloqueo) y desbloquear: sólo quien organiza y sólo antes del
--     inicio. Una vez empezado nadie expulsa.
--   - Pasar la organización a otro participante activo; quien organiza la pasa
--     antes de salir. Cancelar: sólo antes del inicio.
--   - Baja de cuenta: sale en cascada de los torneos todavía abiertos (también
--     «Finalizando»); en los terminados su fila queda como «Cuenta eliminada»
--     (`user_id = null`) y su medalla no se reasigna. Si organizaba, la
--     organización pasa al participante activo con más antigüedad; si no queda
--     nadie, el torneo se resuelve sin campeón.
--
-- ============================================================================
-- LÍMITES (también contra solicitudes simultáneas)
-- ============================================================================
-- 3 torneos organizados abiertos, 10 participaciones abiertas (incluidos los que
-- organiza) y 50 participantes por torneo. Abiertos = programados, en juego y
-- finalizando; terminados y cancelados liberan cupo. Las altas toman un candado
-- por cuenta y bloquean la fila del torneo: dos pedidos simultáneos no pasan el
-- límite.
--
-- ============================================================================
-- MI VITRINA
-- ============================================================================
-- `yump_mi_vitrina()`: las victorias PROPIAS de todos los juegos (hoy, Don Tito de
-- Oro y torneos ganados), una fila por reconocimiento. Sin tabla propia: lee lo
-- que cada juego ya guarda. Sólo la ve su dueño.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table if not exists torneos (
  id uuid primary key default gen_random_uuid(),
  juego text not null default 'trivia' check (juego = 'trivia'),
  nombre text not null check (char_length(nombre) between 1 and 32 and nombre = btrim(nombre) and nombre !~ '[[:cntrl:]]'),
  duracion text not null check (duracion in ('semana', 'quincena', 'mes')),
  inicio date not null,
  fin date not null,
  creado_el date not null,
  creado_en timestamptz not null default clock_timestamp(),
  organizador uuid references auth.users (id) on delete set null,
  inscripcion_abierta boolean not null default true,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{8,32}$'),
  cancelado_en timestamptz,
  cerrado_en timestamptz,
  con_premio boolean,
  check (inicio > creado_el),
  check ((duracion = 'semana' and fin = inicio + 6)
      or (duracion = 'quincena' and fin = inicio + 14)
      or (duracion = 'mes' and inicio = date_trunc('month', inicio)::date
          and fin = (date_trunc('month', inicio) + interval '1 month - 1 day')::date)),
  check (cancelado_en is null or cerrado_en is null),
  check ((cerrado_en is null) = (con_premio is null))
);
create index if not exists torneos_organizador_abiertos on torneos (organizador) where cancelado_en is null and cerrado_en is null;
create index if not exists torneos_vencibles on torneos (fin) where cancelado_en is null and cerrado_en is null;

create table if not exists torneo_participantes (
  torneo_id uuid not null references torneos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  unido_en timestamptz not null default clock_timestamp(),
  primary key (torneo_id, user_id)
);
create index if not exists torneo_participantes_usuario on torneo_participantes (user_id);

create table if not exists torneo_bloqueados (
  torneo_id uuid not null references torneos (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  bloqueado_en timestamptz not null default clock_timestamp(),
  primary key (torneo_id, user_id)
);

create table if not exists torneo_clasificacion_final (
  id bigint generated always as identity primary key,
  torneo_id uuid not null references torneos (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  -- null: participó sin jugar ningún desafío del período (sin puesto).
  posicion int check (posicion >= 1),
  aciertos int not null check (aciertos >= 0),
  decimas bigint not null check (decimas >= 0),
  partidas int not null check (partidas >= 0),
  check ((posicion is null) = (partidas = 0)),
  unique (torneo_id, user_id)
);
create index if not exists torneo_clasificacion_final_orden on torneo_clasificacion_final (torneo_id, posicion);
create index if not exists torneo_clasificacion_final_usuario on torneo_clasificacion_final (user_id);

-- La medalla plateada del torneo: una fila por campeón (empate exacto: varias).
create table if not exists torneo_campeones (
  id bigint generated always as identity primary key,
  torneo_id uuid not null references torneos (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  aciertos int not null,
  decimas bigint not null,
  partidas int not null,
  otorgado_en timestamptz not null default clock_timestamp(),
  unique (torneo_id, user_id)
);
create index if not exists torneo_campeones_usuario on torneo_campeones (user_id);

alter table torneos enable row level security;
alter table torneo_participantes enable row level security;
alter table torneo_bloqueados enable row level security;
alter table torneo_clasificacion_final enable row level security;
alter table torneo_campeones enable row level security;
revoke all on torneos, torneo_participantes, torneo_bloqueados, torneo_clasificacion_final, torneo_campeones from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ayudas
-- ---------------------------------------------------------------------------
create or replace function torneo_limite(p text) returns int
language sql immutable as $$
  select case p when 'organizados' then 3 when 'participaciones' then 10 when 'participantes' then 50 end
$$;

-- Resultados definitivos: 00:00 (Argentina) del segundo día posterior al último.
create or replace function torneo_definitivo_desde(p_fin date) returns timestamptz
language sql stable as $$ select ((p_fin + 2)::timestamp) at time zone 'America/Argentina/Buenos_Aires' $$;

create or replace function torneo_estado(t torneos) returns text
language sql stable as $$
  select case
    when t.cancelado_en is not null then 'cancelado'
    when t.cerrado_en is not null then 'terminado'
    when trivia_hoy_ar() < t.inicio then 'pendiente'
    when trivia_hoy_ar() <= t.fin then 'activo'
    else 'en_revision' end
$$;

create or replace function torneo_abierto(t torneos) returns boolean
language sql stable as $$ select t.cancelado_en is null and t.cerrado_en is null $$;

create or replace function torneo_token() returns text
language sql volatile as $$ select trivia_b64url(extensions.gen_random_bytes(9)) $$;

create or replace function torneo_nombre_valido(p_nombre text) returns text
language plpgsql immutable as $$
declare n text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
begin
  if char_length(n) not between 1 and 32 or n ~ '[[:cntrl:]]' then raise exception 'torneo_nombre_invalido' using errcode = '22023'; end if;
  return n;
end $$;

-- Candado por cuenta para contar cupos y dar de alta sin carreras.
create or replace function torneo_candado_usuario(p_uid uuid) returns void
language sql as $$ select pg_advisory_xact_lock(hashtext('torneos_usuario'), hashtext(p_uid::text)) $$;

create or replace function torneo_organizados_abiertos(p_uid uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from torneos t where t.organizador = p_uid and t.cancelado_en is null and t.cerrado_en is null
$$;

create or replace function torneo_participaciones_abiertas(p_uid uuid) returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from torneo_participantes p join torneos t on t.id = p.torneo_id
   where p.user_id = p_uid and t.cancelado_en is null and t.cerrado_en is null
$$;

create or replace function torneo_exigir_sesion() returns uuid
language plpgsql stable as $$
begin
  if auth.uid() is null then raise exception 'torneo_sin_sesion' using errcode = '28000'; end if;
  return auth.uid();
end $$;

-- La fila del torneo, bloqueada, exigiendo que quien llama la organice.
create or replace function torneo_propio(p_id uuid) returns torneos
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos; yo uuid := torneo_exigir_sesion();
begin
  select * into t from torneos where id = p_id for update;
  if not found then raise exception 'torneo_inexistente' using errcode = 'P0002'; end if;
  if t.organizador is distinct from yo then raise exception 'torneo_sin_permiso' using errcode = '42501'; end if;
  return t;
end $$;

-- ---------------------------------------------------------------------------
-- Totales del período (los de 027, sin copiar partidas)
-- ---------------------------------------------------------------------------
-- Totaliza los meses del período que ya empezaron: lo que la próxima lectura del
-- ranking haría igual. Idempotente y barato si no hay nada pendiente.
create or replace function torneo_totalizar_periodo(p_inicio date, p_fin date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m date;
begin
  for m in select generate_series(date_trunc('month', p_inicio)::date, least(date_trunc('month', p_fin), date_trunc('month', trivia_hoy_ar()))::date, interval '1 month')::date
  loop perform trivia_totalizar(m); end loop;
end $$;

-- Los participantes ACTIVOS con sus sumas del período (0 partidas = sin puesto).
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

-- ---------------------------------------------------------------------------
-- Cierre automático: idempotente y con candado
-- ---------------------------------------------------------------------------
create or replace function torneo_cerrar(p_id uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos; jugadores int;
begin
  perform pg_advisory_xact_lock(hashtext('torneo_cerrar'), hashtext(p_id::text));
  select * into t from torneos where id = p_id for update;
  if not found or t.cerrado_en is not null or t.cancelado_en is not null then return false; end if;
  if clock_timestamp() < torneo_definitivo_desde(t.fin) then return false; end if;

  perform torneo_totalizar_periodo(t.inicio, t.fin);
  create temp table if not exists torneo_cierre_tmp (user_id uuid, aciertos int, decimas bigint, partidas int, posicion int) on commit drop;
  truncate torneo_cierre_tmp;
  insert into torneo_cierre_tmp
  select x.user_id, x.aciertos, x.decimas, x.partidas,
         case when x.partidas > 0 then rank() over (order by (x.partidas > 0) desc, x.aciertos desc, x.decimas asc) end::int
    from torneo_totales(t.id) x;
  select count(*) into jugadores from torneo_cierre_tmp where partidas > 0;

  insert into torneo_clasificacion_final (torneo_id, user_id, posicion, aciertos, decimas, partidas)
  select t.id, user_id, posicion, aciertos, decimas, partidas from torneo_cierre_tmp
  on conflict (torneo_id, user_id) do nothing;
  if jugadores >= 2 then
    insert into torneo_campeones (torneo_id, user_id, aciertos, decimas, partidas)
    select t.id, user_id, aciertos, decimas, partidas from torneo_cierre_tmp where posicion = 1
    on conflict (torneo_id, user_id) do nothing;
  end if;
  update torneos set cerrado_en = clock_timestamp(), con_premio = jugadores >= 2 where id = t.id;
  return true;
end $$;

-- Cierra TODOS los torneos vencidos de una cuenta (lectura perezosa). Vencido =
-- definitivo ya alcanzado; `torneo_cerrar` vuelve a comprobarlo con el reloj exacto.
create or replace function torneo_cerrar_vencidos(p_uid uuid) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare i uuid; n int := 0;
begin
  for i in
    select t.id from torneos t
     where t.cancelado_en is null and t.cerrado_en is null and t.fin <= trivia_hoy_ar() - 2
       and (t.organizador = p_uid or exists (select 1 from torneo_participantes p where p.torneo_id = t.id and p.user_id = p_uid))
     order by t.fin
  loop
    if torneo_cerrar(i) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Barrido global ACOTADO: cierra hasta `p_limite` torneos vencidos de cualquier cuenta,
-- los más viejos primero. Lo corre cualquier lectura de torneos o de Mi vitrina.
create or replace function torneo_cerrar_vencidos_global(p_limite int default 20) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare i uuid; n int := 0;
begin
  for i in
    select t.id from torneos t
     where t.cancelado_en is null and t.cerrado_en is null and t.fin <= trivia_hoy_ar() - 2
     order by t.fin, t.id limit least(greatest(coalesce(p_limite, 20), 1), 100)
  loop
    if torneo_cerrar(i) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Una anulación (026) cierra ANTES los torneos vencidos que incluyen ese desafío: su
-- clasificación final queda como era a las 00:00 del segundo día, aunque nadie la haya
-- leído todavía. (BEFORE: corre antes de que 027 borre los totales del desafío.)
create or replace function torneo_antes_de_anular() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare f date; i uuid;
begin
  if new.anulada_en is distinct from old.anulada_en then
    select fecha into f from trivia_desafios where id = new.desafio_id;
    for i in select t.id from torneos t
              where t.cancelado_en is null and t.cerrado_en is null and f between t.inicio and t.fin and t.fin <= trivia_hoy_ar() - 2
    loop perform torneo_cerrar(i); end loop;
  end if;
  return new;
end $$;
drop trigger if exists torneo_antes_de_anular on trivia_desafio_preguntas;
create trigger torneo_antes_de_anular before update of anulada_en on trivia_desafio_preguntas
  for each row execute function torneo_antes_de_anular();

-- Una baja de cuenta cierra ANTES sus torneos vencidos: queda como «Cuenta eliminada»
-- con su puesto y su medalla, en vez de desaparecer de una tabla que ya era definitiva.
-- (BEFORE DELETE: la cuenta todavía existe; después, `on delete set null` la desvincula.)
create or replace function torneo_antes_de_baja() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform torneo_cerrar_vencidos(old.id);
  return old;
end $$;
drop trigger if exists torneo_antes_de_baja on auth.users;
create trigger torneo_antes_de_baja before delete on auth.users
  for each row execute function torneo_antes_de_baja();

-- Baja de la cuenta que organiza: la organización pasa al participante activo con
-- más antigüedad (la cascada de `on delete set null` es un UPDATE sobre torneos).
create or replace function torneo_organizacion_huerfana() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.organizador is null and old.organizador is not null and new.cancelado_en is null and new.cerrado_en is null then
    new.organizador := (select p.user_id from torneo_participantes p
                         where p.torneo_id = old.id and p.user_id <> old.organizador
                         order by p.unido_en, p.user_id limit 1);
  end if;
  return new;
end $$;
drop trigger if exists torneo_organizacion_huerfana on torneos;
create trigger torneo_organizacion_huerfana before update of organizador on torneos
  for each row execute function torneo_organizacion_huerfana();

-- ---------------------------------------------------------------------------
-- Lecturas
-- ---------------------------------------------------------------------------
create or replace function torneo_resumen(t torneos) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', t.id, 'juego', t.juego, 'nombre', t.nombre, 'duracion', t.duracion,
    'inicio', t.inicio, 'fin', t.fin, 'dias', t.fin - t.inicio + 1,
    'estado', torneo_estado(t), 'definitivo_desde', torneo_definitivo_desde(t.fin),
    'inscripcion_abierta', t.inscripcion_abierta,
    'inscripcion_efectiva', t.inscripcion_abierta and torneo_estado(t) = 'pendiente')
$$;

-- La clasificación: la final si terminó; si no, la provisional de los activos.
create or replace function torneo_filas(t torneos, p_con_ids boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := auth.uid(); r jsonb;
begin
  if t.cerrado_en is not null then
    select coalesce(jsonb_agg(jsonb_build_object('pos', f.posicion, 'aciertos', f.aciertos, 'decimas', f.decimas, 'partidas', f.partidas,
             'empate', f.posicion is not null and f.iguales > 1,
             'yo', yo is not null and f.user_id = yo, 'organiza', f.user_id is not null and f.user_id = t.organizador,
             'id', case when p_con_ids then f.user_id end) || trivia_persona(f.user_id)
             order by f.posicion nulls last, f.aciertos desc, f.id), '[]'::jsonb)
      into r from (select z.*, count(*) over (partition by z.posicion) as iguales
                     from torneo_clasificacion_final z where z.torneo_id = t.id) f;
  else
    select coalesce(jsonb_agg(jsonb_build_object('pos', x.pos, 'aciertos', x.aciertos, 'decimas', x.decimas, 'partidas', x.partidas,
             'empate', x.pos is not null and x.iguales > 1, 'yo', yo is not null and x.user_id = yo,
             'organiza', x.user_id = t.organizador, 'id', case when p_con_ids then x.user_id end) || trivia_persona(x.user_id)
             order by x.pos nulls last, x.unido_en, x.user_id), '[]'::jsonb)
      into r
      from (select z.*, case when z.partidas > 0 then rank() over (order by (z.partidas > 0) desc, z.aciertos desc, z.decimas asc) end as pos,
                   count(*) over (partition by z.partidas > 0, z.aciertos, z.decimas) as iguales
              from torneo_totales(t.id) z) x;
  end if;
  return r;
end $$;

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

create or replace function torneo_mis() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := torneo_exigir_sesion(); m date;
begin
  perform torneo_cerrar_vencidos(yo);
  perform torneo_cerrar_vencidos_global();
  -- Una sola totalización por mes involucrado, no una por torneo.
  for m in select distinct generate_series(date_trunc('month', t.inicio)::date, least(date_trunc('month', t.fin), date_trunc('month', trivia_hoy_ar()))::date, interval '1 month')::date
             from torneos t join torneo_participantes p on p.torneo_id = t.id
            where p.user_id = yo and t.cancelado_en is null and t.cerrado_en is null and trivia_hoy_ar() >= t.inicio
  loop perform trivia_totalizar(m); end loop;
  return jsonb_build_object(
    'hoy', trivia_hoy_ar(),
    'organizados_abiertos', torneo_organizados_abiertos(yo),
    'participaciones_abiertas', torneo_participaciones_abiertas(yo),
    'limites', jsonb_build_object('organizados', torneo_limite('organizados'), 'participaciones', torneo_limite('participaciones'), 'participantes', torneo_limite('participantes')),
    'torneos', coalesce((
      select jsonb_agg(torneo_resumen(t) || jsonb_build_object(
               'organizo', t.organizador = yo,
               'organizador', trivia_persona(t.organizador),
               'mi', (select jsonb_build_object('pos', x.pos, 'partidas', x.partidas)
                        from (select z.user_id, z.partidas, case when z.partidas > 0 then rank() over (order by (z.partidas > 0) desc, z.aciertos desc, z.decimas asc) end as pos
                                from torneo_totales(t.id) z) x where x.user_id = yo),
               'mi_final', (select jsonb_build_object('pos', f.posicion, 'partidas', f.partidas) from torneo_clasificacion_final f where f.torneo_id = t.id and f.user_id = yo),
               'campeones', (select coalesce(jsonb_agg(trivia_persona(c.user_id) order by c.id), '[]'::jsonb) from torneo_campeones c where c.torneo_id = t.id))
             order by (t.cerrado_en is not null), t.inicio desc)
        from torneos t
       where t.cancelado_en is null
         and (exists (select 1 from torneo_participantes p where p.torneo_id = t.id and p.user_id = yo)
           or exists (select 1 from torneo_clasificacion_final f where f.torneo_id = t.id and f.user_id = yo))), '[]'::jsonb));
end $$;

-- La invitación de un enlace. Sin sesión muestra lo justo para decidir (nombre,
-- fechas, quién invita y cuántos hay); nunca la lista de participantes.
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

-- ---------------------------------------------------------------------------
-- Acciones
-- ---------------------------------------------------------------------------
create or replace function torneo_crear(p_nombre text, p_duracion text, p_inicio date default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := torneo_exigir_sesion(); hoy date := trivia_hoy_ar(); n text := torneo_nombre_valido(p_nombre);
        ini date; f date; t torneos;
begin
  if not juegos_area_activa() then raise exception 'torneo_area_apagada' using errcode = '55000'; end if;
  if p_duracion = 'mes' then
    ini := (date_trunc('month', hoy) + interval '1 month')::date;
    f := (date_trunc('month', hoy) + interval '2 months - 1 day')::date;
  elsif p_duracion in ('semana', 'quincena') then
    ini := coalesce(p_inicio, hoy + 1);
    if ini <= hoy or ini > hoy + 14 then raise exception 'torneo_inicio_invalido' using errcode = '22023'; end if;
    f := ini + case p_duracion when 'semana' then 6 else 14 end;
  else
    raise exception 'torneo_duracion_invalida' using errcode = '22023';
  end if;
  perform torneo_candado_usuario(yo);
  perform torneo_cerrar_vencidos(yo);
  if torneo_organizados_abiertos(yo) >= torneo_limite('organizados') then raise exception 'torneo_limite_organizados' using errcode = '53400'; end if;
  if torneo_participaciones_abiertas(yo) >= torneo_limite('participaciones') then raise exception 'torneo_limite_participaciones' using errcode = '53400'; end if;
  insert into torneos (nombre, duracion, inicio, fin, creado_el, organizador, token)
  values (n, p_duracion, ini, f, hoy, yo, torneo_token()) returning * into t;
  insert into torneo_participantes (torneo_id, user_id) values (t.id, yo);
  return jsonb_build_object('id', t.id);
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

create or replace function torneo_quitar(p_id uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos := torneo_propio(p_id);
begin
  if torneo_estado(t) <> 'pendiente' then raise exception 'torneo_ya_empezo' using errcode = '55000'; end if;
  if p_usuario is null or p_usuario = t.organizador then raise exception 'torneo_participante_invalido' using errcode = '22023'; end if;
  delete from torneo_participantes where torneo_id = p_id and user_id = p_usuario;
  if not found then raise exception 'torneo_participante_invalido' using errcode = '22023'; end if;
  insert into torneo_bloqueados (torneo_id, user_id) values (p_id, p_usuario) on conflict do nothing;
end $$;

create or replace function torneo_desbloquear(p_id uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos := torneo_propio(p_id);
begin
  if torneo_estado(t) <> 'pendiente' then raise exception 'torneo_ya_empezo' using errcode = '55000'; end if;
  delete from torneo_bloqueados where torneo_id = p_id and user_id = p_usuario;
end $$;

create or replace function torneo_transferir(p_id uuid, p_usuario uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos := torneo_propio(p_id);
begin
  if not torneo_abierto(t) or clock_timestamp() >= torneo_definitivo_desde(t.fin) then raise exception 'torneo_terminado' using errcode = '55000'; end if;
  if p_usuario is null or p_usuario = t.organizador
     or not exists (select 1 from torneo_participantes where torneo_id = p_id and user_id = p_usuario) then
    raise exception 'torneo_participante_invalido' using errcode = '22023';
  end if;
  update torneos set organizador = p_usuario where id = p_id;
end $$;

create or replace function torneo_renombrar(p_id uuid, p_nombre text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos := torneo_propio(p_id); n text := torneo_nombre_valido(p_nombre);
begin
  if torneo_estado(t) <> 'pendiente' then raise exception 'torneo_ya_empezo' using errcode = '55000'; end if;
  update torneos set nombre = n where id = p_id;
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

create or replace function torneo_cancelar(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare t torneos := torneo_propio(p_id);
begin
  if torneo_estado(t) <> 'pendiente' then raise exception 'torneo_ya_empezo' using errcode = '55000'; end if;
  update torneos set cancelado_en = clock_timestamp() where id = p_id;
end $$;

-- ---------------------------------------------------------------------------
-- Mi vitrina: los premios PROPIOS de todos los juegos, uno por reconocimiento
-- ---------------------------------------------------------------------------
create or replace function yump_mi_vitrina() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := auth.uid();
begin
  if yo is null then raise exception 'vitrina_sin_sesion' using errcode = '28000'; end if;
  perform trivia_cerrar_pendientes();
  perform torneo_cerrar_vencidos(yo);
  perform torneo_cerrar_vencidos_global();
  return coalesce((select jsonb_agg(v order by v->>'fecha' desc, v->>'id') from (
    select jsonb_build_object('id', 'dt-' || p.id, 'juego', p.juego, 'tipo', 'don-tito-oro',
             'fecha', ((date_trunc('month', p.mes) + interval '1 month - 1 day')::date),
             'mes', to_char(p.mes, 'YYYY-MM'),
             'compartido', (select count(*) from trivia_premios o where o.mes = p.mes and o.juego = p.juego and o.tipo = p.tipo) > 1) as v
      from trivia_premios p where p.user_id = yo
    union all
    select jsonb_build_object('id', 'to-' || c.id, 'juego', t.juego, 'tipo', 'torneo', 'fecha', t.fin, 'evento', t.nombre,
             'compartido', (select count(*) from torneo_campeones o where o.torneo_id = c.torneo_id) > 1)
      from torneo_campeones c join torneos t on t.id = c.torneo_id where c.user_id = yo
  ) q), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------------
-- Permisos: sólo las lecturas y las acciones; lo interno no se llama desde afuera
-- ---------------------------------------------------------------------------
revoke all on function torneo_limite(text) from public, anon, authenticated;
revoke all on function torneo_definitivo_desde(date) from public, anon, authenticated;
revoke all on function torneo_estado(torneos) from public, anon, authenticated;
revoke all on function torneo_abierto(torneos) from public, anon, authenticated;
revoke all on function torneo_token() from public, anon, authenticated;
revoke all on function torneo_nombre_valido(text) from public, anon, authenticated;
revoke all on function torneo_candado_usuario(uuid) from public, anon, authenticated;
revoke all on function torneo_organizados_abiertos(uuid) from public, anon, authenticated;
revoke all on function torneo_participaciones_abiertas(uuid) from public, anon, authenticated;
revoke all on function torneo_exigir_sesion() from public, anon, authenticated;
revoke all on function torneo_propio(uuid) from public, anon, authenticated;
revoke all on function torneo_totalizar_periodo(date, date) from public, anon, authenticated;
revoke all on function torneo_totales(uuid) from public, anon, authenticated;
revoke all on function torneo_cerrar(uuid) from public, anon, authenticated;
revoke all on function torneo_cerrar_vencidos(uuid) from public, anon, authenticated;
revoke all on function torneo_cerrar_vencidos_global(int) from public, anon, authenticated;
revoke all on function torneo_antes_de_anular() from public, anon, authenticated;
revoke all on function torneo_antes_de_baja() from public, anon, authenticated;
revoke all on function torneo_organizacion_huerfana() from public, anon, authenticated;
revoke all on function torneo_resumen(torneos) from public, anon, authenticated;
revoke all on function torneo_filas(torneos, boolean) from public, anon, authenticated;

revoke all on function torneo_invitacion(text) from public;
grant execute on function torneo_invitacion(text) to anon, authenticated;
revoke all on function torneo_ver(uuid) from public, anon;
revoke all on function torneo_mis() from public, anon;
revoke all on function torneo_crear(text, text, date) from public, anon;
revoke all on function torneo_unirse(text) from public, anon;
revoke all on function torneo_salir(uuid) from public, anon;
revoke all on function torneo_quitar(uuid, uuid) from public, anon;
revoke all on function torneo_desbloquear(uuid, uuid) from public, anon;
revoke all on function torneo_transferir(uuid, uuid) from public, anon;
revoke all on function torneo_renombrar(uuid, text) from public, anon;
revoke all on function torneo_inscripciones(uuid, boolean) from public, anon;
revoke all on function torneo_renovar_enlace(uuid) from public, anon;
revoke all on function torneo_cancelar(uuid) from public, anon;
revoke all on function yump_mi_vitrina() from public, anon;
grant execute on function torneo_ver(uuid), torneo_mis(), torneo_crear(text, text, date), torneo_unirse(text), torneo_salir(uuid),
  torneo_quitar(uuid, uuid), torneo_desbloquear(uuid, uuid), torneo_transferir(uuid, uuid), torneo_renombrar(uuid, text),
  torneo_inscripciones(uuid, boolean), torneo_renovar_enlace(uuid), torneo_cancelar(uuid), yump_mi_vitrina() to authenticated;
