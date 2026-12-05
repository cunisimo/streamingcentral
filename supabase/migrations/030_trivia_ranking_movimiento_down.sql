-- Revierte 030: `trivia_ranking` vuelve a la versión de 027 (sin el movimiento respecto de ayer).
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

revoke all on function trivia_ranking(date, int) from public;
grant execute on function trivia_ranking(date, int) to anon, authenticated;
