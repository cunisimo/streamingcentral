// Muestra navegable de «Mundialito Yump». Sin backend: los votos viven en este navegador.
// Reusa las clases reales de app/globals.css (jt-*, resenas, dsmp-banner, bottomnav, dlg) y suma
// sólo lo nuevo con prefijo mu- (estilos.css).
(() => {
"use strict";
const T = window.TITULOS, MUNDIALES = window.MUNDIALES;
const CLAVE = "mundialito-muestra-v1";
const RONDAS = ["Octavos", "Cuartos", "Semifinales", "Final"];
const R = { home: "#/", play: "#/jugar", base: "#/jugar/mundialito", ganadores: "#/jugar/mundialito/ganadores", votos: "#/jugar/mundialito/mis-votos" };
const $ = (s, n = document) => n.querySelector(s);

// ------------------------------------------------------------- Estado local
const deEjemplo = () => Object.fromEntries(MUNDIALES.map((m) => [m.id, { ...m.votos }]));
let estado = { votos: deEjemplo(), parcial: true };
try { const g = JSON.parse(localStorage.getItem(CLAVE)); if (g && g.votos) estado = { ...estado, ...g }; } catch {}
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch {} };

// ------------------------------------------------------------------ Modelo
const mundial = (id) => MUNDIALES.find((m) => m.id === id);
const terminado = (m) => m.ronda > 3;
const tit = (k) => ({ k, nombre: T[k][0], anio: T[k][1], img: (w) => `https://image.tmdb.org/t/p/w${w}/${T[k][2]}` });
/** Cruces de una ronda: cerrados, abiertos o futuros (todavía sin títulos). */
function cruces(m, r) {
  let t = m.titulos.map(tit);
  for (let i = 0; i < r; i++) t = m.res[i] ? m.res[i].map(([l], n) => t[n * 2 + l]) : Array(t.length / 2).fill(null);
  return Array.from({ length: t.length / 2 }, (_, n) => {
    const par = [t[n * 2], t[n * 2 + 1]], voto = estado.votos[m.id]?.[`${r}-${n}`];
    const base = { m, r, n, par, voto: voto ?? null, href: `#/jugar/mundialito/m/${m.id}/cruce/${r}-${n}` };
    if (m.res[r]) { const [g, p] = m.res[r][n]; return { ...base, estado: "cerrado", gana: g, pct: g ? [100 - p, p] : [p, 100 - p] }; }
    if (r === m.ronda) return { ...base, estado: "abierto", pct: m.parcial[n] };
    return { ...base, estado: "futuro" };
  });
}
const pendientes = (m) => (terminado(m) ? [] : cruces(m, m.ronda).filter((c) => c.voto === null));
const campeon = (m) => { const f = cruces(m, 3)[0]; return f.par[f.gana]; };
const camino = (m) => { const k = campeon(m).k; return [0, 1, 2, 3].map((r) => cruces(m, r).find((c) => c.par.some((p) => p.k === k))); };
const hrefM = (m) => `#/jugar/mundialito/m/${m.id}`;

// ------------------------------------------------------------------ Piezas
const I = {
  volver: '<path d="M15 5l-7 7 7 7"/>', chev: '<path d="M6 9l6 6 6-6"/>', der: '<path d="M9 6l6 6-6 6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', cuadro: '<path d="M4 5h5v5H4zM4 14h5v5H4zM9 7.5h4v9H9M13 12h7"/>',
};
const WA = '<svg class="mu-ico mu-wa-ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z"/></svg>';
/** «Compartir» abre WhatsApp directo, como «Invitar a alguien» de los torneos. */
const btnCompartir = (que) => `<button type="button" class="jt-btn jt-to-btn-wa jt-btn-ch" data-compartir="${que}">${WA}Compartir</button>`;
const ico = (n, c = "") => `<svg class="mu-ico ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const poster = (t, w = 185, c = "") => `<img class="mu-poster ${c}" src="${t.img(w)}" alt="" loading="lazy" decoding="async" onerror="this.classList.add('mu-sin-img');this.removeAttribute('src')">`;
const arte = (m) => `<span class="mu-arte" aria-hidden="true">${m.arte.map((i) => `<span><img src="${tit(m.titulos[i]).img(342)}" alt="" decoding="async"></span>`).join("")}</span>`;
const nav = (volver) => `<div class="jt-nav-cont"><nav class="jt-nav" aria-label="Navegación"><a class="jt-volver" href="${volver}" aria-label="Volver" title="Volver"><svg viewBox="0 0 24 24" aria-hidden="true">${I.volver}</svg></a></nav></div>`;
const acordeon = (t, cuerpo) => `<section class="resenas jt-reglas" data-acordeon><button type="button" class="resenas-cab" aria-expanded="false"><span class="resenas-t">${t}</span><svg class="resenas-chev" viewBox="0 0 24 24" aria-hidden="true">${I.chev}</svg></button><div class="jt-reglas-cuerpo" hidden>${cuerpo}</div></section>`;
const cab = (titulo, bajada, img) => `<header class="jt-cab"><img class="jt-cab-fondo" src="/juegos/trivia/fondo-1400.webp" alt=""><div class="jt-cab-in"><div class="jt-cab-txt mu-cab-txt"><h1 tabindex="-1">${titulo}</h1><p>${bajada}</p></div><img class="jt-cab-ilus" src="${img}" alt=""></div></header>`;
const avance = (hechos, total) => `<span class="mu-avance" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < hechos ? "on" : ""}"></i>`).join("")}</span>`;
const tabs = (m, act, attr, clase = "") => `<div class="mu-tabs ${clase}" role="group" aria-label="Rondas">${RONDAS.map((r, i) => `<button type="button" aria-pressed="${i === act}" ${attr}="${i}">${r}${i === m.ronda ? '<i title="Ronda actual"></i>' : ""}</button>`).join("")}</div>`;

