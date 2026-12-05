import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CLAVE_PRESENTACION, TEXTOS, debeMostrarse, entroPorHome, modoPrueba, type EntradaPresentacion,
} from "./presentacion.ts";
import { atenderAtrasEnDialogo, registrarCierreConAtras } from "../atras-dialogo.ts";

const leer = (r: string) => readFileSync(new URL(`../../${r}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const base: EntradaPresentacion = {
  estado: { yump_play: true, acceso: true, presentacion: true, presentacion_vista: false },
  conCuenta: true, vistaEnDispositivo: false, prueba: false, entradaPorHome: true,
};

test("textos aprobados por el dueño, sin «Ahora no», y el botón lleva a la portada de Yump Play", () => {
  assert.equal(TEXTOS.titulo, "¡Llegó Yump Play!");
  assert.equal(TEXTOS.texto, "Juegos de cine y series para divertirte y competir. Probá Trivia Yump, subí en el ranking y desafiá a tus amigos.");
  assert.equal(TEXTOS.boton, "Descubrir Yump Play");
  assert.equal(TEXTOS.destino, "/jugar");
  const comp = leer("components/juegos/PresentacionYumpPlay.tsx");
  assert.doesNotMatch(comp.replace(/^\s*\/\/.*$/gm, ""), /Ahora no/);
  assert.equal([...comp.matchAll(/<button /g)].length, 1, "una sola × y ningún otro botón");
});

test("caso base: se muestra", () => assert.equal(debeMostrarse(base), true));

test("sin respuesta, sin acceso a Yump Play o con el interruptor público apagado: no", () => {
  assert.equal(debeMostrarse({ ...base, estado: null }), false);
  assert.equal(debeMostrarse({ ...base, estado: { ...base.estado, acceso: false } }), false);
  assert.equal(debeMostrarse({ ...base, estado: { yump_play: true, presentacion: true } }), false, "sin `acceso` (base vieja): no");
  assert.equal(debeMostrarse({ ...base, estado: { ...base.estado, presentacion: false } }), false);
  assert.equal(debeMostrarse({ ...base, estado: { yump_play: true, acceso: true } }), false, "antes de la 032: apagada");
});

test("la compilación de prueba ignora SÓLO el interruptor público", () => {
  const apagada = { ...base, estado: { ...base.estado, presentacion: false } };
  assert.equal(debeMostrarse({ ...apagada, prueba: true }), true);
  assert.equal(debeMostrarse({ ...apagada, prueba: true, estado: { ...apagada.estado, acceso: false } }), false);
  assert.equal(debeMostrarse({ ...apagada, prueba: true, vistaEnDispositivo: true }), false);
  assert.equal(modoPrueba("prueba"), true);
  for (const v of [undefined, "", "1", "true", "PRUEBA"]) assert.equal(modoPrueba(v), false);
});

test("una vez: cuenta en la base, invitado en el dispositivo", () => {
  assert.equal(debeMostrarse({ ...base, estado: { ...base.estado, presentacion_vista: true } }), false);
  assert.equal(debeMostrarse({ ...base, vistaEnDispositivo: true }), false);
  const invitado = { ...base, conCuenta: false, estado: { ...base.estado, presentacion_vista: false } };
  assert.equal(debeMostrarse(invitado), true);
  assert.equal(debeMostrarse({ ...invitado, vistaEnDispositivo: true }), false);
});

test("sólo si la sesión entró por el Home: nunca tras una invitación, una ficha o un enlace externo", () => {
  assert.equal(entroPorHome("/", false), true);
  assert.equal(entroPorHome("/index.html", false), true);
  assert.equal(entroPorHome(null, false), true);
  assert.equal(entroPorHome("/", true), false, "app abierta por un enlace (invitación o ficha)");
  for (const r of ["/torneo", "/jugar/torneos/invitacion", "/titulo/movie/1", "/t", "/onboarding", "/s", "/jugar/trivia"]) {
    assert.equal(entroPorHome(r, false), false, r);
  }
  assert.equal(debeMostrarse({ ...base, entradaPorHome: false }), false);
});

test("montada sólo en el Home, con la misma consulta que el banner, y la entrada registrada en el layout", () => {
  assert.match(leer("components/CatalogView.tsx"), /<PresentacionYumpPlay \/>/);
  for (const f of ["components/DetailView.tsx", "app/onboarding/page.tsx", "components/juegos/AreaPantalla.tsx"]) {
    assert.doesNotMatch(leer(f), /PresentacionYumpPlay/, f);
  }
  assert.match(leer("components/juegos/PresentacionYumpPlay.tsx"), /useEstadoJuegos\(ready, uid\)/);
  assert.match(leer("components/juegos/YumpPlayBanner.tsx"), /useEstadoJuegos\(ready, uid\)/);
  const enlaces = leer("components/nativo/EnlacesEntrantes.tsx");
  assert.match(enlaces, /registrarEntrada\(\);\n\s+if \(!ES_NATIVO\) return;/, "registra la entrada también en la web");
  assert.match(enlaces, /marcarEntradaExterna\(\); router\.replace\(ruta\)/);
});

test("la 032 es aditiva, nace apagada y la clave coincide con el cliente", () => {
  const sql = leer("supabase/migrations/032_yump_play_presentacion.sql");
  assert.match(sql, new RegExp(`insert into juegos_presentaciones \\(clave\\) values \\('${CLAVE_PRESENTACION.replace(".", "\\.")}'\\) on conflict`));
  assert.match(sql, /activa boolean not null default false/);
  assert.doesNotMatch(sql.replace(/on delete cascade/g, ""), /\b(drop|delete|truncate|alter table juegos_config)\b/i);
  assert.match(sql, /revoke all on juegos_presentaciones, juegos_presentaciones_vistas from anon, authenticated;/);
  assert.match(sql, /grant execute on function juegos_estado\(\) to anon, authenticated;/);
  assert.match(sql, /revoke all on function juegos_presentacion_vista\(\) from public, anon;/);
  assert.match(sql, /'acceso', juegos_area_activa\(\)/, "conserva los datos de la 029");
});

test("Atrás de Android cierra el diálogo abierto antes de navegar o salir", () => {
  let cerrado = 0;
  const quitar = registrarCierreConAtras(() => { cerrado++; });
  assert.equal(atenderAtrasEnDialogo(), true);
  assert.equal(cerrado, 1);
  assert.equal(atenderAtrasEnDialogo(), false);
  quitar();
  const q2 = registrarCierreConAtras(() => { cerrado++; });
  q2();
  assert.equal(atenderAtrasEnDialogo(), false, "retirado al cerrarse");
  assert.match(leer("components/nativo/AtrasNativo.tsx"), /if \(atenderAtrasEnDialogo\(\)\) return;\n\s+if \(canGoBack/);
});

test("la compilación de prueba nunca llega a un AAB", () => {
  const g = leer("android/app/build.gradle");
  assert.match(g, /tasks\.matching \{ it\.name == "bundleRelease" \}\.configureEach \{\n\s+dependsOn\("verificarNoEsPrueba"\)/);
  assert.match(g, /if \(compilacionPrueba\) applicationIdSuffix "\.prueba"/);
  assert.match(g, /buildConfigField "boolean", "META_POR_DEFECTO", compilacionPrueba \? "false" : "true"/);
  assert.match(leer("scripts/build-capacitor.mjs"), /if \(presentacionPrueba\) env\.NEXT_PUBLIC_YUMP_PLAY_PRESENTACION = "prueba";/);
});
