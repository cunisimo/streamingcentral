# «Yump Play» · Etapa 3: torneos privados de Trivia Yump

> **Propuesta funcional y prototipo navegable, versión 2 (26/11/2026, noche).** El dueño
> cambió el diseño: **el usuario crea directamente un torneo e invita a ese torneo**. Los
> grupos permanentes quedan **fuera** de esta funcionalidad, y podrán servir para otro
> proyecto. Esta versión **reemplaza entera** a la anterior (grupos con torneos adentro, commit
> `890fa02`); no hay dos diseños vigentes.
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
  - La barra rayada de arriba tiene el índice de pantallas, el selector **WhatsApp** («Abrir
    de verdad» o «Simular bloqueo») y el botón «Con sesión / Sin sesión».
  - Lo que depende de una decisión pendiente lleva la marca violeta **«Propuesta N»** (N = la
    sección 3.N).
  - Responde 404 en un build de producción y no viaja en el artefacto Android (`revision-local`
    está en `APP_FUERA`). Lo fija `components/juegos/torneos/prototipo/prototipo.test.ts`.
  - La ruta anterior, `/revision-local/grupos`, ya no existe.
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

Los límites de la versión anterior (50 integrantes, 3 grupos creados, pertenencia a 5) eran
**de grupos** y no se trasladan: los de torneos son una decisión abierta (§3.6).

## 2. Organización propuesta

- **Acceso:** una pestaña **«Mis torneos»** en la subnavegación de Trivia Yump, entre «Ranking
  del mes» y «Don Tito de Oro». La portada general (`/jugar`) **no cambia**.
- **El torneo es del juego.** Cada torneo lleva `juego = 'trivia'`, y toda pantalla lo muestra
  («Torneo · Trivia Yump» y la etiqueta 🎬 Trivia Yump).
- **Rutas propuestas** (fijas, por el export estático de Android):
  - `/jugar/torneos`: Mis torneos (los que organizo y en los que participo);
  - `/jugar/torneos/crear`: crear torneo;
  - `/jugar/torneos/torneo?id=…`: un torneo, con su clasificación y, para quien organiza,
    «Enviar por WhatsApp» y «Administrar»;
  - `/jugar/torneos/invitacion?c=…`: abrir una invitación;
  - `/torneo/<token>`: el enlace público que se comparte (§7).
- **Reconocimiento del torneo:** una **medalla plateada con la claqueta 🎬** y aro violeta. En
  el perfil, la insignia plateada dice «Campeón · [torneo] · Nov 2026». No usa el trofeo ni el
  dorado, que siguen siendo sólo del Don Tito de Oro.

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

### 3.2 Inicio y cierre de inscripciones

- **Recomendación:**
  - **Inicio del torneo:** nunca el día en que se crea. Arranca a las **00:00 de un día
    siguiente**: por defecto mañana, o el día que elija quien organiza dentro de los próximos
    14. El de un mes completo empieza el día 1.
  - **Inscripciones abiertas desde que se crea** el torneo, así se puede invitar antes de que
    empiece.
  - **Se cierran solas al terminar el último día** (23:59). En revisión o terminado, el enlace
    muestra «El torneo ya terminó».
  - **Quien organiza puede cerrarlas antes** y volver a abrirlas. Cerrarlas no saca a nadie.
  - Sólo quien organiza envía la invitación (el mensaje dice «que armé»). Un participante
    puede reenviar el mismo enlace, pero la pantalla no se lo ofrece.
- **Ejemplo:** Alex crea «Copa del sillón» hoy a las 18:30, medio mes desde el lun 30/11.
  - Hoy mismo la manda por WhatsApp; Martina entra el sábado, con el torneo todavía programado.
  - Lucho recibe el enlace el lun 14/12, último día: todavía puede entrar.
  - El mar 15/12 el enlace ya no suma gente.
- **Alternativa:** cerrar las inscripciones al empezar. Todos arrancan juntos, pero quien
  recibe tarde el mensaje queda afuera de un torneo que dura hasta un mes.

### 3.3 Resultados previos al ingreso

- **Recomendación:**
  - Al entrar, **cuentan todos los desafíos del período, también los que esa persona ya jugó
    antes de entrar**. Es su misma partida de la trivia diaria: no se juega de nuevo ni se
    copia, y entrar tarde no castiga a nadie.
  - Lo jugado **antes del primer día del torneo nunca cuenta**, y tampoco el acumulado del mes.
  - Cuenta un desafío si y sólo si **su fecha** (la del desafío, no la de la partida) cae dentro
    del torneo. Una partida que termina después de medianoche cuenta para su desafío (P-04).
  - Antes de confirmar se muestra exactamente qué partidas suman y en qué puesto quedaría.