function bottomNav() {
  const it = [["Inicio", R.home, '<path d="M3 10l9-7 9 7v9a2 2 0 0 1-2 2h-4v-6h-6v6H5a2 2 0 0 1-2-2z"/>'], ["Top", "", '<path d="M6 20V10"/><path d="M12 20V4"/><path d="M18 20v-7"/>'], ["Buscador", "", '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'], ["Mi lista", "", '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>'], ["Mi cuenta", "", '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>']];
  const enHome = (location.hash || "#/") === "#/";
  return `<nav class="bottomnav">${it.map(([t, h, p]) => `<a class="navitem ${h && enHome ? "on" : ""}" href="${h || "#"}" ${h ? "" : `data-fuera="${t}"`}><svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">${p}</svg>${t}</a>`).join("")}</nav>`;
}

/** Cruce en dos renglones: votados, cerrados, futuros y cuadro. Cada lado dice quién pasó y cuál elegiste. */
function partido(c, { chico = false, pie = false } = {}) {
  if (!c.par[0]) return `<div class="mu-partido mu-futuro ${chico ? "mu-chico" : ""}">${[0, 1].map((l) => `<span class="mu-lado"><span class="mu-hueco"></span><span class="mu-nom">${chico ? "A definir" : `Ganadora del cruce ${c.n * 2 + l + 1}`}</span></span>`).join("")}</div>`;
  const cerrado = c.estado === "cerrado", falta = c.estado === "abierto" && c.voto === null;
  const verPct = cerrado || (c.estado === "abierto" && !falta && estado.parcial);
  const lados = c.par.map((t, l) => {
    const mio = c.voto === l, pasa = cerrado && c.gana === l;
    return `<span class="mu-lado ${cerrado ? (pasa ? "mu-pasa" : "mu-cae") : ""} ${mio ? "mu-mio" : ""}">${poster(t, 92)}<span class="mu-nom">${t.nombre}</span>${mio ? `<span class="mu-voto" title="Tu voto">${ico("check")}<span class="${chico ? "jt-oculto" : ""}">Tu voto</span></span>` : ""}${verPct ? `<span class="mu-pct">${c.pct[l]}%</span>` : ""}</span>`;
  }).join("");
  let txt = "", cl = "";
  if (pie) {
    txt = c.estado === "abierto" ? "Sigue abierto" : c.voto === null ? "No votaste este cruce" : c.voto === c.gana ? (c.r === 3 ? "Tu elegida salió campeona" : "Tu elegida avanzó") : "Tu elegida quedó eliminada";
    cl = c.estado === "abierto" || c.voto === null ? "" : c.voto === c.gana ? "mu-bien" : "mu-mal";
  } else if (chico && falta) { txt = "Votar"; cl = "mu-votar"; }
  return `<a class="mu-partido ${chico ? "mu-chico" : ""} ${falta ? "mu-falta" : ""}" href="${c.href}">${lados}${txt ? `<span class="mu-partido-pie ${cl}">${txt}</span>` : ""}</a>`;
}
/** Cruce pendiente: los dos pósters mandan y la acción está en el medio. */
const duelo = (c) => `<a class="mu-duelo" href="${c.href}">${poster(c.par[0], 342)}<span class="mu-duelo-txt"><b>${c.par[0].nombre}</b><span class="mu-duelo-vs"><span class="jt-btn jt-btn-yump jt-btn-ch">Votar</span></span><b>${c.par[1].nombre}</b></span>${poster(c.par[1], 342)}</a>`;

function tarjetaVigente(m) {
  const total = cruces(m, m.ronda).length, faltan = pendientes(m).length, hechos = total - faltan;
  const txt = !faltan ? (total === 1 ? "Ya votaste la final" : "Votaste todo") : !hechos ? (total === 1 ? "Te falta votar la final" : `${total} cruces para votar`) : `Votaste ${hechos} de ${total}`;
  return `<a class="mu-card" href="${hrefM(m)}"><span class="mu-card-img">${arte(m)}<span class="mu-card-t"><span class="jt-kicker">${m.tema}</span><h3>${m.nombre}</h3></span></span>
    <span class="mu-card-pie"><span class="mu-card-info"><span class="mu-dat"><b>${RONDAS[m.ronda]}</b><span>${ico("reloj")}${m.cierra}</span></span><span class="mu-mi">${avance(hechos, total)}${txt}</span></span><span class="jt-btn jt-btn-ch ${faltan ? "jt-btn-yump" : "jt-btn-sec"}">${faltan ? "Votar" : "Ver"}</span></span></a>`;
}
function tarjetaTerminado(m) {
  const t = campeon(m);
  return `<a class="mu-fin" href="${hrefM(m)}">${poster(t, 185)}<span class="mu-fin-txt"><h3>${m.nombre}</h3><span class="mu-fin-camp"><img src="img/mod-ganadores.webp" alt="Título campeón:">${t.nombre}</span><small>${m.fin}</small></span>${ico("der", "mu-chev")}</a>`;
}

