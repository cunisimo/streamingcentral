# «Yump Play» · Etapa 3: torneos privados de Trivia Yump

> **Propuesta funcional y prototipo navegable, versión 2 (26/11/2026, noche), con la
> simplificación de UX del 27/11.** El dueño
> cambió el diseño: **el usuario crea directamente un torneo e invita a ese torneo**. Los
> grupos permanentes quedan **fuera** de esta funcionalidad, y podrán servir para otro
> proyecto. Esta versión **reemplaza entera** a la anterior (grupos con torneos adentro, commit
> `890fa02`); no hay dos diseños vigentes.
>
> **27/11:** el dueño pidió simplificar el prototipo (una pantalla principal por torneo,
> invitación compacta, reglas en un solo acordeón, «Finalizando», administración en «Opciones
> del torneo») y **confirmó que el campeón lo determina Yump automáticamente** (§1, §2.1).
>
> Las recomendaciones de §3 **NO son reglas aprobadas**: esperan la decisión del dueño. Las
> de la versión anterior tampoco lo eran. No se implementó backend, no hay migraciones y no se
> cambió nada de lo aprobado en las etapas 1 y 2.
>
> Documento general del área: [`YUMP-PLAY.md`](YUMP-PLAY.md). Estado vigente:
> [`ESTADO.md`](ESTADO.md).

## 0. Base, dependencias y cómo revisarlo

- **Rama:** `feat/yump-play-etapa3-torneos`, sólo local (se llamaba
  `feat/yump-play-etapa3-grupos`; se renombró con el cambio de diseño). Sale de
  `feat/yump-play-etapa1` en `f0993b5` (la etapa 2 aprobada, `YUMP-PLAY.md` §23). Sin push,
  merge, deploy, migraciones remotas ni AAB.
- **Depende de lo que todavía está sólo en local:** las migraciones 026 (partidas) y 027
  (ranking mensual). La etapa 3 se apoya en sus tablas (§6) y tiene que ir **después** de
  ellas, en el mismo próximo AAB que «¿Sabías que?» y «Su música».
- **Prototipo:** `http://localhost:3160/revision-local/torneos` con el servidor
  `yump-play-app-local`. No necesita la base: los datos son ficticios y la fecha está fija en
  el **jueves 26/11/2026, 18:30**.
  - Todo lo que es de **revisión** vive sólo en la barra rayada de arriba, separada del
    producto: la pantalla, el **torneo de ejemplo** (programado, en juego, finalizando,
    terminado, empate y sin campeón), **«Ver como»** (organizador o participante), el estado
    del enlace de invitación, **WhatsApp** («Abrir de verdad» o «Simular bloqueo»), «Con
    sesión / Sin sesión», **«Simular el cierre automático»** (en un torneo finalizando) y las
    decisiones pendientes (§3.N) que afectan la pantalla. La interfaz del producto no lleva
    marcas de propuesta.
  - Responde 404 en un build de producción y no viaja en el artefacto Android (`revision-local`
    está en `APP_FUERA`). Lo fija `components/juegos/torneos/prototipo/prototipo.test.ts`.
  - La ruta anterior, `/revision-local/grupos`, ya no existe.
  - El mismo prototipo tiene también **«Mi vitrina»** (Mi cuenta → Mi vitrina → el juego), con
    su propia selección de persona en la barra (`YUMP-PLAY.md` §25).
- **Archivos:**
  - `lib/torneos/torneo-nucleo.ts` (+ test): fechas, estados, inscripción, límites, enlace,
    mensaje, apertura de WhatsApp, destino después de iniciar sesión y clasificación. Puros.
    Sólo los usa el prototipo.
  - `components/juegos/torneos/prototipo/` (pantallas y datos ficticios).
  - `app/revision-local/torneos/page.tsx` y `lib/torneos/prototipo-habilitado.ts` (guarda).
  - Estilos `.jt-to-*` al final de `app/globals.css`.

## 1. Base acordada por el dueño [CONFIRMADA]

Del 26/11 (tarde) y del cambio de diseño del 26/11 (noche):

- **Se crea directamente un torneo** y se invita a personas **a ese torneo**. No se crea ni se
  pide un grupo, tampoco como paso implícito que después aparezca en la interfaz.
- Cada torneo tiene **sus participantes, su invitación, su administración, su clasificación y
  su campeón**. Incorporarse a uno **no inscribe en torneos futuros**.
