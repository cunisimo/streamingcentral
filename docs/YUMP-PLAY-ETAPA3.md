# «Yump Play» · Etapa 3: torneos privados de Trivia Yump

> **IMPLEMENTADA EN LOCAL (27/11/2026, noche).** El dueño aprobó las siete reglas de torneos
> con ajustes, la UX, las invitaciones y «Mi vitrina» con su ubicación, y pidió la
> implementación local. Las reglas finales están en **§1.1**; lo construido, lo verificado y lo
> pendiente de Android y Producción, en **§10**. Migración **028 aplicada sólo en la base
> local**. Sin push, merge, deploy, migraciones remotas ni AAB. El prototipo navegable
> (`/revision-local/torneos`) se **retiró**: lo reemplazan las pantallas reales.
>
> Historia: propuesta v2 del 26/11 (noche: torneos directos, sin grupos; reemplazó a la v1 de
> grupos, commit `890fa02`), simplificación de UX y campeón automático del 27/11, inscripción
> hasta el inicio del 27/11 (tarde) y aprobación final del 27/11 (noche).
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
- **Prototipo (RETIRADO el 27/11 noche, reemplazado por las pantallas reales de §10):**
  estaba en `http://localhost:3160/revision-local/torneos`, con datos ficticios y la fecha fija
  en el **jueves 26/11/2026, 18:30**. Lo que sigue describe cómo era (historia).
  - Todo lo que es de **revisión** vive sólo en la barra rayada de arriba, separada del
    producto: la pantalla, el **torneo de ejemplo** (programado, en juego, finalizando,
    terminado, empate y sin campeón), **«Ver como»** (organizador o participante), el estado
    del enlace de invitación, **WhatsApp** («Abrir de verdad» o «Simular bloqueo»), «Con
    sesión / Sin sesión», **«Simular el cierre automático»** (en un torneo finalizando) y las
    decisiones pendientes (§3.N) que afectan la pantalla. La interfaz del producto no lleva
    marcas de propuesta.
  - Respondía 404 en un build de producción y no viajaba en el artefacto Android.
  - La ruta anterior, `/revision-local/grupos`, ya no existe.
  - El mismo prototipo tiene también **«Mi vitrina»** (Mi cuenta → Mi vitrina → el juego), con
    su propia selección de persona en la barra (`YUMP-PLAY.md` §25).
- **Archivos:** los de la implementación, en §10.1.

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
- **Inscripción hasta el final del último día** (dueño, 05/12; reemplaza la regla del 27/11 que
  la cerraba al empezar). Quien entra tarde suma desde su día de ingreso (§11.17).
- **El campeón lo determina Yump, automáticamente** (27/11). Ni el organizador ni un
  administrador lo eligen ni lo modifican. Al cierre definitivo y con las partidas pendientes
  resueltas: más aciertos; a igualdad, menor tiempo total (incluidas incorrectas y agotadas);
  un empate exacto comparte posición y reconocimiento. El campeón y su medalla aparecen sin
  confirmación humana, y el proceso tolera reintentos sin duplicar reconocimientos. La
  condición mínima de participantes y los demás casos sin aprobar siguen pendientes (§3.4):
  no se declara un campeón por defecto para resolverlos.

Los límites de la versión anterior (50 integrantes, 3 grupos creados, pertenencia a 5) eran
**de grupos** y no se trasladan: los de torneos son una decisión abierta (§3.6).

### 1.1 Reglas APROBADAS (27/11, noche): la versión final

Aprobadas por el dueño con estos ajustes sobre las recomendaciones de §3; mandan sobre
cualquier texto anterior de este documento. Las aplica la base (migración 028).

1. **Duración e inicio.** 7 días, 15 días o el mes calendario siguiente completo. Los de 7 y
   15 empiezan a las 00:00 (Argentina) de una fecha posterior a la creación: mañana por defecto
   o dentro de los próximos 14 días. El mes empieza el día 1 del próximo mes y termina su
   último día. Las fechas exactas se muestran antes de confirmar.
2. **Inscripción.** Quien organiza participa desde la creación. Se puede entrar hasta el final
   del último día (hora argentina); dentro de ese plazo quien organiza puede cerrarlas y
   reabrirlas (05/12, §11.17; hasta entonces cerraban solas al empezar). Cada persona confirma su
   participación en ESE torneo: no hay grupos ni inscripción automática en torneos futuros.
3. **Partidas y clasificación.** La misma partida competitiva diaria de Trivia Yump, sin otra
   partida ni resultados duplicados. Sólo cuentan los desafíos con fecha dentro del torneo.
   Más aciertos; a igualdad, menor tiempo total (incluidas incorrectas y agotadas), con la
   precisión y el redondeo de 027. Empate exacto: comparten puesto y, si es el primero,
   premio. Invitados y archivo no suman.
4. **Salida y expulsión.** Antes del inicio se puede salir y volver con el enlace si las
   inscripciones siguen abiertas. Después del inicio, salir es definitivo (sale de la
   clasificación del torneo; sus resultados generales no cambian). Quitar y bloquear: sólo
   quien organiza y **sólo antes del inicio**; una vez comenzado nadie expulsa. La confirmación
   explica la consecuencia según el momento. En un terminado no se ofrece salir.
5. **Organización y baja de cuenta.** Se transfiere a otro participante activo; quien organiza
   la transfiere antes de salir. Cancelar: sólo antes del inicio. Si quien organiza elimina su
   cuenta, la organización pasa al participante activo con más antigüedad; si no queda nadie,
   el torneo se resuelve sin campeón. Una cuenta eliminada desaparece de las clasificaciones
   abiertas (también «Finalizando»); en las terminadas queda como «Cuenta eliminada», sin
   datos personales, y su premio no se reasigna.
6. **Cierre automático.** Resultados definitivos a las 00:00 (Argentina) del segundo día
   posterior al último. Hasta entonces, «Finalizando», tabla provisional y una sola indicación
   «Resultados finales el [fecha] a las [hora]». Las anulaciones previas se incorporan; una
   posterior no cambia la clasificación final ni las medallas. Hay premio sólo si al menos
   **dos participantes distintos iniciaron una partida competitiva válida** durante el torneo.
   Campeón automático, sin ninguna acción para elegirlo. Respeta las respuestas pendientes,
   evita premios duplicados ante reintentos o ejecuciones simultáneas y no usa servicios pagos.
7. **Límites.** 3 torneos organizados abiertos por cuenta, 10 participaciones abiertas
   (incluidos los que organiza), 50 participantes por torneo (incluida quien organiza).
   Programados, en juego y finalizando ocupan cupo; terminados y cancelados lo liberan. La base
   los aplica también ante solicitudes simultáneas y la pantalla explica el porqué.

**El Don Tito de Oro** corresponde sólo al ranking mensual general; un torneo privado entrega su
medalla plateada aunque dure un mes completo.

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
   - (Hasta el 05/12) «Sumate antes del inicio. Las inscripciones cierran cuando empieza el
     torneo.» Reemplazada por tres reglas nuevas: ver §11.17.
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

## 3. Decisiones (APROBADAS el 27/11 noche): recomendación y ejemplo

**Todas resueltas.** Lo que sigue es la recomendación con su ejemplo, tal como se presentó; las
reglas finales, con los ajustes del dueño (quitar sólo antes del inicio, premio sólo con dos
participantes que iniciaron una partida válida, baja de cuenta y organización), están en §1.1. Todos los ejemplos usan **hoy = jueves 26/11/2026**; las fechas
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

⚠️ **Reemplazado el 05/12 (§11.17):** ahora se puede entrar hasta el final del último día.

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

⚠️ **Reemplazado el 05/12 (§11.17):** quien entra tarde suma desde su día de ingreso; los
desafíos anteriores no cuentan.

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
  (05/12: salir después del inicio sigue siendo definitivo y ahora queda registrado, §11.17.)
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
  antes de que empiece (la inscripción cierra al empezar; 05/12: ahora es el botón «Invitar a
  alguien» de la cabecera, también en juego, §11.17). Una fila: **«Invitá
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

Ver §10.6. En corto: la prueba manual del dueño en local (§10.5) y, con su autorización, lo
pendiente de Android y Producción (§10.7). El punto opcional de §7.7 sigue a decisión del dueño.

## 10. Implementación local (27/11/2026, noche)

### 10.1 Qué se construyó

- **Migración `028_torneos.sql`** (+ `028_torneos_down.sql`), **sólo en la base local**:
  - tablas `torneos`, `torneo_participantes`, `torneo_bloqueados`,
    `torneo_clasificacion_final` y `torneo_campeones`, con RLS y sin privilegios directos (todo
    pasa por funciones `security definer`);
  - la clasificación **suma `trivia_partida_totales` (027)** de los desafíos con fecha dentro
    del torneo: la misma partida del ranking general, sin copias; un solo redondeo a décimas;
  - estados calculados (`torneo_estado`) y **cierre perezoso** `torneo_cerrar` (candado por
    torneo + marca `cerrado_en` + claves únicas), disparado por la primera lectura posterior a
    las 00:00 del segundo día tras el último; medalla sólo con dos o más jugadores;
  - acciones: `torneo_crear`, `torneo_unirse`, `torneo_salir`, `torneo_quitar`,
    `torneo_desbloquear`, `torneo_transferir`, `torneo_renombrar`, `torneo_inscripciones`,
    `torneo_renovar_enlace`, `torneo_cancelar`; lecturas `torneo_ver`, `torneo_mis` y
    `torneo_invitacion` (ésta también sin sesión: nombre, fechas, quién invita y cuántos hay);
  - límites con candado por cuenta y bloqueo de la fila del torneo (pedidos simultáneos);
  - baja de cuenta: cascadas + trigger `torneo_organizacion_huerfana` (la organización pasa al
    participante activo con más antigüedad);
  - **`yump_mi_vitrina()`**: las victorias propias de todos los juegos (Don Tito de Oro de
    `trivia_premios` y torneos ganados de `torneo_campeones`), una fila por reconocimiento, con
    «compartido». Sin tabla propia.
