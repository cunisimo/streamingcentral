# «Yump Play»: diseño funcional, prototipo y plan

Documento del área de entretenimiento **«Yump Play»** (antes «Jugá con Don Tito»; el dueño
aprobó el diseño del prototipo el 21/11/2026 con ese único cambio de nombre). Don Tito sigue
como anfitrión y el premio sigue siendo el «Don Tito de Oro». El estado del proyecto
vive en [`ESTADO.md`](ESTADO.md). Este archivo contiene las reglas, las propuestas y el
plan de esta funcionalidad.

- **Rama:** `diseno/juga-con-don-tito`, creada desde `origin/main` = `25763cf` (fetch del
  21/11/2026). Worktree: `wt-juga-don-tito`.
- **Qué hay:** este documento y un prototipo estático con datos ficticios en
  [`docs/yump-play/prototipo/`](yump-play/prototipo/).
- **Qué NO hay:** backend, migraciones, rutas de la app, cambios en `app/`, `components/`,
  `lib/`, `android/` ni `public/`. Tampoco hubo merge, deploy ni AAB. El prototipo no se
  incluye en el build de Next porque vive en `docs/`.
- **Convención:** **[ACORDADO]** son reglas del dueño (pedido del 21/11/2026).
  **[PROPUESTA P-xx]** y **[DECISIÓN D-xx]** están pendientes de aprobación.
  **[HALLAZGO]** es algo comprobado en el código o en Git.

---

## 1. Cómo abrir el prototipo

Opción A, sin instalar nada: doble clic en `docs/yump-play/prototipo/index.html`.
Funciona desde el disco, porque no usa módulos ni `fetch`.

Opción B, con servidor local, sin dependencias:

```powershell
node "D:\DESARROLLO\stream central\wt-juga-don-tito\docs\yump-play\prototipo\servir.mjs"
```

Después abrí `http://localhost:3150`. En el Code tab también existe la configuración
`yump-play-prototipo` en `D:\DESARROLLO\stream central\.claude\launch.json`.

La fuente Plus Jakarta Sans se carga desde Google Fonts. Sin red, el prototipo usa la
fuente del sistema.

**Barra de revisión** (la franja negra de arriba, que no es parte del diseño):

- Saltar a cualquier pantalla.
- Cambiar la sesión entre *con tu cuenta*, *con otra cuenta* y *sin sesión (invitado)*.
  Se puede cambiar en plena partida.
- Elegir el desafío: *#47 · hoy* o *#48 · mañana*, para comprobar que el bloqueo es por
  desafío.
- Elegir si hay tanda o *sin tanda nueva*. «Ya jugado» dejó de ser un selector: sale de
  jugar de verdad.
- **Competitiva en otro dispositivo:** simula que tu cuenta ya empezó el desafío en otro
  teléfono, con 1 de 5 respondida.
- **Borrar datos del dispositivo:** simula datos locales borrados u otro dispositivo, que
  es la limitación aceptada. **Reiniciar intentos** vacía el dispositivo y el servidor
  simulados.
- Una línea que muestra qué guardan el dispositivo y el servidor simulado.
- Cambiar el plazo por pregunta: 20 s, que es la propuesta, o 15, 25, 30 y 8 s. El de
  8 s sirve para provocar el tiempo agotado.
- Activar los modos *escritorio*, *tema claro* y *movimiento reducido*. El prototipo
  **abre en modo oscuro**, como la app; el tema claro queda sólo para revisar. El modo de
  movimiento reducido también respeta la preferencia del sistema.

**Recorrido sugerido:**

1. Home → bajar hasta los banners → «Yump Play», debajo de «Ruleta Yump».
2. Trivia diaria → Empezar → jugar las 5 preguntas (teclas 1–4 o A–D). Probá dejar correr
   el reloj en una, y recargar la página en medio de una pregunta: sigue el mismo intento
   con el mismo reloj.
2b. Intentos del invitado (sección 11.6): sin sesión → «Jugar como invitado» → en el medio,
   pasar a «Con tu cuenta» → terminar → volver a la trivia.
3. Resultado → «Revisar mis respuestas» → ficha → Compartir.
4. Ranking → Don Tito de Oro → Vitrina.
5. Mis grupos → Crear grupo → Administrar → Simular invitación recibida.
6. Panel: calendario → tanda → pregunta.

⚠️ **El reloj del prototipo es local.** Sirve para probar el ritmo de 20 s, no valida nada.
Las respuestas correctas están en `datos.js` a la vista. En la implementación, el servidor
fija los plazos y corrige, y la solución nunca viaja antes de responder (sección 7).

---

## 2. Alcance de esta etapa

| Entra en la primera entrega del área | Fuera de esta entrega |
|---|---|
| Trivia diaria, ranking general mensual de la trivia, Don Tito de Oro y grupos privados | Mundial por votaciones, juego de imagen por cuadrantes, otros juegos y un motor genérico de juegos |
| Panel editorial para preguntas y tandas (en esta etapa, sólo boceto) | Banco real de preguntas, automatización e IA. «¿Sabías que?» sigue con carga manual |
| Diseño compatible con juegos futuros: portada en lista, navegación por juego y grupos reutilizables | Chat, puntuaciones personalizadas, imágenes subidas, premios materiales, monedas y compras |

---

## 3. Reglas acordadas (dueño, 21/11/2026)

### 3.1 Área y accesos [ACORDADO]

- El área se llama «Yump Play». Tiene varios juegos y ayuda a descubrir películas
  y series.
- ~~Hay un acceso visible cerca de la parte superior del Home y un acceso permanente desde
  el menú general.~~ **Corregido por el dueño (21/11/2026, revisión de UI):** el único
  acceso es un banner **inmediatamente debajo de «Ruleta Yump»**, con la misma línea visual
  de los tres banners existentes, ícono de joystick, título «Yump Play» y bajada
  «Trivias, desafíos y mucho más para poner a prueba tu lado cinéfilo.», visible en
  escritorio y oculta en celular (por tamaño de pantalla, segunda corrección del 21/11). **No hay menú nuevo, ni tarjeta sobre el
  «6 para hoy», ni otra navegación.** No se agrega un botón al navbar inferior y el resto
  del Home no se rediseña.
- La app usa **modo oscuro por defecto** (informado por el dueño); el área se diseña sobre
  ese tema.
- Se diseña primero para celular y después se adapta a escritorio. La identidad es la de
  un concurso de cine, con Don Tito como anfitrión.
- La portada muestra sólo los juegos disponibles, sin tarjetas bloqueadas ni anuncios sin
  fecha. Tiene que poder crecer sin rehacerse.
- Cada juego tiene su propia entrada, instrucciones y recorrido. Los juegos comparten la
  identidad visual y, cuando corresponda, las cuentas y los grupos. **No comparten
  puntuación, rankings ni premios.**
- Las animaciones no consumen tiempo de respuesta. Se respetan el contraste, la navegación
  por teclado y el movimiento reducido.

### 3.2 Trivia [ACORDADO]

- Hay una tanda diaria de **5 preguntas**, igual para todos. Cada pregunta tiene **4
  opciones** y **una sola correcta**.
- El desafío cambia a la **medianoche de Argentina**.
- Las preguntas se responden de forma consecutiva. Al responder se pasa a la siguiente,
  **sin revelar si acertó** y sin explicación intermedia. **No se vuelve atrás.**
- El tiempo incluye **todas** las preguntas, correctas e incorrectas. Las cargas y
  animaciones entre preguntas quedan fuera del tiempo.
- El plazo inicial propuesto es de **20 s por pregunta**, todavía sin validar jugando. Si se
  agota, la pregunta cuenta como incorrecta, suma el plazo completo y se pasa a la
  siguiente.
- Equivocarse no elimina al jugador.
- Cuenta sólo el **primer intento competitivo** de cada desafío. El archivo se puede jugar,
  pero no suma al ranking.
- No hay puntos por rachas ni por participar.

### 3.3 Invitado y cuenta [ACORDADO]

- Se puede jugar sin registrarse. Para el ranking y los grupos hay que **iniciar sesión
  antes de empezar**.
- Una partida de invitado no se convierte después en competitiva.
- Antes de empezar se explica qué se guarda y si la partida cuenta.
- Los resultados de invitado quedan en el dispositivo y no se presentan como verificados.

**Intento diario del invitado (regla confirmada por el dueño el 21/11/2026, reemplaza el
simple aviso de la versión anterior de P-10):**

- Como invitado hay **un intento diario en ese navegador o instalación**. Con cuenta, un
  intento competitivo por desafío, controlado por el servidor entre dispositivos.
- Si una persona empezó la trivia del día como invitado, iniciar sesión después **no le
  permite comenzar otro intento** de ese mismo desafío. La partida de invitado no se
  convierte en competitiva.
- Si inició como invitado y después inicia sesión en ese mismo entorno, puede **continuar
  ese intento como no competitivo** o consultar el resultado si ya terminó.
- **El bloqueo se registra al iniciar la partida**, no al terminar, para que no se pueda
  reiniciar después de ver preguntas.
- Cerrar, recargar, cerrar sesión o iniciar sesión **no reinicia el intento ni el reloj**
  de la pregunta en curso. El bloqueo local del invitado se mantiene al cambiar de sesión o
  de cuenta en ese entorno.
- Si la cuenta ya tenía una partida competitiva iniciada, **recupera esa partida original**,
  sin crear otra ni sobrescribirla con la del invitado.
- El archivo sigue disponible para jugar sin competir.
- Textos acordados:
  - Antes de empezar como invitado: «Jugás sin competir. Si empezás como invitado, este
    desafío no sumará al ranking aunque después inicies sesión.», con dos acciones:
    «Iniciar sesión y competir» y «Jugar como invitado».
  - Si ya jugó como invitado y luego inicia sesión: «Ya jugaste este desafío como invitado.
    Podés revisar tu resultado y competir en el próximo desafío.»
- **Limitación aceptada:** un invitado que borra los datos locales o usa otro dispositivo
  no se reconoce. Sin identificación invasiva del dispositivo ni bloqueos por IP. El
  control local **no es una garantía contra todas las trampas** y no se presenta como tal.
- **Aprobadas también el 21/11/2026** (las dos que se propusieron como interpretación):
  - Después de iniciar una partida competitiva en un dispositivo, cerrar sesión no habilita
    un intento como invitado para ese mismo desafío. Otra cuenta puede competir con su
    propio intento.
  - La eliminación de una cuenta no borra el bloqueo local del invitado ni habilita un
    intento adicional. El registro local contiene únicamente lo necesario para controlar el
    intento, sin datos personales de la cuenta eliminada.

### 3.4 Resultado [ACORDADO]

- Muestra los aciertos sobre 5 y el tiempo total con las incorrectas incluidas.
- Muestra la posición mensual si corresponde.
- Incluye una placa para compartir con un enlace, sin revelar respuestas.
- Resume las 5 respuestas: acierto, error o tiempo agotado.
- Se puede desplegar la respuesta correcta y una explicación breve.
- Incluye enlaces a las fichas.
- Nada de esto interrumpe la partida.

### 3.5 Ranking general mensual [ACORDADO]

1. Ordena por **más aciertos acumulados** en el mes.
2. A igualdad, gana el **menor tiempo total acumulado** de las partidas competitivas,
   incluidas las preguntas incorrectas. No se reemplaza por el tiempo de los aciertos,
   por promedios ni por bonificaciones.

- Muestra la cantidad de partidas como contexto.
- Muestra los primeros puestos y la posición propia.
- Usa el nombre público y el avatar, nunca el correo.
- Se reinicia cada mes según la hora argentina y conserva los resultados históricos.
- Un **empate exacto comparte posición y premio**.
- La racha es un reconocimiento personal por completar desafíos y no afecta el ranking.
  Los días sin desafío no la cortan.

### 3.6 Don Tito de Oro [ACORDADO]

- Lo recibe el ganador mensual del **ranking general de la trivia**.
- Incluye un trofeo digital con la ilustración, una insignia permanente con mes y año,
  un lugar en la vitrina y una tarjeta para compartir.
- Es permanente. No hay premios materiales, monedas, compras ni ventajas en juego.

### 3.7 Grupos privados [ACORDADO]

> 🔴 **REEMPLAZADO (dueño, 26/11/2026 noche):** los grupos permanentes quedan **fuera** de la
> etapa 3. Se crea directamente un **torneo** y se invita a ese torneo. Lo vigente está en
> [`YUMP-PLAY-ETAPA3.md`](YUMP-PLAY-ETAPA3.md) y en §24. Esta sección queda como antecedente.


- Hay **una sola partida diaria por usuario**, y su resultado cuenta en el ranking general
  y en todos sus grupos. No se crean partidas por grupo ni se copian resultados.
- Cada grupo tiene un nombre y un ícono predeterminado. No hay imágenes subidas.
- Se invita con un **enlace privado renovable**. Hace falta una cuenta de Yump.
- Límites iniciales:
  - **50 integrantes** por grupo.
  - **3 grupos creados** por usuario.
  - **Pertenencia a 5 grupos** como máximo.
- El administrador puede renombrar el grupo, cerrar las inscripciones, quitar integrantes
  y transferir la administración. Cualquier integrante puede abandonar el grupo.
- Al entrar, cuenta el **acumulado general del mes en curso**, y se explica antes de
  confirmar el ingreso.
- Rigen las mismas reglas de aciertos y tiempo.
- Los grupos permanecen entre meses y conservan a sus campeones.
- «Campeón de [grupo] · Mes» es un reconocimiento distinto del Don Tito de Oro.
- No hay chat ni reglas personalizadas.
- **Torneos dentro del grupo (definición del dueño, 23/11/2026):** el creador podrá organizar
  torneos de 7 días, 15 días o un mes completo. Son distintos del grupo persistente y tienen
  puntos abiertos: ver **§16.3**. La regla del acumulado del mes NO se les aplica sola.

### 3.8 Contenido [ACORDADO]

- El panel permite cargar las preguntas y sus 4 opciones, marcar la correcta y agregar
  una explicación y una fuente.
- Permite vincular películas y series, y preparar, revisar y programar las tandas.
- Muestra los días sin tanda lista.
- Si no hay tanda nueva, se informa con honestidad y se ofrece el archivo. **Nunca se
  presenta contenido repetido como nuevo.**

### 3.9 Restricciones técnicas [ACORDADO]

- Se usan Next.js, Supabase, las cuentas, los avatares y la capacidad de compartir que ya
  existen.
- Sin servicios pagos nuevos y sin dependencia nueva de Upstash.
- Sin actualizaciones constantes de rankings en segundo plano.
- No se promete costo cero sin medir.
- El servidor valida las respuestas, los plazos y los puntajes, impide intentos
  competitivos duplicados y no expone las soluciones pendientes.

---

## 4. Diseño funcional (lo que muestra el prototipo)

### 4.1 Arquitectura del área: tres niveles

```
Yump Play (portada)              ← navegación del ÁREA: Juegos · Mis grupos · Vitrina
 ├─ Trivia diaria                ← navegación del JUEGO: Desafío de hoy · Ranking del mes ·
 │    ├─ previa → partida → resultado        Don Tito de Oro · Archivo · Cómo se juega
 │    └─ ranking, premio, archivo, reglas
 ├─ (futuro) Mundial             ← tendría su propia navegación, ranking y premio
 └─ (futuro) ¿Quién es?
```

- **La portada es una lista de juegos disponibles** (`D.juegos.filter(disponible)` en el
  prototipo). Sumar un juego significa sumar un elemento a la lista. La grilla pasa de una
  columna en celular a `auto-fill` en escritorio, así que no queda atada a dos tarjetas.
- **La navegación del área es transversal:** Juegos, Mis grupos y Vitrina. La vitrina se
  agrupa **por juego** («Trivia diaria · Don Tito de Oro»). Un juego futuro agrega su
  propio bloque, con su propio premio.
- **Cada juego tiene su navegación interna.** La de la trivia no se reutiliza para el
  Mundial.
- **Los grupos son del área, no de la trivia.** En la tarjeta del grupo, la clasificación
  muestra de qué juego es («Trivia diaria»). Un juego futuro agregaría una pestaña de
  clasificación por juego dentro del grupo, sin mezclar puntajes (ver 7.5).

### 4.2 Accesos

**Vigente (revisión de UI del 21/11/2026):**

- **[ACORDADO] Un banner debajo de «Ruleta Yump».** En `components/CatalogView.tsx` el
  orden es `RuletaBanner` («¿No sabés qué ver?»), `CrearSalaEntrada` («Yumpeá») y
  `DesempateBanner` («Ruleta Yump»), seguidos de `UpcomingSection`. El acceso nuevo va
  entre `DesempateBanner` y `UpcomingSection`.
  - Reusa `.dsmp` / `.dsmp-banner` (mismas medidas, padding, gradiente, borde, sombra y
    botón naranja). Como Yumpeá, es un **enlace** a su pantalla, no un acordeón.
  - Ícono 🎮. **[HALLAZGO]** Yump **no tiene biblioteca de íconos**: los tres banners usan
    emoji (🎲, 🍿, 🍀) en `.dsmp-banner-ico`, y los SVG del resto de la app están escritos a
    mano. El joystick como emoji es el mismo tratamiento.
  - Texto del botón: «Jugá» con flecha a la derecha **[ACORDADO con el diseño, 21/11]**.
    Los otros dicen «Probá», «Hacé match» y «Jugátela».
- **[ACORDADO, corrección del 21/11/2026] La bajada depende del tamaño de pantalla, no de
  si es navegador o app nativa.** Escritorio: se ve. Celular: se oculta, también en un
  navegador móvil; se conservan el ícono, el título y el botón.
  - Es el comportamiento de «¿No sabés qué ver?» y «Ruleta Yump»: `.dsmp-banner-sub` con
    `@media(max-width:560px){display:none}` en `app/globals.css`, que además baja el padding
    del banner a 14 px. En la implementación alcanza con un `<span className="dsmp-banner-sub">`
    **sin** `ES_NATIVO` ni clase especial.
  - Consecuencia: en la app Android en un teléfono no se ve, por ancho; en una tablet de
    más de 560 px sí se vería, igual que las bajadas de esos dos banners.
  - **Regla retirada:** ~~seguir el criterio de Yumpeá (`!ES_NATIVO` + `MEDIA_ESCRITORIO`)~~.
    Yumpeá no cambia: su bajada sigue con ese criterio propio.
  - En el prototipo: el marco de celular la oculta y el de escritorio la muestra; además el
    CSS trae la misma regla `max-width:560px` para cuando se abre en un teléfono real.
- **[HALLAZGO] Tema por defecto en el código.** `app/layout.tsx` (`THEME_INIT_SCRIPT`) y
  `components/ThemeContext.tsx` toman lo guardado en `sc:theme` y, si no hay nada, la
  preferencia del sistema (`prefers-color-scheme`). El dueño informa que la app usa modo
  oscuro por defecto; el área se diseñó oscura y **funciona en los dos temas**. Forzar
  oscuro para quien no eligió sería un cambio aparte de esta etapa.

**Retirado (no aprobado por el dueño):**

- ~~[DECISIÓN D-01] Menú general con botón ☰ en la TopBar~~ y su alternativa del casillero
  en Mi cuenta. No se reemplaza por otra navegación.
- ~~[DECISIÓN D-02] Tarjeta compacta entre la TopBar y el «6 para hoy»~~.
- El hallazgo que motivó D-01 sigue siendo cierto (Yump no tiene menú general), pero ya no
  hay nada que resolver: el acuerdo de un acceso permanente por menú quedó sin efecto.

### 4.3 Pantallas del prototipo

| Pantalla | Qué resuelve |
|---|---|
| Home (representación) | Los tres banners existentes y el nuevo debajo de «Ruleta Yump»; el resto del Home queda igual |
| Portada del área | Hero con Don Tito y el teléfono, tarjeta del juego con su arte, tus grupos y el último Don Tito de Oro |
| Trivia: entrada | Header de la trivia y una «entrada de cine» con el desafío de hoy (*sin jugar*, *ya jugado*, *sin tanda*); anticipo del ranking, racha y premio en juego |
| Cómo se juega | Las reglas acordadas en lenguaje de jugador |
| Previa | Sin sesión: el aviso acordado y «Iniciar sesión y competir» / «Jugar como invitado». Con sesión: qué se guarda y que es el único intento. Si el desafío ya tiene intento en ese entorno o en la cuenta, no hay previa: se ve la partida en curso o el resultado |
| Partida | Progreso 1/5, reloj circular, enunciado grande y 4 opciones A–D. El entreacto entre preguntas no corre el reloj |
| Resultado | Aciertos y tiempo como protagonistas (dos marcadores grandes), puntitos por pregunta, posición, racha, confeti y «Revisar mis respuestas», que lleva al resumen desplegable con la correcta, la explicación y la ficha. Grupos donde cuenta |
| Placa | Aciertos, tiempo y 🟩🟥⬜ en orden, sin respuestas, con enlace al desafío |
| Ranking | Selector de mes, podio, top 10 con aciertos, tiempo y partidas, empate «=», y tu puesto fijo abajo |
| Don Tito de Oro | Trofeo, qué incluye, insignia en el perfil y diferencia con la insignia de grupo |
| Vitrina | Ganadores por mes, agrupados por juego, con el caso de empate |
| Archivo | Desafíos anteriores en modo práctica, sin ranking, grupos ni racha |
| Mis grupos | Lista con tu puesto, límites usados, crear grupo e invitación |
| Crear grupo | Nombre (32 caracteres) y 10 íconos predeterminados |
| Invitación | Qué pasa al entrar: el acumulado del mes, qué ven los demás y los estados de error del enlace |
| Clasificación de grupo | Misma tabla y reglas; quien no jugó en el mes aparece sin puesto; campeones del grupo |
| Administrar grupo | Renombrar, copiar y renovar el enlace, abrir o cerrar inscripciones, quitar, transferir; salir pide transferir antes |
| Partida interrumpida | La propuesta P-03 hecha pantalla |
| Panel: calendario, tanda, pregunta | Boceto editorial (sección 6) |

### 4.4 Criterios visuales aplicados (revisión 2, 21/11/2026)

- **Modo oscuro por defecto.** Tokens de `[data-theme="dark"]` de Yump (`--bg #0F0E13`,
  `--surface #1C1B22`, `--surface-2`, líneas, `--accent`, `--gradient-yump`, radios y
  Plus Jakarta Sans). Los botones principales usan el gradiente de marca; el **oro** queda
  para el premio. Los chips activos de la navegación interna son naranjas. El tema claro
  sigue funcionando.
- **Las ilustraciones preparadas son la composición** (sección 8): hero de la portada, arte
  de la tarjeta del juego, header de la trivia, cabeceras con el fondo y Don Tito recortado,
  trofeo en el premio, la vitrina y el ranking. Nunca hay texto encima del texto que trae
  una imagen.
  - **Portada en celular:** fondo + Don Tito con teléfono + título y bajada de la
    interfaz. **Sin botón** (corrección del 21/11): los juegos tienen su acceso debajo; el
    botón para iniciar la trivia vive en su tarjeta y en su propio recorrido. El `header juga con don tito` trae su propio texto, que a 375 px quedaría
    ilegible (≈10 px), así que ahí no se usa.
  - **Portada en escritorio:** ese header entero (2:1, `object-fit: contain`, sin recorte)
    y debajo, fuera de la imagen, sólo el título.
  - **Trivia:** el header de la trivia arriba (celular) o a la izquierda (escritorio), y la
    entrada de cine con troquel debajo o al lado.
- **La partida sigue siendo la pantalla más sobria:** sin ilustraciones, enunciado de 22 a
  29 px, opciones de 62 px de alto como mínimo, progreso en cinco segmentos con «n de 5» y
  un reloj con número y «seg». Rojo en los últimos 5 s y anuncio único «Quedan 5
  segundos». Se agregó un botón para salir (en la app pediría confirmación; P-01).
- El reloj arranca **dos cuadros después de pintar** la pregunta. El entreacto (900 ms, o
  350 ms con movimiento reducido) y la marca de la opción elegida (180 ms) quedan fuera del
  tiempo.
- **Ranking:** podio con escalones oro, plata y bronce, y el **trofeo transparente chico al
  costado del avatar del primero**, con el recurso y el tratamiento de la vitrina (sin
  círculo, fondo ni marco extra). Las posiciones van en **círculos de 30×30 px** con
  medidas explícitas y sin encogerse (`.pos-c`, letra más chica con 2 y 3 cifras), oro,
  plata y bronce en los tres primeros y naranja en la tuya, en el resumen de la trivia, el
  ranking del mes y los grupos; el nombre ocupa el espacio y los aciertos van a la derecha; tu fila con borde naranja; tu puesto en una barra fija con
  el gradiente de marca.
- **Don Tito de Oro:** el trofeo preparado, grande y con brillo (quieto con movimiento
  reducido); la insignia del perfil usa el mismo trofeo en miniatura.
- **Grupos:** las mismas tarjetas oscuras, ícono del grupo en un azulejo violeta, puesto en
  un recuadro (oro si vas primero), vista previa del grupo mientras se crea e invitación con
  Don Tito.
