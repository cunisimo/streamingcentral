/* Prototipo navegable «Yump Play» — revisión 2 (UI).
   JavaScript sin dependencias ni build: se abre con doble clic (file://) o con
   `node servir.mjs`. Rutas por hash (#area, #trivia, #jugar…).
   ⚠️ El reloj de este archivo es LOCAL y sirve para probar el ritmo de 20 s.
   No valida nada: en la implementación real el servidor fija los plazos, guarda
   las respuestas y calcula el puntaje. */
(function () {
  "use strict";
  const D = window.JT_DATOS;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- Estado de revisión (barra superior) ----------
  const S = {
    sesion: "registrado",      // registrado | invitado
    cuenta: "vos",             // vos | otra (cuál cuenta, si hay sesión)
    desafio: 47,               // 47 (hoy) | 48 (mañana): para probar que el bloqueo es por desafío
    estadoHoy: "pendiente",    // pendiente | sin-tanda (lo demás sale de JT_INTENTOS)
    segundos: D.segundosPorPregunta,
    desk: false, tema: "dark", reduce: false,
    modal: null, toast: null,
    modoElegido: null,
    partida: null, ultimo: null,
    abiertos: {},
    iconoNuevo: "🍿", grupoNuevo: "",
    inscripcionAbierta: true,
    edSel: 4,
  };
  // Clave nueva (v2): una revisión anterior guardaba el tema claro y el
  // prototipo tiene que abrir en oscuro.
  const CLAVE = "jt-proto-v2";
  try { const g = JSON.parse(localStorage.getItem(CLAVE) || "{}"); Object.assign(S, g.persist || {}); } catch (e) { /* sin storage */ }
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify({ persist: { sesion: S.sesion, cuenta: S.cuenta, desafio: S.desafio, desk: S.desk, tema: S.tema, reduce: S.reduce, segundos: S.segundos } })); } catch (e) { /* nada */ } };
  // Intentos diarios (simulados: ver intentos.js).
  const I = window.JT_INTENTOS;
  const DIAS = { 47: { iso: "2026-11-21", largo: "Sábado 21 de noviembre", numero: 47 }, 48: { iso: "2026-11-22", largo: "Domingo 22 de noviembre", numero: 48 } };
  const aplicarDesafio = () => { D.hoy = DIAS[S.desafio] || DIAS[47]; };
  aplicarDesafio();
  const sit = () => I.situacion(S.desafio, S.sesion, S.cuenta);
  const NOMBRE_CUENTA = { vos: "tu cuenta", otra: "la otra cuenta" };
  const reduceSistema = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sinMovimiento = () => S.reduce || reduceSistema();

  // ---------- Utilidades ----------
  const fmt = (decimas) => { // décimas → m:ss,d o s,d s
    const t = Math.max(0, Math.round(decimas));
    const m = Math.floor(t / 600), s = Math.floor((t % 600) / 10), d = t % 10;
    return (m ? m + ":" + String(s).padStart(2, "0") : s) + "," + d + (m ? "" : " s");
  };
  const fmtLargo = (decimas) => {
    const t = Math.round(decimas / 10); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
  };
  const ir = (r) => { location.hash = r; };
  const svg = (p, extra = "") => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${p}</svg>`;
  const ico = {
    atras: svg('<path d="M15 18l-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    flecha: '<svg class="r-flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    chevAbajo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    play: svg('<path d="M8 5l11 7-11 7z"/>'),
    reloj: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>'),
    trofeo: svg('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3a3 3 0 0 1-3 4M7 5H4a3 3 0 0 0 3 4"/>'),
    llama: svg('<path d="M12 22c4 0 7-2.7 7-6.8 0-3.2-2-5.6-3.6-7.4-.4 2-1.4 3.2-2.6 3.6.3-3-1-6.3-4-9.4.2 3.4-1.6 5.6-3 7.4A9 9 0 0 0 5 15.2C5 19.3 8 22 12 22z" fill="currentColor" stroke="none"/>'),
    usuario: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'),
    ticket: svg('<path d="M3 8a2 2 0 0 0 0 4v4a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-4a2 2 0 0 0 0-4V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z"/><path d="M13 6v11" stroke-dasharray="2 2"/>'),
    estrella: svg('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
    medalla: svg('<circle cx="12" cy="15" r="6"/><path d="M8 3l4 6 4-6M12 12v3l1.5 1"/>'),
    compartir: svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>'),
    lista: svg('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    mas: svg('<path d="M12 5v14M5 12h14"/>'),
  };
  const fondo = (cls = "cab-fondo") => `<img class="${cls}" src="img/fondo-760.webp" srcset="img/fondo-760.webp 760w, img/fondo-1400.webp 1400w" sizes="(min-width: 800px) 1180px, 390px" alt="">`;

  // ---------- Piezas comunes ----------
  function topbar() {
    return `<header class="topbar">
      <div class="topbar-top"><span>${D.hoy.largo}</span><span role="img" aria-label="Región: Argentina">🇦🇷</span></div>
      <div class="topbar-in">
        <a class="brand" href="#home" aria-label="Yump — inicio"><i>▶</i>yump</a>
        <span class="platbtn"><span>Plataformas</span><span class="dots"><span></span><span></span><span></span></span></span>
      </div></header>`;
  }
  function bottomnav(activo) {
    const it = (id, lbl, path) => `<a class="navitem ${activo === id ? "on" : ""}" href="#home"><svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>${lbl}</a>`;
    return `<nav class="bottomnav" aria-label="Navegación principal (sin cambios)">
      ${it("inicio", "Inicio", '<path d="M3 10l9-7 9 7v9a2 2 0 0 1-2 2h-4v-6h-6v6H5a2 2 0 0 1-2-2z"/>')}
      ${it("top", "Top", '<path d="M6 20V10"/><path d="M12 20V4"/><path d="M18 20v-7"/>')}
      ${it("buscar", "Buscador", '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>')}
      ${it("lista", "Mi lista", '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>')}
      ${it("cuenta", "Mi cuenta", '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>')}
    </nav>`;
  }
  // Cabecera de sección: fondo preparado + ilustración opcional a la derecha.
  // `ilus`: "telefono" | "claqueta" | "trofeo" | "".
  function cabecera({ migas = [], titulo, bajada = "", ilus = "", kicker = "" }) {
    const m = migas.map(([lbl, r]) => `<button data-ir="${r}">${ico.atras}${esc(lbl)}</button>`).join("");
    const src = { telefono: "img/tito-telefono.webp", claqueta: "img/tito-claqueta.webp", trofeo: "img/trofeo-sm.webp" }[ilus];
    return `<header class="cab">${fondo()}<div class="cab-in">
      <div class="cab-txt">${m ? `<nav class="migas" aria-label="Volver">${m}</nav>` : ""}
        <div>${kicker ? `<span class="kicker">${kicker}</span>` : ""}<h1 tabindex="-1" id="tit">${titulo}</h1></div>
        ${bajada ? `<p>${bajada}</p>` : ""}</div>
      ${src ? `<img class="cab-ilus ${ilus === "trofeo" ? "trofeo" : ""}" src="${src}" alt="">` : ""}
    </div></header>`;
  }
  function subnavTrivia(act) {
    const b = (id, lbl) => `<button data-ir="${id}" ${act === id ? 'aria-current="page"' : ""}>${lbl}</button>`;
    return `<nav class="subnav" aria-label="Secciones de la trivia">${b("trivia", "Desafío de hoy")}${b("ranking", "Ranking del mes")}${b("premio", "Don Tito de Oro")}${b("archivo", "Archivo")}${b("como", "Cómo se juega")}</nav>`;
  }
  function subnavArea(act) {
    const b = (id, lbl) => `<button data-ir="${id}" ${act === id ? 'aria-current="page"' : ""}>${lbl}</button>`;
    return `<nav class="subnav" aria-label="Secciones del área">${b("area", "Juegos")}${b("grupos", "Mis grupos")}${b("vitrina", "Vitrina")}</nav>`;
  }
  // Posición en un círculo de medida fija (también con 2 y 3 cifras).
  const posC = (n, cls = "") => `<span class="pos-c ${cls}" data-d="${String(n).length}">${n}</span>`;
  const insigniaOro = (txt) => `<span class="insignia"><span class="i"><img src="img/trofeo-sm.webp" alt=""></span>${txt}</span>`;

  // ======================================================================
  // VISTAS
  // ======================================================================
  const V = {};

  // ---------- Home de Yump (representación) ----------
  // Lo único nuevo es el banner debajo de «Ruleta Yump». Todo lo demás es una
  // representación del Home real para ubicarlo, sin cambios.
  V.home = () => {
    return topbar() + `<div class="wrap">
      <div class="hero-falso"><b>6 para hoy</b><small>Modo indeciso (sin cambios)</small></div>
      <section class="h-sec"><h2 class="h-tit">Elegidas para vos</h2><div class="riel">${[1, 2, 3, 4, 5, 6, 7].map((i) => `<div class="poster"><span>Título ${i}</span></div>`).join("")}</div></section>
      <section class="h-sec"><h2 class="h-tit">Te va a gustar</h2><div class="riel">${[8, 9, 10, 11, 12, 13, 14].map((i) => `<div class="poster"><span>Título ${i}</span></div>`).join("")}</div></section>

      <div class="dsmp"><a class="dsmp-banner" href="#home" data-acc="toast:Banner existente (sin cambios)">
        <span class="dsmp-banner-ico" aria-hidden="true">🎲</span>
        <span class="dsmp-banner-txt"><span class="dsmp-banner-title">¿No sabés qué ver?</span><span class="dsmp-banner-sub por-ancho">Una sola recomendación, sin scrollear.</span></span>
        <span class="dsmp-banner-cta">Probá ${ico.chevAbajo}</span></a></div>
      <div class="dsmp"><a class="dsmp-banner alinea-arriba" href="#home" data-acc="toast:Banner existente (sin cambios)">
        <span class="dsmp-banner-ico" aria-hidden="true">🍿</span>
        <span class="dsmp-banner-txt"><span class="dsmp-banner-title">Yumpeá</span><span class="dsmp-banner-sub bajada-escritorio">Cada uno vota en su teléfono. Sale una sola película.</span></span>
        <span class="dsmp-banner-cta">Hacé match ${ico.chev}</span></a></div>
      <div class="dsmp"><a class="dsmp-banner" href="#home" data-acc="toast:Banner existente (sin cambios)">
        <span class="dsmp-banner-ico" aria-hidden="true">🍀</span>
        <span class="dsmp-banner-txt"><span class="dsmp-banner-title">Ruleta Yump</span><span class="dsmp-banner-sub por-ancho">¡Que la suerte decida qué vas a ver!</span></span>
        <span class="dsmp-banner-cta">Jugátela ${ico.chevAbajo}</span></a></div>

      <div class="dsmp"><a class="dsmp-banner" href="#area" data-ir="area">
        <span class="dsmp-banner-ico" aria-hidden="true">🎮</span>
        <span class="dsmp-banner-txt"><span class="dsmp-banner-title">Yump Play</span><span class="dsmp-banner-sub por-ancho">Trivias, desafíos y mucho más para poner a prueba tu lado cinéfilo.</span></span>
        <span class="dsmp-banner-cta">Jugá ${ico.chev}</span></a></div>
      <p class="marca-nuevo">Acceso nuevo, debajo de «Ruleta Yump». Bajada por tamaño de pantalla, como «¿No sabés qué ver?» y «Ruleta Yump»: ${S.desk ? "visible (escritorio)" : "oculta (celular; ícono, título y botón se conservan)"}.</p>

      <section class="h-sec"><h2 class="h-tit">Próximamente</h2><div class="riel">${[15, 16, 17, 18, 19, 20].map((i) => `<div class="poster"><span>Estreno ${i}</span></div>`).join("")}</div></section>
    </div>` + bottomnav("inicio");
  };

  // ---------- Portada del área ----------
  function estadoTrivia() {
    if (S.estadoHoy === "sin-tanda") return { pill: '<span class="pill">Hoy sin desafío nuevo</span>', cta: "Jugar el archivo", ir: "archivo", txt: "Hoy no hay desafío nuevo" };
    const s = sit();
    if (s.tipo === "comp-terminada" || s.tipo === "inv-terminada") { const u = s.partida; return { pill: `<span class="pill ok">✓ Hoy: ${u.aciertos}/5</span>`, cta: "Ver mi resultado", ir: "trivia", txt: `Ya jugaste hoy: ${u.aciertos}/5 en ${fmt(u.tiempo)}` }; }
    if (s.tipo === "comp-en-curso" || s.tipo === "inv-en-curso") return { pill: `<span class="pill vivo">${ico.play}Partida en curso</span>`, cta: "Seguir jugando", ir: "trivia", txt: "Tenés una partida en curso" };
    if (s.tipo === "usado-por-cuenta") return { pill: '<span class="pill">Ya jugado en este dispositivo</span>', cta: "Ver el desafío", ir: "trivia", txt: "Este desafío ya se jugó en este dispositivo" };
    return { pill: `<span class="pill vivo">${ico.play}Desafío #${D.hoy.numero} · Hoy</span>`, cta: "Jugar el desafío", ir: "trivia", txt: `Desafío #${D.hoy.numero} listo para jugar` };
  }
  V.area = () => {
    const et = estadoTrivia();
    const juegos = D.juegos.filter((j) => j.disponible).map((j) => `<button class="juego" data-ir="${j.id}">
        <span class="juego-arte"><img src="${j.arte}" srcset="${j.arteSet}" sizes="(min-width: 800px) 640px, 360px" alt="">${et.pill}</span>
        <span class="juego-cuerpo"><h3>${esc(j.nombre)}</h3><p>${esc(j.bajada)}</p>
          <span class="juego-meta"><span class="pill">${ico.lista}5 preguntas</span><span class="pill">${ico.reloj}${S.segundos} s</span><span class="pill oro">${ico.trofeo}Ranking mensual</span></span>
          <span class="btn btn-yump btn-full">${et.cta}</span></span></button>`).join("");
    const g = D.grupos.map((x) => `<button class="grupo" data-ir="grupo/${x.id}"><span class="ic" aria-hidden="true">${x.icono}</span><span class="info"><b>${esc(x.nombre)}</b><small>${x.miembros} integrantes · Trivia diaria</small></span><span class="lugar ${x.miPos === 1 ? "podio1" : ""}"><b>#${x.miPos}</b><small>este mes</small></span></button>`).join("");
    const ganador = D.vitrina[0];
    const lateral = `${S.sesion === "registrado" ? `<section class="sec" aria-labelledby="h-g" style="margin-top:0"><div class="sec-h"><h2 id="h-g">Tus grupos</h2><button class="ver" data-ir="grupos">Ver todos</button></div><div class="grupos" style="grid-template-columns:minmax(0,1fr)">${g}</div></section>`
        : `<section class="sec" style="margin-top:0"><div class="grupo-vacio"><img src="img/tito-telefono.webp" alt=""><div><b style="font-family:var(--display);font-size:16px">Competí con tus amigos</b><p class="nota" style="margin:4px 0 10px">Los grupos privados necesitan una cuenta de Yump.</p><button class="btn btn-sec btn-ch" data-acc="login">Iniciar sesión</button></div></div></section>`}
      <section class="sec" aria-labelledby="h-v"><div class="sec-h"><h2 id="h-v">Don Tito de Oro</h2><button class="ver" data-ir="vitrina">Vitrina</button></div>
        <button class="premio-mini" data-ir="premio"><img src="img/trofeo-sm.webp" alt=""><span><span class="kicker">Campeona de ${esc(ganador.mes.split(" ")[0].toLowerCase())}</span><b>${esc(ganador.nombre)}</b><small>El premio mensual de la trivia diaria</small></span></button></section>`;
    return `
      <div class="wrap">
        <section class="hero-area" aria-labelledby="tit">${fondo()}
          <div class="hero-area-txt"><span class="kicker">Yump · Entretenimiento</span><h1 tabindex="-1" id="tit">Yump Play</h1>
            <p>Trivias, desafíos y mucho más para poner a prueba tu lado cinéfilo.</p></div>
          <img class="hero-area-ilus" src="img/tito-telefono.webp" alt="">
        </section>
        <section class="hero-area-desk" aria-label="Yump Play">
          <div class="lienzo"><img src="img/hero-area-1000.webp" srcset="img/hero-area-1000.webp 1000w, img/hero-area-1600.webp 1600w" sizes="1056px" alt="Don Tito con un teléfono que muestra un joystick. Texto de la imagen: Juegos de cine y series para poner a prueba tu conocimiento."></div>
          <div class="hero-area-pie"><h1>Yump Play</h1></div>
        </section>
      </div>
      ${subnavArea("area")}
      <div class="wrap"><div class="dos-col sec">
        <section aria-labelledby="h-juegos"><div class="sec-h"><h2 id="h-juegos">Juegos</h2></div>
          <div class="juegos">${juegos}</div>
          <p class="nota" style="margin-top:10px">La portada recorre la lista de juegos <b>disponibles</b>: sin tarjetas bloqueadas ni anuncios sin fecha. Un juego nuevo es otra tarjeta igual, con su propio arte.</p>
        </section>
        <div>${lateral}</div>
      </div></div>`;
  };

  // ---------- Entrada de la trivia ----------
  V.trivia = () => {
    let boleto;
    if (S.estadoHoy === "sin-tanda") {
      boleto = `<span class="kicker">${D.hoy.largo}</span><h1 tabindex="-1" id="tit">Hoy no hay desafío nuevo</h1>
        <h2>Don Tito se tomó el día.</h2>
        <p class="nota" style="margin:12px 0 0">No te vamos a reciclar preguntas como si fueran nuevas. Tu racha no se corta: los días sin desafío no cuentan. El archivo se juega por gusto y no suma.</p>
        <div class="fila-btn"><button class="btn btn-yump" data-ir="archivo">Jugar el archivo</button><button class="btn btn-vidrio" data-ir="ranking">Ver ranking</button></div>`;
    } else if (sit().tipo === "comp-terminada" || sit().tipo === "inv-terminada") {
      const s = sit(), u = s.partida, inv = s.tipo === "inv-terminada";
      boleto = `<span class="kicker">${D.hoy.largo} · Desafío #${D.hoy.numero}</span><h1 tabindex="-1" id="tit">Ya jugaste hoy</h1>
        <div class="datos"><div class="dato"><b>${u.aciertos}/5</b><small>aciertos</small></div><div class="dato"><b>${fmt(u.tiempo)}</b><small>tiempo</small></div>
        ${!inv ? `<div class="dato"><b>#${D.miPosicion.pos - u.aciertos}</b><small>del mes</small></div>` : `<div class="dato"><b>—</b><small>invitado</small></div>`}</div>
        ${inv && s.conCuenta ? `<p class="aviso" style="margin:10px 0 0" data-caso="bloqueo-invitado">Ya jugaste este desafío como invitado. Podés revisar tu resultado y competir en el próximo desafío.</p>`
          : `<p class="nota" style="margin:8px 0 0">El próximo desafío sale a la medianoche (hora argentina).</p>`}
        <div class="fila-btn"><button class="btn btn-yump" data-acc="ver-resultado">Ver mis respuestas</button><button class="btn btn-vidrio" data-ir="archivo">Archivo</button></div>`;
    } else if (sit().tipo === "comp-en-curso" || sit().tipo === "inv-en-curso") {
      const s = sit(), P = s.partida, inv = s.tipo === "inv-en-curso";
      const nota = inv && s.conCuenta ? "Empezaste este desafío como invitado. Podés terminarlo, pero no suma al ranking aunque ahora tengas la sesión iniciada."
        : inv ? "Partida de invitado: no suma al ranking." : P.otroDispositivo ? "La empezaste en otro dispositivo. Es tu partida competitiva original: seguís desde donde quedó." : "Es tu partida competitiva: el reloj de la pregunta en curso no se reinicia.";
      boleto = `<span class="kicker">${D.hoy.largo} · Desafío #${D.hoy.numero}</span><h1 tabindex="-1" id="tit">Tenés una partida en curso</h1>
        <div class="datos"><div class="dato"><b>${P.respuestas.length}/5</b><small>respondidas</small></div><div class="dato"><b>${inv ? "Invitado" : "Compite"}</b><small>modo</small></div></div>
        <p class="nota" style="margin:10px 0 0" data-caso="${inv ? "sigue-invitado" : "recupera-competitiva"}">${nota}</p>
        <div class="fila-btn"><button class="btn btn-yump btn-full" data-acc="seguir">${ico.play}Seguir jugando</button></div>`;
    } else if (sit().tipo === "usado-por-cuenta") {
      boleto = `<span class="kicker">${D.hoy.largo} · Desafío #${D.hoy.numero}</span><h1 tabindex="-1" id="tit">Este desafío ya se jugó acá</h1>
        <p class="nota" style="margin:10px 0 0" data-caso="usado-por-cuenta">En este dispositivo ya se empezó el desafío de hoy con una cuenta. Iniciá sesión para ver tu resultado, o jugá el archivo sin competir.</p>
        <div class="fila-btn"><button class="btn btn-yump" data-acc="login">Iniciar sesión</button><button class="btn btn-vidrio" data-ir="archivo">Archivo</button></div>`;
    } else {
      boleto = `<span class="kicker">${D.hoy.largo} · Desafío #${D.hoy.numero}</span><h1 tabindex="-1" id="tit">Trivia diaria</h1>
        <h2>¿Cuánto sabés de cine y series?</h2>
        <div class="datos"><div class="dato"><b>5</b><small>preguntas</small></div><div class="dato"><b>${S.segundos} s</b><small>por pregunta</small></div><div class="dato"><b>1</b><small>intento que cuenta</small></div></div>
        <div class="fila-btn"><button class="btn btn-yump btn-full" data-ir="previa">${ico.play}Empezar el desafío</button></div>
        <p class="nota" style="margin:10px 0 0">Antes de empezar te contamos qué se guarda y si cuenta para el ranking.</p>`;
    }
    const medal = ["o1", "o2", "o3"];
    const top3 = D.ranking.slice(0, 3).map((r, i) => `<li>${posC(i + 1, medal[i])}<img src="${r.avatar}" alt=""><span class="nom">${esc(r.nombre)}</span><b>${r.aciertos}</b></li>`).join("");
    return `<div class="wrap"><nav class="migas" aria-label="Volver" style="margin-top:14px"><button data-ir="area" style="background:var(--surface);border-color:var(--line-2);color:var(--text)">${ico.atras}Yump Play</button></nav>
      <div class="trivia-top"><div class="trivia-arte"><img src="img/hero-trivia-760.webp" srcset="img/hero-trivia-760.webp 760w, img/hero-trivia-1400.webp 1400w" sizes="(min-width: 800px) 600px, 360px" alt=""></div>
        <section class="boleto">${boleto}</section></div></div>
      ${subnavTrivia("trivia")}
      <div class="wrap"><div class="dos-col sec">
        <section class="card"><div class="sec-h"><h2>Ranking de ${esc(D.mes.split(" ")[0].toLowerCase())}</h2><button class="ver" data-ir="ranking">Completo</button></div>
          <ol class="mini-rank">${top3}</ol>
          ${S.sesion === "registrado" ? `<p class="nota" style="margin:12px 0 0">Vos: puesto <b style="color:var(--text)">#${D.miPosicion.pos}</b> · ${D.miPosicion.aciertos} aciertos</p>` : `<p class="nota" style="margin:12px 0 0">Jugando como invitado no aparecés en el ranking.</p>`}</section>
        <div>${S.sesion === "registrado" ? `<div class="racha" style="margin-top:0">${ico.llama}<span><b>Racha de 6 días</b><small>Reconocimiento personal: no suma puntos.</small></span></div>` : ""}
          <button class="premio-mini" data-ir="premio" style="margin-top:12px"><img src="img/trofeo-sm.webp" alt=""><span><span class="kicker">En juego este mes</span><b>Don Tito de Oro</b><small>Para quien termine primero el ${esc(D.mes.toLowerCase())}</small></span></button></div>
      </div></div>`;
  };

  // ---------- Cómo se juega ----------
  V.como = () => cabecera({ migas: [["Trivia diaria", "trivia"]], titulo: "Cómo se juega", bajada: "Las reglas, en dos minutos.", ilus: "claqueta" }) + subnavTrivia("como") +
    `<div class="wrap sec"><div class="con-tito"><img class="tito-lateral" src="img/tito-claqueta.webp" alt=""><ol class="pasos">
      <li><b>Un desafío por día</b>, igual para todos. Cambia a la medianoche de Argentina.</li>
      <li><b>Cinco preguntas</b> seguidas, con cuatro opciones y una sola correcta.</li>
      <li>Tenés <b>${S.segundos} segundos</b> por pregunta. Si se termina, cuenta como incorrecta y suma los ${S.segundos} s.</li>
      <li>Al responder pasás a la siguiente. <b>No te decimos si acertaste</b> hasta el final y <b>no se puede volver atrás</b>.</li>
      <li>El tiempo cuenta en todas las preguntas. <b>Las pausas entre preguntas no cuentan.</b></li>
      <li>El tiempo lo mide Yump desde que te envía la pregunta hasta que recibe tu respuesta, con la conexión incluida. El reloj de la pantalla es una estimación: si tocás muy cerca del final, tu respuesta puede llegar tarde.</li>
      <li>Para el ranking cuenta sólo <b>tu primer intento</b> con la sesión iniciada. El archivo se juega por gusto.</li>
      <li><b>Ranking del mes:</b> gana quien acumula más aciertos; a igualdad, <b>menos tiempo total</b>.</li>
      <li><b>Sin puntos extra</b> por rachas ni por participar. La racha es un reconocimiento tuyo.</li></ol></div></div>`;

  // ---------- Previa: qué se guarda ----------
  // Regla confirmada (21/11/2026): el invitado tiene UN intento por desafío en
  // este entorno, que se registra al empezar y no se convierte en competitivo.
  V.previa = () => {
    if (S.estadoHoy === "sin-tanda" || sit().tipo !== "libre") return V.trivia();
    const reg = S.sesion === "registrado";
    const tito = `<div class="tito-previa"><img src="img/tito-claqueta.webp" alt=""><div class="globo"><b>Don Tito:</b> ${S.segundos} segundos por pregunta, cinco preguntas y sin volver atrás. Pensá rápido, pero sin apuro.</div></div>`;
    if (!reg) {
      return cabecera({ migas: [["Trivia diaria", "trivia"]], kicker: `Desafío #${D.hoy.numero}`, titulo: "Antes de arrancar", bajada: "Elegí cómo jugás. Esto decide qué se guarda." }) +
        `<div class="wrap sec"><div class="aviso" data-caso="aviso-invitado" style="margin:0 0 4px">Jugás sin competir. Si empezás como invitado, este desafío no sumará al ranking aunque después inicies sesión.</div>
        ${tito}
        <div class="fila-btn" style="flex-direction:column;align-items:stretch">
          <button class="btn btn-yump btn-full" data-acc="login-competir">${ico.trofeo}Iniciar sesión y competir</button>
          <button class="btn btn-sec btn-full" data-acc="empezar-invitado">${ico.ticket}Jugar como invitado</button></div>
        <p class="nota" style="text-align:center">Como invitado, el intento de hoy queda guardado en este dispositivo apenas empezás. El resultado queda sólo acá.</p>
        <p class="nota" style="text-align:center">Prototipo: el reloj y el bloqueo son locales y no validan nada.</p></div>`;
    }
    return cabecera({ migas: [["Trivia diaria", "trivia"]], kicker: `Desafío #${D.hoy.numero}`, titulo: "Antes de arrancar", bajada: "Esto es lo que se guarda." }) +
      `<div class="wrap sec"><div class="modo">
        <div class="opcion-modo activa">
          <h3><span class="ic">${ico.trofeo}</span>Partida competitiva <span class="pill ok">Sesión iniciada</span></h3>
          <ul><li>Cuenta para el ranking de ${esc(D.mes.toLowerCase())} y para todos tus grupos.</li><li>Se guardan tus respuestas, tus tiempos y el resultado en tu cuenta.</li><li>Es tu único intento de este desafío, en cualquier dispositivo: si cerrás la app, el reloj sigue.</li></ul>
        </div>
      </div>
      ${tito}
      <button class="btn btn-yump btn-full" data-acc="empezar-competitiva">${ico.play}¡Que empiece la función!</button>
      <p class="nota" style="text-align:center">Prototipo: el reloj es local y no valida nada.</p>
      </div>`;
  };

  // ---------- Partida ----------
  // El reloj usa la hora de pared (Date.now) y la partida vive en el almacén de
  // intentos.js: recargar, cerrar o cambiar de sesión NO reinicia el intento ni
  // el reloj de la pregunta en curso. En la app real el servidor fija ese
  // instante (`emitida_ms`); acá lo guarda el navegador y no valida nada.
  let relojId = null;
  const pararReloj = () => { clearInterval(relojId); relojId = null; };
  const plazoD = (P) => (P.plazo || S.segundos) * 10; // en décimas
  function iniciarJuego(P, demora) {
    S.partida = P; ir("jugar");
    setTimeout(arrancarPregunta, demora ?? (sinMovimiento() ? 350 : 900));
  }
  // Retomar una partida guardada (recarga, otra pantalla, otra sesión).
  function retomar(P) {
    pararReloj(); S.partida = P;
    if (P.fase === "pregunta" && P.inicioMs) {
      if (Date.now() - P.inicioMs < plazoD(P) * 100) { relojId = setInterval(tick, 100); return; }
      cerrarPregunta(P, null, plazoD(P)); // venció mientras no estaba: agotada, con el plazo completo
      if (P.fase === "terminada") return;
    }
    // La pregunta siguiente se entrega recién cuando la persona la pide (P-03, pendiente).
    P.fase = "entreacto"; P.esperando = true; I.guardar();
  }
  V.jugar = () => {
    const P = S.partida;
    if (!P) return V.trivia();
    const barras = D.preguntas.map((_, i) => `<span class="${i < P.idx ? "hecha" : i === P.idx ? "actual" : ""}"></span>`).join("");
    const etiqueta = P.modo === "competitiva" ? "Competitiva" : P.modo === "archivo" ? `Archivo #${P.desafio} · práctica` : "Invitado";
    const top = `<div class="jp-top"><button class="jp-salir" data-acc="salir-partida" aria-label="Salir de la partida">${ico.x}</button><div class="progreso" role="progressbar" aria-label="Avance" aria-valuemin="1" aria-valuemax="5" aria-valuenow="${P.idx + 1}">${barras}</div><span class="cuenta">${P.idx + 1} de 5</span></div>`;
    if (P.fase === "entreacto" || P.fase === "cerrando" || !P.inicioMs) {
      const seguir = P.esperando ? `<div class="fila-btn" style="justify-content:center"><button class="btn btn-yump" data-acc="siguiente">${ico.play}Seguir con la pregunta ${P.idx + 1}</button></div>` : "";
      return `<div class="juego-pantalla">${top}<div class="entreacto" role="status"><div><div class="n">${P.idx + 1}</div><p class="t">${P.esperando ? "Seguimos donde quedaste" : P.idx === 0 ? "¡Luces, cámara…!" : "Siguiente pregunta"}</p><p class="nota">Esta pausa no corre el reloj.</p>${seguir}<p class="nota" data-caso="modo-partida">${etiqueta}</p></div></div></div>`;
    }
    const q = D.preguntas[P.idx];
    const ops = q.opciones.map((o, i) => `<button class="op" data-acc="resp:${i}"><span class="letra" aria-hidden="true">${"ABCD"[i]}</span><span>${esc(o)}</span><span class="sr">(tecla ${i + 1})</span></button>`).join("");
    const total = plazoD(P), rest = restante(P), frac = rest / total, C = 2 * Math.PI * 27;
    return `<div class="juego-pantalla">${top}
      <div class="jp-cuerpo">
        <div class="jp-preg">
          <h1 class="enunciado" tabindex="-1" id="tit">${esc(q.texto)}</h1>
          <div class="reloj ${rest <= 50 ? "urgente" : ""}" aria-hidden="true"><svg viewBox="0 0 66 66"><circle class="fondo" cx="33" cy="33" r="27"/><circle class="arco" cx="33" cy="33" r="27" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}"/></svg><b id="seg">${Math.ceil(rest / 10)}</b><small>seg</small></div>
        </div>
        <div class="opciones" role="group" aria-label="Opciones">${ops}</div>
        <div class="jp-pie"><span>Tocá una opción o usá las teclas 1–4 / A–D.</span><span class="chip-local" data-caso="modo-partida">${etiqueta} · reloj local del prototipo</span></div>
        <div class="sr" aria-live="polite" id="vivo"></div>
      </div></div>`;
  };
  const restante = (P) => Math.max(0, plazoD(P) - (Date.now() - P.inicioMs) / 100);
  function arrancarPregunta() {
    const P = S.partida; if (!P || P.fase === "terminada") return;
    P.esperando = false; P.fase = "pregunta"; P.inicioMs = null; P.aviso5 = false;
    // El reloj arranca cuando la pregunta YA está pintada (dos frames).
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (S.partida !== P) return;
      P.inicioMs = Date.now(); I.guardar(); render();
      const t = document.getElementById("tit"); if (t) t.focus();
      pararReloj(); relojId = setInterval(tick, 100);
    }));
    render();
  }
  function tick() {
    const P = S.partida; if (!P || P.fase !== "pregunta" || !P.inicioMs) return;
    const rest = restante(P);
    const seg = $("#seg"); if (seg) seg.textContent = Math.ceil(rest / 10);
    const arco = $(".reloj .arco"); if (arco) { const C = 2 * Math.PI * 27; arco.setAttribute("stroke-dashoffset", C * (1 - rest / plazoD(P))); }
    const rel = $(".reloj"); if (rel) rel.classList.toggle("urgente", rest <= 50);
    if (!P.aviso5 && rest <= 50) { P.aviso5 = true; const v = $("#vivo"); if (v) v.textContent = "Quedan 5 segundos"; }
    if (rest <= 0) responder(null);
  }
  // Registra la respuesta (o el agotado) de la pregunta en curso y avanza el índice.
  function cerrarPregunta(P, op, decimas) {
    const q = D.preguntas[P.idx];
    P.respuestas.push({ op, decimas: Math.round(decimas), estado: op === null ? "agotado" : op === q.correcta ? "ok" : "mal" });
    P.idx++; P.inicioMs = null;
    if (P.idx >= D.preguntas.length) {
      P.fase = "terminada";
      P.aciertos = P.respuestas.filter((r) => r.estado === "ok").length;
      P.tiempo = P.respuestas.reduce((a, r) => a + r.decimas, 0);
    } else P.fase = "entreacto";
    I.guardar();
  }
  function responder(op) {
    const P = S.partida; if (!P || P.fase !== "pregunta" || !P.inicioMs) return;
    pararReloj();
    const dec = op === null ? plazoD(P) : Math.min(plazoD(P), (Date.now() - P.inicioMs) / 100);
    const b = op !== null && document.querySelector(`[data-acc="resp:${op}"]`); if (b) b.classList.add("elegida");
    // P-07 (22/11): al tocar, la elección queda bloqueada y se ve el envío hasta
    // que el servidor confirma. Acá la confirmación es SIMULADA (no hay servidor).
    if (op !== null) {
      document.querySelectorAll(".op").forEach((x) => { x.disabled = true; });
      const pie = $(".jp-pie span"); if (pie) { pie.textContent = "Enviando tu respuesta…"; pie.dataset.caso = "enviando"; }
      const v = $("#vivo"); if (v) v.textContent = "Enviando tu respuesta";
    }
    cerrarPregunta(P, op, dec);
    if (P.fase === "entreacto") P.fase = "cerrando";
    setTimeout(() => {
      if (S.partida !== P) return;
      if (P.fase === "terminada") return terminar();
      P.fase = "entreacto"; render();
      setTimeout(() => { if (S.partida === P && P.fase === "entreacto" && !P.esperando) arrancarPregunta(); }, sinMovimiento() ? 350 : 900);
    }, op !== null ? 450 : (sinMovimiento() ? 0 : 180)); // 450 ms: envío simulado
  }
  function terminar() {
    const P = S.partida;
    S.ultimo = P; S.partida = null; S.abiertos = {};
    ir("resultado");
  }

  // ---------- Resultado ----------
  const ejemploResultado = () => ({ aciertos: 3, tiempo: 712, modo: S.sesion === "registrado" ? "competitiva" : "invitado",
    respuestas: [{ op: 1, decimas: 84, estado: "ok" }, { op: 0, decimas: 152, estado: "mal" }, { op: null, decimas: 200, estado: "agotado" }, { op: 3, decimas: 61, estado: "ok" }, { op: 1, decimas: 195, estado: "ok" }] });
  V.resultado = () => {
    const u = S.ultimo || ejemploResultado();
    const comp = u.modo === "competitiva";
    const frase = u.aciertos === 5 ? "¡Perfecto! Esto merece un aplauso de pie." : u.aciertos >= 3 ? "¡Muy bien! Se nota que mirás de todo." : u.aciertos >= 1 ? "Nada mal. Mañana hay revancha." : "Hoy no fue. Igual te dejo para ver algo lindo.";
    const conf = sinMovimiento() || u.aciertos < 3 ? "" : `<div class="confeti" aria-hidden="true">${Array.from({ length: 30 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${["#F5C04A", "#F58634", "#ED2F59", "#2FBE72", "#fff"][i % 5]};animation-delay:${(i % 7) * 0.12}s"></i>`).join("")}</div>`;
    const puntos = u.respuestas.map((r) => `<i class="${r.estado === "ok" ? "ok" : r.estado === "mal" ? "mal" : ""}"></i>`).join("");
    const items = u.respuestas.map((r, i) => {
      const q = D.preguntas[i];
      const cls = r.estado === "ok" ? "ok" : r.estado === "mal" ? "mal" : "agot";
      const lbl = r.estado === "ok" ? "Acertaste" : r.estado === "mal" ? "Incorrecta" : "Tiempo agotado";
      const sim = r.estado === "ok" ? "✓" : r.estado === "mal" ? "✕" : "⏱";
      const ab = !!S.abiertos[i];
      return `<li class="r-item ${cls} ${ab ? "abierto" : ""}"><button data-acc="abrir:${i}" aria-expanded="${ab}" aria-controls="det-${i}">
          <span class="r-ico ${cls}" aria-hidden="true">${sim}</span>
          <span class="r-txt">${i + 1}. ${esc(q.texto)}<small>${lbl} · ${fmt(r.decimas)}</small></span>${ico.flecha}</button>
        ${ab ? `<div class="r-det" id="det-${i}">
          ${r.op !== null && r.estado === "mal" ? `<p class="elegiste">Elegiste: ${esc(q.opciones[r.op])}</p>` : ""}
          <p class="correcta">Respuesta correcta: ${esc(q.opciones[q.correcta])}</p><p>${esc(q.explicacion)}</p>
          <a class="ficha-link" href="https://app.yump.ar/titulo/${q.titulo.tipo}/${q.titulo.id}" target="_blank" rel="noopener"><span class="mini" aria-hidden="true"></span>Ver ficha de ${esc(q.titulo.nombre)} (${q.titulo.anio})</a>
        </div>` : ""}</li>`;
    }).join("");
    const nuevaPos = D.miPosicion.pos - u.aciertos;
    const ilus = u.aciertos >= 3 ? "img/tito-telefono.webp" : "img/tito-claqueta.webp";
    return `<section class="res-hero">${fondo()}${conf}<div class="res-in">
        <div class="res-txt"><span class="kicker">${u.modo === "archivo" ? `Archivo #${u.desafio} · Práctica` : `Desafío #${u.desafio || D.hoy.numero} · ${comp ? "Competitiva" : "Invitado"}`}</span>
          <h1 tabindex="-1" id="tit">${frase}</h1>
          <div class="marcador">
            <div class="marca aciertos"><div class="lbl">Aciertos</div><div class="val">${u.aciertos}<small>/5</small></div><div class="puntitos" aria-hidden="true">${puntos}</div></div>
            <div class="marca tiempo"><div class="lbl">Tiempo</div><div class="val">${u.tiempo >= 600 ? fmt(u.tiempo) : `${fmt(u.tiempo).replace(" s", "")}<small> s</small>`}</div><div class="sub">incluye incorrectas y agotadas</div></div>
          </div>
          ${comp ? `<div class="res-chips" style="margin-top:12px"><span class="pill oro">${ico.trofeo}#${nuevaPos} del mes · subiste ${u.aciertos}</span><span class="pill">${ico.llama}Racha de 7 días</span></div>`
            : u.modo === "archivo" ? `<p class="nota" data-caso="archivo-no-suma" style="margin:12px 0 0;color:var(--jt-on-dim)">Partida del archivo: no suma al ranking, a los grupos ni a la racha.</p>`
            : S.sesion === "registrado" ? `<p class="nota" data-caso="bloqueo-invitado" style="margin:12px 0 0;color:var(--jt-on-dim)">Ya jugaste este desafío como invitado. Podés revisar tu resultado y competir en el próximo desafío.</p>`
            : `<p class="nota" style="margin:12px 0 0;color:var(--jt-on-dim)">Partida de invitado: queda sólo en este dispositivo. No es un resultado verificado y no cuenta para el ranking.</p>`}
          <div class="fila-btn"><button class="btn btn-yump" data-acc="ver-resp">${ico.lista}Revisar mis respuestas</button><button class="btn btn-vidrio" data-acc="placa">${ico.compartir}Compartir</button></div>
        </div>
        <img class="res-ilus" src="${ilus}" alt="">
      </div></section>
      <div class="wrap"><div class="dos-col sec">
        <section id="respuestas" aria-labelledby="h-resp" tabindex="-1"><div class="sec-h"><h2 id="h-resp">Tus cinco respuestas</h2></div>
          <p class="nota" style="margin:-6px 0 12px">Tocá cada una para ver la correcta, la explicación y la ficha del título.</p>
          <ol class="resumen">${items}</ol></section>
        <div>${comp && D.grupos.length ? `<section aria-labelledby="h-eng"><div class="sec-h"><h2 id="h-eng">En tus grupos</h2></div><div class="grupos" style="grid-template-columns:minmax(0,1fr)">${D.grupos.map((g) => `<button class="grupo" data-ir="grupo/${g.id}"><span class="ic">${g.icono}</span><span class="info"><b>${esc(g.nombre)}</b><small>El mismo resultado cuenta acá</small></span><span class="lugar ${g.miPos === 1 ? "podio1" : ""}"><b>#${g.miPos}</b><small>grupo</small></span></button>`).join("")}</div></section>` : ""}
          ${comp ? `<button class="btn btn-sec btn-full" style="margin-top:12px" data-ir="ranking">${ico.trofeo}Ver ranking del mes</button>` : u.modo === "archivo" ? `<button class="btn btn-sec btn-full" style="margin-top:12px" data-ir="archivo">Volver al archivo</button>` : S.sesion === "registrado" ? "" : `<button class="btn btn-sec btn-full" style="margin-top:12px" data-acc="login">Crear cuenta para competir mañana</button>`}
          <button class="btn btn-fant btn-full" style="margin-top:10px" data-ir="area">Volver a Yump Play</button></div>
      </div></div>`;
  };
  function placa() {
    const u = S.ultimo || ejemploResultado();
    const nro = u.desafio || D.hoy.numero;
    const cuadros = u.respuestas.map((r) => (r.estado === "ok" ? "🟩" : r.estado === "mal" ? "🟥" : "⬜")).join("");
    return `<div class="modal" data-acc="cerrar-modal-fondo"><div class="hoja" role="dialog" aria-modal="true" aria-labelledby="h-placa" data-stop>
      <h2 id="h-placa">Tu placa</h2>
      <div class="placa">${fondo()}<div class="placa-in"><img class="tito" src="img/tito-claqueta.webp" alt="">
        <span class="kicker">Yump Play · Trivia #${nro}</span>
        <div style="font-family:var(--display);font-weight:800;font-size:44px;line-height:1.1">${u.aciertos}/5</div>
        <div class="cuadros" aria-label="Aciertos en orden, sin revelar respuestas">${cuadros}</div>
        <div style="font-weight:700">${fmt(u.tiempo)}</div><div class="marca-web">app.yump.ar/jugar/trivia/${nro}</div></div></div>
      <p class="nota">La placa muestra aciertos y tiempo, nunca las respuestas. El enlace lleva al desafío del día.</p>
      <div class="aviso info" style="font-size:12.5px">Texto que se comparte: «Hice ${u.aciertos}/5 en ${fmt(u.tiempo)} en la trivia #${nro} de Yump Play ${cuadros} ¿Te animás? https://app.yump.ar/jugar/trivia/${nro}»</div>
      <div class="fila-btn"><button class="btn btn-yump" data-acc="toast:Se abriría el menú de compartir del sistema">${ico.compartir}Compartir</button><button class="btn btn-sec" data-acc="cerrar-modal">Cerrar</button></div>
    </div></div>`;
  }

  // ---------- Ranking ----------
  function conPuestos(lista) {
    let posPrev = 0;
    return lista.map((r, i) => {
      const prev = lista[i - 1], sig = lista[i + 1];
      const empataPrev = prev && prev.aciertos === r.aciertos && prev.tiempo === r.tiempo;
      const pos = empataPrev ? posPrev : i + 1; posPrev = pos;
      const empate = empataPrev || (sig && sig.aciertos === r.aciertos && sig.tiempo === r.tiempo);
      return { ...r, pos, empate };
    });
  }
  function filaTabla(r, extra = "") {
    const medalla = r.yo ? "yo" : r.pos <= 3 && r.partidas ? `o${r.pos}` : "";
    return `<tr class="${r.yo ? "yo" : ""} ${extra}"><td class="pos">${posC(r.partidas === 0 ? "–" : r.pos, medalla)}${r.empate ? '<abbr class="empate-m" title="Empate exacto">=</abbr>' : ""}</td><td><span class="quien"><img src="${r.avatar}" alt=""><span>${esc(r.nombre)}${r.nuevo ? ' <span class="pill">nueva</span>' : ""}</span></span></td><td class="num">${r.aciertos}</td><td class="num">${r.partidas ? fmtLargo(r.tiempo) : "—"}</td><td class="num">${r.partidas}</td></tr>`;
  }
  V.ranking = () => {
    const filas = conPuestos(D.ranking);
    const [p1, p2, p3] = filas;
    const escalon = (p, c) => `<div class="escalon ${c}"><div class="av"><img class="a" src="${p.avatar}" alt="">${c === "p1" ? '<img class="t" src="img/trofeo-sm.webp" alt="">' : ""}</div><div class="nom">${esc(p.nombre)}</div><div class="pts">${p.aciertos} aciertos</div><div class="bloque">${p.pos}</div></div>`;
    const reg = S.sesion === "registrado";
    const tb = filas.map((r) => filaTabla(r)).join("");
    const yo = reg ? `<tr class="corte" aria-hidden="true"><td colspan="5">···</td></tr>${filaTabla({ ...D.miPosicion, nombre: D.yo.nombre, avatar: D.yo.avatar, yo: true })}` : "";
    return cabecera({ migas: [["Trivia diaria", "trivia"]], kicker: "Trivia diaria", titulo: "Ranking del mes", bajada: `${D.mes} · ${D.miPosicion.totalParticipantes.toLocaleString("es-AR")} participantes`, ilus: "trofeo" }) + subnavTrivia("ranking") +
      `<div class="wrap"><div class="sec mes-fila">
        <label class="mes-sel">Mes <select aria-label="Elegir mes"><option>${D.mes} (en curso)</option>${D.historicos.map((h) => `<option>${h} (cerrado)</option>`).join("")}</select></label>
        <span class="pill">Se reinicia el 1/12 a las 00:00</span></div>
      <div class="rank-top sec">
        <section class="podio-card" aria-label="Podio"><span class="kicker">Podio de ${esc(D.mes.split(" ")[0].toLowerCase())}</span><div class="podio">${escalon(p2, "p2")}${escalon(p1, "p1")}${escalon(p3, "p3")}</div></section>
        <section class="card tabla-card"><table class="tabla"><caption class="sr">Primeros puestos del ranking mensual de la trivia</caption>
          <thead><tr><th>#</th><th>Jugador</th><th class="num">Aciertos</th><th class="num">Tiempo</th><th class="num" title="Partidas jugadas">Part.</th></tr></thead><tbody>${tb}${yo}</tbody></table></section>
      </div>
      <p class="nota" style="margin:12px 2px 0">Orden: más aciertos del mes; a igualdad, menos tiempo total acumulado (incluye incorrectas y agotadas). «=» marca un empate exacto: comparten puesto y premio. Las partidas son contexto y no puntúan.</p>
      ${reg ? `<div class="mi-pos" role="status"><img src="${D.yo.avatar}" alt=""><span class="t">Tu puesto<small>${D.miPosicion.aciertos} aciertos · ${fmtLargo(D.miPosicion.tiempo)}</small></span><b>#${D.miPosicion.pos}</b></div>`
        : `<div class="aviso" style="margin-top:14px">Iniciá sesión antes de jugar para aparecer en el ranking. Las partidas de invitado no cuentan.</div>`}
      </div>`;
  };

  // ---------- Premio ----------
  V.premio = () => {
    const g = D.vitrina[0];
    const rec = (icn, t, s) => `<li><span class="ic">${icn}</span><span><b>${t}</b>${s}</span></li>`;
    return `<div class="wrap"><nav class="migas" aria-label="Volver" style="margin-top:14px"><button data-ir="trivia" style="background:var(--surface);border-color:var(--line-2);color:var(--text)">${ico.atras}Trivia diaria</button></nav></div>` + subnavTrivia("premio") +
      `<div class="wrap"><div class="dos-col sec">
      <section class="escenario-premio" aria-labelledby="tit">${fondo()}<div class="in">
        <span class="kicker">El premio de la trivia diaria</span>
        <h1 tabindex="-1" id="tit" class="sr">Don Tito de Oro</h1>
        <img class="trofeo" src="img/trofeo.webp" alt="Trofeo Don Tito de Oro: Don Tito dorado sosteniendo un rollo de película y una estrella, sobre una base que dice Don Tito de Oro.">
        <span class="kicker" style="margin-top:8px">Campeona de ${esc(g.mes.toLowerCase())}</span>
        <h2>${esc(g.nombre)}</h2><p>${g.aciertos} aciertos en ${g.partidas} partidas</p>
        <div class="fila-btn" style="justify-content:center"><button class="btn btn-oro" data-acc="toast:Se compartiría la tarjeta del campeón con enlace a la vitrina">${ico.compartir}Compartir tarjeta</button></div>
      </div></section>
      <section><div class="card"><h2 style="font-family:var(--display);font-size:19px;margin:0 0 12px">Qué recibe quien gana</h2>
        <ul class="recibe">${rec(ico.trofeo, "Trofeo digital", "Con la ilustración del Don Tito de Oro.")}${rec(ico.medalla, "Insignia permanente", "En su perfil, con el mes ganado.")}${rec(ico.estrella, "Lugar en la vitrina", "Junto a los campeones anteriores.")}${rec(ico.compartir, "Tarjeta para compartir", "Para presumir donde quiera.")}</ul>
        <p class="nota" style="margin-top:14px">Sin premios materiales, monedas, compras ni ventajas para próximas partidas. Empate exacto en el primer puesto: el premio se comparte.</p></div>
        <div class="card" style="margin-top:14px"><h3 style="margin:0 0 10px;font-size:15px">Así se ve en el perfil</h3>
          <div class="perfil-falso"><img src="${g.avatar}" alt=""><div><b>${esc(g.nombre)}</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${insigniaOro("Don Tito de Oro · Oct 2026")}<span class="insignia grupo"><span class="i">🛋️</span>Campeona de Los del sillón · Sep</span></div></div></div>
          <p class="nota">La insignia de grupo es plateada y nombra al grupo: el Don Tito de Oro queda reservado al ranking general.</p></div>
        <button class="btn btn-sec btn-full" style="margin-top:14px" data-ir="vitrina">Ver la vitrina completa</button></section></div></div>`;
  };

  // ---------- Vitrina ----------
  V.vitrina = () => cabecera({ migas: [["Yump Play", "area"]], kicker: "Don Tito de Oro · Trivia diaria", titulo: "Vitrina de campeones", bajada: "Cada mes, quien terminó primero.", ilus: "trofeo" }) + subnavArea("vitrina") +
    `<div class="wrap sec"><div class="vitrina">${D.vitrina.map((v, i) => `<div class="vit ${i === 0 ? "actual" : ""}"><div class="mes">${esc(v.mes)}</div><div class="av"><img class="a" src="${v.avatar}" alt=""><img class="t" src="img/trofeo-sm.webp" alt=""></div><div class="nom">${esc(v.nombre)}</div><small>${v.aciertos} aciertos</small>${v.empate ? `<small>Empate exacto con ${esc(v.empate)}</small>` : ""}</div>`).join("")}</div>
      <p class="nota" style="margin-top:12px">Cada juego tendrá su propia vitrina y su propio premio. Los resultados de juegos distintos no se mezclan.</p></div>`;

  // ---------- Archivo ----------
  V.archivo = () => cabecera({ migas: [["Trivia diaria", "trivia"]], kicker: "Trivia diaria", titulo: "Archivo", bajada: "Desafíos anteriores. Se juegan por gusto: no suman al ranking, a los grupos ni a la racha.", ilus: "claqueta" }) + subnavTrivia("archivo") +
    `<div class="wrap sec"><div class="archivo">${D.archivo.map((a) => `<button class="arch" data-acc="archivo:${a.n}"><span class="num">#${a.n}</span><span class="info"><b>${esc(a.tema)}</b><small>${a.fecha}</small></span><span class="res ${a.jugado ? "" : "jugar"}">${a.jugado ? `${a.jugado.aciertos}/5 · ${fmt(a.jugado.tiempo)}` : "Jugar ›"}</span></button>`).join("")}</div></div>`;

  // ---------- Grupos ----------
  V.grupos = () => {
    if (S.sesion !== "registrado") {
      return cabecera({ titulo: "Mis grupos", migas: [["Yump Play", "area"]], bajada: "Competí en privado con tu gente.", ilus: "telefono" }) + subnavArea("grupos") +
        `<div class="wrap"><div class="card vacio-estado sec"><img src="img/tito-telefono.webp" alt=""><h2>Los grupos necesitan una cuenta</h2><p>Competí con tu familia, tus amigos o la oficina. Cada grupo tiene su propia clasificación con tu misma partida diaria.</p><button class="btn btn-yump" data-acc="login">Iniciar sesión</button></div></div>`;
    }
    const creados = D.grupos.filter((g) => g.admin).length;
    return cabecera({ titulo: "Mis grupos", bajada: "Una sola partida diaria cuenta en el ranking general y en todos tus grupos.", migas: [["Yump Play", "area"]], ilus: "telefono" }) + subnavArea("grupos") +
      `<div class="wrap"><div class="dos-col sec"><section><div class="grupos" style="grid-template-columns:minmax(0,1fr)">${D.grupos.map((g) => `<button class="grupo" data-ir="grupo/${g.id}"><span class="ic" aria-hidden="true">${g.icono}</span><span class="info"><b>${esc(g.nombre)}</b><small>${g.miembros} integrantes${g.admin ? " · Administrás" : ""}</small></span><span class="lugar ${g.miPos === 1 ? "podio1" : ""}"><b>#${g.miPos}</b><small>${esc(D.mes.split(" ")[0].toLowerCase())}</small></span></button>`).join("")}</div>
      <div class="limites"><span class="pill">Creaste ${creados} de ${D.limites.creados}</span><span class="pill">Estás en ${D.grupos.length} de ${D.limites.pertenencia}</span><span class="pill">Hasta ${D.limites.miembros} por grupo</span></div>
      <div class="fila-btn"><button class="btn btn-yump" data-ir="crear-grupo">${ico.mas}Crear grupo</button><button class="btn btn-sec" data-ir="invitacion">Simular invitación recibida</button></div></section>
      <section class="card"><h2 style="font-family:var(--display);font-size:17px;margin:0 0 6px">¿Cómo funcionan?</h2><ul class="reglas"><li>Mismas preguntas, aciertos y tiempo que el ranking general.</li><li>No hay partidas extra por grupo: tu resultado diario aparece en todos.</li><li>Al entrar, cuenta tu acumulado del mes en curso.</li><li>Cada mes el grupo corona a su campeón y lo guarda.</li><li>Sin chat ni reglas personalizadas.</li></ul></section></div></div>`;
  };
  V["crear-grupo"] = () => `${cabecera({ titulo: "Crear grupo", migas: [["Mis grupos", "grupos"]], bajada: "Un nombre, un ícono y listo para invitar.", ilus: "telefono" })}
    <div class="wrap"><div class="dos-col sec"><form class="card" data-form="crear" novalidate>
      <div class="vista-previa-grupo" aria-hidden="true"><span class="ic">${S.iconoNuevo}</span><span><b>${esc(S.grupoNuevo || "Tu grupo")}</b><br><small style="color:var(--jt-on-dim)">1 integrante · Trivia diaria</small></span></div>
      <div class="campo"><label for="gnom">Nombre del grupo</label><input id="gnom" maxlength="32" required placeholder="Ej.: Los del sillón" value="${esc(S.grupoNuevo)}"><small>Hasta 32 caracteres. Lo ven sólo los integrantes.</small></div>
      <div class="campo"><span class="lbl" id="lbl-ic">Ícono</span><div class="iconos" role="group" aria-labelledby="lbl-ic">${D.iconosGrupo.map((i) => `<button type="button" class="icono" data-acc="icono:${i}" aria-pressed="${S.iconoNuevo === i}" aria-label="Ícono ${i}">${i}</button>`).join("")}</div><small>Íconos predeterminados; no se suben imágenes.</small></div>
      <div class="fila-btn"><button class="btn btn-yump" type="submit">Crear y obtener enlace</button><button class="btn btn-sec" type="button" data-ir="grupos">Cancelar</button></div>
    </form>
    <div class="aviso info">Vas a poder invitar con un enlace privado y renovarlo cuando quieras. Te quedan ${D.limites.creados - 1} de ${D.limites.creados} grupos para crear.</div></div></div>`;
  V.invitacion = () => `<div class="wrap"><nav class="migas" aria-label="Volver" style="margin-top:14px"><button data-ir="grupos" style="background:var(--surface);border-color:var(--line-2);color:var(--text)">${ico.atras}Mis grupos</button></nav>
    <div class="dos-col sec"><section class="invitacion">${fondo()}<div class="in"><div class="txt"><div class="ic">🦖</div><span class="kicker">Te invitaron a un grupo</span><h1 tabindex="-1" id="tit" style="font-family:var(--display);margin:4px 0;font-size:25px;line-height:1.1">Cinéfilos del jueves</h1><p>12 integrantes · Trivia diaria<br>Te invita Lola Cinéfila</p></div><img class="tito" src="img/tito-telefono.webp" alt=""></div></section>
    <div class="card"><h2 style="margin:0 0 6px;font-size:17px;font-family:var(--display)">Antes de entrar</h2><ul class="reglas">
      <li>En este grupo va a contar <b>tu acumulado de ${esc(D.mes.toLowerCase())}</b>: hoy, ${D.miPosicion.aciertos} aciertos en ${D.miPosicion.partidas} partidas.</li>
      <li>Los integrantes ven tu nombre público, tu avatar y tus resultados de la trivia. <b>Nunca tu correo.</b></li>
      <li>No se crea otra partida: es la misma de todos los días.</li>
      <li>Podés salir cuando quieras.</li></ul>
      <p class="nota">Estás en ${D.grupos.length} de ${D.limites.pertenencia} grupos posibles.</p>
      <div class="fila-btn"><button class="btn btn-yump" data-acc="toast:Entraste a Cinéfilos del jueves">Entrar al grupo</button><button class="btn btn-sec" data-ir="grupos">Ahora no</button></div></div></div>
    <div class="aviso sec"><b>Otros estados del enlace</b> (para revisar): «Este enlace ya no es válido: pedile uno nuevo a quien administra el grupo» · «Las inscripciones están cerradas» · «El grupo está completo (50/50)» · «Ya llegaste a 5 grupos» · «Necesitás iniciar sesión».</div></div>`;
  V.grupo = (id) => {
    const g = D.grupos.find((x) => x.id === id) || D.grupos[0];
    const tabla = conPuestos(g.tabla.length ? g.tabla : D.grupos[0].tabla);
    const tb = tabla.map((r) => filaTabla(r)).join("");
    return cabecera({ titulo: `${g.icono} ${esc(g.nombre)}`, kicker: "Grupo privado · Trivia diaria", bajada: `${g.miembros} integrantes · ${D.mes}`, migas: [["Mis grupos", "grupos"]], ilus: "" }) +
      `<div class="wrap"><div class="sec acciones-grupo">${g.admin ? `<button class="btn btn-sec btn-ch" data-ir="grupo-admin/${g.id}">Administrar</button>` : ""}<button class="btn btn-yump btn-ch" data-acc="invitar">${ico.compartir}Invitar</button><button class="btn btn-fant btn-ch" data-acc="salir:${g.admin}">Salir del grupo</button></div>
      <div class="dos-col sec"><section class="card tabla-card"><table class="tabla"><caption class="sr">Clasificación del grupo</caption><thead><tr><th>#</th><th>Integrante</th><th class="num">Aciertos</th><th class="num">Tiempo</th><th class="num" title="Partidas jugadas">Part.</th></tr></thead><tbody>${tb}</tbody></table>
        <p class="nota" style="margin:10px 6px 0">Mismas reglas que el ranking general. Quien todavía no jugó este mes aparece sin puesto.</p></section>
      <section><div class="sec-h"><h2>Campeones del grupo</h2></div><div style="display:flex;gap:8px;flex-wrap:wrap">${g.campeones.length ? g.campeones.map((c) => `<span class="insignia grupo"><span class="i">${g.icono}</span>${esc(c.nombre)} · ${esc(c.mes)}</span>`).join("") : '<p class="nota">Todavía no terminó ningún mes.</p>'}</div>
        <p class="nota">«Campeón de ${esc(g.nombre)}» es un reconocimiento del grupo; el Don Tito de Oro es sólo del ranking general.</p></section></div></div>`;
  };
  V["grupo-admin"] = (id) => {
    const g = D.grupos.find((x) => x.id === id) || D.grupos[0];
    const miembros = g.tabla.filter((m) => !m.yo);
    return cabecera({ titulo: "Administrar grupo", bajada: `${g.icono} ${esc(g.nombre)}`, migas: [[g.nombre, "grupo/" + g.id]], ilus: "" }) +
      `<div class="wrap"><div class="dos-col sec"><div>
      <section class="card"><div class="campo" style="margin-top:0"><label for="ren">Nombre</label><input id="ren" value="${esc(g.nombre)}" maxlength="32"></div><div class="fila-btn"><button class="btn btn-sec btn-ch" data-acc="toast:Nombre guardado">Guardar nombre</button></div></section>
      <section class="card" style="margin-top:14px"><h2 style="font-size:16px;margin:0 0 10px">Enlace de invitación</h2><div class="enlace"><span>app.yump.ar/g/K7Q2-M9XA-P4TC</span><button class="btn btn-sec btn-ch" data-acc="toast:Enlace copiado">Copiar</button></div>
        <div class="fila-btn"><button class="btn btn-sec btn-ch" data-acc="renovar">Renovar enlace</button></div><p class="nota">Renovar invalida el enlace anterior al instante. Quienes ya están en el grupo no se ven afectados.</p>
        <label class="switch"><span><b>Inscripciones abiertas</b><br><small class="nota">Cerradas: el enlace muestra «inscripciones cerradas».</small></span><input type="checkbox" data-acc="inscripcion" ${S.inscripcionAbierta ? "checked" : ""}></label></section></div>
      <section class="card"><h2 style="font-size:16px;margin:0 0 8px">Integrantes (${g.miembros}/${D.limites.miembros})</h2><ul class="miembros">${miembros.map((m) => `<li><img src="${m.avatar}" alt=""><span>${esc(m.nombre)}</span><span class="acc"><button data-acc="transferir:${esc(m.nombre)}">Hacer admin</button><button data-acc="quitar:${esc(m.nombre)}">Quitar</button></span></li>`).join("")}</ul>
        <p class="nota">Para salir del grupo siendo admin, primero transferí la administración.</p></section></div></div>`;
  };

  // ---------- Partida interrumpida (propuesta P-03) ----------
  V.reanudar = () => cabecera({ titulo: "Tenés una partida en curso", migas: [["Trivia diaria", "trivia"]], ilus: "claqueta" }) +
    `<div class="wrap"><section class="sec card"><p style="margin-top:0">Saliste de la app en la <b>pregunta 3</b>. Como el reloj corre igual, esa pregunta se cerró como <b>tiempo agotado</b> (suma ${S.segundos} s).</p>
    <p>Te quedan las preguntas 4 y 5. ¿Seguimos?</p><div class="fila-btn"><button class="btn btn-yump" data-acc="toast:Seguiría con la pregunta 4">${ico.play}Seguir con la 4</button></div>
    <p class="nota">Propuesta pendiente de aprobación (documento, P-03). Si no volvés antes del cierre del desafío, las preguntas que falten cuentan como agotadas.</p></section></div>`;

  // ---------- Panel editorial (boceto) ----------
  function edHead(act) {
    const b = (id, l) => `<button data-ir="${id}" ${act === id ? 'aria-current="page"' : ""}>${l}</button>`;
    return `<div class="ed-head"><b>Panel · Trivia</b><span class="pill">Boceto · datos ficticios</span><div class="ed-tabs">${b("editorial", "Calendario")}${b("ed-tanda", "Tanda")}${b("ed-pregunta", "Pregunta")}</div></div>`;
  }
  V.editorial = () => {
    const E = D.editorial; const lbl = { lista: "Programada", revision: "En revisión", borrador: "Borrador", falta: "Sin tanda" };
    const celdas = [];
    ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].forEach((d) => celdas.push(`<div class="dow">${d}</div>`));
    for (let i = 0; i < E.primerDia; i++) celdas.push('<div class="dia vacio"></div>');
    for (let d = 1; d <= 31; d++) { const e = E.estados[d]; celdas.push(`<button class="dia ${e} ${S.edSel === d ? "hoy" : ""}" data-acc="edsel:${d}" aria-label="${d} de diciembre: ${lbl[e]}"><span class="n">${d}</span><span class="e">${lbl[e]}</span></button>`); }
    const faltan = Object.values(E.estados).filter((x) => x === "falta").length;
    const prox = Object.entries(E.estados).find(([, v]) => v === "falta");
    return edHead("editorial") + `<div class="wrap" style="padding-top:16px">
      <div class="aviso peligro"><b>${faltan} días de diciembre sin tanda.</b> El próximo hueco es el ${prox[0]}/12. Sin tanda lista, la app dice «Hoy no hay desafío nuevo» y ofrece el archivo.</div>
      <section class="sec card"><div class="sec-h"><h2 tabindex="-1" id="tit">${E.mes}</h2><button class="btn btn-sec btn-ch" data-ir="ed-tanda">Preparar tanda del ${S.edSel}/12</button></div>
        <div class="cal">${celdas.join("")}</div>
        <div class="leyenda"><span><i style="background:var(--good)"></i>Programada</span><span><i style="background:var(--jt-gold)"></i>En revisión</span><span><i style="background:var(--faint)"></i>Borrador</span><span><i style="background:var(--jt-bad)"></i>Sin tanda</span></div></section>
      <section class="sec card"><h3 style="margin:0 0 6px">Flujo</h3><p class="nota" style="margin:0">Banco de preguntas → armar tanda de 5 → revisión (otra persona o en otro momento) → programar fecha → se publica sola a las 00:00 → después de jugada, queda en el archivo. Una tanda publicada no se edita: se anula una pregunta (ver P-05).</p></section></div>`;
  };
  V["ed-tanda"] = () => edHead("ed-tanda") + `<div class="wrap" style="padding-top:16px"><section class="card"><div class="sec-h"><h2 tabindex="-1" id="tit">Tanda del ${S.edSel} de diciembre</h2><span class="pill">Borrador</span></div>
    <div class="slots">${D.preguntas.map((q, i) => `<div class="slot"><span class="n">${i + 1}</span><span class="q">${esc(q.texto)}<small>${esc(q.titulo.nombre)} · fuente cargada ✓</small></span><button class="btn btn-sec btn-ch" data-ir="ed-pregunta">Editar</button></div>`).join("")}</div>
    <h3 style="margin:16px 0 6px;font-size:15px">Antes de programar</h3><ul class="check-list"><li><span class="si">✓</span>5 preguntas con 4 opciones y una correcta</li><li><span class="si">✓</span>Todas con explicación y fuente</li><li><span class="si">✓</span>Reuso: según la regla que se decida (E-02, pendiente)</li><li><span class="no">✕</span>Revisión: falta la segunda lectura</li><li><span class="si">✓</span>Respuestas correctas repartidas (B, C, B, D, B)</li></ul>
    <div class="fila-btn"><button class="btn btn-sec" data-acc="toast:Marcada para revisión">Enviar a revisión</button><button class="btn btn-yump" disabled>Programar</button></div></section></div>`;
  V["ed-pregunta"] = () => { const q = D.preguntas[2];
    return edHead("ed-pregunta") + `<div class="wrap" style="padding-top:16px"><div class="dos-col"><form class="card" onsubmit="return false">
      <div class="campo" style="margin-top:0"><label for="pq">Pregunta</label><textarea id="pq" maxlength="160">${esc(q.texto)}</textarea><small>${q.texto.length}/160 · que se lea en 5 segundos</small></div>
      <div class="campo"><span class="lbl">Opciones (marcá la correcta)</span><div class="opts-ed">${q.opciones.map((o, i) => `<div class="opt-ed"><input type="radio" name="ok" aria-label="Correcta: ${esc(o)}" ${i === q.correcta ? "checked" : ""}><input type="text" value="${esc(o)}" aria-label="Opción ${"ABCD"[i]}"></div>`).join("")}</div><small>El orden se puede mezclar al publicar; la correcta se guarda por identificador, no por letra.</small></div>
      <div class="campo"><label for="pe">Explicación (se ve al final)</label><textarea id="pe" maxlength="280">${esc(q.explicacion)}</textarea></div>
      <div class="campo"><label for="pf">Fuente de verificación</label><input id="pf" value="https://www.ejemplo-de-fuente.org/interestelar"><small>Interna: no se muestra al jugador.</small></div>
      <div class="campo"><label for="pt">Película o serie vinculada</label><input id="pt" value="Interestelar (2014) · movie/157336"><small>Búsqueda TMDB, como en «¿Sabías que…?». Se puede vincular más de una.</small></div>
      <div class="fila-btn"><button class="btn btn-yump">Guardar en el banco</button></div></form>
      <div class="card"><h3 style="margin:0 0 8px" tabindex="-1" id="tit">Vista previa</h3><div class="juego-pantalla" style="border-radius:16px;padding:14px"><div style="font-family:var(--display);font-weight:700;font-size:17px">${esc(q.texto)}</div><div style="display:grid;gap:6px;margin-top:10px">${q.opciones.map((o, i) => `<div class="previa-op"><span class="letra">${"ABCD"[i]}</span>${esc(o)}</div>`).join("")}</div></div>
      <p class="nota">Historial: creada el 12/11 · usada en: — · anulada: no.</p></div></div></div>`; };

  // ======================================================================
  // RENDER Y EVENTOS
  // ======================================================================
  function ruta() { const h = location.hash.replace(/^#/, "") || "home"; const [r, arg] = h.split("/"); return { r, arg }; }
  function render() {
    const { r, arg } = ruta();
    const v = V[r] || V.home;
    document.documentElement.setAttribute("data-theme", S.tema);
    document.body.classList.toggle("reduce", S.reduce);
    $(".escena").classList.toggle("desk", S.desk);
    const sinNav = r === "jugar" || r === "ed-tanda" || r === "ed-pregunta" || r === "editorial" || r === "home";
    $("#vista").innerHTML = (r === "home" ? "" : "") + v(arg) + (sinNav ? "" : bottomnav(""));
    $("#capas").innerHTML = (S.modal === "placa" ? placa() : "") + (S.toast ? `<div class="toast" role="status">${esc(S.toast)}</div>` : "");
    const act = $(".subnav [aria-current]"); if (act) { const n = act.parentElement; n.scrollLeft = act.offsetLeft - (n.clientWidth - act.offsetWidth) / 2; }
    syncRev();
  }
  // Partida en curso de esta sesión y este entorno (para recargas y «Seguir»).
  function cargarActiva() {
    const s = sit();
    if (s.tipo !== "comp-en-curso" && s.tipo !== "inv-en-curso") return false;
    retomar(s.partida); return true;
  }
  // Cambio de sesión o de cuenta: el intento del invitado sigue en pantalla
  // (no se convierte); una competitiva de otra cuenta se deja de mostrar.
  function alCambiarSesion() {
    const P = S.partida;
    if (P && P.modo === "competitiva" && (S.sesion !== "registrado" || P.cuenta !== S.cuenta)) { pararReloj(); S.partida = null; if (ruta().r === "jugar") { ir("trivia"); return; } }
    render();
  }
  function enfocar() { const t = document.getElementById("tit"); if (t) t.focus({ preventScroll: true }); window.scrollTo(0, 0); }
  function toast(m) { S.toast = m; render(); clearTimeout(toast.t); toast.t = setTimeout(() => { S.toast = null; render(); }, 2400); }

  window.addEventListener("hashchange", () => {
    const { r } = ruta();
    // Salir de la pantalla de juego NO cierra el intento: sólo deja de mostrarlo.
    if (r !== "jugar" && S.partida) { pararReloj(); S.partida = null; }
    if (r === "jugar" && !S.partida) { if (!cargarActiva()) { ir("trivia"); return; } }
    S.modal = null; render(); enfocar();
  });

  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-acc],[data-ir]");
    if (!a) return;
    if (a.dataset.ir) { e.preventDefault(); if (location.hash === "#" + a.dataset.ir) { render(); enfocar(); } else ir(a.dataset.ir); return; }
    const [acc, val] = a.dataset.acc.split(/:(.*)/s);
    if (acc === "cerrar-modal-fondo" && e.target !== a) return;
    if (a.tagName === "A") e.preventDefault();
    switch (acc) {
      case "cerrar-modal": case "cerrar-modal-fondo": S.modal = null; render(); break;
      case "login": S.sesion = "registrado"; guardar(); alCambiarSesion(); toast(`Sesión iniciada con ${NOMBRE_CUENTA[S.cuenta]} (simulada)`); break;
      case "login-competir": S.sesion = "registrado"; guardar(); toast(`Sesión iniciada con ${NOMBRE_CUENTA[S.cuenta]} (simulada)`); render(); break;
      case "empezar-invitado": { if (sit().tipo !== "libre") { render(); break; } iniciarJuego(I.empezarInvitado(S.desafio, S.segundos)); break; }
      case "empezar-competitiva": { if (S.sesion !== "registrado" || sit().tipo !== "libre") { render(); break; }
        const P = I.empezarCompetitiva(S.desafio, S.cuenta, S.segundos); P.cuenta = S.cuenta; I.guardar(); iniciarJuego(P); break; }
      case "seguir": if (cargarActiva()) { ir("jugar"); render(); } break;
      case "siguiente": arrancarPregunta(); break;
      case "salir-partida": { const P = S.partida; if (!P) break;
        if (P.modo === "archivo" || confirm("¿Salir? El intento ya empezó: podés volver a esta partida desde la trivia, y el reloj de la pregunta en curso sigue corriendo.")) { pararReloj(); S.partida = null; ir(P.modo === "archivo" ? "archivo" : "trivia"); } break; }
      case "archivo": { const P = { modo: "archivo", desafio: Number(val), plazo: S.segundos, idx: 0, respuestas: [], fase: "entreacto", inicioMs: null }; iniciarJuego(P); break; }
      case "ver-resultado": { const s = sit(); if (s.partida) { S.ultimo = s.partida; S.abiertos = {}; ir("resultado"); } break; }
      case "resp": responder(Number(val)); break;
      case "abrir": S.abiertos[val] = !S.abiertos[val]; render(); { const b = document.querySelector(`[data-acc="abrir:${val}"]`); if (b) b.focus(); } break;
      case "ver-resp": { S.abiertos[0] = true; render(); const s = $("#respuestas"); if (s) { s.scrollIntoView({ behavior: sinMovimiento() ? "auto" : "smooth", block: "start" }); s.focus({ preventScroll: true }); } break; }
      case "placa": S.modal = "placa"; render(); setTimeout(() => { const h = $("#h-placa"); if (h) { h.tabIndex = -1; h.focus(); } }, 0); break;
      case "toast": toast(val); break;
      case "icono": S.iconoNuevo = val; S.grupoNuevo = ($("#gnom") || {}).value || ""; render(); break;
      case "invitar": toast("Se compartiría: app.yump.ar/g/K7Q2-M9XA-P4TC"); break;
      case "renovar": if (confirm("¿Renovar el enlace? El anterior deja de funcionar al instante.")) toast("Enlace renovado: app.yump.ar/g/R3NV-8D2K-X1QW"); break;
      case "inscripcion": S.inscripcionAbierta = a.checked; toast(a.checked ? "Inscripciones abiertas" : "Inscripciones cerradas"); break;
      case "quitar": if (confirm(`¿Quitar a ${val} del grupo? Sus resultados siguen en el ranking general; deja de verse acá.`)) toast(`${val} ya no está en el grupo`); break;
      case "transferir": if (confirm(`¿Pasarle la administración a ${val}? Vos quedás como integrante.`)) toast(`${val} ahora administra el grupo`); break;
      case "salir": if (val === "true") toast("Primero transferí la administración a otra persona"); else if (confirm("¿Salir del grupo? Podés volver con un enlace vigente si las inscripciones están abiertas.")) { toast("Saliste del grupo"); ir("grupos"); } break;
      case "edsel": S.edSel = Number(val); render(); break;
    }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "gnom") { S.grupoNuevo = e.target.value; const b = $(".vista-previa-grupo b"); if (b) b.textContent = e.target.value || "Tu grupo"; }
  });
  document.addEventListener("submit", (e) => {
    if (e.target.dataset.form === "crear") {
      e.preventDefault(); const n = ($("#gnom").value || "").trim();
      if (!n) { toast("Poné un nombre para el grupo"); $("#gnom").focus(); return; }
      D.grupos.push({ id: "nuevo", nombre: n, icono: S.iconoNuevo, miembros: 1, miPos: 1, admin: true, inscripcion: true, campeones: [], tabla: [{ nombre: D.yo.nombre, avatar: D.yo.avatar, aciertos: D.miPosicion.aciertos, tiempo: D.miPosicion.tiempo, partidas: D.miPosicion.partidas, yo: true }] });
      S.grupoNuevo = ""; toast("Grupo creado. Compartí el enlace para invitar."); ir("grupo-admin/nuevo");
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.modal) { S.modal = null; render(); return; }
    const P = S.partida; if (!P || P.fase !== "pregunta") return;
    const k = e.key.toLowerCase(); const i = "1234".indexOf(k) >= 0 ? "1234".indexOf(k) : "abcd".indexOf(k);
    if (i >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); responder(i); }
  });

  // ---------- Barra de revisión ----------
  const RUTAS = [["home", "Home de Yump"], ["area", "Portada del área"], ["trivia", "Trivia: entrada"], ["como", "Cómo se juega"], ["previa", "Inicio: invitado o cuenta"], ["resultado", "Resultado (ejemplo)"], ["ranking", "Ranking del mes"], ["premio", "Don Tito de Oro"], ["vitrina", "Vitrina"], ["archivo", "Archivo"], ["grupos", "Mis grupos"], ["crear-grupo", "Crear grupo"], ["invitacion", "Invitación recibida"], ["grupo/sillon", "Clasificación de grupo"], ["grupo-admin/sillon", "Administrar grupo"], ["reanudar", "Partida interrumpida"], ["editorial", "Panel: calendario"], ["ed-tanda", "Panel: tanda"], ["ed-pregunta", "Panel: pregunta"]];
  function syncRev() {
    const sel = $("#r-ruta"); const h = location.hash.replace(/^#/, "") || "home";
    sel.value = RUTAS.some(([r]) => r === h) ? h : "";
    $("#r-sesion").value = S.sesion === "registrado" ? S.cuenta : "invitado"; $("#r-hoy").value = S.estadoHoy; $("#r-desafio").value = String(S.desafio);
    const rs = I.resumen(); $("#r-datos").textContent = `Dispositivo: ${rs.entorno.join(", ") || "vacío"} · Servidor simulado: ${rs.servidor.join(", ") || "vacío"}`; $("#r-seg").value = String(S.segundos);
    $("#r-desk").checked = S.desk; $("#r-claro").checked = S.tema === "light"; $("#r-red").checked = S.reduce;
  }
  function montarRev() {
    $("#r-ruta").innerHTML = '<option value="">— ir a pantalla —</option>' + RUTAS.map(([r, l]) => `<option value="${r}">${l}</option>`).join("");
    $("#r-ruta").addEventListener("change", (e) => e.target.value && ir(e.target.value));
    $("#r-sesion").addEventListener("change", (e) => { const v = e.target.value; if (v === "invitado") S.sesion = "invitado"; else { S.sesion = "registrado"; S.cuenta = v; } guardar(); alCambiarSesion(); });
    $("#r-hoy").addEventListener("change", (e) => { S.estadoHoy = e.target.value; S.ultimo = null; render(); });
    $("#r-desafio").addEventListener("change", (e) => { pararReloj(); S.partida = null; S.ultimo = null; S.desafio = Number(e.target.value); aplicarDesafio(); guardar(); if (ruta().r === "jugar" || ruta().r === "resultado") ir("trivia"); else render(); });
    $("#r-sembrar").addEventListener("click", () => { const ok = I.sembrarCompetitivaEnOtroDispositivo(S.desafio, "vos", S.segundos); toast(ok ? "Servidor: tu cuenta ya empezó la competitiva en otro dispositivo (1 de 5 respondida)" : "Tu cuenta ya tenía partida de este desafío"); });
    $("#r-borrar-disp").addEventListener("click", () => { pararReloj(); S.partida = null; S.ultimo = null; I.borrarEntorno(); toast("Datos del dispositivo borrados: el invitado ya no se reconoce (limitación aceptada)"); if (ruta().r === "jugar") ir("trivia"); });
    $("#r-reset").addEventListener("click", () => { pararReloj(); S.partida = null; S.ultimo = null; I.borrarTodo(); toast("Dispositivo y servidor simulado vacíos"); if (ruta().r === "jugar" || ruta().r === "resultado") ir("trivia"); });
    $("#r-seg").addEventListener("change", (e) => { S.segundos = Number(e.target.value); guardar(); render(); });
    $("#r-desk").addEventListener("change", (e) => { S.desk = e.target.checked; guardar(); render(); });
    $("#r-claro").addEventListener("change", (e) => { S.tema = e.target.checked ? "light" : "dark"; guardar(); render(); });
    $("#r-red").addEventListener("change", (e) => { S.reduce = e.target.checked; guardar(); render(); });
    $("#r-min").addEventListener("click", () => { $(".rev").classList.toggle("min"); });
  }
  window.JT_PROTO = { S, ir, render };
  // Recarga en plena partida: se retoma el mismo intento con su reloj.
  if (ruta().r === "jugar" && !cargarActiva()) history.replaceState(null, "", "#trivia");
  montarRev(); render();
})();
