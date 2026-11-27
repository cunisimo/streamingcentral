// Etapa 3 · el prototipo de torneos privados es SÓLO para revisar: no es producto,
// no toca la base, no viaja en Android y no altera lo aprobado de la etapa 2.
// Fija también la simplificación de UX pedida por el dueño el 27/11.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { excluidaDeApp } from "../../../../scripts/build-capacitor.mjs";
import { prototipoTorneosHabilitado } from "../../../../lib/torneos/prototipo-habilitado.ts";

const leer = (rel: string) => readFileSync(new URL(`../../../../${rel}`, import.meta.url), "utf8");
const proto = leer("components/juegos/torneos/prototipo/PrototipoTorneos.tsx");
const datos = leer("components/juegos/torneos/prototipo/datos.ts");
const sinComentarios = (s: string) => s.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*\*[\s\S]*?\*\//g, "");
const codigo = sinComentarios(proto);
/** El producto: todo menos la barra de revisión. */
const producto = codigo.replace(/function BarraRevision[\s\S]*?\r?\n\}\r?\n/, "");

test("guardas: 404 en producción y fuera del artefacto Android", () => {
  assert.equal(prototipoTorneosHabilitado({ NODE_ENV: "production" }), false);
  assert.equal(prototipoTorneosHabilitado({ NODE_ENV: "development" }), true);
  assert.match(leer("app/revision-local/torneos/page.tsx"), /if \(!prototipoTorneosHabilitado\(\)\) notFound\(\);/);
  assert.equal(excluidaDeApp("revision-local/torneos/page.tsx"), true);
});