- Duraciones ofrecidas: **una semana, medio mes o un mes completo**.
- **Cuenta obligatoria** para competir. Invitados y archivo no suman.
- **Una sola partida diaria:** su resultado sirve para el ranking general y para los torneos
  que correspondan, sin duplicarla.
- Clasificación: **más aciertos y, a igualdad, menor tiempo total**, incluidas incorrectas y
  agotadas.
- Nombre y avatar: **los del perfil**.
- **Premio del torneo diferenciado** del Don Tito de Oro del campeonato general.
- **Invitación por WhatsApp como acción principal**, con el mensaje y el enlace preparados.
  El enlace es **del torneo**, conserva el destino después de iniciar sesión y es
  **renovable** (renovarlo invalida el anterior sin expulsar a quienes ya entraron).
- Sin chat, sin imágenes subidas, sin servicios nuevos de pago ni Upstash.
- La competencia **permanece dentro de Trivia Yump**; Yump Play sigue como catálogo.
- Cada torneo y cada clasificación **identifica su juego**. No se construye nada para juegos
  futuros.
- **La inscripción cierra cuando empieza el torneo** (27/11). Hay que sumarse antes del
  inicio; una vez comenzado no entran participantes nuevos. Por eso no existe la regla de
  sumar resultados anteriores al ingreso (§3.3).
- **El campeón lo determina Yump, automáticamente** (27/11). Ni el organizador ni un
  administrador lo eligen ni lo modifican. Al cierre definitivo y con las partidas pendientes
  resueltas: más aciertos; a igualdad, menor tiempo total (incluidas incorrectas y agotadas);
  un empate exacto comparte posición y reconocimiento. El campeón y su medalla aparecen sin
  confirmación humana, y el proceso tolera reintentos sin duplicar reconocimientos. La
  condición mínima de participantes y los demás casos sin aprobar siguen pendientes (§3.4):
  no se declara un campeón por defecto para resolverlos.

Los límites de la versión anterior (50 integrantes, 3 grupos creados, pertenencia a 5) eran
**de grupos** y no se trasladan: los de torneos son una decisión abierta (§3.6).

## 2. Organización propuesta

- **Acceso:** una pestaña **«Mis torneos»** en la subnavegación de Trivia Yump, entre «Ranking
  del mes» y «Don Tito de Oro». La portada general (`/jugar`) **no cambia**.
- **El torneo es del juego.** Cada torneo lleva `juego = 'trivia'`, y toda pantalla lo muestra
  («Torneo · Trivia Yump» en la pantalla del torneo y «Trivia Yump · fechas» en Mis torneos).
- **Rutas propuestas** (fijas, por el export estático de Android):
  - `/jugar/torneos`: Mis torneos (los que organizo y en los que participo);
  - `/jugar/torneos/crear`: crear torneo;
  - `/jugar/torneos/torneo?id=…`: la pantalla principal del torneo (§2.1);
  - `/jugar/torneos/invitacion?c=…`: abrir una invitación;
  - `/torneo/<token>`: el enlace público que se comparte (§7).
- **Reconocimiento del torneo:** una **medalla plateada con la claqueta 🎬** y aro violeta. No
  usa el trofeo ni el dorado, que siguen siendo sólo del Don Tito de Oro. **No se agrega una
  insignia por torneo al perfil** (dueño, 27/11): cada torneo ganado se guarda en **«Mi
  vitrina»**, dentro del grupo «Torneos ganados» de Trivia Yump, con su nombre y su fecha
  (`YUMP-PLAY.md` §25).

### 2.1 Pantalla principal del torneo (simplificación del 27/11)

Una sola pantalla por torneo, con esta jerarquía:

1. **Nombre y fechas** (y quién organiza).
2. **Estado como etiqueta**, no interactiva: «Programado», «En juego», «Finalizando» o
   «Terminado». El usuario no elige el estado: lo determina el torneo.
3. **Acción principal** según el estado:
   - programado: «Empieza el [día] a las 00:00» y cuántos días faltan;
   - en juego: el avance («Día 4 de 7») y «Jugar el desafío de hoy»;
   - finalizando: «Resultados finales el [fecha] a las [hora]»;
   - terminado: el campeón con su medalla (o «Este torneo terminó sin campeón»).
4. **Invitación** (sólo quien organiza y sólo antes de que empiece, porque la inscripción cierra
   al empezar): una fila «Invitá a alguien» + «Enviar por WhatsApp» (§5).
