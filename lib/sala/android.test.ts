// Yumpeá dentro de la app Android (decisión del dueño, 27/09). Tres cosas:
// la ruta compatible con el paquete, el enlace público de invitación y la
// traducción de un App Link. Lo que se puede comprobar sin teléfono.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hrefSala, parseParamsSala } from "../rutas.ts";
import { urlDeSala, SITIO_PUBLICO } from "../compartir.ts";
import { rutaDeEnlace, HOST_PUBLICO } from "../enlaces-app.ts";
import { excluidaDeApp, APP_DESDE_ENV, APP_DEL_SCRIPT, motivoParaNoConstruirRelease } from "../../scripts/build-capacitor.mjs";

const leer = (p: string) => readFileSync(join(process.cwd(), p), "utf8").replace(/\r\n/g, "\n");
/**
 * El código SIN comentarios. Varios de estos archivos nombran en un comentario
 * justo lo que se comprueba que ya no se usa —`location.origin`, `ES_NATIVO`,
 * `"use client"`— porque explican el cambio; mirar el archivo entero daría
 * falsos positivos.
 */
const codigo = (p: string) => leer(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/.*$/gm, "");
const UUID = "3d749c9c-ef7f-4496-bfc5-49f515bfb6f3";

// ── La ruta ────────────────────────────────────────────────────────────────

test("hrefSala: la web conserva /sala/<uuid> y el contenedor usa /s/?id=", () => {
  assert.equal(hrefSala(UUID, { nativo: false }), `/sala/${UUID}`);
  assert.equal(hrefSala(UUID, { nativo: true }), `/s/?id=${UUID}`);
});

test("🔴 del paquete se excluye SÓLO el segmento dinámico: /sala/nueva sigue viajando", () => {
  // Era lo que rompía el build: `Page "/sala/[id]" is missing
  // "generateStaticParams()"`. Excluir "sala" entero se habría llevado puesta
  // la pantalla de crear.
  assert.equal(excluidaDeApp("sala/[id]"), true);
  assert.equal(excluidaDeApp("sala/[id]/page.tsx"), true);
  assert.equal(excluidaDeApp("sala/nueva"), false);
  assert.equal(excluidaDeApp("sala/nueva/page.tsx"), false);
  assert.equal(excluidaDeApp("sala"), false, "la carpeta se recorre: si no, no se llega a nueva");
  assert.equal(excluidaDeApp("s/page.tsx"), false, "la ruta por query sí viaja");
  assert.equal(excluidaDeApp(""), false, "app/ misma");
  // Las cuatro de siempre no cambiaron.
  for (const d of ["api", "admin", "titulo", "persona"]) {
    assert.equal(excluidaDeApp(`${d}/page.tsx`), true, d);
  }
  // Un nombre que EMPIEZA igual no se excluye por accidente.
  assert.equal(excluidaDeApp("salas-viejas/page.tsx"), false);
  assert.equal(excluidaDeApp("apixyz/page.tsx"), false);
});

test("parseParamsSala: sólo uuid, y se normaliza a minúsculas", () => {
  assert.deepEqual(parseParamsSala(new URLSearchParams(`id=${UUID}`)), { id: UUID });
  assert.deepEqual(parseParamsSala(new URLSearchParams(`id=${UUID.toUpperCase()}`)), { id: UUID });
  for (const malo of ["", "id=", "id=123", "id=../../etc", `id=${UUID}x`, "otro=1"]) {
    assert.equal(parseParamsSala(new URLSearchParams(malo)), null, malo);
  }
});

test("la ruta /s existe, es estática y lleva noindex, como /t y /p", () => {
  const pagina = codigo("app/s/page.tsx");
  assert.doesNotMatch(pagina, /"use client"/, "la metadata exige que sea de servidor");
  assert.match(pagina, /robots: \{ index: false, follow: false \}/);
  assert.match(leer("components/nativo/SalaDesdeQuery.tsx"), /<Suspense/, "useSearchParams lo exige al prerenderizar");
});

// ── El enlace de invitación ────────────────────────────────────────────────