// ---------------------------------------------------------------- Pantallas
const COMO = `<ul><li><b>Cada mundial</b> empieza con 16 películas o series y una temática. Se enfrentan de a dos: octavos, cuartos, semifinales y final.</li>
<li><b>Elegís una</b> en cada cruce y confirmás tu voto. La más votada pasa a la ronda siguiente.</li>
<li><b>Gana un título.</b> La campeona queda en «Ganadores». Votar no suma puntos ni premios.</li>
<li><b>«Mis votos»</b> guarda lo que elegiste y te muestra si tu elegida avanzó o quedó eliminada.</li></ul>`;

const P = {};
P.home = () => ({ titulo: "Inicio", html: `<header class="topbar"><div class="topbar-top"><span class="topdate">Jueves, 10 de diciembre</span></div><div class="topbar-in"><a href="#/" class="brand" aria-label="Yump — inicio"><img class="brand-wm brand-wm-light" src="/brand/yump-wordmark-black.png" alt=""><img class="brand-wm brand-wm-dark" src="/brand/yump-wordmark-white.png" alt=""></a></div></header>
  <main><div class="wrap" style="padding-top:20px"><h1 class="jt-oculto" tabindex="-1">Inicio de Yump</h1><div class="dsmp"><a class="dsmp-banner" href="${R.play}"><span class="dsmp-banner-ico" aria-hidden="true">🎮</span><span class="dsmp-banner-txt"><span class="dsmp-banner-title">Yump Play</span><span class="dsmp-banner-sub">Trivias, desafíos y mucho más para poner a prueba tu lado cinéfilo.</span></span><span class="dsmp-banner-cta">Jugá<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span></a></div>
  <p class="mu-home-nota">Inicio de referencia: en la muestra sólo funciona el acceso a Yump Play.</p></div></main>` });

P.play = () => ({ titulo: "Yump Play", volver: R.home, html: `<section class="jt-hero-area-img" aria-labelledby="tit-area"><h1 id="tit-area" class="jt-oculto" tabindex="-1">Yump Play</h1><img src="/juegos/trivia/hero-area-v2-900.webp" srcset="/juegos/trivia/hero-area-v2-900.webp 900w, /juegos/trivia/hero-area-v2-1600.webp 1600w" sizes="(min-width:1100px) 1100px, 100vw" width="1600" height="800" alt="Yump Play: juegos de cine y series para entretenimiento, competir y compartir"></section>
  <div class="jt-wrap" style="max-width:1100px;padding-bottom:24px"><section aria-labelledby="h-juegos" style="margin-top:26px"><h2 id="h-juegos" class="jt-titulo-juegos">Juegos</h2><div class="jt-juegos">
  <a class="jt-juego" href="#" data-fuera="Trivia Yump"><span class="jt-juego-arte"><img src="/juegos/trivia/hero-trivia-v2-800.webp" srcset="/juegos/trivia/hero-trivia-v2-800.webp 800w, /juegos/trivia/hero-trivia-v2-1500.webp 1500w" sizes="(min-width:900px) 530px, 100vw" width="1500" height="500" alt=""></span><span class="jt-juego-cuerpo"><h3>Trivia Yump</h3><p>Cinco preguntas de cine y series. Una tanda nueva cada día.</p></span></a>
  <a class="jt-juego" href="${R.base}"><span class="jt-juego-arte"><img src="img/hero-mundialito-800.webp" srcset="img/hero-mundialito-800.webp 800w, img/hero-mundialito-1500.webp 1500w" sizes="(min-width:900px) 530px, 100vw" width="1500" height="500" alt=""></span><span class="jt-juego-cuerpo"><h3>Mundialito Yump</h3><p>Elegí tus favoritas. Llevá tu película o serie hasta la final.</p></span></a>
  </div></section></div>` });

P.portada = () => {
  const vig = MUNDIALES.filter((m) => !terminado(m)), fin = MUNDIALES.filter(terminado);
  return { titulo: "Mundialito Yump", volver: R.play, html: `<div class="jt-wrap mu-ancho mu-portada"><h1 class="jt-oculto" tabindex="-1">Mundialito Yump</h1><div class="jt-trivia-arte mu-portada-arte"><img src="img/hero-mundialito-800.webp" srcset="img/hero-mundialito-800.webp 800w, img/hero-mundialito-1500.webp 1500w" sizes="(min-width:1100px) 1068px, 100vw" width="1500" height="500" alt=""></div>
  <section id="vigentes" aria-labelledby="h-vig"><h2 id="h-vig" class="mu-h2">Mundiales vigentes</h2><div class="mu-cards">${vig.map(tarjetaVigente).join("")}</div></section>
  <nav class="jt-accesos mu-accesos" aria-label="Más de Mundialito Yump"><a class="jt-acceso" href="${R.ganadores}"><img class="jt-acceso-img" src="img/mod-ganadores.webp" alt=""><span class="jt-acceso-t">Ganadores</span></a><a class="jt-acceso" href="${R.votos}"><img class="jt-acceso-img" src="img/mod-votos.webp" alt=""><span class="jt-acceso-t">Mis votos</span></a></nav>
  <section aria-labelledby="h-fin"><h2 id="h-fin" class="mu-h2">Mundiales finalizados</h2><div class="mu-fines">${fin.map(tarjetaTerminado).join("")}</div></section>
  ${acordeon("Cómo funciona", COMO)}</div>` };
};