- **Teclado:** opciones como botones reales y teclas 1–4 / A–D; foco al enunciado en cada
  pregunta y al título en cada pantalla; Escape cierra la placa; el resumen usa
  `aria-expanded` y `aria-controls`; «Revisar mis respuestas» lleva el foco a la lista.
- Los emojis quedan donde Yump ya los usa: el ícono del banner, los íconos de grupo y los
  🟩🟥⬜ del texto para compartir. El resto de los íconos del área son SVG de trazo.
- **[HALLAZGO] Prueba en navegador** (Chromium del Code tab, 21/11, revisión 2):
  - Abre en oscuro sin tocar nada (`data-theme="dark"`, fondo `rgb(15, 14, 19)`).
  - Home: no hay botón ☰ ni tarjeta sobre el hero; el orden de banners es «¿No sabés qué
    ver?», «Yumpeá», «Ruleta Yump», «Yump Play».
  - **Correcciones del 21/11 (segunda tanda):** bajada oculta en el marco de celular y en un
    viewport real de 375 px (también con el marco de escritorio), visible a 1300 px, con
    ícono, título y botón visibles; hero de la portada sin botones en celular y
    escritorio; trofeo del podio de 40 px sin fondo, borde ni radio; todas las posiciones
    miden 30×30 con 1, 2 y 3 cifras («123», la posición propia de los datos de prueba) y el
    número entra.
  - Celular (marco de 390 px): 19 pantallas × con y sin cuenta × 3 estados del día, sin
    desborde horizontal ni imágenes rotas.
  - Escritorio (viewport de 1300 px): las mismas combinaciones, sin desborde.
  - Partida completa con teclado: 4/5, resultado y lista de respuestas correctos.
  - Consola sin errores.
  - **No probado:** lector de pantalla real, dispositivo Android, Safari y contraste
    medido con herramienta.

---

## 5. Consecuencias de las reglas y casos sin definir

La fórmula (aciertos y, a igualdad, menor tiempo total) **no se cambia**. Estos son sus
efectos, para que se decidan con conocimiento:

1. **El ranking premia la constancia.** Quien juega los 30 días acumula más aciertos
   posibles que quien juega 20. Es coherente con un ranking «del mes», y la columna de
   partidas lo explica.
2. **A igualdad de aciertos, jugar más partidas penaliza.** Cada partida suma tiempo. Entre
   dos jugadores con 90 aciertos, el que los logró en 18 partidas suele tener menos tiempo
   que el que necesitó 22, y le gana. Es razonable, porque fue más eficiente, pero conviene
   saberlo: una partida extra con 0 aciertos sólo resta.
3. **Un abandono no puede abaratar el tiempo.** Si una partida abandonada no sumara tiempo,
   abandonar al ver una pregunta difícil convendría más que responder mal. P-01 lo cierra.
4. **El empate exacto depende de la precisión.** Con milisegundos, dos tiempos casi nunca
   coinciden, salvo en casos degenerados como el de todas agotadas. Hay que definir la
   unidad de comparación. P-07 propone décimas medidas por el servidor, que es lo que se
   muestra.
5. **Invitado → cuenta en el mismo día.** Las respuestas se ven al terminar. Alguien puede
   jugar como invitado, ver las correctas, iniciar sesión y hacer 5/5 competitivo. Lo mismo
   pasa si un amigo que ya jugó le pasa las respuestas. **No hay forma técnica de impedir
   la colusión** sin postergar la revelación de respuestas, y eso contradice lo acordado.
   **Resuelto en parte el 21/11/2026** (regla de 3.3 y P-10): en el mismo navegador o
   instalación, quien empezó como invitado ya no puede competir en ese desafío. Siguen
   abiertos, y aceptados por el dueño, el otro dispositivo o navegador, los datos locales
   borrados y el amigo que pasa las respuestas.
6. **Los meses tienen distinto máximo:** 30 o 31 días, menos los días sin tanda. Es igual
   para todos dentro del mes, así que no afecta la justicia del ranking, pero los
   históricos no se comparan entre meses.
7. **Entrar a un grupo a fin de mes con un gran acumulado** puede desplazar a sus campeones
   de un día para el otro. Es la consecuencia directa de la regla acordada y se explica
   antes de entrar.
8. **Racha y días sin tanda.** Se acordó que no la cortan. Falta definir qué pasa con un día
   con tanda en el que el usuario empezó y abandonó. P-08 lo propone.

---

## 6. Propuestas pendientes de aprobación

> Nada de esta sección está decidido. Cada punto trae una recomendación y su motivo.
> **La aprobación del diseño visual (21/11/2026) NO aprueba estas propuestas** (lo aclaró el
> dueño). Las que bloquean la etapa 1 están reunidas, con recomendación y consecuencia, en
> la sección 11 para resolverlas en una sola revisión.

### P-01 Abandono y partidas incompletas

- **La partida competitiva se consume al entregarse la primera pregunta,** no al tocar
  «Empezar». Así se evita que alguien mire la pregunta 1 y se arrepienta.
- **Toda pregunta entregada y sin respuesta vale como tiempo agotado:** incorrecta y con el
  plazo completo sumado. Una pregunta no entregada (porque abandonó antes) también se
  cierra como agotada cuando vence la partida.
- **Efecto mensual:** una partida abandonada suma lo que respondió más los plazos completos
  de lo que faltó. Cuenta como partida disputada. Así abandonar nunca conviene más que
  responder.
- **Vencimiento de la partida:** al cierre del desafío (P-04), las preguntas pendientes se
  cierran como agotadas y la partida se marca `cerrada_por_plazo`.

### P-02 Desconexiones, respuestas sin confirmación y reintentos — ACTUALIZADA CON P-07 (22/11/2026)

La parte que toca el tiempo y la atomicidad quedó **aprobada** con P-07 (22/11). El resto de
esta propuesta sigue pendiente como estaba.

- Cada respuesta lleva un **`id_intento`** (uuid) generado por el cliente al tocar la opción.
  Es el mismo patrón de `versiones_intento_unico` en las reseñas.
- **La elección y su tiempo se fijan de forma atómica**, con una sola sentencia
  condicionada (P-07, punto 3).
  - Un reintento con el mismo id y la misma opción devuelve lo guardado (`recuperada`),
    también después del vencimiento.
  - Otro id u otra opción devuelve `ya_respondida` con lo guardado y no cambia nada.
  - Sin respuesta fijada y fuera de plazo devuelve `fuera_de_plazo` y no registra nada nuevo.
- **Lo que vale es lo que el servidor fijó.** El cliente reintenta en silencio hasta 3 veces
  (a los 0,2, 0,5 y 1 s) con el mismo id y la misma opción. **No hay gracia**: si ningún
  envío empieza a ejecutarse a tiempo, la pregunta queda agotada.
- **Respuesta enviada sin confirmación:** al reconectar se consulta `trivia_estado(partida)`
  y se muestra lo que el servidor guardó. Nunca se asume.
- **La pregunta siguiente no viene en la respuesta.** Se pide con `trivia_entregar` al
  terminar la pausa, y pedirla de nuevo devuelve la misma con el mismo reloj (P-07,
  punto 2).
- Mientras espera la confirmación, la elección queda bloqueada y se ve «Enviando tu
  respuesta…» (P-07, punto 5).

### P-03 App cerrada o en segundo plano durante una pregunta

- **El plazo corre en el servidor.** Pasar a segundo plano no lo pausa: pausarlo dejaría
  buscar la respuesta afuera.
- Al volver dentro del plazo, la pregunta sigue con el **tiempo que le queda**, calculado
  por el servidor.
- Al volver con el plazo vencido, la pregunta se cierra como agotada y aparece «Tenés una
  partida en curso» (pantalla del prototipo), que ofrece seguir con la siguiente. **La
  siguiente se entrega recién cuando el usuario la pide**, así no se le vence otra mientras
  la app está cerrada.
- La pantalla de previa ya lo advierte: «si cerrás la app, el reloj sigue».

### P-04 Cambio de día o de mes durante una partida

- **La partida pertenece al desafío con el que empezó**, aunque termine pasada la
  medianoche.
- **El cierre del desafío es a las 00:30 del día siguiente** (hora argentina). Desde ahí no
  se entregan preguntas de ese desafío y las pendientes se cierran como agotadas. Media hora
  sobra para una partida de unos 2 minutos.
- **Una partida empezada el último día del mes cuenta en ese mes** aunque termine el día 1.
  El mes de una partida es el de la fecha de su desafío, nunca el del reloj al terminar.
- A partir de las 00:00 la portada ya muestra el desafío nuevo. Quien tenga una partida
  vieja abierta la ve como «partida en curso del desafío #N» hasta las 00:30.

### P-05 Preguntas incorrectas o anuladas

- Una tanda publicada **no se edita.** Si una pregunta resulta errónea o ambigua, el panel
  la **anula** con un motivo obligatorio.
- **Efecto de una pregunta anulada:**
  - Se excluye para todos de los aciertos y del tiempo. Es neutral: no regala un acierto a
    quien se equivocó ni castiga a quien acertó.
  - La partida pasa a tener 4 preguntas válidas, y el resultado muestra «1 pregunta
    anulada» con el motivo.
  - Se recalculan los agregados mensuales de los afectados, una sola vez y en una
    transacción.
- Si **la respuesta marcada como correcta era otra**, también se anula. No se corrige a
  posteriori, porque la gente eligió en base a lo que había.
- **Plazo:** se puede anular hasta el **cierre oficial del mes** (P-06). Después, el mes
  queda congelado.

### P-06 Cierre mensual y entrega del premio

- **00:00 del día 1 (hora argentina):** empieza el mes nuevo y el anterior queda
  *provisorio*. El ranking viejo se ve con la marca «en revisión hasta el 2 a las 00:00».
- **00:00 del día 2:** cierre oficial. Una función idempotente, `trivia_cerrar_mes(mes)`,
  hace lo siguiente:
  - Congela el ranking.
  - Otorga el **Don Tito de Oro** al primero, o a todos si hay empate exacto.
  - Otorga «Campeón de [grupo]» en cada grupo con al menos 2 integrantes que hayan jugado.
  - Actualiza la vitrina.
  - Deja todo listo para que, al abrir la app, el ganador vea su trofeo.
- **Quién lo dispara:** un job de `pg_cron`. El proyecto ya usa `pg_cron` para el barrido de
  salas, sin servicio nuevo. Además, la primera lectura del ranking después de la hora de
  cierre lo dispara de forma perezosa, con candado (`pg_advisory_xact_lock`) si el job no
  corrió. La función es idempotente, así que correr dos veces no duplica premios.
- **Sin notificación push**, porque la app no tiene push. El premio se ve al entrar al área
  y en el perfil.

### P-07 Tiempo competitivo — APROBADA CON CONDICIONES (dueño, 22/11/2026)

**Estado:** el dueño aprobó la base el 22/11/2026:
- el tiempo lo controla el servidor;
- no hay descuentos de latencia ni gracia para respuestas nuevas fuera de plazo;
- **se acepta** que la conexión influya en el tiempo y que una respuesta enviada antes del
  vencimiento llegue tarde.

Sumó cinco condiciones, incorporadas abajo. Reemplaza la versión anterior, que usaba el
tiempo declarado por el cliente con 1,5 s de tolerancia y 3 s de gracia y fue rechazada.
**Fórmula acordada, sin cambios:** más aciertos y, a igualdad, menor tiempo total,
incluidas las incorrectas y las agotadas.

**Implementación local:** migración `026_trivia_partidas.sql` (sólo local), batería
`scripts/trivia/pruebas-local.mjs` y núcleos puros `lib/trivia/tiempo-nucleo.ts` y
`lib/trivia/reloj-nucleo.ts`. Resultados en 11.7.

#### 1. Qué instante registra la base, y qué no

La base **no ve la red**. Lo que puede registrar es el **inicio de ejecución de la función en
PostgreSQL**, y eso es lo que se llama «recepción» en este documento. Para que una llamada
de la app llegue a ese instante pasan, en orden:
1. la subida por la red del jugador;
2. la recepción en el gateway de Supabase y en PostgREST;
3. la espera por una conexión libre del pool;
4. el `BEGIN`, la carga de los claims del token y el `SET ROLE`;
5. la llamada a la función.

`clock_timestamp()` es **la primera sentencia** de la función. Todo lo anterior (1 a 4)
**cuenta en el tiempo del jugador**, porque no se puede separar sin confiar en el cliente.

Lo que pasa **después** de ese instante **no cuenta**: validar, esperar un bloqueo de fila
que tenga otra transacción, escribir y confirmar. La batería lo prueba con una espera forzada
de varios segundos (caso C3 de 11.7).

#### 2. Entrega de preguntas

- `trivia_entregar(partida, orden)` serializa por partida (`for update` sobre la fila de la
  partida). En la misma transacción guarda:
  - `entregada_en = clock_timestamp()`;
  - `vence_en = entregada_en + plazo`, con el plazo del desafío;
  - el orden de las opciones que verá el jugador.

  Devuelve el enunciado y las opciones, **sin la correcta**, más `vence_en` y la hora del
  servidor.
- **Pedir de nuevo una pregunta ya entregada devuelve la misma**: mismas opciones en el
  mismo orden, mismo `entregada_en` y mismo `vence_en`. **Nunca reinicia el reloj.**
- **No se adelantan preguntas futuras.** La siguiente se entrega sólo si la actual está
  respondida o ya venció. Pedir una más adelante que la siguiente se rechaza.
- `trivia_responder` **no** devuelve la pregunta siguiente. La app la pide al terminar la
  pausa, que no corre el reloj porque la pregunta todavía no está en el dispositivo.

#### 3. Primera respuesta: atómica, y lo que vale ante reintentos y concurrencia

- `trivia_responder(partida, orden, opcion, id_intento)` toma `t0 = clock_timestamp()` y
  fija la elección **con una sola sentencia**:
  `update … set estado='respondida', opcion_id, recibida_en=t0, id_intento where …
  estado='entregada' and t0 <= vence_en`.

  La elección y su tiempo quedan juntos o no queda nada. Si dos sentencias compiten por la
  misma fila, la segunda espera el bloqueo y, al reevaluar la condición después del
  `commit` de la primera (READ COMMITTED), ya no encuentra `entregada` y no escribe.
- **Quién gana:** la primera que logra fijarse, con **su propio** `t0`. Si dos llegan casi
  juntas, gana la que escribe primero, aunque su `t0` sea apenas posterior.
- **Respuestas posibles**, ninguna dice si se acertó:

  | Respuesta | Cuándo |
  |---|---|
  | `aceptada` | Se fijó ahora. |
  | `recuperada` | Ya estaba fijada con el mismo `id_intento` y la misma opción, aunque el reenvío llegue **después** del vencimiento. Devuelve lo guardado: la opción y `recibida_en`. |
  | `ya_respondida` | Estaba fijada con otro intento u otra opción. Devuelve la opción guardada y no la cambia. |
  | `fuera_de_plazo` | No había respuesta fijada y `t0 > vence_en`. No se registra nada nuevo: la pregunta queda agotada. |

- **Cerrar como agotada nunca le gana a una respuesta que empezó a tiempo.** El cierre
  formal de una pregunta vencida (`estado = 'agotada'`) se hace recién cuando pasó
  `vence_en + margen de cierre`.
  - El margen (10 s) es mayor que el `statement_timeout` de `authenticated` en Supabase
    (8 s): cualquier `trivia_responder` que haya empezado antes del vencimiento ya terminó.
  - Antes de ese margen, la pregunta vencida y sin respuesta habilita la siguiente, pero no
    se marca. El resultado final, si la última pregunta venció sin respuesta, espera ese
    margen: **hasta 10 s**, con «Confirmando resultado…» en pantalla y sin soluciones ni
    puntaje mientras tanto (12.5, caso R7).
  - ⚠️ **La garantía depende del límite de ejecución real.** En local está comprobado
    (8 s); en Producción **no**. Verificarlo es requisito previo a la migración remota
    (12.4).
- **Dos dispositivos con la misma cuenta y la misma partida:** las mismas reglas, porque
  la autoridad es la fila. La entrega se serializa por partida y la respuesta por fila.

#### 4. Precisión y desempate

- Se conservan los **tiempos originales del servidor** (`entregada_en`, `vence_en`,
  `recibida_en`, con microsegundos).
- **Tiempo de una pregunta:**
  - respondida (bien o mal): `recibida_en − entregada_en`;
  - agotada: el plazo completo, `vence_en − entregada_en`.
- **Total:** se suman primero los tiempos exactos de todas las preguntas válidas y **recién
  después** se redondea el total **hacia arriba a décimas**. Ese valor único se usa en el
  resultado, en la clasificación y en la pantalla.
- La suma se hace en microsegundos enteros, sin coma flotante. Lo hacen igual la función de
  la base (`trivia_resultado`) y `lib/trivia/tiempo-nucleo.ts`, con pruebas que los atan.
- «Válidas» excluirá las preguntas anuladas cuando se apruebe P-05. Hoy no hay anulación.

#### 5. El reloj que se ve

- **No cierra las opciones antes de tiempo** ni usa un margen por latencia.
- Muestra el **tiempo restante estimado respecto de `vence_en`**:
  - usa la hora del servidor que viaja con la pregunta;
  - descuenta media ida y vuelta de esa misma llamada;
  - sigue contando con el reloj del dispositivo.
- **Al tocar una opción**, la elección queda bloqueada y se ve «Enviando tu respuesta…»
  hasta que el servidor responde. Lo que se muestra después es lo que dijo el servidor:
  - confirmada;
  - «Llegó fuera de tiempo: cuenta como agotada»;
  - o, si se perdió la conexión, lo que devuelva la consulta de la partida.
- **Al llegar a cero la estimación**, las opciones se bloquean y se consulta el estado
  oficial. Si la estimación fue pesimista y la pregunta sigue abierta, se vuelven a habilitar
  con el tiempo corregido.
- **La app no promete** que tocar antes del cero asegure la llegada a tiempo. Texto para
  «Cómo se juega»: «El tiempo lo mide Yump desde que te envía la pregunta hasta que recibe tu
  respuesta, con la conexión incluida. El reloj de la pantalla es una estimación: si tocás
  muy cerca del final, tu respuesta puede llegar tarde.»
- La estimación local **nunca** modifica el plazo ni el puntaje oficiales: la base no recibe
  ningún tiempo del cliente.

#### 6. Reintentos (con P-02)

- El cliente reintenta con **el mismo `id_intento` y la misma opción** hasta 3 veces (a los
  0,2, 0,5 y 1 s). Un reintento puede **recuperar** una respuesta ya aceptada, pero no puede
  cambiarla ni registrar una nueva fuera de plazo.
- Si el primer envío nunca llegó, cuenta la llegada del reintento, con su `t0`. Agotados los
  reintentos, la app consulta `trivia_estado(partida)` y muestra lo que guardó el servidor.

#### 7. Invitado

Mismo criterio con su token (P-10): `emitida_ms` firmada al entregar, llegada medida por el
servidor que recibe, plazo exacto y sin gracia. Relojes de instancias de Vercel distintas;
se acepta porque el resultado del invitado no es verificable ni cuenta. **No implementado
todavía.**

#### 8. Medición: todo lo de costo y experiencia es estimado

Las «unas 12 llamadas y 12 escrituras por partida» y los «1,5 s por partida por la red» son
**estimaciones sin comprobar**. Antes de sacar conclusiones de consumo o de experiencia se
mide el flujo real, con reintentos y recuperación, desde un celular con 4G y en Wi-Fi:
- llamadas y escrituras por partida;
- ida y vuelta p50 y p95 de `trivia_entregar` y `trivia_responder`;
- la diferencia entre el tiempo oficial y el toque local;
- el porcentaje de toques en el último segundo que llega tarde;
- egress.

La batería local cuenta llamadas y escrituras de un recorrido típico (11.7), pero contra una
base local, sin red real: no sirve para latencia.

**Qué no resuelve:** buscar la respuesta en otro dispositivo durante el plazo ni que un
amigo la pase (consecuencia 5).

### P-08 Racha

- Un día con desafío cuenta para la racha si el usuario **tuvo una partida competitiva**
  ese día, aunque la haya terminado por abandono o vencimiento.
- Los días sin tanda no cuentan ni cortan. El archivo no suma.
- **Los invitados tienen racha local**, en el dispositivo, sin verificar. No se migra a la
  cuenta.

### P-09 Salida o expulsión de un grupo, baja de cuenta e históricos

> 🔴 **REEMPLAZADO (dueño, 26/11/2026 noche):** los grupos permanentes quedan **fuera** de la
> etapa 3. Se crea directamente un **torneo** y se invita a ese torneo. Lo vigente está en
> [`YUMP-PLAY-ETAPA3.md`](YUMP-PLAY-ETAPA3.md) y en §24. Esta sección queda como antecedente.


- **Salir:** el integrante deja de aparecer en la clasificación del grupo, también la del
  mes en curso. Sus resultados siguen en el ranking general. Puede volver con un enlace
  vigente si hay lugar e inscripciones abiertas, y vuelve con su acumulado del mes.
- **Ser quitado:** igual que salir, más un **bloqueo** que impide volver por enlace. Sólo el
  administrador lo levanta. Si no, «quitar» no tiene efecto práctico.
- **El administrador no puede salir** sin transferir antes.
- **Si el administrador elimina su cuenta,** la administración pasa al integrante más
  antiguo. Un grupo sin integrantes se elimina.
- **Campeones de grupo:** quedan en el historial aunque la persona salga del grupo.
- **Baja de cuenta:** se sigue el patrón de la comunidad (`012_comunidad_baja.sql`):
  - **Mes en curso:** se borran las partidas y la fila de agregados. Desaparece del ranking
    actual y de los grupos.
  - **Meses cerrados:** las filas se conservan **desvinculadas** (`user_id = null`, sin
    nombre), así el orden histórico y los premios ya otorgados siguen siendo coherentes.
  - **Vitrina:** muestra «Cuenta eliminada» en el mes que ganó, en lugar del nombre y el
    avatar.
  - La baja se suma como un paso más en `lib/eliminar-cuenta-flujo.ts`.

### P-10 Invitado y luego cuenta en el mismo día (consecuencia 5) — CERRADA EN REGLAS

**Estado:** la regla la confirmó el dueño el 21/11/2026 (sección 3.3) y **reemplaza** la
propuesta anterior, que sólo avisaba. El mismo día **aprobó también las dos decisiones
complementarias** marcadas abajo como «APROBADA». **P-10 queda cerrada en cuanto a reglas.**
La implementación real y su verificación con el backend siguen pendientes (11.6 y 7.1).

**Precedencia** (la misma función en el cliente real y en el prototipo, para el desafío
`n`, la sesión actual y el entorno):

1. La cuenta tiene partida competitiva de `n` en el servidor → se recupera **esa**.
2. El entorno empezó `n` como invitado → ese intento: se sigue sin competir o se ve el
   resultado. No hay botón de empezar.
3. Sin sesión, y el entorno ya empezó `n` con una cuenta → el invitado no tiene intento
   acá: «Iniciá sesión para ver tu resultado, o jugá el archivo». **APROBADA (dueño,
   21/11/2026):** después de iniciar una competitiva en un dispositivo, cerrar sesión no
   habilita un intento como invitado para ese mismo desafío. **Otra cuenta** puede competir
   con su propio intento: eso lo decide el servidor por cuenta.
4. Libre.

**Registro local del invitado** (sin plugin nuevo y sin servicios nuevos):

- Clave `yump:jugar:intentos` en `localStorage`, que en Android vive dentro de los datos
  del WebView de Capacitor y en la web en el navegador. Mapa por id de desafío, y **sólo lo
  necesario para controlar el intento**:
  - `origen`: `"invitado"` o `"cuenta"`;
  - `fecha` del desafío, para podar;
  - sólo en el invitado: `estado`, el último `token` firmado (desafío, índice, ids opacos
    de opción, décimas y `emitida_ms`) y el `resultado` (aciertos y décimas).

  **Nunca** id de usuario, correo, nombre, alias, avatar ni la sesión: la marca de
  `"cuenta"` dice que el entorno compitió, no quién. Lo fija una prueba de
  `intentos-nucleo.test.ts`, que descarta al leer cualquier campo fuera de esa lista.
- **Se escribe ANTES de pedir la pregunta 1** (estado `iniciando`), con el mismo patrón que
  `lib/sala/token-store.ts`: persistir antes de la primera solicitud, `try/catch` siempre
  y memoria de respaldo si el storage falla. Al llegar el token pasa a `en-curso`, y al
  terminar a `terminada` con el resultado.
- **No se borra al cerrar sesión ni al cambiar de cuenta**: el cierre de sesión sólo toca
  las claves de Supabase. Va en `CLAVES_CONSERVADAS` de `lib/limpieza-local.ts`, con su
  prueba, así tampoco lo borra la eliminación de cuenta. **APROBADA (dueño, 21/11/2026):**
  la eliminación de una cuenta no borra el bloqueo local del invitado ni habilita un intento
  adicional. Como el registro no guarda datos de la cuenta, conservarlo no retiene datos
  personales de la cuenta eliminada.
- Se podan las entradas de más de 7 días. Un desafío distinto nunca queda bloqueado,
  porque la clave es el desafío.