test("🔴 el enlace que se reparte es SIEMPRE el público, nunca location.origin", () => {
  assert.equal(urlDeSala(UUID), `${SITIO_PUBLICO}/sala/${UUID}`);
  assert.equal(SITIO_PUBLICO, "https://app.yump.ar");
  const lobby = codigo("components/sala/Lobby.tsx");
  assert.match(lobby, /const enlace = enlaceDeInvitacion\(roomId, organizador\)/);
  // Adentro del contenedor `location.origin` es `https://localhost`: el
  // organizador copiaba un enlace que no le servía a nadie, ni a él.
  assert.doesNotMatch(lobby, /location\.origin/, "volvió el origen del navegador");
});

// ── El App Link ────────────────────────────────────────────────────────────

test("rutaDeEnlace traduce el enlace público a la ruta interna del contenedor", () => {
  assert.equal(HOST_PUBLICO, "app.yump.ar");
  assert.equal(rutaDeEnlace(`https://app.yump.ar/sala/${UUID}`), `/s/?id=${UUID}`);
  assert.equal(rutaDeEnlace(`https://app.yump.ar/sala/${UUID.toUpperCase()}`), `/s/?id=${UUID}`);
  // WhatsApp y los clientes de correo agregan parámetros: sólo se lee el path.
  assert.equal(rutaDeEnlace(`https://app.yump.ar/sala/${UUID}?utm_source=whatsapp`), `/s/?id=${UUID}`);
  assert.equal(rutaDeEnlace(`https://app.yump.ar/sala/${UUID}#x`), `/s/?id=${UUID}`);
  // El enlace de invitación trae el nombre del organizador SÓLO para la vista
  // previa: la traducción usa el path y la query no viaja a la ruta interna.
  assert.equal(rutaDeEnlace(`https://app.yump.ar/sala/${UUID}?organizador=Juan%20P%C3%A9rez`), `/s/?id=${UUID}`);
  assert.equal(rutaDeEnlace(`https://app.yump.ar/sala/${UUID}/`), `/s/?id=${UUID}`);
});

test("rutaDeEnlace: las FICHAS compartidas abren /t/ con tipo e id (App Link de /titulo/, 28/09)", () => {
  assert.equal(rutaDeEnlace("https://app.yump.ar/titulo/movie/438631"), "/t/?tipo=movie&id=438631");
  assert.equal(rutaDeEnlace("https://app.yump.ar/titulo/tv/1399"), "/t/?tipo=tv&id=1399");
  assert.equal(rutaDeEnlace("https://app.yump.ar/titulo/movie/278/"), "/t/?tipo=movie&id=278");
  assert.equal(rutaDeEnlace("https://app.yump.ar/titulo/movie/278?utm_source=whatsapp#x"), "/t/?tipo=movie&id=278", "la query no pasa");
});

test("🔴 es lista blanca: un intent puede traer cualquier cosa", () => {
  const rechazados = [
    `http://app.yump.ar/sala/${UUID}`,                 // sin TLS
    `https://app.yump.ar.evil.com/sala/${UUID}`,       // host que lo contiene
    `https://evil.com/sala/${UUID}`,
    `https://sub.app.yump.ar/sala/${UUID}`,            // subdominio
    "https://app.yump.ar/sala/",                       // sin id
    "https://app.yump.ar/sala/no-es-uuid",
    `https://app.yump.ar/sala/${UUID}/extra`,          // segmento de más
    "https://app.yump.ar/persona/488",                 // otra sección
    "https://app.yump.ar/",                            // la raíz no se captura
    "https://app.yump.ar/titulo/person/278",           // tipo fuera de la lista
    "https://app.yump.ar/titulo/MOVIE/278",            // el tipo es exacto
    "https://app.yump.ar/titulo/movie/",               // sin id
    "https://app.yump.ar/titulo/movie/abc",
    "https://app.yump.ar/titulo/movie/-1",
    "https://app.yump.ar/titulo/movie/0",
    "https://app.yump.ar/titulo/movie/0278",           // ceros a la izquierda
    "https://app.yump.ar/titulo/movie/12345678901",    // más de 10 dígitos
    "https://app.yump.ar/titulo/movie/%32%37%38",      // codificado
    "https://app.yump.ar/titulo/movie/278/extra",      // segmento de más
    "https://app.yump.ar/titulo/movie",
    `https://app.yump.ar//sala//${UUID}`,              // barras dobles
    `https://user:pass@app.yump.ar/sala/${UUID}`,      // credenciales
    `https://app.yump.ar:8443/sala/${UUID}`,           // puerto
    "http://app.yump.ar/titulo/movie/278",             // sin TLS
    "https://app.yump.ar.evil.com/titulo/movie/278",
    "yump://titulo/movie/278",                         // esquema privado
    "intent://app.yump.ar/titulo/movie/278#Intent;scheme=https;end",
    `javascript:alert(1)`,
    "no es una url",
    "",
  ];
  for (const u of rechazados) assert.equal(rutaDeEnlace(u), null, u);
});