5. **Clasificación y tu puesto**: «Clasificación provisional» mientras se juega o finaliza
   (sin campeón ni medalla), «Clasificación final» al terminar. En programado, la lista de
   anotados.
6. **«Cómo funciona el torneo»**: el único acordeón con las reglas, cerrado por defecto, sólo
   en esta pantalla. Texto del dueño (27/11), con las fechas reales de cada torneo:
   - Sumate antes del inicio. Las inscripciones cierran cuando empieza el torneo.
   - Del [fecha de inicio] al [fecha de fin], jugá la trivia diaria con tu cuenta. No tenés que
     jugar otra partida: tu resultado suma en este torneo y en el ranking general de la
     trivia.
   - Gana quien acumule más respuestas correctas. Si hay empate, gana quien haya tardado menos
     en total, incluyendo las respuestas incorrectas y las preguntas sin responder.
   - Si también empatan en tiempo, comparten el puesto. Si quedan primeros, comparten la
     medalla.
   - Cuando se confirman los resultados finales, Yump anuncia automáticamente al campeón.
   - Jugar sin iniciar sesión y las partidas del archivo no suman.

   Estas reglas no se repiten fuera del acordeón. Se quitaron la referencia a las partidas que
   terminan después de medianoche y la afirmación de que la revisión dura exactamente 24 horas:
   el estado «Finalizando» sólo muestra «Resultados finales el [fecha] a las [hora]», según el
   plazo que se acuerde (§3.4).
7. **Acciones secundarias al final**: «Salir del torneo», un botón discreto sin tarjeta ni
   título, con una confirmación breve. A quien organiza le pide pasar la organización antes.
   No se muestra mientras el torneo finaliza ni cuando terminó.

**«Opciones del torneo»** (botón ⋯ junto al estado, sólo para quien organiza, con ese nombre
accesible) agrupa lo administrativo: cambiar el nombre, abrir o cerrar inscripciones y renovar
el enlace (las tres, sólo antes de que empiece), participantes (quitar con bloqueo y desbloquear), pasar la
organización y cancelar (si no empezó). Las acciones peligrosas se confirman al ejecutarlas,
con el foco inicial en «Volver». **No hay ninguna acción para elegir, coronar ni confirmar un
campeón.**

Se eliminaron: los estados como botones, las marcas «Propuesta N» en la interfaz, la
pantalla de administración aparte, la pantalla de campeón aparte, la fila de círculos con los
días, la frase de medianoche repetida, la vista previa del mensaje, el cuadro del enlace, la
tarjeta «Tu participación», el resumen grande al crear y la tarjeta «¿Cómo funcionan?».

## 3. Decisiones pendientes: recomendación y ejemplo

Sólo las que siguen abiertas. Todos los ejemplos usan **hoy = jueves 26/11/2026**; las fechas
son siempre días argentinos.

Lo que se adapta de la propuesta anterior se dice en cada punto. **Desaparece** la decisión de
continuidad y superposición (era un torneo por vez dentro de un grupo): cada torneo es
independiente y nada impide que una persona juegue dos a la vez, dentro de los límites de §3.6.

### 3.1 Qué es exactamente «un mes completo»

- **Recomendación:** el **mes calendario siguiente**, del 1 al último día (28 a 31 días).
  - Coincide con el mes del ranking general y con su cierre, y es lo que la gente entiende por
    «el mes de diciembre».
  - Una semana y medio mes son 7 y 15 días seguidos, el primero y el último incluidos.
  - Un día sin tanda cuenta como día del torneo, pero no suma a nadie (igual que en el ranking).
- **Ejemplo:** creado hoy, un mes completo va del mar 1/12 al jue 31/12 y el mensaje dice «por
  31 días». «Diciembre de series» del prototipo es así.
- **Alternativa:** 30 días fijos desde el día de inicio elegido. Se explica fácil, pero queda
  desfasado del mes del ranking y del Don Tito de Oro.

### 3.2 Inicio del torneo e inscripciones antes del inicio

**Decidido por el dueño (27/11):** la inscripción **cierra cuando empieza el torneo**. Ya no es
parte de esta decisión. Siguen abiertos el día de inicio y el manejo de las inscripciones
antes de empezar.

