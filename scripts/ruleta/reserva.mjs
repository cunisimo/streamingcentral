// Qué parte de la RESERVA puede ir a Claude (generate-copy) o promoverse.
//
// La reserva se enriqueció el 07/10/2026 y desde entonces nadie la volvió a
// mirar: la fase de disponibilidad sólo recorre el pool. Mandar a Claude un
// título que ya no está en ninguna plataforma de Yump es gastar cuota en un
// texto que nunca se va a servir. La regla:
//
//   - disponibilidad VIGENTE (más nueva que el TTL; se refresca con la fase
//     `reserva` de actualizar-ruleta.mjs);
//   - servible hoy: flatrate en una plataforma de Yump DESPUÉS de aplicar las
//     supresiones activas, sin exclusión editorial (anime, stand-up, lista);
//   - sin texto todavía.
//
// Lo que no pasa queda contado por motivo, para el informe.
import { dispVencida } from "./nucleo.mjs";
import { motivoNoServible } from "./seleccion.mjs";

export function reservaParaTextos(estado, { ahoraMs, ttlDispDias = 30, excluidos = null } = {}) {
  const omitidos = { conTexto: 0, dispVencida: 0, noServible: {} };
  const titulos = [];
  for (const t of Object.values(estado.reserva ?? {}).sort((a, b) => (a.reserva_pos ?? Infinity) - (b.reserva_pos ?? Infinity) || a.tmdb_id - b.tmdb_id)) {
    if (t.con_texto) { omitidos.conTexto++; continue; }
    if (dispVencida(t, ahoraMs, ttlDispDias)) { omitidos.dispVencida++; continue; }
    const motivo = motivoNoServible(t, { excluidos });
    if (motivo) { omitidos.noServible[motivo] = (omitidos.noServible[motivo] ?? 0) + 1; continue; }
    const { reserva_motivo, reserva_pos, ...datos } = t;
    titulos.push(datos);
  }
  return { ids: titulos.map((t) => t.tmdb_id), titulos, omitidos };
}
