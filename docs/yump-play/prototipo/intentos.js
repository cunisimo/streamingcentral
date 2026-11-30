/* «Yump Play» · prototipo — intentos diarios de la trivia (regla confirmada por
   el dueño el 21/11/2026, docs/YUMP-PLAY.md §6 P-10).

   ⚠️ TODO ESTO ES SIMULADO. Hay dos almacenes y los dos viven en el
   localStorage del navegador que abre el prototipo:

   - ENTORNO  (`jt-proto-entorno-v1`): lo que en la app real guarda el propio
     dispositivo (localStorage del navegador o del WebView de Capacitor). Es el
     único control del invitado. Se borra con «Borrar datos del dispositivo»,
     que es exactamente la limitación aceptada: otro dispositivo, o datos
     borrados, y el invitado no se reconoce.
   - SERVIDOR (`jt-proto-servidor-v1`): reemplaza a la base. En la app real NO
     existe del lado del cliente: la partida competitiva vive en Supabase, el
     reloj lo fija el servidor y la unicidad la da una restricción de la tabla.

   Nada de este archivo valida respuestas, plazos ni puntajes. */
(function () {
  "use strict";
  const CLAVE_ENTORNO = "jt-proto-entorno-v1";
  const CLAVE_SERVIDOR = "jt-proto-servidor-v1";
  const leer = (k) => { try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) { return {}; } };
  // La partida en pantalla se guarda por referencia: el objeto vive dentro del
  // almacén, así que guardar el almacén guarda la partida.
  let entorno = leer(CLAVE_ENTORNO);   // { desafios: { [n]: { origen: "invitado"|"cuenta", cuenta?, partida? } } }
  let servidor = leer(CLAVE_SERVIDOR); // { cuentas: { [cuenta]: { [n]: partida } } }
  entorno.desafios = entorno.desafios || {};
  servidor.cuentas = servidor.cuentas || {};
  const SIN_RELOJ = (k, v) => (k === "relojId" || k === "esperando" ? undefined : v);
  function guardar() {
    try {
      localStorage.setItem(CLAVE_ENTORNO, JSON.stringify(entorno, SIN_RELOJ));
      localStorage.setItem(CLAVE_SERVIDOR, JSON.stringify(servidor, SIN_RELOJ));
    } catch (e) { /* sin storage: el prototipo sigue en memoria */ }
  }

  function nueva(modo, desafio, plazo) {
    return { modo, desafio, plazo, idx: 0, respuestas: [], fase: "entreacto", inicioMs: null, creada: Date.now() };
  }

  /* Qué le corresponde a esta sesión en este entorno para el desafío `n`.
     Orden de precedencia (el de la regla):
       1. La cuenta ya tiene partida competitiva → se recupera ESA (nunca otra,
          nunca se pisa con la del invitado).
       2. El entorno empezó este desafío como invitado → ese intento, aunque
          ahora haya sesión: se continúa o se consulta, sin competir.
       3. Sin sesión, y el entorno ya lo jugó con una cuenta → el invitado no
          tiene otro intento acá (cerrar sesión no habilita nada).
       4. Libre. */
  function situacion(n, sesion, cuenta) {
    const conCuenta = sesion === "registrado";
    const comp = conCuenta ? (servidor.cuentas[cuenta] || {})[n] : null;
    if (comp) return { tipo: comp.fase === "terminada" ? "comp-terminada" : "comp-en-curso", partida: comp, conCuenta };
    const loc = entorno.desafios[n];
    if (loc && loc.origen === "invitado") return { tipo: loc.partida.fase === "terminada" ? "inv-terminada" : "inv-en-curso", partida: loc.partida, conCuenta };
    if (loc && loc.origen === "cuenta" && !conCuenta) return { tipo: "usado-por-cuenta", conCuenta };
    return { tipo: "libre", conCuenta };
  }

  /* El bloqueo se registra AL EMPEZAR, antes de mostrar la pregunta 1. */
  function empezarInvitado(n, plazo) {
    const p = nueva("invitado", n, plazo);
    entorno.desafios[n] = { origen: "invitado", partida: p };
    guardar(); return p;
  }
  function empezarCompetitiva(n, cuenta, plazo) {
    servidor.cuentas[cuenta] = servidor.cuentas[cuenta] || {};
    // Idempotente: si ya existe, devuelve la original (en la app real, la
    // restricción única por desafío y usuario).
    if (!servidor.cuentas[cuenta][n]) servidor.cuentas[cuenta][n] = Object.assign(nueva("competitiva", n, plazo), { cuenta });
    // Marca del entorno: este dispositivo ya usó el desafío con una cuenta.
    // No bloquea a OTRA cuenta (eso lo decide el servidor por cuenta); sólo al
    // invitado de este entorno.
    if (!entorno.desafios[n]) entorno.desafios[n] = { origen: "cuenta" }; // sin datos de la cuenta (decisión del dueño, 21/11)
    guardar(); return servidor.cuentas[cuenta][n];
  }

  // ---- Controles de revisión ----
  function sembrarCompetitivaEnOtroDispositivo(n, cuenta, plazo) {
    servidor.cuentas[cuenta] = servidor.cuentas[cuenta] || {};
    if (servidor.cuentas[cuenta][n]) return false;
    const p = nueva("competitiva", n, plazo);
    p.respuestas = [{ op: 1, decimas: 84, estado: "ok" }]; p.idx = 1; p.otroDispositivo = true; p.cuenta = cuenta;
    servidor.cuentas[cuenta][n] = p; guardar(); return true;
  }
  function borrarEntorno() { entorno = { desafios: {} }; guardar(); }
  function borrarTodo() { entorno = { desafios: {} }; servidor = { cuentas: {} }; guardar(); }
  function resumen() {
    const e = Object.entries(entorno.desafios).map(([n, v]) => `#${n} ${v.origen}${v.partida ? " · " + v.partida.fase : ""}`);
    const s = Object.entries(servidor.cuentas).flatMap(([c, ds]) => Object.entries(ds).map(([n, p]) => `${c} #${n} · ${p.fase}`));
    return { entorno: e, servidor: s };
  }

  window.JT_INTENTOS = { situacion, empezarInvitado, empezarCompetitiva, guardar, sembrarCompetitivaEnOtroDispositivo, borrarEntorno, borrarTodo, resumen };
})();
