// Prompt de classify-context.mjs: ¿esta película de saga se entiende sin las anteriores?
//
// Las filas de --entrada pueden traer películas de colección cuya posición no se
// resolvió (es_secuela_estado null): pueden ser la PRIMERA de su saga. Antes el
// prompt afirmaba que ninguna lo era y, con esa premisa, "Guardianes de la noche"
// (la primera) salió requiere_contexto=true con un motivo que hablaba de su
// secuela (corregido 04/12, ver contexto.test.mjs).

/** "secuela" si se sabe que no es la primera; "sin determinar" si la posición no se resolvió. */
export function posicionEnSaga(fila) {
  return "es_secuela_estado" in fila && fila.es_secuela_estado == null ? "sin determinar" : "secuela";
}

// Editá acá si el criterio no te cierra al ver los resultados.
export const PROMPT_CONTEXTO = `Recibís películas que pertenecen a una saga. Cada una trae su
posición: "secuela" (no es la primera por fecha de estreno) o "sin
determinar" (no se sabe si es la primera o una posterior).

Para cada una, una sola pregunta: ¿se entiende y se disfruta sin haber
visto las anteriores?

requiere_contexto = true
  El espectador que no vio las anteriores se pierde algo importante: no
  sabe quiénes son los personajes, la trama arranca a mitad de camino, o
  el peso emocional depende de lo que pasó antes.

requiere_contexto = false
  Funciona sola. Presenta a sus personajes de cero, la trama cierra en sí
  misma, o la relación con las otras es sólo de universo compartido.

Posición "sin determinar": si es la primera de su saga (nada anterior la
precede), requiere_contexto = false. Que una entrega POSTERIOR continúe su
historia no la vuelve dependiente: la pregunta es sólo sobre ESTA película
y lo que vino antes que ella. El motivo tiene que hablar de ESTA película.

Ejemplos resueltos:
- "Mad Max: Furia en la carretera" → false. Cuarta de la saga, pero el
  mundo se explica solo y no depende de ninguna anterior.
- "El caballero oscuro" → false. Segunda de la trilogía, se sostiene sola.
- "Vengadores: Endgame" → true. Sin Infinity War no se entiende nada.
- "El señor de los anillos: Las dos torres" → true. Arranca a mitad de
  una historia y termina sin cerrarla.
- "Toy Story 2" → false. Se entiende sin la primera, aunque gane con ella.
- "Matrix" (sin determinar) → false. Es la primera; que las secuelas la
  continúen no importa.

Ante la duda, poné false: excluir de más una película autoconclusiva es
peor que dejar pasar una que pide contexto, porque la advertencia de la
tarjeta ya avisa.

Devolvé SOLO un array JSON, sin markdown:
[{"id":123,"requiere_contexto":true,"motivo":"máximo 12 palabras"}]
Un objeto por cada título recibido, en el mismo orden.`;

/**
 * Filas con requiere_contexto=true que no tienen respaldo: la película tiene
 * colección, su posición NO se resolvió (es_secuela null o ausente) y entre los
 * títulos conocidos no hay ninguna entrega anterior de esa colección. Esas
 * filas sólo valen si están en `verificadas` (evidencia propia de ESTA
 * película). Devuelve "<id> <título>" de cada una, en el orden de `filas`.
 *
 * @param {{tmdb_id:number,title?:string,requiere_contexto:boolean}[]} filas  filas de contexto-ruleta.json
 * @param {{tmdb_id:number,es_secuela?:boolean|null,coleccion?:{id:number}|null,release_date?:string|null}[]} titulos  pool + reserva
 * @param {Map<number,string>|Set<number>} verificadas
 */
export function primerasSinRespaldo(filas, titulos, verificadas = new Set()) {
  // Ante un id repetido gana el primero (el pool va antes que la reserva).
  const porId = new Map();
  for (const t of titulos) if (!porId.has(t.tmdb_id)) porId.set(t.tmdb_id, t);
  const sinRespaldo = [];
  for (const r of filas) {
    if (!r.requiere_contexto) continue;
    const t = porId.get(r.tmdb_id);
    if (!t || t.es_secuela != null || !t.coleccion) continue;
    const previas = titulos.filter(
      (o) => o.coleccion?.id === t.coleccion.id && o.tmdb_id !== t.tmdb_id && (o.release_date ?? "") < (t.release_date ?? ""),
    );
    if (previas.length === 0 && !verificadas.has(r.tmdb_id)) sinRespaldo.push(`${r.tmdb_id} ${r.title}`);
  }
  return sinRespaldo;
}

export function armarPromptContexto(lote, prompt = PROMPT_CONTEXTO) {
  return `${prompt}\n\nTÍTULOS:\n\n${JSON.stringify(
    lote.map((f) => ({ id: f.tmdb_id, titulo: f.title, año: f.year, saga: f.collection_name, posicion: posicionEnSaga(f) })),
    null,
    1,
  )}`;
}
