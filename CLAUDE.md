# StreamingCentral — contexto del proyecto

## Continuidad obligatoria entre sesiones e IAs

**Antes de trabajar, leer `AGENTS.md`, este archivo y `docs/ESTADO.md`.**
Consultar además `docs/ISSUES.md` y la documentación del área afectada.
Para auditorías de mediciones, leer `docs/MANTENIMIENTO.md` §8.b y §8.b.2.
Estas instrucciones valen para cualquier IA que trabaje en el repositorio.

- **Estado actual:** se mantiene únicamente en `docs/ESTADO.md`. Los planes,
  auditorías y traspasos fechados son antecedentes; no prueban el estado actual.
- **Arquitectura y motivos:** este archivo; procedimientos y evidencia detallada
  en el documento específico, enlazado desde acá o desde el estado.
- **Al cerrar cada sesión con avances, decisiones o información del dueño:**
  actualizar el estado y los documentos afectados antes de dar el trabajo por
  terminado. Registrar qué se hizo, por qué, cómo se verificó, qué no se probó,
  qué quedó pendiente y el siguiente paso. También los cambios manuales en paneles.
- **Distinguir evidencia:** comprobado en código/Git, comprobado en panel o
  dispositivo, informado por el dueño, heredado de un traspaso, y pendiente de
  verificar. Una referencia local `origin/main` no prueba un deploy ni un fetch
  reciente; código mergeado no prueba una migración aplicada.
- Corregir o marcar como histórico cualquier estado anterior que quede
  contradicho. No agregar otro resumen vigente que compita con `ESTADO.md`.
- No guardar claves, contraseñas, tokens, keystores ni listas de correos de
  testers en la documentación. Referenciar el procedimiento de resguardo.
- Codex mantiene el rol de auditoría indicado en `AGENTS.md`: esta continuidad
  documental no autoriza cambios de código. El dueño pidió expresamente mantener
  el registro completo el 2026-09-09. No modificar `AGENTS.md` para duplicar reglas.

### Implementación nativa y medición

Android usa un bundle local de Capacitor y las API remotas. El diseño histórico
está en `docs/CAPACITOR.md`; el procedimiento de implementación y release en
`docs/superpowers/plans/2026-09-05-etapa3-android-publicable.md`. El estado de
publicación y pruebas se consulta en `docs/ESTADO.md`.

### Versionado de la app Android

Convención del dueño (5/10/2026), en `android/app/build.gradle` y fijada por
`lib/release-android.test.ts`:

- **`versionCode`**: el entero interno de Google Play. Sube en **cada** AAB
  que se suba a **cualquier** canal y nunca se repite ni baja. Antes de un AAB
  definitivo, el dueño confirma en Play Console el mayor subido y el nuevo es
  estrictamente mayor. No se toca en builds descartables.
- **`versionName`**: `MAJOR.MINOR.PATCH`, lo que ve el usuario en Play.
  - **MAJOR** (`2.0.0`): relanzamiento, rediseño o transformación muy grande.
  - **MINOR** (`1.2.0`): nueva funcionalidad visible para el usuario.
  - **PATCH** (`1.2.1`): correcciones, textos o ajustes sin funcionalidad nueva.

Historial: `1 (1.0.0)` y `2 (1.0.0)` (Yumpeá), `3 (1.1.0)` (filmografía v2),
`4 (1.2.0)` (acordeón de reseñas y filtro de Mi lista), `5 (1.3.0)` (reseñas
de usuarios, compartir invitaciones, géneros y Meta desactivable), `6 (1.4.0)` (Yump Play,
«¿Sabías que?», «Su música», el buscador y rendimiento; AAB generado el 07/12/2026 y reemplazado esa noche con el aviso del ranking público). Qué está subido y en
qué canal lo dice `docs/ESTADO.md`.

`app/layout.tsx` monta Vercel Analytics y Speed Insights sólo cuando
`!ES_NATIVO`: miden web/PWA, no el contenedor Android. Allí intentaban cargar
scripts desde `https://localhost/_vercel/...` y fallaban; se desactivaron tras
probarlo en teléfono (ver explicación junto al guard). Las solicitudes Android
a las API remotas sí llegan al servidor: sus logs no equivalen a usuarios,
sesiones ni recorridos medidos. Incorporar analíticas nativas exige una decisión
de implementación y revisar las declaraciones de privacidad correspondientes.

**SDK de Meta (decisión del dueño, 21/10/2026; desactivable desde el 30/10).** Sólo
`facebook-core` 18.3.0 en `android/app/build.gradle`. Registra solo la
instalación y las aperturas para atribuir las campañas de Facebook/Instagram.
No hay eventos propios ni ningún otro módulo del SDK. AD_ID se conserva y los
permisos de Privacy Sandbox se quitan. **Medición ACTIVADA POR DEFECTO y
desactivable** en Sobre Yump ("Medición de campañas con Meta", sólo en la app
Android, también sin cuenta). 🔴 **El SDK NO arranca solo:** el manifest quita
su `FacebookInitProvider` (inicializaba y consultaba a Meta antes de poder leer
la elección) y `YumpApp` lo inicializa sólo si la medición está activa. La
elección es POR DISPOSITIVO (SharedPreferences), no por cuenta; el único
archivo que toca el SDK es `MedicionMeta.java`. `lib/meta-sdk.test.ts` y
`lib/medicion-meta.test.ts` lo fijan. **Antes de publicar una versión con el
SDK:** `yump.ar/privacidad` tiene que nombrar a Meta y la desactivación, y en
Play Console hay que declarar el ID de publicidad como "Sí" y actualizar Data
Safety (`docs/PLAY-STORE.md` §2.h).

Agregador de streaming para Argentina. Resuelve "no sé qué ver": agrega catálogo
de las plataformas del usuario (Netflix, Disney+, Max, etc.), sin cine ni TV
abierta.

**El diferencial hoy son la ruleta y los votos de la comunidad, NO las reseñas
editoriales.** El módulo de reseñas propias (dashboard `/admin`, tabla
`editorial_reviews`, badge en la tarjeta y sección en la ficha) estuvo en
standby por decisión del dueño —si algún día negocia con una plataforma, un
puntaje bajo firmado por Yump sobre una película de esa plataforma se vuelve
una variable de la negociación— y **el dueño lo usó por primera vez el 3/10/2026**:
publicó una reseña desde `/admin` y se vio bien. Cargar o no reseñas, y con
nota o sin ella, es decisión suya: **no proponer cargar reseñas**. La firma es
"Reseña Yump" en la ficha y "★ Yump" en el badge de la tarjeta (corto a
propósito: ver `lib/resena-marca.test.ts`). En la ficha las reseñas van en la sección
**"RESEÑAS · n"** (`components/ResenasAcordeon.tsx`): acordeón SIEMPRE cerrado
por spoilers y, abierto, ventana con scroll propio. La lista sale de
`lib/resenas.ts` (la de Yump siempre primera), pensada para sumar las reseñas
de usuarios cuando se construyan. Publicar o borrar se ve al
instante en la ficha (`/api/title` es dinámica), en ≤ 5 min en los listados
(`TTL.editorial`) y hasta `TTL.home` (6 h) en los rieles del Home, que guardan
el badge dentro del Home armado.

Si algún día se retoma, el camino ya está probado y es el de la ruleta: **voz
editorial sin puntaje**. Cada título del pool trae un "por qué esta" y un "pero"
honesto, sin nota numérica — describe para quién es cada cosa en vez de
ordenarla, y es mucho menos objetable en una negociación que un 4/10.

Dueño del proyecto: desarrollador freelance WordPress/PHP, experimentado, pero
este es su primer proyecto en Next.js/React. Prefiere respuestas técnicas
directas, sin relleno, con las limitaciones reales marcadas antes de codear
(no después, como excusa).

## Stack y por qué

- **Next.js 14 App Router + TypeScript + Tailwind.** SSR/API routes en un solo
  proyecto, deploy directo a Vercel.
- **TMDB** — fuente del catálogo: metadata, providers por región,
  búsqueda, recomendaciones, personas. Bearer token v4 (`TMDB_READ_TOKEN`),
  **no** el `api_key` v3.
- **OMDB se sacó** (IMDb + Metacritic). Sus términos permiten uso personal y
  prohíben construir algo con esos datos *"whether or not for profit"*, y la app
  se publica abierta. No hay reemplazo gratis: Metacritic no tiene API pública y
  Rotten Tomatoes y Letterboxd tampoco. **No volver a agregarlo** sin una
  licencia. Los puntajes de la ficha son ahora el propio (`ScScore`), el de TMDB
  y el editorial.
- **Upstash Redis** — cache de providers/covers. Opcional: sin
  credenciales, `lib/cache.ts` cae a cache en memoria (se pierde en cada cold
  start de serverless, pero no rompe nada).
- **Supabase** — Postgres + Auth, con RLS. Empezó sólo para reseñas
  editoriales y el login de `/admin`; hoy guarda además perfiles y cuentas
  públicas, votos, Mi lista / Ya la vi (`user_items`), historial
  (`view_history`), el Top manual, la agenda de estrenos, la ruleta y las
  salas de Yumpeá (ver `docs/ESTADO.md`).

## Decisiones de arquitectura que importan

- **TMDB es la fuente del catálogo, no se replica.** Supabase guarda lo
  propio de Yump (reseñas editoriales, datos de usuario, Top, agenda, ruleta,
  salas), nunca una copia del catálogo. La ficha se arma en cada request combinando
  TMDB + Supabase, cacheado en Redis (`lib/enrich.ts` → `detail()`).
- **Región fija `AR`.** `watch_region=AR`, `with_watch_monetization_types=flatrate`.
  Todo lo que no tenga oferta de streaming plano en AR simplemente no aparece
  (es la definición de "solo streaming" de esta app, no un filtro extra).
- **"Mis plataformas" vive en `localStorage`**, sin cuentas de usuario en la
  parte pública (`components/PlatformsContext.tsx`, key `sc:platforms`). Todo
  fetch a `/api/*` lleva `?providers=n,d,m` y el server filtra con eso.
- **Géneros TMDB difieren entre movie y tv.** TV no tiene género Terror; se
  resuelve con keyword `9799`. El mapeo vive en `lib/categories.ts`.
- **"Modo indeciso" (Home) es determinístico por día**, no random en cada
  render: `lib/cache.ts` → `dailySeed()` + `pickDaily()` (mulberry32 +
  Fisher-Yates con seed de la fecha). "Mostrame otras" es un offset sobre el
  mismo pool, no un fetch nuevo random.
  **`dailySeed()` usa la fecha de `America/Argentina/Buenos_Aires`, no UTC**: el
  "día" de esta app es el día argentino. Con UTC, todo lo que rota por día
  cambiaba a las 21:00 locales, en pleno horario de uso. Son **seis llamadas en
  cinco features** las que dependen de esa semilla — la clave de cache del Home,
  la mezcla de los rieles de género, el pool del recomendador, el intercalado
  documentales/ficción, el orden de los chips curados y la tanda de la ruleta —
  así que tocarla las mueve a todas juntas, que es lo que se quiere.
  Quedan otras fechas calculadas en UTC — ver **issue #4** en `docs/ISSUES.md`.
- **Los votos de usuario ESTÁN construidos** (`votes`, `LikeButton`, rieles
  "Lo más votados" y "No gustaron"; ver "Pendiente / en standby"). **Las
  reseñas de usuario NO** (`user_reviews` existe en el schema, sin
  interfaz): el dueño anunció que se van a construir y la sección "RESEÑAS"
  de la ficha ya está preparada para recibirlas (`lib/resenas.ts`).
- **El Home se arma en un solo lugar (`lib/home.ts`, "Home Composer").** Pipeline
  `TMDB → audiencia → compose → dedup → [rotación] → [personalización] → JSON`.
  Un título aparece **una sola vez** en todo el Home: la prioridad es el orden
  visual, y lo que toma un riel se lo quita a los de abajo (clave `type:id`,
  nunca el nombre). **Excepciones que no participan:** "Próximamente" y
  "Desempatá" (no reservan ni se filtran), y el hero solo reserva su estado base
  — los chips y "Mostrame otras" no rearman el Home. `rotate()` y `personalize()`
  están cableados como identidad: son los puntos de extensión, no implementados.
  **El payload compuesto se cachea entero** (`homePayload()`, clave
  `home:<huella de idioma>:v6:<semilla>:<plataformas ordenadas>:<tipos>` (`VERSION_HOME` en `lib/claves.ts`), TTL 6 h — el número lo
  manda la cuota de Upstash, ver el comentario de `TTL.home`). La versión de la
  clave se sube cuando cambia el **contenido** del payload, no su forma: si no,
  lo ya cacheado se sigue sirviendo hasta que expire el TTL y el cambio "no se
  ve" después de deployar (`v2` = ventana de votos de 7 a 90 días; `v3` = el
  riel "Hacete cargo" pasó a llamarse "No gustaron"; `v4` = entró el riel
  "Miniseries para ansiosos"; `v5` = ese riel sumó su "Ver todas"; `v6` = "Últimos
  lanzamientos" sumó el toggle Películas/Series, que entra en el `t` de la clave).
  **Los títulos de los
  rieles viajan adentro del payload**, así que hasta cambiar un texto de la
  interfaz obliga a subir la versión. Los `cached()`
  de `enrich.ts` ya evitaban los ~300 pedidos a TMDB, pero no el costo de
  rearmar: cada request seguía haciendo cientos de round-trips a Upstash. Medido
  en producción, ese piso eran ~2.9 s con todo cacheado y ~5.2 s en frío; con el
  payload guardado, la segunda visita es un solo GET. **Un payload `degradado` no
  se guarda** (`cachedIf` en `lib/cache.ts`): si no, una caída pasajera de TMDB
  queda congelada para todos. La clave ordena las plataformas: "n,d,m" y "m,d,n"
  son el mismo Home. **Ojo con la clave: incluye el `t` de los toggles
  Películas/Series de cada riel**, así que cambiar un toggle no es un refetch
  barato — es una clave nueva y un rearmado completo. Es inherente al diseño (el
  toggle reconstruye el Home entero), pero es el segundo consumidor de cuota
  después de la expiración del TTL.
  `HOME_GENRES` y `defaultTypeFor` viven en `components/data.ts` (client-safe),
  no en `lib/home.ts`: importarlos desde el cliente arrastraba el cliente de
  Upstash Redis (70 KB) al bundle del navegador. Los carruseles de audiencia
  ("Para toda la familia", "Animación para adultos") usan su propio tope
  `AUDIENCE_CARDS` (40 tarjetas), no `VISIBLE_CARDS`. "Lo más votados" y
  "No gustaron" no se rellenan tras el dedup — su tope lo pone la cantidad de
  votos en la base, no el algoritmo de relleno.