- **Recomendación:**
  - **Inicio del torneo:** nunca el día en que se crea. Arranca a las **00:00 de un día
    siguiente**: por defecto mañana, o el día que elija quien organiza dentro de los próximos
    14. El de un mes completo empieza el día 1. Así siempre hay un tiempo para invitar.
  - **Inscripciones abiertas desde que se crea** el torneo hasta que empieza.
  - **Quien organiza puede cerrarlas antes** y volver a abrirlas. Cerrarlas no saca a nadie.
  - Sólo quien organiza envía la invitación (el mensaje dice «que armé»). Un participante
    puede reenviar el mismo enlace, pero la pantalla no se lo ofrece.
- **Ejemplo:** Alex crea «Copa del sillón» hoy a las 18:30, medio mes desde el lun 30/11.
  - Hoy mismo la manda por WhatsApp; Martina entra el sábado.
  - El lun 30/11 a las 00:00 el torneo empieza y el enlace muestra «El torneo ya empezó».
- **Alternativa:** que empiece cuando quien organiza lo decida («Empezar ahora»). Más
  flexible, pero puede arrancar a mitad de un día y dejar la partida de ese día a medias.

### 3.3 Resultados previos al ingreso: YA NO APLICA

Como la inscripción cierra al empezar (§3.2), nadie entra con el torneo en marcha: todos los
participantes están anotados desde el primer día. El dueño pidió eliminar la regla que
sumaba resultados anteriores al ingreso, y el prototipo ya no la muestra.

### 3.4 Cierre definitivo y anulaciones posteriores

Que el campeón lo asigna Yump automáticamente ya está **confirmado** (§1). Siguen abiertos el
horario exacto del cierre, el tratamiento de anulaciones posteriores y la condición mínima de
participantes. En pantalla, el período de revisión se presenta como **«Finalizando»** con
«Resultados finales el [fecha] a las [hora]» y la clasificación provisional; es presentación y
no fija el horario.

- **Recomendación** (aplicada a cada torneo; el plazo exacto es lo que falta acordar):
  - **En juego** desde las 00:00 del primer día hasta las 00:00 del día siguiente al último.
  - **Finalizando** después, durante un plazo de revisión: se terminan las partidas del último
    día, una pregunta todavía puede anularse, la tabla puede moverse y no hay campeón. La
    recomendación es usar el mismo margen que el cierre del ranking mensual, con resultados
    finales a las 00:00 del segundo día posterior al último (es lo que muestra el prototipo).
  - **Terminado** al confirmarse los resultados finales: la tabla final se congela y Yump
    otorga la medalla al primero (a todos, si hay empate exacto).
  - **Una anulación posterior no cambia** la tabla final ni la medalla del torneo, igual que con
    el Don Tito de Oro. El ranking general sigue sus propias reglas, que no se tocan.
  - Hay campeón sólo si **al menos dos participantes jugaron** algún desafío del período. Si
    no, termina «sin campeón».
  - Se cierra sin tareas programadas: lo hace la primera lectura posterior al plazo, como
    `trivia_cerrar_mes`.
- **Ejemplo:** «Quincena de estrenos» (11/11 al 25/11) está **en revisión hoy**, con Rocío 1.ª
  por 25,7 s sobre Alex.
  - Si a las 15:00 se anula una pregunta del 25/11, la tabla se recalcula.
  - El vie 27/11 a las 00:00 queda terminado y Rocío (o quien quede primero) recibe la
    medalla.
  - Si el lunes se anula otra pregunta de esa quincena, la medalla de Rocío no cambia.
- **Alternativa:** cerrar al terminar el último día. Es más rápido, pero un campeón podría
  cambiar después por una anulación, y eso ya se descartó para el Don Tito de Oro.

### 3.5 Salida, expulsión, organización y baja de cuenta

- **Recomendación** (sigue P-09; antes era por grupo, ahora es por torneo):
  - **Salir:** cualquier participante, mientras el torneo no terminó.
    - Deja de aparecer en su clasificación. Sus partidas siguen en el ranking general.
    - Puede volver con un enlace vigente mientras el torneo siga; reaparece con sus partidas del
      período, porque son las mismas.
    - Un torneo terminado conserva su tabla final: nadie «sale» de él.
  - **Quitar:** sólo quien organiza. Es salir **más un bloqueo**: no puede volver con el enlace
    hasta que lo desbloquee. Vale para ese torneo y para ningún otro.
  - **Pasar la organización** a cualquier participante. Quien organizaba sigue participando.
    **Quien organiza no puede salir** sin pasarla antes.
  - **Cancelar:** sólo un torneo **programado**. Uno en juego no se cancela ni cambia de fechas
    ni de nombre.
  - **Eliminar la cuenta:**
    - en torneos programados o en juego, la persona desaparece;
    - en torneos terminados, su fila queda como «Cuenta eliminada», sin nombre ni avatar, y una
      medalla otorgada no se reasigna;
    - si organizaba, la organización pasa a **quien entró primero** a ese torneo; si no queda
      nadie, el torneo se cancela.
