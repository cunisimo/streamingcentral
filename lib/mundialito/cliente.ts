// «Mundialito Yump» · cliente: llama a las funciones de la migración 034 DIRECTO por Supabase
// con la sesión de la cuenta (como los torneos). La base decide todo: quién puede votar, qué
// porcentajes se ven, cuándo cierra cada cruce y quién gana. Apto para el cliente.
import type { Lado, MisVotosMu, MundialMu, PortadaMu } from "./nucleo.ts";
import type { Rpc } from "../trivia/cliente.ts";

async function llamar<T>(rpc: Rpc, fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await rpc.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export interface MundialAdmin {
  id: string; nombre: string; tema: string; bajada: string; portada: string | null; estado: "borrador" | "programado" | "cancelado";
  fase: "borrador" | "programado" | "en_juego" | "terminado" | "cancelado";
  inicio: string | null; programado_en: string | null; terminado_en: string | null; creado_en: string; actualizado_en: string; editable: boolean;
  cancelado_en: string | null; motivo_cancelacion: string | null; cancelado_en_curso: boolean; oculto: boolean; oculto_en: string | null;
  titulos: { pos: number; tipo: "movie" | "tv"; tmdb_id: number; titulo: string; anio: number | null; poster: string | null; fondo: string | null }[];
  cruces: { id: string; ronda: number; numero: number; a: number | null; b: number | null; fase: string; abre: string | null; cierra: string | null;
    ganador: number | null; resolucion: string | null; sorteo: { motivo: string; valor: number; regla: string; en: string } | null; votos_a: number; votos_b: number }[];
  sorteos: number;
}
export interface ListaAdmin { activo: boolean; ahora: string; mundiales: MundialAdmin[] }
export type TituloAlta = { tipo: "movie" | "tv"; tmdb_id: number; titulo: string; anio: number | null; poster: string | null; fondo?: string | null };

export function clienteMundialito(rpc: Rpc) {
  return {
    portada: () => llamar<PortadaMu>(rpc, "mundialito_portada"),
    mundial: (id: string) => llamar<MundialMu>(rpc, "mundialito_ver", { p_id: id }),
    misVotos: () => llamar<MisVotosMu>(rpc, "mundialito_mis_votos"),
    votar: (cruce: string, lado: Lado) => llamar<{ resultado: "registrado" | "ya_votado"; lado: Lado }>(rpc, "mundialito_votar", { p_cruce: cruce, p_lado: lado }),
    admin: {
      lista: () => llamar<ListaAdmin>(rpc, "mundialito_admin_lista"),
      ver: (id: string) => llamar<MundialAdmin>(rpc, "mundialito_admin_ver", { p_id: id }),
      crear: (nombre: string, tema: string, bajada: string) => llamar<MundialAdmin>(rpc, "mundialito_admin_crear", { p_nombre: nombre, p_tema: tema, p_bajada: bajada }),
      guardar: (id: string, nombre: string, tema: string, bajada: string, titulos: TituloAlta[], portada: string | null) =>
        llamar<MundialAdmin>(rpc, "mundialito_admin_guardar", { p_id: id, p_nombre: nombre, p_tema: tema, p_bajada: bajada, p_titulos: titulos, p_portada: portada }),
      programar: (id: string, inicio: string) => llamar<MundialAdmin>(rpc, "mundialito_admin_programar", { p_id: id, p_inicio: inicio }),
      desprogramar: (id: string) => llamar<MundialAdmin>(rpc, "mundialito_admin_desprogramar", { p_id: id }),
      cancelar: (id: string, motivo: string) => llamar<MundialAdmin>(rpc, "mundialito_admin_cancelar", { p_id: id, p_motivo: motivo }),
      retirar: (id: string, retirar: boolean) => llamar<MundialAdmin>(rpc, "mundialito_admin_retirar", { p_id: id, p_retirar: retirar }),
      duplicar: (id: string) => llamar<MundialAdmin>(rpc, "mundialito_admin_duplicar", { p_id: id }),
      borrar: (id: string) => llamar<boolean>(rpc, "mundialito_admin_borrar", { p_id: id }),
    },
  };
}
export type ClienteMundialito = ReturnType<typeof clienteMundialito>;