**Reloj y reanudación del invitado sin escribir en la base:**

- Cada pregunta viaja con un **token firmado (HMAC-SHA256)** con el desafío, el índice, las
  respuestas previas (ids opacos y décimas) y `emitida_ms`, **la hora del servidor** en que
  se entregó. El secreto es una variable de entorno nueva en Vercel
  (`JUEGOS_INVITADO_SECRETO`, sin valor en la documentación).
- Al recargar, cerrar o cambiar de sesión, el cliente presenta el último token guardado y
  el servidor calcula lo que queda con su propio reloj. Así **el reloj no se reinicia**, y
  la hora no se puede adulterar sin el secreto.
- Las rutas del invitado no mandan la sesión. Una partida de invitado sigue siendo de
  invitado aunque en el medio se inicie sesión.

**Inicio competitivo:**

- Antes de llamar a `trivia_empezar`, el cliente consulta `trivia_partida_actual()`. Si hay
  partida, la retoma (regla 1). Si no la hay y existe el registro local de invitado, **no
  llama** y muestra el texto acordado (regla 2).
- `trivia_empezar` es idempotente por `unique (desafio_id, user_id)`: devuelve la partida
  existente y nunca crea otra ni la pisa con la del invitado.
- Al empezar, el cliente anota `origen: "cuenta"` en el registro local (regla 3).

**Lo que este control NO garantiza** (limitación aceptada):

- El bloqueo del invitado lo hace el cliente. El servidor no puede saber que en ese
  dispositivo se jugó como invitado si nadie se lo dice, y mandarle el token tampoco
  sirve, porque un cliente adulterado simplemente no lo mandaría. Se saltea con:
  - otro dispositivo o navegador;
  - datos borrados o la app desinstalada;
  - un cliente modificado.
- Un token de invitado viejo se puede reenviar, porque el servidor no guarda nada. Sólo
  sirve para falsear el resultado del propio invitado, que ya no es verificable ni cuenta.
- La colusión entre personas sigue abierta (consecuencia 5).
- No hay huella del dispositivo ni bloqueo por IP, por decisión del dueño.

### P-11 Revisión de lo que ve el jugador antes de empezar

La previa muestra tres datos fijos: que la partida es el único intento, que el reloj sigue
si se cierra la app y qué se guarda. Ya está en el prototipo. Se aprueba con el texto final.

### Decisiones de diseño

| Id | Decisión | Recomendación |
|---|---|---|
| ~~D-01~~ | ~~Menú general~~ | **Retirada** el 21/11/2026: el dueño no la aprobó y no se reemplaza por otra navegación |
| ~~D-02~~ | ~~Lugar del acceso en el Home~~ | **Retirada:** el acceso es el banner debajo de «Ruleta Yump» (acordado, sección 4.2) |
| D-03 | **Nombre público** en rankings y grupos | Usar `comunidad.participantes.nombre_comunitario` (2–24 caracteres, validado, con límite de cambios; ver la migración 011). Es el alias público que ya existe. `profiles.display_name` no está pensado para mostrarse a desconocidos. Quien no tenga nombre comunitario lo elige la primera vez que juega una competitiva |
| D-04 | Placa para compartir | **Etapa 1:** texto con 🟩🟥⬜ y enlace, con `compartir()` (`lib/compartir-accion.ts`: Capacitor Share, Web Share o WhatsApp) y una **imagen OG** del desafío generada con `next/og`, que viene con Next 14 sin servicio nuevo. Compartir la imagen como archivo en Android exige un plugin nativo (`@capacitor/filesystem`) y va al AAB sólo si el dueño lo pide |
| D-05 | Enlace de invitación | `app.yump.ar/g/<token>` con un token aleatorio de 12 caracteres sin ambigüedad (sin 0/O/1/I) y **sólo su hash en la base**. «Renovar» genera otro e invalida el anterior. Necesita un **App Link nuevo** (`pathPrefix="/g/"`) y una ruta estática con `?t=` para el export nativo: **es un cambio de Android y tiene que viajar en el AAB** |
| D-06 | Plazo por pregunta | Validar 20 s jugando con 5 a 10 personas. El prototipo permite probar 15, 20, 25 y 30. Hay que medir el % de agotadas por pregunta y la mediana de respuesta |
| D-07 | Orden de las opciones | Se mezclan por partida en el servidor. La correcta se guarda por identificador de opción, nunca por posición. Así no se pasa «es la B» |
| D-08 | Ilustraciones | Usar las preparadas por el dueño (sección 8). Faltan las expresiones del resultado, el estado «sin tanda», la insignia chica, la placa y la imagen OG |

---

## 7. Plan técnico por etapas

Todo con Next.js (rutas finas en `app/api/juegos/...` con `conCors`, ver el inventario de
CORS) y Supabase (Postgres con RLS y funciones `security definer`). Sin Redis, sin servicio
nuevo y sin trabajo continuo en segundo plano: un job diario y uno mensual de `pg_cron`.

### 7.1 Etapa 1 — Trivia y validación en el servidor

**Datos** (migración `026_trivia.sql`; la 023 y la 024 son de música y la 025 de «¿Sabías
que?»):

- `trivia_preguntas`: banco.
  - Campos: `id`, `texto`, `opciones` (jsonb con 4 opciones `{id, texto}`), `correcta_id`,
    `explicacion`, `fuente_url` (interna), `titulos` (jsonb `[{tipo, tmdb_id}]`), `estado`,
    autoría y fechas.
  - **Ni `anon` ni `authenticated` la leen.**
- `trivia_desafios`: `numero`, `fecha date unique` (día argentino), `estado`
  (`borrador | revision | programado | publicado`), `preguntas uuid[5]`, `revisado_por`.
- `trivia_partidas`: `id`, `desafio`, `user_id`, `estado`
  (`en_curso | terminada | cerrada_por_plazo`), `aciertos`, `tiempo_ms`, `tiempo_ds`, `mes`.
  - **`unique (desafio, user_id)` es lo que impide un segundo intento competitivo.**
- `trivia_respuestas`: `partida`, `orden 1..5`, `orden_opciones`, `entregada_en`,
  `recibida_en`, `opcion_id`, `ms_cliente`, `ms_oficial`, `estado`, `id_intento unique`.
- **Todas cerradas,** como las salas: RLS sin políticas, `revoke all` a `anon` y
  `authenticated`, y acceso sólo por funciones `security definer` con `search_path` fijo.
  Patrón probado en `009_salas.sql` y `lib/salas-migracion.test.ts`.

**Funciones:**

- `trivia_hoy()` devuelve el número, la fecha y si hay tanda, sin preguntas.
- `trivia_empezar()` (`authenticated`) crea la partida (o devuelve la existente) y entrega
  **la pregunta en curso sin la correcta**.
- `trivia_responder(partida, orden, opcion, ms_cliente, id_intento)` valida el plazo
  (P-07), guarda la respuesta y devuelve la siguiente pregunta o el fin.
  **Si se aprueba la P-07 corregida:** sin `ms_cliente` para el puntaje, devuelve sólo la
  confirmación (o el fin), y la pregunta siguiente se pide con `trivia_entregar(partida,
  orden)`, que guarda `entregada_en`. La partida competitiva llama a estas funciones directo
  por Supabase.
  - **No dice si acertó.**
  - Al terminar, actualiza el agregado mensual (etapa 2) en la misma transacción y
    devuelve el resumen con las correctas y las explicaciones.
- `trivia_partida_actual()` sirve para reanudar (P-02 y P-03).
- **Invitado:** preguntas de a una con un token firmado (HMAC, con `emitida_ms` del
  servidor, sin escribir en la base) y corrección al final. No toca las tablas de
  partidas. El bloqueo diario lo lleva el registro local de P-10.

**Panel editorial** (`/admin/trivia`, puerta `adminDeToken` + `is_admin_mfa()` igual que
`/admin/sabias-que`):

- Banco de preguntas con búsqueda TMDB para vincular títulos.
- Armado de la tanda de 5, revisión y programación.
- Calendario con los días sin tanda.
- Anulación (P-05).
- **Controles al programar** (función de base, no sólo de la API): exactamente 5 preguntas,
  todas con explicación y fuente, sin reuso según E-02 (pendiente, sección 12; los «180 días» fueron una recomendación de Codex, no una regla), y revisión hecha.
- Flujo en el boceto: banco → tanda → revisión → programar → se publica sola a las 00:00 →
  después queda en el archivo.

**Cliente:**

- `app/jugar/...` con rutas fijas o con `?n=`. El export de Capacitor no enumera
  parámetros, como pasa con `app/t` y `app/s`.
- Componentes en `components/juegos/`, CSS en `app/globals.css` con el prefijo `jt-`. Las
  fichas enlazan a `/titulo/<tipo>/<id>`.

**Pruebas:**

- Batería local con `supabase start`, al estilo de `scripts/sabias-que/pruebas-local.mjs`.
- Casos:
  - Doble intento → la misma partida.
  - Respuesta fuera de plazo → agotada.
  - Reintento con el mismo `id_intento` → idéntico.
  - Abandono → plazos completos.
  - Cruce de medianoche.
  - Invitado sin escrituras.
  - Token de invitado adulterado o de otro desafío → rechazado. Plazo vencido según
    `emitida_ms` → agotada.
  - `trivia_empezar` repetido con partida existente → la misma, sin pisarla.
  - `anon` no lee el banco.
- **Recorridos del invitado (P-10).** Se prueban con el backend real en web y en el AAB de
  prueba. El prototipo sólo los simula (sección 11.6):
  1. El invitado inicia, recarga y recupera el mismo intento con el mismo reloj.
  2. El invitado termina, inicia sesión y no puede comenzar otro intento del desafío.
  3. El invitado inicia sesión durante la partida y sigue sin que se vuelva competitiva.
  4. Cerrar sesión no habilita otro intento en ese entorno.
  5. Una cuenta con partida competitiva existente recupera la original.
  6. Un desafío distinto no queda bloqueado por el anterior.
  7. El archivo sigue disponible sin sumar al ranking.
  - Además, en Android: el bloqueo sobrevive a cerrar la app, a matarla desde recientes y
    a cerrar sesión, y desaparece con «Borrar datos» (la limitación aceptada).
  - La pregunta siguiente no viaja antes de responder la actual.
  - Mezcla de opciones.

**Mediciones antes de habilitar:**

- Pedidos por partida: unos 7 (hoy, empezar, 5 responder).
- Escrituras por partida: unas 7.
- Latencia p50/p95 de `entregar` y `responder` desde un celular con 4G y en Wi-Fi. Con la
  P-07 corregida no calibra ninguna tolerancia: dice cuánto paga cada jugador por su red y
  fija el margen del reloj visible.
- Invocaciones de Vercel por partida.
- Egress de Supabase por partida.
- Con eso se estima el costo para *N* jugadores diarios. **No se promete costo cero.**

### 7.2 Etapa 2 — Ranking mensual y Don Tito de Oro

> **Construida en local el 24/11/2026: ver §17.** Cambios respecto de este plan: el agregado
> sale de totales por partida escritos una vez (`trivia_partida_totales` + `trivia_mensual`),
> no de la transacción que cierra la partida (las abandonadas se cierran solas al vencer el
> desafío); sin pg_cron (cierre en la primera lectura) y sin caché de CDN: la lectura medida
> es de 20 a 100 ms. La imagen OG para compartir queda como opción (D-04, §17.5).

- `trivia_mensual (mes, user_id, aciertos, tiempo_ds, partidas, ultima_partida)`. **Se
  actualiza al cerrar cada partida, en la misma transacción.** No hay recálculo en segundo
  plano.
- Índice en `(mes, aciertos desc, tiempo_ds asc)`.
- `trivia_ranking(mes)` devuelve el top 10 y la posición propia:
  - La posición propia es
    `1 + count(*) where aciertos > a or (aciertos = a and tiempo_ds < t)`, con el índice.
  - Los empates comparten puesto por construcción.
- **Caché:** la respuesta del top 10 puede llevar un `Cache-Control: s-maxage=60` en la CDN
  de Vercel, que no es un servicio nuevo. La posición propia va con `no-store`. **No se
  usa Upstash.**
- `trivia_premios (mes, juego, tipo, user_id, grupo_id null, otorgado_en)`.
  - `tipo`: `don_tito_oro | campeon_grupo`.
  - Las insignias del perfil y la vitrina salen de esta tabla.
- `trivia_cerrar_mes(mes)` es idempotente (P-06). Va con un job mensual y uno diario de
  `pg_cron` (cierre de partidas vencidas, P-04) y el respaldo perezoso.
- La tarjeta para compartir el premio y la del resultado usan la imagen OG (D-04).
- **Medición:** tiempo de `trivia_ranking` con 1.000 y 10.000 filas sintéticas en el
  Supabase local, más el plan de la consulta.

### 7.3 Etapa 3 — Grupos

> 🔴 **REEMPLAZADO (dueño, 26/11/2026 noche):** los grupos permanentes quedan **fuera** de la
> etapa 3. Se crea directamente un **torneo** y se invita a ese torneo. Lo vigente está en
> [`YUMP-PLAY-ETAPA3.md`](YUMP-PLAY-ETAPA3.md) y en §24. Esta sección queda como antecedente.


> Ampliado el 23/11/2026 con los **torneos** de duración limitada dentro del grupo (§16.3):
> lo de abajo es el diseño previo del grupo persistente y se revisará al definirlos.

- `grupos`: `id`, `nombre`, `icono`, `admin_id`, `inscripcion_abierta`,
  `invitacion_hash`, `invitacion_version`, `creado_por`, `creado_en`.
- `grupo_miembros`: `grupo`, `user_id`, `unido_en`, `primary key (grupo, user_id)`.
- `grupo_bloqueos`.
- Funciones con **candado por usuario** (`pg_advisory_xact_lock`, como `sala_crear`) para los
  límites de 3 creados y 5 de pertenencia, y por grupo para los 50 integrantes.
  - `grupo_crear`, `grupo_unirse(token)` (devuelve una vista previa sin unir hasta
    confirmar), `grupo_renombrar`, `grupo_inscripcion`, `grupo_renovar_enlace`,
    `grupo_quitar`, `grupo_transferir` y `grupo_salir`.
- **La clasificación de un grupo se calcula al pedirla:**
  `trivia_mensual join grupo_miembros where mes = ?`. Son a lo sumo 50 filas y no hay
  copias por grupo, que es justamente lo acordado.
- Kill switch en la base, como `sala_config`, y en el cliente, con una variable pública.
  Así se puede apagar sin AAB.
- **App Link `/g/`** + ruta estática + `metadataInvitacion`-like para la vista previa en
  WhatsApp (D-05).

### 7.4 Etapa 4 — Integración y salida

- Barrido de CORS y `apiUrl` en las rutas nuevas (el inventario ya tiene 41 rutas y falla si
  se agrega una sin clasificar).
- `tsc`, la suite, `npm run build` y el export de Capacitor.
- Prueba en un Android real.
- Migraciones aplicadas en Producción con respaldo y verificación por catálogo, como la 025.
- Deploy web → AAB (sección 9).

### 7.5 Grupos en juegos futuros (evaluado, no construido)

> 🔴 **REEMPLAZADO (dueño, 26/11/2026 noche):** los grupos permanentes quedan **fuera** de la
> etapa 3. Se crea directamente un **torneo** y se invita a ese torneo. Lo vigente está en
> [`YUMP-PLAY-ETAPA3.md`](YUMP-PLAY-ETAPA3.md) y en §24. Esta sección queda como antecedente.


- `grupos` y `grupo_miembros` **no tienen columnas de la trivia.** La pertenencia es del
  área.
- Cada juego tiene su propio agregado (`trivia_mensual`, mañana `mundial_...`) y su propio
  `juego` en `trivia_premios`. Ese nombre tendría que pasar a `juegos_premios` cuando haya
  un segundo juego, y conviene decidirlo en la migración 026.
- La clasificación de un grupo es «agregado del juego X ⨝ miembros». Un juego nuevo agrega
  su pestaña dentro del grupo sin tocar la de la trivia **y sin mezclar puntajes**.
- Lo que **no** se resuelve ahora: un juego que necesite reglas por grupo, como un Mundial
  con fixture propio. Eso exigiría tablas del juego, no cambios en los grupos.

### 7.6 Qué se reutiliza y qué no de Yump

| Pieza | ¿Sirve? | Motivo |
|---|---|---|
| Salas de Yumpeá (`009_salas.sql`) como grupos | **No** | Son efímeras (lobby de 15 min, vencimiento y purga por `pg_cron` cada minuto). El enlace es el UUID de la sala, **sin rotación ni revocación**. Los participantes pueden ser anónimos, con credencial en `localStorage`. El tope es 6 |
| Patrón de seguridad de las salas | **Sí** | Tablas cerradas, `security definer` con revoke/grant explícitos, candado por usuario, kill switch en la base y test de migración |
| `compartir()` y `MensajeCompartir` | **Sí** | Capacitor Share → Web Share → WhatsApp, con detección de cancelación |
| Vista previa de invitación (`lib/sala/invitacion.ts`) | **Sí, adaptada** | Hoy usa un ícono fijo. La imagen OG por desafío sería nueva (`next/og`) |
| App Links (`lib/enlaces-app.ts`, manifest) | **Sí, con cambio nativo** | Hay que sumar `/g/` (y, opcionalmente, `/jugar/`) |
| Nombre comunitario y avatar público | **Sí** (D-03) | `nombre_comunitario` y `avatar_publico(seed)` nunca exponen el correo |
| Baja de cuenta | **Sí, extendida** | Un paso nuevo en el flujo, con el patrón de desvincular los meses cerrados |
| Puerta del panel (`adminDeToken` + `is_admin_mfa()`) | **Sí** | La misma de «¿Sabías que?» y del Top |
| Búsqueda TMDB del panel (`/api/admin-search`) | **Sí** | Para vincular títulos |
| Upstash | **No se agrega** | Lo pide el acuerdo; tampoco hace falta |

---

## 8. Inventario de ilustraciones y recursos gráficos

**Rasgos fijos de Don Tito:**

- Control remoto negro gastado, con raspones.
- Cejas grises tupidas, ojos marrones entrecerrados y anteojos dorados de marco fino.
- Cárdigan gris tejido, mate y termo.
- Botonera: POWER rojo, SOURCE, FAV, INFO, cruz con OK, GUIDE amarillo, VOL/CH y números.

**Preparadas por el dueño (21/11/2026) y usadas en el prototipo:**

Originales en `wt-juga-don-tito/imagenes/` (PNG, 1,3 a 2,5 MB cada uno, **sin commit**: no
hace falta subirlos al repositorio). El prototipo usa versiones WebP optimizadas con
`sharp` en `docs/yump-play/prototipo/img/`, sin deformar ni retocar a Don Tito:

| Id | Original | Versiones | Uso |
|---|---|---|---|
| P-1 | (reemplazada el 23/11/2026 por la versión «OK», ver §16.1) `header juga con don tito.png` (1774×887, trae texto: «Juegos de cine y series para poner a prueba tu conocimiento.») | `hero-area-1000/1600.webp` (77/144 KB) | Hero de la portada **sólo en escritorio**, entero |
| P-2 | (reemplazada el 23/11/2026 por la versión «OK», ver §16.1) `header trivia.png` (1774×887, sin texto) | `hero-trivia-760/1400.webp` (36/96 KB) | Arte de la tarjeta del juego y header de la trivia |
| P-3 | `Fondo juga con don tito.png` (1774×887, sin texto) | `fondo-760/1400.webp` (60/200 KB) | Fondo de cabeceras, portada en celular, resultado, premio, invitación y placa |
| P-4 | `Don Tito con teléfono brillante.png` (recorte transparente) | `tito-telefono.webp` (620 px de alto, 81 KB) | Portada en celular, grupos, invitación, resultado con 3 o más aciertos |
| P-5 | `Don Tito con claqueta de cine.png` (recorte transparente) | `tito-claqueta.webp` (620 px, 48 KB) | Cómo se juega, previa, archivo, partida interrumpida, placa, resultado con menos de 3 |
| P-6 | `Trofeo Don Tito de oro.png` (recorte transparente, trae «DON TITO DE ORO» en la base) | `trofeo.webp` (900 px, 129 KB) y `trofeo-sm.webp` (360 px, 33 KB) | Premio, vitrina, cabecera del ranking, tarjetas del premio e insignia |

El fondo de 1400 px pesa 200 KB por su textura de puntos y grano; en la app conviene
servirlo con `next/image` o `srcset`, como en el prototipo. Las imágenes de la revisión
anterior (avatar de Don Tito, Don Tito con mate y el recorte sentado de Instagram) **ya no
se usan** y se borraron del prototipo. Nada se copió a `public/`.

**A preparar:**

| Id | Recurso | Para qué | Formato sugerido |
|---|---|---|---|
| ~~R-01~~ | **Cubierto en parte por P-4** (señala y muestra el juego). Queda opcional un **Don Tito anfitrión:** de pie, presentando con un brazo extendido y un micrófono de mano o una tarjeta de preguntas; puede llevar un moño sobre el cárdigan | Portada del área, entrada de la trivia, globo de diálogo | PNG transparente, 1600 px de alto, más una versión de medio cuerpo |
| R-02 | **Sigue faltando.** Hoy el resultado alterna P-4 y P-5. **Cuatro expresiones** con el mismo encuadre de medio cuerpo: festejo (5/5), contento (3–4), alentando (1–2) y «mañana hay revancha» (0) | Resultado | PNG transparente, 900 px |
| ~~R-03~~ | **Cubierto por P-6.** Falta sólo una **insignia circular** chica (64 y 32 px), porque a ese tamaño el trofeo entero no se lee. Original: **Trofeo Don Tito de Oro:** Don Tito dorado como estatuilla sobre una base con placa. **No debe parecerse a la estatuilla de los Oscar** (marca registrada) | Premio, vitrina, tarjeta para compartir | PNG transparente de 1200 px y versión **insignia circular** de 128, 64 y 32 px |
| R-04 | Insignia de **campeón de grupo:** plateada, con hueco para el ícono del grupo | Perfil y grupo | SVG; puede resolverse en CSS como en el prototipo |
| R-05 | **Sigue faltando:** hoy ese estado usa el header de la trivia y texto. **Don Tito «hoy no hay tanda»:** dormido en el sillón, o con el mate y un cartel «vuelvo mañana» | Estado vacío honesto | PNG transparente, 900 px |
| R-06 | **Plantilla de placa:** marquesina, logo Yump, zona de aciertos, tiempo, 🟩🟥⬜ y número de desafío | Compartir resultado | 1080×1350 y 1080×1920 |
| R-07 | **Imagen OG** del desafío y de la invitación a un grupo | Vistas previas en WhatsApp | 1200×630, generada con `next/og` sobre R-01 o R-03 |
| R-08 | Don Tito con **cronómetro o reloj de arena** (opcional) | «Cómo se juega» | PNG transparente, 900 px |

R-04, R-06, R-07 y R-08 siguen igual. No hacen falta ilustraciones para el podio, el troquel
de la entrada ni los íconos de grupo: están en CSS y emojis del sistema, la misma convención
de los banners del Home.

---

## 9. Integración en el próximo AAB con «¿Sabías que?» y «Su música»

Comprobado el 21/11/2026 con `git fetch` y `git merge-tree`, en solo lectura.

