-- «Yump Play» · etapa 2: ranking general mensual de la trivia y Don Tito de Oro.
-- Reglas confirmadas por el dueño el 24/11/2026 (docs/YUMP-PLAY.md §17).
--
-- 🔴 SÓLO LOCAL POR AHORA. NO APLICAR EN PRODUCCIÓN SIN AUTORIZACIÓN DEL DUEÑO.
-- Depende de 026 (partidas) y de las tablas de la comunidad (011/019: nombre
-- comunitario y avatar público del catálogo).
--
-- ============================================================================
-- DE DÓNDE SALE EL RANKING
-- ============================================================================
-- Del MISMO dato que el resultado de cada partida (026), sin copiar partidas.
-- `trivia_totalizar(mes)` escribe UNA vez el total de cada partida cuyo
-- resultado ya está listo (aciertos y microsegundos, en `trivia_partida_totales`)
-- y el ranking suma esos totales. Medido en local: calcular el mes entero en
-- cada lectura tardaba ~0,5 s con 1.000 jugadores; sumando totales, ver §17.
-- Reglas, las del resultado:
--   - sólo partidas competitivas (los invitados y el archivo no escriben en la
--     base); una por cuenta y desafío (`unique (desafio_id, user_id)` en 026);
--   - una partida suma recién cuando su resultado está listo (las 5 cerradas, o
--     el desafío cerrado más el margen): una partida en curso no mueve la tabla;
--   - el mes es el del DESAFÍO (su fecha argentina), aunque la partida termine
--     después de medianoche (P-04);
--   - una pregunta anulada no suma acierto ni tiempo, a nadie (P-05): anular
--     borra los totales de ese desafío (trigger) y la próxima lectura los rehace;
--   - incorrecta, agotada o nunca entregada suman el plazo o su tiempo, como en
--     el resultado;
--   - el tiempo del mes es la SUMA de los microsegundos exactos, redondeada UNA
--     vez hacia arriba a décimas (la misma regla del resultado). Por eso puede
--     diferir hasta 0,1 s por partida de la suma de los tiempos ya redondeados.
-- Orden: más aciertos; a igualdad, menos décimas. Empate exacto (mismos aciertos
-- y mismas décimas) = mismo puesto (`rank()`) y mismo premio. Sin puntos extra.
--
-- ============================================================================
-- CIERRE DEFINITIVO Y PREMIO (P-06, aprobada el 24/11/2026)
-- ============================================================================
-- `trivia_cerrar_mes(mes)` congela el ranking en `trivia_ranking_final`, otorga el
-- Don Tito de Oro a quien quede primero (a todos, si hay empate exacto) y marca el
-- mes en `trivia_meses`. Sólo corre desde `trivia_cierre_mensual(mes)` (026):
-- las 00:00 del día 2 del mes siguiente, hora argentina. Hasta entonces el mes
-- anterior está «en revisión»: se puede anular (026), no hay premio y las
-- partidas del último día ya terminaron a las 00:30 del día 1.
-- Tolera reintentos: candado por mes + `trivia_meses` como marca + claves únicas.
-- Lo dispara la primera lectura (ranking, vitrina, premios propios) posterior al
-- cierre. Sin pg_cron ni servicios nuevos.
--
-- ============================================================================
-- BAJA DE CUENTA (P-09, aprobada el 24/11/2026)
-- ============================================================================
-- Meses abiertos (el en curso y el anterior mientras está en revisión): las
-- partidas, sus totales y el agregado se borran en cascada con la cuenta y la
-- persona sale del ranking. Meses CERRADOS y premios: la fila queda DESVINCULADA
-- (`user_id = null`): el puesto se conserva como «Cuenta eliminada», sin nombre,
-- avatar ni vínculo. Un premio entregado no se reasigna.
-- Desde las 00:00 del día 2 el mes cuenta como cerrado AUNQUE nadie lo haya
-- consultado: una baja o una anulación posterior cierra antes los meses vencidos
-- (triggers `trivia_ranking_antes_de_baja` y `trivia_ranking_antes_de_anular`).
--
-- ============================================================================
-- NOMBRE PÚBLICO (D-03, aprobada el 24/11/2026)
-- ============================================================================
-- El nombre del PERFIL de registro (`profiles.display_name`) y el avatar del
-- catálogo. Sin alias aparte, sin el nombre comunitario y sin exigir los términos
-- de reseñas. Nunca el correo: un nombre vacío o con «@» se muestra como
-- «Jugador de Yump».
--
-- ============================================================================
-- RACHA (P-08, aprobada el 24/11/2026)
-- ============================================================================
-- `trivia_racha()`: desafíos diarios COMPLETADOS seguidos (las 5 preguntas
-- entregadas y cerradas, aunque haya errores o agotadas). Una partida cerrada por
-- abandono (alguna nunca entregada) la corta. Los días sin tanda no la cortan; el
-- desafío de hoy, mientras sigue abierto, tampoco. El archivo no suma. No da
-- puntos ni toca el ranking. La del invitado es local (lib/trivia/racha-nucleo.ts).

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
-- Total de cada partida, escrito UNA vez cuando su resultado queda listo (el
-- número final, no una copia de la partida). Se borra con la partida y se
-- recalcula si se anula una pregunta de su desafío.
create table if not exists trivia_partida_totales (
  partida_id uuid primary key references trivia_partidas (id) on delete cascade,
  desafio_id bigint not null references trivia_desafios (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  mes date not null check (mes = date_trunc('month', mes)::date),
  aciertos int not null check (aciertos between 0 and 5),
  us bigint not null check (us >= 0),
  calculado_en timestamptz not null default clock_timestamp()
);
create index if not exists trivia_partida_totales_mes on trivia_partida_totales (mes, user_id);
create index if not exists trivia_partida_totales_desafio on trivia_partida_totales (desafio_id);

-- Agregado del mes por jugador: la suma de sus totales. Lo mantiene
-- trivia_totalizar; una anulación lo rehace para ese mes.
create table if not exists trivia_mensual (
  mes date not null check (mes = date_trunc('month', mes)::date),
  user_id uuid not null references auth.users (id) on delete cascade,
  aciertos int not null check (aciertos >= 0),
  us bigint not null check (us >= 0),
  partidas int not null check (partidas >= 1),
  primary key (mes, user_id)
);
create index if not exists trivia_mensual_orden on trivia_mensual (mes, aciertos desc, us asc);

-- Desafíos cerrados cuyas partidas ya están todas totalizadas.
create table if not exists trivia_desafios_totalizados (
  desafio_id bigint primary key references trivia_desafios (id)
);

create table if not exists trivia_meses (
  mes date primary key check (mes = date_trunc('month', mes)::date),
  cerrado_en timestamptz not null default clock_timestamp(),
  participantes int not null check (participantes >= 0)
);

create table if not exists trivia_ranking_final (
  id bigint generated always as identity primary key,
  mes date not null references trivia_meses (mes),
  user_id uuid references auth.users (id) on delete set null,
  posicion int not null check (posicion >= 1),
  aciertos int not null check (aciertos >= 0),
  decimas bigint not null check (decimas >= 0),
  partidas int not null check (partidas >= 1),
  unique (mes, user_id)
);
create index if not exists trivia_ranking_final_orden on trivia_ranking_final (mes, posicion);

create table if not exists trivia_premios (
  id bigint generated always as identity primary key,
  mes date not null references trivia_meses (mes),
  juego text not null default 'trivia' check (juego = 'trivia'),
  tipo text not null default 'don_tito_oro' check (tipo = 'don_tito_oro'),
  user_id uuid references auth.users (id) on delete set null,
  aciertos int not null,
  decimas bigint not null,
  partidas int not null,
  otorgado_en timestamptz not null default clock_timestamp(),
  -- La presentación del premio se muestra una vez; después queda en la vitrina.
  visto_en timestamptz,
  unique (mes, juego, tipo, user_id)
);
create index if not exists trivia_premios_usuario on trivia_premios (user_id);

alter table trivia_partida_totales enable row level security;
alter table trivia_mensual enable row level security;
alter table trivia_desafios_totalizados enable row level security;
alter table trivia_meses enable row level security;
alter table trivia_ranking_final enable row level security;
alter table trivia_premios enable row level security;
revoke all on trivia_partida_totales, trivia_mensual, trivia_desafios_totalizados, trivia_meses, trivia_ranking_final, trivia_premios from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Cálculo del mes abierto
-- ---------------------------------------------------------------------------
create or replace function trivia_mes_de(p_fecha date) returns date
language sql immutable as $$ select date_trunc('month', p_fecha)::date $$;

-- Desde cuándo el mes es definitivo (P-06): 00:00 del día 2 del mes siguiente.
create or replace function trivia_mes_definitivo_desde(p_mes date) returns timestamptz
language sql stable as $$ select trivia_cierre_mensual(p_mes) $$;

create or replace function trivia_totalizar(p_mes date) returns int
language sql security definer set search_path = public, pg_temp as $$
  with ahora as (select clock_timestamp() as t),
  -- Desafíos del mes y sus preguntas: pocas filas, materializadas una vez.
  des as materialized (
    select d.id, d.plazo_ms::bigint * 1000 as plazo_us,
           trivia_cierre(d.fecha) + trivia_margen_cierre() as fin,
           exists (select 1 from trivia_desafios_totalizados z where z.desafio_id = d.id) as completo
      from trivia_desafios d
     where d.estado = 'programada' and d.fecha >= p_mes and d.fecha < (p_mes + interval '1 month')::date
  ),
  pq as materialized (
    select dp.desafio_id, dp.orden, dp.anulada_en is null as valida, q.correcta_id
      from des join trivia_desafio_preguntas dp on dp.desafio_id = des.id
      join trivia_preguntas q on q.id = dp.pregunta_id
  ),
  val as materialized (
    select desafio_id, count(*) filter (where valida) as validas from pq group by desafio_id
  ),
  -- Partidas sin total, sólo de los desafíos que todavía no se totalizaron enteros
  -- (en la práctica, el de hoy y el de ayer): primero, sin tocar respuestas.
  pend as materialized (
    select p.id, p.user_id, p.desafio_id from trivia_partidas p
     where p.desafio_id in (select id from des where not completo)
       and not exists (select 1 from trivia_partida_totales t where t.partida_id = p.id)
  ),
  -- UNA pasada por las respuestas, agregada por partida. Una pregunta válida que
  -- nunca se entregó suma el plazo completo (P-01), igual que en el resultado.
  par as (
    select p.id as partida_id, p.user_id, p.desafio_id,
           count(*) filter (where pq.valida) as entregadas_validas,
           count(*) filter (where pq.valida and r.estado = 'respondida' and r.opcion_id = pq.correcta_id) as ok,
           coalesce(sum(trivia_us(r.recibida_en - r.entregada_en)) filter (where pq.valida and r.estado = 'respondida'), 0) as us_respondidas,
           count(*) filter (where pq.valida and r.estado <> 'respondida') as no_respondidas_validas,
           count(*) filter (where r.estado <> 'entregada' or r.vence_en + trivia_margen_cierre() < (select t from ahora)) as cerradas
      from pend p
      join trivia_respuestas r on r.partida_id = p.id
      join pq on pq.desafio_id = p.desafio_id and pq.orden = r.orden
     group by p.id, p.user_id, p.desafio_id
  ),
  -- Sólo con el resultado listo, con la misma regla que trivia_resultado (sin
  -- entregas no hay fila: el intento no se consumió, P-01).
  lista as (
    select par.*, des.plazo_us, val.validas
      from par join des on des.id = par.desafio_id join val on val.desafio_id = par.desafio_id
     where (select t from ahora) > des.fin or par.cerradas = 5
  ),
  tot as (
    -- Respondidas con su tiempo; incorrectas sin responder (agotadas o abiertas
    -- vencidas) y nunca entregadas, con el plazo completo.
    select user_id, partida_id, desafio_id, ok,
           us_respondidas + (no_respondidas_validas + validas - entregadas_validas) * plazo_us as us
      from lista
  )
  , ins as (
    insert into trivia_partida_totales (partida_id, desafio_id, user_id, mes, aciertos, us)
    select partida_id, desafio_id, user_id, p_mes, ok, us from tot
    on conflict (partida_id) do nothing
    returning user_id, aciertos, us
  ),
  -- Suma al agregado del mes SÓLO lo que este paso insertó (un paso concurrente
  -- que ya lo había insertado lo suma él: `returning` no devuelve conflictos).
  sumar as (
    insert into trivia_mensual (mes, user_id, aciertos, us, partidas)
    select p_mes, user_id, sum(aciertos), sum(us), count(*) from ins group by user_id
    on conflict (mes, user_id) do update
      set aciertos = trivia_mensual.aciertos + excluded.aciertos,
          us = trivia_mensual.us + excluded.us,
          partidas = trivia_mensual.partidas + excluded.partidas
    returning 1
  ),
  -- Un desafío cerrado (más el margen) ya tiene todas sus partidas listas: después
  -- de este paso no le queda nada pendiente.
  marcar as (
    insert into trivia_desafios_totalizados (desafio_id)
    select id from des where not completo and (select t from ahora) > fin
    on conflict do nothing
    returning 1
  )
  select (select count(*) from sumar)::int + (select count(*) from marcar)::int * 0;
$$;

-- El agregado del mes: suma de los totales por partida. Antes, totaliza lo que
-- falte (partidas que quedaron listas desde la última lectura).
create or replace function trivia_mensual_calc(p_mes date)
returns table (user_id uuid, aciertos int, total_us bigint, decimas bigint, partidas int)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform trivia_totalizar(p_mes);
  return query
    select m.user_id, m.aciertos, m.us, div(m.us + 99999, 100000)::bigint, m.partidas
      from trivia_mensual m
     where m.mes = p_mes;
end $$;

-- Anular (P-05, antes del cierre) invalida los totales de ese desafío y rehace el
-- agregado de su mes con lo que queda; la próxima lectura vuelve a totalizar ese
-- desafío sin la pregunta anulada.
create or replace function trivia_totales_anulacion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare m date;
begin
  if new.anulada_en is distinct from old.anulada_en then
    select trivia_mes_de(fecha) into m from trivia_desafios where id = new.desafio_id;
    delete from trivia_partida_totales where desafio_id = new.desafio_id;
    delete from trivia_desafios_totalizados where desafio_id = new.desafio_id;
    delete from trivia_mensual where mes = m;
    insert into trivia_mensual (mes, user_id, aciertos, us, partidas)
    select m, t.user_id, sum(t.aciertos), sum(t.us), count(*) from trivia_partida_totales t where t.mes = m group by t.user_id;
  end if;
  return new;
end $$;
drop trigger if exists trivia_totales_anulacion on trivia_desafio_preguntas;
create trigger trivia_totales_anulacion after update of anulada_en on trivia_desafio_preguntas
  for each row execute function trivia_totales_anulacion();


-- Nombre público (D-03): el del perfil de registro; vacío o con «@» → null (la
-- interfaz muestra «Jugador de Yump»). Avatar del catálogo, nunca la semilla.
create or replace function trivia_persona(p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when p_uid is null
    then jsonb_build_object('nombre', null, 'avatar', null, 'eliminada', true)
    else jsonb_build_object(
      'nombre', (select case when n is null or n = '' or position('@' in n) > 0 then null else left(n, 40) end
                   from (select btrim(pr.display_name) as n from public.profiles pr where pr.id = p_uid) x),
      'avatar', (select comunidad.avatar_publico(pr.avatar_seed) from public.profiles pr where pr.id = p_uid),
      'eliminada', false) end;
$$;

-- ---------------------------------------------------------------------------
-- Cierre del mes: idempotente y con candado
-- ---------------------------------------------------------------------------
create or replace function trivia_cerrar_mes(p_mes date) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if p_mes is null or p_mes <> trivia_mes_de(p_mes) then raise exception 'trivia_mes_invalido' using errcode = '22023'; end if;
  -- Un solo cierre por mes a la vez; el segundo espera y encuentra la marca.
  perform pg_advisory_xact_lock(hashtext('trivia_cerrar_mes'), (extract(year from p_mes) * 100 + extract(month from p_mes))::int);
  if exists (select 1 from trivia_meses where mes = p_mes) then return false; end if;
  if clock_timestamp() < trivia_mes_definitivo_desde(p_mes) then raise exception 'trivia_mes_abierto' using errcode = '55000'; end if;

  create temp table if not exists trivia_cierre_tmp (user_id uuid, aciertos int, decimas bigint, partidas int, posicion int) on commit drop;
  truncate trivia_cierre_tmp;
  insert into trivia_cierre_tmp
  select c.user_id, c.aciertos, c.decimas, c.partidas,
         rank() over (order by c.aciertos desc, c.decimas asc)::int
    from trivia_mensual_calc(p_mes) c;
  select count(*) into n from trivia_cierre_tmp;

  insert into trivia_meses (mes, participantes) values (p_mes, n);
  insert into trivia_ranking_final (mes, user_id, posicion, aciertos, decimas, partidas)
  select p_mes, user_id, posicion, aciertos, decimas, partidas from trivia_cierre_tmp;
  insert into trivia_premios (mes, user_id, aciertos, decimas, partidas)
  select p_mes, user_id, aciertos, decimas, partidas from trivia_cierre_tmp where posicion = 1
  on conflict do nothing;
  return true;
end $$;

-- Cierra los meses vencidos que todavía no se cerraron (lectura perezosa).
create or replace function trivia_cerrar_pendientes() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare m date; n int := 0;
begin
  for m in
    select distinct trivia_mes_de(d.fecha) from trivia_desafios d
     where d.estado = 'programada'
       and not exists (select 1 from trivia_meses t where t.mes = trivia_mes_de(d.fecha))
       and clock_timestamp() >= trivia_mes_definitivo_desde(trivia_mes_de(d.fecha))
     order by 1
  loop
    if trivia_cerrar_mes(m) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- El resultado de un mes vencido no depende de CUÁNDO se cierre (28/11/2026). Desde las
-- 00:00 del día 2 el mes es definitivo aunque nadie lo haya consultado todavía; lo único
-- que podría cambiarlo después es una baja de cuenta (la cascada borraría sus partidas
-- antes del cierre y saldría del ranking final) o una anulación (rehace los totales del
-- mes). Las dos cierran ANTES los meses vencidos pendientes, así que quedan congelados
-- con el mismo resultado que un cierre puntual:
--   - baja: la fila y el premio quedan como «Cuenta eliminada» (`on delete set null`);
--   - anulación tardía (la app ya la rechaza con `trivia_mes_cerrado`; esto cubre una
--     escritura directa en la base): el ranking final y el premio no cambian.
-- Antes del cierre, nada cambia: la baja sale de la tabla abierta y la anulación cuenta.
-- (BEFORE: la cuenta y la pregunta todavía están como estaban.)
create or replace function trivia_ranking_antes_de_baja() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform trivia_cerrar_pendientes();
  return old;
end $$;
drop trigger if exists trivia_ranking_antes_de_baja on auth.users;
create trigger trivia_ranking_antes_de_baja before delete on auth.users
  for each row execute function trivia_ranking_antes_de_baja();

create or replace function trivia_ranking_antes_de_anular() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare f date;
begin
  if new.anulada_en is distinct from old.anulada_en then
    select fecha into f from trivia_desafios where id = new.desafio_id;
    if f is not null and clock_timestamp() >= trivia_cierre_mensual(f) then
      perform trivia_cerrar_pendientes();
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trivia_ranking_antes_de_anular on trivia_desafio_preguntas;
create trigger trivia_ranking_antes_de_anular before update of anulada_en on trivia_desafio_preguntas
  for each row execute function trivia_ranking_antes_de_anular();

-- ---------------------------------------------------------------------------
-- Lecturas públicas
-- ---------------------------------------------------------------------------
-- Ranking de un mes (null = el mes argentino en curso): los primeros puestos y,
-- con sesión, la posición propia aunque esté fuera de ellos.
create or replace function trivia_ranking(p_mes date default null, p_limite int default 10) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  actual date := trivia_mes_de(trivia_hoy_ar());
  m date := coalesce(trivia_mes_de(p_mes), actual);
  lim int := least(greatest(coalesce(p_limite, 10), 1), 50);
  yo uuid := auth.uid();
  cerrado boolean;
  filas jsonb; propia jsonb; total int;
begin
  -- Prueba restringida (026, `juegos_acceso_prueba`): sólo sus cuentas ven el ranking.
  if not juegos_lectura_permitida() then raise exception 'trivia_area_apagada' using errcode = '55000'; end if;
  perform trivia_cerrar_pendientes();
  cerrado := exists (select 1 from trivia_meses where mes = m);

  create temp table if not exists trivia_rank_tmp (user_id uuid, aciertos int, decimas bigint, partidas int, posicion int, empate boolean) on commit drop;
  truncate trivia_rank_tmp;
  if cerrado then
    insert into trivia_rank_tmp
    select f.user_id, f.aciertos, f.decimas, f.partidas, f.posicion,
           count(*) over (partition by f.aciertos, f.decimas) > 1
      from trivia_ranking_final f where f.mes = m;
  else
    insert into trivia_rank_tmp
    select c.user_id, c.aciertos, c.decimas, c.partidas,
           rank() over (order by c.aciertos desc, c.decimas asc)::int,
           count(*) over (partition by c.aciertos, c.decimas) > 1
      from trivia_mensual_calc(m) c;
  end if;
  select count(*) into total from trivia_rank_tmp;

  select coalesce(jsonb_agg(jsonb_build_object('pos', s.posicion, 'empate', s.empate, 'aciertos', s.aciertos,
             'decimas', s.decimas, 'partidas', s.partidas, 'yo', yo is not null and s.user_id = yo)
           || trivia_persona(s.user_id) order by s.posicion, s.user_id), '[]'::jsonb)
    into filas
    from (select * from trivia_rank_tmp order by posicion, user_id limit lim) s;

  if yo is not null then
    select jsonb_build_object('pos', t.posicion, 'empate', t.empate, 'aciertos', t.aciertos, 'decimas', t.decimas, 'partidas', t.partidas)
           || trivia_persona(yo)
      into propia from trivia_rank_tmp t where t.user_id = yo;
  end if;

  return jsonb_build_object(
    'mes', to_char(m, 'YYYY-MM'),
    'estado', case when cerrado then 'cerrado' when m < actual then 'en_revision' else 'en_curso' end,
    'definitivo_desde', trivia_mes_definitivo_desde(m),
    'participantes', total,
    'filas', filas,
    'yo', propia,
    'con_sesion', yo is not null,
    'meses', (select coalesce(jsonb_agg(to_char(mm, 'YYYY-MM') order by mm desc), '[]'::jsonb) from (
               select actual as mm
               union select mes from trivia_meses where participantes > 0
               union select trivia_mes_de(d.fecha) from trivia_desafios d
                where d.estado = 'programada' and d.fecha < actual and d.fecha >= (actual - interval '1 month')::date) q));
end $$;

-- Vitrina: cada mes cerrado con su o sus ganadores (empate exacto: varios).
create or replace function trivia_vitrina() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not juegos_lectura_permitida() then raise exception 'trivia_area_apagada' using errcode = '55000'; end if;
  perform trivia_cerrar_pendientes();
  return coalesce((
    select jsonb_agg(jsonb_build_object('mes', to_char(t.mes, 'YYYY-MM'), 'ganadores', (
             select jsonb_agg(jsonb_build_object('aciertos', p.aciertos, 'decimas', p.decimas, 'partidas', p.partidas)
                              || trivia_persona(p.user_id) order by p.id)
               from trivia_premios p where p.mes = t.mes)) order by t.mes desc)
      from (select mes from trivia_meses where participantes > 0 order by mes desc limit 36) t), '[]'::jsonb);
end $$;

-- Premios propios (insignias permanentes) y si falta presentarlos.
create or replace function trivia_mis_premios() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := auth.uid();
begin
  if yo is null then raise exception 'trivia_sin_sesion' using errcode = '42501'; end if;
  perform trivia_cerrar_pendientes();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'mes', to_char(p.mes, 'YYYY-MM'), 'aciertos', p.aciertos, 'decimas', p.decimas, 'partidas', p.partidas,
             'compartido', (select count(*) from trivia_premios o where o.mes = p.mes) > 1,
             'visto', p.visto_en is not null) order by p.mes desc)
      from trivia_premios p where p.user_id = yo), '[]'::jsonb);
