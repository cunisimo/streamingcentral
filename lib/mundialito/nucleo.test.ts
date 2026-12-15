import assert from "node:assert/strict";
import test from "node:test";
import { destinoTrasLogin } from "../torneos/torneo-nucleo.ts";
import {
  destinoMundialito, mensajeCampeona, mensajeCruce, mensajeMundial, mensajeError, penales, pathDePoster, recorrido,
  invitaAVotar, rutaCruce, rutaMundial, suerte, textoAvance, textoCierre, urlPoster, volverDeCruce,
  type CruceMu, type MundialMu, type ResumenMu, type TituloMu,
} from "./nucleo.ts";

const M = "11111111-2222-4333-8444-555555555555";
const C = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const t = (pos: number, titulo: string): TituloMu => ({ pos, tipo: "movie", tmdb_id: pos, titulo, anio: 2000, poster: "/x.jpg" });
const cruce = (x: Partial<CruceMu>): CruceMu => ({
  id: C, ronda: 1, numero: 1, a: 1, b: 2, fase: "votacion", abierto: true, abre: null, cierra: null, mi_voto: null,
  pct_a: null, pct_b: null, parcial: false, votos_a: null, votos_b: null, ganador: null, resolucion: null, sorteo: null, resuelto_en: null, ...x,
});

test("mensajes: cruce, ganadora y mundial, en líneas y con el enlace público de app.yump.ar", () => {
  const m = mensajeCruce({ id: M, nombre: "Noches de terror" }, cruce({}), t(1, "Alien"), t(2, "Scream"));
  assert.equal(m.texto, "🔥 Alien vs. Scream: ¿cuál pasa a cuartos?\n🗳️ Elegí tu favorita en «Noches de terror» de Mundialito Yump.\n👇 Votá acá");
  assert.equal(m.url, `https://app.yump.ar/jugar/mundialito/cruce/?m=${M}&c=${C}`);
  assert.match(mensajeCruce({ id: M, nombre: "X" }, cruce({ ronda: 3 }), t(1, "A"), t(2, "B")).texto, /¿cuál pasa a la final\?/);
  assert.match(mensajeCruce({ id: M, nombre: "X" }, cruce({ ronda: 4 }), t(1, "A"), t(2, "B")).texto, /¿cuál gana la final\?/);
  const camp = mensajeCampeona({ id: M, nombre: "Series que marcaron época", campeon: t(1, "Breaking Bad"), final: { cruce: C, rival: t(2, "Seis pies bajo tierra"), pct_ganador: 58, votos_ganador: 58, votos_rival: 42, resolucion: "votos", motivo_sorteo: null } });
  assert.equal(camp?.texto, "🏆 ¡Breaking Bad ganó «Series que marcaron época»!\n🎬 La comunidad la eligió en Mundialito Yump.\n📊 Final: 58 % contra 42 % ante Seis pies bajo tierra.\n👇 Mirá su recorrido");
  assert.equal(camp?.url, `https://app.yump.ar/jugar/mundialito/mundial/?id=${M}`);
  assert.doesNotMatch(camp!.titulo + camp!.texto, /campeona/i);
  // Final sorteada: nunca «ganó» ni porcentajes, como si hubiera sido por votos; dice por qué hubo sorteo.
  const empate = mensajeCampeona({ id: M, nombre: "S", campeon: t(1, "Interestelar"), final: { cruce: C, rival: t(2, "Alien"), pct_ganador: 50, votos_ganador: 3, votos_rival: 3, resolucion: "sorteo", motivo_sorteo: "empate" } });
  assert.equal(empate?.texto, "⚽ ¡Por penales! Interestelar se quedó con «S» en Mundialito Yump.\n🤝 La final ante Alien terminó empatada (3 a 3) y se definió por sorteo.\n👇 Mirá su recorrido");
  const vacia = mensajeCampeona({ id: M, nombre: "S", campeon: t(1, "Interestelar"), final: { cruce: C, rival: t(2, "Alien"), pct_ganador: null, votos_ganador: 0, votos_rival: 0, resolucion: "sorteo", motivo_sorteo: "sin_votos" } });
  assert.match(vacia!.texto, /🎲 La final ante Alien no recibió votos y se definió por sorteo\./);
  for (const x of [empate!, vacia!]) assert.doesNotMatch(x.texto, /ganó|%|votada|eligió/i);
  assert.equal(mensajeMundial({ id: M, nombre: "N", ronda: 1 }).texto, "🎬 ¡Se juega «N» en Mundialito Yump!\n🏆 Van los octavos: elegí tus favoritas y llevalas hasta la final.\n🗳️ Votá acá 👇");
  assert.match(mensajeMundial({ id: M, nombre: "N", ronda: 3 }).texto, /Van las semifinales/);
  assert.match(mensajeMundial({ id: M, nombre: "N", ronda: 4 }).texto, /^🎬 ¡Se juega la final de «N»/);
  // Cada mensaje termina en su línea de llamada, así el enlace queda solo en la última línea.
  for (const x of [m, camp!, empate!, mensajeMundial({ id: M, nombre: "N", ronda: 2 })]) assert.ok(x.texto.split("\n").length >= 3 && !x.texto.endsWith("\n"));
});

test("cierre: textos por tramo", () => {
  const ahora = Date.parse("2027-01-01T12:00:00Z");
  const en = (h: number) => new Date(ahora + h * 3600_000).toISOString();
  assert.equal(textoCierre(en(29), ahora), "Cierra en 1 día y 5 h");
  assert.equal(textoCierre(en(48), ahora), "Cierra en 2 días");
  assert.equal(textoCierre(en(5.5), ahora), "Cierra en 5 h");
  assert.equal(textoCierre(en(0.25), ahora), "Cierra en 15 min");
  assert.equal(textoCierre(en(-1), ahora), "Cerrando…");
});