P.ganadores = () => {
  const fin = MUNDIALES.filter(terminado);
  return { titulo: "Ganadores", volver: R.base, html: `${cab("Ganadores", "Las películas y series que salieron campeonas.", "img/mod-ganadores.webp")}<div class="jt-wrap mu-ancho"><div class="mu-ganadores">${fin.map((m) => {
    const f = cruces(m, 3)[0], t = f.par[f.gana], o = f.par[1 - f.gana];
    return `<article class="mu-gan"><a href="${hrefM(m)}" class="mu-gan-img" tabindex="-1" aria-hidden="true"><img class="mu-gan-copa" src="img/mod-ganadores.webp" alt="">${poster(t, 342)}<span class="mu-cinta">Campeona</span></a><div class="mu-gan-txt"><h2>${t.nombre}</h2><p>${m.nombre}</p><p class="mu-gan-res">Final: <b>${f.pct[f.gana]}%</b> a ${f.pct[1 - f.gana]}% contra ${o.nombre}</p></div><div class="mu-gan-acc"><a href="${hrefM(m)}?ver=recorrido" aria-label="Recorrido de ${t.nombre}">Recorrido</a><a href="${f.href}?desde=ganadores" aria-label="La final de ${m.nombre}">La final</a></div></article>`;
  }).join("")}</div></div>` };
};

P.votos = () => {
  const grupos = MUNDIALES.map((m) => ({ m, cs: [3, 2, 1, 0].flatMap((r) => (m.res[r] || r === m.ronda ? cruces(m, r).filter((c) => c.voto !== null) : [])) })).filter((g) => g.cs.length);
  if (!grupos.length) return { titulo: "Mis votos", volver: R.base, html: `<div class="jt-wrap"><div class="jt-to-vacio mu-vacio"><img src="/juegos/trivia/tito-claqueta.webp" alt=""><h1 tabindex="-1">Todavía no votaste</h1><p>Entrá a un mundial y elegí tu favorita en el primer cruce.</p><a class="jt-btn jt-btn-yump" href="${R.base}?ver=vigentes">Explorar mundiales vigentes</a></div></div>` };
  const fila = (c) => {
    const t = c.par[c.voto], otro = c.par[1 - c.voto], ab = c.estado === "abierto", bien = !ab && c.gana === c.voto;
    return `<a class="mu-mv ${!ab && !bien ? "mu-mv-mal" : ""}" href="${c.href}?desde=votos">${poster(t, 92)}<span class="mu-mv-txt"><b>${t.nombre}</b><small>${RONDAS[c.r]} · contra ${otro.nombre}</small></span><span class="jt-pill ${ab ? "mu-pill-ab" : bien ? "jt-ok" : "mu-pill-mal"}">${ab ? "Abierta" : bien ? (c.r === 3 ? "Campeona" : "Avanzó") : "Eliminada"}</span></a>`;
  };
  return { titulo: "Mis votos", volver: R.base, html: `${cab("Mis votos", "Lo que elegiste en cada mundial.", "img/mod-votos.webp")}<div class="jt-wrap"><div class="mu-grupos">${grupos.map(({ m, cs }) => {
    const falta = pendientes(m).length;
    return `<section class="jt-card mu-grupo" aria-labelledby="g-${m.id}"><a class="mu-grupo-cab" href="${hrefM(m)}">${arte(m)}<span><h2 id="g-${m.id}">${m.nombre}</h2><small>${terminado(m) ? "Terminado" : `${RONDAS[m.ronda]} · ${falta ? `te ${falta === 1 ? "falta 1 voto" : `faltan ${falta} votos`}` : "ya votaste todo"}`}</small></span>${ico("der", "mu-chev")}</a>${cs.slice(0, 3).map(fila).join("")}${cs.length > 3 ? `<div hidden>${cs.slice(3).map(fila).join("")}</div><button type="button" class="mu-mas" data-mas>Ver los ${cs.length} votos</button>` : ""}</section>`;
  }).join("")}</div></div>` };
};