test("sin backend: el prototipo no consulta ni escribe en la base", () => {
  for (const src of [proto, datos]) assert.doesNotMatch(src, /supabase|\.rpc\(|clienteTrivia|useClienteTrivia|fetch\(/);
});

test("el reconocimiento del torneo nunca es el trofeo dorado del Don Tito de Oro", () => {
  assert.doesNotMatch(proto, /TROFEO|trofeo\.webp|trofeo-sm\.webp|jt-insignia"|jt-btn-oro/);
  assert.doesNotMatch(proto, /trofeo=\{(?!false\})/);
  assert.match(proto, /className=\{`jt-to-medalla/);
});

test("cada torneo identifica su juego", () => {
  assert.match(datos, /juego: JuegoTorneo/);
  assert.match(proto, /kicker=\{`Torneo · \$\{NOMBRE_JUEGO\.trivia\}`\}/);
  assert.match(proto, /\{NOMBRE_JUEGO\.trivia\} · \{textoPeriodo\(x\.periodo\)\}/);
});

test("lo aprobado no cambia: ni la subnavegación real de la trivia ni la portada de Yump Play", () => {
  assert.doesNotMatch(leer("components/juegos/trivia/RankingPiezas.tsx"), /Grupos|grupos|Mis torneos/);
  const area = leer("components/juegos/AreaPantalla.tsx").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(area, /Podio|CompetenciaTrivia|api\.ranking|\/torneos|Mis torneos|\/grupos|Mis grupos/);
});

test("diseño vigente: torneos independientes, sin grupos ni inscripción en torneos futuros", () => {
  for (const src of [codigo, sinComentarios(datos)]) assert.doesNotMatch(src, /[Gg]rupo/);
  assert.match(proto, /Sólo te anota en este torneo/);
});

test("revisión separada del producto: estados y decisiones pendientes sólo en la barra", () => {
  assert.doesNotMatch(producto, /<Propuesta|jt-to-prop/, "una marca de propuesta quedó en el producto");
  assert.doesNotMatch(producto, /href=\{`#torneo\/\$\{e\}`\}/, "el estado volvió a ser un selector");
  assert.match(proto, /aria-label="Revisión del prototipo \(no es parte del producto\)"/);
  const props = /const PROPUESTAS[^=]*=\s*\{([\s\S]*?)\};/.exec(proto)?.[1] ?? "";
  const numeros = new Set((props.match(/\d+/g) ?? []).map(Number));
  for (const n of [1, 2, 4, 5, 6]) assert.ok(numeros.has(n), `falta la decisión ${n}`);
  assert.ok(!numeros.has(3), "la decisión 3 (resultados previos al ingreso) ya no existe");
});

test("estado como etiqueta; «en revisión» se presenta como «Finalizando» con resultados provisionales", () => {
  assert.match(proto, /en_revision: "Finalizando"/);
  assert.doesNotMatch(producto, /En revisión/);
  assert.match(proto, /Resultados finales el \{finalesEl\(t\)\}/);
  assert.match(proto, /"Clasificación provisional"/);
});

test("invitación compacta y en un solo lugar; alternativas sólo si falla", () => {
  assert.equal((producto.match(/<Invitar\b/g) ?? []).length, 1);
  assert.match(proto, /Invitá a alguien/);
  assert.match(proto, /className="jt-btn jt-to-btn-wa[^"]*"[^>]*>.*Enviar por WhatsApp/);
  assert.doesNotMatch(producto, /Así llega el mensaje|jt-to-burbuja|jt-to-enlace|¿No usás WhatsApp\?/);
  assert.match(proto, /resultado === "bloqueado" && \(<div className="jt-aviso jt-to-alt" role="alert">/);
  assert.match(proto, /abrirWhatsapp\(m,/);
  assert.doesNotMatch(producto, /[Ee]nviad[ao]s? por WhatsApp/);
});

test("reglas: el texto del dueño (27/11), en un solo acordeón y en una sola pantalla", () => {
  assert.equal((producto.match(/Cómo funciona el torneo<\/span>/g) ?? []).length, 1);
  assert.equal((producto.match(/<ReglasTorneo /g) ?? []).length, 1, "el acordeón se usa en una sola pantalla");
  for (const regla of [
    "Sumate antes del inicio. Las inscripciones cierran cuando empieza el torneo.",
    "jugá la trivia diaria con tu cuenta. No tenés que jugar otra partida: tu resultado suma en este torneo y en el ranking general de la trivia.",
    "Gana quien acumule más respuestas correctas. Si hay empate, gana quien haya tardado menos en total, incluyendo las respuestas incorrectas y las preguntas sin responder.",
    "Si también empatan en tiempo, comparten el puesto. Si quedan primeros, comparten la medalla.",
    "Cuando se confirman los resultados finales, Yump anuncia automáticamente al campeón.",
    "Jugar sin iniciar sesión y las partidas del archivo no suman.",
  ]) assert.equal(producto.split(regla).length - 1, 1, `regla ausente o repetida: ${regla.slice(0, 40)}`);
  assert.match(producto, /<li>Del \{fechaCorta\(t\.periodo\.inicio\)\} al \{fechaCorta\(t\.periodo\.fin\)\}, jugá/);
  assert.doesNotMatch(producto, /medianoche|24 horas|24 h|Cuentan sólo estos desafíos|jt-to-dias|function Dias/);
});

test("inscripción: cierra al empezar; sin resultados anteriores al ingreso", () => {
  assert.match(proto, /const puedeInscribirse = \(x: TorneoProto\) => x\.inscripcionAbierta && x\.estado === "pendiente";/);
  assert.doesNotMatch(producto, /Entrás con|ya jugaste|MIAS_INVITACION/);
  assert.match(datos, /id: "maraton"[\s\S]*?estado: "pendiente"/);
});

test("salir: sólo un botón secundario, sin tarjeta ni título", () => {
  assert.doesNotMatch(producto, /Tu participación/);
  assert.match(proto, /className="jt-to-link jt-to-salir"[^\n]*>Salir del torneo</);
});

test("campeón automático: ninguna acción humana para elegirlo", () => {
  assert.doesNotMatch(producto, /[Cc]oronar|[Ee]legir (al )?ganador|[Cc]onfirmar (al )?campe[oó]n|[Ee]legir (al )?campe[oó]n/);
  assert.match(proto, /medallasPendientes\(x\.id, clasificar\(x\.totales\), medallas\)/);
  assert.match(proto, /Simular el cierre automático/);
});

test("administración discreta: «Opciones del torneo» sólo para quien organiza", () => {
  assert.match(proto, /aria-label="Opciones del torneo" aria-haspopup="menu"/);
  assert.match(proto, /\{org && <OpcionesTorneo/);
  assert.doesNotMatch(producto, />Administrar</);
});

test("ingreso: el destino después de iniciar sesión pasa por la lista blanca", () => {
  assert.match(proto, /destinoTrasLogin\(leerSesion\(CLAVE_VOLVER\)\)/);
  assert.match(proto, /escribirSesion\(CLAVE_VOLVER, rutaInvitacion\(t\.token\)\)/);
});
