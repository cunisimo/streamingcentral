-- «Yump Play» · Mundialito Yump: mundiales de 16 películas o series votados por la comunidad.
-- Reglas APROBADAS por el dueño el 13/12/2026, con la resolución por SORTEO aprobada ese mismo
-- día (reemplaza prórrogas y cruces pendientes; docs/yump-play/MUNDIALITO.md §1).
--
-- 🔴 SÓLO LOCAL POR AHORA. NO APLICAR EN PRODUCCIÓN SIN AUTORIZACIÓN DEL DUEÑO.
-- ADITIVA: tablas y funciones nuevas, más `create or replace` de `juegos_estado()` con la
-- MISMA firma (suma la clave `mundialito`; los permisos se vuelven a declarar). Depende de
-- 007 (`is_admin_mfa`), 026/029/032 (`juegos_estado` y sus ayudas).
--
-- ============================================================================
-- REGLAS
-- ============================================================================
--   - 16 títulos elegidos por Yump. Octavos, cuartos, semifinales y final.
--   - 48 h por ronda. Todos los cruces de una ronda abren y cierran juntos: 8 días en total.
--   - Votar exige sesión. Un voto por cuenta y por cruce (clave primaria), sin cambios.
--     Sin sesión se puede consultar todo.
--   - Después de votar se ven los porcentajes parciales; al cerrar el cruce, cantidades y
--     porcentajes finales.
--   - Al cierre, el título con más votos avanza. Si empatan (con votos) o no hubo ningún voto,
--     se SORTEA automáticamente entre los dos: aleatoriedad segura (`gen_random_bytes`, de
--     pgcrypto), UNA sola vez, registrada en el cruce con su motivo (`empate` o `sin_votos`).
--     No hay prórrogas, cruces pendientes ni reaperturas.
--   - Ningún cierre queda sin resolver, así que la ronda siguiente abre con todos los cruces
--     anteriores resueltos y dura sus 48 h completas desde el cierre de la anterior.
--   - Ganan los títulos: no hay puntos, premios ni insignias para las personas.
--
-- ============================================================================
-- CIRCUITO EDITORIAL
-- ============================================================================
--   borrador → (datos + 16 títulos en orden + fecha de comienzo) → programado → en juego → terminado.
--   Circuito APROBADO por el dueño el 13/12/2026 (docs/yump-play/MUNDIALITO.md §6):
--   - Sólo en BORRADOR se editan nombre, temática, descripción, portada, títulos y orden del
--     cuadro (las posiciones 1-2 forman el cruce 1, 3-4 el cruce 2, etc.). Para cambiar un
--     mundial programado hay que desprogramarlo (vuelve a borrador, sin fecha).
--   - Programar exige nombre, temática, 16 títulos y una fecha futura (la descripción es
--     opcional); crea los 15 cruces.
--   - CANCELAR (con motivo obligatorio): antes del comienzo o EN CURSO. En curso detiene los
--     votos, conserva votos y cruces resueltos y se muestra «Cancelado» con el motivo, sin
--     campeona. Un mundial terminado no se cancela: conserva su resultado.
--   - RETIRAR de la vista pública (reversible): sólo terminado o cancelado (uno en curso primero
--     se cancela). Lo oculta de listas y pantallas; el enlace directo dice que no está
--     disponible. Restaurarlo no reanuda un cancelado.
--   - DUPLICAR: borrador nuevo con datos, portada, participantes y cuadro; sin fechas, votos,
--     resultados, sorteos ni campeona.
--   - Desde el comienzo los participantes, el cuadro y los votos no se editan: lo impiden
--     TRIGGERS, no la buena conducta de las funciones (valen también para un `security definer`
--     o un pedido directo).
--   - No existe ninguna función para elegir al ganador de un cruce ni para reabrirlo.
--
-- ============================================================================
-- CÓMO SE RESUELVE (sin pg_cron, como los torneos de 028)
-- ============================================================================
-- `mundialito_resolver` corre AL CONSULTAR: cualquier lectura o voto resuelve primero los
-- cruces vencidos del mundial que toca y hasta 20 mundiales vencidos más (barrido global).
-- El RESULTADO NO DEPENDE DE CUÁNDO SE RESUELVE: cuenta los votos anteriores al cierre y la
-- ronda siguiente abre en el momento LÓGICO (el último cierre de la ronda anterior), no en el
-- de la consulta. Votar y resolver se excluyen con un candado por mundial: los votos toman la
-- versión COMPARTIDA (no se frenan entre sí) y la resolución la EXCLUSIVA (espera a que los
-- votos en curso terminen y los siguientes ven el cruce ya resuelto).
-- El SORTEO NO SE REPITE: se hace dentro del candado exclusivo, sobre una fila bloqueada que
-- todavía está en `votacion`; quien llega después (otra resolución simultánea, una recarga,
-- un reintento) ya la ve `resuelto` y no la toca, y el trigger de cruces rechaza cualquier
-- cambio a un cruce resuelto.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table if not exists mundialito_config (
  id boolean primary key default true check (id),
  -- Interruptor público del juego. Nace APAGADO: se enciende por SQL, sin deploy ni AAB.
  activo boolean not null default false,
  actualizado_en timestamptz not null default now()
);
insert into mundialito_config (id) values (true) on conflict (id) do nothing;