P.mundial = (id, q) => {
  const m = mundial(id); if (!m) return P.portada();
  const fin = terminado(m), ver = q.get("ronda") !== null ? Math.min(3, Math.max(0, +q.get("ronda") || 0)) : fin ? 0 : m.ronda;
  const acc = `<div class="mu-acciones"><a class="jt-btn jt-btn-vidrio jt-btn-ch" href="${hrefM(m)}/cuadro">${ico("cuadro")}Ver cuadro</a>${btnCompartir(`${fin ? "campeon" : "mundial"}|${m.id}`)}</div>`;
  const cs = cruces(m, ver);
  const faltan = cs.filter((c) => c.estado === "abierto" && c.voto === null), votados = cs.filter((c) => c.estado === "abierto" && c.voto !== null), cerrados = cs.filter((c) => c.estado === "cerrado");
  const bloque = (t, n, cont, cl) => (n ? `<section class="mu-bloque"><h3 class="mu-h3">${t}${n > 1 ? ` <span>${n}</span>` : ""}</h3><div class="${cl}">${cont}</div></section>` : "");
  const previaTxt = ["los octavos", "los cuartos", "las semifinales"][ver - 1];
  const lista = ver > m.ronda ? `<p class="jt-nota mu-futura">Se define cuando cierren ${previaTxt}.</p><div class="mu-partidos">${cs.map((c) => partido(c)).join("")}</div>`
    : bloque("Te falta votar", faltan.length, faltan.map(duelo).join(""), "mu-duelos") + bloque("Ya votaste", votados.length, votados.map((c) => partido(c, { pie: true })).join(""), "mu-partidos") + (cerrados.length ? `<section class="mu-bloque">${fin ? "" : `<h3 class="mu-h3">Cerrados</h3>`}<div class="mu-partidos">${cerrados.map((c) => partido(c, { pie: true })).join("")}</div></section>` : "");
  let cabeza, extra = "";
  if (fin) {
    const f = cruces(m, 3)[0], t = f.par[f.gana], o = f.par[1 - f.gana], pg = f.pct[f.gana], pp = f.pct[1 - f.gana];
    // Coronación del TÍTULO (no de una persona): póster protagonista, copa del Mundialito y la final.
    cabeza = `<header class="mu-corona"><span class="mu-corona-fondo" aria-hidden="true"><img src="${t.img(342)}" alt=""></span><div class="mu-corona-in">
      <div class="mu-corona-poster"><img class="mu-corona-copa" src="img/mod-ganadores.webp" alt="">${poster(t, 500)}<span class="mu-cinta">Campeona</span></div>
      <div class="mu-corona-txt"><p class="mu-corona-k">Campeona de <b>${m.nombre}</b></p><h1 tabindex="-1">${t.nombre}</h1>
      <a class="mu-marcador" href="${f.href}" aria-label="La final: ${t.nombre} ${pg}%, ${o.nombre} ${pp}%"><span class="mu-marc-g"><b>${pg}%</b><span>${t.nombre}</span></span><em>Final</em><span class="mu-marc-p"><b>${pp}%</b><span>${o.nombre}</span></span></a>
      <small class="mu-corona-fecha">${m.fin}</small>${acc}</div></div></header>`;
    extra = `<section class="mu-bloque" id="recorrido"><h2 class="mu-h2">Su recorrido</h2><ol class="mu-camino">${camino(m).map((c) => { const x = c.par[1 - c.gana]; return `<li><a href="${c.href}">${poster(x, 92)}<span><small>${RONDAS[c.r]}</small><b>Le ganó a ${x.nombre}</b></span><span class="mu-pct">${c.pct[c.gana]}%</span></a></li>`; }).join("")}</ol></section>`;
  } else cabeza = `<header class="mu-cab">${arte(m)}<div class="mu-cab-in"><span class="jt-kicker">${m.tema}</span><h1 tabindex="-1">${m.nombre}</h1><p class="mu-dat"><b>${RONDAS[m.ronda]}</b><span>${ico("reloj")}${m.cierra}</span></p>${acc}</div></header>`;
  return { titulo: m.nombre, volver: R.base, html: `${cabeza}<div class="jt-wrap mu-ancho">${extra}<section class="mu-bloque mu-rondas">${fin ? '<h2 class="mu-h2">Todos los cruces</h2>' : ""}${tabs(m, ver, "data-ronda")}${lista}</section></div>` };
};

// Elección todavía sin confirmar (se pierde al salir, a propósito).
let elegido = null;
P.cruce = (id, rn, q) => {
  const m = mundial(id), [r, n] = rn.split("-").map(Number), c = m && r >= 0 && r < 4 && cruces(m, r)[n];
  if (!c || !c.par[0] || !c.par[1]) return P.mundial(id, q);
  const ab = c.estado === "abierto", votar = ab && c.voto === null, cerrado = !ab;
  const volver = q.get("desde") === "votos" ? R.votos : q.get("desde") === "ganadores" ? R.ganadores : `${hrefM(m)}${r === m.ronda || (terminado(m) && r === 0) ? "" : `?ronda=${r}`}`;
  const verPct = cerrado || (c.voto !== null && estado.parcial);
  const titulo = votar ? "¿Con cuál te quedás?" : ab ? "¡Voto registrado!" : c.voto === null ? (r === 3 ? "La final" : "Cruce cerrado") : c.voto === c.gana ? (r === 3 ? "Tu elegida salió campeona" : "Tu elegida avanzó") : "Tu elegida quedó eliminada";
  const lado = (l) => {
    const t = c.par[l], mio = c.voto === l, pasa = cerrado && c.gana === l;
    const cl = `mu-op ${mio ? "mu-mia" : ""} ${cerrado && !pasa ? "mu-cae" : ""} ${ab && c.voto !== null && !mio ? "mu-otra" : ""} ${pasa ? "mu-pasa" : ""}`;
    const dentro = `<span class="mu-op-img">${poster(t, 500)}${mio ? `<span class="mu-op-tag">${ico("check")}Tu voto</span>` : votar ? `<span class="mu-op-marca">${ico("check")}</span>` : ""}${pasa ? `<span class="mu-op-pasa">${r === 3 ? "Campeona" : "Avanzó"}</span>` : ""}</span><span class="mu-op-nom">${t.nombre}</span><span class="mu-op-anio">${t.anio}</span>${verPct ? `<span class="mu-op-pct"><b>${c.pct[l]}%</b><span class="mu-barra"><i style="--p:${c.pct[l] / 100}"></i></span></span>` : ""}`;
    return votar ? `<button type="button" role="radio" aria-checked="${elegido === l}" data-elegir="${l}" class="${cl}">${dentro}</button>` : `<div class="${cl}">${dentro}</div>`;
  };
  const sig = pendientes(m).find((x) => x.n > n) || pendientes(m)[0];
  let pie = "";
  if (votar) pie = `<button type="button" class="jt-btn jt-btn-yump jt-btn-full" data-confirmar="${id}|${rn}" ${elegido === null ? "disabled" : ""}>${elegido === null ? "Elegí una" : `Votar por ${c.par[elegido].nombre}`}</button>`;
  else if (ab) {
    const otro = MUNDIALES.some((x) => pendientes(x).length);
    pie = `${estado.parcial ? '<p class="mu-parcial"><span>Propuesta</span>Resultado parcial: puede cambiar hasta el cierre.</p>' : ""}<div class="mu-pie-fila">${sig ? `<a class="jt-btn jt-btn-yump" href="${sig.href}">Siguiente cruce</a>` : `<a class="jt-btn jt-btn-yump" href="${otro ? `${R.base}?ver=vigentes` : R.votos}">${otro ? "Votar en otro mundial" : "Ver mis votos"}</a>`}${btnCompartir(`cruce|${id}|${rn}`)}</div>${sig ? "" : `<p class="jt-nota mu-centro">Votaste todo en ${m.nombre}.</p>`}`;
  }
  const cs = cruces(m, r), total = cs.length;
  return { titulo: `${c.par[0].nombre} o ${c.par[1].nombre}`, volver, html: `<div class="jt-wrap mu-voto-pant"><div class="mu-voto-cab"><p><b>${m.nombre}</b><span>${r === 3 ? "Final" : `${RONDAS[r]} · cruce ${n + 1} de ${total}`}</span></p>${ab && total > 1 ? avance(cs.filter((x) => x.voto !== null).length, total) : ""}<h1 tabindex="-1">${titulo}</h1></div><div class="mu-vs" ${votar ? 'role="radiogroup" aria-label="Elegí una"' : ""}>${lado(0)}<span class="mu-vs-x" aria-hidden="true">VS</span>${lado(1)}</div><div class="mu-voto-pie">${pie}</div></div>` };
};

