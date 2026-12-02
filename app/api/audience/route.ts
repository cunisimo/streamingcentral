import { NextRequest, NextResponse } from "next/server";
import { audienceTitles } from "@/lib/enrich";
import type { PlatformCode } from "@/lib/types";
import { conCors, opcionesCors } from "@/lib/cors";
import { conFrontera } from "@/lib/fondo-frontera";

export const dynamic = "force-dynamic";

async function manejar(req: NextRequest) {
  const a = req.nextUrl.searchParams.get("a") || "";
  const providers = (req.nextUrl.searchParams.get("providers")?.split(",").filter(Boolean) || []) as PlatformCode[];
  try {
    return NextResponse.json({ items: await audienceTitles(a, providers) });
  } catch (e) {
    return NextResponse.json({ error: String(e), items: [] }, { status: 500 });
  }
}

// CORS para el contenedor. `manejar` es el cuerpo de siempre, sin cambios:
// `conCors` envuelve la Response FINAL, así que ningún camino de salida queda
// sin encabezados. `opcionesCors` NO recibe el handler, así que el preflight no
// puede ejecutar la lógica de la ruta. Ver lib/cors.ts.
export const GET = conFrontera(conCors(manejar, "GET"));
export const OPTIONS = opcionesCors("GET");