create table if not exists mundiales (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 3 and 60 and nombre = btrim(nombre) and nombre !~ '[[:cntrl:]]'),
  tema text not null default '' check (char_length(tema) <= 30 and tema = btrim(tema) and tema !~ '[[:cntrl:]]'),
  bajada text not null default '' check (char_length(bajada) <= 160 and bajada = btrim(bajada) and bajada !~ '[[:cntrl:]]'),
  -- Imagen de portada: null = mosaico automático con los primeros pósters; 'ilustracion' = la
  -- ilustración de Mundialito; o el path de TMDB de la imagen de fondo de un participante.
  portada text check (portada is null or portada = 'ilustracion' or portada ~ '^/[A-Za-z0-9_.-]{1,80}\.(jpg|jpeg|png|webp)$'),
  estado text not null default 'borrador' check (estado in ('borrador', 'programado', 'cancelado')),
  inicio timestamptz,
  programado_en timestamptz,
  cancelado_en timestamptz,
  -- Motivo público de la cancelación (obligatorio al cancelar).
  motivo_cancelacion text check (motivo_cancelacion is null or (char_length(motivo_cancelacion) between 3 and 200
    and motivo_cancelacion = btrim(motivo_cancelacion) and motivo_cancelacion !~ '[[:cntrl:]]')),
  terminado_en timestamptz,
  -- Retirado de la vista pública (reversible). No cambia el estado ni los registros.
  oculto boolean not null default false,
  oculto_en timestamptz,
  creado_por uuid references auth.users (id) on delete set null,
  creado_en timestamptz not null default clock_timestamp(),
  actualizado_en timestamptz not null default clock_timestamp(),
  check (estado <> 'programado' or (inicio is not null and programado_en is not null)),
  check ((estado = 'cancelado') = (cancelado_en is not null)),
  check ((estado = 'cancelado') = (motivo_cancelacion is not null)),
  check (oculto = (oculto_en is not null)),
  check (not oculto or estado = 'cancelado' or terminado_en is not null),
  check (terminado_en is null or estado = 'programado')
);
create index if not exists mundiales_vigentes on mundiales (inicio) where estado = 'programado' and terminado_en is null;

create table if not exists mundial_titulos (
  mundial_id uuid not null references mundiales (id) on delete cascade,
  -- Lugar en el cuadro: 1-2 = cruce 1 de octavos, 3-4 = cruce 2, …, 15-16 = cruce 8.
  posicion smallint not null check (posicion between 1 and 16),
  tipo text not null check (tipo in ('movie', 'tv')),
  tmdb_id integer not null check (tmdb_id > 0),
  titulo text not null check (char_length(titulo) between 1 and 120 and titulo !~ '[[:cntrl:]]'),
  anio smallint check (anio between 1880 and 2100),
  poster text check (poster ~ '^/[A-Za-z0-9_.-]{1,80}\.(jpg|jpeg|png|webp)$'),
  -- Imagen de fondo (backdrop) de TMDB: candidata a portada del mundial.
  fondo text check (fondo ~ '^/[A-Za-z0-9_.-]{1,80}\.(jpg|jpeg|png|webp)$'),
  primary key (mundial_id, posicion),
  unique (mundial_id, tipo, tmdb_id)
);

create table if not exists mundial_cruces (
  id uuid primary key default gen_random_uuid(),
  mundial_id uuid not null references mundiales (id) on delete cascade,
  ronda smallint not null check (ronda between 1 and 4),
  numero smallint not null check (numero >= 1 and numero <= (16 >> ronda)),
  -- Posiciones (mundial_titulos.posicion) de los dos lados; null mientras se definen.
  a smallint check (a between 1 and 16),
  b smallint check (b between 1 and 16),
  --   espera    · faltan los lados (la ronda anterior no terminó)
  --   votacion  · lados definidos; se vota entre `abre` y `cierra`
  --   resuelto  · ganador definido (por votos o por sorteo)
  fase text not null default 'espera' check (fase in ('espera', 'votacion', 'resuelto')),
  abre timestamptz,
  cierra timestamptz,
  votos_a integer check (votos_a >= 0),
  votos_b integer check (votos_b >= 0),
  ganador smallint,
  resolucion text check (resolucion in ('votos', 'sorteo')),
  -- Sorteo registrado: { motivo: empate | sin_votos, valor, regla, en }. Sólo con
  -- resolucion = 'sorteo', y sólo cuando los votos quedaron iguales (0 a 0 incluido).
  sorteo jsonb,
  resuelto_en timestamptz,
  unique (mundial_id, ronda, numero),
  check (a is null or b is null or a <> b),
  check ((fase = 'espera') = (a is null or b is null)),
  check (fase = 'espera' or (abre is not null and cierra is not null and cierra > abre)),
  check ((fase = 'resuelto') = (ganador is not null)),
  check (ganador is null or ganador = a or ganador = b),
  check ((fase = 'resuelto') = (resolucion is not null and resuelto_en is not null and votos_a is not null and votos_b is not null)),
  check ((resolucion = 'sorteo') = (sorteo is not null)),
  check (resolucion is distinct from 'votos' or votos_a <> votos_b),
  check (resolucion is distinct from 'sorteo' or (votos_a = votos_b
    and sorteo ->> 'motivo' = case when votos_a = 0 then 'sin_votos' else 'empate' end))
);
create index if not exists mundial_cruces_vencibles on mundial_cruces (cierra) where fase = 'votacion';

create table if not exists mundial_votos (
  cruce_id uuid not null references mundial_cruces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  lado text not null check (lado in ('a', 'b')),
  votado_en timestamptz not null default clock_timestamp(),
  primary key (cruce_id, user_id)
);
create index if not exists mundial_votos_usuario on mundial_votos (user_id);

alter table mundialito_config enable row level security;
alter table mundiales enable row level security;
alter table mundial_titulos enable row level security;
alter table mundial_cruces enable row level security;
alter table mundial_votos enable row level security;
revoke all on mundialito_config, mundiales, mundial_titulos, mundial_cruces, mundial_votos from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ayudas
-- ---------------------------------------------------------------------------
-- El reloj del juego. Las baterías LOCALES lo reemplazan por uno fijo; Producción usa éste.
create or replace function mundialito_ahora() returns timestamptz
language sql volatile as $$ select clock_timestamp() $$;

create or replace function mundialito_duracion_ronda() returns interval language sql immutable as $$ select interval '48 hours' $$;

create or replace function mundialito_candado(p_mundial uuid, p_exclusivo boolean) returns void
language plpgsql as $$
begin
  if p_exclusivo then perform pg_advisory_xact_lock(hashtext('mundialito'), hashtext(p_mundial::text));
  else perform pg_advisory_xact_lock_shared(hashtext('mundialito'), hashtext(p_mundial::text)); end if;
end $$;

-- Porcentaje entero del lado A; el de B es el complemento (suman 100).
create or replace function mundialito_pct(p_a int, p_b int) returns int
language sql immutable as $$ select case when coalesce(p_a, 0) + coalesce(p_b, 0) = 0 then null else round(100.0 * p_a / (p_a + p_b))::int end $$;

create or replace function mundialito_texto(p text, p_max int, p_min int, p_err text) returns text
language plpgsql immutable as $$
declare n text := btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g'));
begin
  if char_length(n) not between p_min and p_max or n ~ '[[:cntrl:]]' then raise exception '%', p_err using errcode = '22023'; end if;
  return n;