// ------------------------------------------------------------------ Cuadro
P.cuadro = (id) => {
  const m = mundial(id); if (!m) return P.portada();
  const fin = terminado(m), act = fin ? 3 : m.ronda, t = fin && campeon(m);
  const cols = RONDAS.map((r, i) => `<section class="mu-col" aria-label="${r}">${cruces(m, i).map((c) => `<div class="mu-slot"><div class="mu-slot-in">${partido(c, { chico: true })}</div></div>`).join("")}</section>`).join("");
  return { titulo: `Cuadro · ${m.nombre}`, volver: hrefM(m), html: `<div class="mu-cuadro-cab jt-wrap mu-ancho"><h1 tabindex="-1">${m.nombre}</h1>${t ? `<a class="mu-cuadro-camp" href="${hrefM(m)}">${poster(t, 92)}<span><small>Título campeón</small><b>${t.nombre}</b></span><img src="img/mod-ganadores.webp" alt=""></a>` : `<p class="mu-dat"><b>${RONDAS[m.ronda]}</b><span>${ico("reloj")}${m.cierra}</span></p>`}</div>
  <div class="mu-cuadro-tabs">${tabs(m, act, "data-ir", "jt-wrap mu-ancho")}</div>
  <div class="mu-cuadro"><div class="mu-cuadro-in">${cols}</div></div>`, despues: () => montarCuadro(act) };
};
const ALTO = 136; // alto de un cruce compacto con su aire
let alRedimensionar = null;
function montarCuadro(inicial) {
  const caja = $(".mu-cuadro"), cs = [...caja.querySelectorAll(".mu-col")], bot = [...document.querySelectorAll("[data-ir]")];
  let act = -1, tmr;
  const x0 = (i) => cs[i].offsetLeft - cs[0].offsetLeft;
  // La ronda que mirás queda compacta y las siguientes se abren a su lado: nunca se achica el texto.
  const enfocar = (r) => {
    act = r; const entero = caja.scrollWidth <= caja.clientWidth + 2, b = entero ? 0 : Math.min(r, 2); // la final se ve junto a sus semifinales
    cs.forEach((c, i) => { c.style.setProperty("--h", `${ALTO * 2 ** Math.max(0, i - b)}px`); c.classList.toggle("mu-antes", i < b); });
    $(".mu-cuadro-in").style.height = `${ALTO * (8 >> b)}px`;
    bot.forEach((t, i) => t.setAttribute("aria-pressed", String(i === r)));
  };
  const ir = (r, suave) => { enfocar(r); caja.scrollTo({ left: x0(r), behavior: suave && !matchMedia("(prefers-reduced-motion:reduce)").matches ? "smooth" : "instant" }); };
  ir(inicial, false);
  caja.addEventListener("scroll", () => {
    clearTimeout(tmr); tmr = setTimeout(() => {
      if (caja.scrollWidth <= caja.clientWidth + 2) return;
      const x = caja.scrollLeft, fin = x >= caja.scrollWidth - caja.clientWidth - 4;
      const r = fin ? 3 : cs.reduce((m, _, i) => (Math.abs(x0(i) - x) < Math.abs(x0(m) - x) ? i : m), 0);
      if (r !== act && !(fin && act >= 2)) enfocar(r);
    }, 110);
  }, { passive: true });
  bot.forEach((t, i) => t.addEventListener("click", () => ir(i, true)));
  alRedimensionar = () => enfocar(act);
}
addEventListener("resize", () => alRedimensionar?.());