- **Cliente:** métodos nuevos en `lib/trivia/cliente.ts`; tipos en `lib/torneos/tipos.ts`;
  mensajes de rechazo en `lib/torneos/mensajes.ts`; vuelta tras iniciar sesión en
  `lib/torneos/volver.ts` (lista blanca + vencimiento de 2 h, sobrevive a la confirmación por
  correo en otra pestaña); `lib/torneos/torneo-nucleo.ts` ahora dice «APROBADO».
- **Pantallas reales** (`components/juegos/torneos/`) en rutas fijas:
  - `/jugar/torneos` (Mis torneos), `/jugar/torneos/crear`, `/jugar/torneos/torneo/?id=`,
    `/jugar/torneos/invitacion/?c=`;
  - «Mis torneos» entra en la subnavegación de Trivia Yump, entre «Ranking del mes» y «Don Tito
    de Oro». La portada de Yump Play no cambia.
- **Enlace público** `/torneo/<token>` (`app/torneo/[token]`, sólo web, en `APP_FUERA`):
  redirige a la invitación; vista previa genérica sin consultar la base.
- **`/cuenta`:** acepta `?volver=` (sólo la lista blanca) y `?modo=registro`; después de
  ingresar o de registrarse sin confirmación vuelve a la invitación.
- **Mi vitrina** (`/cuenta/vitrina`, `?juego=`) y su tarjeta 🏆 en la cuadrícula de Mi cuenta
  en lugar de «Mis emblemas»; se retiraron las insignias bajo el saludo
  (`InsigniasCuenta.tsx`). Textos del Don Tito de Oro y de la presentación del premio
  actualizados (`YUMP-PLAY.md` §25.2). El catálogo de juegos suma `imagen`.
- **Android:** `lib/enlaces-app.ts` traduce `https://app.yump.ar/torneo/<token>` a la
  invitación (lista blanca) y el manifest suma el `intent-filter` verificado `/torneo/`.

### 10.2 Pruebas

- `scripts/trivia/torneos-local.mjs` (contra la base local, **22 de 22**): fechas y nombres;
  invitación sin sesión; alta idempotente; inscripciones cerradas y reabiertas; renovar el
  enlace; quitar, bloquear y desbloquear; permisos (quien no organiza, quien no participa, sin
  sesión, tablas cerradas, `torneo_cerrar` no invocable); salir antes y después del inicio;
  transferir y salir; renombrar y cancelar; los tres límites **con pedidos simultáneos**; en
  juego sin altas ni expulsiones; finalizando con tabla provisional y baja de cuenta que
  desaparece; cierre con dos cierres simultáneos y reintento (medalla una vez); sólo desafíos
  del período; anulación previa incluida y posterior ignorada; redondeo único; empate exacto
  con medalla compartida; sin medalla con un solo jugador; baja de quien organiza (pasa la
  organización) y de un campeón («Cuenta eliminada», medalla no reasignada); Mi vitrina; Mis
  torneos.
- Tests de la suite: `components/juegos/torneos/torneos.test.ts` (15), `lib/torneos/volver.test.ts`
  (3), `lib/vitrina/vitrina-nucleo.test.ts` (6), `lib/torneos/torneo-nucleo.test.ts` (12) y los
  ajustados (`lib/sala/android.test.ts`, `components/sala/entrada-pelimatch.test.ts`,
  `lib/trivia/editorial-nucleo.test.ts`). El test del prototipo se retiró con él.
- Suite completa: 2733 tests, 2717 pasan, 0 fallan (16 omitidos). `tsc` pasa. `next build` compila (las rutas nuevas son estáticas;
  `/torneo/[token]` es dinámica).
- **No se corrió:** el export de Capacitor (`build:capacitor`) — exige el `.env.local` de
  Producción, que este worktree no tiene y no se creó.
- **Regresiones de las etapas 1 y 2 (28/11):** corridas en la **instancia aislada** de §10.8,
  con 026, 027 y 028 aplicadas: `pruebas-local.mjs` **27 de 27** y `ranking-local.mjs` **16 de
  16**, dos veces seguidas; `torneos-local.mjs` **24 de 24** (con los casos nuevos del cierre,
  §10.9), también dos veces. **Con la corrección del cierre mensual (28/11, noche):**
  `ranking-local.mjs` **18 de 18** (casos nuevos `BX1` y `AX1`), `pruebas-local.mjs` **27 de 27**
  (baja y sube 026/027, o sea que prueba también el down) y `torneos-local.mjs` **24 de 24**, dos
  veces cada una. La base del recorrido manual quedó idéntica (comparación de
  cuentas, torneos, participantes, clasificaciones, medallas, desafíos, anulaciones, partidas,
  respuestas, premios, meses cerrados, funciones de reloj y área, antes y después).

### 10.3 Verificado en el navegador (app local contra la base local)

- **375 px:** Mis torneos sin sesión («Para competir necesitás una cuenta»); enlace
  `/torneo/<token>` → invitación sin sesión → «Iniciar sesión para participar» → `/cuenta`
  con «Después de entrar volvés a la invitación del torneo» → recarga → ingreso → vuelve a la
  invitación → «Participar» → confirmación → «Participar en este torneo» → pantalla del torneo
  con la persona anotada. «Salir del torneo» antes del inicio (texto de volver con el enlace,
  foco en «Volver») → vuelve a Mis torneos. Mi cuenta: Yumpeá | Mi vitrina (154×92 cada una) y
  Mis amigos abajo, sin insignias; Mi vitrina vacía con «Tu primer premio te espera».
- **Organizadora:** Mis torneos con programado, en juego, finalizando y terminados; programado
  con «Invitá a alguien», las seis opciones y foco en la primera; WhatsApp abre `wa.me` con el
  mensaje EXACTO del dueño y, bloqueado, muestra «Copiar mensaje» y «Reintentar»; cerrar y
  reabrir inscripciones (la invitación desaparece y vuelve); quitar a Lucho, verlo en «No
  pueden volver a entrar» y desbloquearlo; menú con teclado real (Enter, flechas, Enter abre
  «¿Renovar el enlace?» con foco en «Volver», Escape cierra y el foco vuelve al ⋯). En juego:
  sólo «Pasar la organización», sin invitación, «Antes de salir» para quien organiza.
  Finalizando: «Resultados finales el sáb 28/11 a las 00:00.», tabla provisional, salir con el
  texto definitivo. Terminado con empate: medalla compartida, «Clasificación final», sin salir
  ni opciones. Mi vitrina: Trivia Yump · 3 premios → Don Tito de Oro ×1 (Junio de 2025) y
  Torneos ganados ×2 (uno «compartido»). Don Tito de Oro con los textos nuevos y «Tenés 1 Don
  Tito de Oro».
- **1366 px:** crear «Copa navideña» con las fechas exactas de 7, 15 días y del mes antes de
  confirmar; queda programada; «+ Crear torneo» se desactiva con «Ya organizás 3 torneos sin
  terminar…»; cancelarla desde «Opciones del torneo» libera el cupo. Mi vitrina con los grupos
  desplegados. Sin desborde horizontal en ningún ancho.

### 10.4 Qué funciona de verdad y qué no se verificó

- **De verdad (local):** reglas, permisos, límites, cierre y medallas en la base; pantallas
  contra la base; WhatsApp abre `wa.me` con el mensaje; la vuelta tras iniciar sesión.
- **Sin verificar:** WhatsApp en un teléfono (app instalada, WhatsApp Web) y la hoja «Otra
  app»; el App Link `/torneo/` en Android (nativo: sólo con un AAB nuevo); la vuelta después de
  confirmar el correo con un correo real; lector de pantalla real; el export de Capacitor.
  Nada se aplicó ni se probó en Producción.

### 10.5 Recorrido manual con datos de prueba

1. Con Supabase local levantado y el recorrido de las etapas 1 y 2 hecho:
   `node --env-file=.env.comunidad-local scripts/trivia/torneos-recorrido-local.mjs preparar`.
   Crea tres cuentas (organizadora, participante y nueva; correos y contraseñas en
   `.recorrido-torneos.local.json`, ignorado por Git), participantes ficticios, «Copa del
   sillón» (programado, con su enlace), «Semana de cine» (en juego), «Quincena de estrenos»
   (finalizando) y tres torneos de junio de 2025 (terminados, uno con empate), más el Don Tito
   de Oro de junio de 2025 para la organizadora.
2. App local en el puerto 3160. Abrir el enlace de invitación del archivo sin sesión, entrar
   con la cuenta **nueva**, confirmar la participación y probar «Salir del torneo».
3. Entrar con la **organizadora**: Mis torneos, «Opciones del torneo» en cada estado, WhatsApp,
   crear un torneo hasta ver el límite, Mi cuenta → Mi vitrina.
4. Al terminar: `… torneos-recorrido-local.mjs terminar` borra todo lo del recorrido.

### 10.6 Siguiente paso

La prueba manual del dueño (§10.5). Con su autorización, los pendientes de §10.7. El punto
opcional de §7.7 sigue abierto.

### 10.7 Pendientes de Android y Producción (no hechos)

- **Producción (base):** aplicar 026, 027 y **028**, en ese orden, con autorización del dueño;
  la 028 depende de las dos anteriores.
- **Antes de aplicarlas, sigue vigente el requisito de `YUMP-PLAY.md` §12.4:** comprobar el
  límite EFECTIVO de ejecución de Producción (`statement_timeout` de `authenticated`,
  `authenticator` y la base, y una llamada real por PostgREST). El margen de cierre de
  respuestas de la trivia (10 s) sólo es seguro si ninguna llamada puede durar más; en local el
  límite es 8 s. Vale también para la 028: el cierre perezoso corre dentro de una lectura y
  está acotado (los torneos de quien consulta + 20 del barrido global) para no acercarse a ese
  límite.
- **Supabase (panel):** sumar la URL de la invitación a Redirect URLs si se quiere que la
  confirmación por correo vuelva directo a la invitación (hoy vuelve por `/cuenta`, que retoma
  la invitación guardada).
- **Android (AAB):** el `intent-filter` `/torneo/` ya está en el manifest y la traducción en
  `lib/enlaces-app.ts`: viajan en el mismo próximo AAB que «¿Sabías que?» y «Su música». Antes:
  correr `build:capacitor` con el entorno de release, verificar en un teléfono el App Link
  (`app.yump.ar: verified`, `assetlinks.json` ya cubre el host) y que «Enviar por WhatsApp»
  abra WhatsApp desde el contenedor.