- **Último bueno primero (Etapa 3.b, `lib/home-fondo.ts` + `servirConTurno`).**
  Cuando el que toma el turno del Home encuentra un **último bueno** (UB) de
  la misma combinación, lo responde en el acto y la fresca se compone en
  fondo, sostenida por `waitUntil` de `@vercel/functions`
  (la API pública de Vercel para Next anterior a 15.1; el símbolo interno
  `@vercel/request-context` no se usa, y un test lo prohíbe). Sin UB, el
  camino es el de siempre: el líder compone en línea. **El fondo arranca
  detrás de una FRONTERA** (`lib/fondo-frontera.ts`; la ruta exporta
  `conFrontera(conCors(manejar, "GET"))`): la compuerta se abre recién
  después de ceder al event loop con `setImmediate`, porque la cola de
  microtasks se vacía entera antes de esa fase y ahí ya corrieron todos los
  `await` entre el handler y su llamador. Lo que eso PRUEBA (test con el
  llamador real) es que la promesa del handler fue **entregada al llamador**
  antes de que la composición empiece; abrir la compuerta en el `finally`
  o esperar un microtask NO alcanza (medido: se invierte con una sola capa
  async, y `conCors` ya es una). Que los **bytes** ya salieron sólo lo
  observa un Preview (medido: 425 ms de cuerpo con 3 s síncronos de fondo
  por delante; 3,3 s con un microtask). Sin frontera declarada no hay fondo.
  El registro es **perezoso**: `programarEnFondo(iniciar)` comprueba el kill switch y la
  disponibilidad (`VERCEL=1`; `YUMP_BANCO_FONDO=1` en el banco) antes de
  iniciar nada; si no hay fondo o el registro lanza, se compone en línea, una
  sola vez. El fondo corre con **sus propios contextos** (métricas, idioma,
  ejes, señal) y termina en una línea **`[home-fondo]`** con la misma clave y
  propietario que la `[home]` de la solicitud, que queda congelada al
  responder. Si Vercel mata el proceso (a `maxDuration` desde el inicio de la
  solicitud) no hay línea: el turno vence solo y el siguiente pedido lo
  retoma. Kill switch **`HOME_UB_PRIMERO=0`**: vuelve al camino de siempre sin
  tocar código, pero **cambiar una variable en Vercel se aplica recién en el
  siguiente deployment**.
- **Pausa compartida ante 429 (Etapa 3.c.1, `lib/tmdb-pausa.ts` +
  `lib/pausa-lua.ts`; MERGEADA Y DESPLEGADA el 2026-09-19, merge `367b765`
  — ver `docs/ESTADO.md`; 🔴 el camino de la pausa NO se observó en
  Producción: ningún 429 real; la evidencia es la del banco y los tests).
  Kill switch `TMDB_PAUSA_429=0`, NO activado: cambiarlo exige autorización
  del dueño y redeploy. Limitación heredada: con Redis caído + TMDB pausado +
  sin UB un pedido puede tardar 58-75 s y terminar en 503 o en el corte de
  Vercel, sin contenido mutilado.**
  Hoy un 429 de TMDB no frena nada: medido, un proceso emite 750-778
  llamadas más en 3,4-4,4 s después del primero. Con la pausa, DOS niveles
  que no tocan qué pide el Home ni en qué orden. **Nivel 1, local:** el
  primer 429 fija `pausaLocalHasta` en memoria (su `Retry-After`, 5 s por
  defecto, tope 60 s); desde ahí las llamadas que esperan el semáforo de
  `lib/tmdb.ts` no salen (`ErrorTmdb` clase `rechazada`, métrica
  `rechazadas`), las en vuelo terminan solas. **Nivel 2, compartido:** el
  mismo 429 escribe `tmdb:pausa` en Redis con el script `PAUSAR`,
  idempotente por evento (`<uuid>:<contador>`: un reintento del SDK nunca
  alarga; un evento nuevo que termina más tarde sí), con marcador de 120 s y
  marca de agua por proceso; y un LECTOR relee `PTTL tmdb:pausa` a lo sumo
  una vez por segundo, una lectura en vuelo, con un cliente de Redis aparte
  (timeout 1 s, sin reintentos) y un fallo → 30 s sin leer. **La adquisición
  del turno del Home es el script `TOMAR`**: comprueba la pausa y hace el
  `SET NX` en una operación, así no existe instante entre "leer la pausa" y
  "adquirir". Qué ve el usuario (`lib/home-servir.ts`): con último bueno, el
  UB en el acto y sin reconstruir (`ultimo-bueno-pausa`); sin UB, UN solo
  sueño de lo que resta (tope 5 s) y UNA readquisición, y si la pausa sigue,
  **503 + `Retry-After`** (`lib/home-http.ts`: el mismo contrato que las
  fichas), nunca 50 s ni un 200 vacío. Una composición que la pausa cortó se
  **cancela** (LIBERAR), nunca se enfría ni se publica: un Home mutilado por
  un 429 no se guarda. Los plazos son ABSOLUTOS desde el inicio real de la
  ruta (`plazo` nace con la señal, antes de la lectura previa); el fondo
  vive hasta `min(inicioFondo + 50 s, inicioRuta + 55 s)`, después del plazo
  no se inicia TMDB, Supabase, RENOVAR, ENFRIAR ni PUBLICAR, y la única
  limpieza es UN `LIBERAR` estrictamente antes de `maxDuration`; si no puede,
  el turno vence por TTL (15 s desde la última renovación APLICADA en Redis —
  entre el envío y la respuesta, el cliente no sabe el restante exacto).
  `/api/health` expone `pausa` con SÓLO agregados (60 min): `pausas > 0`
  con `429 = 0` es imposible por construcción y delata un bug (rollback).
  Kill switch **`TMDB_PAUSA_429=0`**: apaga los dos niveles y `TOMAR` vuelve
  al `SET NX`; como toda variable de Vercel, en el deployment siguiente.
  ⚠️ **Con Redis caído** la pausa local rige igual (nunca se compone contra
  TMDB con ella vigente) y el pedido NO espera los reintentos del SDK: con la
  pausa local vigente, la lectura previa, la fresca y el UB se leen por el
  LECTOR ACOTADO (`leerAcotadasHome` en `lib/cache.ts`: el cliente
  `redisLector`, uno por proceso, `retries: 0` y señal de 1 s por petición)
  y no se toma el turno — medido: 503 en ≈ 3 s. 🔴 **El tope CANCELA la
  petición, no sólo ignora su resultado**: una carrera (`Promise.race`) sobre
  el cliente principal respondía en 3 s pero dejaba el MGET y sus 6
  reintentos corriendo 20-25 s después de responder (auditoría sobre
  `d322282`, informe §55). 🔴 **Y la READQUISICIÓN tras el sueño de una pausa
  corta es UNA operación lógica con plazo compartido, no una carrera**
  (auditoría sobre `1403ae4`, informe §56): `deps.tomarAcotado` corre el mismo
  TOMAR atómico (pausa + SET NX, misma `CFG_TURNO`) por el cliente acotado
  dentro de `conPlazoRedis(senal, …)` (`lib/plazo-redis.ts`: AsyncLocalStorage
  que la función `signal` del cliente lee al empezar CADA petición), así que
  TOMAR, el GET de reconciliación y el segundo intento comparten una señal de
  `T_ADQ_MAX` (2 s); vencida, el comando en vuelo se aborta, no sale ninguno
  más y el resultado es `indeterminado` → 503. **No hay liberación tardía**: si
  el TOMAR llegó a aplicarse sin poder reconciliarse, el turno queda tomado y
  vence por su TTL (`TURNO_MS`, 15 s) — hasta entonces los demás ven
  `ocupado`. Con `Promise.race` el TOMAR y sus 6 reintentos, los GET y hasta
  un LIBERAR seguían corriendo después del 503 (medido: TOMAR completado 13 s
  después de responder). Ojo con el SDK: con `signal` como FUNCIÓN una señal
  abortada hace que `request()` LANCE sin reintentar; el `200` sintético
  `{ result: "Aborted" }` sólo existe con una señal ESTÁTICA, que no se usa.
  🔴 **`sin-redis` tampoco sirve un Home MUTILADO por la pausa** (auditoría
  sobre `9fd6d71`, informe §57): los dos caminos sin Redis —adquisición
  inicial y readquisición tras la espera breve— pasan por `componerSinRedis`,
  que aplica la misma regla 4d' de `componer`: si al volver la pausa local
  rige o el productor informa `pausada` (alguna llamada rechazada por la
  pausa, TMDB sigue en 429), con UB ya leído se sirve el UB y sin UB el 503
  `pausa` con Retry-After; nada se escribe. Distinguir **"degradado ajeno a
  la pausa"** (`fallo` sin `pausada`: una fuente cayó por otro error; con Redis
  caído se sirve como siempre, §3.7) de **"payload mutilado por 429"** (nunca
  se sirve). Lo que esto NO cambia es la duración: esa composición con Redis
  caído sigue pagando la promesa reducida (medido: 58,5 s) antes de decidir.
  El pedido que entra SIN pausa con Redis caído sigue en la "promesa
  reducida" de la Etapa 2 (los reintentos del SDK por cada lectura del
  caché): eso no lo cambia la pausa. Los cubos de `/api/health` viven en un
  RING de 120 slots por minuto dentro de `tmdb:cubos` (acotado: ≤ 960
  campos), y PAUSAR lee `TIME` UNA vez por evento para que `429` y `pausas`
  nunca caigan en minutos distintos.
- **Copia utilizable en la caché por título (02/12/2026, `lib/cache-swr.ts`, `cachedSwr` /
  `cachedLocSwr`).** `pv3:` (12 h fresca / 72 h copia), `oficial:` (7 / 14 d), `card:` (3 / 30 d),
  fuentes de «Elegidas» (7 / 14 d) y `videos:` (7 / 30 d): vencida la fresca se responde con la
  copia y se actualiza DETRÁS de la respuesta (`waitUntil` + frontera; toda ruta pública declara
  `conFrontera`), una vez por clave (deduplicado + `SET NX` en Redis). El sobre vive bajo `s1:`
  para no mezclar formatos con un deploy anterior. **La tarjeta guardada no lleva plataformas**:
  se resuelven al leer (supresiones y Top manual al momento). Sumas en `/api/health` → `swr`.
  Motivo y tiempos: `docs/YUMP-PLAY-ETAPA3.md` §11.12–§11.13.
- **El idioma de los títulos sale de una variable, y la configuración va DENTRO
  de la clave de cache** (`lib/idioma.ts` → `HUELLA_IDIOMA`, `lib/claves.ts`).
  `IDIOMA_TITULOS` decide el idioma base (default `es-ES`) y `FALLBACK_IDIOMA`
  decide si lo que TMDB no traduce se repara pidiendo el respaldo en `es-ES`.
  Las **once** familias de claves localizadas llevan la huella
  (`card:es-MX+f.r1:movie:278`), y eso es lo que hace que un rollback revierta de
  verdad: sin la huella, volver a `es-ES` seguiría leyendo títulos mexicanos de
  las mismas claves hasta que expiraran TTLs de hasta 30 h. **El precio es que
  cada cambio de configuración cuesta un arranque frío**, ida y vuelta.
  Medido con las dos variantes alternadas en la misma ventana: `es-ES` →
  `es-MX` con fallback son **+38 llamadas a TMDB (+6,2%)**, entre **+0 y +2**
  comandos de Upstash (la reparación se guarda bajo la MISMA clave) y **+337 B**
  de payload. Las 38-39 llamadas de respaldo son **37 páginas de `discover` + 2
  detalles de ficha**, no 39 páginas. Aislado contra su propio control
  (`FALLBACK_IDIOMA=0`), el fallback cuesta **+440 ms** en un Home frío. **Lo que NO se repara es el pasaje al inglés**: los 38
  títulos donde `es-MX` devuelve "Monsters, Inc.", "Moana 2" o "Game of Thrones"
  son los nombres publicados en Argentina, y hay tests que lo fijan.
  **TMDB ordena `discover` por idioma**: mismo query, mismos ids, otro orden (18
  de 20 en la misma posición en la página 1). El efecto sobre el Home es chico y
  está medido: en la misma ventana, **11 de 12 rieles traen los mismos títulos en
  el mismo orden** y el hero es idéntico; el único que se mueve es "Últimos
  lanzamientos" (un título de 20), que ordena por fecha y sin piso de votos.
  **La trampa de medición es otra y es más grande: el catálogo de TMDB deriva
  solo.** Comparar una corrida de hoy contra una foto de hace una hora atribuye
  al cambio lo que era deriva — pasó, y se publicó una conclusión equivocada
  sobre las cantidades por riel. Las dos variantes se miden **alternadas en la
  misma ventana**, y el control es correr la misma variante dos veces: si el
  composer es determinístico, da 0 diferencias.
  `searchDeTipo` está clavado en `es-MX`: no sigue al idioma base.
- **"Miniseries para ansiosos"** (`lib/miniseries.ts` + el cableado en
  `lib/home.ts`) va debajo de "Documental" y arriba de los dos de audiencia; esa
  posición ES su prioridad de dedup. Solo `tv` y sin toggle. La condición es
  `with_type=2` de TMDB, que es *exactamente* el flag de miniserie (verificado:
  317 de 317 con `type: "Miniseries"`, 311 con una sola temporada).
  `with_status=3` significa **"marcada finalizada por TMDB"** y nada más — no
  garantiza historia cerrada ni una temporada: 5 de las 6 series de más de una
  temporada del pool lo pasan, porque filtra por el campo `status`. **Piso de 15
  para mostrarse**: debajo de eso el riel se oculta entero y *no* se rellena con
  series comunes (se aplica en el server, así que un riel corto ni viaja en el
  payload; con una plataforma chica sola —MUBI, ViX— desaparece, que es lo
  buscado). Excluye documental (99) por decisión de producto —en el eje `nuevo`
  el pool llegaba a 41% de documentales y quedaba pegado abajo de "Documental"—
  y hereda animación/infantil de la regla de audiencia con su excepción de
  Crunchyroll. **Su piso de votos está declarado, no heredado del eje**
  (`MINISERIES_PISO_VOTOS`, tipo `Record<Eje, number>` para que sumar un eje no
  compile hasta decidirlo): 0 en cuatro y 10 en `top`. El 0 es por país de
  origen, no por cantidad — con el piso de los ejes entran 23 títulos de LatAm
  (7 argentinos) y con 0 entran 34 (12), sumando Okupas, Santa Evita, El lobista
  y Nafta Súper; el 10 de `top` es porque ahí el `sort_by` **es** la nota y sin
  piso de votos encabeza un 10.0 con un voto. **No es un piso de nota** — no hay
  ninguno. Kill switch `RIEL_MINISERIES=0`. Medidas en
  `docs/medidas/2026-08-21-miniseries-*.json`.