// --------------------------------------------------------- Ruteo y eventos
function partir() { const [ruta, q] = (location.hash || "#/").slice(1).split("?"); return [ruta.split("/").filter(Boolean), new URLSearchParams(q || "")]; }
function pantalla() {
  const [p, q] = partir();
  if (!p.length) return P.home();
  if (p.length === 1) return P.play();
  if (p[2] === "ganadores") return P.ganadores();
  if (p[2] === "mis-votos") return P.votos();
  if (p[2] === "m") return p[4] === "cuadro" ? P.cuadro(p[3]) : p[4] === "cruce" ? P.cruce(p[3], p[5] || "", q) : P.mundial(p[3], q);
  return P.portada();
}
const scrolls = new Map(); let previa = null, porEnlace = false;
function pintar({ foco = true } = {}) {
  alRedimensionar = null; cerrarCapa();
  const v = pantalla();
  $("#app").innerHTML = (v.volver ? `<main><div class="jt">${nav(v.volver)}${v.html}</div></main>` : v.html) + bottomNav();
  document.title = `${v.titulo} · Mundialito (muestra)`; v.despues?.();
  if (foco) $("#app h1")?.focus({ preventScroll: true });
}
function navegar() {
  if (previa !== null) scrolls.set(previa, scrollY);
  elegido = null; pintar();
  const h = location.hash || "#/", destino = partir()[1].get("ver"), el = porEnlace && destino && document.getElementById(destino);
  if (el) el.scrollIntoView({ block: "start", behavior: "instant" }); else scrollTo({ top: porEnlace ? 0 : scrolls.get(h) || 0, behavior: "instant" });
  previa = h; porEnlace = false;
  if (window.parent !== window) window.parent.postMessage({ muestra: h }, location.origin);
}
history.scrollRestoration = "manual";
addEventListener("hashchange", navegar);