- **Web:** el deploy de las rutas nuevas (incluida `/torneo/[token]`) va con el merge
  autorizado.

### 10.8 Baterías aisladas del recorrido manual (28/11)

**Problema:** las baterías de las etapas 1 y 2 fijan **relojes de prueba** (redefinen
`trivia_hoy_ar()` y `trivia_cierre()` en la base), crean la tanda de hoy y de días recientes,
y la de la etapa 1 **baja y sube 026/027**. En la base del recorrido manual eso borra o altera
lo que el dueño está probando (por eso el 27/11 la de la etapa 1 no se corrió y la del ranking
chocó con el desafío local del 25/11).

**Arreglo:**
- **Freno:** `pruebas-local.mjs`, `ranking-local.mjs`, `fixture-local.mjs` y `torneos-local.mjs`
  llaman a `exigirBaseSinRecorrido` (`scripts/comunidad/local.mjs`) antes de escribir: si la
  base tiene cuentas `@recorrido.test` (los recorridos manuales de trivia y de torneos), no
  tocan nada y explican cómo seguir. Comprobado: las cuatro se niegan en la base del recorrido.
- **Instancia aislada:** `node scripts/trivia/instancia-pruebas.mjs preparar` levanta OTRO
  `supabase start` del mismo repo (`project_id = "yump-pruebas"`, puertos 554xx, sin Studio,
  Realtime ni Storage), arma el esquema base con `scripts/sala/db-local.mjs` y aplica 026, 027 y
  028. Deja la URL y las claves en `.env.pruebas-local` (ignorado por Git, igual que
  `.supabase-pruebas/`). `detener` la apaga y borra sus datos.
- **Elegir la instancia:** `YUMP_PROYECTO_LOCAL=yump-pruebas` hace que el arnés y `db-local.mjs`
  usen ese contenedor en vez del de `supabase/config.toml`:

  ```
  YUMP_PROYECTO_LOCAL=yump-pruebas node --env-file=.env.pruebas-local scripts/trivia/pruebas-local.mjs
  YUMP_PROYECTO_LOCAL=yump-pruebas node --env-file=.env.pruebas-local scripts/trivia/ranking-local.mjs
  YUMP_PROYECTO_LOCAL=yump-pruebas node --env-file=.env.pruebas-local scripts/trivia/torneos-local.mjs
  ```
- `torneos-local.mjs` ya no depende de datos ajenos: crea su propio desafío de ayer si no existe
  y sus propias 48 cuentas para la prueba de capacidad (antes usaba cuentas de la base).
- Con los triggers del cierre mensual (§10.9), borrar las cuentas de prueba cierra los meses
  vencidos. `pruebas-local.mjs` crea una tanda de octubre de 2026 para probar el rechazo de
  anulaciones tardías; su limpieza borra ahora los meses que cerró durante la corrida y
  quedaron sin tandas. Las tres baterías dejan la instancia vacía (cuentas, torneos, meses y
  desafíos en 0).
- **Limitación:** la instancia aislada no tiene el catálogo real ni Storage; alcanza para las
  baterías de Yump Play, no para recorrer la app entera.

### 10.9 Cómo se dispara el cierre automático (28/11)

- **No hay tarea programada.** Como el cierre mensual de 027, ocurre **al consultar**, sin
  pg_cron ni servicios nuevos:
  - cualquier lectura de torneos o de Mi vitrina (`torneo_ver`, `torneo_mis`,
    `torneo_invitacion` con sesión, `yump_mi_vitrina`) cierra primero **todos** los torneos
    vencidos de quien consulta y, además, **hasta 20 vencidos de cualquier otra cuenta**
    (barrido global, los más viejos primero);
  - crear un torneo o sumarse a uno también cierra los vencidos propios (para contar cupos).
- **No depende de quien organiza ni de que el campeón abra el torneo:** al abrir Mi vitrina o
  Mis torneos, el campeón ve su medalla aunque nadie haya entrado al torneo; y cualquier otra
  persona que use torneos o Mi vitrina también lo cierra.
- **Si nadie consulta después de la fecha de cierre,** el torneo queda sin la marca de cerrado
  en la base, pero **ninguna pantalla lo muestra así**: toda lectura lo cierra antes. Y **el
  resultado no depende de cuándo se cierre**: después de las 00:00 del segundo día no puede
  entrar ni salir nadie ni aparecer partidas del período; lo único que podría cambiarlo, una
  anulación o una baja de cuenta, **cierra antes** los torneos vencidos afectados (triggers
  `torneo_antes_de_anular` y `torneo_antes_de_baja`). Un cierre tardío da lo mismo que uno
  puntual.
- **La medalla aparece en Mi vitrina** la primera vez que el campeón abre Mi vitrina (o Mis
  torneos, o el torneo) desde las 00:00 del segundo día posterior al último, o antes si otra
  lectura ya lo cerró. Al abrir la pantalla, no en segundo plano: no hay avisos push.
- **Probado (instancia aislada):** el campeón ve la medalla en Mi vitrina sin abrir el torneo;
  una cuenta ajena cierra un torneo que nadie de él consultó; una anulación después de la fecha
  de cierre no cambia la clasificación de un torneo que nadie había leído; la baja de un
  campeón en esa misma situación lo deja como «Cuenta eliminada» con su medalla.
- **Etapa 2, corregida el 28/11 (pedido del dueño: «corrección necesaria para cumplir la regla
  aprobada, no un cambio de reglas»):** el cierre mensual (027) tenía el mismo hueco. Una baja
  entre las 00:00 del día 2 y la primera lectura borraba en cascada las partidas antes del
  cierre: la persona salía del ranking final y, si ganaba, el Don Tito de Oro iba a otra. Y una
  anulación escrita directo en la base en ese lapso rehacía el mes. La app ya la rechazaba
  (`trivia_admin_anular` → `trivia_mes_cerrado`), pero no había ninguna protección en la base.
  Arreglo en la **027** (no en una migración nueva: así se aplica y se revierte con el ranking):
  triggers `trivia_ranking_antes_de_baja` (BEFORE DELETE en `auth.users`) y
  `trivia_ranking_antes_de_anular` (BEFORE UPDATE OF `anulada_en`, sólo si el mes del desafío
  ya pasó su cierre), que cierran antes los meses vencidos con `trivia_cerrar_pendientes()`.
  Reglas que quedan:
  - baja ANTES del cierre: sale de la tabla abierta (sin cambios);
  - baja DESPUÉS del cierre, aunque nadie haya consultado: conserva puesto y premio como
    «Cuenta eliminada», sin nombre ni avatar;
  - el cierre y el premio no se duplican ni se reasignan (candado + `trivia_meses` + claves
    únicas, como antes);
  - anulación después del cierre: el ranking final y el premio no cambian.

  Probado en la instancia aislada: casos nuevos `BX1` y `AX1` de `ranking-local.mjs`, que
  **fallan sin los triggers** (16 de 18) y pasan con ellos (18 de 18). Convive con el cierre de
  torneos: las cuatro baterías pasan con los dos pares de triggers juntos (§10.2).
- **Base del recorrido manual (28/11, noche):** se le aplicaron la 027 corregida y la 028
  actual, juntas en UNA transacción, sin reiniciar ni borrar nada. Antes se guardó un respaldo
  de datos (fuera del repo). Comparación antes/después (cuentas, perfiles, torneos,
  participantes, clasificaciones finales, medallas, desafíos, anulaciones, partidas,
  respuestas, premios, meses cerrados, ranking final, funciones de reloj y área): **sin un solo
  cambio**. Lo único que va a cambiar es el cierre de «Quincena de estrenos», que ya venció y
  se cierra en la próxima lectura de cualquier cuenta (antes, sólo de quien participaba). Se
  simuló en una transacción deshecha: la tabla final es idéntica a la abierta y la campeona es
  la primera. La lógica de `torneo_cerrar` no cambió entre las dos versiones de la 028.
  Noviembre no vence hasta el 2/12, así que el ranking mensual no cambia.

### 10.10 Errores locales de `/api/providers` y `/api/upcoming` (28/11)

Aparecieron en la consola al abrir el Home del entorno del recorrido. **Problema local,
independiente de Yump Play**, ya corregido en la base del recorrido y en la instancia aislada.

| Endpoint | Respuesta antes | Causa concreta | Qué afectaba |
|---|---|---|---|
| `/api/providers` | 500 `{"error":"Error: permission denied for table providers","providers":[]}` | La tabla no tenía SELECT para `anon`. El stack local de `supabase start` crea las tablas de `public` con ACL `Dxtm` (sin SELECT/INSERT/UPDATE) para anon, authenticated y service_role; Producción conserva los privilegios por defecto viejos (hallazgo ya registrado en `docs/medidas/2026-09-18-salas-etapa1.md`). `schema.sql` sólo crea la política «lectura pública», sin GRANT. Además la tabla estaba **vacía**: la llena la Edge Function `tmdb-sync`, que en local nunca corrió (el stack no levanta Edge Runtime) | El onboarding mostraba sólo «No tengo ninguna por ahora», sin plataformas. El panel de plataformas de la TopBar caía a su lista fija y se veía bien |
| `/api/upcoming` (`?mix=1&limit=15` y `?page=`) | 500 `{"error":"Error: column upcoming_content.original_language does not exist","items":[]}` | La migración **008** (aplicada en Producción el 19/10) no está en la lista de `scripts/sala/db-local.mjs`, así que la base local no tenía la columna. Detrás venían el mismo problema de permisos y la tabla vacía | El riel «Próximamente en streaming» del Home mostraba «No se pudieron cargar los estrenos» y `/proximamente` quedaba en error. El resto del Home (hero y 12 rieles, que salen de TMDB) no estaba afectado |

**Sin relación con los cambios actuales (comprobado en Git):** la lista de `db-local.mjs` ya
no tenía la 008 el 22/11 (`733de74`, antes de la etapa 1). Desde entonces no cambiaron
`schema.sql`, la 008, las dos rutas ni `lib/upcoming.ts` y `lib/proximamente.ts`, y 026–028 no
mencionan esas tablas. El contenedor local es de una imagen creada el 24/10.