test("suerte del voto y «¡Por penales!»: empate y sin votos se distinguen", () => {
  assert.equal(suerte(cruce({ mi_voto: "a" })), "abierta");
  assert.equal(suerte(cruce({ mi_voto: "b", fase: "resuelto", ganador: 2 })), "avanzo");
  assert.equal(suerte(cruce({ mi_voto: "b", fase: "resuelto", ganador: 2, ronda: 4 })), "campeona");
  assert.equal(suerte(cruce({ mi_voto: "a", fase: "resuelto", ganador: 2 })), "eliminada");
  assert.equal(suerte(cruce({})), null);
  const sorteado = (motivo: "empate" | "sin_votos", ronda = 1) =>
    cruce({ fase: "resuelto", ronda, resolucion: "sorteo", ganador: 1, sorteo: { motivo, valor: 4, regla: "par", en: "2027-01-01T00:00:00Z" } });
  assert.deepEqual(penales(sorteado("empate"), "Interestelar"), { titular: "⚽ ¡Por penales! Avanza Interestelar.", detalle: "El cruce terminó empatado y se resolvió por sorteo." });
  assert.deepEqual(penales(sorteado("sin_votos"), "Interestelar"), { titular: "⚽ ¡Por penales! Avanza Interestelar.", detalle: "El cruce no recibió votos y se resolvió por sorteo." });
  assert.deepEqual(penales(sorteado("empate", 4), "Interestelar"), { titular: "⚽ ¡Por penales! Interestelar es la campeona.", detalle: "La final terminó empatada y se resolvió por sorteo." });
  assert.equal(penales(sorteado("sin_votos", 4), "Interestelar")!.detalle, "La final no recibió votos y se resolvió por sorteo.");
  assert.equal(penales(cruce({ fase: "resuelto", resolucion: "votos", ganador: 1 }), "X"), null);
  assert.equal(penales(cruce({}), "X"), null);
});

test("avance de la tarjeta", () => {
  const r = (x: Partial<ResumenMu>) => ({ total_ronda: 8, votados_ronda: 0, faltan: 8, abiertos: 8, ...x }) as ResumenMu;
  assert.equal(textoAvance(r({})), "8 cruces para votar");
  assert.equal(textoAvance(r({ votados_ronda: 3, faltan: 5 })), "Votaste 3 de 8");
  assert.equal(textoAvance(r({ votados_ronda: 8, faltan: 0 })), "Votaste todo");
  assert.equal(textoAvance(r({ total_ronda: 1, faltan: 1 })), "Te falta votar la final");
  assert.equal(textoAvance(r({ faltan: null })), "8 cruces para votar");
  // Sin sesión, cuenta lo que se puede votar ahora, no los ocho de la ronda.
  assert.equal(textoAvance(r({ faltan: null, abiertos: 0 })), "Nada para votar ahora");
  assert.equal(invitaAVotar(r({ faltan: null, abiertos: 0 })), false);
  assert.equal(invitaAVotar(r({ faltan: null, abiertos: 2 })), true);
  assert.equal(invitaAVotar(r({ faltan: 0 })), false);
});

test("rutas, vuelta tras iniciar sesión (lista blanca) y flecha del cruce", () => {
  assert.equal(destinoMundialito(rutaCruce(M, C)), rutaCruce(M, C));
  assert.equal(destinoTrasLogin(rutaMundial(M)), rutaMundial(M));
  for (const malo of ["/jugar/mundialito/cruce/?m=1&c=2", `//evil.com/jugar/mundialito/mundial/?id=${M}`, `/jugar/mundialito/mundial/?id=${M}&x=1`, "/jugar/mundialito/../cuenta", "https://evil.com"]) {
    assert.equal(destinoTrasLogin(malo), null, malo);
  }
  const m = { id: M, ronda: 2, fase: "en_juego" as const };
  assert.equal(volverDeCruce(m, 2, null), rutaMundial(M));
  assert.equal(volverDeCruce(m, 1, null), rutaMundial(M, { ronda: 1 }));
  assert.equal(volverDeCruce(m, 1, "votos"), "/jugar/mundialito/votos");
  assert.equal(volverDeCruce(m, 4, "ganadores"), "/jugar/mundialito/ganadores");
});

test("pósters: sólo paths de TMDB; la URL del panel se reduce al path", () => {
  assert.equal(urlPoster("/abc.jpg", 342), "https://image.tmdb.org/t/p/w342/abc.jpg");
  assert.equal(urlPoster("javascript:alert(1)"), null);
  assert.equal(urlPoster(null), null);
  assert.equal(pathDePoster("https://image.tmdb.org/t/p/w342/abc.jpg"), "/abc.jpg");
  assert.equal(pathDePoster("https://evil.com/x.png"), null);
});

test("recorrido de la campeona y errores", () => {
  const cruces = [cruce({ ronda: 1, numero: 1, a: 1, b: 2, ganador: 1 }), cruce({ ronda: 1, numero: 2, a: 3, b: 4 }), cruce({ ronda: 2, numero: 1, a: 1, b: 3 }), cruce({ ronda: 3, numero: 1, a: 1, b: 9 }), cruce({ ronda: 4, numero: 1, a: 12, b: 1 })];
  const m = { campeon: t(1, "A"), cruces } as unknown as MundialMu;
  assert.deepEqual(recorrido(m).map((c) => c.ronda), [1, 2, 3, 4]);
  assert.equal(mensajeError(new Error("mundialito_cruce_cerrado")), "Este cruce ya cerró.");
  assert.equal(mensajeError(new Error("otra cosa")), "Algo salió mal. Probá de nuevo.");
});