end $$;

create or replace function mundialito_exigir_admin() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_admin_mfa() then raise exception 'mundialito_sin_permiso' using errcode = '42501'; end if;
  return auth.uid();
end $$;

-- Fase pública del mundial (derivada): borrador | programado | en_juego | terminado | cancelado.
create or replace function mundialito_fase(m mundiales) returns text
language sql stable as $$
  select case
    when m.estado = 'cancelado' then 'cancelado'
    when m.estado = 'borrador' then 'borrador'
    when m.terminado_en is not null then 'terminado'
    when mundialito_ahora() < m.inicio then 'programado'
    else 'en_juego' end
$$;

-- Se puede editar (datos, títulos, orden): sólo en borrador. Un programado se desprograma antes.
create or replace function mundialito_editable(m mundiales) returns boolean
language sql stable as $$
  select m.estado = 'borrador'
$$;

-- Cancelado DESPUÉS del comienzo: es el único cancelado que el público llegó a ver.
create or replace function mundialito_cancelado_en_curso(m mundiales) returns boolean
language sql stable as $$
  select m.estado = 'cancelado' and m.inicio is not null and m.cancelado_en >= m.inicio
$$;

-- ---------------------------------------------------------------------------
-- Inmutabilidad (triggers): lo que el comienzo congela
-- ---------------------------------------------------------------------------
create or replace function mundialito_bloqueo_titulos() returns trigger
language plpgsql as $$
declare m mundiales;
begin
  select * into m from mundiales where id = coalesce(new.mundial_id, old.mundial_id);
  -- Borrar el mundial entero (cascada) sólo pasa en borrador: ver mundialito_bloqueo_mundial.
  if m.id is not null and not mundialito_editable(m) then
    raise exception 'mundialito_congelado' using errcode = '55000', detail = 'Los títulos se editan sólo antes del comienzo.';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists mundialito_bloqueo_titulos on mundial_titulos;
create trigger mundialito_bloqueo_titulos before insert or update or delete on mundial_titulos
  for each row execute function mundialito_bloqueo_titulos();

create or replace function mundialito_bloqueo_mundial() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.estado <> 'borrador' then raise exception 'mundialito_congelado' using errcode = '55000', detail = 'Sólo se borra un borrador.'; end if;
    return old;
  end if;
  -- Ya empezado: el comienzo y los textos quedan fijos. Sólo puede escribirse el final
  -- (terminado_en, una vez), la cancelación (si no terminó) y el retiro de la vista pública.
  if old.estado = 'programado' and mundialito_ahora() >= old.inicio then
    if new.inicio is distinct from old.inicio
       or new.nombre is distinct from old.nombre or new.tema is distinct from old.tema or new.bajada is distinct from old.bajada
       or new.portada is distinct from old.portada or new.programado_en is distinct from old.programado_en
       or (old.terminado_en is not null and new.terminado_en is distinct from old.terminado_en)
       or (new.estado is distinct from old.estado and not (new.estado = 'cancelado' and old.terminado_en is null and new.terminado_en is null)) then
      raise exception 'mundialito_congelado' using errcode = '55000', detail = 'El mundial ya empezó.';
    end if;
  end if;
  -- Cancelado: sólo se puede retirar o volver a mostrar. No se reanuda ni se reprograma.
  if old.estado = 'cancelado'
     and (to_jsonb(new) - 'oculto' - 'oculto_en' - 'actualizado_en') is distinct from (to_jsonb(old) - 'oculto' - 'oculto_en' - 'actualizado_en') then
    raise exception 'mundialito_congelado' using errcode = '55000', detail = 'El mundial está cancelado.';
  end if;
  return new;
end $$;
drop trigger if exists mundialito_bloqueo_mundial on mundiales;
create trigger mundialito_bloqueo_mundial before update or delete on mundiales
  for each row execute function mundialito_bloqueo_mundial();

create or replace function mundialito_bloqueo_cruces() returns trigger
language plpgsql as $$
declare m mundiales;
begin
  select * into m from mundiales where id = coalesce(new.mundial_id, old.mundial_id);
  if tg_op = 'DELETE' then
    -- Sólo al volver a borrador antes del comienzo, o en cascada de un borrador.
    if m.id is not null and not (m.estado = 'programado' and mundialito_ahora() < m.inicio) and m.estado <> 'borrador' then
      raise exception 'mundialito_congelado' using errcode = '55000', detail = 'El cuadro ya empezó.';
    end if;
    return old;
  end if;
  if m.estado = 'cancelado' then
    raise exception 'mundialito_congelado' using errcode = '55000', detail = 'El mundial está cancelado.';
  end if;
  if tg_op = 'INSERT' then
    if not mundialito_editable(m) then raise exception 'mundialito_congelado' using errcode = '55000', detail = 'Los cruces se crean al programar.'; end if;
    return new;
  end if;
  -- Un ganador sólo lo escribe la resolución automática (marca de la transacción), nunca
  -- una actualización suelta: no hay forma de «elegir» el ganador de un cruce.
  if new.ganador is not null and old.ganador is null and current_setting('mundialito.resolviendo', true) is distinct from 'si' then
    raise exception 'mundialito_ganador_manual' using errcode = '42501', detail = 'El ganador lo define la votación.';
  end if;
  -- Un lado definido no se cambia nunca; un ganador tampoco.
  if (old.a is not null and new.a is distinct from old.a) or (old.b is not null and new.b is distinct from old.b)
     or new.ronda <> old.ronda or new.numero <> old.numero or new.mundial_id <> old.mundial_id
     or (old.ganador is not null and new.ganador is distinct from old.ganador)
     or (old.fase = 'resuelto' and new is distinct from old) then
    raise exception 'mundialito_congelado' using errcode = '55000', detail = 'El cuadro no se edita.';
  end if;
  return new;
end $$;
drop trigger if exists mundialito_bloqueo_cruces on mundial_cruces;
create trigger mundialito_bloqueo_cruces before insert or update or delete on mundial_cruces
  for each row execute function mundialito_bloqueo_cruces();

-- Los votos no se modifican ni se borran (salvo por la baja de la cuenta, en cascada).
create or replace function mundialito_bloqueo_votos() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then raise exception 'mundialito_voto_definitivo' using errcode = '55000'; end if;
  return old;