- **Ejemplo:**
  - Alex quita a Gonza de «Semana de cine»: Gonza sale de la tabla y su enlace muestra «No
    podés entrar a este torneo». En «Diciembre de series» puede entrar si Alex lo invita.
  - Alex pasa la organización de «Semana de cine» a Martina y recién ahí puede salir.
- **Alternativa:** quitar sin bloquear. Pero el enlace vigente lo deja volver al instante y
  quitar no tiene efecto.
- ⚠️ **A revisar con la regla de inscripción (27/11):** «puede volver con un enlace vigente
  mientras el torneo siga» se escribió antes de decidir que la inscripción cierra al empezar.
  Con esa regla, volver sólo es posible **antes del inicio**; una vez empezado, salir sería
  definitivo (y quitar, también). El texto del diálogo «¿Salir del torneo?» del prototipo
  todavía dice «Podés volver con el enlace mientras el torneo siga»: se ajusta cuando se
  decida este punto.

### 3.6 Límites de torneos creados y participaciones simultáneas

- **Recomendación** (se cuentan sólo torneos **sin terminar**: programados, en juego o en
  revisión):
  - **Organizar hasta 3 a la vez.** Alcanza para una semana, una quincena y el mes que viene en
    paralelo, y evita torneos abandonados en serie.
  - **Participar en hasta 10 a la vez**, contando los que organiza.
  - **Hasta 50 participantes por torneo**, organizador incluido.
  - Los terminados no cuentan: el historial no tiene tope.
  - Cuando se llega a un límite, el botón «Crear torneo» se desactiva o la invitación lo
    explica, con cuándo se libera el lugar.
- **Ejemplo:** Alex organiza «Semana de cine» y «Diciembre de series» (2 de 3) y participa en 3
  de 10. Crea «Copa del sillón» y llega a 3 de 3: «Crear torneo» se desactiva hasta que termine
  «Semana de cine», el dom 29/11.
- **Alternativa:** sin límite de creados y con tope sólo de participantes. Más libre, pero nada
  frena a quien abre torneos y los abandona, y cada torneo activo suma una consulta de
  clasificación.

## 4. Recorridos del prototipo

| Recorrido | Cómo llegar | Qué muestra |
|---|---|---|
| Mis torneos | Pantalla «Mis torneos» | «Organizás» y «Participás»: estado (etiqueta), juego y fechas, una línea de situación y tu puesto; «+ Crear torneo» (desactivado al llegar al límite); sin sesión, el pedido de cuenta |
| Crear torneo | «+ Crear torneo» | Nombre, duración, inicio y una línea con el período; al crear, la pantalla del torneo |
| Pantalla del torneo | Barra: «Torneo» + «Ver como» | La jerarquía de §2.1 en cada estado y rol: programado, en juego, finalizando, terminado, terminado con empate y sin campeón |
| Enviar por WhatsApp | Pantalla del torneo, como organizador | «Invitá a alguien» + el botón; alternativas sólo si falla (§5) |
| Opciones del torneo | Botón ⋯ junto al estado | Menú con las acciones administrativas y sus confirmaciones |
| Salir del torneo | Al final de la pantalla del torneo | Confirmación breve; a quien organiza le pide pasar la organización |
| Cierre automático | Barra: «Simular el cierre automático» en un torneo finalizando | Pasa a «Terminado» y aparecen el campeón y su medalla, sin ninguna acción del organizador |
| Invitación sin sesión | Barra: «Invitación sin sesión» | «Maratón de series» (programado): quién invita, fechas, cuándo empieza y cuántos anotados; «Iniciar sesión para participar», vuelta a la invitación y «Participar en este torneo» |
| Estados del enlace | Barra: «Enlace» | Ya empezó, renovado, inscripciones cerradas, completo, límite de participaciones, bloqueado, terminado, ya participás |

## 5. Invitación por WhatsApp

### 5.1 Mensaje