- **`/lista/miniseries` ("Ver todas") pagina con UNA consulta combinada, no con
  la unión de pools.** El enlace viaja en el mismo objeto del riel, así que
  aparece solo cuando el riel aparece. La unión de pools por plataforma sirve
  para el Home —comparte cache y le alcanza una ventana fija— pero **no se puede
  paginar**: la lista ordenada se reconstruye y crece con cada página, y un
  título de una página profunda puede correr el borde entre dos páginas dejando
  fuera lo que queda del otro lado. Un dedup en el cliente tapa el duplicado y
  no recupera lo salteado. `candidatosCombinados` (lib/pools.ts) pide
  `with_watch_providers=a|b|c` y usa la paginación de TMDB, así que el orden se
  fija una vez: cada página es un tramo de un ranking que no se mueve, y
  `hayMas` sale de `total_pages` en vez de deducirse. Verificado barriendo las
  32 páginas de n,d,m: 627 servidos, 627 únicos, 627 declarados por TMDB — el
  catálogo entero sin repetir ni faltar uno. **La estabilidad llega hasta donde
  llega TMDB**: si recalculan el ranking entre dos pedidos las páginas se pueden
  mover, que es la limitación normal de paginar una API ajena; lo que se elimina
  es la causa que estaba de nuestro lado. El dedup del cliente se conserva como
  defensa. Cuesta 1 discover + 20
  `providersOf` por página, constante. La lista **no rota por ejes** (es
  exploración, tiene que ser estable) y **no deduplica contra el Home** (muestra
  el catálogo completo, riel incluido).
