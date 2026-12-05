// «Yump Play» · etapa 3: forma de las respuestas de la migración 028 (torneos privados).
// Sólo tipos: la autoridad de las reglas es la base.
import type { Duracion, EstadoTorneo, JuegoTorneo } from "./torneo-nucleo.ts";

export type { Duracion, EstadoTorneo, JuegoTorneo };

/** Nombre público (D-03) y avatar del catálogo. `eliminada`: «Cuenta eliminada». */
export interface PersonaPublica { nombre: string | null; avatar: string | null; eliminada: boolean }

export interface ResumenTorneo {
  id: string;
  juego: JuegoTorneo;
  nombre: string;
  duracion: Duracion;
  inicio: string;
  fin: string;
  dias: number;
  estado: EstadoTorneo;
  /** Resultados definitivos: 00:00 (Argentina) del segundo día posterior al último. */
  definitivo_desde: string;
  inscripcion_abierta: boolean;
  /** Abierta por quien organiza Y programado o en juego: se puede entrar hasta el final del
   *  último día (031, 05/12). */
  inscripcion_efectiva: boolean;
}

export interface FilaClasificacion extends PersonaPublica {
  /** null: participa sin haber jugado ningún desafío del período. */
  pos: number | null;
  aciertos: number;
  /** Suma de microsegundos redondeada UNA vez hacia arriba a décimas (027). */
  decimas: number;
  partidas: number;
  empate: boolean;
  yo: boolean;
  organiza: boolean;
  /** Sólo para quien organiza (quitar, pasar la organización). */
  id: string | null;
}

export interface TorneoDetalle extends ResumenTorneo {
  hoy: string;
  organizador: PersonaPublica & { yo: boolean };
  soy_organizador: boolean;
  participo: boolean;
  /** Primer día que te cuenta (inicio, o tu día de ingreso si entraste tarde). */
  mi_desde?: string | null;
  /** Sólo para quien organiza y mientras admita inscripciones (programado o en juego). */
  token: string | null;
  participantes: number;
  max_participantes: number;
  filas: FilaClasificacion[];
  con_premio: boolean | null;
  campeones: (PersonaPublica & { aciertos: number; decimas: number; yo: boolean })[];
  bloqueados: (PersonaPublica & { id: string })[] | null;
}

export interface TorneoMio extends ResumenTorneo {
  organizo: boolean;
  organizador: PersonaPublica;
  mi: { pos: number | null; partidas: number } | null;
  mi_final: { pos: number | null; partidas: number } | null;
  campeones: PersonaPublica[];
}

export interface MisTorneos {
  hoy: string;
  organizados_abiertos: number;
  participaciones_abiertas: number;
  limites: { organizados: number; participaciones: number; participantes: number };
  torneos: TorneoMio[];
}

/** `empezado` ya no lo emite la base (031): queda por compatibilidad. */
export type EstadoInvitacion = "ok" | "invalido" | "cancelado" | "ya_estas" | "terminado" | "finalizando" | "empezado" | "bloqueado" | "salio" | "cerradas" | "lleno" | "limite";

export interface InvitacionTorneo {
  estado: EstadoInvitacion;
  con_sesion: boolean;
  torneo?: {
    /** Sólo si ya participás. */
    id: string | null;
    juego: JuegoTorneo;
    nombre: string;
    inicio: string;
    fin: string;
    dias: number;
    participantes: number;
    max_participantes: number;
    organizador: PersonaPublica;
    /** En juego: quien entra suma desde hoy (031). */
    empezo?: boolean;
    hoy?: string;
  };
}