- **Ejemplo:** Alex entra hoy, día 7, a «Maratón de noviembre» (vie 20/11 al vie 4/12).
  - Cuentan sus partidas del 20, 22, 23 y 25/11: 16 aciertos en 4 partidas, 5.º de 12.
  - El 21 y el 24 no jugó: no suman. La de hoy contará cuando la juegue.
- **Alternativa:** contar sólo lo jugado desde el ingreso. Parece más justo, pero castiga a
  quien recibe tarde el enlace, y el resultado previo ya fue competitivo: no hay ventaja que
  evitar.

### 3.4 Cierre definitivo y anulaciones posteriores

- **Recomendación** (la misma que antes, aplicada a cada torneo):
  - **En juego** desde las 00:00 del primer día hasta las 00:00 del día siguiente al último.
  - **En revisión** durante 24 h más, el mismo margen que el cierre del ranking mensual: las
    partidas del último día terminan hasta las 00:30, una pregunta todavía puede anularse, la
    tabla puede moverse y no hay campeón.
  - **Terminado** desde las 00:00 del segundo día posterior al último: la tabla final se
    congela y se otorga la medalla al primero (a todos, si hay empate exacto).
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

| Recorrido | Pantalla (`#…`) | Qué muestra |
|---|---|---|
| 1. Mis torneos | `mis-torneos` | «Organizás» y «Participás», cada torneo con su juego, estado, fechas, tu puesto y acceso a la clasificación; límites usados; sin sesión, el pedido de cuenta |
| 2-3. Crear torneo | `crear` | Nombre (32 caracteres), las tres duraciones, inicio (14 días) y resumen en vivo |
| 4. Ver el torneo creado | `torneo/nuevo` | «¡Listo, creaste…!», el torneo programado, «Por ahora estás vos» y la invitación |
| 5. Enviar por WhatsApp | `torneo/nuevo` o `torneo/semana-cine` | El mensaje exacto, «Enviar por WhatsApp» como acción principal, el resultado y las alternativas (§5) |
| 6. Invitación sin sesión | `invitacion/sin-sesion` → `login` → `confirmar` | La invitación a ese torneo, iniciar sesión, la vuelta guardada y la confirmación |
| Confirmar participación | `confirmar` | Fechas, juego, reglas, qué partidas ya jugadas cuentan, puesto al entrar, qué ven los demás, «Sólo este torneo» y cupo |
| Estados del enlace | `invitacion/renovado` y siguientes | Renovado, inscripciones cerradas, completo, límite de participaciones, bloqueado, terminado, ya participás |
| Competir | `torneo/pendiente`, `torneo/maraton`, `torneo/en_revision`, `torneo/terminado` | Estado, días del período, podio, tabla, sin puesto, «Tu puesto», reglas y «Salir del torneo» |
| Campeón | `campeon/…` | Medalla, insignia plateada y tus torneos terminados, con empate exacto y «sin campeón» |
| Administrar | `admin/semana-cine` | Nombre (sólo si no empezó), enlace, inscripciones, renovar y mandar el nuevo, cancelar si está programado, quitar con bloqueo, desbloquear y pasar la organización |

Se eliminaron del prototipo «Mis grupos», «Crear grupo», la vista del grupo, sus íconos, los
textos que prometían jugar «este torneo y los siguientes» y el aviso de superposición.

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

- **«Enviar por WhatsApp» es la acción principal** (botón verde con el logo). Abre
  `https://wa.me/?text=<mensaje completo con el enlace>`, sin destinatario: la persona elige a
  quién y confirma el envío en WhatsApp. No hay que copiar ni pegar.
- **Nada se marca como enviado.** Yump no se entera de a quién ni de si se mandó; abrir
  WhatsApp sólo muestra «Abrimos WhatsApp con el mensaje listo…».
- **Si no se puede abrir** (el navegador bloqueó la ventana o falló la apertura), aparece un
  aviso con alternativas: «Compartir con otra app» (si el dispositivo tiene hoja de
  compartir), «Copiar mensaje», «Probar WhatsApp de nuevo» y el mensaje en un cuadro para
  copiarlo a mano. Si copiar falla, también se avisa. Nunca falla en silencio.
- **Siempre visible, debajo:** «¿No usás WhatsApp? Compartir con otra app · Copiar mensaje»,
  porque hay casos que no se pueden detectar (ver 5.3).
- **Cómo se abre** (`abrirWhatsapp`):
  - en la web, `window.open` **sin** `noopener` y cortando el `opener` después (con `noopener`
    devuelve siempre `null` y no se podría distinguir un bloqueo);
  - en la app Android, navegando a `wa.me`: el WebView de Capacitor no la carga y se la pasa a
    Android, que abre WhatsApp o el navegador.
