// Etapa 3 (aprobada el 27/11/2026): torneos privados de Trivia Yump y «Mi vitrina». Fija la
// UX aprobada en las pantallas REALES, las reglas de la migración 028 que no se pueden
// probar sin base (la batería local `scripts/trivia/torneos-local.mjs` las ejecuta) y el
// reemplazo de las insignias por «Mi vitrina».
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { excluidaDeApp } from "../../../scripts/build-capacitor.mjs";

const leer = (rel: string) => readFileSync(new URL(`../../../${rel}`, import.meta.url), "utf8");
const sinComentarios = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\/\*\*?[\s\S]*?\*\//g, "");
const PANTALLAS = ["TorneoPiezas", "MisTorneosPantalla", "CrearTorneoPantalla", "TorneoPantalla", "InvitacionPantalla"]
  .map((n) => sinComentarios(leer(`components/juegos/torneos/${n}.tsx`)));
const TODO = PANTALLAS.join("\n");
const [PIEZAS, , , TORNEO, INVITACION] = PANTALLAS;
const VITRINA = sinComentarios(leer("components/juegos/vitrina/MiVitrinaPantalla.tsx"));
const SQL = leer("supabase/migrations/028_torneos.sql").replace(/--.*$/gm, "");

test("rutas fijas para el export y el enlace público fuera del artefacto Android", () => {
  for (const r of ["app/jugar/torneos/page.tsx", "app/jugar/torneos/crear/page.tsx", "app/jugar/torneos/torneo/page.tsx", "app/jugar/torneos/invitacion/page.tsx", "app/cuenta/vitrina/page.tsx", "app/torneo/[token]/page.tsx"]) {
    assert.ok(existsSync(new URL(`../../../${r}`, import.meta.url)), r);
  }
  assert.equal(excluidaDeApp("torneo/[token]/page.tsx"), true);
  assert.equal(excluidaDeApp("jugar/torneos/invitacion/page.tsx"), false);
  assert.match(leer("app/torneo/[token]/page.tsx"), /redirect\(rutaInvitacion\(params\.token\)\)/);
  assert.doesNotMatch(leer("app/torneo/[token]/page.tsx"), /supabase|rpc\(/, "la vista previa no consulta la base");
});

test("el prototipo se retiró: nada de simulación ni de marcas de propuesta en el producto", () => {
  assert.ok(!existsSync(new URL("../../../app/revision-local/torneos", import.meta.url)));
  assert.ok(!existsSync(new URL("./prototipo", import.meta.url)));
  assert.doesNotMatch(TODO + VITRINA, /Propuesta|jt-to-prop|jt-to-barra|Simular|simulad|ficticio|Juego B/i);
});

test("dentro de Trivia Yump: «Mis torneos» en la subnavegación; la portada de Yump Play sigue siendo catálogo", () => {
  assert.match(leer("components/juegos/trivia/RankingPiezas.tsx"), /\["ranking", "\/jugar\/trivia\/ranking", "Ranking del mes"\], \["torneos", "\/jugar\/torneos", "Mis torneos"\], \["premio"/);
  const area = leer("components/juegos/AreaPantalla.tsx").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(area, /torneo|Mis torneos|\/grupos/);
  assert.doesNotMatch(TODO, /[Gg]rupo/);
});

test("estado como etiqueta; «Finalizando» con una sola indicación de resultados finales", () => {
  assert.match(PIEZAS, /en_revision: "Finalizando"/);
  assert.doesNotMatch(TORNEO, /href=\{[^}]*estado/);
  assert.equal((TORNEO.match(/Resultados finales el \{finalesEl\(t\)\}/g) ?? []).length, 1);
  assert.match(TORNEO, /"Clasificación provisional"/);
  assert.doesNotMatch(TODO, /En revisión|medianoche|24 h/);
});

test("invitación: UN botón en la cabecera junto a las opciones, mientras admita inscripciones; alternativas si falla", () => {
  assert.equal((TORNEO.match(/<InvitarBoton\b/g) ?? []).length, 1);
  assert.match(TORNEO, /const invitacion = org && t\.inscripcion_efectiva && t\.token \? mensajeInvitar\(/);
  assert.match(TORNEO, /<div className="jt-to-cab-acc">\s*\{invitacion && <InvitarBoton[^]*?\{org && <OpcionesTorneo items=\{items\} \/>\}<\/div>/);
  assert.match(PIEZAS, /<IconoWa \/>Invitar a alguien<\/button>/);
  assert.match(PIEZAS, /mensajeInvitacionTorneo\(nombre, dias, urlInvitacion\(token\)\)/, "el mensaje aprobado y el enlace existente");
  assert.match(TORNEO, /invitacion && waFallo && <InvitarAlternativas/);
  assert.doesNotMatch(TODO, /<Invitar\s|Invitá a alguien/, "sin el módulo anterior duplicado");
  assert.doesNotMatch(TODO, /Así llega el mensaje|jt-to-burbuja|[Ee]nviad[ao]s? por WhatsApp/);
});

test("reglas: el texto del dueño, en un solo acordeón", () => {
  for (const regla of [
    "Podés sumarte hasta el final del último día",
    "Si te sumás con el torneo empezado, cuentan los desafíos desde el día en que entrás hasta el último día; los de días anteriores no. La trivia de ese día cuenta aunque ya la hayas jugado antes de sumarte. No se juega dos veces.",
    "Antes del inicio podés salir y volver mientras las inscripciones sigan abiertas. Después del inicio, salir es definitivo.",
    "jugá la trivia diaria con tu cuenta. No tenés que jugar otra partida: tu resultado suma en este torneo y en el ranking general de la trivia.",
    "Gana quien acumule más respuestas correctas. Si hay empate, gana quien haya tardado menos en total, incluyendo las respuestas incorrectas y las preguntas sin responder.",
    "Si también empatan en tiempo, comparten el puesto. Si quedan primeros, comparten la medalla.",
    "Cuando se confirman los resultados finales, Yump anuncia automáticamente al campeón.",
    "Jugar sin iniciar sesión y las partidas del archivo no suman.",
  ]) assert.equal(TODO.split(regla).length - 1, 1, regla.slice(0, 40));
  assert.equal((TODO.match(/<ReglasTorneo /g) ?? []).length, 1);
});

test("salir: acción secundaria con la consecuencia según el momento; nunca en un terminado", () => {
  assert.match(TORNEO, /\{t\.participo && !terminado && \(/);
  assert.match(TORNEO, /Podés volver con el enlace mientras las inscripciones sigan abiertas\./);
  assert.match(TORNEO, /Salir es definitivo: dejás de aparecer en la clasificación de este torneo y no podés volver a entrar, aunque las inscripciones sigan abiertas\. Tus resultados en el ranking general no cambian\./);
  assert.doesNotMatch(TODO, /Tu participación/);
});

test("administración: «Opciones del torneo» sólo para quien organiza; quitar y renombrar sólo antes del inicio; inscripciones hasta el último día", () => {
  assert.match(TORNEO, /\{org && <OpcionesTorneo items=\{items\} \/>\}/);
  assert.match(TORNEO, /if \(org && t\.estado === "pendiente"\) items\.push\(\["Cambiar el nombre"/);
  assert.match(TORNEO, /if \(org && t\.estado === "pendiente"\) items\.push\(\["Participantes"/, "quitar sólo antes del inicio");
  assert.match(TORNEO, /const admite = t\.estado === "pendiente" \|\| t\.estado === "activo";[^]*?if \(org && admite\) \{\s*items\.push\(\[t\.inscripcion_abierta \? "Cerrar inscripciones"/, "cerrar/reabrir también en juego");
  assert.doesNotMatch(TODO, />Administrar</);
});

test("campeón automático: ninguna acción humana para elegirlo, ni en la pantalla ni en la base", () => {
  assert.doesNotMatch(TODO, /[Cc]oronar|[Ee]legir (al )?(ganador|campe[oó]n)|[Cc]onfirmar (al )?campe[oó]n/);
  assert.doesNotMatch(SQL, /grant execute on function torneo_cerrar/);
  assert.match(SQL, /revoke all on function torneo_cerrar\(uuid\) from public, anon, authenticated;/);
});

test("medalla plateada del torneo: nunca el trofeo dorado del Don Tito de Oro", () => {
  assert.doesNotMatch(TODO, /trofeo\.webp|trofeo-sm\.webp|TROFEO|jt-btn-oro/);
  assert.match(PIEZAS, /className=\{`jt-to-medalla/);
});

test("migración 028: permisos y reglas en la base, sin pg_cron ni copias de partidas", () => {
  assert.doesNotMatch(SQL, /pg_cron|cron\.schedule|create table (if not exists )?\w*partida/i);
  assert.match(SQL, /from trivia_partida_totales x join trivia_desafios d on d\.id = x\.desafio_id/);
  assert.match(SQL, /div\(coalesce\(s\.us, 0\) \+ 99999, 100000\)/, "un solo redondeo, como 027");
  assert.match(SQL, /torneo_definitivo_desde\(p_fin date\)[\s\S]*?\(p_fin \+ 2\)/);
  assert.match(SQL, /if jugadores >= 2 then/);
  assert.match(SQL, /pg_advisory_xact_lock\(hashtext\('torneo_cerrar'\)/);
  assert.match(SQL, /pg_advisory_xact_lock\(hashtext\('torneos_usuario'\)/);
  assert.match(SQL, /when 'organizados' then 3 when 'participaciones' then 10 when 'participantes' then 50/);
  assert.match(SQL, /revoke all on torneos, torneo_participantes, torneo_bloqueados, torneo_clasificacion_final, torneo_campeones from public, anon, authenticated;/);
  assert.match(SQL, /grant execute on function torneo_invitacion\(text\) to anon, authenticated;/);
  assert.ok(existsSync(new URL("../../../supabase/migrations/028_torneos_down.sql", import.meta.url)));
});

test("invitación sin sesión: vuelve a la invitación tras iniciar sesión y cada persona confirma", () => {
  assert.match(INVITACION, /guardarVolver\(ruta\);\s*router\.push\(`\/cuenta\?volver=\$\{encodeURIComponent\(ruta\)\}`\)/);
  assert.match(INVITACION, /Participar en este torneo/);
  assert.match(INVITACION, /Sólo te anota en este torneo/);
  const cuenta = leer("app/cuenta/page.tsx");
  assert.match(cuenta, /router\.push\(tomarVolver\(\) \?\? "\/"\)/);
  assert.match(cuenta, /destinoTrasLogin\(q\.get\("volver"\)\)/);
});

// ---------------------------------------------------------------- Mi vitrina
test("Mi vitrina: en la cuadrícula de Mi cuenta, en lugar de «Mis emblemas», sin insignias bajo el saludo", () => {
  const hub = sinComentarios(leer("components/UserHub.tsx"));
  assert.doesNotMatch(hub, /Mis emblemas|InsigniasCuenta|Insignia/);
  assert.equal((hub.match(/href="\/cuenta\/vitrina"/g) ?? []).length, 1, "un solo acceso");
  assert.match(hub, /<PelimatchTile \/>\s*<Link href="\/cuenta\/vitrina" className="hub-tile"><span className="lock" aria-hidden>🏆<\/span><span>Mi vitrina<\/span><\/Link>\s*<div className="hub-tile off"><span className="lock">🔒<\/span><span>Mis amigos<\/span><small>Próximamente<\/small><\/div>/);
  assert.ok(!existsSync(new URL("../trivia/InsigniasCuenta.tsx", import.meta.url)));
});

test("Mi vitrina: tarjetas por juego con premios, grupos por tipo, regreso visible y estado vacío", () => {
  assert.match(VITRINA, /tarjetasVitrina\(victorias, JUEGOS_VITRINA\)/);
  // Sólo los juegos con premio para las personas: Mundialito no tiene (ganan los títulos).
  assert.match(VITRINA, /JUEGOS\.filter\(\(j\) => j\.premio !== null\)\.map\(\(j\) => \(\{ id: j\.id, nombre: j\.nombre, imagen: j\.imagen \}\)\)/);
  assert.match(VITRINA, /coleccionDeJuego\(victorias, juego\.id, TIPOS_PREMIO\)/);
  // 05/12: la flecha «Volver» reemplazó a las migas y al «‹ Volver a Mi vitrina».
  assert.match(VITRINA, /<NavYump volver="\/cuenta" \/>/);
  assert.match(VITRINA, /<NavYump volver="\/cuenta\/vitrina" \/>/);
  assert.doesNotMatch(VITRINA, /Volver a Mi vitrina|migas=/);
  assert.match(VITRINA, /<h2>Tu primer premio te espera<\/h2>/);
  assert.match(VITRINA, /href="\/jugar">Explorar Yump Play</);
  assert.match(VITRINA, /Sólo vos ves tu vitrina\./);
  assert.match(VITRINA, /tipo\.distincion === "oro"\) return <span className="jt-vi-ic jt-vi-ic-oro"><img src="\/juegos\/trivia\/trofeo-sm\.webp"/);
  assert.match(SQL, /create or replace function yump_mi_vitrina\(\)[\s\S]*?if yo is null then raise exception 'vitrina_sin_sesion'/);
});

test("Don Tito de Oro: el texto de la insignia permanente se reemplazó por Mi vitrina; la vitrina pública sigue", () => {
  const premio = leer("components/juegos/trivia/PremioPantalla.tsx");
  assert.doesNotMatch(premio, /Insignia permanente|En su perfil|Tus insignias|Así se ve en el perfil/);
  assert.match(premio, /<b>En su vitrina personal<\/b>Cada Don Tito de Oro se guarda en Mi vitrina, con el mes y el año\./);
  assert.match(premio, /href="\/cuenta\/vitrina\/\?juego=trivia">Ver en Mi vitrina</);
  assert.match(leer("components/juegos/trivia/CompetenciaTrivia.tsx"), /Ya está en la vitrina de campeones y en tu vitrina personal\./);
  assert.match(leer("components/juegos/VitrinaPantalla.tsx"), /Esta es la vitrina de Trivia Yump\./);
});

// ---------------------------------------------------------------- Cierre independiente de quién consulta (28/11)
test("cierre: barrido global acotado en las lecturas y resultado fijo ante anulaciones y bajas tardías", () => {
  assert.match(SQL, /create or replace function torneo_cerrar_vencidos_global\(p_limite int default 20\)/);
  for (const fn of ["torneo_ver", "torneo_mis", "torneo_invitacion", "yump_mi_vitrina"]) {
    const cuerpo = SQL.slice(SQL.indexOf(`create or replace function ${fn}(`));
    assert.match(cuerpo.slice(0, cuerpo.indexOf("end $$;")), /perform torneo_cerrar_vencidos_global\(\)/, fn);
  }
  assert.match(SQL, /create trigger torneo_antes_de_anular before update of anulada_en on trivia_desafio_preguntas/);
  assert.match(SQL, /create trigger torneo_antes_de_baja before delete on auth\.users/);
  assert.match(SQL, /create index if not exists torneos_vencibles on torneos \(fin\) where cancelado_en is null and cerrado_en is null;/);
  assert.match(SQL, /revoke all on function torneo_cerrar_vencidos_global\(int\) from public, anon, authenticated;/);
  const down = leer("supabase/migrations/028_torneos_down.sql");
  assert.match(down, /drop trigger if exists torneo_antes_de_baja on auth\.users;/);
  assert.match(down, /drop trigger if exists torneo_antes_de_anular on trivia_desafio_preguntas/);
});

test("baterías aisladas: no corren sobre el recorrido manual y tienen su propia instancia local", async () => {
  for (const b of ["pruebas-local", "ranking-local", "fixture-local", "torneos-local"]) {
    assert.ok(leer(`scripts/trivia/${b}.mjs`).includes(`exigirBaseSinRecorrido("${b}.mjs");`), b);
  }
  const { proyectoLocal } = await import("../../../scripts/comunidad/local.mjs");
  assert.equal(proyectoLocal({ YUMP_PROYECTO_LOCAL: "yump-pruebas" } as unknown as NodeJS.ProcessEnv), "yump-pruebas");
  assert.throws(() => proyectoLocal({ YUMP_PROYECTO_LOCAL: "x; rm -rf" } as unknown as NodeJS.ProcessEnv), /inválido/);
  const { configAislada, PROYECTO } = await import("../../../scripts/trivia/instancia-pruebas.mjs");
  const c = configAislada(leer("supabase/config.toml"));
  assert.equal(PROYECTO, "yump-pruebas");
  assert.match(c, /^project_id = "yump-pruebas"/m);
  assert.doesNotMatch(c, /^\s*(port|shadow_port)\s*=\s*543\d\d/m, "ningún puerto de la base del recorrido");
  assert.match(c, /^port = 55421/m);
  assert.match(leer(".gitignore"), /^\.supabase-pruebas\/$/m);
  assert.match(leer(".gitignore"), /^\.env\.pruebas-local$/m);
});

test("031: inscripción hasta el último día, puntaje desde el ingreso y salida definitiva registrada", () => {
  const M = leer("supabase/migrations/031_torneos_inscripcion_tardia.sql").replace(/--.*$/gm, "");
  assert.match(M, /if est not in \('pendiente', 'activo'\) then raise exception 'torneo_inscripcion_finalizada'/);
  assert.match(M, /d\.fecha between torneo_desde\(p\.unido_en, t\.inicio\) and t\.fin/);
  assert.match(M, /greatest\(p_inicio, \(p_unido at time zone 'America\/Argentina\/Buenos_Aires'\)::date\)/);
  assert.match(M, /if est <> 'pendiente' then insert into torneo_salidas/);
  assert.match(M, /torneo_salidas where torneo_id = t\.id and user_id = yo\) then raise exception 'torneo_salida_definitiva'/);
  assert.doesNotMatch(M, /create or replace function torneo_(quitar|desbloquear)\b/, "nadie expulsa ni desbloquea después del inicio");
  assert.doesNotMatch(M, /\b(delete from|update) (torneo_clasificacion_final|torneo_campeones|trivia_partida)/, "no toca resultados ni partidas");
  assert.match(M, /revoke all on torneo_salidas from public, anon, authenticated;/);
  assert.ok(existsSync(new URL("../../../supabase/migrations/031_torneos_inscripcion_tardia_down.sql", import.meta.url)));
});

test("ingreso tardío: el aviso del dueño antes de confirmar; la explicación sólo en el acordeón", () => {
  assert.match(INVITACION, /export const AVISO_EMPEZADO = "El torneo ya empezó\. Sumás desde hoy y tenés menos días para acumular aciertos\.";/);
  assert.match(INVITACION, /\{t\.empezo\s*\? <p className="jt-aviso" role="note">\{AVISO_EMPEZADO\}<\/p>/);
  assert.doesNotMatch(TODO, /cierran cuando empieza|cerraron cuando empezó/);
});

test("salir: confirmación explícita en un diálogo; la flecha Volver nunca llama a torneoSalir", () => {
  assert.equal((TORNEO.match(/api\.torneoSalir\(/g) ?? []).length, 1);
  assert.match(TORNEO, /<Dialogo titulo="¿Salir del torneo\?"[^]*?\{pie\("Salir", \(\) => \{ setOcupado\(true\); api\.torneoSalir\(t\.id\)/);
  assert.match(TORNEO, /onClick=\{\(\) => setDlg\("salir"\)\}>Salir del torneo<\/button>/);
  assert.match(TORNEO, /<NavYump volver="\/jugar\/torneos" \/>/, "la flecha es un enlace fijo, sin acciones");
  assert.doesNotMatch(leer("components/juegos/NavYump.tsx"), /torneoSalir|torneo_salir|onSalir/);
});