- **Volver de una ficha devuelve LA VISTA, no solo la ruta.** El mecanismo vive
  en `hooks/lista-paginada-store.ts` (el almacén y la marca de vuelta) con dos
  hooks encima: `useListaPaginada` para lo paginado y `useEstadoSimple` para lo
  que trae todo de una. **Un solo `popstate` en toda la app**, registrado al
  importar el STORE — estuvo en el hook y era un bug latente: `/categoria` no
  importa ese hook, así que ahí el listener nunca se registraba y la
  restauración fallaba en silencio.

  **Tres cosas distintas que se pierden por separado**, y una vista no está
  cubierta porque persista una sola: filtros/toggle, scroll vertical de la
  página y scroll horizontal de los carruseles (ese último es `useTrackScroll`,
  aparte).

  | Superficie | Qué restaura |
  |---|---|
  | `/lista/miniseries`, `/lista/ultimos` | items, página, scroll (paginado) |
  | `/buscar` | texto, pestaña, país, filtros, páginas cargadas, scroll |
  | `/directores` | lista, texto del filtro, cuántos visibles, scroll |
  | `/categoria/[slug]` | tipo y scroll |
  | `/lista/[key]` simples | items y scroll |
  | `/proximamente` | filtro, items, página y scroll (paginado) |
  | `/top` | payload, scroll vertical y horizontal de cada carrusel |
  | `/cuenta/*` | scroll horizontal de cada riel |
  | `/persona/[id]` | filmografía básica, disponibilidad ya resuelta, cuántas se ven por sección ("Ver más") y scroll — una sola entrada para todas las personas; la firma es el id, NO las plataformas (cambiarlas sólo reordena, sin peticiones) |

  **Fuera a propósito**: el Home **no se tocó** — se auditó y no reprodujo la
  falla, aunque comparte la carrera (contenido asíncrono + restauración nativa
  del navegador). Si alguna vez aparece, es esto. `/persona` entró el 27/09
  (issue #25): con "Ver más", volver desde la card 50 sin restaurar era perderla.

  **Qué guarda**: `sessionStorage`, clave `yump:lista-paginada`, una entrada por
  vista. **Una sola entrada por ruta, NO una por modo**: en `/buscar`, cambiar
  de pestaña pisa el snapshot. Con claves por modo quedaba memoria paralela de
  Películas, Series y Actores, que es historial por pestaña y no "volver a lo
  que dejaste". Medido: 71 KB con siete vistas guardadas a la vez, contra un
  tope de ~5 MB.

  **Qué lo invalida**: la `firma` (las plataformas; el tipo en "Últimos
  lanzamientos"). Lo que se RESTAURA nunca va en la firma — va en `extra`. Y en
  las vistas que gatean el fetch con la decisión (`/top`, `/lista/[key]`) hay
  que soltar el snapshot cuando cambia el contexto (`snapshotVigente`): mientras
  siga presente, la URL de `useApi` queda vacía y la vista se congela mostrando
  el contenido viejo sin pedir nada.

  **Restaura SOLO con atrás/adelante.** Entrar por un link empieza arriba y
  borra lo guardado. **La marca vence a los 8 s** y esa ventana es la limitación
  conocida: cualquier vuelta atrás la dispara, también las que no van a una
  vista con restauración, así que una marca huérfana se vence sola en vez de
  disparar una restauración a destiempo. Con red muy lenta, una transición que
  tarde más de 8 s pierde la restauración.

  **`/buscar` reparte la vuelta con un TICKET** (`hooks/ticket-vuelta.ts`): el
  modo y el texto viven en el padre y los items en los hijos, y `consumirVuelta`
  borra la marca al leerla. La consume el padre y la reparte a nombre del modo
  restaurado; **lo cierra el hijo** cuando avisa que leyó o descartó su
  snapshot, no un timeout ni un contador de renders. **Con texto de búsqueda no
  se emite ticket**: ahí los resultados los pinta el padre y no monta ningún
  hijo, así que el ticket quedaba abierto y bastaba con borrar el texto para que
  el hijo que montara reclamara una vuelta vieja.

  **`/categoria` restaura cuando se asentaron TODOS los rieles**
  (`hooks/categoria-generaciones.ts`), no cuando termina el primero: cada riel
  pendiente sigue moviendo la altura. Un riel vacío o con error también cuenta
  como terminado. Al cambiar de tipo arranca una generación nueva y los avisos
  de la anterior se descartan por número. **El tipo se restaura del snapshot, no
  de la URL**: al volver atrás Next no re-ejecuta el componente de servidor,
  sirve el RSC cacheado, así que la barra decía `?tipo=tv` y la vista se
  rendereaba en Películas igual. El `?tipo=` con `replaceState` sigue valiendo
  para compartir la URL y para una entrada nueva.
- **El hero ("6 para hoy") arma un universo grande de crudos y enriquece solo lo
  que muestra.** Antes pedía una página de discover por tipo, enriquecía las 40
  (1 request de providers por título) y mostraba 6: pagaba 40 para mostrar 6, y
  esas 40 eran todo el universo. A los 5 clics de "Mostrame otras" ya había dado
  la vuelta, y una semana entera no podía mostrar más de 40 títulos distintos —
  el pool era siempre el mismo y lo único que cambiaba era el barajado.
  Ahora el universo son ~330 crudos (`candidatosDePools`, 3 páginas por
  plataforma y por tipo, cacheados y compartidos entre usuarios) y el enriquecido
  se paga por ventana de 12 sobre el offset que se está mostrando
  (`tandaAncha` en `lib/enrich.ts`). El eje rota por día (`superficie: "hero"`),
  que es la otra mitad de la cobertura: sin eso el universo sería más grande pero
  siempre el mismo. Medido con n,d,m: >40 clics limpios contra 5, y 236 títulos
  distintos por semana contra 40.
  **Hay que ordenar por clave antes de barajar.** `pickDaily` baraja POSICIONES:
  el mismo conjunto llegando en otro orden sale distinto, y el orden de llegada
  es lo más inestable que hay acá (TMDB reordena `popularity.desc` a diario y los
  pools de cada plataforma se unen en el orden en que resuelven). Sin ese sort,
  dos requests del mismo día daban heros distintos y "Otras" se desincronizaba.
  **Tres chips NO usan este camino, a propósito**: `navidad` (curado),
  `reales` (regla `alt`: son dos queries unidas por OR y `categoryCandidates`
  hace una sola — meterla igual devolvería medio chip en silencio) y
  `supervivencia` (`balanceDocs`: la proporción se calcula sobre `genres`, que es
  de `UITitle` y no existe en el crudo). Sirven además de control al medir.
  Interruptor de emergencia: `HERO_ANCHO=0` vuelve al camino viejo.
- **Los rieles de género rotan el eje por día** (`superficie: "riel"`), igual que
  audiencia y el hero. Era la última superficie que pedía siempre popularidad
  páginas 1-3 — la más grande del Home y la que menos variedad daba. Kill switch:
  `EJES_RIELES=0`.
  **Lo que decide acá es `FETCH_BUFFER`, no `MAX_VUELTAS`.** Medido en un día de
  `hondo` con el tope en 1, 2, 4, 6 y 8: resultado idéntico en los cinco. Cada
  riel llena sus 20 tarjetas en UNA vuelta, pagando 28 enriquecidos, porque pide
  3 páginas de entrada (~130-180 candidatos). Audiencia pide UNA página por
  vuelta, y por eso ahí el tope sí ata. El desglose sale en el log
  `[home] VUELTAS`.
  **La página extra de fallback reusa el eje ya resuelto** (`ejeFijo`): tiene que
  ser la página siguiente de la MISMA receta. Con `hondo`, que arranca en la 4,
  la ventana ya trajo 4-6 y la extra es la 7 — pedir la 4 fija le habría dado lo
  que ya tenía, y justo al riel más profundo, que es el único que la necesita.
- **Piso de descubrimientos en los rieles de género: 6 de cada 20**
  (`lib/descubrimientos.ts`, puro; cableado en `armarRiel`/`genreRail`). Estado
  de despliegue en `docs/ESTADO.md`. **Descubrimiento** = contra el pool del
  propio riel ese día: no es estreno (≥ 365 días), está en el 40% con menos
  `vote_count` de los no estrenos y no pasa un tope ABSOLUTO (2000 votos en
  películas, 700 en series; configurables con `DESCUBRIMIENTOS_TOPE_PELICULAS` /
  `DESCUBRIMIENTOS_TOPE_SERIES`). Nunca mira `vote_average`: **descubrimiento
  = menos popular, no mejor valorado**. Sin el tope, en
  `taquilla`/`top` contaba Superman (5852 votos). **El riel se arma igual que
  siempre; si quedó con menos de 6, se reemplazan los ÚLTIMOS normales en su
  lugar** por descubrimientos del resto del pool (ninguna página nueva; sólo
  enriquecer los que hacen falta: +8,9 por Home en promedio). Con 6 o más no se
  toca. 🔴 **El normal reemplazado sigue reservado en `used`**: liberarlo hacía
  que un riel de abajo lo tomara y cambiara aunque ya tuviera sus 6 (medido).
  Sólo se libera su cuenta de saga (`topeDeSagas().liberar`). Si el pool no
  tiene más descubrimientos, queda con lo normal: nunca hay huecos (Acción en
  `taquilla` y Drama · series en `taquilla` no llegan). **Reemplazar desde el
  final puede sacar por un día un estreno, un título popular o uno local**
  (30/11: *Gutiérrez Is mai neim* por *Reinas del Soho*): decisión ACEPTADA
  del dueño (07/12/2026) para favorecer variedad. El título sigue en el
  catálogo y en otras superficies (Top incluido). No proteger estrenos ni
  locales, y nunca usar `vote_average` para decidir qué queda. **No es un tope**: un
  riel puede tener más de 6 por azar de la mezcla. Medido: 79 de 84 riel-día
  llegan a 6. Kill switch **`RIELES_DESCUBRIMIENTOS=0`**, que **no entra en la
  clave del Home**: rige en el deployment siguiente, y cada Home fresco ya
  cacheado sigue saliendo con la composición anterior hasta que vence (6 h) o
  cambia el día; después puede salir una vez más el último bueno mientras se
  recompone. No es instantáneo. Contadores en el log `[home] DESCUBRIMIENTOS`.
  Medición: `docs/medidas/2026-12-05-rieles-descubrimientos.md`. **No resuelve**
  la concentración de superhéroes en Acción ni el Terror dentro de Acción: el
  piso no controla cuántos superhéroes hay (puede subir un día) y ese problema
  queda separado.
- **Un eje que no puede llenar no se usa** (`candidatosConEje` en `lib/pools.ts`).
  Los cinco ejes se calibraron contra superficies grandes, donde siempre hay
  material. En una angosta no: "Contacto extraterrestre" tiene 19 títulos en
  Netflix, 37 en Disney+ y 20 en Max, así que el día que le tocaba `hondo` —que
  arranca en la página 4— los tres pools volvían vacíos y el chip no mostraba
  nada. **No era un caso especial de ese chip**: medido con n,d,m, `aliens`,
  `espacio` y `guerra` mueren enteros en `hondo`, y en otras seis superficies se
  muere el lado de series (terror/tv tiene 4 títulos en Max). Ahora se mira la
  cosecha y, si no llega a `PISO_EJE`, se cae a `pop` páginas 1-3.
  **Se verifica contra lo que volvió y no con una cuenta previa** a propósito:
  `total_results` solo atraparía a `hondo`, mientras que mirar la cosecha atrapa
  también el piso de votos de `top`, una keyword que no matchea y una plataforma
  sin catálogo en el tema. Cuesta un fetch extra solo en la superficie degradada.
  En los logs el eje degradado sale con asterisco (`pop*`), para distinguirlo del
  día que sacó `pop` por sorteo. Lo que esto **no** arregla: los chips angostos
  caen a `pop` uno de cada seis días, así que casi no reciben rotación — la
  cobertura de 236 títulos vale para el hero base, no para ellos (**issue #10**).
- **Una lista vacía no siempre es culpa del usuario** (`MotivoVacio` en
  `lib/types.ts`). "Nada en tus plataformas, activá alguna" solo se muestra si el
  filtro de plataformas fue lo que vació la lista. Si volvió vacía **antes** de
  filtrar (`sin-catalogo`), el problema es nuestro y pedirle que active algo lo
  manda a buscar un botón que no arregla nada. `recommendations()` devuelve
  `{ items, motivo }` justamente para poder distinguirlos.
- **El puntaje de TMDB NO se usa nunca como filtro de exclusión, solo como
  medición.** Lo que busca esta app es variedad, y `vote_average` está sesgado
  por popularidad e idioma: hay cine de 5 que tiene que estar. Auditado el
  2026-08-16, **en la app viva no hay ningún piso de nota** — `vote_average`
  solo ORDENA (en el eje `top`). Los dos pisos de nota que existen
  (`MIN_NOTA` 6.2 en el pipeline de la ruleta, 6.0 en el de shorts) son del
  pipeline **offline**, que es curado por definición.
  Esto vale sobre todo para la **personalización** que viene: personalizar va a
  ser reordenar y esconder lo ya visto, **nunca imponer pisos de calidad**. A
  quien le gusta el drama hay que darle drama, aunque las notas del género sean
  bajas.
  Los pisos que sí filtran son de **cantidad de votos**, y conviene tenerlos a
  la vista: `discover()` trae **60 por defecto** (`lib/tmdb.ts`) y ese es el
  único que nadie decidió por superficie — excluye cine regional en todas, y es
  el gemelo del **issue #9**. Los demás son explícitos y medidos: 300 en el eje
  `top` y en `genreCovers()`, 10 en el eje `nuevo` y **0** en `latestReleases`.
- **Animación y familia son DOS filtros separados, y el `scope` lo decide el
  llamador** (`lib/audience.ts` → `excludedGenres`). Mezclarlos ya causó dos bugs
  reportados, así que no volver a unirlos:

  | Superficie | Animación (16) | Familia (10751/10762) |
  |---|---|---|
  | Rieles de género del Home (`scope: "home"`) | excluye | excluye |
  | Recomendador y `/categoria/[slug]` (`scope: "browse"`) | excluye | **muestra** |
  | Próximamente, búsqueda, listas del usuario (sin `scope`) | muestra | muestra |
  | "Elegidas para vos" (`lib/reco.ts`, sin `scope`) | cupo blando con ≥ 3 orígenes | **guard infantil**: Kids en series o Animación+Family en películas, salvo que algún origen lo sea; Family solo, sin regla |

  "Recomendador" en la segunda fila es el **modo indeciso** (`recommendations()`
  en `lib/enrich.ts`), no "Elegidas para vos". El riel personalizado tiene sus
  propias reglas (plan `docs/superpowers/plans/2026-10-31-reco-diversidad.md`,
  resultados en `docs/medidas/2026-10-31-reco-diversidad-resultados.md`):
  guard de anime, guard infantil, cupos por origen y por tema en un selector de
  dos pasadas, y orígenes elegidos por recencia + MMR con señales que lee el
  servidor. Interruptores: `RECO_DIVERSIDAD=0` (todo lo anterior) y
  `RECO_CRUCE_SIN_FAMILIA=0` (sin la exclusión de Family en el cruce).

  El filtro de familia en búsqueda explícita dejaba "Magia navideña" sin *Solo en
  casa 2*, *El mago de Oz* ni *¡Qué bello es vivir!* (familiares, no animadas),
  devolviendo *Terrifier 3* e *Iron Man 3*, que solo comparten la keyword. La
  animación excluida no se pierde: va al riel de cruce de cada categoría
  ("Terror en dibujos"), que ya existía vía `genre2`. Por eso `excludedGenres`
  mira **`genre` y `genre2`**: en el cruce el usuario pidió animación justamente.
- **Crunchyroll (`cr`) desactiva el filtro de animación en TODA la app.** Su
  catálogo es anime casi puro: con el filtro puesto, a quien la elige le quedaba
  el 4% de las series (60 de 1640) y los rieles se vaciaban (Terror 38→0, Acción
  684→2). Alcanza con tenerla elegida, aunque haya otras. Además, si es la
  **única** plataforma, el carrusel "Animación para adultos" se oculta: todo el
  Home ya es anime y sería el mismo contenido con otro título. Con Crunchyroll +
  otra (Max, Netflix) se mantiene, porque esas también tienen animación adulta.
- **El Top (`/top`) es EXCLUSIVAMENTE la carga manual del dueño** (decisión del
  2026-10-20; `lib/top-composer.ts`, puro, cableado en `lib/top.ts`). Doce
  bloques (seis plataformas × dos tipos, Netflix incluida) que el dueño arma,
  revisa y publica desde `/admin/top`; tablas `top_rankings` (la VERSIÓN de un
  bloque) y `top_ranking_entries` (sus diez posiciones), migración `007`.
  🔴 **NO HAY NINGUNA FUENTE ALTERNATIVA.** Cada bloque muestra su última
  versión publicada, con exactamente los títulos y el orden del dueño. TMDB sólo
  ENRIQUECE esos títulos (`cardsByIds`): no elige ni ordena. Tres estados que no
  se confunden:
  - **publicado**: sus posiciones, tal cual. Si TMDB no devuelve una ficha, el
    puesto se ve igual con el título cargado ("Ficha no disponible"); si el
    enriquecimiento entero falla, el bloque se muestra con sus títulos y el
    payload sale `degradado` (la vista ofrece reintentar). Nunca se esconde.
  - **sin publicar** (`estado: "sin-publicar"`): el bloque aparece con
    "Todavía no disponible." y los demás se ven igual. No es un fallo.
  - **lectura fallida**: `ultimasPublicaciones` LANZA ante un error de Supabase
    (no lo guarda en caché) y `/api/top` responde **503**; la vista muestra "No
    pudimos cargar el top." con "Reintentar" y no deja en pantalla el payload
    anterior. Nunca se lee como "no hay publicaciones" ni muestra otro ranking.
  Lo fija `lib/top-solo-manual.test.ts`. Hasta el 2026-10-20 había un "cutover
  atómico": mientras faltara cualquiera de los doce bloques, `/top` entero
  servía la fuente vieja (top automático de Netflix + popularidad de TMDB). Se
  retiró con esas fuentes.
  🔴 **NADA SE SOBREESCRIBE AL PUBLICAR**: publicar crea una fila nueva y la
  anterior queda intacta, así que el historial se conserva y una corrección es
  una versión más que apunta a la previa con `copiado_de`. Lo garantizan dos
  triggers, no la buena conducta del código. Un índice PARCIAL da un solo
  borrador por bloque sin impedir publicar el mismo bloque muchas veces. Lo que
  se publica tarda hasta un minuto en verse en `/top` (`TTL_PUBLICACIONES`).
  **El editor (`components/admin/top/TopEditor.tsx`) guarda por un SINCRONIZADOR**
  (`lib/top-editor-nucleo.ts`): una escritura por vez, órdenes ABSOLUTOS que el servidor
  sólo acepta si son una permutación de lo que hay en la base (`ordenar`), altas con
  `insert` y reemplazos condicionados; un fallo conserva lo pendiente. «Aprobar» es la
  marca `revisado` del bloque y NO publica. Banco sin Supabase: `/revision-local/top`.
  **Publicar es una función de la base** (`publicar_top`, `security invoker`):
  valida las diez posiciones y cambia el estado en una transacción. Si eso
  viviera en la API, entre validar y escribir cabría cualquier cosa y una
  llamada directa a PostgREST se saltearía la validación entera.
  **El copy público es "Top semanal"** para las seis y las fechas de captura
  quedan sólo en el dashboard. El toggle Películas/Series es **uno solo global**
  para toda la página: los bloques son la misma pregunta repetida por
  plataforma. En el Top no corren ni los filtros de audiencia ni el dedup del
  Home. **En cada bloque la plataforma la garantiza el BLOQUE, no TMDB**
  (`conPlataformaDeLaFuente` en `lib/top-plataformas.ts`): si TMDB no conoce
  ninguna plataforma del título, se le pone la del bloque (pasando por las
  supresiones); si lo ubica en otras, no se toca. Nació con "Moria"
  (`tv/322428`, agosto de 2026), #1 de Netflix pintada en gris porque TMDB no
  tenía proveedores en ninguna región.
- **«¿Sabías que…?» (migración `025`, aplicada en Producción; merge `7f88d41`, 20/11; estado en
  `docs/ESTADO.md`).** Una curiosidad editorial por título (`curiosidades`, `unique (tipo,
  tmdb_id)`) con DOS versiones en la misma fila: borrador y publicada (`pub_*`). Guardar un
  borrador nunca toca lo publicado y retirar conserva el contenido; un CHECK exige texto en lo
  publicado; la fuente es OPCIONAL (20/11) y una URL, si viene, tiene que ser http(s) segura.
  Sin fuente, la ficha omite el apartado entero. Panel `/admin/sabias-que` → `/api/admin/curiosidades`
  (`adminDeToken` + RLS `is_admin_mfa()`); la ficha lee sólo lo publicado por la función
  `curiosidad_publicada` vía `/api/curiosidad/<tipo>/<id>`, **después** de dibujarse
  (`components/SabiasQue.tsx`, debajo de las reseñas, `key` por título), con `no-store`, sin
  Redis y sin tocar `/api/title`. Reglas puras en `lib/curiosidades-nucleo.ts`; batería local
  `scripts/sabias-que/pruebas-local.mjs`. Los AAB publicados no la muestran (bundle viejo); el
  próximo AAB sí.
- **«Su música» (migraciones `023`/`024`, aplicadas en Producción; integrada en `main` el 05/12/2026;
  `docs/SU-MUSICA.md`).** Álbumes y canciones por título (`musica_albumes`, `musica_titulos`,
  `musica_canciones`), lectura pública SÓLO por la RPC `musica_de_titulo` desde el cliente
  (`components/SuMusica.tsx`, acordeón entre Reseñas y «¿Sabías que?», diferido); sin álbumes
  publicados no dibuja nada. Carga editorial con dos fuentes y UNA revisión (lo exige la base; la `033` del 07/12/2026 hizo opcional la segunda). Procedimiento en `docs/SU-MUSICA-CARGA.md`.
- **«¡Llegó Yump Play!» (migración `032`, aplicada en Producción el 05/12/2026 con el interruptor apagado; `lib/juegos/presentacion.ts`).** Popup de lanzamiento
  sólo en el Home, una vez por usuario (cuenta: `juegos_presentaciones_vistas`; invitado:
  localStorage), sólo con `acceso` a Yump Play y si la sesión entró por el Home. Interruptor público
  `juegos_presentaciones.activa` (nace APAGADO; se enciende por SQL, sin AAB ni deploy). La
  compilación de prueba de Android (`build-capacitor --presentacion-prueba`, APK
  `ar.yump.app.prueba` con `-PcompilacionPrueba=true`) lo ignora; `verificarNoEsPrueba` impide
  que eso llegue a un AAB. Comparte la consulta `juegos_estado` con el banner (sin pedidos nuevos).
- **El segundo factor del admin se comprueba en TRES lugares, y sólo dos son
  seguridad.** La sesión vive en `localStorage`, no en cookies, así que el
  servidor no la ve: el guard de `/admin/layout.tsx` es **experiencia de
  usuario** —no dibujar botones que la API va a rechazar— y un `curl` no lo ve
  nunca. Los que rechazan son `adminDeToken` (`lib/admin-auth.ts`) en cada API e
  `is_admin_mfa()` en las policies de RLS. **La segunda no es redundante**: sin
  ella, un token de admin sin MFA escribe directo contra PostgREST con la anon
  key y la API no se entera.
  ⚠️ **El dashboard NO usa `service_role`.** Escribe con la sesión del admin
  (`supabaseComoUsuario`), porque con la clave de servicio las policies no
  correrían y la comprobación de MFA en la base sería decorativa.
  ⚠️ **Hacen falta DOS factores TOTP.** Si se pierde el único, la cuenta queda
  sin poder publicar y no hay forma de saltear `aal2` desde la app.
  ⚠️ `/api/admin-search` **no validaba nada** antes de esta tanda: cualquiera
  podía consumirla y gastar cuota de TMDB. Ahora exige admin con MFA.
  **El guard del layout decide con `decidirAccesoAdmin`** (`lib/admin-acceso.ts`,
  puro): con el perfil todavía en camino ESPERA, con un error de lectura lo
  muestra para reintentar, y una cuenta sin permisos ve su mensaje; **nunca
  redirige a `/`**. Antes `ready` llegaba antes que el perfil y "perfil
  pendiente" se leía como "no es admin" → el Yump público (informe del dueño,
  17/10). `AuthContext` expone `estadoPerfil` (`pendiente`/`listo`/`error`) y
  `reintentarPerfil`; la carga usa generaciones, así que una respuesta de otra
  cuenta no pisa a la actual. Login y MFA conservan la sección pedida en
  `?destino=` (sólo rutas `/admin…`, validadas por `destinoSeguro`).
  **"Salir" cierra SÓLO la sesión actual** (`signOut({ scope: "local" })`):
  sin scope, auth-js usa `global` y revoca todas las sesiones de la cuenta. Los
  cierres de la eliminación de cuenta no se tocaron.
  ⚠️ **Verificar el MFA cierra las OTRAS sesiones de menor nivel de la misma
  cuenta** (comportamiento de Supabase Auth, señalado por la auditoría y no
  verificado en nuestro proyecto): entrar al panel con la cuenta personal
  echaba al celular. Eso no se arregla desde la app (ni con el cierre local);
  la salida es una cuenta **adicional** de administración para el uso
  habitual. La personal conserva su rol y su 2FA por decisión del dueño, y
  entrar al panel con ella puede volver a cerrar sus otras sesiones (runbook en
  `docs/MANTENIMIENTO.md`).
- **La carga manual es también evidencia de disponibilidad** (procedencia
  `top-manual`, prioridad 2 del resolvedor). Cuando el dueño confirma que un
  título está en una plataforma, eso resuelve el caso que TMDB tarda en publicar.
  🔴 **Entra por `resolverDisponibilidad`, NO por un camino propio de `/top`.**
  Si viviera sólo allá, la misma película saldría en color en el Top y en gris
  en la ficha, la búsqueda y el Home — exactamente el bug que el resolvedor
  central existe para impedir. Sale **sólo de rankings publicados**, vence a los
  **14 días** (una captura vieja no dice dónde está hoy un título; el Top
  público, en cambio, muestra la última publicada sin vencimiento), los
  borradores no cuentan, y un fallo de lectura es "no sé" — no niega y no se
  cachea. Va **antes** del enlace probable: entre un hecho y una inferencia
  gana el hecho.
- **El top AUTOMÁTICO de Netflix se RETIRÓ el 2026-10-20** (decisión del dueño;
  antecedente). Era la ingesta semanal del TSV público de Netflix (Vercel Cron,
  martes 12:00 UTC) a la tabla `netflix_top10`, que servía el bloque de Netflix
  ("dato oficial") antes del cutover y la evidencia de disponibilidad
  `top-oficial` (prioridad 2). Se borraron la ingesta y su resolvedor
  título→TMDB (`lib/netflix-top10.ts`, `lib/netflix-resolver.ts`), la ruta
  `/api/cron/netflix-top10`, `vercel.json` (sólo programaba ese cron), la
  procedencia `top-oficial` y el Top por popularidad de TMDB (`top:pop:`). El
  dueño apagó además Cron Jobs en el panel de Vercel. **`netflix_top10` y sus
  datos históricos se conservan** y nada de la app los lee: no borrar la tabla
  sin decisión del dueño, y no volver a programar ni ejecutar la ingesta. Que
  la tabla no se actualice NO es una avería. El diseño viejo (reglas de
  resolución, ventana de 14 días, `needs_review`, Moria/Operation) quedó en el
  historial de Git anterior al commit `09cc2ee` y en `docs/ESTADO.md`.
- **La disponibilidad se resuelve en UN solo lugar** (`lib/disponibilidad.ts` →
  `resolverDisponibilidad`, con el adaptador `disponibilidadDe` en `enrich.ts`).
  Ficha, cards, búsqueda, relacionados, listas y Home pasan todos por ahí.
  **Antes cada superficie decidía sola**, y por eso el arreglo de Moria quedó
  atado a la ficha mientras las cards del mismo título seguían en gris. Un
  barrido (`lib/disponibilidad-barrido.test.ts`) falla si una superficie nueva
  lee `watchProviders` y se saltea el resolvedor.
  **Prioridad de evidencia**, y sólo se AGREGA cuando TMDB no sabe nada:
  1. `watch/providers` de TMDB para AR, `flatrate` → `tmdb-ar`.
  2. Top semanal cargado a mano (publicado, ≤ 14 días) → `top-manual`.
  3. **Evidencia oficial de alta probabilidad** → `oficial-probable`.
     Seis plataformas en series, cuatro en películas.
  4. Registro manual versionado (`lib/excepciones-disponibilidad.ts`, hoy
     **vacío**) → `manual`.
  🔴 **Los respaldos nunca contradicen a TMDB.** Si TMDB ubica el título en otra
  plataforma, el dato en conflicto es el nuestro. Y **un fallo nunca es una
  ausencia**: si Supabase o TMDB se caen se devuelve lo de TMDB y **no se
  cachea** (`fallo` viaja hasta `cachedIf`).
- **La ÚNICA resta son las SUPRESIONES** (`lib/supresiones-disponibilidad.ts`,
  issue #24): títulos que TMDB afirma en una plataforma y **el dueño verificó
  dentro de esa plataforma** que no están. Nacieron el 2026-09-20 con 20
  películas de Disney+ AR: TMDB sirve el dato viejo **en vivo** (no es nuestro
  cache; JustWatch, su fuente, ya lo corrigió), 20 de 100 licenciadas medidas
  y 0 de 60 en Netflix. Son otro archivo que las excepciones positivas porque
  hacen lo contrario. Se aplican **al final** del resolvedor sobre cualquier
  procedencia Y en el atajo del adaptador (`decisionDeTmdb`), que corta antes
  cuando TMDB ya sabe — sin eso no llegarían a ninguna card con proveedor
  argentino. El Top (`conPlataformaDeLaFuente`) y Próximamente arman
  `platforms` por su cuenta y también pasan por `suprimirPlataformas`; el
  barrido inventaría cada construcción de `platforms` del proyecto. Quitan
  **sólo** la plataforma nombrada (Disney+ + Paramount+ → Paramount+; sólo
  Disney+ → vacío, sin consultar respaldos). **No vencen solas**:
  `proximaRevision` es un recordatorio del cruce mensual (desde octubre de
  2026), y se levantan con una verificación positiva directa, nunca por
  calendario. 🔴 **Cada cambio del registro sube `VERSION_DISPONIBILIDAD`
  (segmento `d1` en card, búsqueda, reco y últimos) Y `VERSION_HOME`**:
  las plataformas resueltas viven en cachés de hasta 36 h y sin eso el cambio
  no se ve al deployar. Un test ata las dos versiones. `pv3:` no se toca nunca:
  la supresión se aplica al leerlo, sobre una copia.
- **Un fallo de disponibilidad NO se congela en las cachés de afuera**
  (`lib/fallos-disponibilidad.ts`). `disponibilidadDe` no guardaba su `disp:`
  cuando la evidencia fallaba, pero devolvía sólo el array de plataformas y la
  señal moría ahí: **más afuera sí se guardaba**, así que una caída de dos
  segundos dejaba títulos en gris por un día. La señal viaja por **contexto
  async**, como `withCacheMetrics`: si se pasara por parámetro habría que
  enhebrarla por `toUITitle` → `enrichRaw` → `listByCategory` → cada llamador, y
  alcanzaría con que uno se la olvidara. Se responde con lo que hay, no se
  guarda, y el pedido siguiente reintenta.
  🔴 **EL CONTEXTO ANIDA, y esa fue la segunda mitad del bug.** La primera
  versión creaba un contador por llamada y `registrar` tocaba sólo el más
  interno: en la composición real —`homePayload` envuelve, y adentro la card y
  los tramos de la lista vuelven a envolver— el hijo no guardaba su caché pero
  **el padre no se enteraba y el Home se guardaba igual**. Ahora cada contador
  conoce a su padre y le suma al salir, en `finally`: se cuenta una sola vez por
  nivel, un hijo que lanza igual propaga, y la excepción no se toca.
  **Seis superficies lo abren** —card, Home, búsqueda, riel de
  recomendaciones y los dos tramos de "Últimos"; el Top por popularidad, que
  era la séptima, se retiró el 2026-10-20—; el inventario completo
  de qué caché necesita el contexto y cuál no (con el motivo escrito) lo fija
  `lib/cache-disponibilidad-inventario.test.ts`, que falla si aparece un
  `cachedLoc` sin clasificar.
- **"TMDB no sabe nada" y "TMDB sabe algo que no mapeamos" NO son lo mismo**
  (`hayFlatrateAR`). `providersOf` descarta los `provider_id` argentinos que no
  están en `providers-ar.ts`, así que un título que TMDB ubica en una plataforma
  no soportada llegaba con `codes` vacío — indistinguible del caso que los
  respaldos cubren, y la regla de enlace podía inferir Disney+ **contradiciendo a
  TMDB**. Con la señal, el resultado visible sigue vacío (no hay código que
  mostrar) pero **ningún respaldo se consulta ni se aplica**.
- **El selector de un riel no existe hasta que entra en `TOGGLE_KEYS`**
  (`hooks/home-types-nucleo.ts`). El riel puede declarar `typeToggle` en el
  composer y el botón puede cambiar en pantalla: si la clave no está en la lista
  del hook, el `t` que viaja a `/api/home` no cambia y el Home nunca se rearma.
  Pasó con `ultimos`. El inventario, los defaults y la serialización viven en un
  módulo **puro** justamente para poder probar el parámetro, que es lo único que
  decide si hay refetch. El default de `ultimos` está **declarado** (`movie`), no
  heredado de `defaultTypeFor`, que alterna por posición de género.
- **El problema que resuelve: el catálogo regional de TMDB está incompleto.**
  Medido el 2026-08-30 sobre las series de la red Disney+ estrenadas en 60 días:
  **15 candidatos, 4 con proveedor AR y 11 sin ninguno**. El caso testigo es
  `tv:275224` (Gutiérrez Is mai neim), #1 de Disney+ en JustWatch AR, del que
  TMDB sólo conoce ID, MY y US. **No es cache.** El arreglo de Moria fue
  correcto pero no general: dependía del top oficial de Netflix, que sólo existe
  para Netflix. Informe: `docs/medidas/2026-08-30-disponibilidad-informe.md`.
- **La evidencia oficial cubre SEIS plataformas en series y CUATRO en
  películas** (`lib/enlace-oficial.ts` → `ADAPTADORES_OFICIALES`).

  | | Netflix | Disney+ | Prime | Max | Paramount+ | Apple TV+ |
  |---|:--:|:--:|:--:|:--:|:--:|:--:|
  | Series | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
  | Películas | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |

  **Las series exigen red + enlace** de la misma plataforma. **Las películas
  deciden sólo por el enlace**: TMDB no publica `networks` para películas, y si
  algo lo poblara tampoco se usaría — hay un test que lo fija. Max y Paramount+
  no se infieren para películas porque midieron **0 de 30** con dominio oficial:
  habilitarlas sería aparentar una cobertura que no existe.

  🔴 **EL CRITERIO ES COBERTURA, no certeza.** Decisión del dueño: es preferible
  mostrar de vez en cuando un título que no esté, antes que ocultar muchos que sí
  están. Por eso la regla admite un riesgo pequeño y sólo rechaza contradicciones
  fuertes. Medida contra verdad de campo —tapando el dato de AR de títulos que sí
  lo tienen— dio **144 aciertos en series y 22 en películas, con CERO falsos
  positivos**. Ver `docs/medidas/2026-08-31-medicion-regla-final.md`.

  **`networks` nunca se usa sola y `homepage` tampoco** (en series). El host se
  compara completo, nunca con `includes`: `netflix.com.evil.ru` y
  `netflix-ar.com` contienen la cadena y no son el dominio.

  ⚠️ **`hbo.com` vale para Max, y es evidencia PROBABLE, no estructural.** El
  argumento de que es "el canal, no el servicio" era razonable y los datos lo
  desmintieron: 43 casos medidos, 35 en Max AR, 0 en otra plataforma. Si HBO
  licenciara una serie a otra plataforma en AR, esta regla se equivocaría.

  ⚠️ **`amazon.com/dp/` queda afuera**: es la tienda, no el servicio — un ASIN
  puede ser un alquiler, una compra o un DVD. Cuesta 12 series de la muestra.

  ⚠️ **Se acepta CUALQUIER locale** en una URL de título. Rechazar los
  extranjeros costaba 4 series y el 100% de la señal de películas, y evitaba 0
  falsos positivos: el locale identifica la tienda que generó el enlace, no dónde
  está disponible. Quitar el prefijo **no** afloja la ruta: `/br/browse` sigue
  siendo una portada.

  ⚠️ **No hay tope de regiones.** Se propuso uno (≤3) y habría aceptado CERO
  títulos sin evitar un solo error.

  ⚠️ Los `idsGlobales` **no son** los `tmdbIds` de `providers-ar.ts` y no hay que
  unificarlos: allá definen qué considera cada plataforma el discover argentino.
- **Cada ruta oficial VALIDA Y EXTRAE a la vez: el grupo 1 es el identificador.**
  De ahí sale `identidadOficial()`, que devuelve `"<plataforma>:<id de la
  plataforma>"`. Tenerlas separadas dejaría que la identidad y la regla
  divergieran; un test falla si alguna ruta pierde su grupo de captura.
  **`netflix.com/browse?jbv=<n>` cuenta como ruta de título** (`porQuery`), y es
  la única excepción por query que hay. `/browse` pelado se sigue rechazando —
  es una portada—, y el parámetro exige ruta exacta, un único valor y forma
  numérica: `?jbv=1&jbv=2` es ambiguo y se rechaza. Medido: de 80 series de
  Netflix con `homepage`, 71 usan `/title/<n>` y **1** usa `?jbv=`. El `n` es el
  mismo número en las dos formas, y eso es lo que hace que se puedan deduplicar
  entre sí.
- **La búsqueda deduplica por identidad oficial, NUNCA por parecido**
  (`dedupePorIdentidad`, cableado en `search()`). TMDB a veces carga el mismo
  programa **dos veces, una como serie y otra como película**, y salían dos
  cards del mismo título — una en color y otra en gris. El caso medido son dos
  entradas con el mismo id de Netflix (`/title/<n>` en una, `?jbv=<n>` en la
  otra).
  🔴 **No se compara título, fecha, productora, sinopsis ni similitud textual.**
  Esas señales esconden obras legítimamente distintas: secuelas, remakes,
  documentales homónimos. Se compara el identificador que publica la
  plataforma, que es un dato comprobable. **Lo que no tiene identidad oficial no
  se toca.** Gana el primero, que no es un criterio nuevo: la lista ya viene
  ordenada por relevancia. Medido sobre 540 títulos de las seis plataformas:
  366 con identidad y **0 colisiones**, o sea que no junta nada que no sea el
  mismo título.
  **No paga ninguna llamada cuando TMDB ya informa proveedores argentinos**: se
  corta antes de tocar el detalle. Para el resto reusa `pv3:` y `oficial:`, que
  el camino de disponibilidad ya pidió.
  Se hace **sólo en la búsqueda**, que es donde el usuario ve las dos entradas
  una al lado de la otra; el dedup del Home es otro y es por `tipo:id`.
- **La evidencia oficial se lee SIEMPRE en `IDIOMA_EVIDENCIA` (`es-ES`), que no
  se deriva de `IDIOMA_TITULOS`** (`lib/idioma.ts`). `homepage` es un campo
  **localizado** de TMDB, así que pedir el detalle con el idioma de la interfaz
  hacía que cambiara la **disponibilidad**: `movie:1752041` devuelve
  `netflix.com/browse?jbv=81958141` en `es-ES` y **vacío** en `es-MX`, `en-US` y
  sin idioma. La misma película, Netflix o gris según una variable que sólo debía
  decidir cómo se escriben los títulos.
  🔴 **La solución NO fue ponerle huella de idioma a `oficial:`.** Eso arregla la
  caché y deja el bug: seguirían existiendo dos respuestas para el mismo título y
  la app elegiría una según el idioma visual. Se arregla la **fuente**, y por eso
  esa clave **puede** seguir sin huella — es la única razón por la que puede.
  Hay tests que atan las dos mitades: si alguien saca el idioma fijo, el que
  vigila `CLAVES_SIN_HUELLA` falla.
  **No cuesta una llamada más**: es la misma de siempre con el idioma explícito,
  y es el ÚNICO uso de esa constante — títulos, sinopsis y todo lo visible siguen
  en el idioma base.
  ⚠️ **`en-US` daría MÁS cobertura y no se tomó.** Medido sobre 360 títulos de
  las seis plataformas: `en-US` da **248** identidades y `es-ES` **217** (gana
  32 —22 de Netflix, 10 de Disney+— y pierde 1). Se eligió `es-ES` porque es lo
  que la app resuelve hoy, así que fijarlo no mueve ni un título, y porque lo que
  `en-US` pierde son justamente los casos tipo `movie:1752041`. Pasar a `en-US`
  es una mejora medida y disponible, pero es un cambio de cobertura y no esta
  corrección. Ver `docs/medidas/2026-08-31-idioma-evidencia.md`.
- **Corregir la ficha no alcanzaba: el `discover` por proveedor nunca devuelve
  el título.** Medido: 1152 series en Disney+/AR y el caso testigo en ninguna.
  Por eso "Últimos lanzamientos · Series" mezcla la fuente regional con
  candidatos traídos por las **redes oficiales** (`lib/ultimos.ts`).
  🔴 **`with_watch_monetization_types` es lo que rompía la consulta por red**, no
  `watch_region`: medido, 304 resultados con ese parámetro y 440 sin él, y el
  caso testigo sólo aparece sin él. De ahí sale `sinMonetizacion` en `tmdb.ts`.
  **El catálogo regional se pagina de verdad; lo acotado es SÓLO el suplemento
  por redes.** Una primera versión mezclaba 3 páginas fijas por fuente y ahí
  terminaba: con Netflix, Max o Prime la página 4 salía vacía aunque TMDB tuviera
  cientos de resultados — una regresión contra la lista que ya existía. Ahora se
  traen páginas regionales hasta cubrir la pedida (cada una **cacheada por
  separado**, así pedir la 2 no rearma la 1), se mezclan con el suplemento —que
  se calcula una vez por día y combinación— y se ordena con un orden TOTAL (fecha
  desc, id desc como desempate estable). `hayMasRegional` es lo que impide que la
  lista se corte donde termina lo que se trajo.
- **"Últimos lanzamientos" tiene selector Películas/Series** (`shelfKey:
  "ultimos"`, `typeToggle: "refetch"`). **El default sigue siendo Películas**, así
  que el Home inicial no cambió. El tipo entra en el `t` y por lo tanto en la
  clave del payload: la versión subió a **`v6`** justamente porque un payload
  `v5` cacheado no trae el selector y el cambio "no se vería" durante 6 h.
  "Ver todas" lleva `?tipo=`, y `/lista/ultimos` lo recibe **desde el server**
  (no con `useSearchParams`, que forzaría un `<Suspense>`). **Al volver atrás
  manda el snapshot, no la URL**, igual que en `/categoria`.
- **TRES COSTOS DISTINTOS, y mezclarlos lleva a conclusiones falsas**: llamadas
  externas a **TMDB**, peticiones internas a **`/api/upcoming`** y consultas a
  **Supabase**. En la Agenda de Estrenos, **`/api/upcoming` NO llama a TMDB ni una
  vez** — verificado sobre el código: `lib/upcoming.ts` sólo importa
  `supabaseServer`, y su única mención de TMDB es `TMDB_IMG`, que arma la URL de
  una imagen sin tocar la red. **La agenda la escribe únicamente la Edge Function
  `tmdb-sync`, y es la única que gasta cuota de TMDB.** O sea que menos peticiones
  a `/api/upcoming` = menos consultas a Supabase y CERO efecto sobre TMDB.
  El arreglo de restauración va en esa dirección: volver de una ficha pasó de 1
  petición a **0** en los tres filtros, así que también son 0 consultas a Supabase.
  ⚠️ **`original_language` no agregó ni una llamada**, y está verificado en el
  camino de código, no supuesto: sale de `t`, que es el resultado de `discover` —
  el mismo objeto del que ya salían `title` y `genre_ids`—; `discover/movie` y
  `discover/tv` ya lo devolvían (comprobado contra la API); y `fusionarPorCampo`
  hace `{ ...base }` pisando sólo título y sinopsis, así que la reparación de
  idioma no lo pierde.
  ⚠️ **Correr `syncUpcoming` a mano SÍ cuesta**, y es un costo de la corrida, no
  del cambio: si se dispara el mismo día que el cron, se suma. El término que
  domina es **una llamada por serie descubierta** (`tvDetailsConProveedores`), más
  1 `discover` por página, 2 de `providerList` y los respaldos de idioma. El
  desglose y los criterios de aceptación están en
  `docs/medidas/2026-09-05-proximamente-salida.md`.
- **"Próximamente" SELECCIONA antes de paginar, y el criterio vive en una función
  pura** (`lib/proximamente.ts`). La sección pedía 100 filas ordenadas por fecha:
  medido el 2026-09-04, eso eran 100 series de **5 días de los 50** con contenido,
  99 de ellas episodios semanales y el **51% anime**. No era un problema de tope
  sino de reparto — los primeros seis días concentran 141 de los 238 elementos, así
  que cualquier corte por fecha se los come. Cortar en el cliente no lo arregla:
  hay que ver la agenda entera antes de decidir qué entra, y **traerla entera es
  gratis** (246 filas tardan lo mismo que 100, ~490 ms, porque se paga el
  round-trip y no el tamaño).
  La regla es **3 series por fecha como MÁXIMO**, con un lugar reservado para el
  estreno de temporada más relevante del día (y si hay una temporada 1, es suyo);
  los otros dos van a las más populares, premiere o episodio da igual. **Las
  películas con plataforma AR confirmada entran todas y no consumen cupo.** Son 3
  series TOTALES y no "3 episodios más las premieres que haya": esa fue la primera
  versión y dejaba entrar las 81 premieres de la agenda, cambiando un ruido por
  otro. Resultado: 97 elementos, **50 fechas**, 6,2% de anime.
  🔴 **NO HAY PISO DE POPULARIDAD, y es decisión del dueño**: la popularidad
  ORDENA dentro de cada fecha y nunca decide que un título deja de existir. El
  07/09 el único premiere del día tiene popularidad **3** y se queda con su lugar
  por delante de 21 episodios, varios de 100+.
  **Anime no es animación**, y confundirlos era el bug a evitar: de los 100 con
  género Animación, **19 no son anime** (los Simpson, South Park, Futurama, Masha y
  el Oso, Super Wings). La clasificación es **Crunchyroll ∪ (Animación +
  `original_language = "ja"`)**, que marca 81 de 81 — Crunchyroll es precisión
  perfecta (67 de 67 tienen género Animación) y el idioma recupera los de título
  romanizado (`BLEACH`, `BEYBLADE X`, `MAO`). **`origin_country` NO se agregó**:
  se midió y aporta CERO títulos, los mismos 76 que el idioma.
  El tope de anime del **20% se cumple en cada tanda acumulada**, no sólo al final,
  Y lo que entra es el conjunto de **máxima popularidad** que lo cumple. El despeje
  es lo que lo vuelve tratable: si `m` no-anime van antes de un título, y ese
  título termina siendo el `j`-ésimo anime, el tope pide `j/(m+j) ≤ 1/5`, o sea
  **`j ≤ ⌊m/4⌋`** — cada anime tiene un puesto máximo y no hay que simular nada.
  Eso es la factibilidad de un scheduling con plazos, cuyos conjuntos factibles
  forman un **matroide**, así que el greedy por popularidad descendente devuelve el
  óptimo (verificado contra fuerza bruta, 3.000 casos, 0 sub-óptimos).
  ⚠️ **Se decide con la fracción `1/5`, no con `0.20`**: con 172 no-anime antes y
  puesto 43, la cuenta en coma flotante da falso y `4·43 ≤ 172` da verdadero. Un
  test ata las dos constantes.
  ⚠️ **La versión anterior era incorrecta** y por eso la auditoría la rechazó:
  elegía un cupo global por popularidad y lo gastaba en orden cronológico, así que
  los anime del medio consumían el tope y el posterior más popular quedaba afuera.
  ⚠️ **Un anime puede seguir quedando afuera por su FECHA, y no es el mismo
  problema**: *Bleach* (el más popular de la agenda) cae el primer día con 2
  no-anime delante, así que su puesto máximo es `⌊2/4⌋ = 0` — 1 de 3 elementos es
  el 33%, o sea que NINGÚN conjunto que lo contenga cumple el 20%.
  ⚠️ **El tope NO es lo que baja el ruido** — el cupo por fecha solo ya deja 10,5%,
  y el tope lleva a 8,3%: su valor es ser una garantía para el día que TMDB publique
  una tanda grande de anime. Un anime que no entra se descarta, no se posterga
  (postergarlo lo movería de fecha y reintentarlo lo duplicaría entre páginas).
  ⚠️ **La migración `008` va ANTES del deploy** (ya aplicada: comprobado contra
  Producción el 19/10/2026, ver `docs/ESTADO.md`; no repetirla). Sin la columna
  `original_language`, PostgREST responde 400 y `/api/upcoming` **entero** devuelve
  500 — riel del Home y watchlist incluidos. No necesita backfill: el sync hace
  `upsert` de la fila entera, así que la corrida diaria la completa, y mientras
  esté en NULL la clasificación queda sólo con Crunchyroll (83% de recall).
  El riel del Home son los primeros 15 de la misma selección. Reemplazó a
  `upcomingMix`, que pedía `ceil(limit/2)+3` de cada tipo asumiendo oferta en los
  dos: con UNA película en la agenda devolvía **12 de 15** y ponía esa película
  —del 30/09— en la **segunda** posición, entre dos títulos del 04/09.
- **En "Cargar más", la página confirmada NO avanza hasta que la tanda llegó**
  (`EstadoTanda` en `hooks/filtro-paginado-nucleo.ts`). La primera versión hacía
  `const next = page + 1; setPage(next); load(next)`, o sea que adelantaba la
  página antes de conocer el resultado: si la tanda 2 fallaba, el toque siguiente
  pedía la 3 y la 2 quedaba **salteada para siempre**, con un hueco invisible en la
  lista que ningún reintento recuperaba — y el snapshot lo guardaba, así que volver
  de una ficha heredaba el hueco. Con la página confirmada, **reintentar y avanzar
  son la misma cuenta**: pedir `confirmada + 1`. Un fallo de tanda adicional
  conserva lo visible y muestra un aviso discreto al pie; el estado de error a
  pantalla completa queda sólo para la primera carga, cuando no hay nada que
  mostrar. `unir` deduplica por `tipo:id` (un reintento puede devolver la misma
  tanda) y `alLlegarLaTanda` usa `Math.max`, así que una respuesta vieja no
  retrocede la página.
- **El selector de "Próximamente" se tragaba el primer clic, y no era una carrera
  de respuestas: no se emitía ninguna petición** (`hooks/filtro-paginado-nucleo.ts`).
  `filtroPrevio` era un `useRef(null)` que se inicializaba DENTRO del efecto que lo
  leía, y en el render donde ocurría la carga inicial ese efecto no corría porque
  sus dependencias no habían cambiado. Quedaba en `null` y el primer clic se
  consumía como "la inicialización".
  **Determinístico, no intermitente**: fallaba siempre que se llegaba con el filtro
  en `Todos` y andaba al volver de una ficha con Películas o Series ya elegido
  —ahí la restauración cambiaba el filtro y el efecto sí corría—, que es lo que se
  reportaba como "a veces". **`reqId` estaba bien**: mirar la carrera de respuestas
  no llevaba a nada.
  Tenía una consecuencia peor: mientras el botón decía `movie` y los items eran de
  `all`, el snapshot persistía ese par —en cada render, porque `extra` era un
  objeto literal nuevo—, así que la vuelta siguiente restauraba Series bajo
  Películas de forma **estable**. La lógica se extrajo a un módulo **puro** porque
  suelta entre dos efectos no se podía probar (no hay arnés de DOM), y el test
  reproduce la falla sobre la máquina de estados vieja antes de fijar la nueva.
- **En "Próximamente" el cambio de filtro es un HANDLER, no un efecto, porque
  restaurar un snapshot y que el usuario toque un botón no se pueden distinguir
  comparando estado.** Como efecto, la decisión salía de comparar el `filtro` del
  cierre contra `estadoFiltro.current`, que el arranque acababa de escribir en la
  MISMA ronda — y un efecto ve los valores del render en el que se creó. Al
  restaurar un snapshot de Series, `setFiltro("tv")` no cambia el `filtro` que ve
  el efecto de abajo: sigue viendo `"all"` mientras `aplicado` ya dice `"tv"`, o
  sea `tv → all`, indistinguible de un clic en Todos. Reiniciaba la vista, pedía
  Todos y en el render siguiente volvía a pedir Series: dos peticiones de más y la
  restauración del scroll pisada.
  ⚠️ **Eso no se disparaba, y por un motivo frágil**: el efecto no llegaba a correr
  en esa ronda porque sus dependencias `[filtro, load, reiniciar]` no habían
  cambiado. O sea que dependía de la **estabilidad referencial** de `useCallback`,
  que nada verifica — bastaba agregarle una dependencia a `reiniciar` para que
  corriera en cada render y el bug apareciera.
  Como handler el problema no existe y **queda un solo efecto en la vista**, el de
  arranque, que sale por `return` sin pedir cuando restauró. Peticiones: entrada
  nueva **1**, vuelta con `all`/`movie`/`tv` **0**, primer clic manual **1**.
  `hooks/arranque-restauracion.test.ts` modela el runtime de efectos —orden de
  declaración, re-ejecución sólo por dependencias, **cierre del render en curso**,
  refs que sobreviven— y fija las tres cosas: que la versión con efecto anda con
  identidad estable, que se rompe con identidad inestable, y los conteos de la
  versión con handler.
  ⚠️ **Ese test es un MODELO de la coordinación, no una prueba del componente**, y
  conviene no leerle más de lo que dice: no monta `UpcomingAllView`, no ejecuta
  `useListaPaginada` ni `sessionStorage`, no ejecuta React, y **no prueba la
  restauración del scroll**. Fija la decisión de pedir o no pedir.
  🔴 **El modelo no alcanzó: la prueba en navegador encontró que la restauración
  estaba rota, y la causa era el ORDEN DE REGISTRO del listener de `popstate`.**
  Medido con los stacks de cada acceso a `sessionStorage`: `consumirVuelta` corría
  a los 67879.5 ms con `hay=false`, `leerLista` confirmaba que el snapshot SÍ
  estaba, `olvidarLista` lo borraba, y `marcarVuelta` llegaba **4,5 ms después**.
  Un listener agregado al final corría a los 67883.8, o sea que **el montaje pasa
  DENTRO del evento popstate**: Next registra el suyo en un `useEffect` de
  `AppRouter` y adentro de ese handler renderiza la ruta restaurada. El del store
  se registraba al evaluar su módulo, que viaja en el chunk de cada ruta, así que
  quedaba último. Cuando "andaba" era por arrastre: una marca sin consumir de una
  vuelta anterior.
  **Arreglo:** `registrarVueltaAtras()` idempotente, llamada en el SCOPE DEL MÓDULO
  de `components/NavHistorial.tsx` —layout raíz, se evalúa al arrancar, antes de
  cualquier efecto—. Sin temporizadores y sin restaurar por el solo hecho de que
  haya snapshot: entrar por link sigue empezando limpio. Verificado en navegador:
  volver con Todos, Películas y Series restaura filtro, tarjetas, página y scroll
  con **0 peticiones**; el primer cambio manual pide 1; "Cargar más" tras restaurar
  pide la siguiente a la confirmada. Y los tres consumidores del store compartido
  —`/lista/miniseries`, `/categoria`, `/top`— restauran.
  ⚠️ En desarrollo, la 2ª pasada de Strict Mode llama a `olvidarLista` y borra el
  snapshot de `sessionStorage`; no rompe nada porque el estado de React ya tiene lo
  restaurado y el guardado siguiente lo reescribe.
- **En el App Router, Strict Mode está ACTIVO en desarrollo** si
  `next.config.mjs` no dice lo contrario, así que React invoca los efectos dos
  veces al montar. Dos cosas que podrían romperse y no lo hacen: la petición de
  arranque no se duplica porque la segunda pasada sale por un ref, y la
  restauración no se pierde porque `useListaPaginada` hace
  `if (e) { setInicial(e); … }` — la segunda pasada ya gastó la marca de vuelta y
  decide "no restaurar", pero al no llamar a `setInicial` el valor de la primera
  queda. Escrito como `setInicial(e)` a secas, en dev se perdería la restauración
  de TODAS las vistas paginadas.
- **La ruleta sirve UNA recomendación por vez, nunca una lista.** Es el punto:
  una lista reconstruye la parálisis de elección que la feature resuelve. El pool
  es `roulette_titles`, curado offline: sólo se sirven los títulos con texto
  editorial. Los conteos vigentes (títulos, con texto, escenarios) están en
  `docs/ESTADO.md`, no acá. Lo sirve la
  función `get_roulette_picks`; la app **no la modifica**. Pide 20 candidatos por
  tanda y "Otra" los consume en el cliente: una query por tanda, no por toque.
  **`roulette_titles` NO se puede leer con la anon key** — un select directo
  devuelve 401 `permission denied`. La función es `security definer` y es la
  única vía: el texto editorial es lo más caro de producir del proyecto y no
  tiene por qué bajarse con un `select *`. La función **capa `p_limit` a 40**, y
  lo hace **en silencio**: pedir más no da error, devuelve 40. Hoy se piden 20
  (`TANDA` en `lib/roulette.ts`), así que no aplica — pero si alguien sube ese
  número por encima de 40 no se va a enterar por un error.
  Los nombres de plataforma que guarda `title_availability` **no** son los de
  `lib/providers-ar.ts` (allá "Max" es "HBO Max", y `"VIX "` viene con un espacio
  al final que no hay que corregir): el puente explícito está en
  `lib/roulette-providers.ts` y falla ruidosamente en desarrollo si falta uno.
  Los escenarios son **tres y se definen por duración**, que es un dato de TMDB
  y no una inferencia: `corta` (90 min o menos), `larga` (más de 90) y
  `chicos` (`apto_chicos`); el default es `larga`. Los cuatro anteriores
  (solo/pareja/chicos/fondo) se descartaron porque "ver solo" y "ver en pareja"
  no existen como atributo en los datos y filtraban por lo mismo. **La función
  NO valida el escenario**: un valor viejo cae en su `else true` y devuelve el
  pool sin filtrar, sin error — por eso `esEscenario` gatea la ruta.
  `atencion` (`alta`/`media`/`fondo`) **ya no filtra**, quedó sólo como etiqueta,
  y **nunca se muestra crudo** — se traduce con el banco de frases de
  `components/ruleta/frases.ts`. Ojo que ese `fondo` es un nivel de atención, no
  el escenario eliminado. `advertencia` en la práctica nunca viene NULL (la
  función sólo devuelve títulos que la tengan, porque el bloque "PERO" es el
  diferencial de la tarjeta); el guard que la oculta se mantiene por las dudas. Los tmdb_id ya mostrados viven en
  `localStorage` (`yump:ruleta-mostrados`, por escenario) y se pasan en
  `p_excluir` junto con los "ya la vi": es estado de paginación, no historial —
  sin eso, la semilla diaria compartida devuelve la misma película todo el día.
- **Después de CADA corrida del pipeline offline hay que volver a diffear el
  mapa de plataformas de la ruleta.** El pipeline escribe
  `title_availability.providers` con los nombres que le devuelve TMDB/JustWatch,
  así que una corrida nueva puede traer nombres que `lib/roulette-providers.ts`
  no conoce, y esos títulos desaparecen **en silencio**: no hay error, solo un
  pool más chico. El guard del módulo detecta códigos sin mapear, **no nombres
  nuevos ni mal escritos** — contra eso no hay chequeo automático posible,
  porque la app no conoce la lista de la base. El diff es a mano:

  ```sql
  select distinct unnest(providers) from title_availability where region = 'AR';
  ```

  Cada nombre del resultado tiene que estar o en el mapa, o en las
  exclusiones deliberadas de ese archivo (`NOMBRES_EXCLUIDOS`, con test). **Esa
  lista refleja la última revisión y se desactualiza sola**: no la trates como
  la verdad, comparala. Así se cazaron `Crunchyroll` a secas
  (17 títulos, además de su channel de Amazon) y `OnDemandKorea`, los dos
  invisibles mirando sólo el pool con texto.
- **El `provider_id` de TMDB no es confiable a ciegas.** El id `2` de Apple TV+
  era la tienda de alquiler/compra, no el flatrate — TMDB lo devuelve igual bajo
  `flatrate` en AR (misma inconsistencia que Pluto TV, ya descartada). Inflaba
  Apple TV+ de 321 títulos reales a 5389 y le mostraba cine de alquiler al
  usuario como si estuviera incluido en la suscripción; corregido en
  `lib/providers-ar.ts`. Por la misma revisión, **Star+ se sacó** del mapeo: se
  fusionó con Disney+ en 2024 y devuelve 0 títulos en movie y en tv.

## Limitaciones duras de TMDB (no son bugs, no tienen fix)

Estas ya se explicaron y aceptaron; si aparecen de nuevo como "bug", recordar
esto antes de prometer una solución:

- **No hay deep-link nativo por plataforma.** `watch/providers` da un único
  link agregador por título/región, no `netflix.com/title/xxx`. Ese link apunta
  a **TMDB**, no a JustWatch: hoy devuelve
  `themoviedb.org/movie/<id>-<slug>/watch?locale=AR`, una página de TMDB que
  lista los proveedores. Lo usan el botón "Ver en…" de la ficha y el "Verla" de
  la ruleta, los dos con el mismo campo — es lo máximo disponible.
- **FilmAffinity no tiene API pública.** Se descartó, no se va a agregar salvo
  que el dueño acepte scraping (frágil, legalmente gris — no se ofreció esa
  opción, no ofrecerla de nuevo sin que la pida explícitamente).
- **No hay endpoint de personas por orden alfabético.** Solo `/person/popular`
  paginado por popularidad. El listado de actores del buscador usa ese orden
  con "Cargar más" — no hay forma de dar A-Z real.
- **No se puede filtrar personas por país/nacionalidad.** El dato existe en el
  detalle individual (`place_of_birth`) pero no es filtrable en ningún listado.
- **Certificación por edad solo en `movie`, no en `tv`.** Y la certificación
  AR está incompleta en TMDB; se usa la de US mapeada (ATP→PG, +13→PG-13,
  +16→R, +18→NC-17) como aproximación en `app/api/discover/route.ts`.

## Estructura

```
app/
  page.tsx, buscar/                          — Home y buscador (no hay /peliculas ni
                                               /series: el toggle Películas/Series vive
                                               por riel, ver "Home y nav")
  categoria/[slug]/, lista/[slug]/           — "Ver todas" de un género y de un riel
  persona/[id]/, titulo/[tipo]/[id]/         — ficha de persona y de título
  cuenta/                                     — área de usuario (hub, perfil, listas, config)
  proximamente/, directores/, onboarding/     — agenda de estrenos, directores, alta inicial
  top/                                         — Top semanal por plataforma: SÓLO la carga manual
  admin/                                      — dashboard editorial (login + CRUD reseñas)
  api/                                        — todas las rutas backend (ver abajo)
  layout.tsx                                  — fuentes (next/font/google) + PlatformsProvider
  globals.css                                 — todo el CSS (sin CSS-in-JS), tokens en :root

components/
  CatalogView.tsx      — orquesta el Home: un solo fetch a `/api/home` (ver `lib/home.ts`)
                          y los rieles se renderizan con `Shelf` en modo controlado
  IndecisoHero.tsx      — el "modo indeciso" de Home
  Shelf.tsx              — riel horizontal genérico. Dos modos: controlado (recibe
                            `items`, lo usa el Home) o auto-fetch a `/api/discover`
  CategoryView.tsx       — grilla paginada de un género (`/categoria/[slug]`)
  ListaView.tsx          — grilla de un riel completo (`/lista/[slug]`)
  SearchView.tsx         — buscador completo: modos de navegación + filtros + paginación
  DetailView.tsx         — ficha de título
  PersonView.tsx         — filmografía de una persona (actor o director)
  PersonCard.tsx          — tarjeta de persona
  TitleCard.tsx           — card de título (usada en shelves, grillas, relacionados)
  TopView.tsx             — la sección `/top`: bloques por plataforma, un solo
                             fetch a `/api/top` (ver `lib/top.ts`)
  ruleta/                  — RuletaBanner.tsx (acordeón de 4 situaciones +
                             estado, montado en el Home) y RuletaCard.tsx (la
                             tarjeta: Verla/Otra/Ya la vi). Ver nota de
                             arquitectura arriba sobre la ruleta
  PlatformsContext.tsx    — "mis plataformas" en localStorage
  TopBar.tsx / BottomNav.tsx / Filters.tsx / PlatformLogo.tsx
  useApi.ts               — hook de fetch compartido: expone `offline` (fallo de
                             red) y `error` (fallo HTTP) por separado, y una opción
                             `keepPrevious` (la usan `CatalogView` y `TopView`,
                             para no vaciar la pantalla mientras llega un
                             refetch por toggle)
  data.ts                  — client-safe: `HOME_GENRES` y `defaultTypeFor` (absorbió
                             al viejo `SHELVES`). Lo importan tanto `CatalogView`
                             (cliente) como `lib/home.ts` (server) — ver nota de
                             arquitectura abajo sobre por qué no viven en `lib/home.ts`

lib/
  tmdb.ts        — cliente TMDB crudo (fetch + tipos raw)
  enrich.ts        — TODO EL MERGE: raw TMDB → shape UI, combina con Supabase/cache.
                      Punto de entrada para casi cualquier feature nueva de datos.
  home.ts           — Home Composer: arma el Home entero (hero + rieles) en un
                       solo pipeline server-side, deduplicado. Ver nota de
                       arquitectura abajo.
  top.ts            — cablea el Top: lecturas reales para `top-composer.ts`.
  top-composer.ts   — arma `/top` SÓLO con las publicaciones manuales
                       (publicado / sin publicar / error). PURO. Ver la nota
                       de arquitectura sobre el Top.
  roulette.ts        — llama a `get_roulette_picks`, enriquece con TMDB
                       (`cardsByIds`, clave `type:id`) y arma el deep link.
                       Ver nota de arquitectura arriba sobre la ruleta.
  roulette-providers.ts — puente entre `lib/providers-ar.ts` y los nombres de
                       plataforma que guarda `title_availability`. Falla
                       ruidosamente en desarrollo si falta un código.
  providers-ar.ts   — mapeo plataforma↔id TMDB para Argentina (revisar si una
                      plataforma nueva no aparece — puede que falte su provider_id)
  categories.ts      — géneros UI ↔ géneros/keywords TMDB (movie vs tv)
  cache.ts            — wrapper Redis/memoria + el motor determinístico del indeciso
  supabase.ts          — clientes browser/server
  reviews.ts            — acceso a editorial_reviews
  filmografia.ts         — filmografía de una persona: reparación de idioma POSICIONAL,
                            roles agregados por obra, secciones Dirección/Actuación y
                            disponibilidad de UN bloque; contratos v2 y v1 (legado, ≤ 40).
                            PURA (issue #25)
  filmografia-bloques.ts — carga progresiva (12 al abrir, 24 por "Ver más"), orden por
                            bloque y la versión del contrato. PURA y apta para el cliente
  filmografia-ruta.ts    — qué contrato ejecuta cada petición a /api/person (v1, v2, items)
  filmografia-cliente.ts — el estado de la ficha en el cliente: pedidos, generaciones, sin
                            plataformas (cambiarlas no pide nada). PURO
  enlaces-app.ts         — App Links: /sala/<uuid> y /titulo/movie|tv/<id> → ruta interna
                            del contenedor, lista blanca, app cerrada y en segundo plano
  proximamente.ts        — selección editorial de la Agenda: función PURA (cupo por
                            fecha, tope de anime, paginación). Ver docs/UPCOMING.md
  types.ts               — shape estable que consume toda la UI (UITitle, UITitleDetail, UIPerson)

supabase/schema.sql   — editorial_reviews (en uso desde el 3/10/2026, a criterio del
                        dueño — ver el encabezado) + votes/user_reviews
```

## Rutas API (todas `force-dynamic`, sin caché de Next)

| Ruta | Qué hace |
|---|---|
| `GET /api/home` | arma el Home entero (hero + rieles) deduplicado, vía `lib/home.ts`. `maxDuration = 60` |
| `GET /api/top` | Top semanal por plataforma, SÓLO de las publicaciones manuales, vía `lib/top.ts`. Bloque sin publicar → `estado: "sin-publicar"`; lectura fallida → 503. `maxDuration = 60` |
| `GET /api/ruleta` | una tanda de 20 candidatos del pool curado (`roulette_titles`), vía `lib/roulette.ts`. `maxDuration = 60` |
| `GET /api/discover` | listado por tipo+género+país+edad, filtrado a `providers` |
| `GET /api/audience` | carruseles de audiencia (`family` / `adult-anime`), recetas de `lib/audience.ts` |
| `GET /api/upcoming` | agenda de estrenos "Próximamente" (motor tmdb-sync, tabla propia). Pagina en el servidor sobre la selección editorial: `?page=` de 20, `{ items, hayMas, total, page }`. `?mix=1&limit=15` es el riel del Home |
| `GET /api/providers` | catálogo de plataformas disponibles en AR (onboarding y selector) |
| `GET /api/recomendaciones` | pool del "modo indeciso" (día + offset) |
| `GET /api/mas-votados` | "Lo más votados" (votos ta buena+petacular, `top_voted` 2-3) |
| `GET /api/hacete-cargo` | "No gustaron" (votos malaso, `top_voted` 1-1). La ruta y la clave siguen diciendo `hacete-cargo`: cambió el rótulo, no el riel |
| `GET /api/search` | búsqueda (títulos + personas + `quizas` opcional). `providers` **ordena, no filtra** (dentro de cada nivel de relevancia). Ver `docs/BUSCADOR.md` |
| `GET /api/latest` | últimos estrenos por fecha. `?tipo=movie` (default) o `tv`; en `tv` mezcla el catálogo regional con candidatos por red oficial. `?page=` se normaliza (entero ≥ 1, o 1) |
| `GET /api/person/[id]` | **Contrato VERSIONADO** (issue #25, `lib/filmografia-ruta.ts`); cada petición ejecuta UNA versión. **Sin `filmografia`** (bundles Android anteriores): v1 `{ person, titles, hidden }`, **compatibilidad legacy EXACTA** (decisión del dueño, opción A): `seleccionV1` = la selección del código anterior (`candidatasLegado` con su índice de idioma viejo, reglas separadas de las de v2), mismas obras, mismo orden, mismos títulos visibles, mismo costo, sin la reparación de roles (no recupera Dune: aceptado); `?providers=` decide `titles`. La reparación completa llega con v2. **`?filmografia=v2`** (web y todo AAB nuevo): filmografía COMPLETA como **datos básicos** (`direccion`, `actuacion`, orden en `secciones`, por fecha desc.) + disponibilidad **sólo del bloque inicial** (≤ 12 obras, `inicial`/`disponibilidad`/`sinDisponibilidad`); no recibe plataformas: sólo ordenan, en el cliente. **`?filmografia=v2&items=movie:1,tv:2`** (máx. 24): sólo disponibilidad, para "Ver más"; sin la versión, 400. **Ninguna versión enriquece la carrera entera** (se rechazó en el issue #25). Lógica en `lib/filmografia.ts`, `lib/filmografia-bloques.ts` y `lib/filmografia-cliente.ts`. **`?filmografia=v3`** (05/12/2026, «Su música»): v2 + la sección «Música» (obras como compositor), que usa la web y el próximo AAB; `items=` acepta v2 y v3. |
| `GET /api/personas` | actores populares paginados (`?page=`) |
| `GET /api/directores` | lista curada de directores (`DIRECTOR_IDS` en `lib/enrich.ts`) |
| `GET /api/genre-covers` | un póster representativo por género, cacheado 24h |
| `GET /api/title/[tipo]/[id]` | ficha completa (TMDB+Supabase+relacionados) |
| `GET /api/admin-search` | búsqueda TMDB sin filtro de plataforma, para el editor de reseñas |
| `GET /api/curiosidad/[tipo]/[id]` | «¿Sabías que…?» de una ficha: SÓLO lo publicado (`{ curiosidades: [{ texto, spoiler, fuente: null | { nombre, url: string | null } }] }`), sin sesión, CORS, `no-store`; 503 si Supabase falla (la ficha no muestra la sección) |
| `GET/POST /api/admin/curiosidades` | panel «¿Sabías que…?»: listado/búsqueda/filtro, alta, guardar (con o sin publicar) y retirar; admin + 2FA, bajo RLS |
| `GET /api/cards` | enriquece una lista de ids (`items=movie:1,tv:2`) a cards, sin filtro de plataforma (listas del usuario) |

## Estado actual (todo lo de arriba está construido y validado)

Validado con `npx tsc --noEmit` (0 errores) y `npx next build` (compila
completo). El único fallo de build visto fue la descarga de Google Fonts en
sandbox sin red — no ocurre en Vercel ni en desarrollo normal con internet.

Ya resueltos en iteraciones anteriores (por si aparecen reportados de nuevo):
- **Búsqueda predictiva.** Debounce real (250ms, desde 2 caracteres). No filtra
  por plataforma —si buscás por nombre querés verlo aunque no lo tengas, y la
  card indica disponibilidad— pero **sí ordena: lo que está en tus plataformas
  va primero y el resto sigue abajo**.
  Ojo con el diagnóstico si algo no aparece: **TMDB sí busca por prefijo** (con
  "spielb" encuentra a Spielberg). Lo que hace mal es el ORDEN — rankea primero
  los match exactos, así que la página 1 de "ste" son diez personas llamadas
  literalmente "Ste" y Spielberg está en el puesto 49. Por eso `search()` pide
  varias páginas de `/search/person`, `/search/movie` y `/search/tv` por
  separado (en `/search/multi` las personas y los títulos compiten por los
  mismos 20 lugares) y **reordena por popularidad**. El nivel de "match exacto"
  se aplica a títulos y **no** a personas, a propósito: un título se busca por su
  nombre completo, a una persona se la busca tecleando de a poco, y premiar el
  nombre completo ahí devolvía cuatro desconocidos llamados "Coco".
  El resultado se cachea 1 h por consulta + plataformas (`TTL.search`).
  **Desde el 05/12/2026** (detalle en `docs/BUSCADOR.md`): la vista muestra títulos →
  «Quizás buscabas…» → «Personas»; la disponibilidad desempata **dentro** de cada nivel de
  relevancia (nunca le gana a un acierto exacto) y el título original también cuenta. TMDB **no
  tolera errores de tipeo**: `lib/busqueda-tolerancia.ts` recorta la palabra larga a su mitad,
  deja que TMDB complete el prefijo y elige en local con distancia ≤ 1 (2-4 llamadas, sólo con
  ≤ 3 títulos y ≥ 7 letras). Las sugerencias viajan en el campo opcional `quizas`; la consulta
  original nunca se reemplaza. Un error en las primeras letras no se recupera.
- Filtros de género/país combinables y funcionales en `/categoria/[slug]`.
- Filtro de edad (solo movie, ver limitación arriba).
- Chips Todo/Películas/Series/Actores del buscador son modos de navegación
  reales cuando no hay texto en el input.
- Actores populares paginados con "Cargar más".
- Ficha: hero alto con backdrop, puntaje propio + TMDB + editorial (IMDb y
  Metacritic se sacaron con OMDB), badge y sección de reseña editorial, música,
  temporadas/episodios en series, slider de relacionados.
- Home: rieles de género con toggle Películas/Series (default alternado
  movie/tv), riel "Últimos lanzamientos", rieles de votos y los dos carruseles
  de audiencia. El riel "Directores" se sacó del Home; la página
  `/directores` y `/api/directores` siguen existiendo.
- Ícono "Mi lista" corregido (el path del check estaba mal).
- Lista de países ampliada (34 países).
- Tiles de "Explorar todo" con póster real de fondo, no solo color plano.

## Pendiente / en standby (decisión explícita del dueño, no lo reactives sin que lo pida)

- ~~**"Las más votadas"**~~ — YA CONSTRUIDO. Login público activo → `LikeButton`
  en la ficha (malaso/ta buena/petacular), tabla `votes`, función `top_voted`
  por rango de rating, y dos shelves en Home: "Lo más votados" (2-3) y
  "No gustaron" (1, antes rotulado "Hacete cargo"). **No hay nada que ejecutar**:
  Producción ya tiene `top_voted(p_days integer, p_limit integer, p_min integer,
  p_max integer)`, o sea la firma de 4 argumentos. La instrucción de re-correr el
  schema quedó obsoleta y se sacó — correr el schema completo por eso sería
  innecesario.
- ~~**"Películas que viste" + "Perfil de usuario / 5ta pestaña"**~~ — YA CONSTRUIDO. Área de usuario completa: hub con rieles (Mi lista, Me gustaron, Vistos recientemente), perfil con edición de nombre y picker de avatar (**31 avatares propios de Yump** en `/avatars/`, ver `lib/avatares.ts` y `docs/AVATARES.md` — sin librería de terceros ni petición saliente para generar o servir un avatar; la semilla sí se guarda en Supabase, que es proveedor de servicio), historial de vistas (`view_history`), Mi lista y Ya la vi (`user_items`). Próximo módulo: **Mis amigos** (placeholder en el hub). **«Mis emblemas» ya no existe**: su lugar en la cuadrícula lo ocupa **«Mi vitrina»** (`/cuenta/vitrina`, la colección personal de premios de Yump Play; etapa 3, implementada en local el 27/11/2026, ver `docs/YUMP-PLAY-ETAPA3.md` §10). **El módulo de avatares NO requiere ejecutar SQL ni tocar Producción**: funciona con el esquema que ya está aplicado — ver `docs/AVATARES.md`.
  **Lo que decide qué avatar se muestra es la SEMILLA, no la columna de estilo.**
  Una elección guarda el id del catálogo en `avatar_seed` y
  `avatar_style = "adventurer-neutral"`, que es una **etiqueta de
  compatibilidad**: el código nuevo ni la lee, pero el lector anterior
  (`lib/avatar.ts` en `origin/main`) la interpolaba en una URL de DiceBear, así
  que con `"yump"` —lo que se guardaba antes— un rollback dejaba la imagen rota
  (404 verificado). Con el estilo compatible muestra otro dibujo, y al volver al
  código nuevo **reaparece la elección exacta sin migración**. La ambigüedad
  entre elección y semilla heredada no existe porque **ningún id del catálogo
  tiene formato uuid** y todas las semillas viejas sí. Los dos valores los arma
  un solo lugar, `eleccionAvatar()`; ningún componente los escribe a mano. La
  cadena `adventurer-neutral` tiene **una sola aparición autorizada** en código
  ejecutable, con allowlist textual en `scripts/barrido-dicebear.mjs`.

## PWA (instalable — construido)

La app es una PWA instalable en Android, iPhone y escritorio. Diseño completo en
`docs/superpowers/specs/2026-07-21-pwa-design.md`. Piezas:

- **Manifest**: `app/manifest.ts` (metadata route tipada). **Íconos/splash**: se
  generan con `node scripts/generate-pwa-assets.mjs` desde
  **`public/brand/yump-icon.png`**. Si cambia el logo, re-ejecutar ese script
  regenera los 26 assets **y** `components/pwa/AppleSplashLinks.tsx`. La lista de
  dispositivos iOS vive en `scripts/pwa-devices.mjs` (compartida
  generador↔componente).

  🔴 **NO SALE DE `assets/brand/logo.svg`, Y ESTE ARCHIVO DECÍA QUE SÍ.** Ese SVG
  es un placeholder anterior —un cuadrado naranja liso con un triángulo— que
  **ningún script lee**: verificado, no aparece en ningún `import` ni ruta de
  `scripts/`, `app/`, `components/` ni `lib/`. Ni siquiera coincide su color
  (dice `#FF6A1A` afirmando ser `--accent`, que es `#F58634`). Se conserva sin
  tocar porque qué hacer con él es una decisión del dueño, pero **no es fuente
  de nada**.

- **🔴 HAY DOS JUEGOS DE MARCA Y DOS GENERADORES, Y NO SE SINCRONIZAN SOLOS.**

  | | Fuente | Generador | Escribe en |
  |---|---|---|---|
  | **Web / PWA** | `public/brand/yump-icon.png` | `scripts/generate-pwa-assets.mjs` | `public/icons/`, `public/splash/` |
  | **Android** | `assets/brand/yump-simbolo.png` y `yump-logo*.png` | `scripts/generate-android-assets.mjs` | `android/app/src/main/res/` |

  Son el **mismo dibujo con encuadres distintos**: el de la web conserva la cola
  de la burbuja, el de Android la recorta en cuadrado. Cambiar una fuente **no**
  actualiza la otra plataforma, así que un cambio de marca hay que aplicarlo en
  las dos y correr los dos comandos. Unificarlas es posible pero cambiaría los
  íconos de la web, así que es una decisión pendiente del dueño.
- **Service Worker**: `public/sw.js` + `public/sw/*` (propio, sin librerías,
  `importScripts` con un IIFE por módulo). Estrategias: HTML `Network First`;
  `/_next/static` e íconos `Cache First`; imágenes TMDB `Cache First` 30d/tope 300;
  **`/api/*` y Supabase `Network Only`** (nunca datos viejos); YouTube sin tocar;
  solo GET. `push`/`sync`/`share-target` son módulos **reservados** (comentados).
- **Offline**: `public/offline.html` (HTML estático, **no** una ruta de Next: servir
  una ruta de Next bajo otra URL rompe la hidratación) + `components/pwa/OfflineState.tsx`;
  `useApi` expone `offline`/`retry`, conectado en DetailView/CategoryView/ListaView/
  PersonView, y `CatalogView` muestra un único estado offline en vez de dejar la
  pantalla vacía cuando todos los rieles se ocultan.

**Arquitectura completa documentada en `docs/PWA.md`.**
- **Instalación/actualización**: `components/pwa/PwaClient.tsx` orquesta registro,
  `InstallPrompt` (banner Android / instrucciones iOS), `UpdateToast` y
  `StandaloneWelcome`. Fila "Instalar" en `/cuenta/configuracion`.

### Reglas al tocar la PWA (para no romperla)

- **El SW NO corre en `next dev`** (a propósito: cachear en dev es un infierno de
  depuración). Para probarlo: `npm run build && npx next start`. **`npm run`, no
  `npx next build`**: el stamp del fallback offline se aplica en el hook
  `prebuild`, que npx no dispara, así que con `npx next build` el SW queda con el
  hash anterior y la actualización no se propaga.
- **Al cambiar cualquier archivo del SW, subir `SC_CACHE_VERSION`** en
  `public/sw.js` — **no** en `public/sw/config.js`, que es justamente el bug que
  se corrigió (el navegador compara los bytes del script principal, no los de los
  `importScripts`). Si no, `activate` no limpia los caches viejos.
  **La excepción es `offline.html`**: no necesita bump porque se versiona por su
  propio hash (`SC_OFFLINE_URL`, ver `docs/PWA.md`) y `activate` borra las
  revisiones viejas.
- **No cachear `/api/*` ni Supabase.** Es la prioridad del dueño: mejor fallar y
  mostrar `OfflineState` que mostrar catálogo/listas desactualizadas.
- Los módulos del SW comparten un scope global (`importScripts`): cada uno va
  envuelto en IIFE para no colisionar `const` entre archivos.
- **Lighthouse ya no tiene categoría PWA** (eliminada en v12). Verificar
  instalabilidad en DevTools → Application → Manifest / Service Workers.

### Limitaciones de iOS (no son bugs — no prometer fixes)

- Safari **no** soporta `beforeinstallprompt`: en iPhone el banner solo da
  instrucciones ("Compartir → Agregar a inicio"), no instala con un botón.
- iOS ignora casi todo el manifest (display, theme_color, shortcuts, orientation):
  eso se cubre con meta `apple-*` y los 18 splash a mano.
- **Instalar en iOS crea un contexto de storage nuevo**: se pierden plataformas,
  tema y sesión de Safari. Por eso `StandaloneWelcome` da la bienvenida y manda a
  elegir plataformas en el primer arranque. Si alguien reporta "se borró todo al
  instalar", es esto, no un bug.
- Los screenshots del manifest (`public/screenshots/`) son placeholders branded;
  reemplazables por capturas reales sin tocar el manifest.

## Cómo levantar en local

```bash
cp .env.local.example .env.local   # completar TMDB_READ_TOKEN + Supabase; Upstash opcional
npm install
npm run dev
```

Antes de dar por bueno un cambio: `npx tsc --noEmit` y, si el cambio toca algo
grande, `npx next build` (puede fallar solo por fuentes de Google si no hay
red — no es indicativo de error real en ese caso).

## Convenciones a mantener

- Todo el texto de la UI en español rioplatense.
- **Toda fecha se calcula en hora argentina, nunca en UTC.** El "día" de esta
  app es el día argentino. `new Date().toISOString().slice(0,10)` está prohibido
  para decidir qué día es hoy: devuelve la fecha UTC y a partir de las 21:00
  locales ya cuenta como mañana. La forma correcta es
  `toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" })`,
  que devuelve `YYYY-MM-DD` ya local (ver `dailySeed()` en `lib/cache.ts`).
  Esto no es un detalle: **todos los bugs de fecha de este proyecto caen entre
  las 21 h y la medianoche**, que es exactamente la franja en la que la gente
  abre la app para elegir qué ver. La excepción son los formatos que un estándar
  externo exige en UTC, como el `DTSTAMP` de un `.ics`.
  Para **medir** algo que rota por día: `YUMP_FECHA=2026-08-15` clava `hoyAR()` y
  con eso toda la rotación (solo fuera de producción, y solo cuando nadie pasó
  una fecha explícita). No clava el catálogo de TMDB, que se reordena solo — ver
  `docs/MANTENIMIENTO.md` 8.c antes de leer un diff contra una foto vieja.
- Sin CSS-in-JS ni styled-components: todo en `app/globals.css`, clases planas
  reusando las que ya existen antes de inventar una nueva.
- `lib/enrich.ts` es el único lugar que debería tocar Supabase/TMDB juntos.
  Las rutas API son finas: parsean query params y llaman una función de `enrich.ts`.
- Tipos de UI (`UITitle`, `UITitleDetail`, `UIPerson`) son el contrato estable
  que consume toda la capa de componentes — si agregás un campo nuevo del lado
  de datos, agregalo ahí primero.