- **No usa `compartir()`** para la acción principal: esa pieza abre la hoja del sistema
  primero y cae a WhatsApp sólo como respaldo, que es el orden inverso al pedido.

### 5.3 Qué está comprobado y qué es simulado

| | Estado |
|---|---|
| El enlace `wa.me` lleva el mensaje exacto del dueño con nombre, días y enlace reales | **Comprobado**: test y la URL que pidió el navegador |
| Bloqueo de la ventana → aviso y alternativas | **Comprobado en el navegador**: el panel bloqueó la ventana nueva de verdad, `window.open` devolvió `null` y apareció el aviso |
| «Copiar mensaje» que falla → aviso | **Comprobado**: el panel no da permiso de portapapeles y se mostró el aviso |
| WhatsApp abriéndose con el mensaje en un teléfono o en WhatsApp Web | **No comprobado** (el panel no abre ventanas que no inicie el usuario) |
| La app Android pasando `wa.me` a WhatsApp | **No comprobado**. Si no hay ninguna app que la abra, Capacitor descarta el error sin avisar: por eso las alternativas están siempre visibles |
| WhatsApp no instalado en un teléfono | **No detectable** desde la web: `wa.me` abre su propia página, que ofrece instalarlo |
| Envío, destinatarios y confirmación dentro de WhatsApp | Fuera de Yump, **no se registra** |
| Renovar el enlace | **Simulado**: el prototipo cambia el token en pantalla, y «Mandá el enlace nuevo» arma el mensaje con él |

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
    Don Tito de Oro).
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

- **Navegador local, 375 px y 1366 px:**
  - 24 pantallas y variantes a 375 px y 14 a 1366 px, sin desborde horizontal ni imágenes
    rotas, y ninguna menciona grupos;
  - la consola sólo muestra el aviso de hidratación `data-theme`, que ya existía en toda la
    app (y errores viejos de la ruta `/grupos`, que ya no existe).
- **Recorridos probados con clics, en celular (375 px):**
  - crear «Copa del sillón», medio mes desde el lun 30/11 → «¡Listo, creaste…!» → el mensaje
    con «por 15 días» y su enlace → «Enviar por WhatsApp»: el navegador pidió el `wa.me`
    exacto, el panel bloqueó la ventana y apareció el aviso con alternativas; «Copiar mensaje»
    sin permiso mostró su aviso;
  - con «Copa del sillón» Alex llega a 3 de 3 organizados y «Crear torneo» queda desactivado;
  - sin sesión → invitación de «Maratón de noviembre» → «Iniciar sesión para participar»: el
    destino quedó guardado, **sobrevivió a recargar** la pantalla de inicio de sesión, y al
    entrar llevó a «Confirmá tu participación» («quedarías 5.º de 12») → «Participar» → el
    torneo con «Tu puesto #5», sin «Enviar por WhatsApp» (no organiza) y con «Salir del
    torneo»; en Mis torneos aparece en «Participás»;
  - en escritorio (1366 px): renovar el enlace de «Semana de cine» → el enlace nuevo y «Mandá
    el enlace nuevo» con ese enlace, y los 9 participantes siguen.
- **Tests:**
  - `lib/torneos/torneo-nucleo.test.ts` (11): duraciones, inicio, mes calendario, estados,
    alcance, mensaje exacto, clasificación, inscripción, límites, destino tras iniciar sesión
    (lista blanca) y apertura de WhatsApp (abierto, bloqueado, excepción y Android);
  - `prototipo.test.ts` (9): guardas, sin backend, sin trofeo dorado, juego identificado,
    subnavegación y portada aprobadas intactas, marcas de propuesta 1 a 6, sin grupos ni
    torneos futuros, WhatsApp como acción principal con alternativas, destino por la lista
    blanca;
  - suite completa: 2717 tests, 2701 pasan, 0 fallan (16 omitidos); `tsc` pasa.
- **No verificado:** WhatsApp abriéndose de verdad (teléfono, WhatsApp Web o la app Android),
  la hoja «Compartir con otra app» (el panel no tiene Web Share), lector de pantalla real y
  Android.

## 9. Siguiente paso

1. El dueño revisa el prototipo y decide §3.1 a §3.6 y, si quiere, el punto opcional de §7.7.
2. Con eso: migración 028 local (torneos), funciones con candados, pantallas reales en las
   rutas de §2, el App Link `/torneo/`, la vuelta tras iniciar sesión y la prueba de WhatsApp
   en un teléfono.
3. Después, la prueba manual del dueño, todo en local. Sin push, merge, deploy, migraciones
   remotas ni AAB hasta su autorización.