let tAviso;
function aviso(t) { const a = $("#aviso"); a.innerHTML = `<div class="jt-to-toast">${t}</div>`; clearTimeout(tAviso); tAviso = setTimeout(() => (a.innerHTML = ""), 2600); }
let devolver = null;
function cerrarCapa() { $("#capa").innerHTML = ""; devolver?.focus?.(); devolver = null; }
// Mensajes preparados. El enlace es un marcador: la muestra no inventa una dirección pública.
const SIGUE = ["cuartos", "semifinales", "la final"], LA_RONDA = ["los octavos", "los cuartos", "las semifinales", "la final"];
function mensaje(tipo, id, rn) {
  const m = mundial(id);
  if (tipo === "campeon") {
    const f = cruces(m, 3)[0], t = f.par[f.gana], o = f.par[1 - f.gana];
    return { texto: `🏆 ${t.nombre} es la campeona de «${m.nombre}» en Mundialito Yump. Le ganó la final a ${o.nombre}, ${f.pct[f.gana]}% a ${f.pct[1 - f.gana]}%. Mirá cómo llegó:`, enlace: "[enlace al resultado]" };
  }
  if (tipo === "cruce") {
    const [r, n] = rn.split("-").map(Number), c = cruces(m, r)[n];
    return { texto: `${c.par[0].nombre} o ${c.par[1].nombre}: ${r === 3 ? "¿cuál sale campeona?" : `¿cuál pasa a ${SIGUE[r]}?`} Votá en «${m.nombre}» de Mundialito Yump:`, enlace: "[enlace al cruce]" };
  }
  return { texto: m.ronda === 3 ? `Se juega la final de «${m.nombre}» en Mundialito Yump. ¿Cuál sale campeona? Votá:` : `Estoy votando ${LA_RONDA[m.ronda]} de «${m.nombre}» en Mundialito Yump. Elegí tus favoritas y llevalas hasta la final:`, enlace: "[enlace al mundial]" };
}
const comoTexto = (msg) => `${msg.texto}\n${msg.enlace}`;
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
let ultimo = null;
function compartir(boton) {
  const [tipo, id, rn] = boton.dataset.compartir.split("|"), msg = mensaje(tipo, id, rn), fila = boton.parentElement;
  if (fila.nextElementSibling?.classList.contains("mu-alt")) fila.nextElementSibling.remove();
  ultimo = { boton, msg };
  // En la app: abrirWhatsapp() de lib/torneos/torneo-nucleo.ts con https://wa.me/?text=<mensaje>.
  if (estado.waFalla) { fila.insertAdjacentHTML("afterend", alternativas()); const alt = fila.nextElementSibling; alt.querySelector("button").focus({ preventScroll: true }); alt.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth" }); return false; }
  $("#capa").innerHTML = `<div class="dlg-backdrop mu-wa-capa" data-cerrar><div class="mu-wa" role="dialog" aria-modal="true" aria-labelledby="wa-t" data-url="https://wa.me/?text=${encodeURIComponent(comoTexto(msg))}"><div class="mu-wa-cab">${WA}<b id="wa-t">WhatsApp</b><span>Simulación</span></div><div class="mu-wa-chat"><p class="mu-wa-msg">${esc(msg.texto)}<br><span class="mu-wa-link">${msg.enlace}</span></p></div><p class="mu-wa-nota">En el teléfono, WhatsApp se abre con este mensaje y elegís a quién mandarlo. En la muestra no se envía nada.</p><button type="button" class="jt-btn jt-btn-sec" data-cerrar>Volver a Yump</button></div></div>`;
  devolver = boton; $("#capa .mu-wa button").focus();
  return true;
}
/** Las mismas alternativas que los torneos, sólo cuando la apertura falla. */
const alternativas = () => `<div class="jt-aviso jt-to-alt mu-alt" role="alert"><p><b>No se pudo abrir WhatsApp.</b> Compartilo de otra forma:</p><div class="jt-fila-btn">${typeof navigator.share === "function" ? '<button type="button" class="jt-btn jt-btn-sec jt-btn-ch" data-alt="otra">Otra app</button>' : ""}<button type="button" class="jt-btn jt-btn-sec jt-btn-ch" data-alt="copiar">Copiar mensaje</button><button type="button" class="jt-btn jt-btn-sec jt-btn-ch" data-alt="reintentar">Reintentar</button></div></div>`;
async function alternativa(x) {
  const caja = x.closest(".mu-alt");
  if (x.dataset.alt === "otra") return aviso("Simulado: se abriría la hoja de compartir del teléfono");
  if (x.dataset.alt === "reintentar") { if (!compartir(ultimo.boton)) aviso("WhatsApp sigue sin abrir (falla simulada)"); return; }
  try { await navigator.clipboard.writeText(comoTexto(ultimo.msg)); aviso("Mensaje copiado"); }
  catch { if (!caja.querySelector("textarea")) caja.insertAdjacentHTML("beforeend", `<label class="jt-to-campo"><span>No se pudo copiar. Seleccioná el mensaje:</span><textarea readonly rows="5">${esc(comoTexto(ultimo.msg))}</textarea></label>`); }
}
addEventListener("keydown", (e) => {
  if (e.key === "Escape") cerrarCapa();
  if (e.key === "Tab" && $("#capa [role=dialog]")) { const b = [...document.querySelectorAll("#capa button")], i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus(); }
  const rad = e.target.closest?.("[data-elegir]");
  if (rad && /^Arrow/.test(e.key)) { e.preventDefault(); $(`[data-elegir="${1 - rad.dataset.elegir}"]`).click(); }
});
document.addEventListener("click", (e) => {
  const en = (s) => e.target.closest(s); let x;
  if ((x = en("[data-fuera]"))) { e.preventDefault(); aviso(`${x.dataset.fuera} no forma parte de esta muestra`); return; }
  if ((x = en("a[href^='#']"))) { porEnlace = true; if (x.getAttribute("href") === location.hash) { e.preventDefault(); navegar(); } return; }
  if ((x = en("[data-acordeon] > button"))) { const ab = x.parentElement.classList.toggle("abierto"); x.setAttribute("aria-expanded", ab); x.nextElementSibling.hidden = !ab; return; }
  if ((x = en("[data-mas]"))) { x.previousElementSibling.hidden = false; $("a", x.previousElementSibling).focus({ preventScroll: true }); x.remove(); return; }
  if ((x = en("[data-ronda]"))) {
    const y = scrollY, n = x.dataset.ronda; history.replaceState(null, "", `${location.hash.split("?")[0]}?ronda=${n}`); previa = location.hash;
    pintar({ foco: false }); scrollTo({ top: y, behavior: "instant" }); $(`[data-ronda="${n}"]`).focus({ preventScroll: true }); return;
  }
  if ((x = en("[data-elegir]"))) {
    elegido = +x.dataset.elegir; const c = $("[data-confirmar]");
    document.querySelectorAll("[data-elegir]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.elegir === elegido)));
    c.disabled = false; c.textContent = `Votar por ${$(".mu-op-nom", x).textContent}`; x.focus({ preventScroll: true }); return;
  }
  if ((x = en("[data-confirmar]"))) { const [id, rn] = x.dataset.confirmar.split("|"); (estado.votos[id] ??= {})[rn] = elegido; elegido = null; guardar(); pintar(); return; }
  if ((x = en("[data-compartir]"))) { compartir(x); return; }
  if ((x = en("[data-alt]"))) { alternativa(x); return; }
  if ((x = en("[data-cerrar]")) && (x === e.target || x.tagName === "BUTTON")) cerrarCapa();
});

// Lo que usa la barra de revisión (index.html). No es parte del juego.
window.Muestra = {
  votos(modo) { estado.votos = modo === "vacio" ? {} : deEjemplo(); guardar(); elegido = null; pintar({ foco: false }); },
  parcial(v) { estado.parcial = v; guardar(); pintar({ foco: false }); },
  whatsapp(falla) { estado.waFalla = falla; guardar(); pintar({ foco: false }); },
  get estado() { return { parcial: estado.parcial, waFalla: !!estado.waFalla, sinVotos: !Object.values(estado.votos).some((v) => Object.keys(v).length) }; },
  ir(h) { porEnlace = true; if ((location.hash || "#/") === h) navegar(); else location.hash = h; },
  tema(t) { document.documentElement.dataset.theme = t; },
  barras(on) { const s = document.documentElement.style; for (const [k, v] of [["--safe-t", "40px"], ["--safe-b", "24px"]]) on ? s.setProperty(k, v) : s.removeProperty(k); alRedimensionar?.(); },
};
navegar();
})();