Con la estructura del dueño, en texto plano. Nombre, cantidad de días y enlace salen del
torneo (`mensajeInvitacionTorneo`, con test que fija el texto exacto):

```
¡Hola! Sumate al torneo "Semana de cine" que armé en Yump Play. 🏆

Son preguntas rápidas de cine y series, una vez al día por 7 días, y cada segundo cuenta. Respondé rápido y mirá si me pasás en la tabla 👇
https://app.yump.ar/torneo/Hk2v9QpLx7cT
```

### 5.2 Comportamiento propuesto

- **Un solo lugar:** la pantalla principal del torneo, sólo para quien organiza y sólo
  antes de que empiece (la inscripción cierra al empezar). Una fila: **«Invitá
  a alguien» + «Enviar por WhatsApp»**. Al crear un torneo se llega a esa pantalla, sin otra
  sección de invitación.
- **El mensaje no se muestra:** el botón lleva el texto completo aprobado, con nombre,
  duración y enlace reales, y abre `https://wa.me/?text=<mensaje>` sin destinatario. La persona
  elige a quién y confirma en WhatsApp. No hay que copiar ni pegar.
- **Nada se marca como enviado.** Yump no se entera de a quién ni de si se mandó.
- **Las alternativas aparecen sólo si falla la apertura:** «No se pudo abrir WhatsApp» con
  «Otra app» (si hay hoja de compartir), «Copiar mensaje» y «Reintentar». Si copiar también
  falla, recién ahí aparece el mensaje en un cuadro para seleccionarlo.
- **Cómo se abre** (`abrirWhatsapp`): en la web, `window.open` **sin** `noopener` (con
  `noopener` devuelve siempre `null` y no se distingue un bloqueo) y cortando el `opener`; en la
  app Android, navegando a `wa.me`, que el WebView de Capacitor entrega a Android.
- ⚠️ **Lo que se resignó al compactar:** en la app Android, si ninguna app puede abrir `wa.me`,
  Capacitor descarta el error sin avisar, así que esa falla no se detecta y ya no hay
  alternativas siempre visibles. Como `wa.me` es una dirección `https`, el navegador del
  teléfono la abre aunque WhatsApp no esté instalado; queda para la prueba en teléfono.

### 5.3 Qué está comprobado y qué es simulado

| | Estado |
|---|---|
| El enlace `wa.me` lleva el mensaje exacto del dueño con nombre, días y enlace reales | **Comprobado**: test y la URL pedida en el navegador |
| Apertura fallida → aviso con alternativas | **Comprobado en el navegador** (la apertura devolvió `null`) |
| Alternativas ocultas mientras no falle | **Comprobado** (test y navegador) |
| WhatsApp abriéndose con el mensaje en un teléfono o en WhatsApp Web | **No comprobado** (el navegador de prueba no abre ventanas nuevas) |
| La app Android pasando `wa.me` a WhatsApp | **No comprobado** |
| Envío, destinatarios y confirmación dentro de WhatsApp | Fuera de Yump, **no se registra** |
| Renovar el enlace | **Simulado**: cambia el enlace del botón |

## 6. Qué se reutiliza sin duplicar partidas

- **Ninguna partida ni resultado se copia por torneo.** La clasificación se calcula al pedirla:
  - fuente: `trivia_partida_totales` (027) ⨝ `trivia_desafios` (fecha dentro del período) ⨝
    participantes del torneo;
  - agrupada por persona; son a lo sumo 50 personas × 31 desafíos;
  - es el mismo total que ya alimenta el ranking mensual: una anulación lo rehace y el torneo
    lo ve en la lectura siguiente, hasta que termina.
- **Lo único que se congela** es la tabla final al terminar, como `trivia_ranking_final`, para
  que salidas, bajas o anulaciones tardías no la cambien.
- **Tablas previstas** (no creadas):
  - `torneos`: `juego` con check `'trivia'`, `nombre`, `duracion`, `inicio`, `fin`,
    `organizador`, `token_invitacion` (renovable), `inscripcion_abierta`, `cancelado_en`;
  - `torneo_participantes` (con fecha de ingreso, para el traspaso de §3.5);
  - `torneo_bloqueos`;
  - `torneo_tabla_final`;
  - `torneo_campeones`, la medalla, separada de `trivia_premios` (que sigue siendo del
    Don Tito de Oro), con **clave única `(torneo, usuario)`**: el cierre automático inserta
    sólo las que faltan (`medallasPendientes` modela esa regla), así un reintento no duplica
    reconocimientos. Ninguna función expuesta permite elegir o cambiar al campeón.
  - Sin tablas de grupos.
