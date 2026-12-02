// Banco de la copia utilizable (02/12/2026): los tres casos por separado, en UN proceso (la
// caché en memoria sobrevive entre casos), con TMDB real y sin Redis.
//
//   node --env-file=<env local con TMDB_READ_TOKEN> --import ./scripts/cargar-lib.mjs scripts/banco/medir-copia-utilizable.mjs
//
//   1. SIN CACHÉ     una combinación de tipos nunca pedida, todo vacío;
//   2. FRESCO        otra combinación de tipos: las disponibilidades (`pv3:`) recién guardadas;
//   3. COPIA VENCIDA otra combinación, con el reloj de «fresco hasta» corrido 13 h (pasó la
//                    fresca de 12 h, dentro de la copia de 72 h). No toca el vencimiento real.
//   4. Después de 3, se espera a que terminen las actualizaciones de fondo y se cuentan.
// Cada caso cambia los tipos de los rieles: es otra clave de Home (no un HIT del Home entero),
// así se mide lo que cuesta componer con los datos por título en cada estado.
import { homePayload } from "../../lib/home.ts";
import { desfasarRelojSwr } from "../../lib/cache.ts";

const PLATAFORMAS = (process.env.MEDIR_PLATAFORMAS ?? "pp,at,mb").split(",");
const COMBOS = [
  { accion: "movie", scifi: "tv", terror: "movie", drama: "tv", comedia: "movie", documental: "tv", ultimos: "movie" },
  { accion: "tv", scifi: "tv", terror: "movie", drama: "tv", comedia: "movie", documental: "tv", ultimos: "movie" },
  { accion: "tv", scifi: "movie", terror: "movie", drama: "tv", comedia: "movie", documental: "tv", ultimos: "movie" },
];

async function caso(nombre, types) {
  const t0 = Date.now();
  const r = await homePayload({ providers: PLATAFORMAS, types });
  const ms = Date.now() - t0;
  console.log(`>>> ${nombre.padEnd(14)} ${String(ms).padStart(6)} ms | rieles con tarjetas ${r.rails.filter((x) => x.items.length).length}/${r.rails.length} | degradado ${r.degradado}`);
}

console.log(`plataformas: ${PLATAFORMAS.join(",")}`);
await caso("1 sin caché", COMBOS[0]);
await caso("2 fresco", COMBOS[1]);
desfasarRelojSwr(13 * 60 * 60 * 1000);
await caso("3 copia vencida", COMBOS[2]);
const t0 = Date.now();
await new Promise((r) => setTimeout(r, 25_000));
console.log(`4 fondo: se esperaron ${Math.round((Date.now() - t0) / 1000)} s a que terminaran las actualizaciones (ver las líneas [swr] arriba)`);
process.exit(0);