test("el contenedor atiende los DOS casos: app cerrada y en segundo plano", () => {
  const src = codigo("components/nativo/EnlacesEntrantes.tsx");
  // Con la app cerrada el intent llega en el arranque y `appUrlOpen` no se
  // dispara nunca: el listener se registra después. Atender uno solo deja la
  // mitad de los casos sin abrir la sala.
  // La lógica está en `atenderEnlaces` (probada abajo con un plugin simulado);
  // el componente sólo la cablea con el plugin real y `replace`.
  // Antes de navegar marca la sesión como «entró por un enlace» (la presentación de Yump Play no sale).
  assert.match(src, /atenderEnlaces\(App, \(ruta\) => \{ marcarEntradaExterna\(\); router\.replace\(ruta\); \}\)/, "con push, Atrás volvería a una pantalla que nadie pidió");
  assert.doesNotMatch(src, /router\.push/);
  assert.match(src, /if \(!ES_NATIVO\) return;/, "el plugin no debe entrar al bundle web");
  assert.match(leer("app/layout.tsx"), /<EnlacesEntrantes \/>/, "no está montado");
  assert.ok(src.includes('from "@/lib/enlaces-app"'), "traduce con la lista blanca");
  // Los nombres viejos no quedaron vivos.
  assert.ok(!existsSync(join(process.cwd(), "components/nativo/EnlacesDeSala.tsx")));
  assert.ok(!existsSync(join(process.cwd(), "lib/sala/enlace-nativo.ts")));
});