- **Patrones que se reutilizan de 026/027 y de las salas:**
  - funciones `security definer` con revoke/grant explícitos;
  - candado por usuario (`pg_advisory_xact_lock`) para los límites de 3 y 10, y por torneo
    para los 50;
  - cierre perezoso sin `pg_cron`, como `trivia_cerrar_mes`;
  - interruptor remoto en `juegos_config` (una clave `torneos`), para poder publicar el AAB con
    los torneos apagados;
  - baja de cuenta con desvinculación de lo cerrado (P-09).
- **Piezas del cliente que se reutilizan:**
  - cabecera, subnavegación, tarjetas, tabla, `PosC`, podio con la llamita y barra «Tu puesto»;
  - `avatarSrc` y `nombreVisible` (perfil, nunca el correo);
  - `enlaceWhatsapp`, `MensajeCompartir`, `esCancelacion` y el plugin `@capacitor/share` (ya
    instalado) para «Compartir con otra app»;
  - el acordeón de reglas.

## 7. Enlaces: cambios que tienen que viajar en el AAB

1. **App Link nuevo `/torneo/`:**
   - un `intent-filter` con `android:autoVerify="true"`, host `app.yump.ar` y
     `pathPrefix="/torneo/"` en `android/app/src/main/AndroidManifest.xml`;
   - es un cambio **nativo**: sólo llega con un AAB nuevo;
   - `assetlinks.json` ya cubre el host, así que no cambia.
   - `/t/` ya es de las fichas de título; por eso el enlace usa `/torneo/` y no una letra.
2. **Traducción en `lib/enlaces-app.ts`** (lista blanca, con tests):
   - `https://app.yump.ar/torneo/<token>` → `/jugar/torneos/invitacion/?c=<token>`;
   - el token es url-safe de 8 a 32 caracteres (`TOKEN_INVITACION`); cualquier otra forma no
     navega.
3. **Rutas fijas en el export:** las de §2 llevan el identificador en la query, como
   `/s/?id=` y `/t/?tipo=&id=`, porque Capacitor no puede enumerar segmentos dinámicos.
4. **Web:**
   - `/torneo/[token]` como ruta dinámica fuera del artefacto (como `/sala/[id]`, en
     `APP_FUERA`);
   - genera la vista previa para WhatsApp: nombre del torneo y de quien organiza, sin leer
     datos privados (D-05 / R-07);
   - después lleva a la invitación.
5. **Volver al destino después de iniciar sesión** (`destinoTrasLogin`, con tests):
   - hoy `/cuenta` no recuerda de dónde se vino;
   - se suma `?volver=` con **lista blanca**: sólo `/jugar/torneos/invitacion/?c=<token>` con
     un token bien formado; otra ruta, otro host, `//`, esquemas o parámetros de más → el
     destino de siempre;
   - se guarda en `sessionStorage` para sobrevivir a una recarga y a la confirmación por
     correo (en el prototipo se comprobó la recarga);
   - en Supabase, la URL de retorno tiene que estar en la allowlist de Redirect URLs (cambio de
     panel, se hace con el despliegue).
6. **Abrir WhatsApp desde la app:** no necesita permisos ni `<queries>` en el manifest, porque
   no pregunta si WhatsApp está instalado; sólo navega a `wa.me`. Hay que probarlo en teléfono
   antes del AAB.
7. **Opcional, a decidir:** los enlaces de desafío (`/jugar/trivia?desafio=`) hoy abren el
   navegador aunque la app esté instalada. Sumar `/jugar/` al mismo AAB costaría un filtro
   más.

## 8. Qué se verificó y qué no

Verificación de la simplificación del 27/11, en el navegador local:

- **Pantalla del torneo, 6 torneos × 2 roles (organizador y participante), a 375 px:**
  - estado como etiqueta, nunca como enlace;
  - acción principal correcta en cada estado;
  - invitación sólo como organizador y sólo en programado o en juego;
  - «Opciones del torneo» sólo como organizador;
  - «Salir del torneo» sólo en programado o en juego;
  - «Clasificación provisional» y «Tu puesto provisional» mientras se juega o finaliza, «final»
    al terminar;
  - medallas sólo en terminados con campeón (2 en «Semana de terror», 3 en el empate de
    «Octubre a fondo», 0 sin campeón);
  - sin fila de días, sin la frase de medianoche fuera del acordeón, sin «Coronar» ni nada
    equivalente.
