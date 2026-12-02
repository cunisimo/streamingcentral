import { NextRequest, NextResponse } from "next/server";
import { recomendaciones, MAX_ORIGENES, type Senal, type SenalEntrada } from "@/lib/reco";
import { usuarioDeToken } from "@/lib/supabase";
import { descartesDeToken } from "@/lib/reco-descartes-servidor";
import { senalesDeToken } from "@/lib/reco-senales-servidor";
import type { MediaType, PlatformCode } from "@/lib/types";
import { conCors, opcionesCors } from "@/lib/cors";
import { conFrontera } from "@/lib/fondo-frontera";

export const dynamic = "force-dynamic";
// Enriquece hasta 80 candidatos (1 providersOf cada uno). Con todo cacheado es
// medio segundo; en frío puede irse a varios. No bloquea al Home — se pide
// aparte y después.
export const maxDuration = 60;

// POST y no GET por dos razones. La primera es de tamaño: las exclusiones son
// todo lo que el usuario calificó, listó o vio MÁS lo que ya está en el Home
// (unos 274 títulos), y eso no entra cómodo en una URL. La segunda es de
// higiene: son datos personales y no tienen por qué quedar en logs de acceso ni
// en el historial del navegador.
//
// SESIÓN Y LECTURAS. La ruta exige el token y, con él, lee del lado del
// servidor las señales (con fecha) y los descartes del usuario; la RLS
// `auth.uid() = user_id` lo permite sólo con ese token. El cliente sigue
// mandando señales y exclusiones: las señales son el respaldo si la lectura
// falla, y las exclusiones se suman siempre a lo que lee el servidor. Ver el
// encabezado de lib/reco.ts.
interface Cuerpo {
  senales?: { tipo?: string; id?: number; peso?: number }[];
  excluir?: string[];
  providers?: string[];
}

const esTipo = (v: unknown): v is MediaType => v === "movie" || v === "tv";

async function manejar(req: NextRequest) {
  // SESIÓN OBLIGATORIA, y no por privacidad: por costo. El endpoint no lee datos
  // de nadie —las señales las manda quien pide— así que sin autenticar no se
  // filtraba nada. Lo que sí pasaba es que CADA pedido puede disparar hasta 80
  // llamadas a TMDB, y eso en un bucle vacía la cuota. Es el mismo agujero que
  // el `fresh=1` del Home.
  //
  // Hasta acá "solo para conectados" lo cumplía la interfaz, que es una
  // convención y no un límite: la URL se puede pedir a mano.
  //
  // El token viaja en el header y NO se loguea. Sirve para validar la sesión y
  // para leer señales y descartes con la RLS del usuario; su id no se guarda ni
  // entra en la clave de cache.
  const auth = req.headers.get("authorization");
  const token = auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7) : null;
  // Los descartes se leen EN PARALELO con la validación del token: con un token
  // inválido la RLS no devuelve filas y el resultado se tira igual, así que no
  // hay nada que esperar en serie. Ver lib/reco-descartes-servidor.ts.
  //
  // Las señales también (lib/reco-senales-servidor.ts): traen la fecha que el
  // cliente no manda, y así la recencia vale igual para la web, Android 1.2.0 y
  // el AAB 5, sin tocar el bundle.
  const [usuario, descartes, delServidor] = await Promise.all([
    usuarioDeToken(token),
    token ? descartesDeToken(token) : Promise.resolve(null),
    token ? senalesDeToken(token) : Promise.resolve(null),
  ]);
  if (!usuario) {
    return NextResponse.json({ items: [], motivo: "sin-sesion" }, { status: 401 });
  }

  let cuerpo: Cuerpo;
  try {
    cuerpo = await req.json();
  } catch {
    return NextResponse.json({ items: [], motivo: "sin-senales" }, { status: 400 });
  }

  // Saneado explícito: esto viene del cliente y entra directo a claves de cache
  // y a URLs de TMDB. Se descarta lo que no tenga la forma esperada en vez de
  // confiar en que el cliente la respete.
  const delCliente: Senal[] = (cuerpo.senales ?? [])
    .filter((s) => esTipo(s.tipo) && Number.isInteger(s.id) && (s.peso === 1 || s.peso === 2 || s.peso === 3))
    .map((s) => ({ tipo: s.tipo as MediaType, id: s.id as number, peso: s.peso as 1 | 2 | 3 }))
    // Se corta acá también, no solo en `recomendaciones`: sin esto alguien puede
    // mandar mil señales y hacer trabajar al servidor de más.
    .slice(0, MAX_ORIGENES * 4);

  const excluir = (cuerpo.excluir ?? [])
    .filter((k): k is string => typeof k === "string" && /^(movie|tv):\d+$/.test(k))
    .slice(0, 2000)
    // Los descartes van DESPUÉS del recorte del cliente y sin entrar en él: si
    // compartieran el tope, cada descarte nuevo empujaría afuera un título
    // calificado. Entran en la clave de cache del riel (`huella` en lib/reco.ts),
    // así que un descarte nuevo rearma el riel en la carga siguiente y el hueco
    // se rellena con el siguiente candidato.
    .concat(descartes ?? [])
    // Lo que el servidor leyó para armar señales TAMBIÉN se excluye (resguardo
    // del dueño, 31/10): si el cliente mandara una lista incompleta, un título
    // votado no puede volver recomendado.
    .concat(delServidor?.claves ?? []);

  // Con la lectura del servidor, sus señales mandan (traen rango). Si falló, las
  // del cliente, sin rango: los orígenes se eligen como antes, por peso.
  const senales: SenalEntrada[] = delServidor ? delServidor.senales : delCliente;

  const providers = (cuerpo.providers ?? []).filter((p): p is string => typeof p === "string") as PlatformCode[];

  try {
    const res = await recomendaciones({ senales, excluir, providers });
    return NextResponse.json(res);
  } catch (e) {
    // El riel es opcional por diseño: si falla, se oculta y el Home no se
    // entera. Se loguea el error PERO NUNCA las señales ni las exclusiones —
    // son el historial de una persona.
    console.error("[api/te-va-a-gustar] falló —", e);
    return NextResponse.json({ items: [], motivo: "sin-candidatos" }, { status: 500 });
  }
}

// CORS para el contenedor. `manejar` es el cuerpo de siempre, sin cambios:
// `conCors` envuelve la Response FINAL, así que ningún camino de salida queda
// sin encabezados. `opcionesCors` NO recibe el handler, así que el preflight no
// puede ejecutar la lógica de la ruta. Ver lib/cors.ts.
export const POST = conFrontera(conCors(manejar, "POST"));
export const OPTIONS = opcionesCors("POST");