test("los intent-filters están ACOTADOS a salas, fichas y torneos, y piden verificación", () => {
  const manifest = leer("android/app/src/main/AndroidManifest.xml");
  assert.match(manifest, /<intent-filter android:autoVerify="true">/);
  assert.match(manifest, /android:scheme="https"/);
  assert.match(manifest, /android:host="app\.yump\.ar"/);
  // Con pathPrefix el resto del sitio sigue abriendo en el navegador. Verificar
  // el dominio entero le sacaría a Chrome toda la navegación de app.yump.ar.
  assert.match(manifest, /android:pathPrefix="\/sala\/"/);
  // Exactamente cuatro prefijos: ni la raíz, ni "/titulo/" a secas, ni otra sección.
  // `/torneo/` es la invitación a un torneo (etapa 3): cambio nativo, viaja en el próximo AAB.
  const prefijos = [...manifest.matchAll(/android:pathPrefix="([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(prefijos, ["/sala/", "/titulo/movie/", "/titulo/tv/", "/torneo/"]);
  assert.equal((manifest.match(/<intent-filter android:autoVerify="true">/g) ?? []).length, 3);
  assert.ok(!manifest.includes('android:scheme="yump"'), "sin esquema privado");
  // Los filtros verificados usan sólo https y el host canónico.
  const hosts = [...manifest.matchAll(/android:host="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(hosts.length === 4 && hosts.every((h) => h === "app.yump.ar"), hosts.join(","));
  assert.doesNotMatch(manifest, /android:pathPattern/, "no hace falta y es más fácil de equivocar");
  // singleTask evita que el enlace abra una instancia nueva encima de la viva.
  assert.match(manifest, /android:launchMode="singleTask"/);
});

test("el identificador del paquete es el mismo en las tres declaraciones", () => {
  const ID = "ar.yump.app";
  assert.match(leer("capacitor.config.ts"), new RegExp(`appId: '${ID}'`));
  assert.match(leer("android/app/build.gradle"), new RegExp(`applicationId "${ID}"`));
  assert.match(leer("android/app/build.gradle"), new RegExp(`namespace = "${ID}"`));
  // El mismo id es el de la ficha de Play a la que apunta la invitación.
  assert.match(leer("lib/sala/invitacion-instalar.ts"), new RegExp(`details\\?id=${ID.replace(/\./g, "\\.")}`));
});

test("la entrada a Yumpeá ya NO se oculta en Android", () => {
  const entrada = codigo("lib/sala/entrada.ts");
  assert.doesNotMatch(entrada, /ES_NATIVO/, "la entrada ya no depende del contenedor");
  assert.match(entrada, /process\.env\.NEXT_PUBLIC_SALAS_ACTIVAS !== "0"/, "el kill switch sigue");
});

test("assetlinks.json: las TRES huellas son las de FIRMA DE APLICACIÓN, no la de subida", () => {
  // 🔴 EL ERROR CLÁSICO ES PONER LA DE SUBIDA. Están una debajo de la otra en la
  // misma pantalla de Play Console, y con la de subida la verificación falla en
  // silencio: Android descarga el archivo, no encuentra la huella de la firma
  // con la que Play re-firmó el paquete, y marca el dominio como no verificado.
  //
  // Son TRES porque Play publica la clásica actual, la poscuántica y la clásica
  // anterior; el array admite varias y las tres tienen que estar.
  const HUELLA = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
  // La de SUBIDA, la que NO va acá. Es pública (es una huella, no una clave) y
  // está escrita para que el test pueda rechazarla si alguien la pega por error.
  const SUBIDA = "2D:18:A7:C1:F4:FC:AB:D4:09:79:B3:CB:EA:66:1F:E5:41:D4:92:89:7D:47:B2:C6:7E:CF:AB:9F:93:03:95:AE";
  const FIRMA_APP = [
    "BC:C3:01:3B:1C:D4:21:70:95:6D:3C:E1:4D:77:33:24:A4:65:84:57:56:FA:28:1D:C4:6E:99:8E:77:05:62:C5",
    "7C:F1:AA:27:40:DD:7A:03:17:4C:6D:F8:9D:22:06:82:56:94:E9:1F:31:0C:79:EE:66:F4:3C:08:57:95:ED:83",
    "69:DB:5C:85:93:AF:C0:CC:06:95:A2:62:C2:F2:23:DC:D8:0C:06:B3:DE:3C:20:CA:91:D2:99:4D:CC:AC:F2:9B",
  ];

  const ruta = join(process.cwd(), "public/.well-known/assetlinks.json");
  assert.ok(existsSync(ruta), "falta public/.well-known/assetlinks.json");
  const j = JSON.parse(readFileSync(ruta, "utf8"));
  assert.ok(Array.isArray(j) && j.length === 1);
  assert.deepEqual(j[0].relation, ["delegate_permission/common.handle_all_urls"]);
  const t = j[0].target;
  assert.equal(t.namespace, "android_app");
  assert.equal(t.package_name, "ar.yump.app");
  assert.deepEqual(t.sha256_cert_fingerprints, FIRMA_APP, "las huellas no son las tres de firma de aplicación");
  assert.ok(!t.sha256_cert_fingerprints.includes(SUBIDA), "🔴 entró la huella de SUBIDA");
  for (const h of t.sha256_cert_fingerprints) {
    assert.match(h, HUELLA, `huella con forma inválida: ${h}`);
    assert.doesNotMatch(h, /AQUI_VA|PLACEHOLDER|XX:XX/i);
  }
});

test("🔴 el kill switch de la WEB no viaja al paquete: NEXT_PUBLIC_SALAS_ACTIVAS no está en la allowlist", () => {
  // Es la propiedad que permite deployar la web con la entrada OCULTA
  // (`NEXT_PUBLIC_SALAS_ACTIVAS=0` en Vercel) mientras la app de la prueba
  // cerrada SÍ la muestra: `entornoDelBuild` arma el entorno desde cero, sin
  // heredar `process.env`, y sólo pasa lo que está en las dos allowlists. La
  // variable llega `undefined` al bundle nativo, y `undefined !== "0"`.
  assert.deepEqual(APP_DESDE_ENV, [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_SITE_URL",
  ]);
  // NEXT_PUBLIC_YUMP_PLAY_PRESENTACION la pone el SCRIPT y sólo con --presentacion-prueba (APK de
  // prueba); nunca se lee del entorno (ver lib/juegos/presentacion.test.ts).
  assert.deepEqual(APP_DEL_SCRIPT, [
    "CAPACITOR", "NEXT_PUBLIC_YUMP_NATIVO", "NEXT_PUBLIC_YUMP_API_BASE", "NEXT_PUBLIC_YUMP_PLAY_PRESENTACION",
  ]);
  for (const v of ["NEXT_PUBLIC_SALAS_ACTIVAS", "NEXT_PUBLIC_YUMP_PLAY_PUBLICA", "SALAS_ACTIVAS"]) {
    assert.ok(!APP_DESDE_ENV.includes(v) && !APP_DEL_SCRIPT.includes(v), v);
  }
  // Y el entorno se construye de cero: si heredara process.env, la variable de
  // la máquina que compila se colaría en el artefacto de Play.
  const script = readFileSync(join(process.cwd(), "scripts/build-capacitor.mjs"), "utf8");
  assert.match(script, /NO se hereda `process\.env`/);
});

test("el guard de la release sigue exigiendo la base de Producción exacta", () => {
  // Apuntar el AAB a otro servidor "para probar" es justo el error que este
  // guard existe para impedir: una Preview responde 302 al SSO de Vercel y la
  // app lo muestra como "sin conexión", recién en el teléfono de un tester.
  assert.equal(motivoParaNoConstruirRelease("https://app.yump.ar", true), null);
  for (const base of ["https://app.yump.ar/", "https://yump.ar", "https://x.vercel.app", "http://app.yump.ar"]) {
    assert.match(String(motivoParaNoConstruirRelease(base, true)), /sólo puede apuntar a https:\/\/app\.yump\.ar/);
  }
  // Sin --release se puede usar cualquier base: eso no cambió.
  assert.equal(motivoParaNoConstruirRelease("https://ejemplo.invalid", false), null);
});

test("la release exige un paquete web con las rutas de Yumpeá (un `sync` olvidado no pasa)", () => {
  // Gradle empaqueta lo que haya en assets/public. Sin este guard, reconstruir
  // la cáscara y olvidarse de sincronizar produce un AAB que compila, se firma,
  // se sube, y actualiza al tester a una versión SIN Yumpeá. Los otros dos
  // guards no lo atrapan: la base de API es correcta y la firma también.
  const gradle = readFileSync(join(process.cwd(), "android/app/build.gradle"), "utf8");
  assert.match(gradle, /tasks\.register\("verificarPaqueteConSalas"\)/);
  assert.match(gradle, /"s\/index\.html", "sala\/nueva\/index\.html"/);
  assert.match(gradle, /dependsOn\("verificarFirmaDeCarga", "verificarBaseDeApi", "verificarPaqueteConSalas"\)/);
  // Y la firma sigue sin caer a la de depuración.
  assert.match(gradle, /NO se firma con la clave de depuracion/);
});

test("🔴 el keystore y sus contraseñas no pueden entrar a Git", () => {
  const ig = readFileSync(join(process.cwd(), "android/.gitignore"), "utf8");
  for (const patron of ["keystore.properties", "*.jks", "*.keystore"]) {
    assert.ok(ig.split("\n").some((l) => l.trim() === patron), `falta en .gitignore: ${patron}`);
  }
  // La PLANTILLA sí se versiona, y tiene que estar vacía.
  const ej = readFileSync(join(process.cwd(), "android/keystore.properties.example"), "utf8");
  for (const clave of ["storeFile", "storePassword", "keyAlias", "keyPassword"]) {
    assert.match(ej, new RegExp(`^${clave}=\s*$`, "m"), `${clave} tiene que estar vacío en la plantilla`);
  }
  // El `keystore.properties` real puede existir o no según la máquina: en la del
  // dueño existe y está ignorado por la regla de arriba. Lo que sí se comprueba
  // es que la plantilla no se haya llenado por error.
  assert.doesNotMatch(ej, /^(storePassword|keyPassword)=.+$/m, "la plantilla tiene una contraseña escrita");
});

// ── Los dos caminos, con un plugin simulado ────────────────────────────────
import { atenderEnlaces, type PluginApp } from "../enlaces-app.ts";

function pluginSimulado(lanzamiento: string | undefined) {
  let oyente: ((e: { url: string }) => void) | null = null;
  let quitados = 0;
  const app: PluginApp = {
    getLaunchUrl: async () => (lanzamiento === undefined ? undefined : { url: lanzamiento }),
    addListener: async (_e, fn) => { oyente = fn; return { remove: () => { quitados++; oyente = null; } }; },
  };
  return { app, emitir: (url: string) => oyente?.({ url }), quitados: () => quitados, hayOyente: () => oyente !== null };
}
const esperar = () => new Promise((r) => setImmediate(r));

test("app CERRADA: el enlace de lanzamiento abre la ficha o la sala (getLaunchUrl)", async () => {
  for (const [url, ruta] of [
    ["https://app.yump.ar/titulo/movie/438631", "/t/?tipo=movie&id=438631"],
    [`https://app.yump.ar/sala/${UUID}?organizador=Juan`, `/s/?id=${UUID}`],
  ] as const) {
    const p = pluginSimulado(url);
    const rutas: string[] = [];
    atenderEnlaces(p.app, (r) => rutas.push(r));
    await esperar();
    assert.deepEqual(rutas, [ruta], url);
  }
});

test("app en SEGUNDO PLANO: el evento appUrlOpen navega; sin lanzamiento no se navega al abrir", async () => {
  const p = pluginSimulado(undefined);
  const rutas: string[] = [];
  atenderEnlaces(p.app, (r) => rutas.push(r));
  await esperar();
  assert.deepEqual(rutas, [], "arrancar sin enlace no navega");
  assert.ok(p.hayOyente(), "queda escuchando");
  p.emitir("https://app.yump.ar/titulo/tv/1399");
  p.emitir(`https://app.yump.ar/sala/${UUID}`);
  assert.deepEqual(rutas, ["/t/?tipo=tv&id=1399", `/s/?id=${UUID}`]);
});

test("un enlace hostil o malformado no navega, ni al arrancar ni como evento", async () => {
  const p = pluginSimulado("https://app.yump.ar.evil.com/titulo/movie/1");
  const rutas: string[] = [];
  atenderEnlaces(p.app, (r) => rutas.push(r));
  await esperar();
  for (const u of ["javascript:alert(1)", "https://app.yump.ar/titulo/movie/0278", "yump://titulo/movie/1", ""]) p.emitir(u);
  assert.deepEqual(rutas, []);
});

test("desmontar quita el listener, aunque todavía no se hubiera registrado", async () => {
  const a = pluginSimulado(undefined);
  const quitarA = atenderEnlaces(a.app, () => {});
  await esperar();
  quitarA();
  assert.equal(a.quitados(), 1);
  const b = pluginSimulado(undefined);
  const quitarB = atenderEnlaces(b.app, () => {});
  quitarB();                // antes de que termine el registro
  await esperar();
  assert.equal(b.quitados(), 1, "se quita al registrarse");
  assert.equal(b.hayOyente(), false);
});

test("sin plugin (falla el import o el plugin), no navega ni rompe", async () => {
  const roto: PluginApp = {
    getLaunchUrl: async () => { throw new Error("sin plugin"); },
    addListener: async () => { throw new Error("sin plugin"); },
  };
  const rutas: string[] = [];
  atenderEnlaces(roto, (r) => rutas.push(r));
  await esperar();
  assert.deepEqual(rutas, []);
});