end $$;

create or replace function trivia_premio_visto(p_mes date) returns void
language sql security definer set search_path = public, pg_temp as $$
  update trivia_premios set visto_en = clock_timestamp()
   where user_id = auth.uid() and mes = trivia_mes_de(p_mes) and visto_en is null;
$$;

-- Racha propia (P-08).
create or replace function trivia_racha() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo uuid := auth.uid(); n int := 0; ahora timestamptz := clock_timestamp(); r record;
begin
  if yo is null then raise exception 'trivia_sin_sesion' using errcode = '42501'; end if;
  for r in
    select d.fecha, ahora > trivia_cierre(d.fecha) + trivia_margen_cierre() as cerrado,
           (select count(*) from trivia_partidas p join trivia_respuestas x on x.partida_id = p.id
             where p.desafio_id = d.id and p.user_id = yo
               and (x.estado <> 'entregada' or x.vence_en + trivia_margen_cierre() < ahora)) as cerradas
      from trivia_desafios d
     where d.estado = 'programada' and d.fecha <= trivia_hoy_ar()
     order by d.fecha desc
  loop
    if r.cerradas = 5 then n := n + 1;
    elsif not r.cerrado then continue;   -- todavía se puede jugar: no corta
    else exit;                            -- no jugado o abandonado: corta
    end if;
  end loop;
  return jsonb_build_object('dias', n);