| Funcionalidad | Estado comprobado | Para el AAB falta |
|---|---|---|
| **«¿Sabías que?»** | **En `origin/main`** (merge `7f88d41`, PR #8; docs PR #9 → `25763cf`). Según `ESTADO.md`: deploy de Producción `success` y **migración 025 aplicada** el 20/11. Ninguna curiosidad real cargada | Nada de código. El AAB, desde `main`, la trae sola |
| **«Su música»** | **No está en `main` ni en GitHub.** Vive en la rama local `feat/su-musica-cp2d` (`496d22a`, 10 commits propios), en los worktrees `wt-su-musica-cp1` y `wt-su-musica-cp2`. `git ls-remote` no muestra ninguna rama de música en `origin`. Está 21 commits atrás de `main`. **`git merge-tree` da 3 conflictos:** `.gitignore`, `app/globals.css` y `components/DetailView.tsx`. Según `docs/SU-MUSICA.md` (sólo en esa rama), las **migraciones 023 y 024 están aplicadas en Producción** (7/11 y 17/11), las tablas musicales están vacías, CP2E está aprobado en un Android real y no hubo deploy | Push de la rama, resolver los 3 conflictos sobre `main` (`DetailView` monta tanto «¿Sabías que?» como «Su música»: definir el orden), PR, Preview, deploy y registrar la funcionalidad en `ESTADO.md` |
| **«Yump Play»** | Sólo diseño: esta rama, sin código de app | Etapas 1 a 3 de la sección 7, migración 026 o posteriores aplicada **antes** del deploy, y los cambios nativos (App Link `/g/`; el plugin de archivos sólo si se elige D-04 con imagen) |

**[HALLAZGO] Contradicción en `ESTADO.md` de `main`.** La entrada del 06/11 dice «el
Checkpoint 1 de "Su música" sigue sin aprobar», pero `SU-MUSICA.md` registra el CP1
aprobado, la 023 aplicada el 7/11 y la 024 el 17/11. `SU-MUSICA.md` explica que no se pasó
a `ESTADO.md` para no generar conflictos. Hay que registrarlo al integrar música; en esta
rama queda señalado en la entrada nueva de `ESTADO.md`.

**[HALLAZGO] Checkout principal con trabajo ajeno sin confirmar.** El checkout principal
(`streamingcentral`) está en `feat/salas` con cambios sin confirmar:
`android/app/capacitor.build.gradle`, `android/capacitor.settings.gradle`,
`docs/ESTADO.md` y muchos archivos sin seguimiento. **No se tocó.** El AAB tiene que salir de
un checkout limpio de `main`, no de ese.

**Orden propuesto para un único AAB:**

1. **Música → `main`.** Es independiente de los juegos: resolver los conflictos, PR, deploy
   web y verificación de solo lectura. Las migraciones ya están aplicadas.
2. **Trivia, etapas 1 y 2** (backend, panel y cliente), con su migración aplicada y
   deployada.
3. **Grupos, etapa 3,** con el App Link `/g/` en el manifest.
4. Con todo en `main` y en Producción web: build de Capacitor `--release`. La versión es
   **MINOR** (`1.4.0`), con `versionCode` ≥ 6 confirmado por el dueño en Play Console
   (el último publicado es `5 (1.3.0)`). Después, prueba en un Android real de las tres
   funcionalidades.

**Dependencias y riesgos:**

- **El camino crítico es la trivia con los grupos.** Música y «¿Sabías que?» están listas o
  casi, y quedan esperando al AAB. Si el dueño quiere acotar el riesgo, la alternativa
  sería un AAB con trivia y ranking y los grupos detrás de su kill switch. Pero el App Link
  `/g/` tiene que estar en el manifest desde ese AAB, porque si no, el siguiente AAB es
  obligatorio. **Es una decisión del dueño.**
- La web puede recibir cada parte apenas esté lista. Los AAB publicados (vc3–vc5) no llaman
  a las rutas nuevas, así que no se rompen.
- Las rutas nuevas tienen que pasar el inventario de CORS (`https://localhost`) para
  funcionar desde el contenedor.

---

## 10. Qué se verificó y qué no

**Verificado:**

- Lectura de `AGENTS.md`, `CLAUDE.md`, `ESTADO.md` (resumen vigente) y `SU-MUSICA.md` de
  la rama de música.
- Estado de las ramas con `git fetch`, `rev-list` y `merge-tree`.
- Revisión del código de las salas, los perfiles, compartir, la baja de cuenta, la TopBar,
  la BottomNav, el Home y los avatares.
- Prototipo en navegador:
  - 19 pantallas a 375 px sin scroll horizontal, en los estados con y sin cuenta y sin
    jugar, ya jugado y sin tanda.
  - Escritorio a 1300 px.
  - Partida completa con aciertos, error y agotadas.
  - Teclado: teclas 1–4 y A–D, y Escape.
  - Previa de invitado (la competitiva queda bloqueada sin sesión), placa sin
    respuestas, creación de grupo y estado sin tanda.
  - Consola sin errores.
  - **Revisión 2 de UI (21/11):** apertura en oscuro, acceso debajo de «Ruleta Yump»,
    ausencia del menú y de la tarjeta sobre el hero, bajada por tamaño de pantalla, hero
    sin botón, trofeo al costado del avatar en el podio, posiciones circulares, 19
    pantallas en celular y escritorio sin desborde ni imágenes rotas, partida con teclado
    (ver 4.4).

**No verificado:**

- Lector de pantalla real.
- Contraste medido con herramienta.
- Dispositivo Android y Safari/iOS.
- Ritmo de 20 s con jugadores reales (D-06).
- Cualquier costo o latencia, porque no hay backend.

**Diseño aprobado (21/11/2026)** con el único cambio de nombre a «Yump Play»: incluye la
revisión 2 de la UI y el texto «Jugá» del botón. **No incluye** las propuestas P-01 a P-11 ni
las decisiones D-03 a D-08.

**Intento del invitado (21/11/2026):** el dueño confirmó la regla de bloqueo (3.3), que
resuelve P-10. Ese mensaje **no aprueba** las demás propuestas, incluidas P-07 y E-02. El
prototipo la implementa con almacenes simulados y sus siete recorridos se verificaron en el
navegador (11.6). Lo que exige el backend real queda listado en 11.6 y 7.1.

**P-07 y P-02 (22/11/2026):** aprobadas con condiciones. Implementación local y batería en
11.7 (14 de 14). **Siguiente paso:** el resto de la revisión única de la sección 11
(decisiones que bloquean la etapa 1, ya sin P-10 ni P-07). Con eso resuelto se escribe el backend de la etapa 1.

---

## 11. Etapa 1 de implementación: trivia diaria y panel editorial (preparación)

**Alcance de la etapa 1:** la trivia diaria (con cuenta y como invitado), el archivo, el
resultado con su texto para compartir y el panel editorial (banco, tanda, revisión,
programación, calendario y anulación). El ranking mensual, el Don Tito de Oro y los grupos
**siguen en el alcance**, en las etapas 2 y 3 (sección 7). Todo sale en el **mismo próximo
AAB** que «¿Sabías que?» y «Su música» (sección 9). El área tiene que admitir más juegos:
eso ya lo resuelven la arquitectura de tres niveles (4.1) y el catálogo de 11.4.

### 11.1 Revisión única: decisiones que bloquean la etapa 1

> **Antecedente (21/11).** La lista vigente de decisiones restantes está en la **sección 12**
> (22/11), que ya no incluye P-10, P-07 ni la parte aprobada de P-02.

Las «E-xx» son nuevas: aparecieron al bajar la etapa 1 a detalle. Las demás repiten las
propuestas de la sección 6 en una línea. Ninguna está aprobada, salvo **P-10**, que el
dueño resolvió el 21/11/2026 con la regla de bloqueo de la sección 3.3.

**A. Partida y tiempo**

| Id | Recomendación | Consecuencia si se aprueba |
|---|---|---|
| P-01 Abandono | La partida competitiva se consume al entregarse la pregunta 1. Toda pregunta sin responder cuenta como agotada, con el plazo completo, y la partida cuenta como jugada | Abandonar nunca conviene más que responder. Quien pierde la conexión en la pregunta 1 pierde el intento competitivo del día, aunque puede seguir con lo que le queda dentro del plazo |
| P-02 Reintentos (**parte de tiempo y atomicidad APROBADA con P-07, 22/11**) | Primera respuesta fijada de forma atómica; los reintentos con el mismo `id_intento` recuperan y no cambian; sin gracia; la siguiente pregunta se pide aparte | No hay respuestas duplicadas, cambiadas ni asumidas. Con mala señal, una respuesta tocada puede llegar tarde y quedar agotada (aceptado) |
| P-03 Segundo plano | El reloj corre en el servidor y no se pausa. Si la pregunta venció, la siguiente se entrega recién cuando el usuario la pide | Cerrar la app cuesta, como mucho, la pregunta en curso |
| P-04 Cambio de día | La partida pertenece al desafío con el que empezó, cierra a las 00:30 y su mes es el de la fecha del desafío. En la etapa 1 las vencidas se cierran al leer o jugar; el job diario de `pg_cron` llega con el ranking | Entre las 00:00 y las 00:30 conviven el desafío nuevo en la portada y la partida vieja «en curso» |
| ~~P-07 Tiempo~~ **APROBADA CON CONDICIONES (22/11)** · antes: | Sólo el reloj del servidor: de `entregada_en` (la entrega, en su propia llamada) a `recibida_en` (primera llegada de la respuesta), en décimas hacia arriba. Plazo exacto, sin gracia ni tolerancia; ningún tiempo del cliente cuenta. El reloj visible bloquea un margen antes. Llamadas directas a Supabase | La red cuenta igual para todos: quien tiene peor conexión paga su latencia. Cambia P-02: la pregunta siguiente se pide aparte. Unas 12 llamadas y 12 escrituras por partida, 0 invocaciones de Vercel |
| D-06 Plazo | Se guarda por desafío (`plazo_s`, 20 por defecto) y sólo cambia entre meses. Antes de habilitar se valida con 5 a 10 personas | Se ajusta sin código ni AAB. Cambiarlo a mitad de mes rompería la comparación del ranking, por eso queda fijo por mes |
| D-07 Opciones | Se mezclan por partida en el servidor, con ids opacos y aleatorios | No se puede pasar «es la B». El orden del panel no es el que ve el jugador |

**B. Invitado, archivo y previa**

| Id | Recomendación | Consecuencia si se aprueba |
|---|---|---|
| ~~P-10 Invitado~~ **CERRADA EN REGLAS (21/11)** | Bloqueo efectivo del intento diario del invitado en ese entorno, registrado al empezar, más las dos decisiones complementarias aprobadas el mismo día. Detalle en 3.3 y P-10 | Hace falta **un secreto nuevo en Vercel** (una variable de entorno, no un servicio). Implementación y verificación con backend pendientes |
| E-05 Archivo | Entra en la etapa 1, porque la regla acordada «si no hay tanda nueva se ofrece el archivo» lo necesita. Se juegan tandas ya cerradas, sin escribir en la base, con resultado local y sin ranking | Su contenido ya es público, porque las respuestas se ven al terminar. Si E-02 permitiera reutilizar preguntas, el archivo serviría de machete |
| P-11 Previa | Aprobar los tres datos fijos con el texto del prototipo | Ninguna técnica: es el texto final |

**C. Contenido y panel**

| Id | Recomendación | Consecuencia si se aprueba |
|---|---|---|
| E-01 Fuente | Obligatoria en cada pregunta (nombre o URL) y visible en el resultado junto a la explicación. La regla 3.8 pide «una explicación y una fuente»; «¿Sabías que?» la volvió opcional el 20/11 | Cargar cuesta un poco más, a cambio de menos anulaciones y de un respaldo ante reclamos |
| E-02 Reuso | Una pregunta se usa en **una sola** tanda diaria, nunca más. Codex había recomendado «no usada en los últimos 180 días» (recomendación, nunca aprobada por el dueño), y eso contradice la regla acordada «nunca se presenta contenido repetido como nuevo» | El banco tiene que crecer 5 preguntas por cada día con tanda (unas 150 por mes). Un día sin tanda se informa con honestidad, como está acordado. El núcleo admite una ventana en días si el dueño prefiere permitir el reuso |
| E-03 Revisión | Un paso explícito, «Marcar revisada», con la vista previa tal como la ve el jugador. Lo puede hacer el mismo admin que cargó | Con un solo editor no hay control de dos personas: la revisión es una lista de chequeo, no una segunda mirada |
| E-04 Publicación | La tanda programada se publica sola al empezar su día: se deriva de la fecha, sin job. Se puede editar o desprogramar hasta las 23:59 del día anterior. Desde las 00:00 sólo se anula (P-05) | Un error que se descubre con la tanda ya visible sólo se corrige anulando |
| P-05 Anulación | Como está propuesta: neutral, con motivo obligatorio, hasta el cierre del mes. En la etapa 1 alcanza con marcar la pregunta y excluirla del resultado; el recálculo de los agregados es de la etapa 2 | Una tanda puede quedar con 4 preguntas válidas |
| E-06 Numeración | «Desafío #N» es el orden de los días publicados. Un día sin tanda no consume número | El número no coincide con el día del año. Nunca se repite, porque una tanda publicada no se borra |

**D. Salida**

| Id | Recomendación | Consecuencia si se aprueba |
|---|---|---|
| E-07 Habilitación | El área, banner incluido, queda apagada con un interruptor en la base (`juegos_config`) hasta que el dueño la habilite. El AAB sale con el código y el área se enciende sin un AAB nuevo. Una variable pública de Next no sirve, porque queda congelada dentro del bundle del AAB | El Home suma una lectura liviana y cacheable para decidir si dibuja el banner. Con el interruptor apagado, el área no se ve en ningún lado |
| P-09 Baja de cuenta (sólo esa parte) | La baja borra las partidas del mes en curso y desvincula las de meses cerrados, con el patrón de `012_comunidad_baja.sql` | El historial queda coherente y sin datos personales. La baja suma un paso en `lib/eliminar-cuenta-flujo.ts` |
| D-04 Compartir | Etapa 1: texto con 🟩🟥⬜ y enlace con `compartir()`. La imagen OG queda para la etapa 2, junto con el premio | No hace falta un plugin nativo nuevo en el AAB. La vista previa en WhatsApp usa la imagen genérica hasta la etapa 2 |

### 11.2 Lo que NO bloquea la etapa 1

P-06 (cierre mensual y premio), P-08 (racha), D-03 (nombre público), D-05 (enlace de
invitación), D-08 (ilustraciones faltantes) y el resto de P-09 (grupos). Se deciden antes de
las etapas 2 y 3. D-03 conviene resolverlo antes de la etapa 2, porque define si la primera
partida competitiva pide elegir un nombre comunitario.

### 11.3 Decisiones técnicas tomadas (no requieren al dueño)

- **Nombres en la base:** lo de cada juego con su prefijo (`trivia_*`) y lo transversal del
  área con `juegos_` (`juegos_config` para el interruptor y `juegos_premios` desde la etapa 2).
  Eso cierra la pregunta abierta de 7.5 a favor de `juegos_premios`.
- **El catálogo de juegos vive en código** (`lib/juegos/catalogo.ts`), no en la base: un juego
  nuevo necesita código y AAB igual.
- **Rutas fijas** `/jugar/trivia...`, porque el export de Capacitor no enumera parámetros.
- **Número de migración:** `026` o el siguiente libre; se confirma contra `main` al crearla
  (música usa la 023 y la 024, «¿Sabías que?» la 025).
- **Sin Upstash ni servicios nuevos.** Lo único nuevo es el secreto del invitado (P-10).
- **Registro local del invitado** en `localStorage` (`yump:jugar:intentos`), sin plugin
  nativo nuevo para el AAB, clasificado en `CLAVES_CONSERVADAS`.
- **Rama:** la implementación va en una rama nueva desde `main` actualizado, no en
  `diseno/juga-con-don-tito`. Los módulos de 11.4 están sin commit en este worktree y pasan a
  esa rama.

### 11.4 Hecho mientras tanto (no depende de las decisiones)

- `lib/juegos/catalogo.ts`: nombre del área («Yump Play»), bajada, anfitrión y catálogo de
  juegos. La portada lista sólo los disponibles (`juegosDisponibles`), sin «próximamente».
- `lib/trivia/editorial-nucleo.ts`, reglas puras del panel, apto para el cliente:
  - normalización y validación de una pregunta, como borrador o lista: 4 opciones distintas,
    una correcta, explicación, URL segura y fichas vinculadas;
  - ids de opción opacos y aleatorios (D-07);
  - validación de la tanda: 5 preguntas listas y distintas, revisada y para un día futuro;
  - calendario de días sin tanda.

  E-01 y E-02 entran como parámetros (`ReglasEditoriales`), con la recomendación como valor
  por defecto, así ninguna decisión pendiente queda fija en código.
- `lib/trivia/editorial-nucleo.test.ts`: 10 pruebas con `node --test`, todas pasan.
  `tsc --strict` sobre los tres archivos: 0 errores, con el TypeScript del checkout principal.
  **No se corrió** el `tsc` del proyecto completo ni la suite entera, porque este worktree no
  tiene `node_modules`.
- `lib/trivia/intentos-nucleo.ts` (21/11, P-10 resuelta): la precedencia de la regla
  (`decidirIntento`) y el registro local del invitado (`yump:jugar:intentos`): se escribe
  al empezar, nunca se pisa con una marca de cuenta, un intento terminado no vuelve atrás,
  lectura defensiva, poda a 7 días y respaldo en memoria si el storage falla.
  `lib/trivia/intentos-nucleo.test.ts`: 12 pruebas (la 12.ª, del 21/11, fija que el registro no guarda datos de la cuenta), entre ellas los siete recorridos en la
  parte que decide el cliente. La primera corrida encontró un error real (el respaldo en
  memoria filtraba un bloqueo hacia un storage vacío) y se corrigió.
  Suite de `lib/trivia` + curiosidades: **32 de 32**; `tsc --strict` de los cinco
  archivos: 0 errores.
- **Nada** de migraciones, rutas, componentes, CSS de la app ni Android.

### 11.5 Orden de trabajo una vez resueltas

1. Migración local: tablas cerradas y funciones `security definer`, con la batería
   `scripts/trivia/pruebas-local.mjs` contra `supabase start` (los casos de 7.1).
2. API finas en `app/api/juegos/...` y su clasificación en el inventario de CORS.
3. Panel `/admin/trivia` sobre `editorial-nucleo.ts`.
4. Cliente `/jugar/trivia` y banner del Home detrás del interruptor (E-07).
5. Mediciones de 7.1 (pedidos, escrituras, latencia, egress) antes de habilitar.

Después siguen las etapas 2 y 3, y la integración del AAB (sección 9). Nada de merge,
deploy, migraciones remotas ni AAB sin autorización del dueño.

### 11.6 Intento diario del invitado: qué simula el prototipo y qué falta comprobar (21/11/2026)

La regla de 3.3 está en el prototipo (`docs/yump-play/prototipo/intentos.js` + `app.js`) y
la lógica que decide está en `lib/trivia/intentos-nucleo.ts`, con pruebas.

**Recorridos verificados en el prototipo** (navegador del Code tab, `localhost:3150`, sin
errores de consola, comprobado leyendo la pantalla y los almacenes simulados):

| # | Recorrido | Resultado en el prototipo |
|---|---|---|
| 1 | El invitado inicia, recarga y recupera el intento | Mismo intento y **misma hora de inicio** de la pregunta en curso: tras recargar el reloj siguió en 2 s, no volvió a 20 |
| 2 | El invitado termina, inicia sesión y no puede empezar otro | «Ya jugaste hoy» con el texto acordado; la previa no ofrece empezar; el servidor simulado quedó vacío |
| 3 | El invitado inicia sesión en plena partida | Sigue con la etiqueta «Invitado», el servidor simulado sigue vacío y la partida termina como invitado |
| 4 | Cerrar sesión no habilita otro intento | Sin sesión y con la otra cuenta sigue «Ya jugaste hoy». Además, la competitiva empezada acá y la sesión cerrada dan «Este desafío ya se jugó acá», mientras la otra cuenta puede competir (regla 3, aprobada el 21/11) |
| 5 | La cuenta con competitiva existente recupera la original | Con un invitado en curso en el entorno y la competitiva sembrada «en otro dispositivo», entrar con la cuenta muestra «Tenés una partida en curso» y sigue con la pregunta 2 de **esa** partida. El registro del invitado no se tocó y volver a la previa no crea otra |
| 6 | Un desafío distinto no queda bloqueado | El #48 ofrece «Empezar» con el #47 bloqueado |
| 7 | El archivo sigue disponible | El #44 se jugó completo: resultado «Archivo #44 · Práctica», «no suma al ranking» y nada escrito en los almacenes. Con el #47 bloqueado, el #45 abrió en modo práctica |

**Lo que el prototipo SIMULA** (no vale como prueba de seguridad):

- **El «servidor» es otro `localStorage`** del mismo navegador. La unicidad competitiva, la
  idempotencia de `trivia_empezar` y la recuperación entre dispositivos están imitadas en
  JavaScript.
- **El reloj** lo guarda el navegador (`Date.now()`), no el servidor. Recargar no lo
  reinicia, pero cambiar la hora de la computadora sí lo alteraría.
- **No hay tokens firmados.** Las respuestas correctas siguen a la vista en `datos.js`.
- La cuenta y el inicio de sesión son un selector, y el archivo usa las mismas 5 preguntas.

**Lo que hay que comprobar con el backend real** (casos de 7.1):

- La restricción `unique (desafio_id, user_id)` y que dos `trivia_empezar` concurrentes de
  dos dispositivos devuelvan **la misma** partida.
- La hora de entrega (`entregada_en` en la competitiva, `emitida_ms` firmada en el
  invitado): una recarga no la reinicia y un token adulterado se rechaza.
- Que la siguiente pregunta y las correctas no viajen antes de tiempo. En el invitado, que
  el token no las lleve.
- En Android, que el registro local sobreviva a cerrar la app, a matarla y a cerrar sesión,
  y que lo borre «Borrar datos». En la web, lo mismo con el navegador cerrado.
- Que el cierre de sesión y la eliminación de cuenta no borren `yump:jugar:intentos`: prueba
  en `lib/limpieza-local.test.ts`.

**Fuera de esta regla y todavía pendiente:** qué pasa con la pregunta vencida mientras la
app estaba cerrada (P-03), el abandono (P-01), la fórmula de tiempo (P-07) y el reuso de
preguntas (E-02). El prototipo muestra la propuesta de P-03 (agotada, y la siguiente
cuando se pide) sólo para poder recorrer el caso.

### 11.7 Implementación local de P-07 y P-02 (22/11/2026)

**Rama:** `feat/yump-play-etapa1`, creada en este mismo worktree desde `origin/main` =
`25763cf`, que no se había movido desde la rama de diseño. Los archivos sin commit pasaron
con ella. **Nada commiteado, nada aplicado fuera de la base local.**

**Qué se hizo:**

- `supabase/migrations/026_trivia_partidas.sql` y su bajada, **sólo local**:
  - **Tablas cerradas:** preguntas, desafíos, preguntas de cada desafío, partidas y
    respuestas. Tienen RLS sin políticas y `revoke all` a `anon` y `authenticated`.
  - **Un trigger** vuelve inmutable toda respuesta que dejó de estar «entregada».
  - **Funciones `security definer` con `search_path` fijo:** `trivia_empezar`,
    `trivia_entregar`, `trivia_responder`, `trivia_estado` y `trivia_resultado`. Sólo las
    puede ejecutar `authenticated`.
- `scripts/trivia/pruebas-local.mjs`: la batería contra `supabase start`, por PostgREST con
  la sesión de cada cuenta, el mismo camino que usará la app. Las superposiciones exactas se
  fuerzan con una segunda sesión de psql.
- `lib/trivia/tiempo-nucleo.ts`: suma primero y redondea una vez hacia arriba, en
  aritmética entera, y compara resultados con la fórmula acordada.
- `lib/trivia/reloj-nucleo.ts`: la estimación del vencimiento y la máquina de envío:
  bloqueo al tocar, «Enviando…», reintentos con el mismo id y consulta del estado. **Sin
  margen ni cierre anticipado.**
- Pruebas: `lib/trivia/tiempo-reloj.test.ts` y `lib/trivia/migracion-026.test.ts`, esta
  última con lecturas estáticas del SQL.
- **Prototipo:** al tocar, las opciones se bloquean y se ve «Enviando tu respuesta…»
  durante una confirmación simulada. «Cómo se juega» suma el texto del reloj estimado.

**Batería local: 14 de 14, en dos corridas seguidas.** Base local `supabase_db_streamingcentral`,
plazo de prueba de 3 s.

| Caso | Qué prueba | Resultado |
|---|---|---|
| E1 | Pedir de nuevo una pregunta entregada | La misma: mismas opciones, mismo orden, mismo `entregada_en` y `vence_en`. Empezar de nuevo devuelve la misma partida |
| E2 | Preguntas futuras | La 3 con la 1 abierta: `trivia_pregunta_futura`. La 2 con la 1 abierta: `trivia_pregunta_en_curso`. La entrega no trae la correcta ni la explicación |
| E3 | Dos dispositivos piden la misma pregunta a la vez | Una sola entrega y un solo reloj |
| R1 | Reintento de la misma respuesta | `recuperada`, con el mismo `recibida_en` |
| R2 | Tres respuestas distintas simultáneas | Se fija una; las otras reciben `ya_respondida` con la opción fijada |
| R3 | Dos dispositivos responden distinto a la vez | Gana una; un tercer intento no la cambia |
| R4 | Respuesta recibida y confirmación perdida | `trivia_estado` la muestra y el reintento la recupera |
| R5 | Reenvío después del vencimiento de una respuesta guardada a tiempo | `recuperada`. Otra opción da `ya_respondida` y no cambia nada |
| R6 | Respuesta nueva fuera de plazo | `fuera_de_plazo`, sin opción registrada; habilita la siguiente. Antes del margen la fila sigue «entregada»; después queda `agotada` y ni como `postgres` se puede reescribir |
| C1 | Espera por bloqueo | Otra transacción retiene la fila hasta después del vencimiento. La respuesta, empezada antes, esperó unos 3 s y quedó **aceptada** con `recibida_en` anterior al vencimiento y anterior a que se soltara el bloqueo. El tiempo registrado no incluye la espera |
| C2 | Dos sentencias superpuestas sobre la misma fila | La segunda espera, reevalúa y devuelve `ya_respondida` con la opción de la primera |
| P1 | Precisión | El total de la base coincide con `tiempo-nucleo.ts`. Con 5 tiempos fabricados de 1,01 s, el total es 5,1 s (51 décimas) y no 5,5 s |
| S1 | Permisos | `anon` no llama; otra cuenta recibe `trivia_partida_inexistente`; un `select` directo falla; una opción inválida o un intento nulo no consumen la pregunta |
| M1 | Recorrido típico | 12 llamadas sin reintentos y 13 con una confirmación perdida. 11 escrituras de fila (1 partida, 5 entregas, 5 respuestas); el reintento no escribe |

**Lo que M1 NO mide:** la duración por llamada, de 16 ms de mediana, es de esta máquina,
con la base al lado. **No es latencia de red** y no sirve para concluir nada sobre la
experiencia en un celular.

**Comprobado en la base local:** `statement_timeout` de `authenticated` = 8 s y
`lock_timeout` del `authenticator` = 8 s. Por eso el margen de cierre es de 10 s.

**No probado todavía:**

- La app real: no hay cliente `/jugar/trivia` ni panel, y los núcleos no están conectados
  a ninguna pantalla.
- El invitado (token HMAC).
- El comportamiento con Producción: la migración no se aplicó fuera de la base local.
- La latencia real en 4G y en Wi-Fi.
- Que el `statement_timeout` de Producción sea el mismo: hay que leerlo antes de aplicar.
- Las mediciones de egress e invocaciones.

**Decisiones pendientes que esta implementación no fija:**

- D-06: plazo por desafío, 20 s por defecto, sin decidir.
- D-07: la mezcla de opciones está en una sola función reemplazable.
- P-01, P-03 en lo que no es entrega, P-04, P-05, P-09 y E-01 a E-07. `user_id` borra en
  cascada hasta decidir P-09; `empezar` sólo admite el desafío del día argentino.

---

## 12. Decisiones restantes de la etapa 1: entrega única (22/11/2026)

**Reemplaza como lista vigente a 11.1**, que queda como antecedente. No repite lo ya
aprobado:
- **P-10**, invitado: cerrada en reglas el 21/11.
- **P-07**, tiempo, y la parte de tiempo y atomicidad de **P-02**: aprobadas con condiciones
  el 22/11.

Nada de esta lista está aprobado. Cada decisión lleva qué hay que decidir, mi
recomendación y una consecuencia concreta.

**Sobre el reuso de preguntas:** «no usada en los últimos 180 días» fue una **recomendación
de Codex**, nunca aprobada por el dueño. **No es una regla.** El código no la fija: la
ventana de reuso es un parámetro y nada la aplica todavía.

### 12.1 Bloquean seguir construyendo el backend

> **APROBADAS por el dueño el 23/11/2026** (P-01, P-04, E-03 y E-04), con precisiones e
> implementación en la **sección 14**. Lo que sigue es la propuesta tal como se presentó.

Sin estas cuatro no se pueden terminar el cierre de partidas ni el circuito de las tandas.

| Id | Qué hay que decidir | Recomendación | Consecuencia concreta |
|---|---|---|---|
| **P-01 Abandono** | Si alguien empieza y no termina, ¿la partida cuenta como jugada?, y ¿qué valen las preguntas que no vio? | Cuenta como jugada desde que recibe la pregunta 1. Las que no respondió, o no llegó a pedir, valen como agotadas, con el plazo completo, al cerrar el desafío | Cerrar la app a mitad de camino nunca conviene: quien abandona en la 2 queda con 3 agotadas y el tiempo máximo. No puede volver a empezar |
| **P-04 Cambio de día** | Una partida empezada a las 23:58, ¿hasta cuándo se puede seguir? | Sigue siendo del desafío con el que empezó y se puede terminar hasta las 00:30. A esa hora, lo que falte queda agotado. Cuenta en el mes de la fecha del desafío | Entre las 00:00 y las 00:30 el jugador puede ver el desafío nuevo en la portada y, a la vez, terminar el de ayer. Pasadas las 00:30, la partida vieja se ve terminada |
| **E-03 Revisión** | ¿Quién revisa una tanda antes de publicarla? | Un paso explícito, «Marcar revisada», con la vista previa tal como la ve el jugador. Lo puede hacer el mismo admin que la cargó | Con un solo editor no hay una segunda mirada: la revisión es una lista de chequeo. Se ahorra coordinar con otra persona, a cambio de más riesgo de errores |
| **E-04 Publicación** | ¿Cómo sale una tanda?, y ¿hasta cuándo se puede corregir? | Se publica sola al empezar su día, porque sale de la fecha, sin tarea programada. Se puede editar o desprogramar hasta las 23:59 del día anterior; desde las 00:00 sólo se anula (P-05) | El editor deja todo listo de antemano y no tiene que estar despierto a las 00:00. Un error que se descubre con la tanda ya visible sólo se corrige anulando la pregunta |

### 12.2 Se pueden decidir más adelante sin rehacer trabajo, pero antes de habilitar el área

> **APROBADAS por el dueño el 24/11/2026** (P-03, P-05, D-06, D-07, E-01 —fuente OPCIONAL—,
> E-02 —reuso a los 180 días—, E-05 y E-07), con precisiones e implementación en la **sección
> 15**. Lo que sigue es la propuesta tal como se presentó.

El código ya las deja como un parámetro o una pieza reemplazable.

| Id | Qué hay que decidir | Recomendación | Consecuencia concreta |
|---|---|---|---|
| **P-03 Segundo plano** | Si el jugador sale de la app con una pregunta abierta, ¿se pausa? | No se pausa: el reloj es del servidor (P-07). Al volver, si venció, cuenta agotada y aparece «Tenés una partida en curso»; la siguiente sale recién cuando la pide. Ya está construido así; falta confirmarlo y fijar el texto | Atender una llamada en medio de una pregunta cuesta esa pregunta, nunca las siguientes |
| **P-05 Anulación** | Si una pregunta resultó estar mal, ¿qué se hace? | Se anula con motivo obligatorio, hasta el cierre del mes, y queda neutral: no suma acierto ni tiempo a nadie | La tanda de ese día queda con 4 preguntas válidas, igual para todos. Hace falta una columna y excluirla de la suma de «válidas», que ya está prevista |
| **D-06 Plazo** | ¿Cuántos segundos por pregunta? | 20 s, validados con 5 a 10 personas antes de habilitar. Va por desafío y cambia sólo entre meses | Con 20 s, quien tarda más en leer queda justo. Cambiarlo es un número: no requiere código ni AAB |
| **D-07 Orden de opciones** | ¿Las opciones salen en el orden del panel o mezcladas? | Mezcladas para cada partida, con ids opacos. Hoy está así, en una sola función reemplazable | Nadie puede pasar «es la B». El editor no tiene que repartir a mano dónde cae la correcta |
| **E-01 Fuente** | ¿Cada pregunta exige una fuente? | Sí, nombre o enlace, y visible en el resultado junto a la explicación | Cargar una pregunta lleva un minuto más, a cambio de menos reclamos y anulaciones. Hoy es un parámetro del panel |
| **E-02 Reuso** | ¿Una pregunta ya usada puede volver a salir? | No: una pregunta va en una sola tanda diaria. Encaja con la regla acordada «nunca se presenta contenido repetido como nuevo» | **Carga editorial: 5 preguntas nuevas por cada día con tanda, unas 150 por mes.** Si falta material, ese día no hay tanda y se ofrece el archivo |
| **E-05 Archivo** | ¿El archivo entra en la primera salida? | Sí, porque la regla «si no hay tanda nueva se ofrece el archivo» lo necesita. Tandas ya cerradas, sin escribir en la base y sin ranking | Un día sin tanda el jugador igual tiene algo para jugar. Sin archivo, ese día el área queda vacía |
| **E-07 Interruptor** | ¿Cómo se enciende el área en la app ya publicada? | Con un interruptor en la base (`juegos_config`). El AAB sale con el código, pero el área queda apagada hasta que el dueño la habilite | Se puede publicar el AAB antes de tener el banco de preguntas listo. Una variable pública de Next no sirve: queda congelada dentro del AAB |

### 12.3 Se pueden decidir en la etapa 2 sin rehacer trabajo

| Id | Qué hay que decidir | Recomendación | Consecuencia concreta |
|---|---|---|---|
| **P-09 Baja de cuenta** (partidas) | ¿Qué pasa con las partidas de quien borra su cuenta? | Etapa 1: se borran con la cuenta. Así funciona hoy, en cascada, y es el camino más simple sin ranking. Etapa 2: borrar el mes en curso y desvincular los meses cerrados | Sin ranking todavía, borrar todo no cambia nada para los demás. Con ranking, desvincular evita que un campeón desaparezca del historial |
| **E-06 Numeración** | ¿Qué número lleva cada desafío? | «Desafío #N» = el orden de los días publicados. Un día sin tanda no consume número | El número no coincide con el día del año, pero nunca se repite |
| **P-11 Previa** | El texto final de la previa competitiva | El del prototipo. El del invitado ya está aprobado | Es texto: cambiarlo no toca nada más |
| **D-04 Compartir** | ¿Texto o imagen para compartir? | Etapa 1, texto con 🟩🟥⬜ y enlace. La imagen, con el premio, en la etapa 2 | La vista previa en WhatsApp usa la imagen genérica de Yump hasta la etapa 2 |

Siguen para las etapas 2 y 3, como estaba acordado: P-06 (cierre del mes y premio), P-08
(racha), D-03 (nombre público, antes de la etapa 2), D-05 (invitación a grupos), D-08
(ilustraciones) y la parte de grupos de P-09.

### 12.4 Requisito previo a la migración remota: el límite real de ejecución en Producción

El margen de cierre (10 s) **sólo garantiza** que un cierre no le gana a una respuesta
empezada a tiempo si **ninguna llamada real puede ejecutarse más que eso**.

- **En local** se leyó `statement_timeout` = 8 s para `authenticated` y `lock_timeout` = 8 s
  en el `authenticator`.
- **En Producción NO está comprobado**, y que funcione en local no lo prueba. El panel de
  Supabase permite cambiar esos límites por rol o por base, y PostgREST puede aplicar otros.

Antes de aplicar 026 en Producción, y sólo con autorización del dueño:

1. Leer, sólo lectura, la configuración de los roles `authenticated`, `authenticator` y
   `anon` y la de la base:
   `select rolname, rolconfig from pg_roles …` y `select … from pg_db_role_setting`.
2. Comprobar con una llamada real por PostgREST, desde la URL de Producción, que una función
   que duerme más que el límite se corta en el límite. Es una función temporal de prueba:
   crearla también requiere autorización, porque es un cambio remoto.
3. Si el límite efectivo es mayor o igual a 10 s, subir `trivia_margen_cierre()` por encima
   de él, o fijar `statement_timeout` en las funciones de la trivia, antes de aplicar.

**Esto no se hizo:** en esta etapa no hay cambios remotos.

### 12.5 Consecuencia del margen de cierre en la pantalla

Si la **última** pregunta vence sin respuesta, el resultado definitivo tarda **hasta 10 s más**
(el margen). Mientras tanto, `trivia_resultado` devuelve sólo `listo: false`, cuántas
preguntas están cerradas y desde cuándo reintentar, **sin soluciones, aciertos ni tiempo**.
La pantalla real muestra «Confirmando resultado…» y reintenta sola, sin soluciones ni puntaje
(construido y verificado en el navegador: 9 s en pantalla, ver 13.2). Si la última se
respondió, el resultado sale en el acto.

Lo prueba el caso **R7** de la batería: última pregunta agotada → resultado pendiente sin
datos → resultado definitivo a los 10 s, con la agotada sumando el plazo completo.

---

## 13. Pantalla real de la trivia y banco de preguntas (22/11/2026)

Construido **donde no depende de decisiones abiertas**, con la UI aprobada. Sólo corre
contra la base local; nada se aplicó en Producción.

### 13.1 Qué está conectado al backend y qué no

| Pieza | Estado | Detalle |
|---|---|---|
| `/jugar/trivia` (`components/juegos/trivia/TriviaPantalla.tsx`) | **Conectada** | Desafío de hoy (`trivia_hoy`), empezar, entregar, responder con reintentos, reanudar, «Confirmando resultado…» y resultado. Llama a la base **directo por Supabase**, con la sesión (P-07) |
| Reloj visible | **Estimado** | `reloj-nucleo.ts`: restante respecto de `vence_en`, sin cierre anticipado. Ningún tiempo del cliente viaja |
| Previa del invitado | Conectada en texto, **jugar como invitado NO conectado** | El texto y las dos acciones son los aprobados. «Jugar como invitado» muestra «No conectado todavía»: falta el servicio del invitado (token firmado, P-10) |
| Sin desafío | Conectada | «Hoy no hay desafío nuevo». El archivo se indica como **no disponible (E-05 pendiente)** |
| Número de desafío, archivo, compartir con imagen | **No construidos** | Esperan E-06, E-05 y D-04. Compartir usa texto y enlace con `compartir()` de la app |
| Acceso desde el Home | **No construido** | Espera el interruptor (E-07). La ruta no está enlazada desde ningún lado |
| `/admin/trivia` (`components/admin/trivia/BancoPreguntas.tsx`) | **Conectado** | Banco de preguntas: lista, alta, edición, borrador y lista, y vista previa como la ve el jugador. Escribe con la sesión del admin; la base lo permite sólo con `is_admin_mfa()` |
| Fuente en el panel | **Aviso, no bloqueo** | E-01 pendiente: se avisa «Sin fuente», no se impide marcarla lista |
| Tandas, revisión, programación y calendario | **No construidos** | Esperan E-03, E-04 y E-02. La base ya impide que una tanda lleve preguntas no listas |
| Vincular fichas de TMDB | **No construido** | Se hará con `/api/admin-search`, como en «¿Sabías que?» |
| Guía de prueba con datos falsos | **Simulada** | `docs/yump-play/prototipo/` sigue siendo el prototipo; no es la app |

**Base, sólo local:**
- **026 ampliada:** el banco admite borradores incompletos; una pregunta «lista» exige
  enunciado, 4 opciones y la correcta, y la correcta tiene que ser una de las opciones.
- **Policies del admin con MFA** sobre `trivia_preguntas`; no hay DELETE.
- **Trigger:** una tanda sólo acepta preguntas listas.
- **`trivia_hoy()`**, también para `anon`, sin preguntas. ⚠️ Su regla de «hay desafío» es
  **provisional** hasta decidir E-04.

### 13.2 Verificaciones

**Dependencias:** `npm ci` desde el `package-lock.json` de esta rama, idéntico al de
`origin/main`. Las corridas anteriores con el `node_modules` del checkout principal fueron
provisionales y se repitieron todas con estas dependencias.

- **`npx tsc --noEmit`:** 0 errores.
- **`node --test` del proyecto:** 2669 pruebas, 2653 pasan, 0 fallan, 16 omitidas.
- **Pruebas de `lib/trivia`:** 41/41. Incluyen el cliente y el flujo de la pantalla
  (`juego-cliente.test.ts`).
- **Batería local** `scripts/trivia/pruebas-local.mjs`: **18 de 18**, sola y con la suite
  entera corriendo en paralelo. Suma B1 (el banco: sólo el admin con MFA, con una cuenta real
  con dos factores TOTP), B2 (tanda sólo con listas), H1 (`trivia_hoy`) y R7 (resultado
  pendiente → definitivo).
  - Una corrida con la máquina cargada **falló en C1 y C2**: la prueba suponía con una espera
    fija de 500 ms que la otra sesión de psql ya tenía el bloqueo.
  - Se corrigió la prueba, no el mecanismo: ahora espera a ver esa sesión durmiendo en
    `pg_stat_activity` y usa un plazo de 6 s sólo en esos dos casos, debajo del
    `lock_timeout` de 8 s.
  - C1 además comprueba que la traba se soltó **después** del vencimiento y que la respuesta
    igual quedó aceptada con su `t0`, anterior al vencimiento.
- **Navegador** (app local `yump-play-app-local`, puerto 3160, contra la base local):
  - **Invitado:** previa con el texto aprobado.
  - **Cuenta:** previa competitiva; preguntas con opciones mezcladas.
  - **Al tocar:** «Enviando tu respuesta…», opciones bloqueadas y «Respuesta registrada».
  - **Vencimiento:** con la estimación en cero, «Llegó fuera de tiempo».
  - **Recarga en plena pregunta:** la misma pregunta con su `entregada_en` original
    (comprobado en la base).
  - **Última pregunta agotada:** «Confirmando resultado…» durante 9 s, sin soluciones ni
    aciertos, y después el resultado (3/5, 1:00,6, con la agotada en 1:00,0).
  - **Reabrir:** muestra el resultado, no una partida nueva.
  - **Panel:** borrador, rechazo de una lista incompleta con sus mensajes, guardado como
    lista y vista previa.
  - Sin errores de consola de la trivia, a 375 px y en escritorio.
- **Errores encontrados y corregidos:**
  - En desarrollo, React monta, desmonta y vuelve a montar (Strict Mode). La pantalla quedaba
    en «Cargando…» porque el indicador de montaje no se rearmaba.
  - Las parameter properties de TypeScript no corren con `node --test`, que sólo quita tipos.
  - El panel no seguía la estructura del CSS del admin.
  - **`npx next build` falló** al prerenderizar `/jugar/trivia`: la pantalla creaba el cliente
    de Supabase al renderizar, y el export estático lo ejecuta en el servidor, sin URL. Ahora
    el cliente se crea en la primera llamada; lo mismo en el panel. Con el arreglo, el build
    pasa y genera las dos páginas como estáticas: `/jugar/trivia` 7 kB y `/admin/trivia`
    4,9 kB.
  - La previa del invitado decía «20 segundos» fijo: ahora usa el plazo del desafío.

**Notas del entorno local (no son defectos del código):**
- `supabase start` no concede SELECT de `profiles` a `authenticated`. Para ver el panel se
  concedió durante la prueba y se revocó al final, como hace la batería de «¿Sabías que?».
- Una cuenta nueva con el onboarding incompleto va a `/onboarding`: es el comportamiento
  actual de la app.

**No verificado:**
- El AAB y Android.
- Producción, incluido el límite de ejecución (12.4).
- El invitado.
- La latencia real.
- Un lector de pantalla.

---

## 14. Cierre de partidas y circuito de tandas (23/11/2026)

### 14.1 Decisiones aprobadas por el dueño (23/11/2026)

Se aprobaron las cuatro de 12.1, con estas precisiones del dueño:

- **P-01 Abandono.**
  - El intento se consume **al entregarse la primera pregunta**.
  - Al cierre, cada pregunta sin respuesta válida, **incluida cualquiera todavía no
    entregada**, suma cero aciertos y el **plazo completo**.
  - Se conservan las respuestas ya aceptadas.
- **P-04 Cambio de día.**
  - Se puede continuar el desafío anterior **hasta las 00:30 de Argentina**. Pertenece a la
    fecha y al mes del desafío.
  - El vencimiento efectivo de una pregunta **no puede superar ese cierre**.
  - Desde el cierre no se entregan preguntas ni se aceptan respuestas nuevas. Se respetan
    las respuestas iniciadas a tiempo, según P-07 y su período de resolución.
- **E-03 Revisión.**
  - El mismo administrador puede cargar y revisar.
  - Programar exige marcar **explícitamente** la tanda como revisada.
  - **Editarla después invalida esa revisión.**
- **E-04 Publicación.**
  - La tanda revisada y programada se habilita por su fecha, sin una tarea de publicación.
  - Antes de comenzar su día puede editarse o desprogramarse.
  - Una vez publicada, no se modifican silenciosamente sus preguntas, opciones ni soluciones.

Las demás decisiones de la sección 12 **siguen pendientes**.

### 14.2 Cómo quedó implementado (migración 026, sólo local)

**Cierre (P-01/P-04):**
- `trivia_cierre(fecha)` = 00:30 de Argentina del día siguiente (03:30 UTC).
- `trivia_entregar`:
  - desde el cierre rechaza con `trivia_desafio_cerrado`;
  - si se pide de nuevo una pregunta ya entregada, devuelve la misma;
  - fija `vence_en = least(entregada_en + plazo, cierre)`.
- `trivia_resultado`:
  - está listo cuando las 5 se cerraron, o cuando pasó el **cierre + el margen** de P-07;
  - recorre las 5 preguntas del desafío: cada una sin respuesta válida, entregada o no, suma
    el `plazo_ms` **completo** del desafío, no el vencimiento recortado;
  - sin ninguna entrega devuelve `jugada: false`, porque el intento no se consumió;
  - informa la `fecha` del desafío (a ella y a su mes pertenece la partida) y cuántas
    preguntas quedaron sin entregar.
- `trivia_estado` informa `fecha`, `cierre` y `cerrada`.
- `trivia_hoy`, con sesión, informa la partida **anterior** si cumple todo esto:
  - es del día de ayer;
  - ya se consumió;
  - no terminó;
  - y su desafío todavía no cerró.
- `trivia_empezar` sólo admite el desafío **publicado** de hoy. El de ayer se continúa, no se
  empieza.
- Las preguntas nunca entregadas no se escriben como filas: el resultado las computa. Si la
  etapa 2 necesita materializarlas para el ranking, se hace ahí.

**Tandas (E-03/E-04):**
- `trivia_desafios` pasó a tener estado: `borrador` → `revisada` → `programada`.
  - `fecha` existe sólo en las programadas, y es única.
  - **Publicada** = programada y `fecha <= hoy argentino`, derivado; no hay tarea de
    publicación.
- **Funciones del panel** (`security definer`, cada una con `trivia_admin_exigir()` =
  `is_admin_mfa()`): `trivia_admin_tandas`, `_crear_tanda`, `_armar`, `_marcar_revisada`
  (exige 5 preguntas listas), `_programar` (exige revisada, un día futuro y libre),
  `_desprogramar` (sólo antes del día) y `_borrar_tanda`.
- **Triggers:**
  - Editar una tanda no publicada (armado) o una de sus preguntas (enunciado, opciones,
    correcta, «lista») le quita la revisión. Si estaba programada, **la desprograma**,
    porque programar exige revisión.
  - En una tanda publicada se rechaza todo cambio de su armado, estado, fecha y plazo, de
    las preguntas, las opciones y la correcta que usa, y su borrado. El rechazo vale
    también como `postgres`.
  - La explicación y la fuente de una pregunta publicada sí se pueden corregir: no cambian
    las preguntas, las opciones ni la solución.
- **E-02 (reuso) sigue pendiente:** la base no aplica regla. El panel muestra «Ya usada el
  …» y no bloquea.

**Panel `/admin/trivia`:**
- Pestañas «Tandas y calendario» y «Banco de preguntas».
- Calendario del mes con el diseño aprobado del prototipo (clases `jt-cal`/`jt-dia`): días
  publicados, programados y sin tanda.
- Lista de tandas sin fecha y editor de la tanda:
  - las 5 posiciones, con selectores de preguntas listas;
  - la lista de chequeo;
  - la **revisión con las 5 preguntas como las ve el jugador**, con la correcta marcada
    sólo ahí, y «Marcar revisada»;
  - programar por día, desprogramar y borrar.
- Avisa antes de que una edición invalide la revisión. Una tanda publicada se ve en sólo
  lectura.

**Pantalla `/jugar/trivia`:**
- Con una partida de ayer sin terminar antes de las 00:30, muestra primero «Tenés un
  desafío sin terminar», con la regla de las 00:30, y la continúa.
- Si el desafío cierra mientras se juega, va al resultado: «Confirmando resultado…» hasta el
  margen.
- En el resultado:
  - las preguntas nunca entregadas dicen «No llegaste a esta pregunta»;
  - el resultado de ayer se titula «Desafío del 22/11» y ofrece «Ir al desafío de hoy».

### 14.3 Pruebas

**Batería local: 21 de 21** (antes 18). Se sumaron sólo los casos nuevos, sin repetir los
generales:

| Caso | Qué prueba |
|---|---|
| **A1** | **Abandono con preguntas no entregadas y cierre a las 00:30.** Una partida de ayer con la 1 respondida a tiempo; la 2 se entrega a 1,5 s del cierre y su `vence_en` es exactamente el cierre (no entregada + 3 s). Desde el cierre: `trivia_desafio_cerrado` al pedir la 3 y `fuera_de_plazo` al responder la 2. Dentro del margen, resultado pendiente. Después: 1 acierto, 3 no entregadas, y la 2 y las no entregadas suman el plazo completo (3 s), no 1,5 s |
| **A2** | **Cambio de día y de mes** (31/12/2030 → 1/1/2031, con el reloj de prueba). La partida consumida el 31/12 se ofrece el 1/1 antes de las 00:30, se termina, el resultado informa la fecha del 31/12, y terminada ya no se ofrece. Una partida sin entregas no se ofrece ni se puede empezar el desafío de ayer (`trivia_desafio_no_vigente`). Además, `trivia_cierre('2026-11-30')` = `2026-12-01 03:30:00+00` |
| **T1** | **Circuito de tandas y edición posterior a una revisión.** Sin MFA: `trivia_sin_permiso`. Con 4 preguntas no se revisa. Sin revisión no se programa. Hoy no se programa; un día ocupado, tampoco. Editar una pregunta de una tanda programada la deja en borrador y sin fecha; rearmarla también invalida; desprogramar antes del día vuelve a revisada. En la tanda publicada de hoy se rechazan cambiar el enunciado, cambiar la correcta, rearmar, desprogramar y borrar, y un `update` directo como `postgres`; la explicación sí se corrige |

- **Reloj de prueba (sólo local):** A1 y A2 reemplazan temporalmente `trivia_hoy_ar()` y
  `trivia_cierre()` en la base local y la restauran volviendo a aplicar la 026. **El código de
  la migración no tiene ningún «modo prueba».**
- La limpieza de la batería apaga los triggers con `session_replication_role = replica`
  (superusuario, sólo esa sesión local), porque una tanda publicada ya no se puede borrar.
- `lib/trivia`: **45/45**, con pruebas estáticas nuevas de P-01, P-04 y E-03/E-04 sobre el
  SQL.
- **Navegador**, app local contra la base local:
  - calendario de noviembre con el 23 publicado y los demás «Sin tanda»;
  - tanda nueva con 5 preguntas, el aviso de reuso y la revisión con las 5 como las ve el
    jugador;
  - «Marcar revisada», programar el 25 y el calendario muestra «Programada»;
  - rearmar pide confirmación, la tanda vuelve a borrador y el 25 a «Sin tanda»;
  - el 23 publicado aparece en sólo lectura;
  - en `/jugar/trivia`, con una partida de ayer y el cierre adelantado en la base local:
    «Tenés un desafío sin terminar» → «Seguir con la pregunta 2» → la 2 en juego.
  - Sin errores de consola de la trivia.

**No probado:**
- Producción, Android y el AAB.
- La hora real de las 00:30: se probó con el reloj de prueba y con el cálculo de
  `trivia_cierre`.
- La anulación (P-05) y su efecto sobre las «válidas».

---

## 15. Cierre de la etapa 1 (24/11/2026)

### 15.1 Decisiones aprobadas por el dueño (24/11/2026)

- **P-03 Segundo plano.**
  - El reloj no se pausa.
  - Si vence la pregunta actual, cuenta como agotada.
  - Las siguientes esperan a que el jugador continúe.
- **P-05 Anulación.**
  - Con motivo obligatorio, antes del cierre mensual.
  - Se excluyen su acierto y su tiempo para todos.
  - El resultado muestra la anulación.
- **D-06 Plazo.**
  - 20 s por pregunta en la primera versión, sujeto a la prueba manual del dueño antes de
    habilitar.
  - No cambia durante un campeonato mensual.
- **D-07 Orden de opciones.** Mezcladas por partida; recuperar una pregunta conserva su orden.
- **E-01 Fuente.** **Opcional.**
  - Se puede marcar lista, revisar y programar sin fuente, y no hay advertencias por su
    ausencia.
  - Si hay fuente, se muestra junto a la explicación; si no, se omite el apartado entero.
  - Una URL ingresada se valida igual.
  - La explicación se mantiene.
- **E-02 Reuso.**
  - Permitido 180 días después de la última publicación, por selección editorial explícita
    y con una advertencia informativa en el panel.
  - Sin reciclado automático.
  - Se acepta que las respuestas puedan recordarse o consultarse en el archivo.
- **E-05 Archivo.** Desde esta entrega, con tandas cuyo período competitivo terminó y sin
  sumar al ranking.
- **E-07 Interruptor remoto.** Apagado oculta el acceso y bloquea intentos nuevos. Se pueden
  resolver las respuestas ya enviadas y consultar los resultados propios.

**Siguen para la etapa 2:** P-09 (partidas en la baja de cuenta; hoy se borran en cascada),
E-06 (numeración), P-11 (texto final de la previa competitiva) y D-04 (imagen para compartir).

### 15.2 Cómo quedó implementado

Migración 026, **sólo local**.

**Anulación (P-05):**
- Columnas `anulada_*` en la tanda y `trivia_admin_anular(desafío, orden, motivo)`.
- Requisitos: admin con MFA, tanda publicada, motivo de 1 a 300 caracteres, una sola vez,
  antes del **cierre mensual**.
- **Cierre mensual provisional hasta P-06:** el cierre del último desafío del mes, 00:30 del
  día 1 siguiente.
- El trigger de la tanda publicada admite sólo esa escritura, y no invalida la revisión.
- Una pregunta anulada se sigue entregando a quien todavía no llegó; el resultado la excluye
  igual para todos.

**Resultado único, `trivia_calcular_resultado`:**
- Lo comparten la cuenta y el invitado.
- Sin respuesta, entregada o no, suma el plazo completo.
- La anulada no suma acierto ni tiempo y muestra su motivo.
- Incluye las fichas vinculadas.
- Total con `div()`, división entera. Una corrida de la batería detectó que `sum(bigint)`
  daba decimales; se corrigió y está probado.

**Plazo del mes (D-06):** al programar se rechaza una tanda cuyo plazo difiere del de otras
tandas programadas del mismo mes (`trivia_plazo_distinto_en_el_mes`). Plazo por defecto: 20 s.

**Reuso (E-02):** al programar se rechaza si una pregunta tiene otra publicación a menos de
180 días de esa fecha, antes o después (`trivia_reuso_antes_de_180`). El panel muestra «Ya
usada el …» como advertencia informativa.

**Archivo (E-05):**
- `trivia_archivo_lista()` y `trivia_archivo_tanda(id)`, para anon y authenticated, sólo con
  el período competitivo terminado.
- Se juega en el dispositivo (`juegoDeArchivo`), con mezcla, plazo y las mismas reglas de
  resultado.
- No escribe nada.

**Interruptor (E-07):**
- Tabla `juegos_config`, que **nace apagada**, más `juegos_estado()` público y
  `juegos_admin_area()` para el admin con MFA.
- **Con el área apagada:**
  - el acceso del Home y la portada no se muestran;
  - `trivia_empezar` y la **primera entrega** de una partida (la que consume el intento)
    devuelven `trivia_area_apagada`;
  - lo mismo la primera entrega del invitado y el archivo.
- **Partidas en curso:** las que ya tienen una entrega pueden **seguir hasta el cierre de su
  desafío**. Las respuestas a lo ya entregado se resuelven siempre y los resultados propios
  se consultan siempre. Lo que quede sin responder al cierre cuenta como agotado (P-01).

**Invitado real (P-10):**
- `trivia_invitado_entregar`, `_responder` y `_resultado`, sin ninguna escritura en la base.
- El estado viaja en un **token firmado con HMAC-SHA256** (pgcrypto). El secreto lo genera la
  migración en una tabla cerrada (`juegos_secretos`): **cambio respecto del plan, que
  pedía una variable nueva en Vercel. Ya no hace falta ninguna.**
- El token lleva la hora de entrega y el vencimiento que fija el servidor. Pedir de nuevo la
  misma pregunta devuelve el mismo reloj y el mismo orden de opciones.
- El cliente guarda el token en el registro local (`yump:jugar:intentos`), que **es el
  bloqueo diario**.
- **Limitaciones aceptadas:**
  - un token viejo se puede reenviar, y eso sólo falsea el resultado del propio invitado;
  - si se pierde la confirmación de una respuesta, el reenvío cuenta con el tiempo del
    reenvío.

**Pantallas:**
- **`/jugar`:** portada del área con el diseño aprobado (hero sin botón de desafío, tarjetas
  de juegos del catálogo).
- **`/jugar/trivia`:** todo conectado, con la precedencia de P-10:
  - la competitiva de la cuenta;
  - si no, el intento de invitado del dispositivo, con «Ya jugaste este desafío como
    invitado…» si después inició sesión;
  - sin sesión, si el dispositivo ya compitió, «Este desafío ya se jugó acá».
- **`/jugar/trivia/archivo`:** el archivo.
- **Resultado:**
  - fichas vinculadas («Ver ficha de …» a `/titulo/<tipo>/<id>`);
  - preguntas anuladas con su motivo;
  - fuente sólo si existe;
  - enlace al archivo.
- **Home:** acceso «Yump Play» debajo de «Ruleta Yump» (`YumpPlayBanner`), sólo con el área
  encendida, con la bajada visible en escritorio y oculta en celular (≤ 560 px).
- **Un solo recorrido de partida** (`Recorrido.tsx`) para los tres modos, a través de la
  interfaz `Juego` (`lib/trivia/juegos-motor.ts`).

**Panel `/admin/trivia`:**
- Interruptor del área.
- Anular con motivo en las tandas publicadas.
- Advertencia de reuso.
- Mensajes para las reglas nuevas.
- En el banco: sin avisos por la falta de fuente, y fichas vinculadas buscadas en TMDB. La
  búsqueda la hace la página de `app/admin`, con la excepción documentada en
  `lib/api-base.test.ts`, porque `app/admin` no viaja en el artefacto nativo.

**UI aprobada que todavía NO tiene dónde verse:** las posiciones circulares y el trofeo al
costado del avatar son del ranking y la vitrina (etapa 2). Quedan en el prototipo y se
portan con esa etapa.

### 15.3 Pruebas

- **Batería local: 27 de 27.** Además de las anteriores:
  - **G1:** invitado completo; re-pedir conserva el reloj y las opciones; reenviar recupera;
    resultado con el cálculo compartido; **cero filas escritas**; un token adulterado se
    rechaza.
  - **G2:** la vencida queda agotada y la siguiente sale al pedirla.
  - **I1:** con el interruptor apagado:
    - sin MFA no se cambia;
    - `trivia_hoy.activa = false`;
    - empezar, la primera entrega, el invitado nuevo y el archivo quedan bloqueados;
    - una partida en curso sigue y un invitado en curso responde.
  - **X1:** archivo sólo con tandas cerradas, con soluciones; la de hoy no entra.
  - **E2:** el reuso a 179 días se rechaza y a 400 se acepta; el plazo distinto en el mismo
    mes se rechaza.
  - **N1:** anulación:
    - el motivo es obligatorio y se anula una sola vez;
    - el resultado baja de 5 a 4 aciertos y resta su tiempo;
    - un mes cerrado y una tanda no publicada se rechazan.
- **Proyecto, con dependencias de `npm ci`:**
  - `tsc` sin errores;
  - `next build` pasa y genera `/jugar`, `/jugar/trivia`, `/jugar/trivia/archivo` y
    `/admin/trivia` como estáticas;
  - `lib/trivia`: 51/51;
  - la suite completa encontró una regla del proyecto rota (un `fetch` a `/api` sin
    `apiUrl` en un componente del panel): se movió el transporte a la página de `app/admin`.
- **Navegador**, app local contra la base local:
  - acceso en el Home debajo de «Ruleta Yump», con la bajada visible en escritorio;
  - portada sin botón en el hero (celular y escritorio);
  - **invitado:** aviso, inicio, recarga en plena pregunta (misma pregunta, reloj en 10 s y
    no en 20), 5/5 con la nota de invitado;
  - **inicio de sesión real** con el formulario: «Ya jugaste este desafío como invitado…»,
    y «Ver mi resultado» con la explicación, **sin apartado de fuente** y «Ver ficha de
    Relatos salvajes (2014)»;
  - al cerrar sesión no hay intento nuevo;
  - con el registro local borrado (otro dispositivo), la cuenta compite y la marca local no
    guarda qué cuenta;
  - **archivo:** jugado completo y marcado como práctica;
  - **admin con el formulario real y el código TOTP:** interruptor ENCENDIDO, calendario,
    botones «Anular» en la tanda publicada, banco sin avisos de fuente y búsqueda TMDB
    funcionando (devolvió «Relatos salvajes», id 265195).

**No probado:**
- Android y el AAB.
- Producción, incluido el límite de ejecución (12.4).
- La latencia real.
- Un lector de pantalla.
- La hora real de las 00:30.
- El panel completo en celular.

**Las acciones principales de la etapa 1 ya no están simuladas ni desconectadas.** Lo
que falta para habilitar es la prueba manual del dueño (15.4), la migración remota con su
requisito previo y la integración en el AAB, que no se hicieron.

### 15.4 Recorrido local para la prueba manual del dueño

**Preparación**, una vez, en PowerShell, desde el worktree:

1. Abrir Docker Desktop y esperar a que diga «running».
2. Levantar Supabase local: `supabase start`.
3. Generar las claves locales: `supabase status -o env > .env.comunidad-local` (está
   ignorado por Git).
4. Preparar el recorrido:
   `node --env-file=.env.comunidad-local scripts/trivia/recorrido-local.mjs preparar`.
   - Rehace la trivia **local** y enciende el área.
   - Crea un **admin con dos factores** y los **jugadores A y B**, y guarda correos y
     contraseñas en `.recorrido-trivia.local.json` (ignorado por Git).
   - Publica la tanda de hoy y una de hace 3 días (para el archivo), con preguntas ficticias
     sin fuente y con fichas.
5. Levantar la app contra la base local, en el puerto 3160:
   `node --env-file=..\streamingcentral\.env.sala-local node_modules\next\dist\bin\next dev -p 3160`.
   - Ese archivo tiene la URL y las claves locales; para las fichas hace falta su
     `TMDB_READ_TOKEN`.

**Los cinco pasos pedidos:**

1. **Cargar preguntas sin fuente.**
   - Entrar a `http://localhost:3160/admin/trivia` con el admin del archivo. El código de
     seis dígitos se obtiene con
     `node --env-file=.env.comunidad-local scripts/trivia/recorrido-local.mjs codigo`.
   - En «Banco de preguntas», «Nueva pregunta»: enunciado, 4 opciones, la correcta y la
     explicación. Opcional: vincular una ficha con «Buscar».
   - «Guardar como lista», **sin fuente**: no aparece ningún aviso.
2. **Preparar, revisar y programar una tanda.**
   - En «Tandas y calendario»: «Nueva tanda» y elegir 5 preguntas listas (hay 6 libres, más
     las que cargues).
   - «Guardar armado» → revisarla como la ve el jugador → «Marcar revisada».
   - Tocar **mañana** en el calendario → «Programar»: el calendario muestra «Programada».
   - Opcional: rearmarla para ver que pierde la revisión.
   - La tanda de **hoy** ya está publicada por el recorrido, porque programar sólo admite
     días futuros.
3. **Jugar con cuenta.** En `http://localhost:3160/jugar/trivia`, entrar con el jugador A
   (Mi cuenta → Ingresar) y jugar.
4. **Jugar como invitado y comprobar el bloqueo al iniciar sesión.**
   - **En una ventana privada u otro navegador.** En la misma ventana, el dispositivo ya
     compitió con A y, sin sesión, la regla aprobada no da intento de invitado.
   - Jugar como invitado (podés recargar a mitad de una pregunta).
   - Iniciar sesión con el **jugador B**: aparece «Ya jugaste este desafío como invitado…»
     y no hay intento competitivo.
   - Cerrar sesión: sigue bloqueado.
5. **Consultar resultados, explicaciones, fichas y archivo.**
   - En cada resultado, tocar una pregunta: la correcta, la explicación, la ficha
     vinculada, y nada de fuente si no se cargó.
   - «Jugar desafíos anteriores en el archivo»: la tanda de hace 3 días, como práctica.

**Opcional:**
- **Anular una pregunta de hoy** desde el calendario (tocar el día de hoy → «Anular», con
  motivo) y volver a abrir el resultado.
- **Apagar el área** con el interruptor y ver que el acceso del Home desaparece y que no
  empieza ningún intento nuevo.

**Al terminar:**
`node --env-file=.env.comunidad-local scripts/trivia/recorrido-local.mjs terminar`. Revoca
el permiso temporal, borra las cuentas y vacía la trivia local.

## 16. Prueba manual del dueño y correcciones (23/11/2026)

**Informado por el dueño:** el 23/11 hizo la prueba manual de la trivia en el entorno local
(recorrido de §15.4) y pidió las correcciones de 16.1 y 16.2, más la definición de torneos
de 16.3. **No es la aprobación final de la etapa 1:** quedan pendientes su revisión de estos
ajustes, la migración remota con el requisito de §12.4 y el AAB.

### 16.1 Headers reemplazados [CONSTRUIDO EN LOCAL]

El dueño dejó dos versiones finales en `imagenes/` (terminan en «OK»). Los originales no se
tocan (`imagenes/` sigue fuera de Git); a la app van copias WebP optimizadas:

| Original | Archivo de la app | Dónde |
|---|---|---|
| `header juga con don tito OK.png` (1774×887, 2:1) | `hero-area-v2-900/1600.webp` (77/169 KB) | Portada `/jugar`, celular y escritorio |
| `header trivia OK.png` (2172×724, 3:1) | `hero-trivia-v2-800/1500.webp` (17/35 KB) | Header de la trivia y del archivo, y arte de la tarjeta del juego en la portada |

- **Las imágenes traen su propio texto** (la portada: «Yump Play», la bajada y los tres
  beneficios; la trivia: «Trivia Yump»). Se muestran **enteras**, en su proporción
  (`object-fit: contain`), sin texto superpuesto: se quitaron el título y la bajada de la
  portada en celular y el título debajo del hero en escritorio. El `h1` queda sólo para
  lectores de pantalla y el `alt` repite el texto de la imagen.
- La trivia pasó de 2:1 a 3:1: el contenedor del header y el de la tarjeta se ajustaron a
  3:1 para no recortar el texto.
- Se retiraron de la app `hero-area-1000/1600.webp`, `hero-trivia-760/1400.webp` y
  `fondo-760.webp` (sin otro uso). El prototipo conserva sus copias en su carpeta.
- **Verificado en el navegador** a 375 px (DPR 2, carga la de 900) y a 1366 px (carga la
  de 1600): sin recortes ni desborde horizontal.
- ⚠️ **En celular, los tres beneficios de la portada quedan con letra muy chica** (la imagen
  ocupa unos 343×172 px). Es consecuencia de respetar la composición entera; si molesta,
  la salida es una versión vertical del header para celular, que tendría que preparar el
  dueño. No se resolvió por cuenta propia.

### 16.2 Mensaje para compartir resultados [CONSTRUIDO EN LOCAL]

Estructura fijada por el dueño, con los valores reales de la partida:

```
🎬 Trivia Yump — Desafío diario
🟩🟩🟩🟩🟩 (5/5 en 24,7 s)

¿Qué tanto sabés de pelis y series? Superá mi tiempo en Yump Play 👇
https://app.yump.ar/jugar/trivia?desafio=<id>
```

- **Cuadrados, en el orden de las preguntas:** 🟩 correcta; 🟥 incorrecta o agotada (también
  la nunca entregada, que cuenta como agotada, P-01); ⬜ anulada (P-05).
- **Aciertos sobre las preguntas válidas** (con una anulada, «3/4») y **el mismo tiempo que
  muestra el resultado**, con coma decimal (`formatearDecimas`; desde el minuto, «1:40,0»).
- **Texto plano**, sin asteriscos ni Markdown.
- **Enlace al desafío exacto** (`?desafio=<id>`, siempre en `app.yump.ar`). Al abrirlo:
  - si es el desafío vigente, la pantalla decide con las reglas de siempre: quien ya jugó
    ve su resultado y nadie recibe un segundo intento;
  - si el desafío ya cerró, muestra «Este desafío ya cerró» y sólo ofrece **jugarlo como
    práctica** en el archivo (no suma) o ir al de hoy;
  - si no existe o todavía no se puede jugar, lo dice y ofrece el de hoy.

  Compartir desde el archivo enlaza a ese desafío cerrado, que se abre como práctica.
- **Mismos caminos de antes** (`compartir()`: Capacitor Share, Web Share o WhatsApp). La url
  sigue viajando en su propio campo; el texto termina en salto de línea para que el enlace
  quede en su renglón, y el respaldo de WhatsApp ya no agrega un renglón vacío en ese caso.
- Código: `cuadros`, `mensajeResultado`, `urlDesafio` y `desafioPedido` en
  `lib/trivia/juego-nucleo.ts`; tests en `lib/trivia/juego-cliente.test.ts` (5/5, 2/5,
  0/5 con más de un minuto, 3/4 con una anulada, orden, enlace y WhatsApp).
- **Verificado en el navegador:** una partida real del archivo (0/5 en 21,2 s) entregó a la
  hoja de compartir exactamente ese texto y el enlace a su desafío; los enlaces a un
  desafío cerrado, a uno inexistente y «Ir al desafío de hoy» se comportan como arriba.
- **No verificado:** cómo une texto y enlace cada destino en un teléfono (la hoja de Android
  o el plugin pueden separarlos con un espacio en lugar de un salto), y que `/jugar/trivia`
  abra la app instalada: hoy **no es un App Link** (sólo `/sala` y `/titulo`), así que el
  enlace abre la web. Sumarlo exige cambios nativos y entra en el AAB conjunto.

### 16.3 Torneos dentro de los grupos [DEFINICIÓN DEL DUEÑO PARA LA ETAPA 3 — NO CONSTRUIDO]

> 🔴 **REEMPLAZADO (dueño, 26/11/2026 noche):** los grupos permanentes quedan **fuera** de la
> etapa 3. Se crea directamente un **torneo** y se invita a ese torneo. Lo vigente está en
> [`YUMP-PLAY-ETAPA3.md`](YUMP-PLAY-ETAPA3.md) y en §24. Esta sección queda como antecedente.


Amplía el diseño de grupos (§3.7, §7.3). **Hay que distinguir dos cosas:**
- **el grupo**, persistente, con sus integrantes, su administrador y sus campeones
  mensuales (lo ya acordado);
- **los torneos**, de duración limitada, que se organizan **dentro** de un grupo.

**Definición:** el creador de un grupo podrá organizar un torneo con una duración a elegir:
- **una semana:** 7 días;
- **medio mes:** 15 días;
- **un mes completo.**

**Mensaje de invitación al torneo** (nombre, duración y enlace dinámicos):

```
¡Hola! Sumate al torneo "[NOMBRE_TORNEO]" que armé en Yump Play. 🏆

Son preguntas rápidas de cine y series, una vez al día por [CANTIDAD_DE_DÍAS] días, y cada segundo cuenta. Respondé rápido y mirá si me pasás en la tabla 👇
[LINK_INVITACION]
```

El enlace de invitación **invita al torneo** y es distinto del enlace para compartir un
desafío (16.2).

**Pendiente de definir antes de implementar la etapa 3** (no se resuelve en silencio):
1. Si «un mes completo» es el **mes calendario** o una **cantidad fija de días**.
2. **Fecha de inicio** y tratamiento del **primer y el último día**.
3. Si cuentan los **resultados anteriores al ingreso** al grupo o al torneo, o sólo los del
   período del torneo.
4. Cómo se **inscriben** los integrantes y cómo se **cierra** cada torneo.

⚠️ **La regla anterior de los grupos («al entrar, cuenta el acumulado general del mes en
curso», §3.7) NO se aplica automáticamente a los torneos.** Tampoco está decidido cómo
conviven los torneos con el campeón mensual del grupo ni con P-09.

No hay pantallas, tablas ni funciones de torneos. Las tablas de §7.3 se revisarán al
definir estos puntos.

## 17. Etapa 1 aprobada y etapa 2: ranking mensual y Don Tito de Oro (24/11/2026)

### 17.1 Aprobación de la etapa 1

**Informado por el dueño (24/11/2026):** probó los últimos ajustes (headers y mensaje para
compartir, §16) y **aprobó la prueba manual de la etapa 1**. Lo que sigue pendiente para
habilitarla no cambia: la migración remota con el requisito de §12.4 y el AAB conjunto con
«¿Sabías que?» y «Su música».

### 17.2 Reglas confirmadas para el ranking [CONFIRMADAS POR EL DUEÑO]

- Cuenta **sólo el primer intento competitivo** por cuenta y desafío.
- Orden: **más aciertos acumulados del mes**; a igualdad, **menor tiempo total acumulado**,
  con incorrectas y agotadas.
- El tiempo es **el mismo total en décimas que muestran los resultados**: se suman los
  tiempos exactos y se redondea una sola vez.
- **Invitados y archivo no suman.** Las **anuladas** no aportan aciertos ni tiempo.
- **Empate exacto:** comparten posición y premio.
- **Calendario argentino** y **mes del desafío original**.
- **Sin puntos extra** por rachas ni por participación.

### 17.3 Qué se construyó [CONSTRUIDO EN LOCAL]

**Base (migración `027_trivia_ranking.sql`, sólo local).** No copia partidas:
- `trivia_partida_totales`: el **número final** de cada partida (aciertos y microsegundos),
  escrito **una vez** cuando su resultado queda listo (las 5 cerradas, o el desafío cerrado
  más el margen). Una partida en curso no mueve la tabla.
- `trivia_mensual`: la suma por mes y jugador, que se incrementa sólo con lo nuevo.
- `trivia_desafios_totalizados`: los desafíos cerrados cuyas partidas ya están todas
  totalizadas, para no volver a revisarlos.
- **Anular** una pregunta (permitido hasta el cierre del mes) borra los totales de ese
  desafío y rehace el agregado del mes: la próxima lectura recalcula sin la pregunta.
- `trivia_ranking(mes, límite)`: los primeros puestos y, con sesión, **la posición propia
  aunque esté fuera de ellos**. Nombre comunitario y avatar del catálogo, **nunca el
  correo**.
- `trivia_cerrar_mes(mes)`: congela el ranking (`trivia_ranking_final`) y otorga el **Don
  Tito de Oro** (`trivia_premios`) a quien quede primero, a todos si hay empate exacto.
  **Tolera reintentos**: candado por mes, marca en `trivia_meses` y claves únicas. Sólo
  corre desde el **instante definitivo** del mes (`trivia_mes_definitivo_desde`, hoy el
  provisional de 026: 00:30 del día 1 más el margen de 10 s). Antes de eso **no hay
  ganador**: el ranking del mes anterior se muestra «en revisión».
- Lo dispara la **primera lectura** posterior (ranking, vitrina o premios propios). Sin
  pg_cron ni servicios nuevos.
- `trivia_vitrina()`, `trivia_mis_premios()` y `trivia_premio_visto(mes)` (la presentación
  del premio se muestra una vez).
- Baja de cuenta (P-09, recomendación aplicada, ver 17.5): las partidas del mes abierto se
  borran con la cuenta; en meses cerrados y premios la fila queda **desvinculada** y se
  muestra «Cuenta eliminada», sin nombre ni avatar.

**Pantallas** (UI del prototipo aprobado, estilos `jt-`):
- `/jugar/trivia/ranking`: selector de mes, podio, tabla de los primeros 10 y la fila
  propia separada si está más abajo, barra fija «Tu puesto». **Posiciones circulares de
  tamaño fijo** (30×30, el número se achica con los dígitos). En celular la tabla entra
  entera.
- `/jugar/trivia/premio`: el Don Tito de Oro, el último campeón de un mes **cerrado**, qué
  recibe quien gana, tus insignias y «Compartir mi Don Tito de Oro de …».
- `/jugar/vitrina`: un lugar por campeón y mes; un empate exacto muestra a todos.
- **Trofeo transparente, chico y al costado del avatar**, como en la vitrina: en la vitrina
  y en el podio **sólo de meses cerrados**. En el mes en curso no hay trofeo, para no
  anunciar un ganador que todavía puede cambiar.
- **Insignia permanente** «Don Tito de Oro · Sep 2026»: en la página del premio y en el
  área de la cuenta, debajo del saludo, sólo si la cuenta ganó.
- **Presentación del premio:** al entrar a `/jugar`, quien ganó y no la vio recibe
  «¡Ganaste el Don Tito de Oro!» con «Compartir», «Ver mi premio» y «Cerrar». Cualquiera de
  los tres la marca vista.
- Portada `/jugar`: debajo de los juegos, el ranking del mes (top 3 y tu puesto) y el
  último campeón.
- **Resultado competitivo:** «🏆 #N del mes · X aciertos» y «Ver ranking del mes». Se pide
  **una vez**, al mostrar el resultado. No hay consultas en segundo plano en ninguna
  pantalla.
- Una subnavegación (Desafío de hoy · Ranking del mes · Don Tito de Oro · Archivo) aparece
  sólo en las pantallas nuevas. Las de la etapa 1 no cambiaron.

**Compartir el premio** (D-04, recomendación aplicada, ver 17.5): texto plano y enlace a la
vitrina, con los mismos caminos que el resultado:

```
🏆 Gané el Don Tito de Oro de septiembre 2026 en la Trivia Yump.
20 aciertos en 1:16,5, en 4 partidas.

¿Te animás a ganarme el mes que viene? Mirá la vitrina de campeones 👇
https://app.yump.ar/jugar/vitrina
```

### 17.4 Verificación

- **Batería local de la etapa 2** (`scripts/trivia/ranking-local.mjs`): **13 de 13**.
  - orden por aciertos y tiempo;
  - borde de mes: una partida del 31 que termina el 1 cuenta en el mes del desafío;
  - un único redondeo: dos partidas de 90,000005 s dan 1801 décimas, no 1802;
  - empate exacto: mismo puesto y dos premios;
  - cierre concurrente: un solo premio, y el reintento no agrega nada;
  - mes abierto: no se puede cerrar;
  - una partida en curso no suma;
  - anulación: recalcula sin el acierto ni el tiempo, y cambia el orden;
  - totales incrementales con lecturas concurrentes, e invariante «agregado = suma de
    totales»;
  - baja de cuenta;
  - permisos (lecturas públicas; el cierre y el cálculo no se llaman desde afuera);
  - premios propios y presentación una sola vez.
- **Batería de la etapa 1:** sigue pasando entera (sin regresiones).
- **Tests de `lib/trivia`:** incluyen `ranking.test.ts`, con formatos, podio, nombre
  visible, insignia, mensaje del premio y las reglas fijadas en el SQL.
- **Medición local** (`scripts/trivia/medir-ranking-local.mjs`). La primera versión
  calculaba el mes entero en cada lectura: **0,5 a 4,5 s** con 1.000 jugadores. Con los
  totales por partida:
  - **1.000 jugadores × 30 partidas:** 20 a 30 ms por lectura;
  - **10.000 jugadores:** unos 100 ms;
  - **mes cerrado:** unos 20 a 50 ms.

  Totalizar 30.000 partidas **de una vez** tardó 6,5 s. En uso real se totalizan de a poco
  (cada lectura agrega las que terminaron), y lo que queda para el cierre del desafío son
  las abandonadas. Corre en la misma computadora que la base: **son órdenes de magnitud,
  no la latencia real**.
- **Navegador**, con el inicio de sesión real del jugador A, en 375 px y 1366 px:
  - la presentación del premio;
  - el resumen en la portada;
  - jugar la tanda de hoy → «#15 del mes»;
  - el ranking con la fila propia separada y la barra fija;
  - octubre cerrado con empate («1=») y «Cuenta eliminada» con una silueta neutra;
  - la página del premio y el texto real entregado a la hoja de compartir;
  - la vitrina y la insignia en la cuenta.
- **No verificado:** Android, el AAB, Producción y la latencia real; el cierre a la hora real
  de un fin de mes (se probó con meses ya vencidos y con el mes en curso rechazado); un
  lector de pantalla.
- **Encontrado y corregido en el camino:** las limpiezas locales que borraban partidas en
  modo réplica no activaban la cascada y dejaban respuestas huérfanas (300.144 en la base
  local, todas de pruebas). Además, la limpieza de la batería de la etapa 1 y la de los fixtures
  del navegador borraban las preguntas de las tandas antes de buscar las tandas por ellas, y
  dejaban tandas publicadas (no se notaba porque cada corrida rehacía la 026). Las cuatro
  limpiezas ahora fijan primero qué tandas son suyas y borran cada tabla explícitamente.

### 17.5 Decisiones que faltan (revisadas P-06, P-08, P-09, D-03, E-06, P-11 y D-04)

> **APROBADAS el 24/11/2026 con cambios: ver §18.** En particular, el nombre público es el
> del perfil de registro (no el comunitario), la baja borra también el mes en revisión y la
> racha no se mantiene con una partida abandonada. Lo que sigue es la propuesta tal como se
> presentó.

**Ya resueltas por instrucciones posteriores; no se vuelven a pedir:**
- **Racha:** no suma puntos (17.2).
- **Compartir el resultado** (D-04, primera parte): estructura aprobada en §16.
- **El ranking en sí:** reglas de 17.2.
- **P-06, cómo se dispara el cierre:** sin pg_cron, en la primera lectura, idempotente.

**Las que faltan, con recomendación y consecuencia:**

| # | Decisión | Recomendación | Consecuencia |
|---|---|---|---|
| P-06 | **Instante del cierre definitivo** del mes (premio y fin de las anulaciones) | **00:00 del día 2** (hora argentina) | Hay unas 23,5 h para revisar y anular preguntas de los últimos días. El mes anterior se ve «en revisión» y el ganador se conoce el día 2. Cambia una sola función (`trivia_cierre_mensual`), que también corre el límite de las anulaciones. Hoy rige el provisional: 00:30:10 del día 1, que cubre las partidas del último día y las respuestas en vuelo, pero deja sólo 30 minutos para anular |
| D-03 | **Nombre público** de quien no tiene nombre comunitario | Usar el nombre comunitario existente y, sin él, mostrar **«Jugador de Yump»** (ya construido). Más adelante, invitar a elegirlo con el formulario existente (no construido). **No exigirlo para competir** | Hoy el nombre comunitario se elige **después de aceptar los términos de la comunidad de reseñas** y pasa por moderación. Exigirlo obligaría a aceptar esos términos para jugar. Hasta que se elija, habrá filas con el mismo rótulo genérico. `profiles.display_name` nunca se muestra |
| P-09 | **Baja de cuenta** y conservación del historial y premios | La aplicada: el **mes abierto** se borra con la cuenta; **meses cerrados y premios** quedan desvinculados como «Cuenta eliminada», sin nombre ni avatar | El orden y los premios históricos siguen siendo coherentes; no se conserva ningún dato personal. La parte de grupos de P-09 sigue para la etapa 3 |
| D-04 | **Forma final de compartir el premio** | La aplicada: **texto y enlace a la vitrina** (17.3) | Sin plugin nativo ni servicio nuevo. La vista previa en WhatsApp es la genérica de la app. Una imagen por campeón exigiría una ruta dinámica de imagen en la web (fuera del export de Android) y queda como mejora opcional |
| P-08 | **Racha** como reconocimiento personal (sin puntos) | Aprobarla como está escrita: cuenta un día con partida competitiva (también abandonada); los días sin tanda no la cortan; el archivo no suma; el invitado tiene racha local sin migrar | **No está construida.** Con la aprobación se agrega a la portada y al resultado; no toca el ranking |
| E-06 | **Numeración «Desafío #N»** | **No numerar por ahora**: el mensaje aprobado dice «Desafío diario» y el enlace ya identifica el desafío exacto | El archivo sigue ordenado por fecha. Se puede sumar después sin migración |
| P-11 | **Texto de la previa competitiva** | Aprobar el texto actual (el del prototipo, ya construido) | Ninguna técnica |

### 17.6 Recorrido local para la próxima prueba

> Reemplazado por §18.4 (nombres de perfil y racha).

`scripts/trivia/recorrido-local.mjs preparar` arma, además de lo de la etapa 1:
- **13 participantes ficticios**, con nombre comunitario y avatar; uno queda sin nombre.
- **Septiembre** (cerrado): gana el **jugador A**, con la presentación del premio pendiente.
- **Octubre** (cerrado): **empate exacto** en el primer puesto (Martina R. y Lucho) y una
  **cuenta eliminada** en el tercero.
- **Noviembre** (en curso): seis desafíos jugados, uno con una **pregunta anulada**. El
  **jugador B** queda 14.º, fuera del top 10. El jugador A no jugó este mes.

Pasos:
1. Entrar como **jugador A** e ir a `/jugar`: aparece «¡Ganaste el Don Tito de Oro!».
   Probar «Compartir» y después cerrarla.
2. En la portada, el ranking del mes (top 3) y los campeones de octubre.
3. Jugar la tanda de hoy: al terminar, «#N del mes». «Ver ranking del mes»: tu fila
   aparece separada debajo del top 10 y en la barra fija.
4. Cambiar a **octubre**: empate «1=» con trofeo para los dos y «Cuenta eliminada».
   **Septiembre**: gana A.
5. «Don Tito de Oro»: el trofeo, el último campeón, tus insignias y «Compartir mi Don Tito
   de Oro de septiembre 2026».
6. «Vitrina»: un lugar por campeón; octubre aparece dos veces, por el empate.
7. **Mi cuenta:** la insignia «Don Tito de Oro · Sep 2026» debajo del saludo.
8. Con el **jugador B** (en una ventana privada): el puesto 14 fuera del top 10.

`terminar` borra las cuentas ficticias y rehace 026 y 027 vacías.

### 17.7 Grupos y torneos

Siguen para la etapa 3, sin cambios: los torneos de 7 días, 15 días o un mes completo dentro
del grupo persistente, con sus puntos abiertos (§16.3). No se implementó nada de grupos.

## 18. Decisiones de la etapa 2 aprobadas y aplicadas (24/11/2026)

**Aprobadas por el dueño el 24/11/2026** como reglas definitivas. Reemplazan a las
recomendaciones de §17.5 donde difieren. **La prueba manual de la etapa 2 sigue pendiente.**

### 18.1 Reglas

1. **Nombre público (D-03):**
   - En el ranking va el **nombre del perfil de registro** de Yump (`profiles.display_name`)
     y el avatar.
   - Sin alias adicional y sin depender del nombre comunitario ni de los términos de
     reseñas.
   - **Nunca el correo.**
   - La previa competitiva avisa que ese nombre y el avatar se ven en el ranking.
   - Los invitados juegan pero no suman ni aparecen.
2. **Cierre mensual (P-06):** **00:00 del día 2**, hora argentina. Hasta entonces el mes
   anterior está «En revisión», admite anulaciones y no entrega premios.
3. **Baja de cuenta (P-09):**
   - Se borra la participación en **todos los meses abiertos**, incluido el anterior
     mientras está en revisión.
   - En los meses **cerrados**, los puestos y los premios quedan como «Cuenta eliminada»,
     sin nombre, avatar ni vínculo.
   - Un premio entregado no se reasigna.
4. **Compartir el premio (D-04):** texto y enlace a la vitrina, con las capacidades
   existentes de compartir.
5. **Racha (P-08):**
   - Cuenta desafíos diarios **completados**, aunque tengan errores o agotadas.
   - Una partida **cerrada por abandono no la mantiene**.
   - Los días sin tanda no la cortan y el archivo no suma.
   - Sin puntos ni efecto en las posiciones.
   - La del invitado es local y no se transfiere a una cuenta.
6. **Numeración (E-06):** «Desafío diario», sin número visible; el enlace sigue apuntando al
   desafío exacto.
7. **Previa (P-11):** el texto aprobado, más la aclaración del nombre y el avatar públicos.
8. **Tiempo del ranking:** se suman los tiempos exactos del mes y se redondea una sola vez al
   final. Las reglas de la pantalla lo explican, porque puede diferir de sumar los tiempos
   diarios ya redondeados.

### 18.2 Qué cambió [CONSTRUIDO EN LOCAL]

- **026:** `trivia_cierre_mensual` pasa a las **00:00 del día 2**. Esa misma función limita
  las anulaciones (P-05), así que se puede anular hasta ese momento.
- **027:**
  - `trivia_mes_definitivo_desde` es exactamente ese instante;
  - `trivia_persona` toma `profiles.display_name`, con espacios recortados y un máximo de 40
    caracteres; un nombre vacío o con «@» se devuelve vacío y la pantalla muestra «Jugador
    de Yump»; ya no lee el nombre comunitario;
  - nueva `trivia_racha()`, sólo con sesión. Un desafío cuenta si tiene sus 5 preguntas
    entregadas y cerradas. El de hoy no corta mientras sigue abierto; un desafío cerrado sin
    completar (sin jugar o abandonado) la corta.
- **Baja de cuenta:** ya se comportaba así (borrado en cascada de partidas, totales y
  agregado; desvinculación en meses cerrados). Ahora lo prueba también el mes en revisión.
  **Corregido el 28/11:** una baja o una anulación después del cierre de un mes que nadie
  había consultado todavía cierra antes ese mes (triggers en la 027), así que la persona
  conserva su puesto y su premio como «Cuenta eliminada» y una anulación tardía no cambia
  el ranking final (`YUMP-PLAY-ETAPA3.md` §10.9).
- **Invitado:**
  - el registro local guarda si el resultado fue **completo** (las 5 entregadas);
  - se conservan 40 días de registros, en lugar de 7, para la racha local
    (`lib/trivia/racha-nucleo.ts`);
  - los días publicados salen de la tanda de hoy y del archivo.
- **Pantallas:**
  - **Previa:** «En el ranking se ven el nombre de tu perfil y tu avatar (nunca tu correo)».
  - **Ranking:** «En revisión hasta el 2/12 a las 00:00» y la explicación del tiempo en las
    reglas.
  - **Racha:** «🔥 Racha de N días» en la portada (con el aviso de que no suma puntos; para
    el invitado, «en este dispositivo» y que no se transfiere) y en el resultado competitivo.
  - Sin número de desafío visible.
- **Recorrido local:** los nombres ficticios son nombres de perfil. El jugador B tiene una
  racha de 6 días; el jugador A, ninguna hasta jugar la tanda de hoy.

### 18.3 Verificación

- **Batería de la etapa 2:** 16 casos. Además de los de §17.4:
  - **D1:** el nombre del perfil; uno con «@» y un nombre comunitario no aparecen nunca.
  - **RV1:** mes anterior en revisión: no se cierra, no hay premio, se puede anular y la baja
    lo borra sin dejar fila.
  - **RC1:** racha de 3 con errores y una agotada; un abandono la corta; el día sin tanda y
    el de hoy abierto no la cortan; sin sesión no hay racha.
- **Tests:** `racha.test.ts` cubre la racha local, y `ranking.test.ts` fija en el SQL el
  cierre del día 2 y el nombre del perfil.
- Resultados de esta ronda: ver `docs/ESTADO.md`.

### 18.4 Recorrido local para la prueba de la etapa 2 (reemplaza a §17.6)

`scripts/trivia/recorrido-local.mjs preparar` (los nombres son **nombres de perfil**):
- **Septiembre** (cerrado): gana el **jugador A**, con la presentación del premio pendiente.
- **Octubre** (cerrado): **empate exacto** en el primer puesto (Martina R. y Lucho) y una
  **cuenta eliminada** en el tercero.
- **Noviembre** (en curso): una pregunta anulada; el **jugador B** está 14.º, fuera del top
  10, con **racha de 6 días**; un participante sin nombre de perfil aparece como «Jugador de
  Yump».

Pasos:
1. **Jugador A** → `/jugar`: «¡Ganaste el Don Tito de Oro!». Probar «Compartir» y cerrarla.
2. **Previa competitiva** (`/jugar/trivia`): el aviso de que el nombre de perfil y el avatar
   se ven en el ranking. Jugar la tanda: al terminar, «#N del mes» y «Racha de 1 día».
3. **Ranking:** tu fila separada debajo del top 10 y la barra fija; las reglas explican el
   redondeo del tiempo. **Octubre:** «1=» con trofeo para los dos y «Cuenta eliminada».
4. **Don Tito de Oro y vitrina:** el premio, tus insignias, «Compartir mi Don Tito de Oro de
   septiembre 2026» y los dos campeones de octubre.
5. **Mi cuenta:** la insignia «Don Tito de Oro · Sep 2026».
6. **Jugador B** (en una ventana privada): puesto 14 y «Racha de 6 días» en la portada.
7. **Invitado** (en otra ventana privada): jugar la tanda como invitado. No aparece en el
   ranking, y en la portada se ve «Racha de 1 día en este dispositivo».

El estado «En revisión hasta el 2/12» sólo se ve entre el 1 y el 2 de cada mes. En local lo
prueba la batería (RV1).

## 19. Prueba manual de la etapa 2 y tres ajustes visuales (24/11/2026)

**Informado por el dueño:** hizo la prueba manual de la etapa 2 con el recorrido de §18.4 y el
resto quedó **OK**, salvo tres ajustes visuales. **Los tres están construidos en local y
quedan pendientes de su comprobación final**; la etapa 2 no se da todavía por aprobada sin
pendientes. Las reglas no cambiaron.

### 19.1 Ajustes [CONSTRUIDO EN LOCAL]

1. **Reglas del ranking en un acordeón** (`RankingPantalla.tsx` → `ReglasRanking`):
   - título «Cómo funciona el ranking», **cerrado por defecto**, con la flecha que gira al
     abrir;
   - reutiliza las clases del acordeón de reseñas de la ficha (`.resenas`,
     `.resenas-cab`, `.resenas-chev`), sin la ventana con scroll propio;
   - abierto, las mismas reglas que el texto anterior, en cinco puntos breves: orden,
     empates, partidas, qué cuenta (incluida la racha sin puntos) y el tiempo del mes con el
     redondeo único al final.
2. **Llamita del líder provisional** (`RankingPiezas.tsx` → `Llamita`):
   - en el podio de un mes **en curso o en revisión**, una llamita SVG chica al costado del
     avatar de cada fila con puesto 1, así que en un empate la tienen todos los líderes;
   - debajo de los aciertos, el texto «Líder provisional»; en la tabla, el mismo texto para
     lectores de pantalla;
   - no tapa el avatar: medido en 375 px, la llamita empieza 4 px a la derecha del círculo;
   - el trofeo sigue reservado a los meses **cerrados**, y la llamita no aparece en ellos.
3. **Respuestas desplegables del resumen final** (`Recorrido.tsx`):
   - cada respuesta es un `<button type="button">` con `aria-expanded` y `aria-controls`
     apuntando al detalle; funciona con Enter y Espacio, y tiene foco visible;
   - a la derecha, el texto y la flecha: «Ver respuesta correcta» en incorrectas, agotadas y no
     llegadas, que se despliegan igual; al abrir cambia a «Ocultar respuesta»;
   - las correctas dicen «Ver explicación» / «Ocultar explicación» y las anuladas «Ver motivo»
     / «Ocultar motivo», porque su detalle no es una respuesta corregida;
   - en celular (< 480 px) la indicación pasa a una segunda fila alineada a la derecha, para no
     comprimir el enunciado; el texto no se corta (`white-space: nowrap`) y el enunciado
     puede partir palabras largas.

### 19.2 Verificación

- **Navegador local, 375 px y 1366 px:**
  - noviembre (en curso): llamita y «Líder provisional» en el puesto 1, sin trofeo;
  - octubre (cerrado, con empate en el primer puesto): dos trofeos, ninguna llamita;
  - acordeón cerrado al entrar; abierto, la flecha gira y aparecen los cinco puntos;
  - resumen final de una práctica del archivo jugada como invitado, con incorrectas, una
    correcta y una agotada: indicaciones correctas, Enter abre («Ocultar respuesta», con la
    solución y la explicación), Espacio cierra;
  - en 320 px y 375 px, sin desborde horizontal; la indicación ocupa una sola línea.
- **Tests:** `ranking.test.ts` fija el acordeón cerrado por defecto, la llamita sólo en meses
  no cerrados y el botón accesible de las respuestas. La suite completa no tiene fallos y
  `tsc` pasa.
- **No verificado:**
  - la llamita en un **empate en el primer puesto de un mes abierto**, porque el recorrido no
    tiene ese dato; la condición es la misma que la del trofeo (`pos === 1`), que sí se vio
    con el empate de octubre;
  - el mes **en revisión** en pantalla, que sólo existe entre el 1 y el 2;
  - lector de pantalla real, Android y el AAB.

### 19.3 Comprobación del dueño

Con el entorno del recorrido de §18.4, que sigue preparado:
1. `/jugar/trivia/ranking`: «Cómo funciona el ranking» cerrado; abrirlo y cerrarlo.
2. Noviembre: la llamita y «Líder provisional» junto a Martina R.; octubre: los trofeos sin
   llamita.
3. Terminar una partida (la de hoy con un jugador o una del archivo) y desplegar una
   incorrecta y una agotada desde «Ver respuesta correcta».

## 20. Cada juego contiene su propia competencia (25/11/2026)

**Decisión del dueño (25/11/2026):** el ranking de la trivia no debe parecer un ranking
general de Yump Play. Cada juego contiene su competencia. Es un cambio de **organización y
presentación**: no cambian reglas, cálculos, resultados, premios ni datos históricos.

### 20.1 Qué cambió [CONSTRUIDO EN LOCAL]

- **Portada de Yump Play (`/jugar`):**
  - sólo el hero aprobado y las tarjetas de los juegos disponibles;
  - se retiraron el ranking, el podio, la racha, los campeones y la celebración del premio;
  - **no consulta nada de la trivia**: la única llamada es `juegos_estado`, la del interruptor
    del área (medido en el navegador);
  - no hay área general de rankings, ni un acceso a «Mis grupos» sin funcionamiento: «Mis
    grupos» podrá sumarse acá como acceso transversal en la etapa 3.
- **Portada de Trivia Yump (`/jugar/trivia`):**
  - arriba, la **celebración del Don Tito de Oro** si hay un premio sin presentar;
  - en el medio, el inicio de la partida como hasta ahora, con su protagonismo;
  - debajo, la **competencia** (`CompetenciaTrivia.tsx`, antes `AreaTrivia.tsx`):
    - el ranking del mes con el **podio aprobado**: posiciones circulares, la llamita del líder
      provisional y el trofeo sólo para campeones confirmados (el podio pasó a la pieza
      compartida `Podio`, la misma del ranking);
    - tu puesto y «Ver tu fila»;
    - la racha;
    - los campeones del último mes cerrado, con acceso al Don Tito de Oro y a la vitrina;
  - el desafío diario y el archivo siguen igual;
  - la competencia se ve también al **entrar con la partida de hoy ya terminada**: debajo del
    resultado, con la celebración arriba si corresponde. Mientras se juega no se muestra.
- **Premio:**
  - la celebración se presenta una sola vez, como antes: se marca vista al compartir, ver el
    premio o cerrar;
  - la portada general ya no la muestra, así que no puede consumirla;
  - la insignia dice «**Trivia Yump · Don Tito de Oro · Sep 2026**» en «Mi cuenta», en el
    premio y en la vista previa del perfil;
  - al compartir, el enlace lleva a la **vitrina de la trivia**.
- **Vitrina:**
  - ruta propia, `/jugar/trivia/vitrina`, con migas «‹ Trivia Yump» y la subnavegación de la
    trivia, que suma «Vitrina»;
  - **`/jugar/vitrina` se conserva como alias** y muestra la misma pantalla, para no romper
    enlaces: el export estático no permite redirigir desde el servidor;
  - `URL_VITRINA` (mensaje del premio) apunta a la ruta nueva.
- **Nombre del juego: «Trivia Yump»**, como la cabecera aprobada y el mensaje de compartir.
  Cambió en la tarjeta del catálogo, las migas, los kickers y los títulos de página.
  «Desafío diario» se conserva, y el panel editorial no cambió.
- **Resultado de la partida:** sigue mostrando el puesto del mes y la racha; el enlace dice «Ver
  ranking de la trivia».
- **Rutas:** no se renombró ninguna; sólo se sumó `/jugar/trivia/vitrina`.

### 20.2 Verificación

- **Navegador local, 375 px y 1366 px**, con el recorrido de §18.4:
  - `/jugar`: hero y tarjeta «Trivia Yump», sin clasificación; sólo `juegos_estado`, también
    con la sesión del jugador A, que tenía un premio sin presentar;
  - `/jugar/trivia` con A: la celebración arriba, el inicio y debajo la competencia; después de
    «Cerrar» y recargar, la celebración no vuelve;
  - «Mi cuenta» con A: «Trivia Yump · Don Tito de Oro · Sep 2026», sin desborde a 375 px, con
    enlace al premio;
  - vitrina nueva y alias con los mismos tres campeones; premio con «‹ Trivia Yump» y la
    vitrina nueva;
  - jugador B: puesto 14 y racha de 6 días en la portada de la trivia; jugó la tanda de hoy y el
    resultado mostró «#11 del mes», «Racha de 7 días» y «Ver ranking de la trivia»; al recargar,
    el resultado con la competencia debajo;
  - ranking: migas y kicker «Trivia Yump», subnavegación con «Vitrina», podio compartido con la
    llamita;
  - sin desborde horizontal en ninguna pantalla revisada.
- **Tests:** `ranking.test.ts` fija que la portada general no muestra ni consulta la
  competencia, que la portada de la trivia la reúne, la vitrina nueva con su alias y la insignia
  con el juego. La suite completa no tiene fallos; `tsc` y `next build` pasan, con todas las
  rutas `/jugar` estáticas.
- **Entorno:**
  - Docker y el Supabase local se cayeron con el cambio de día y se volvieron a levantar;
  - el recorrido se rearmó con `terminar` + `preparar`, porque la tanda de hoy cambia con la
    fecha y la verificación jugó con B y presentó el premio de A;
  - queda limpio para la comprobación.
- **No verificado:** lector de pantalla real, Android y el AAB.

### 20.3 Comprobación final del dueño (etapa 2)

Con el recorrido de §18.4, rearmado:
1. `/jugar`: sólo el hero y la tarjeta «Trivia Yump».
2. **Jugador A** → `/jugar/trivia`: la celebración arriba, el inicio y la competencia debajo;
   «Cerrar» y recargar: no vuelve. «Mi cuenta»: la insignia con «Trivia Yump».
3. Compartir el premio: el enlace va a `/jugar/trivia/vitrina`.
4. **Jugador B**: puesto 14 y racha en la portada de la trivia; jugar y ver «Ver ranking de la
   trivia» en el resultado.
5. Los tres ajustes de §19.3: el acordeón de reglas, la llamita y las respuestas desplegables.

## 21. Prueba manual: tres ajustes finales de la etapa 2 (25/11/2026)

**Informado por el dueño:** repitió la prueba manual y **el resto del recorrido está OK**.
Quedaron tres ajustes visuales, **construidos en local**. **Únicamente estos tres esperan su
comprobación final.** No cambian reglas, cálculos, resultados, premios ni datos.

### 21.1 Ajustes [CONSTRUIDO EN LOCAL]

1. **Llamita sobre el borde del avatar** (`globals.css`, `.jt-llama`):
   - superpuesta al borde inferior derecho del círculo;
   - anclada a `.jt-av` con posición absoluta, así que se mantiene igual en celular y
     escritorio;
   - medido en 375 px: se monta unos 6 px sobre el aro, sin tapar la cara;
   - mismas reglas: puesto 1 de un mes no cerrado, todos los empatados, y nunca junto al trofeo.
2. **Previa del invitado** (`TriviaPantalla.tsx` → `PreviaInvitado`):
   - el encabezado es el plazo como título: «{plazo} segundos por pregunta, cinco preguntas y sin
     volver atrás. Pensá rápido, pero sin apuro.»;
     - tipografía display, 22 px en celular y 28 px desde 640 px;
     - sin globo y sin «Don Tito:», con Don Tito a la derecha del título;
     - el plazo sale de `plazo_ms` del desafío, no hay un 20 fijo;
   - debajo, dos aclaraciones con título: «Jugás sin competir» y «Tu partida queda en este
     dispositivo», con los textos del dueño; en escritorio van en dos columnas;
   - después las acciones: «Iniciar sesión y competir» como principal y «Jugar sin iniciar
     sesión» como secundaria, que antes decía «Jugar como invitado»;
   - se quitó la nota que repetía la aclaración debajo de los botones;
   - el bloqueo de invitados y las reglas no cambian;
   - la previa competitiva conserva su Don Tito con globo, porque el ajuste fue sólo para el
     invitado.
3. **Volver desde el archivo** (`ArchivoPantalla.tsx`):
   - «Volver a la trivia de hoy» es ahora un botón secundario con flecha a la izquierda, arriba,
     antes del encabezado y del listado;
   - mismo destino, `/jugar/trivia`;
   - se quitó el enlace del final.

### 21.2 Verificación

- **Navegador local, 375 px y 1366 px:**
  - podio de noviembre con la llamita sobre el aro de Martina R. en los dos anchos;
  - previa del invitado sin sesión: título, Don Tito a la derecha sin recortes, aclaraciones y
    acciones en ese orden;
  - archivo con el botón arriba, que lleva a `/jugar/trivia`;
  - sin desborde horizontal.
- **Tests:** `ranking.test.ts` fija:
  - la llamita sobre el borde;
  - el título con el plazo del desafío, sin globo, Don Tito después del título, las
    aclaraciones y el orden de las acciones, sin nota repetida;
  - el botón del archivo antes del listado y sin duplicado.

  La suite completa no tiene otros fallos, y `tsc` pasa.
- **Entorno:** para ver la previa del invitado se borró la marca local de intentos del
  navegador del panel (`yump:jugar:intentos`). La base no se tocó, y el recorrido de §18.4
  sigue preparado.
- **No verificado:** lector de pantalla real, Android y el AAB.

### 21.3 Comprobación del dueño

1. **Sin sesión** → `/jugar/trivia`: la previa nueva. Si el navegador ya empezó el desafío de
   hoy, se ve «Este desafío ya se jugó acá»; para ver la previa, abrir una ventana privada.
2. El podio, en la portada o en el ranking: la llamita sobre el borde del avatar.
3. `/jugar/trivia/archivo`: «Volver a la trivia de hoy» arriba.

## 22. Prueba manual: dos detalles finales de la etapa 2 (26/11/2026)

**Informado por el dueño:** revisó los ajustes de §21 y **el resto de la prueba manual está
aprobado**. Quedan dos detalles, **construidos en local**, que **esperan su comprobación final**.
No cambian reglas, cálculos, resultados, premios ni datos.

### 22.1 Ajustes [CONSTRUIDO EN LOCAL]

1. **Llamita en un círculo negro** (`RankingPiezas.tsx` → `Llamita`; `globals.css`):
   - la llama va centrada dentro de un círculo negro con un borde sutil (blanco al 28 %) y
     espacio alrededor, así que se distingue del aro dorado;
   - el círculo mide 21 px (23 px en el puesto 1) y la llama 16 px (18 px): ajustado al ícono
     tras la revisión del dueño del 26/11, que vio el primer círculo (26/30 px) demasiado grande;
   - conserva la posición de §21: superpuesta al borde inferior derecho del avatar y anclada a
     él;
   - accesibilidad: el círculo lleva `role="img"` y la etiqueta «Líder provisional»;
   - mismas reglas de líder provisional y empates.
2. **Se quitó la aclaración «Tu partida queda en este dispositivo»** de la previa del invitado,
   con su párrafo y sin reemplazo:
   - «Jugás sin competir» queda sola, a todo el ancho, seguida de los botones, sin hueco;
   - se retiró también la regla de dos columnas;
   - es un cambio sólo visual: el guardado local del intento y el bloqueo de intentos no se
     tocaron.

### 22.2 Verificación

- **Navegador local, 375 px y 1366 px:**
  - podio de noviembre, en la portada y en el ranking: círculo negro con la llama centrada
    (desvío 0 px), sobre el borde del avatar y separada del aro;
  - previa del invitado: una sola aclaración y 16 px hasta el primer botón;
  - sin desborde horizontal.
- **Tests:** `ranking.test.ts` fija el círculo (fondo negro, borde, centrado), el `role="img"`
  y que el bloque quitado no vuelva. Suite completa sin fallos y `tsc` pasa.
- **Entorno:**
  - Docker y el Supabase local se cayeron con el cambio de día y se volvieron a levantar;
  - el recorrido se rearmó con `terminar` + `preparar` para tener la tanda de hoy;
  - se borró la marca local de intentos del navegador del panel.
- **No verificado:** lector de pantalla real, Android y el AAB.

### 22.3 Comprobación del dueño

1. El podio, en `/jugar/trivia` o en `/jugar/trivia/ranking`: la llamita en su círculo negro.
2. **Sin sesión** → `/jugar/trivia`: sólo «Jugás sin competir» y los botones. Si el navegador
   ya empezó el desafío de hoy, usar una ventana privada.

## 23. Etapa 2 aprobada (26/11/2026)

**El dueño probó las últimas correcciones (§22, con el círculo de la llamita ya achicado a
21/23 px) y dio por APROBADA la prueba manual de la etapa 2** (informado por el dueño,
26/11/2026). Queda aprobado todo lo construido en local en §17–§22: ranking mensual, Don
Tito de Oro, vitrina, competencia dentro de Trivia Yump y los ajustes visuales.

- **Sigue sólo en local:** migraciones 026 y 027 sin aplicar en Producción; sin push, merge,
  deploy ni AAB.
- **Sale en el mismo próximo AAB** que «¿Sabías que?», «Su música» y la etapa 3.
- **Siguiente:** etapa 3, grupos y torneos privados. Primero, una propuesta funcional y un
  prototipo navegable, en una rama aparte (ver `docs/YUMP-PLAY-ETAPA3.md`).

## 24. Etapa 3: torneos privados de Trivia Yump (26/11/2026)

**Rama `feat/yump-play-etapa3-torneos`** (desde `f0993b5`; antes se llamaba
`feat/yump-play-etapa3-grupos`). Propuesta, decisiones abiertas, recorridos, invitación por
WhatsApp, reutilización sin duplicar partidas y cambios de enlaces para Android:
[`YUMP-PLAY-ETAPA3.md`](YUMP-PLAY-ETAPA3.md). Prototipo con datos ficticios en
`/revision-local/torneos`, sólo en `next dev`. **Las recomendaciones no son reglas aprobadas.**
No hay backend ni migraciones.

**Cambio de diseño del dueño (26/11, noche):** el usuario crea directamente un **torneo** e
invita a ese torneo; los grupos permanentes quedan fuera de esta funcionalidad (podrán servir
para otro proyecto). Cada torneo tiene sus participantes, invitación, administración,
clasificación y campeón, y entrar a uno no inscribe en torneos futuros. La invitación principal
es **«Enviar por WhatsApp»**. Esto **reemplaza** la primera versión de la propuesta (grupos con
torneos adentro, commit `890fa02`) y deja como antecedente §3.7, §7.3, §7.5, §16.3 y P-09, que
llevan una nota. Los límites de grupos (50 / 3 / 5) no se trasladan: los de torneos están en
`YUMP-PLAY-ETAPA3.md` §3.6.

**Simplificación de UX y campeón automático (dueño, 27/11):** una pantalla principal por
torneo (nombre y fechas, estado como etiqueta, acción principal, clasificación y tu puesto,
reglas en un solo acordeón, «Salir del torneo» al final), invitación compacta en un solo lugar,
«Finalizando» en lugar de «En revisión» y la administración en «Opciones del torneo». **El
campeón lo determina Yump automáticamente** al cierre definitivo; ni el organizador ni un
administrador lo eligen. Detalle en `YUMP-PLAY-ETAPA3.md` §1 y §2.1. Las demás decisiones de
§3 siguen abiertas.

⚠️ **Reemplazado el 05/12** (`YUMP-PLAY-ETAPA3.md` §11.17): ahora se puede entrar hasta el final del
último día y quien entra tarde suma desde su día de ingreso.

**Inscripción hasta el inicio (dueño, 27/11):** la inscripción cierra cuando empieza el
torneo; una vez comenzado no entran participantes nuevos, así que se eliminó la regla que
sumaba resultados anteriores al ingreso. El acordeón «Cómo funciona el torneo» usa el texto del
dueño, sin la referencia a medianoche ni las 24 horas de revisión
(`YUMP-PLAY-ETAPA3.md` §2.1, §3.2 y §3.3).

## 25. «Mi vitrina»: la colección personal de premios de Yump Play (27/11/2026)

**IMPLEMENTADA EN LOCAL (27/11, noche):** `/cuenta/vitrina` (`?juego=`) con `yump_mi_vitrina()`
de la migración 028, la tarjeta 🏆 en la cuadrícula de Mi cuenta y los textos de §25.2 ya
cambiados en el producto (`YUMP-PLAY-ETAPA3.md` §10). Lo que sigue de §25 describe el diseño
aprobado; las menciones a «prototipo» son su historia.

**Aprobado por el dueño (27/11), con la ubicación corregida el mismo día (§25.1, punto 1):**
una vitrina **personal** que reúne los premios de **todos los juegos** de Yump Play, no sólo de
la trivia. Por ahora es **prototipo y documentación**:
no hay backend, tablas ni pantallas reales nuevas (rama local `feat/yump-play-etapa3-torneos`).

### 25.1 Organización

1. **Acceso (ubicación corregida por el dueño, 27/11):** en «Mi cuenta», **un único acceso «Mi
   vitrina»**, sin duplicarlo en otra parte del perfil. El perfil deja de acumular una insignia
   por cada victoria. **No va primero ni destacado arriba:** se conservan el contenido y el
   orden actuales del perfil (saludo con editar perfil y configuración, «Mi lista», «Me
   gustaron», «Vistos recientemente») y «Mi vitrina» entra en la **cuadrícula de accesos que ya
   existe**, en el lugar de «Mis emblemas»:

   | | Izquierda | Derecha |
   |---|---|---|
   | Fila 1 | «Yumpeá» (igual que hoy) | **«Mi vitrina»** (🏆) |
   | Fila 2 | «Mis amigos» · Próximamente (igual que hoy) | — |

   Misma tarjeta que las actuales (`.hub-tile`: mismo tamaño y estilo, ícono arriba y nombre
   abajo), con un ícono de **trofeo**; la tarjeta entera es el enlace. **«Mis emblemas» se
   verificó antes de retirarlo:** es sólo un placeholder (un `div` fijo con candado y
   «Próximamente» en `components/UserHub.tsx`, sin enlace, datos ni lógica). La única otra
   mención es una idea de insignias por trailers en
   `docs/superpowers/specs/2026-07-21-trailer-zone-design.md` (fase 7), que nunca se
   construyó.
2. **Mi vitrina:** una tarjeta por **juego con premios** (imagen o ícono, nombre y cantidad
   total de premios). Los juegos sin premios no aparecen. En celular, una columna; desde
   720 px, dos.
3. **Premios de un juego:** al tocar la tarjeta se abre la colección del juego, **agrupada por
   tipo de premio** («Don Tito de Oro ×3», «Torneos ganados ×5»), sin una tarjeta grande por
   victoria. Cada grupo se despliega y lista sus victorias, la más reciente primero:
   - premio mensual: **mes y año** («Octubre de 2026»);
   - torneo: **nombre y fecha** («Semana de terror · 8 de noviembre de 2026»);
   - un empate exacto dice «Compartido», y sigue siendo una victoria propia.

   **Agrupar es sólo presentación:** cada victoria se conserva individualmente en el historial;
   nada se combina ni se elimina. El recorrido es **Mi vitrina → juego → premios**, con regreso
   visible arriba («‹ Mi cuenta», «‹ Mi vitrina») y al pie («‹ Volver a Mi vitrina»).
4. **Preparada para otros juegos:** cada juego declara sus propios tipos de premio
   (`TIPOS_PREMIO` en `lib/vitrina/vitrina-nucleo.ts`). Sumar un juego con premios es sumar
   entradas, sin rediseñar la vitrina. Una victoria de un tipo que el catálogo no conoce se
   muestra igual («Otros premios»): nunca se pierde. **No hay premios ni reglas para juegos
   futuros.**
5. **Sin premios:** «Tu primer premio te espera» y el botón «Explorar Yump Play» (`/jugar`).
6. **Dos vitrinas distintas:** la **vitrina pública de campeones** de Trivia Yump
   (`/jugar/trivia/vitrina`) conserva su función actual. **«Mi vitrina» es la colección
   personal** y, por ahora, **sólo la ve su dueño** (la pantalla lo dice: «Sólo vos ves tu
   vitrina.»).
7. **Identidad visual:** se conservan los estilos de Yump Play y el modo oscuro. El **trofeo
   dorado** es sólo del Don Tito de Oro; la **medalla plateada con la claqueta**, de los
   torneos. Los premios **se siguen asignando automáticamente**: la vitrina sólo organiza cómo
   se presentan.

### 25.2 El texto que reemplaza «Insignia permanente en su perfil»

En «Qué recibe quien gana» del Don Tito de Oro (texto propuesto, visible en el prototipo en
«Don Tito de Oro (texto nuevo)»):

| Antes | Propuesto |
|---|---|
| **Insignia permanente** · En su perfil, con el mes y el año. | **En su vitrina personal** · Cada Don Tito de Oro se guarda en Mi vitrina, con el mes y el año. |
| **Lugar en la vitrina** · Junto a los campeones anteriores. | **Lugar en la vitrina de campeones** · Junto a los campeones anteriores. |
| **Para compartir** · Un mensaje con el resultado y el enlace a la vitrina. | **Para compartir** · Un mensaje con el resultado y el enlace a la vitrina de campeones. |
| «Tus insignias» (lista de insignias) | «En tu vitrina» · «Tenés N Don Tito de Oro.» · «Ver en Mi vitrina» |
| «La insignia lleva el mes y el año en que se ganó, y queda para siempre.» / «Así se ve en el perfil» | «Cada Don Tito de Oro queda en la vitrina personal de quien lo gana, con el mes y el año.» |

«Vitrina» a secas pasa a decir «vitrina de campeones» donde puede confundirse con la personal.

**Referencias del producto real que cambiaron con la implementación (27/11, noche; hechas):**
- `components/juegos/trivia/PremioPantalla.tsx`: los textos de la tabla de arriba.
- `components/juegos/trivia/CompetenciaTrivia.tsx`: «Ya está en la vitrina y en tus insignias»
  → «Ya está en la vitrina de campeones y en tu vitrina personal».
- `components/UserHub.tsx`: se quita `<InsigniasCuenta />` de debajo del saludo (y el
  componente `components/juegos/trivia/InsigniasCuenta.tsx`), y en `.hub-tiles` el `div` «Mis
  emblemas · Próximamente» pasa a ser el enlace «Mi vitrina» (🏆), después de `<PelimatchTile />`
  y antes de «Mis amigos»; el resto del perfil no cambia. Si Yumpeá estuviera oculto
  (`SALAS_VISIBLES`), «Mi vitrina» queda primera en la cuadrícula, sin cambiar de lugar
  relativo.
- `YUMP-PLAY-ETAPA3.md` §2: el torneo ya no agrega una insignia al perfil (corregido).
- Las descripciones de la etapa 2 en este documento (§17 a §23: «insignia permanente», «la
  insignia en Mi cuenta») describen el **comportamiento real actual** y quedan como
  antecedente; no se reescriben.

### 25.3 Modelo (puro, sin backend)

`lib/vitrina/vitrina-nucleo.ts` (+ test, 6 casos): `Victoria` (un reconocimiento: juego, tipo,
fecha, mes o evento, compartido), `TipoPremio` (juego, nombre del grupo, distinción `oro` /
`medalla` / `generica`, forma `mes` / `evento`), `tarjetasVitrina` (sólo juegos con premios, en
el orden del catálogo), `coleccionDeJuego` (grupos por tipo, todas las victorias, la más
reciente primero) y los textos («Octubre de 2026», «8 de noviembre de 2026», «8 premios»).
Hoy sólo lo usa el prototipo.

**Para el backend (pendiente, sin implementar):** la vitrina **no necesita tabla propia**:
lee los reconocimientos que cada juego ya guarda (en la trivia, los Don Tito de Oro de la
migración 027 y los campeones de torneo de `torneo_campeones`, §6 de la etapa 3) a través de
una función que devuelva sólo los de la cuenta que pregunta. Queda abierto con el resto de la
implementación.

### 25.4 Prototipo

En `/revision-local/torneos` (mismas guardas: 404 en producción, fuera del artefacto Android):
pantallas «Mi cuenta» (con el contenido y el orden del perfil real y la cuadrícula Yumpeá |
Mi vitrina / Mis amigos), «Mi vitrina», «Mi vitrina · Trivia Yump» y «Don Tito de Oro (texto
nuevo)». La barra de revisión elige la **persona** (con muchas victorias: 3 Don Tito de Oro y
5 torneos; con un solo premio; sin premios) y puede **sumar «Juego B»**, un juego y un premio
**ficticios** para comprobar que entra otro juego sin rediseñar. Ese ejemplo se identifica
**sólo en la barra**; no es un juego ni un premio anunciado. Archivos:
`components/juegos/torneos/prototipo/PrototipoVitrina.tsx` y `vitrina-datos.ts`; estilos
`.jt-vi-*` al final de `app/globals.css`.

### 25.5 Verificación

- **Navegador local, 375 px:** Mi cuenta con un solo acceso «Mi vitrina» → Mi vitrina con la
  tarjeta de Trivia Yump (arte entero, «8 premios») → la colección con «Don Tito de Oro ×3» y
  «Torneos ganados ×5», cada grupo desplegable con sus victorias (meses con «Compartido»;
  torneos con nombre y fecha). Persona sin premios: «Tu primer premio te espera» y «Explorar
  Yump Play». Sin desborde horizontal.
- **1366 px:** con «Juego B» activado, dos tarjetas en dos columnas («Trivia Yump · 8 premios»,
  «Juego B · 2 premios»); la colección de «Juego B» muestra su propio tipo; «Don Tito de Oro
  (texto nuevo)» con los textos de §25.2 y «Tenés 3 Don Tito de Oro». Sin desborde.
- **Tests:** `vitrina-nucleo.test.ts` (6) y 6 casos nuevos en `prototipo.test.ts` (acceso
  único sin insignias, recorrido con regreso, estado vacío, oro sólo para el Don Tito de Oro,
  juego ficticio sólo en la barra, texto nuevo y vitrina pública intacta). Suite completa:
  2736 tests, 2720 pasan, 0 fallan (16 omitidos); `tsc` pasa.
- **Ubicación corregida (27/11):** a 375 y 1366 px, Mi cuenta muestra saludo, los tres rieles y
  la cuadrícula con «Yumpeá» y «Mi vitrina» en la primera fila y «Mis amigos · Próximamente» en
  la segunda, las tres del mismo tamaño (166×92 en celular, 338×92 en escritorio); tocar «Mi
  vitrina» abre la vitrina. Un solo acceso. Suite completa: {suite}; `tsc` pasa.
- **No verificado:** lector de pantalla real y Android. No hay backend que probar.

**Siguiente paso:** el dueño revisa el recorrido. La implementación real (función de lectura,
pantalla en `/cuenta`, cambio de los textos de §25.2) va con la de la etapa 3, en local y sin
push, merge, deploy, migraciones remotas ni AAB hasta su autorización. Las demás decisiones
pendientes de la etapa 3 siguen abiertas.

## 26. Etapa 3 implementada en local (27/11/2026, noche)

El dueño aprobó las siete reglas de torneos con ajustes, la UX, las invitaciones y «Mi
vitrina», y pidió la implementación local. Hecho en la rama `feat/yump-play-etapa3-torneos`:
migración **028** (sólo en la base local), pantallas reales de torneos dentro de Trivia Yump,
enlace público `/torneo/<token>`, vuelta a la invitación tras iniciar sesión, App Link e
`intent-filter` para Android, Mi vitrina y el reemplazo de las insignias. Batería local 22 de
22; suite completa 2733 tests, 2717 pasan, 0 fallan (16 omitidos); `tsc` y `next build` pasan. Reglas finales, verificación, recorrido
manual y pendientes de Android y Producción: `YUMP-PLAY-ETAPA3.md` §1.1 y §10. Sin push, merge,
deploy, migraciones remotas ni AAB.
