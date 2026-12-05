// «Yump Play» · etapa 3: qué se le dice a la persona ante cada rechazo de la base (028).
// Breve y con el porqué, como pide el dueño para los límites. PURO.
import { ErrorTrivia } from "../trivia/cliente.ts";

export const MENSAJES_TORNEO: Record<string, string> = {
  torneo_sin_sesion: "Para competir necesitás una cuenta.",
  torneo_area_apagada: "Yump Play no está disponible en este momento.",
  torneo_nombre_invalido: "Poné un nombre de 1 a 32 caracteres.",
  torneo_duracion_invalida: "Elegí una duración.",
  torneo_inicio_invalido: "El torneo empieza mañana o dentro de los próximos 14 días.",
  torneo_limite_organizados: "Ya organizás 3 torneos sin terminar. Cuando termine alguno, vas a poder crear otro.",
  torneo_limite_participaciones: "Ya participás en 10 torneos sin terminar. Cuando termine alguno, vas a poder sumarte a otro.",
  torneo_enlace_invalido: "Este enlace ya no funciona. Pedile el enlace nuevo a quien organiza el torneo.",
  torneo_empezado: "Este torneo ya no admite incorporaciones.",
  torneo_inscripcion_finalizada: "Este torneo ya no admite incorporaciones.",
  torneo_salida_definitiva: "Saliste de este torneo después del inicio: no podés volver a entrar.",
  torneo_bloqueado: "Quien organiza este torneo no permite que vuelvas a entrar.",
  torneo_inscripcion_cerrada: "Las inscripciones están cerradas por ahora.",
  torneo_completo: "El torneo ya tiene 50 participantes.",
  torneo_inexistente: "Este torneo no existe o fue cancelado.",
  torneo_sin_acceso: "No participás en este torneo.",
  torneo_sin_permiso: "Sólo quien organiza el torneo puede hacer esto.",
  torneo_ya_empezo: "El torneo ya empezó: esto sólo se puede hacer antes del inicio.",
  torneo_terminado: "El torneo ya terminó.",
  torneo_organizador_debe_transferir: "Organizás este torneo: primero pasá la organización a otra persona.",
  torneo_participante_invalido: "Elegí a otra persona que participe en el torneo.",
  vitrina_sin_sesion: "Para ver tu vitrina necesitás una cuenta.",
};

export function mensajeTorneo(e: unknown): string {
  if (e instanceof ErrorTrivia && MENSAJES_TORNEO[e.codigo]) return MENSAJES_TORNEO[e.codigo];
  return "Algo salió mal. Probá de nuevo.";
}