end $$;
drop trigger if exists mundialito_bloqueo_votos on mundial_votos;
create trigger mundialito_bloqueo_votos before update on mundial_votos
  for each row execute function mundialito_bloqueo_votos();

-- ---------------------------------------------------------------------------
-- Resolución automática
-- ---------------------------------------------------------------------------
-- Resuelve todo lo vencido de UN mundial, en cascada (si nadie consultó durante días, una
-- ronda siguiente puede haber vencido también). Devuelve cuántos cambios hizo.
create or replace function mundialito_resolver(p_mundial uuid) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c mundial_cruces; m mundiales; va int; vb int; ahora timestamptz; cambios int := 0;
  valor bigint; gan smallint; r int; desde timestamptz; pend int; vuelta int := 0;
begin
  -- Nada vencido: no se toma el candado exclusivo (no frena a los votos).
  if not exists (select 1 from mundial_cruces where mundial_id = p_mundial and fase = 'votacion' and cierra <= mundialito_ahora()) then
    return 0;
  end if;
  perform mundialito_candado(p_mundial, true);
  select * into m from mundiales where id = p_mundial;
  if m.estado <> 'programado' or m.terminado_en is not null then return 0; end if;
  perform set_config('mundialito.resolviendo', 'si', true);
  loop
    vuelta := vuelta + 1;
    exit when vuelta > 20;
    ahora := mundialito_ahora();
    c := null;
    -- Con el candado exclusivo tomado, lo que sigue en `votacion` no lo resolvió nadie: una
    -- resolución simultánea que llegó antes ya lo dejó `resuelto` y acá no aparece.
    select * into c from mundial_cruces
     where mundial_id = p_mundial and fase = 'votacion' and cierra <= ahora
     order by ronda, cierra, numero limit 1 for update;
    exit when c.id is null;
    select count(*) filter (where lado = 'a' and votado_en < c.cierra), count(*) filter (where lado = 'b' and votado_en < c.cierra)
      into va, vb from mundial_votos where cruce_id = c.id;
    if va <> vb then
      update mundial_cruces set fase = 'resuelto', votos_a = va, votos_b = vb, ganador = case when va > vb then c.a else c.b end,
        resolucion = 'votos', resuelto_en = c.cierra where id = c.id;
    else
      -- Empate con votos o ningún voto: sorteo con aleatoriedad segura, una sola vez.
      valor := ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint;
      gan := case when valor % 2 = 0 then c.a else c.b end;
      update mundial_cruces set fase = 'resuelto', votos_a = va, votos_b = vb, ganador = gan, resolucion = 'sorteo',
        sorteo = jsonb_build_object('motivo', case when va = 0 then 'sin_votos' else 'empate' end, 'valor', valor,
                   'regla', 'par: primer título; impar: segundo título', 'en', ahora),
        resuelto_en = c.cierra where id = c.id;
    end if;
    -- ¿Terminó la ronda? La siguiente abre en el cierre lógico de ésta, con sus 48 h completas.
    r := c.ronda;
    select count(*) filter (where fase <> 'resuelto'), max(resuelto_en) into pend, desde from mundial_cruces where mundial_id = p_mundial and ronda = r;
    if pend = 0 then
      if r = 4 then
        update mundiales set terminado_en = desde where id = p_mundial;
      else
        update mundial_cruces n set
          a = (select ganador from mundial_cruces x where x.mundial_id = p_mundial and x.ronda = r and x.numero = n.numero * 2 - 1),
          b = (select ganador from mundial_cruces x where x.mundial_id = p_mundial and x.ronda = r and x.numero = n.numero * 2),
          fase = 'votacion', abre = desde, cierra = desde + mundialito_duracion_ronda()
         where n.mundial_id = p_mundial and n.ronda = r + 1 and n.fase = 'espera';
      end if;
    end if;
    cambios := cambios + 1;
  end loop;
  perform set_config('mundialito.resolviendo', '', true);
  return cambios;
end $$;

-- Barrido global acotado: los mundiales con algo vencido, los más viejos primero.
create or replace function mundialito_resolver_vencidos(p_limite int default 20) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare id_m uuid; total int := 0;
begin
  for id_m in
    select c.mundial_id from mundial_cruces c join mundiales m on m.id = c.mundial_id
     where c.fase = 'votacion' and c.cierra <= mundialito_ahora() and m.estado = 'programado' and m.terminado_en is null
     group by c.mundial_id order by min(c.cierra) limit greatest(1, least(p_limite, 50))
  loop
    total := total + mundialito_resolver(id_m);
  end loop;
  return total;
end $$;