**Corrección (sólo local, sin credenciales de Producción):**
- `scripts/sala/local-catalogo.sql`: GRANT de lectura a anon/authenticated y de escritura a
  service_role, **sólo** sobre `providers`, `upcoming_content` y
  `upcoming_content_providers`, lo mismo que Producción ya tiene. `db-local.mjs` aplica ahora,
  después de `schema.sql`, la 008 y este archivo (test en `db-local.test.mjs`).
- `scripts/sala/sync-catalogo-local.mjs`: corre los jobs `syncProviders` y `syncUpcoming` de
  `tmdb-sync` con Node (el compilador de TypeScript del proyecto los transpila,
  `scripts/sala/cargador-ts.mjs`; `Deno.env` → `process.env`), con el token de TMDB del entorno
  local. Exige API local del puerto de la base elegida y escribe sólo las tablas del catálogo.
  Uso: `node --env-file=<env local> scripts/sala/sync-catalogo-local.mjs` (con
  `YUMP_PROYECTO_LOCAL=yump-pruebas` para la instancia aislada).
- Aplicado primero en la instancia aislada y después en la base del recorrido: 66 plataformas
  (9 habilitadas por el UPDATE de `schema.sql`) y 241 estrenos. Comparación de los datos del
  recorrido antes y después: **sin cambios**.

**Verificado:** `/api/providers` 200 con 8 plataformas; `/api/upcoming?mix=1&limit=15` 200 con 15
y `?page=1` 200 con 20 (`hayMas`, 83 en la selección). En el navegador, el riel «Próximamente en
streaming» muestra tarjetas sin aviso de error y el onboarding las 8 plataformas.

**Diferencias que quedan con Producción, sin efecto en Yump Play:**
- ViX no aparece en `/api/providers`: el UPDATE de `schema.sql` no la habilita. La TopBar,
  con su lista fija, sí la mostraba. Producción puede tenerla habilitada a mano; no se verificó.
- El sync local escribe los títulos en `es-ES` sin respaldo de idioma, porque el entorno local
  no define `IDIOMA_TITULOS`.
- Los estrenos no se actualizan solos (no hay cron local): se vuelve a correr el script.

## 11. Publicación web con prueba restringida (30/11/2026)

Autorizada por el dueño el 30/11: integrar, push, PR, merge, migraciones remotas verificadas y
deploy en Vercel, con Yump Play disponible **sólo para la cuenta del dueño y la de un tester**.
Sin AAB: el próximo reunirá Yump Play con «¿Sabías que?» y «Su música».

### 11.1 Estado de Producción antes de tocar nada (comprobado, sólo lectura)

- **Deploy de Producción:** `25763cf` (= `origin/main`), deployment de GitHub del 20/11.
- **Base, por catálogo** (`scripts/comunidad/e0-produccion.mjs`): 001–003, 006–022 y 025
  presentes; **026, 027 y 028 ausentes** (0 objetos). También están las tablas de la 023/024
  (`musica_titulos`, `musica_albumes`, `musica_canciones`).
- **«¿Sabías que?»:** en Producción (código en `main` y `/api/curiosidad/…` responde 200).
- **«Su música»: NO está en Producción web.** Sus tablas (023/024) sí, pero su código sólo
  existe en la rama local `feat/su-musica-cp2d` (no está en `main` ni en ninguna rama remota):
  `app.yump.ar/api/person/525?filmografia=v3` responde 400 «sólo se admite "v2"». No se
  integró acá: no es parte del alcance de esta entrega.

### 11.2 Límite efectivo de ejecución (requisito de `YUMP-PLAY.md` §12.4)

- **Configuración** (`pg_roles` y `pg_db_role_setting`): `authenticated` 8 s, `anon` 3 s,
  `authenticator` 8 s (+ `lock_timeout` 8 s); la base 120 s (sólo `postgres`/`service_role`).
- **Llamada real por PostgREST** desde la URL de Producción, con una función temporal que
  duerme (`yump_prueba_limite`, creada y BORRADA en el acto): como `anon`, 1 s → 200; 5 s y
  12 s → **cortadas a los ~3 s** con `57014 canceling statement due to statement timeout`.
  O sea que PostgREST aplica la configuración de rol.
- **`authenticated` (el rol de las partidas), MEDIDO el 01/12/2026** con la sesión real del
  dueño en su Chrome (autorizado por el dueño; sin partidas ni escrituras): función temporal
  restringida a esa cuenta, sin permiso para `anon`, que sólo duerme. Respuesta: rol
  `authenticated`, `statement_timeout` 8 s; 1 s → 200 (1,37 s total); 9 s y 12 s → **cortadas
  a los 8 s de ejecución** (8,5 y 8,4 s de punta a punta) con `57014`. **El límite efectivo es
  8 s, por debajo del margen de cierre de 10 s: lo respalda.** La función y sus permisos se
  borraron al terminar (comprobado: no queda).

### 11.3 Respaldo y migraciones