- **Cierre automático:** en «Quincena de estrenos» (finalizando, 0 medallas), «Simular el
  cierre automático» lleva a «Terminado», campeona Rocío, «Clasificación final», «Tu puesto
  final #2», y el botón de la barra desaparece.
- **Teclado:** Enter abre «Opciones del torneo» con el foco en la primera opción, las flechas
  recorren el menú, Enter elige «Renovar el enlace», el diálogo abre con el foco en «Volver»,
  Escape lo cierra y el foco vuelve al botón ⋯. Mayús+Tab y Enter renuevan el enlace, y el
  botón de WhatsApp lleva el nuevo.
- **Errores encontrados y corregidos en la prueba:**
  - el menú quedaba recortado por la cabecera (ahora tiene posición fija);
  - el diálogo se cerraba solo en desarrollo por el doble montaje de efectos de React;
  - un torneo cerrado por la simulación no se actualizaba en pantalla.
- **WhatsApp:** el botón pidió el `wa.me` con el mensaje exacto; con la apertura bloqueada
  apareció el aviso con «Copiar mensaje» y «Reintentar»; antes de fallar no se ve ninguna
  alternativa ni el texto del mensaje.
- **Salir:** como participante, «¿Salir del torneo?» con la consecuencia y el foco en «Volver»;
  como organizador, «Antes de salir… pasá la organización»; no hay tarjeta ni título «Tu
  participación».
- **Crear:** «Copa del sillón», medio mes, lleva a la pantalla del torneo programado con la
  invitación y el mensaje «por 15 días», sin un segundo bloque de invitación.
- **Invitación sin sesión** (repetida tras el cambio de inscripción del 27/11):
  «Iniciar sesión para participar» guardó el destino, que sobrevivió a recargar la pantalla
  de inicio de sesión. Al entrar: «Empieza el lun 30/11 a las 00:00. Ya hay 10 anotados»,
  «Participar en este torneo» y «Maratón de series» programado, con los 11 participantes,
  sin invitación ni opciones (no organiza); aparece en «Participás». Con el enlace en «Ya
  empezó»: «El torneo ya empezó · Las inscripciones cerraron cuando empezó».
- **Inscripción y reglas (27/11):** el acordeón muestra las seis reglas del dueño con las
  fechas del torneo («Del lun 23/11 al dom 29/11…»); en un torneo en juego, el organizador ya
  no ve la invitación y sus opciones son sólo «Participantes» y «Pasar la organización»; en
  uno programado ve la invitación y las seis opciones; no aparecen «medianoche», «24 h» ni
  resultados anteriores al ingreso.
- **375 y 1366 px:** 13 pantallas y variantes sin desborde horizontal ni imágenes rotas, sin
  marcas de propuesta fuera de la barra y sin menciones a grupos; el menú de opciones entra en
  pantalla en los dos anchos.
- **Tests:** `torneo-nucleo.test.ts` (12, con el campeón automático idempotente) y
  `prototipo.test.ts` (14, con la simplificación: revisión separada, estado como etiqueta,
  «Finalizando», invitación única, reglas únicas, salir sin tarjeta, sin coronación, opciones
  discretas, texto del acordeón, inscripción hasta el inicio). Suite completa: 2724 tests, 2708 pasan, 0 fallan (16 omitidos);
  `tsc` pasa.
- **No verificado:** WhatsApp abriéndose de verdad (teléfono, WhatsApp Web, app Android), la
  hoja «Otra app», lector de pantalla real y Android.
- **«Mi vitrina» (27/11):** verificada aparte; ver `YUMP-PLAY.md` §25.

## 9. Siguiente paso

1. El dueño revisa el prototipo simplificado y decide §3.1 a §3.6 (en §3.4, sin la elección
   del campeón, que ya es automática; §3.2 sin el cierre de inscripción, que ya está decidido;
   §3.3 ya no aplica) y, si quiere, el punto opcional de §7.7.
2. Con eso: migración 028 local (torneos), funciones con candados, pantallas reales en las
   rutas de §2, el App Link `/torneo/`, la vuelta tras iniciar sesión y la prueba de WhatsApp
   en un teléfono.
3. Después, la prueba manual del dueño, todo en local. Sin push, merge, deploy, migraciones
   remotas ni AAB hasta su autorización.