-- ---------------------------------------------------------------------------
-- Votar
-- ---------------------------------------------------------------------------
create or replace function mundialito_votar(p_cruce uuid, p_lado text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := auth.uid(); c mundial_cruces; m mundiales; ahora timestamptz; n int; previo text;
begin
  if yo is null then raise exception 'mundialito_sin_sesion' using errcode = '28000'; end if;
  if p_lado is null or p_lado not in ('a', 'b') then raise exception 'mundialito_lado_invalido' using errcode = '22023'; end if;
  select * into c from mundial_cruces where id = p_cruce;
  if not found then raise exception 'mundialito_inexistente' using errcode = 'P0002'; end if;
  select * into m from mundiales where id = c.mundial_id;
  if m.estado = 'cancelado' and mundialito_visible(m) then raise exception 'mundialito_cancelado' using errcode = '55000'; end if;
  if m.estado <> 'programado' or m.oculto or not coalesce((select activo from mundialito_config), false) and not is_admin_mfa() then
    raise exception 'mundialito_inexistente' using errcode = 'P0002';
  end if;
  -- Primero lo vencido (puede resolver este mismo cruce), después el candado compartido.
  perform mundialito_resolver(c.mundial_id);
  perform mundialito_candado(c.mundial_id, false);
  -- Con el candado: una cancelación que entró antes ya detuvo los votos.
  select * into m from mundiales where id = c.mundial_id;
  if m.estado = 'cancelado' then raise exception 'mundialito_cancelado' using errcode = '55000'; end if;
  select * into c from mundial_cruces where id = p_cruce;
  ahora := mundialito_ahora();
  select lado into previo from mundial_votos where cruce_id = p_cruce and user_id = yo;
  if previo is not null then
    return jsonb_build_object('resultado', 'ya_votado', 'lado', previo);
  end if;
  if c.fase <> 'votacion' or ahora < c.abre or ahora >= c.cierra then
    raise exception 'mundialito_cruce_cerrado' using errcode = '55000';
  end if;
  insert into mundial_votos (cruce_id, user_id, lado, votado_en)
  values (p_cruce, yo, p_lado, ahora)
  on conflict (cruce_id, user_id) do nothing;
  get diagnostics n = row_count;
  if n = 0 then
    select lado into previo from mundial_votos where cruce_id = p_cruce and user_id = yo;
    return jsonb_build_object('resultado', 'ya_votado', 'lado', previo);
  end if;
  return jsonb_build_object('resultado', 'registrado', 'lado', p_lado);
end $$;

-- ---------------------------------------------------------------------------
-- Lecturas públicas
-- ---------------------------------------------------------------------------
-- Un título del cuadro, como objeto.
create or replace function mundialito_titulo_json(p_mundial uuid, p_pos smallint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when p_pos is null then null else (
    select jsonb_build_object('pos', t.posicion, 'tipo', t.tipo, 'tmdb_id', t.tmdb_id, 'titulo', t.titulo, 'anio', t.anio, 'poster', t.poster)
      from mundial_titulos t where t.mundial_id = p_mundial and t.posicion = p_pos) end
$$;

-- Un cruce tal como lo puede ver quien consulta: conteos y porcentajes finales sólo al
-- resolverse; los parciales sólo a quien ya votó; nunca a quien no votó un cruce abierto.
create or replace function mundialito_cruce_json(c mundial_cruces, p_yo uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare mio text; va int; vb int; pa int; ahora timestamptz := mundialito_ahora(); abierto boolean;
begin
  if p_yo is not null then select lado into mio from mundial_votos where cruce_id = c.id and user_id = p_yo; end if;
  abierto := c.fase = 'votacion' and ahora >= c.abre and ahora < c.cierra
    and (select estado from mundiales where id = c.mundial_id) = 'programado';
  if c.fase = 'resuelto' then va := c.votos_a; vb := c.votos_b;
  elsif mio is not null and c.fase = 'votacion' then
    select count(*) filter (where lado = 'a'), count(*) filter (where lado = 'b') into va, vb from mundial_votos where cruce_id = c.id;
  end if;
  pa := mundialito_pct(va, vb);
  return jsonb_build_object(
    'id', c.id, 'ronda', c.ronda, 'numero', c.numero, 'a', c.a, 'b', c.b,
    'fase', c.fase, 'abierto', abierto, 'abre', c.abre, 'cierra', c.cierra,
    'mi_voto', mio,
    'pct_a', pa, 'pct_b', case when pa is null then null else 100 - pa end,
    'parcial', c.fase <> 'resuelto' and pa is not null,
    'votos_a', case when c.fase = 'resuelto' then c.votos_a end,
    'votos_b', case when c.fase = 'resuelto' then c.votos_b end,
    'ganador', c.ganador, 'resolucion', c.resolucion,
    'sorteo', case when c.resolucion = 'sorteo' then c.sorteo end,
    'resuelto_en', c.resuelto_en);
end $$;

-- Resumen de un mundial para las tarjetas (portada, ganadores, mis votos).
create or replace function mundialito_resumen_json(m mundiales, p_yo uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ronda_act int; cierra_act timestamptz; total int; votados int; f mundial_cruces; arte jsonb;
begin
  select min(ronda) into ronda_act from mundial_cruces where mundial_id = m.id and fase <> 'resuelto';
  -- Cancelado: `ronda` es donde se detuvo; no hay cierre ni nada para votar.
  if ronda_act is not null and m.estado = 'programado' then
    select max(cierra), count(*), count(v.user_id)
      into cierra_act, total, votados
      from mundial_cruces c left join mundial_votos v on v.cruce_id = c.id and v.user_id = p_yo
     where c.mundial_id = m.id and c.ronda = ronda_act and c.fase <> 'espera';
  end if;
  select jsonb_agg(p.poster order by p.posicion) into arte from (
    select posicion, poster from mundial_titulos where mundial_id = m.id and poster is not null order by posicion limit 4) p;
  select * into f from mundial_cruces where mundial_id = m.id and ronda = 4;
  return jsonb_build_object(
    'id', m.id, 'nombre', m.nombre, 'tema', m.tema, 'bajada', m.bajada, 'fase', mundialito_fase(m),
    'inicio', m.inicio, 'terminado_en', m.terminado_en, 'arte', coalesce(arte, '[]'::jsonb), 'portada', m.portada,
    'cancelado_en', case when m.estado = 'cancelado' then m.cancelado_en end,
    'motivo_cancelacion', case when m.estado = 'cancelado' then m.motivo_cancelacion end,
    'ronda', ronda_act, 'cierra', cierra_act,
    -- Pendientes de quien consulta en la ronda actual (cruces abiertos que no votó).
    'total_ronda', total, 'votados_ronda', votados,
    -- Cruces de la ronda actual que se pueden votar AHORA (para cualquiera: con sesión o sin ella).
    'abiertos', case when ronda_act is null or m.estado <> 'programado' then 0 else (
      select count(*) from mundial_cruces c where c.mundial_id = m.id and c.ronda = ronda_act and c.fase = 'votacion'
         and mundialito_ahora() >= c.abre and mundialito_ahora() < c.cierra) end,
    'faltan', case when p_yo is null or ronda_act is null or m.estado <> 'programado' then null else (
      select count(*) from mundial_cruces c where c.mundial_id = m.id and c.ronda = ronda_act and c.fase = 'votacion'
         and mundialito_ahora() >= c.abre and mundialito_ahora() < c.cierra
         and not exists (select 1 from mundial_votos v where v.cruce_id = c.id and v.user_id = p_yo)) end,
    'campeon', case when m.terminado_en is not null then mundialito_titulo_json(m.id, f.ganador) end,
    'final', case when m.terminado_en is not null then jsonb_build_object(
      'cruce', f.id, 'rival', mundialito_titulo_json(m.id, case when f.ganador = f.a then f.b else f.a end),
      'pct_ganador', case when f.ganador = f.a then mundialito_pct(f.votos_a, f.votos_b) else 100 - mundialito_pct(f.votos_a, f.votos_b) end,
      'votos_ganador', case when f.ganador = f.a then f.votos_a else f.votos_b end,
      'votos_rival', case when f.ganador = f.a then f.votos_b else f.votos_a end,
      'resolucion', f.resolucion, 'motivo_sorteo', f.sorteo ->> 'motivo') end);
end $$;

-- Lo que ve el público: empezado (en curso o terminado) o cancelado en curso, y no retirado.
create or replace function mundialito_visible(m mundiales) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select not m.oculto
     and ((m.estado = 'programado' and mundialito_ahora() >= m.inicio) or mundialito_cancelado_en_curso(m))
     and (coalesce((select activo from mundialito_config), false) or is_admin_mfa())
$$;

create or replace function mundialito_portada() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := auth.uid(); vig jsonb; fin jsonb; can jsonb;
begin
  perform mundialito_resolver_vencidos(20);
  select coalesce(jsonb_agg(mundialito_resumen_json(m, yo) order by m.inicio desc), '[]'::jsonb) into vig
    from mundiales m where mundialito_visible(m) and m.estado = 'programado' and m.terminado_en is null;
  select coalesce(jsonb_agg(mundialito_resumen_json(m, yo) order by m.terminado_en desc), '[]'::jsonb) into fin
    from mundiales m where mundialito_visible(m) and m.terminado_en is not null;
  select coalesce(jsonb_agg(mundialito_resumen_json(m, yo) order by m.cancelado_en desc), '[]'::jsonb) into can
    from mundiales m where mundialito_visible(m) and m.estado = 'cancelado';
  return jsonb_build_object('activo', coalesce((select activo from mundialito_config), false), 'ahora', mundialito_ahora(),
    'sesion', yo is not null, 'vigentes', vig, 'terminados', fin, 'cancelados', can);
end $$;

create or replace function mundialito_ver(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := auth.uid(); m mundiales; titulos jsonb; cruces jsonb;
begin
  perform mundialito_resolver(p_id);
  perform mundialito_resolver_vencidos(5);
  select * into m from mundiales where id = p_id;
  -- Retirado de la vista pública: el enlace directo dice que no está disponible.
  if found and m.oculto then raise exception 'mundialito_no_disponible' using errcode = 'P0002'; end if;
  if not found or not mundialito_visible(m) then raise exception 'mundialito_inexistente' using errcode = 'P0002'; end if;
  select jsonb_agg(mundialito_titulo_json(m.id, t.posicion) order by t.posicion) into titulos from mundial_titulos t where t.mundial_id = m.id;
  select jsonb_agg(mundialito_cruce_json(c, yo) order by c.ronda, c.numero) into cruces from mundial_cruces c where c.mundial_id = m.id;
  return mundialito_resumen_json(m, yo) || jsonb_build_object('ahora', mundialito_ahora(), 'sesion', yo is not null, 'titulos', titulos, 'cruces', cruces);
end $$;

-- Mis votos: los mundiales donde votó quien consulta, con cada voto y cómo le fue.
create or replace function mundialito_mis_votos() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := auth.uid(); res jsonb;
begin
  if yo is null then return jsonb_build_object('sesion', false, 'mundiales', '[]'::jsonb); end if;
  perform mundialito_resolver_vencidos(20);
  select coalesce(jsonb_agg(mundialito_resumen_json(m, yo) || jsonb_build_object('ultimo', x.ultimo, 'votos', x.votos)
           order by m.terminado_en is not null, x.ultimo desc), '[]'::jsonb) into res
    from (
      select c.mundial_id, max(v.votado_en) as ultimo,
             jsonb_agg(jsonb_build_object(
               'cruce', mundialito_cruce_json(c, yo),
               'elegido', mundialito_titulo_json(c.mundial_id, case when v.lado = 'a' then c.a else c.b end),
               'rival', mundialito_titulo_json(c.mundial_id, case when v.lado = 'a' then c.b else c.a end))
               order by c.ronda desc, c.numero) as votos
        from mundial_votos v join mundial_cruces c on c.id = v.cruce_id
       where v.user_id = yo
       group by c.mundial_id) x
    join mundiales m on m.id = x.mundial_id
   where mundialito_visible(m);
  return jsonb_build_object('sesion', true, 'mundiales', res);
end $$;

-- ---------------------------------------------------------------------------
-- Panel editorial (admin + segundo factor)
-- ---------------------------------------------------------------------------
create or replace function mundialito_admin_json(m mundiales) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', m.id, 'nombre', m.nombre, 'tema', m.tema, 'bajada', m.bajada, 'portada', m.portada, 'estado', m.estado, 'fase', mundialito_fase(m),
    'inicio', m.inicio, 'programado_en', m.programado_en, 'terminado_en', m.terminado_en, 'creado_en', m.creado_en,
    'actualizado_en', m.actualizado_en, 'editable', mundialito_editable(m),
    'cancelado_en', m.cancelado_en, 'motivo_cancelacion', m.motivo_cancelacion, 'cancelado_en_curso', mundialito_cancelado_en_curso(m),
    'oculto', m.oculto, 'oculto_en', m.oculto_en,
    'titulos', coalesce((select jsonb_agg(jsonb_build_object('pos', t.posicion, 'tipo', t.tipo, 'tmdb_id', t.tmdb_id, 'titulo', t.titulo, 'anio', t.anio, 'poster', t.poster, 'fondo', t.fondo) order by t.posicion)
                 from mundial_titulos t where t.mundial_id = m.id), '[]'::jsonb),
    'cruces', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'ronda', c.ronda, 'numero', c.numero, 'a', c.a, 'b', c.b, 'fase', c.fase,
                 'abre', c.abre, 'cierra', c.cierra, 'ganador', c.ganador, 'resolucion', c.resolucion, 'sorteo', c.sorteo,
                 'votos_a', coalesce(c.votos_a, (select count(*) from mundial_votos v where v.cruce_id = c.id and v.lado = 'a')),
                 'votos_b', coalesce(c.votos_b, (select count(*) from mundial_votos v where v.cruce_id = c.id and v.lado = 'b'))) order by c.ronda, c.numero)
                 from mundial_cruces c where c.mundial_id = m.id), '[]'::jsonb),
    'sorteos', (select count(*) from mundial_cruces c where c.mundial_id = m.id and c.resolucion = 'sorteo'))