- **Respaldo** fuera del repo, en
  `D:\DESARROLLO\stream central\respaldos-produccion\2026-11-30-antes-de-026\` (contiene datos
  personales): roles, esquema, datos (84 tablas con contenido), permisos exactos (1463
  sentencias), conteos y `LEEME.txt` con la restauración. No se restauró de prueba (mismo
  procedimiento que el del 16/11, que sí se probó). Reversión sin restaurar: los `_down` de
  028, 027 y 026, que sólo borran objetos de Yump Play.
- **Ensayo** sobre el esquema real: 026+027+028 en una transacción con ROLLBACK → 99 funciones,
  19 tablas, interruptor apagado; nada quedó.
- **Aplicadas** el 30/11 a las 20:55 UTC, en UNA transacción, con `supabase db query
  --linked`, desde la rama ya verificada (sha256 de los archivos: 026 `f7934f8b…`, 027
  `30db5fae…`, 028 `9c4b3bc8…`). Catálogo: 66/66, 29/29 y 49/49 objetos; **permisos efectivos
  iguales a los de las migraciones** (`comparar-permisos`).
- Por la API real, como `anon`: `juegos_estado` → `yump_play: false`; `trivia_hoy` →
  `activa: false`; empezar y torneos → 401 sin permiso; invitado → `trivia_area_apagada`;
  tablas → 401.

### 11.4 Acceso restringido (en la base, no en la pantalla)

- **Mecanismo** (en la 026, 027 y 028; sin cambios de reglas cuando está vacío): la tabla
  `juegos_acceso_prueba(user_id)`, cerrada y sin función expuesta. Mientras tenga filas y el
  interruptor público esté apagado:
  - `juegos_area_activa()` es verdadera **sólo para esas cuentas** → empezar, primera entrega,
    invitado, archivo, crear torneo y sumarse quedan cerrados para todas las demás y sin sesión;
  - `trivia_ranking`, `trivia_vitrina` y `torneo_invitacion` con sesión se cierran para las
    demás (`trivia_area_apagada` / `torneo_area_apagada` → «Yump Play no está disponible en
    este momento.»). La invitación **sin sesión** se sigue viendo, para iniciar sesión y volver
    a ella; sumarse exige estar en la lista;
  - el resto de las lecturas (Mis torneos, un torneo, Mi vitrina, premios y racha) sólo
    devuelve datos propios: una cuenta ajena no tiene ninguno;
  - **el Home sigue apagado para todos**: `juegos_estado` sigue al interruptor PÚBLICO, así que
    el banner de Yump Play no aparece ni para las cuentas de la lista (entran por URL).
- **Modo invitado:** las reglas definitivas no cambiaron, pero durante la prueba queda
  inaccesible (el invitado no tiene cuenta). **Pendiente de comprobar en web al abrir.**
- **Cargar las cuentas** (sólo por SQL, con la CLI): `insert into juegos_acceso_prueba
  (user_id, nota) select id, 'dueño' from auth.users where email = '<correo>';` (y lo mismo
  para el tester). Los correos no se anotan en el repo.
- **Probado:** caso `AR1` de `torneos-local.mjs` (instancia aislada).

### 11.5 Abrir al público (cuando el dueño lo apruebe)

1. Correr la limpieza (§11.6) si se quieren retirar los datos de la prueba.
2. Encender el interruptor desde el panel (`/admin/trivia`, «Área de Yump Play», o
   `juegos_admin_area(true)`): el Home muestra el acceso y el área se abre para todos.
3. Vaciar la lista: `delete from juegos_acceso_prueba;` (con el interruptor encendido ya no
   restringe, pero vaciarla deja las reglas exactamente como las aprobadas).
4. Comprobar el modo invitado en web.

### 11.6 Limpieza de los datos de la prueba (preparada, NO ejecutada)

`scripts/trivia/limpiar-prueba-produccion.sql`. Por defecto es un **ensayo** (termina en
ROLLBACK); se aplica cambiando la última línea a COMMIT. Borra, en orden y con las guardas de la
026 desactivadas sólo dentro de su transacción: partidas, respuestas, totales, meses cerrados,
Don Tito de Oro, torneos, participantes, clasificaciones, medallas, tandas y (opcional) el banco
de preguntas. **Aborta** si el interruptor público está encendido, si la lista está vacía o si
hay datos de Yump Play de alguna cuenta fuera de la lista. No toca cuentas, perfiles ni nada
fuera de Yump Play. Probada en la instancia aislada: con una cuenta ajena abortó sin borrar; el
ensayo no cambió nada; con COMMIT dejó Yump Play en cero y las cuentas y la lista intactas.

### 11.7 Qué se puede probar ya y qué espera al cierre real

- **Ya:** jugar el desafío del día, resultado (al instante, o «Confirmando resultado…» hasta
  10 s si la última pregunta se agota), ranking del mes en vivo, racha, crear un torneo, enviar
  la invitación, abrirla sin sesión, iniciar sesión y volver a ella, sumarse, Mis torneos, Mi
  vitrina vacía y su lugar en Mi cuenta.
- **Requiere una tanda programada para HOY** (la crea y revisa el dueño en `/admin/trivia`; no
  hay preguntas en Producción y no se copió contenido local).
- **Espera al cierre real (no se fabrica):**
  - **Noviembre:** nadie jugó (no hubo ninguna tanda programada en Producción), así que
    cierra el 2/12 con 0 participantes y **sin premio**. No se fabrica.
  - **Don Tito de Oro de diciembre** (recorrido vigente desde el 01/12): una partida jugada
    desde el 01/12 cuenta para diciembre; el mes cierra el **2/1/2027 a las 00:00** (hora
    argentina) y el premio se ve en Mi vitrina desde entonces.
  - **Medalla de torneo:** un torneo de una semana creado el 01/12 empieza el 2/12, termina
    el 8/12 y queda definitivo el **10/12 a las 00:00**. Con un solo participante con
    partidas no hay medalla (regla aprobada).
  - **Archivo:** las tandas pasan al archivo cuando termina su período competitivo (al día
    siguiente).
- **Cubierto sólo por las pruebas locales** (instancia aislada): empates exactos, anulaciones
  antes y después del cierre, bajas de cuenta antes y después del cierre, cierres simultáneos,
  límites de cupo y concurrencia de respuestas.

### 11.8 Publicado (30/11/2026)

- **Git:** PR [cunisimo/streamingcentral#10](https://github.com/cunisimo/streamingcentral/pull/10)
  con el build de Vercel de `af8cb71` en `success`; **merge `fc8f735`** fijado a ese commit.
- **Deploy de Producción:** deployment de GitHub `8178351648` para `fc8f735`, `success`
  («Deployment has completed», 21:07 UTC).
- **Cuentas habilitadas** (`juegos_acceso_prueba`, cargadas el 30/11): la del dueño (perfil
  «Cunisimo») y la del tester (perfil «Celes», identificada por el dueño como la de Celeste
  Cruells). Sólo se insertaron sus ids: no se tocó nada de sus cuentas, perfiles ni
  preferencias. Correos fuera del repo.
- **Contenido de prueba:** 10 preguntas en el banco (datos verificables de cine y series, con
  fuente en TMDB), **sin tanda armada ni programada**: el dueño las revisa, arma la tanda, la
  marca revisada y la programa en `/admin/trivia`. Las borra el bloque C de la limpieza.
- **Comprobado contra `app.yump.ar`, sin escribir nada:**
  - `/api/health`, `/api/home` (12 rieles, no degradado), `/api/top`, `/api/title/movie/105`,
    `/api/curiosidad/movie/105` («¿Sabías que?»), `/api/person/525` (contrato v1 del AAB
    publicado) y `?filmografia=v2`, `/api/providers`, `/api/upcoming`, `/api/search`,
    `/api/ruleta`, `/`, la ficha, `/cuenta`, `/cuenta/vitrina`, `/jugar`, `/jugar/trivia`,
    ranking, torneos, crear, invitación y `/admin/trivia` → 200; `/torneo/<token>` → 307 a
    `/jugar/torneos/invitacion/?c=<token>`.
  - **Sin sesión, en el navegador:** `/jugar/trivia` → «Yump Play no está disponible»; ranking
    → «Yump Play no está disponible en este momento.»; Mis torneos → «Para competir necesitás
    una cuenta»; el Home no muestra Yump Play.
  - **Compuertas por cuenta, simuladas en la base de Producción** (identidad de cada cuenta
    con `request.jwt.claims` dentro de una transacción con ROLLBACK; quedó 0 torneos): dueño y
    tester → área activa, ranking, vitrina, Mis torneos, Mi vitrina y crear torneo OK; una
    cuenta fuera de la lista → `trivia_area_apagada` / `torneo_area_apagada` en ranking,
    vitrina, crear, ver la invitación y sumarse; la invitación se ve sin sesión; el tester se
    suma al torneo del dueño. El Home (`juegos_estado`) sigue apagado para las tres.
- **No comprobado (requiere a las personas o el teléfono):** iniciar sesión y jugar con las
  cuentas reales en la web; la medición real del límite de `authenticated` (§11.2); enviar la
  invitación por WhatsApp; la confirmación de correo; abrir los enlaces en un teléfono. La app
  Android publicada **no** abre los enlaces nuevos (`/torneo/…`) ni trae Yump Play: eso llega
  con el próximo AAB. «Su música» sigue sin estar en Producción web (§11.1).

### 11.9 Acceso del Home para las cuentas de la prueba (01/12/2026)

- **Problema (informado por el dueño):** con su cuenta no aparecía el banner del Home. Causa:
  `juegos_estado()` seguía sólo al interruptor público (apagado).
- **029** (`029_yump_play_acceso_home.sql`, aplicada el 01/12 a las 19:42 UTC tras ensayo con
  ROLLBACK): `juegos_estado()` devuelve `yump_play` (el interruptor público, como antes) y
  `acceso` (área activa para quien consulta). Simulado en la base: dueño y tester `acceso:
  true`; otra cuenta y sin sesión `false`. El banner (`components/juegos/YumpPlayBanner.tsx`)
  usa `acceso` y se recalcula al entrar o salir. Ubicación y diseño, los aprobados (debajo de
  «Ruleta Yump», bajada sólo en escritorio). PR #12 → merge `ab32d92` → deploy `success`
  (19:47 UTC). Comprobado: sin sesión el Home no lo muestra; con la sesión del dueño, sí.

### 11.10 Demora de los rieles del Home (01/12/2026)

**Condiciones:** Producción (`app.yump.ar`), sesión real del dueño en su Chrome, 3 plataformas,
Argentina, sin abrir fichas (abrir una ficha con sesión ESCRIBE historial: `ListActions` →
`recordView`; la «vuelta al Home» se midió desde Top, que no escribe y desmonta el Home igual).
Tiempos desde el inicio de la navegación (cargas completas) o desde el «atrás» (vueltas), con
`performance` y el búfer de recursos ampliado (con el de 250 por defecto una medición se
engañó sola: el búfer lleno descartaba los pedidos nuevos). Se comprobó en la base que la
cuenta no tuvo ninguna escritura (historial, votos, listas, partidas).

**Qué se encontró (con evidencia):**
1. **«Elegidas para vos» corría en cascada detrás del Home:** se montaba recién con el Home
   ya llegado y dibujado, después leía votos, listas y descartes desde el navegador y recién
   entonces pedía el POST. En las cargas medidas el POST salía **1,6–5,8 s** después de que
   `/api/home` terminaba.
2. **El `getSession()` de Supabase, llamado en ese tramo, esperaba ~4 s** (medido: con las
   lecturas ya en paralelo, el POST salía a 7,7 s con el Home listo a 3,5 s). Al arrancar la
   página responde al instante.
3. **Al volver al Home se repetía todo** (3 lecturas + POST) aunque nada hubiera cambiado.
4. **El perfil se leía 3 veces por carga** (la sesión avisa varias veces al arrancar).
5. El servidor del Home no es la causa con la combinación del dueño (`/api/home` 0,4–0,8 s).
   Una combinación de plataformas NUEVA tarda ~20 s la primera vez (composición en frío sin
   último bueno; inherente, no cambiado). El último deploy de Yump Play no tiene relación: sólo
   sumó el banner, que tiene su propio estado.

**Cambios** (sin tocar el algoritmo ni lo que recibe el servidor; PR #13 → `962d342` y PR #14 →
`be527b9`, deploys `success` a las 20:16 y 20:23 UTC):
- las lecturas (votos, listas, descartes) y el token salen apenas hay sesión, en paralelo con
  `/api/home`; el POST sale en cuanto llega el Home (lo necesita para no repetir títulos);
- al volver al Home en la misma pestaña se reutiliza el riel ya calculado
  (`lib/reco-memo.ts`, en memoria) si no cambió la cuenta, las plataformas, el Home ni los
  datos del usuario; vence a los 5 min, y votar, Mi lista, Ya la vi o descartar lo invalidan;
- dependencias estables del efecto (id de la cuenta y claves de texto);
- el perfil se lee una vez por cuenta mientras hay una lectura en curso.

**Tiempos (antes → después):**

| Escenario | Antes | Después |
|---|---|---|
| Carga completa: POST de «Elegidas» después de `/api/home` | 1,6–5,8 s | 1,15 s (scripts en caché; 0,94 s de eso es el navegador dibujando los rieles) · 2,75 s (primera carga tras el deploy) |
| Carga completa: «Elegidas para vos» en pantalla | 4,7–14,0 s (3 cargas) | 4,0 s · 6,7 s (primera tras el deploy) |
| Volver al Home: «Elegidas para vos» en pantalla | 2,2–3,5 s, con 3 lecturas + POST | ~1,76 s, **sin ningún pedido** del riel |
| Lecturas del perfil por carga | 3 | 1 |

Las cargas completas varían mucho entre corridas (red, caché de scripts, la otra pestaña del
dueño abierta): los rangos son de 2–3 corridas por escenario. **No verificado:** otras
cuentas, celulares, Android (el AAB publicado no tiene estos cambios).

### 11.11 «Su música»: tablas aplicadas, código NO publicado (revisado el 01/12/2026)

> **Histórico, resuelto el 05/12/2026:** la rama se fusionó con `main` y se publicó (PR #34). Estado vigente en `ESTADO.md` y `SU-MUSICA.md`.

- **En Producción:** las migraciones 023 y 024 están aplicadas (`musica_titulos`,
  `musica_albumes`, `musica_canciones`), **vacías** (0/0/0). El código no está desplegado: la
  API de persona rechaza `filmografia=v3`.
- **La rama:** `feat/su-musica-cp2d` (worktree `wt-su-musica-cp2`), **sólo local** (no está en
  GitHub; tampoco `feat/su-musica-cp1`), 10 commits sobre un `main` viejo (`6c9ddcc`).
  Fusionarla hoy con `main` da conflictos en `.gitignore`, `app/globals.css` y
  `components/DetailView.tsx` (comprobado con `git merge-tree`, sin tocar nada).
- **Pendientes concretos para publicarla en web:**
  1. confirmar la revisión visual del dueño (en `docs/SU-MUSICA.md` el CP2 figura «pendiente
     de revisión visual», aunque CP2E —Android real— está aprobado);
  2. integrar con el `main` actual resolviendo esos 3 conflictos (la ficha hoy tiene
     «¿Sabías que?» debajo de las reseñas) y actualizar `CLAUDE.md` (`/api/person` con v3);
  3. `tsc`, suite, build, preview de Vercel, merge y deploy; comprobar `v3` en Producción;
  4. cargar contenido real (las tablas están vacías: sin carga, la sección no aparece);
  5. el próximo AAB la incluye junto con Yump Play y «¿Sabías que?».
- No se integró ni se descartó: sigue en el lanzamiento conjunto.

### 11.12 Origen de la lentitud del Home: qué cambió (investigado el 01/12/2026)

Pedido del dueño: identificar QUÉ cambió y causó la degradación, no sólo optimizar.

**1. Lo que cambió, con evidencia: desde el 8/11 casi no hay tráfico que mantenga calientes
las cachés.**
- Vercel → Usage (período 1/11–1/12), invocaciones de funciones por día: **25–33 mil por día
  del 2 al 7/11** y, desde el 8/11, **unos pocos cientos por día** (picos < 1 mil); total
  del período 183 mil, casi todas de la primera semana. El corte coincide con el bloqueo de
  Reflectionbot del **7/11 ≈ 17:40 UTC** (robots.txt + regla del Firewall; ver «Firewall de
  Vercel» en `docs/ESTADO.md`): ese bot pedía ~2,6 mil fichas por hora (`/titulo/…`,
  `/api/title/…`) y, sin proponérselo, mantenía calientes las cachés COMPARTIDAS por título
  (fichas, tarjetas, disponibilidad) que también usan el Home y «Elegidas para vos».
- Upstash (consola, base `yumpapp`): **comandos por día del 27/11 al 1/12: ~3,3 mil, ~3,6
  mil, ~6 mil, ~1,7 mil y ~1,8 mil**, contra más de 16 mil por día antes del 6/11 (el plan
  anterior agotó 500 mil comandos en el mes). **Datos guardados: 1–2 MB de 250 MB**, 781 a
  1400 claves. Entre las 14:52 y las 16:19 (ART) del 01/12, **cero comandos**. Durante las
  mediciones, **los fallos superaron a los aciertos** (4–5,7/s contra 0,3–1,6/s). No hay
  desalojo por memoria (1 MB de 250 MB): las claves simplemente vencen sin que nadie las
  vuelva a pedir.
- Los vencimientos y las claves NO cambiaron desde octubre (`lib/cache.ts`: Home 6 h, último
  bueno 36 h, catálogo 24 h, plataformas 8 h, «Elegidas» 6 h); sólo hubo un cambio de versión
  de la clave del Home el 14/11 (`v7` → `v8`, `a7a528e`), que invalida una vez.
- El cambio de plan de Upstash (6/11, Fixed 250 MB) no explica la lentitud: la base no está
  llena y el plan no limita comandos.

**2. Lo que NO cambió (comparado en igualdad de condiciones).**
- Los deployments de Vercel de `25763cf` (anterior a Yump Play) y del actual, en el Chrome
  del dueño, sin sesión de Yump, misma caché y alternados: `/api/home` terminó a 5,58 s y
  3,67 s (anterior) contra 5,36 s y 3,62 s (actual); JS 228 contra 232 KB y CSS 23 contra
  34 KB comprimidos. El Home no se degradó por los deploys recientes; la única diferencia del
  código nuevo en el Home es el pedido de estado de Yump Play, en paralelo.
- Las esperas corregidas el 01/12 **ya existían** cuando la app «andaba bien»: la cascada de
  «Elegidas para vos» es del 29–31/10 (`50ebc93`, `933ebd5`), la carga del perfil del 17/10
  (`d37b8fb`) y el `getSession()` es de supabase-js. No se puede demostrar con los datos
  disponibles que esas esperas hayan crecido; sí que existían.
- Los commits con código en el camino del Home desde el 7/11 son tres: `37e3d06` (7/11, una
  lectura compartida de disponibilidad, que REDUCE comandos), `a7a528e` (14/11, Drama sin
  Terror y versión de la clave) y `fc8f735` (30/11, banner de Yump Play). Ninguno toca
  tiempos de caché ni la forma de pedir a TMDB.

**3. Qué explican los ~20 s de una combinación sin caché** (una composición en frío en local,
TMDB real, caché en memoria vacía; el propio Home escribe el desglose en el log `[home]`):
- Paramount+, Apple TV+ y MUBI: **17,2 s**, **419 pedidos a TMDB** (221 s de espera sumada,
  ~530 ms de promedio) en **43 tandas sucesivas** limitadas por el semáforo de concurrencia,
  **442 claves de caché: 18 aciertos y 424 fallos (96 %)**, Supabase 0,12 s. Tres rieles
  caen al eje de respaldo (`pop*`: plataformas chicas) y piden páginas extra.
- Netflix, Disney+ y Max en frío: 5,4 s con 437 pedidos en 34 tandas (~230 ms de promedio).
- Con la caché llena, la misma combinación responde en 1 ms.
- En Producción la combinación nunca usada tardó 19,8 s la primera vez y 0,5 s la segunda.

**4. Web y Android publicado.** La caché fría está en el SERVIDOR: el Home y «Elegidas para
vos» de la app Android publicada (AAB 5) la sufren igual. Las correcciones del cliente del
01/12 (sin cascada, sin repetir al volver, perfil una vez) son SÓLO web hasta el próximo AAB.

**5. Conclusión.**
- **Qué cambió:** la caché del servidor pasó de estar caliente casi siempre a estar fría casi
  siempre, porque desde el 8/11 el tráfico real es de cientos de pedidos por día y el del bot
  (que la mantenía caliente) se cortó. Lo que antes salía de la caché ahora se pide a TMDB.
- **Qué se corrigió:** las esperas del cliente que se sumaban a eso (cascada de «Elegidas»,
  repetición al volver, perfil triple), con tiempos antes y después en §11.10.
- **Qué demora queda:** la primera visita a una combinación o a un riel después de que su
  caché venció (5–20 s en el Home según las plataformas; «Elegidas para vos» ~0,8 s de
  servidor más ~1 s de dibujo del Home).
- **No se pudo medir:** la tasa de aciertos de caché antes del 6/11 (Upstash muestra 5 días;
  Vercel Hobby, 12 h de Observability) ni los tiempos de Supabase y TMDB en el tiempo (sin
  acceso a esos registros desde acá). El dueño percibe la lentitud como reciente; los datos
  ubican el cambio de tráfico el 7–8/11.
- **Decisión pendiente del dueño** (no se aplicó): alargar los vencimientos de lo compartido
  por título —hoy catálogo 24 h y plataformas 8 h— para que duren entre visitas con poco
  tráfico. El plan actual de Upstash ya no limita comandos y usa 1 MB de 250 MB, pero
  significa mostrar disponibilidad hasta más tiempo vieja: es una decisión de producto.

### 11.13 Copia utilizable de la caché (02/12/2026)

**Origen de los plazos viejos:** `catalog` 24 h, `providers` 8 h, `ratings` 24 h y `daily` 24 h
son valores del primer commit (`dbcccdf`, 6/7/2026), sin decisión documentada. Los que sí tienen
motivo escrito (Home, último bueno, pools, búsqueda, «Elegidas», editorial) no se tocaron.
Corrección al informe del 01/12: el Home en frío no depende de las 24 h; depende de `pv3:`
(disponibilidad cruda, 8 h): casi todos sus ~400 pedidos a TMDB eran esos.

**Plazos aprobados por el dueño** (fresca / copia utilizable): disponibilidad `pv3:` 12 h / 72 h;
evidencia oficial `oficial:` 7 d / 14 d; tarjeta `card:` 3 d / 30 d (la puntuación manda la
fresca); fuentes de «Elegidas» 7 d / 14 d; trailer `videos:` 7 d / 30 d. `disp:` (5 min), las
páginas de discover, el Home, la búsqueda, «Últimos» y el riel de «Elegidas» quedaron igual.

**Cómo funciona** (`lib/cache-swr.ts`, enchufado en `lib/cache.ts` como `cachedSwr` /
`cachedLocSwr`, PR #17 → `e6c39e5`):
- cada valor se guarda en un sobre `{ v, f }` bajo `s1:<clave>`, con `f` = «fresco hasta» y
  vencimiento real en Redis = la copia. Con el valor fresco se usa; vencido, **se responde con la
  copia al instante y se actualiza detrás de la respuesta** (`waitUntil` + frontera, el mismo
  mecanismo del último bueno del Home); sin nada, se produce en el momento, como antes;
- **una actualización por clave**: deduplicada en el proceso y apartada en Redis
  (`SET swr:<clave> NX PX 120000`) entre procesos; un fallo nunca se guarda;
- el formato nuevo vive en otra clave para no mezclarse con el código anterior (vistas previas y
  una vuelta atrás comparten la Redis); la clave vieja, si existe, sirve como copia vencida;
- **la tarjeta guardada ya no lleva plataformas**: se resuelven en cada lectura por el camino
  central (`pv3:` + `disp:` de 5 min), así que las supresiones y el Top manual valen al momento
  también en las tarjetas (antes podían tardar hasta 24 h);
- frontera en las 36 rutas públicas (sin frontera no hay segundo plano: se sirve la copia y la
  actualiza un pedido posterior); una prueba falla si una ruta nueva la olvida;
- `/api/health` → `swr.acumulado`: sumas en Redis (`swr:salud`) de copias servidas,
  actualizaciones programadas y terminadas, apartadas por otro proceso y fallos (PR #18 y #19).

**Tiempos** (`/api/home`, combinaciones distintas por caso; TMDB real):

| Caso | Antes | Después |
|---|---|---|
| Fresco (Netflix+Disney+Max, ya armada; Producción) | 0,96–1,93 s | 0,77–1,09 s |
| Copia vencida, controlado (local, Paramount+/Apple TV+/MUBI, reloj de «fresco hasta» corrido 13 h) | = sin caché: un dato vencido era un MISS | **2,7 s**; 277 disponibilidades actualizadas detrás, 0 duplicadas, 0 errores |
| Copia vencida en Producción (Prime+MUBI, 20 copias del formato anterior + un riel nuevo sin copia) | — | 6,9 s; **20 copias servidas, 20 actualizaciones programadas y 20 terminadas detrás, 0 apartadas por otro proceso, 0 fallos** (`/api/health`, tanda cerrada 18:31:35 UTC) |
| Sin caché (local) | 23,4 s, 408 pedidos | igual por diseño (no hay copia que servir) |
| Sin caché (Producción, combinaciones nunca pedidas) | 22,4 s (Prime+MUBI) | 12,9 s (Apple TV+/Crunchyroll), 14,7 s y 17,6 s (otras); la segunda vez 0,6–1,7 s |
| Fresco con datos por título calientes (local) | — | 2,1 s, 32 pedidos (sólo páginas de discover nuevas) |

**Qué demora queda:**
- **fresco:** ~0,8–1,1 s (la red y la lectura del Home armado);
- **copia vencida:** sólo lo que no tiene copia (páginas de discover de una combinación nueva:
  ~2–3 s); la disponibilidad ya no se espera;
- **sin caché:** 13–23 s, sin cambios — la primera visita a títulos o combinaciones sin ninguna
  copia en 72 h. Después, la disponibilidad dura 72 h como copia (antes 8 h), así que las visitas
  de los 3 días siguientes no pagan TMDB.

**No verificado:** la llegada natural de copias vencidas a las 12 h (la prueba en Producción usó
las del formato anterior); concurrencia real de dos procesos sobre la misma clave (cubierta por
pruebas, no observada en Producción); Android (el servidor es el mismo: la app publicada se
beneficia sin AAB).

### 11.14 Apertura pública en web (04/12/2026, 16:00 UTC)

Autorizada por el dueño: acceso del Home para todos (con y sin sesión), área habilitada, sin la
lista de prueba, invitado con sus reglas aprobadas y competencia y torneos para cualquier cuenta
registrada. «No vuelvas a dejarlo oculto por ser una prueba.» Sin popup de lanzamiento (no existe
ninguno en el código) y sin AAB: la app Android publicada todavía no trae Yump Play.

**Tandas.** No había ninguna. Con las 10 preguntas de prueba se armaron dos por las funciones del
panel (crear → armar → revisar → programar): **5/12** y **6/12**. La regla aprobada impide
programar para el mismo día (`trivia_fecha_no_futura`); el dueño autorizó **una excepción única**:
la tanda revisada del 6/12 (id 5) pasó a **hoy, 4/12**, con un cambio de fecha directo en la base.
**La regla no cambió**: comprobado después, `trivia_admin_programar` sigue rechazando hoy y ayer.
Quedan la de hoy (4/12) y la de mañana (5/12); **el 6/12 no tiene tanda** y el banco quedó sin
preguntas libres: el dueño carga más.

**Apertura** (una transacción, ensayada antes con ROLLBACK): interruptor público encendido con
`juegos_admin_area(true)` (identidad de la cuenta de administración) y `juegos_acceso_prueba`
vaciada. Con la lista vacía las compuertas vuelven a las reglas aprobadas, sin excepciones.

**Comprobado en Producción:**
- permisos efectivos **iguales a los de las migraciones** (`comparar-permisos`);
- sin sesión: `juegos_estado` → `acceso: true`; `trivia_hoy` → activa, desafío de hoy; el botón
  aparece debajo de «Ruleta Yump», ícono 🎮, enlace a `/jugar`, bajada visible a 1024 px y oculta
  a 375 px; **partida completa como invitado** (5/5, 38,1 s, «queda sólo en este dispositivo») sin
  escribir nada en la base (0 partidas, 0 respuestas);
- con la sesión del dueño (Chrome): el botón aparece en el mismo lugar;
- simulado en la base con ROLLBACK: una cuenta común que no estaba en la lista **empieza la
  partida**, **ve la invitación** y **se suma** a un torneo; `juegos_admin_area` y
  `trivia_admin_crear_tanda` la rechazan (`trivia_sin_permiso`), y también a un administrador sin
  MFA (`aal1`); sin sesión, `trivia_empezar` → 401;
- panel: `/api/admin/curiosidades`, `/api/admin/top` y `/api/admin-search` → 401 «sin sesión»;
  las funciones de administración → 401 para `anon`; las tablas del banco → 401.

**La limpieza de la prueba ya no corre** (`scripts/trivia/limpiar-prueba-produccion.sql`): aborta
a propósito con el interruptor encendido o la lista vacía, porque desde ahora no se distingue la
prueba del uso real. No se ejecutó. Las tandas y las preguntas de prueba quedan como contenido
publicado; las cuentas, preferencias, partidas y torneos se conservaron.

**No probado en un dispositivo real:** jugar con una cuenta registrada en la web (se simuló en la
base), WhatsApp, confirmación de correo y enlaces en el teléfono. Android sigue sin Yump Play
hasta el próximo AAB (con «¿Sabías que?» y «Su música»).

### 11.15 Navegación y portadas de Yump Play y Trivia Yump (05/12/2026)

Pedido del dueño (05/12): ordenar la navegación y la experiencia de Yump Play y Trivia Yump en una
sola entrega publicada en web. Sin cambios de reglas, juegos, base ni preferencias; sin popup ni
AAB.

**Publicado:** PR #22 → merge `8bab66d`, deploy de Producción `success` (05/12, 14:45 UTC). Comprobado en `app.yump.ar` sin sesión y sin jugar: barra de navegación, hero a todo el ancho, portada «La trivia de hoy te espera» con la línea de reglas y el orden de botones del invitado, sin desborde a 375 px.

**Navegación.** `components/juegos/NavYump.tsx`: una barra compacta (Inicio de Yump · Yump Play ·
Trivia Yump, con `aria-current`, 44 px táctiles y foco visible) en las diez pantallas de `/jugar`.
Se retiraron los «‹ Trivia Yump» duplicados y la miga de la invitación que volvía a sí misma. Mi
vitrina conserva «Mi cuenta». Rutas compartidas y `APP_FUERA` sin cambios.

**Portada de Yump Play.** El hero va a todo el ancho, fuera de la tarjeta, con la imagen aprobada
entera (`object-fit: contain`, 2:1, tope 1100 px) y sin botón; sin ranking, torneos ni racha.

**Portada de Trivia Yump** (`/jugar/trivia`, separada de la partida y del resultado por
`?vista=partida|resultado`). Orden: el desafío de hoy y su acción; «Cómo se juega» (acordeón
cerrado, con tiempo, cuenta, intento único y abandono, tiempo medido en el servidor, ranking,
invitado y archivo); racha; premio; resumen de Mis torneos (hasta tres, sin consultas nuevas
fuera de `torneosMios`); ranking corto con «Ver ranking completo»; más de la trivia. Estados del
desafío:
- sin jugar: «Jugar la trivia de hoy» (invitado: «Iniciar sesión y competir» primero);
- empezado: «Continuar trivia» con «Pregunta N de 5»;
- terminado: «Ya completaste la trivia de hoy», resultado breve y «Ver mi resultado»;
- sin tanda: «Hoy no hay trivia nueva» y el archivo, sin prometer un próximo desafío.
El resumen de las cinco respuestas sólo aparece al pedirlo. Una línea antes de empezar sale de
los valores del desafío (preguntas · segundos · un solo intento). «¡Que empiece la función!» es
sólo la bienvenida breve de la primera pregunta, no un botón.

**Partida.** Salir no consume ni reinicia nada: la barra avisa «si salís, el reloj no se
detiene» sin bloquear, y al volver «Continuar trivia» retoma la misma pregunta (el toque es el de
P-03). Recargar `?vista=partida` sin partida empezada vuelve a la portada: nunca arranca un
intento. Desde el resultado, «Volver a Trivia Yump» lleva a la portada terminada.

**Torneos.** Programado y en juego: «Bienvenido al torneo “…”» y «Poné a prueba tu lado cinéfilo.
Cada acierto suma y cada segundo cuenta.», fechas y estado como dato secundario. En juego (y sólo
si participa): la trivia del día con su estado real (`pasoAlReanudar`, no `cerrada`, que indica el
cierre del desafío a las 00:30). Programado: «Hasta entonces, la trivia diaria no suma a este
torneo.» Finalizando: clasificación provisional y fecha de los finales. Terminado: campeón, sin
invitar a jugar. Invitación: «¿Confirmás tu participación?». Nombres largos sin desborde.

**Tests.** `lib/juegos/navegacion.test.ts` (8, estructurales) y `lib/trivia/ranking.test.ts`
actualizado. Suite: 2761 pass, 0 fail (16 omitidos por entorno); `tsc` y `npm run build` limpios.

**Verificado en la base aislada `yump-pruebas`** (navegador local, 375 y 1280 px; la base del
recorrido y Producción no se tocaron; sesiones de prueba por enlace mágico local, sin
contraseñas): hero; invitado completo (jugar, salir a media pregunta y continuar con el reloj
corriendo, terminar, volver, recargar el resultado, atrás); cuenta registrada (aviso P-10, partida
competitiva, salir al Inicio, continuar desde el torneo, posición del mes, torneo en «Ver mi
resultado»); torneo programado, en juego, finalizando y terminado; invitación sin sesión y con
confirmación; enlace compartido `/torneo/<código>`; nombre largo; sin tanda (fecha movida y
restaurada en la base aislada); teclado y foco (enlace Inicio y acordeón con Enter); sin
desbordes horizontales.

**No verificado:** teléfonos reales, lector de pantalla, Android (la app publicada no trae Yump
Play), WhatsApp y jugar en Producción con una cuenta registrada (no se consumió ningún intento
real). **Próximo AAB:** toda la interfaz de Yump Play, junto con «¿Sabías que?» y «Su música».

### 11.16 Segunda revisión de UX y participante que «desapareció» (05/12/2026)

Pedido del dueño (05/12, tarde): investigar una participante que dejó de verse en un torneo y
corregir ocho puntos de UX, publicados en web. Sin popup ni AAB.

**Publicado:** PR #24 → merge `859e67f`, deploy de Producción `success` (05/12, 16:38 UTC). Comprobado en `app.yump.ar` sin sesión y sin jugar, a 375 px: flecha «Volver» con destino `/jugar` y `/`, sin migas; los cuatro módulos; corona; leyenda «Cambio respecto de ayer» una vez con «–» y «Nuevo»; acordeones cerrados de «Cómo se juega» (al final) y del Don Tito de Oro; «Juegos» naranja y en 800; sin desborde.

**Participante (investigado en Producción, sólo lectura; nada restaurado).** Su fila de
participación ya no está; no hay bloqueo ni expulsión, y la base registra una ejecución de
`torneo_salir`, la única función que borra esa fila para una cuenta que no organiza (actúa sobre
la sesión que la llama). Su partida del 5/12 sigue intacta y suma a su ranking mensual. La pantalla
no tenía ningún filtro que la ocultara: una persona inscripta sin partidas aparece igual
(verificado en la base aislada, en el detalle y en Mis torneos). **Aclaración (dueño, 05/12): la
participante niega haber salido; la intención y la causa siguen SIN confirmar.** No se restauró la
participación (pedido expreso del dueño).
**No se determinó la hora exacta** de la salida: está en los registros de API del panel de
Supabase (`/rest/v1/rpc/torneo_salir`), que no se consultaron.

**Navegación.** `NavYump` pasó a ser una flecha a la izquierda con nombre accesible «Volver» (44 px,
foco visible) y un aviso corto opcional. Se quitaron las migas y los «Volver a…». Destinos fijos y
seguros en enlaces directos y recargas: resultado y partida → portada de Trivia (la partida
conserva intento y reloj); Trivia → Yump Play; Yump Play → Inicio; torneo / crear / invitación →
Mis torneos → Trivia; ranking, premio, vitrina y archivo → Trivia; Mi vitrina → Mi cuenta. Sólo se
usa `router.back()` cuando la entrada anterior es la portada de esta misma sesión de Next
(`history.state.__NA`); si no, `replace`. **Bug encontrado y corregido en la prueba:** tras entrar
por un enlace de sesión, Supabase limpia el hash y deja `history.state` en `null`; Next ignora ese
`popstate`, así que el `back()` cambiaba la URL pero la partida seguía montada y entregaba
preguntas.

**Portadas.** Yump Play: hero a todo el ancho y el título «Juegos» en negrita y naranja de la
paleta, con aire antes de las tarjetas. Trivia: hero y desafío; racha (sin la frase de
«Reconocimiento personal»); premio; cuatro módulos con imagen y título — Mis torneos (lleva a su
pantalla, sin listar torneos), Don Tito de Oro, Vitrina de campeones (la pública) y Archivo de
desafíos — con imágenes propias optimizadas (`public/juegos/trivia/mod-*.webp`, 12–30 KB, generadas
por `scripts/juegos/generar-modulos-trivia.mjs`); resumen del ranking mensual; «Cómo se juega» al
final, cerrado.

**Corona del líder.** Reemplaza la llama: SVG en la línea visual de Yump, sobre el borde superior
del círculo, sin tapar la cara ni recortarse. Meses abiertos o finalizando: líder provisional; con
empate, todos los primeros la llevan. Meses cerrados: sólo el Don Tito de Oro, sin corona. La
racha conserva su fuego.

**Movimiento en el ranking mensual completo** (migración **030**, aditiva, APLICADA en Producción
el 05/12; bajada `030_..._down.sql` probada en la base aislada, restaura exactamente la 027). La
posición de ayer se RECALCULA en la misma consulta con los totales por partida de los desafíos
con `fecha < trivia_hoy_ar()` y las mismas reglas de puntaje, tiempo y empate: **sin tabla de
fotos, sin tarea programada y sin costo de infraestructura**. Sólo en el mes en curso y abierto
(`con_movimiento`); cada fila trae `ayer` (nulo = «Nuevo»). La tabla muestra «▲ n», «▼ n», «–» o
«Nuevo» con texto para lectores, y la leyenda «Cambio respecto de ayer» una sola vez. Meses
cerrados: nada. Comprobado: suma de control de `prosrc` igual en la base aislada y en Producción,
permisos `anon`/`authenticated` intactos y una llamada de sólo lectura con `con_movimiento` y
`ayer`.

**Don Tito de Oro.** Título, imagen del premio y acciones visibles; un acordeón cerrado «Sobre el
Don Tito de Oro» con «Qué recibe quien gana», «Cuándo se entrega» y «Qué no incluye».

**Verificado en la base aislada** (375 y 1280 px): módulos sin desborde; corona simple y con
empate; noviembre cerrado con dos trofeos y sin corona ni movimiento; movimiento ▲, ▼, –, empate y
«Nuevo»; participante sin partidas en el detalle y en Mis torneos; cadena de flechas torneo → Mis
torneos → Trivia → Yump Play → Inicio; resultado desde la portada y por enlace directo; partida con
aviso, flecha a la portada y la pregunta en curso con su reloj sin cambios. Los datos de prueba se
limpiaron después. Tests, `tsc` y build limpios.

**No verificado:** teléfonos reales, Android, lector de pantalla, jugar en Producción con una
cuenta registrada y la hora exacta de la salida de la participante. **Próximo AAB:** toda la
interfaz de Yump Play, junto con «¿Sabías que?» y «Su música».

### 11.17 Inscripción durante el torneo e invitación desde la cabecera (05/12/2026)

Pedido del dueño (05/12) para cerrar la revisión de torneos. Sin popup ni AAB.

**Publicado:** PR #27 → merge `5df0d61`, deploy de Producción `success` (05/12, 18:56 UTC); migración 031 aplicada antes del merge (suma de control igual a la base aislada; totales del torneo en curso idénticos a la fórmula anterior). Comprobado en `app.yump.ar` que el código servido trae el botón, las reglas nuevas, la salida definitiva y el aviso de ingreso tardío.

**Reglas nuevas (migración 031, aditiva; la base es la autoridad).**
- **Inscripción:** se puede entrar hasta el final del último día (00:00 argentinas del día
  siguiente); quien organiza puede cerrar y reabrir dentro de ese plazo. Finalizando, terminado y
  cancelado: nadie entra. Límites (50 por torneo, 10 participaciones), bloqueos y validaciones,
  iguales. Rechazo nuevo: `torneo_inscripcion_finalizada`.
- **Quien entra tarde:** cuentan los desafíos desde el día argentino de su incorporación
  (`torneo_desde`) hasta el último día; los anteriores no. La trivia de ese día cuenta aunque la haya
  jugado antes de sumarse (cuenta la fecha del desafío). No se juega otra partida ni se duplica: son
  los mismos totales de 027. El ranking general no cambia. Quien estaba anotado antes del inicio no
  pierde nada (su ventana sigue siendo el torneo entero).
- **Salidas:** antes del inicio se puede salir y volver con las inscripciones abiertas. Después del
  inicio salir es definitivo: ahora queda en `torneo_salidas` y `torneo_unirse` lo rechaza
  (`torneo_salida_definitiva`) aunque las inscripciones se reabran. Quitar y desbloquear siguen
  siendo sólo antes del inicio: una persona bloqueada no vuelve y nadie expulsa después del inicio.
  ⚠️ Las salidas anteriores a 031 no dejaron registro (028 borraba la fila).
- **Invitación:** `torneo_invitacion` devuelve `ok` con `empezo` en juego, `finalizando` y `salio`;
  `torneo_ver` entrega el enlace a quien organiza mientras admita inscripciones.

**Pantallas.**
- Cabecera del torneo, abajo a la derecha: **«Invitar a alguien»** (ícono de WhatsApp) junto a
  «Opciones del torneo». Abre WhatsApp con el mensaje aprobado y el enlace existente. Sólo para quien
  organiza (es quien tiene el enlace) y mientras admita inscripciones. Reemplaza al módulo
  «Invitá a alguien»; las alternativas (otra app, copiar) aparecen sólo si WhatsApp no abre. En
  celular el par baja a su propio renglón, alineado a la derecha.
- Opciones en juego: «Cerrar/Abrir inscripciones» y «Renovar el enlace»; cambiar el nombre,
  participantes (quitar) y cancelar siguen siendo sólo antes del inicio.
- Confirmación con el torneo empezado: «El torneo ya empezó. Sumás desde hoy y tenés menos días
  para acumular aciertos.» La explicación completa, sólo en «Cómo funciona el torneo».
- «Salir del torneo» abre siempre un diálogo de confirmación; la flecha «Volver» es un enlace fijo
  a Mis torneos y no ejecuta ninguna acción (test estructural).

**Datos existentes.** Antes de aplicar se comprobó en Producción que nadie tenía fecha de ingreso
posterior al inicio, así que ningún resultado cambia. No se tocan partidas, clasificaciones
finales, medallas ni torneos terminados. La participante del §11.16 no se restauró ni se le
registró una salida: si usa el enlace mientras las inscripciones estén abiertas, entraría como
incorporación tardía (decisión pendiente del dueño).

**Verificado en la base aislada** (en una transacción revertida al final): ingreso antes del inicio
y en juego; exclusión de desafíos anteriores (ingreso simulado el 3/12: cuentan 3/12 y 4/12); trivia
jugada antes de sumarse el mismo día (cuenta); quien estaba antes, idéntico a la fórmula de 028;
último día (entra) y Finalizando (no entra, ni se pueden reabrir inscripciones); cierre manual en
juego y reapertura; capacidad completa; bloqueada (no entra, no se puede desbloquear en juego);
salida en juego registrada y reingreso rechazado; salir y volver antes del inicio; cierre de un
torneo con ingresos en fechas distintas (puestos correctos, segundo cierre sin efecto, torneos
terminados y partidas sin cambios). Bajada probada: restaura exactamente las funciones de 028. En
navegador (375 y 1280 px): botón junto a las opciones, sin desborde, abre `wa.me` con el mensaje y el
enlace; menú con «Cerrar inscripciones» en juego; confirmación tardía con el texto del dueño (sin
confirmar). Tests, `tsc` y build.

**No verificado:** WhatsApp real en teléfono, Android, lector de pantalla y una incorporación real
en Producción.
