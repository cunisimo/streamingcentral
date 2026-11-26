// Etapa 3 · el prototipo de torneos privados es SÓLO para revisar: no es producto,
// no toca la base, no viaja en Android y no altera lo aprobado de la etapa 2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { excluidaDeApp } from "../../../../scripts/build-capacitor.mjs";
import { prototipoTorneosHabilitado } from "../../../../lib/torneos/prototipo-habilitado.ts";

const leer = (rel: string) => readFileSync(new URL(`../../../../${rel}`, import.meta.url), "utf8");
const proto = leer("components/juegos/torneos/prototipo/PrototipoTorneos.tsx");
const datos = leer("components/juegos/torneos/prototipo/datos.ts");

test("guardas: 404 en producción y fuera del artefacto Android", () => {
  assert.equal(prototipoTorneosHabilitado({ NODE_ENV: "production" }), false);
  assert.equal(prototipoTorneosHabilitado({ NODE_ENV: "development" }), true);
  assert.match(leer("app/revision-local/torneos/page.tsx"), /if \(!prototipoTorneosHabilitado\(\)\) notFound\(\);/);
  assert.equal(excluidaDeApp("revision-local/torneos/page.tsx"), true);
});

test("sin backend: el prototipo no consulta ni escribe en la base", () => {
  for (const src of [proto, datos]) {
    assert.doesNotMatch(src, /supabase|\.rpc\(|clienteTrivia|useClienteTrivia|fetch\(/);
  }
});

test("el reconocimiento del torneo nunca es el trofeo dorado del Don Tito de Oro", () => {
  assert.doesNotMatch(proto, /TROFEO|trofeo\.webp|trofeo-sm\.webp|jt-insignia"|jt-btn-oro/);
  assert.doesNotMatch(proto, /trofeo=\{(?!false\})/);
  assert.match(proto, /className=\{`jt-to-medalla/);
});

test("cada torneo y clasificación identifica su juego", () => {
  assert.match(datos, /juego: JuegoTorneo/);
  assert.match(proto, /kicker=\{`Torneo · \$\{NOMBRE_JUEGO\.trivia\}`\}/);
  assert.match(proto, /function JuegoChip/);
});

test("lo aprobado no cambia: ni la subnavegación real de la trivia ni la portada de Yump Play", () => {
  assert.doesNotMatch(leer("components/juegos/trivia/RankingPiezas.tsx"), /Grupos|grupos|Mis torneos/);
  const area = leer("components/juegos/AreaPantalla.tsx").replace(/^\s*\/\/.*$/gm, "");
  // (El texto alternativo aprobado del hero menciona «el ranking»: se miran las piezas, no las palabras.)
  assert.doesNotMatch(area, /Podio|CompetenciaTrivia|api\.ranking|\/torneos|Mis torneos|\/grupos|Mis grupos/);
});

test("las decisiones pendientes se marcan como propuesta en pantalla", () => {
  for (const n of [1, 2, 3, 4, 5, 6]) assert.match(proto, new RegExp(`<Propuesta n=\\{${n}\\} />`), `falta la marca de la decisión ${n}`);
});

test("diseño vigente: torneos independientes, sin grupos ni inscripción en torneos futuros", () => {
  for (const src of [proto, datos]) {
    assert.doesNotMatch(src.replace(/^\s*\/\/.*$/gm, ""), /[Gg]rupo/, "quedó una mención a grupos");
    assert.doesNotMatch(src, /los siguientes|próximos torneos que se armen|torneos futuros que/);
  }
  assert.match(proto, /No te anota en otros torneos/);
});

test("invitar: «Enviar por WhatsApp» es la acción principal y un bloqueo ofrece alternativas", () => {
  assert.match(proto, /className="jt-btn jt-to-btn-wa"[^>]*>.*Enviar por WhatsApp/);
  assert.doesNotMatch(proto, /className="jt-btn jt-btn-yump"[^>]*>\s*Copiar/);
  assert.match(proto, /abrirWhatsapp\(m,/);
  assert.match(proto, /resultado === "bloqueado"[\s\S]*role="alert"[\s\S]*Copiar mensaje/);
  assert.doesNotMatch(proto, /[Ee]nviad[ao]s? por WhatsApp|marcar.*enviad/);
});

test("ingreso: el destino después de iniciar sesión pasa por la lista blanca", () => {
  assert.match(proto, /destinoTrasLogin\(leerSesion\(CLAVE_VOLVER\)\)/);
  assert.match(proto, /escribirSesion\(CLAVE_VOLVER, rutaInvitacion\(t\.token\)\)/);
});