end $$;

-- ---------------------------------------------------------------------------
-- Permisos: sólo las lecturas. El cierre no se llama desde afuera.
-- ---------------------------------------------------------------------------
revoke all on function trivia_mes_de(date) from public, anon, authenticated;
revoke all on function trivia_mes_definitivo_desde(date) from public, anon, authenticated;
revoke all on function trivia_totalizar(date) from public, anon, authenticated;
revoke all on function trivia_mensual_calc(date) from public, anon, authenticated;
revoke all on function trivia_totales_anulacion() from public, anon, authenticated;
revoke all on function trivia_persona(uuid) from public, anon, authenticated;
revoke all on function trivia_cerrar_mes(date) from public, anon, authenticated;
revoke all on function trivia_cerrar_pendientes() from public, anon, authenticated;
revoke all on function trivia_ranking_antes_de_baja() from public, anon, authenticated;
revoke all on function trivia_ranking_antes_de_anular() from public, anon, authenticated;
revoke all on function trivia_ranking(date, int) from public;
revoke all on function trivia_vitrina() from public;
revoke all on function trivia_mis_premios() from public, anon;
revoke all on function trivia_premio_visto(date) from public, anon;
grant execute on function trivia_ranking(date, int) to anon, authenticated;
grant execute on function trivia_vitrina() to anon, authenticated;
grant execute on function trivia_mis_premios() to authenticated;
grant execute on function trivia_premio_visto(date) to authenticated;
revoke all on function trivia_racha() from public, anon;
grant execute on function trivia_racha() to authenticated;