$$;

create or replace function mundialito_admin_lista() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform mundialito_exigir_admin();
  perform mundialito_resolver_vencidos(50);
  return jsonb_build_object('activo', (select activo from mundialito_config), 'ahora', mundialito_ahora(),
    'mundiales', coalesce((select jsonb_agg(mundialito_admin_json(m) order by m.creado_en desc) from mundiales m), '[]'::jsonb));
end $$;

create or replace function mundialito_admin_ver(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m mundiales;
begin
  perform mundialito_exigir_admin();
  perform mundialito_resolver(p_id);
  select * into m from mundiales where id = p_id;
  if not found then raise exception 'mundialito_inexistente' using errcode = 'P0002'; end if;
  return mundialito_admin_json(m);
end $$;

create or replace function mundialito_admin_crear(p_nombre text, p_tema text default '', p_bajada text default '') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := mundialito_exigir_admin(); m mundiales;
begin
  insert into mundiales (nombre, tema, bajada, creado_por)
  values (mundialito_texto(p_nombre, 60, 3, 'mundialito_nombre_invalido'), mundialito_texto(p_tema, 30, 0, 'mundialito_tema_invalido'),
          mundialito_texto(p_bajada, 160, 0, 'mundialito_bajada_invalida'), yo)
  returning * into m;
  return mundialito_admin_json(m);
end $$;

-- Guarda el borrador ENTERO: textos, portada y la lista ordenada de títulos (hasta 16; el orden
-- es el cuadro). Reemplaza la lista anterior. Sólo en borrador (el trigger lo garantiza).
create or replace function mundialito_admin_guardar(p_id uuid, p_nombre text, p_tema text, p_bajada text, p_titulos jsonb, p_portada text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m mundiales; n int;
begin
  perform mundialito_exigir_admin();
  select * into m from mundiales where id = p_id for update;
  if not found then raise exception 'mundialito_inexistente' using errcode = 'P0002'; end if;
  if not mundialito_editable(m) then raise exception 'mundialito_congelado' using errcode = '55000'; end if;
  if p_titulos is null or jsonb_typeof(p_titulos) <> 'array' then raise exception 'mundialito_titulos_invalidos' using errcode = '22023'; end if;
  n := jsonb_array_length(p_titulos);
  if n > 16 then raise exception 'mundialito_demasiados_titulos' using errcode = '22023'; end if;
  begin
    update mundiales set nombre = mundialito_texto(p_nombre, 60, 3, 'mundialito_nombre_invalido'),
      tema = mundialito_texto(p_tema, 30, 0, 'mundialito_tema_invalido'), bajada = mundialito_texto(p_bajada, 160, 0, 'mundialito_bajada_invalida'),
      portada = nullif(btrim(coalesce(p_portada, '')), ''), actualizado_en = clock_timestamp() where id = p_id;
  exception when check_violation then raise exception 'mundialito_portada_invalida' using errcode = '22023';
  end;
  delete from mundial_titulos where mundial_id = p_id;
  begin
    insert into mundial_titulos (mundial_id, posicion, tipo, tmdb_id, titulo, anio, poster, fondo)
    select p_id, o::smallint, e ->> 'tipo', (e ->> 'tmdb_id')::int, mundialito_texto(e ->> 'titulo', 120, 1, 'mundialito_titulos_invalidos'),
           nullif(e ->> 'anio', '')::smallint, nullif(e ->> 'poster', ''), nullif(e ->> 'fondo', '')
      from jsonb_array_elements(p_titulos) with ordinality as x(e, o);
  exception
    when unique_violation then raise exception 'mundialito_titulo_repetido' using errcode = '23505';
    when check_violation or invalid_text_representation or numeric_value_out_of_range then raise exception 'mundialito_titulos_invalidos' using errcode = '22023';
  end;
  select * into m from mundiales where id = p_id;
  return mundialito_admin_json(m);
end $$;

-- Programa el comienzo de un borrador: exige nombre, temática, 16 títulos y una fecha futura (la
-- descripción es opcional); crea los 15 cruces.
create or replace function mundialito_admin_programar(p_id uuid, p_inicio timestamptz) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m mundiales; r int; k int;
begin
  perform mundialito_exigir_admin();
  select * into m from mundiales where id = p_id for update;
  if not found then raise exception 'mundialito_inexistente' using errcode = 'P0002'; end if;
  if not mundialito_editable(m) then raise exception 'mundialito_congelado' using errcode = '55000'; end if;
  if m.tema = '' then raise exception 'mundialito_falta_tema' using errcode = '22023'; end if;
  if (select count(*) from mundial_titulos where mundial_id = p_id) <> 16 then raise exception 'mundialito_faltan_titulos' using errcode = '22023'; end if;
  if p_inicio is null or p_inicio <= mundialito_ahora() then raise exception 'mundialito_inicio_pasado' using errcode = '22023'; end if;
  if p_inicio > mundialito_ahora() + interval '180 days' then raise exception 'mundialito_inicio_lejano' using errcode = '22023'; end if;
  for r in 1..4 loop
    for k in 1..(16 >> r) loop
      if r = 1 then
        insert into mundial_cruces (mundial_id, ronda, numero, a, b, fase, abre, cierra)
        values (p_id, 1, k, k * 2 - 1, k * 2, 'votacion', p_inicio, p_inicio + mundialito_duracion_ronda());
      else
        insert into mundial_cruces (mundial_id, ronda, numero) values (p_id, r, k);
      end if;
    end loop;
  end loop;
  update mundiales set estado = 'programado', inicio = p_inicio, programado_en = clock_timestamp(), actualizado_en = clock_timestamp() where id = p_id;
  select * into m from mundiales where id = p_id;
  return mundialito_admin_json(m);
end $$;

-- Antes del comienzo: vuelve a borrador (borra los cruces; nadie pudo votar todavía).
create or replace function mundialito_admin_desprogramar(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m mundiales;
begin
  perform mundialito_exigir_admin();
  select * into m from mundiales where id = p_id for update;
  if not found then raise exception 'mundialito_inexistente' using errcode = 'P0002'; end if;
  if m.estado <> 'programado' or mundialito_ahora() >= m.inicio then raise exception 'mundialito_congelado' using errcode = '55000'; end if;
  delete from mundial_cruces where mundial_id = p_id;
  update mundiales set estado = 'borrador', inicio = null, programado_en = null, actualizado_en = clock_timestamp() where id = p_id;
  select * into m from mundiales where id = p_id;
  return mundialito_admin_json(m);
end $$;

-- Cancela un mundial programado, antes del comienzo o EN CURSO, con motivo obligatorio. En
-- curso: primero se resuelve lo que ya venció (esos cierres ocurrieron), y con el candado
-- EXCLUSIVO tomado (espera a los votos en curso) se detiene el resto: los cruces abiertos quedan
-- como estaban, sin ganador. Si al resolver resulta que ya terminó, no se cancela.
create or replace function mundialito_admin_cancelar(p_id uuid, p_motivo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m mundiales; motivo text;
begin
  perform mundialito_exigir_admin();
  motivo := mundialito_texto(p_motivo, 200, 3, 'mundialito_motivo_invalido');
  perform mundialito_resolver(p_id);
  perform mundialito_candado(p_id, true);
  select * into m from mundiales where id = p_id for update;
  if not found then raise exception 'mundialito_inexistente' using errcode = 'P0002'; end if;
  if m.estado = 'cancelado' then raise exception 'mundialito_ya_cancelado' using errcode = '55000'; end if;
  if m.estado <> 'programado' then raise exception 'mundialito_congelado' using errcode = '55000', detail = 'Un borrador se borra, no se cancela.'; end if;
  if m.terminado_en is not null then raise exception 'mundialito_terminado' using errcode = '55000'; end if;
  update mundiales set estado = 'cancelado', cancelado_en = mundialito_ahora(), motivo_cancelacion = motivo,
    actualizado_en = clock_timestamp() where id = p_id;
  select * into m from mundiales where id = p_id;
  return mundialito_admin_json(m);
end $$;

-- Retira de la vista pública (o la restituye). Sólo terminado o cancelado: uno en curso primero
-- se cancela. No cambia el estado ni los registros; restaurar no reanuda un cancelado.
create or replace function mundialito_admin_retirar(p_id uuid, p_retirar boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m mundiales;
begin
  perform mundialito_exigir_admin();
  perform mundialito_resolver(p_id);
  select * into m from mundiales where id = p_id for update;
  if not found then raise exception 'mundialito_inexistente' using errcode = 'P0002'; end if;
  if p_retirar is null then raise exception 'mundialito_dato_invalido' using errcode = '22023'; end if;
  if m.estado = 'programado' and m.terminado_en is null and mundialito_ahora() >= m.inicio then
    raise exception 'mundialito_en_curso' using errcode = '55000', detail = 'Primero hay que cancelarlo.';
  end if;
  if m.estado <> 'cancelado' and m.terminado_en is null then
    raise exception 'mundialito_no_retirable' using errcode = '55000', detail = 'Sólo un mundial terminado o cancelado.';
  end if;
  if m.oculto is distinct from p_retirar then
    update mundiales set oculto = p_retirar, oculto_en = case when p_retirar then mundialito_ahora() end,
      actualizado_en = clock_timestamp() where id = p_id;
  end if;
  select * into m from mundiales where id = p_id;
  return mundialito_admin_json(m);
end $$;

-- Duplica como BORRADOR nuevo: datos, portada, participantes y cuadro (mismas posiciones). Sin
-- fechas, votos, resultados, sorteos ni campeona. De cualquier estado.
create or replace function mundialito_admin_duplicar(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := mundialito_exigir_admin(); o mundiales; m mundiales; nombre text;
begin
  select * into o from mundiales where id = p_id;
  if not found then raise exception 'mundialito_inexistente' using errcode = 'P0002'; end if;
  nombre := btrim(left('Copia de ' || o.nombre, 60));
  insert into mundiales (nombre, tema, bajada, portada, creado_por)
  values (nombre, o.tema, o.bajada, o.portada, yo) returning * into m;
  insert into mundial_titulos (mundial_id, posicion, tipo, tmdb_id, titulo, anio, poster, fondo)
  select m.id, posicion, tipo, tmdb_id, titulo, anio, poster, fondo from mundial_titulos where mundial_id = p_id;
  return mundialito_admin_json(m);
end $$;

create or replace function mundialito_admin_borrar(p_id uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform mundialito_exigir_admin();
  delete from mundiales where id = p_id and estado = 'borrador';
  if not found then raise exception 'mundialito_congelado' using errcode = '55000'; end if;
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- Estado del área: suma `mundialito` (interruptor público del juego) a lo de 032.
-- ---------------------------------------------------------------------------
create or replace function juegos_estado() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'yump_play', juegos_area_publica(),
    'acceso', juegos_area_activa(),
    'presentacion', coalesce((select activa from juegos_presentaciones where clave = 'yump-play-1.4'), false),
    'presentacion_vista', auth.uid() is not null and exists (
      select 1 from juegos_presentaciones_vistas where user_id = auth.uid() and clave = 'yump-play-1.4'
    ),
    'mundialito', coalesce((select activo from mundialito_config), false) or is_admin_mfa()
  )
$$;
revoke all on function juegos_estado() from public;
grant execute on function juegos_estado() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Permisos de las funciones
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'mundialito\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function mundialito_portada() to anon, authenticated;
grant execute on function mundialito_ver(uuid) to anon, authenticated;
grant execute on function mundialito_mis_votos() to anon, authenticated;
grant execute on function mundialito_votar(uuid, text) to authenticated;
grant execute on function mundialito_admin_lista() to authenticated;
grant execute on function mundialito_admin_ver(uuid) to authenticated;
grant execute on function mundialito_admin_crear(text, text, text) to authenticated;
grant execute on function mundialito_admin_guardar(uuid, text, text, text, jsonb, text) to authenticated;
grant execute on function mundialito_admin_programar(uuid, timestamptz) to authenticated;
grant execute on function mundialito_admin_desprogramar(uuid) to authenticated;
grant execute on function mundialito_admin_cancelar(uuid, text) to authenticated;
grant execute on function mundialito_admin_retirar(uuid, boolean) to authenticated;
grant execute on function mundialito_admin_duplicar(uuid) to authenticated;
grant execute on function mundialito_admin_borrar(uuid) to authenticated;
