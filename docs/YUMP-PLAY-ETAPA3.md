# «Yump Play» · Etapa 3: grupos y torneos privados de Trivia Yump

> **Propuesta funcional y prototipo navegable (26/11/2026).** Las recomendaciones de §3
> **NO son reglas aprobadas**: esperan la decisión del dueño. No se implementó backend, no
> hay migraciones y no se cambió nada de lo aprobado en las etapas 1 y 2.
>
> Documento general del área: [`YUMP-PLAY.md`](YUMP-PLAY.md). Estado vigente:
> [`ESTADO.md`](ESTADO.md).

## 0. Base, dependencias y cómo revisarlo

- **Rama:** `feat/yump-play-etapa3-grupos`, sólo local. Sale de `feat/yump-play-etapa1` en
  `f0993b5` (la etapa 2 aprobada, `YUMP-PLAY.md` §23). Sin push, merge, deploy, migraciones
  remotas ni AAB.
- **Depende de lo que todavía está sólo en local:** las migraciones 026 (partidas) y 027
  (ranking mensual). La etapa 3 se apoya en sus tablas (§6) y tiene que ir **después** de
  ellas, en el mismo próximo AAB que «¿Sabías que?» y «Su música».
- **Prototipo:** `http://localhost:3160/revision-local/grupos` con el servidor
  `yump-play-app-local` (el mismo de las etapas anteriores). No necesita la base: los datos
  son ficticios y la fecha está fija en el **jueves 26/11/2026, 18:30**.
  - Arriba hay una barra rayada con el índice de pantallas y el botón «Con sesión / Sin sesión».
  - Lo que depende de una decisión pendiente lleva la marca violeta **«Propuesta N»**.
  - Responde 404 en un build de producción y no viaja en el artefacto Android (`revision-local`
    está en `APP_FUERA`). Lo fija `components/juegos/grupos/prototipo/prototipo.test.ts`.
- **Archivos nuevos:**
  - `lib/grupos/torneo-nucleo.ts` (+ test): fechas, estados y clasificación de la
    **propuesta**, puros. Sólo los usa el prototipo.
  - `components/juegos/grupos/prototipo/` (pantallas y datos ficticios).
  - `app/revision-local/grupos/page.tsx` y `lib/grupos/prototipo-habilitado.ts` (guarda).
  - Estilos `.jt-gr-*` al final de `app/globals.css`.

## 1. Base acordada por el dueño (26/11/2026) [CONFIRMADA]

- Un **grupo** permanece y puede organizar **torneos** de duración limitada.
- El creador elige **una semana, medio mes o un mes completo**.
- Cada participante juega **una sola trivia diaria**: el mismo resultado sirve para el ranking
  general y para los torneos que correspondan.
- **Cuenta obligatoria** para competir. Invitados y archivo no suman.
- Clasificación: **más aciertos y, a igualdad, menor tiempo total**, incluidas incorrectas y
  agotadas.
- Nombre y avatar: **los del perfil de registro**.
- El **Don Tito de Oro** es del campeonato general mensual. Los torneos tienen **su propio
  reconocimiento**, claramente diferenciado.
- Invitación por **enlace renovable**.
- Límites: **50 integrantes** por grupo, **3 grupos creados** y **pertenencia a 5**.
- Sin chat, sin imágenes subidas, sin servicios nuevos de pago ni Upstash.
- La competencia de la trivia **vive dentro de Trivia Yump**: su ranking no vuelve a la
  portada general de Yump Play.
- Cada torneo y cada clasificación **identifica su juego**. No se construye nada para juegos
  futuros.

## 2. Organización propuesta

- **Acceso:** una pestaña **«Grupos»** en la subnavegación de Trivia Yump, entre «Ranking del
  mes» y «Don Tito de Oro». La portada general (`/jugar`) **no cambia**: no muestra grupos,
  tablas ni torneos.
- **El grupo es del área y el torneo es del juego.** `grupos` y `grupo_miembros` no tienen
  columnas de la trivia (como preveía `YUMP-PLAY.md` §7.5). Cada torneo lleva `juego =
  'trivia'`, y toda pantalla de torneo lo muestra («Torneo · Trivia Yump» y la etiqueta
  🎬 Trivia Yump).
- **Rutas propuestas** (fijas, por el export estático de Android):
  - `/jugar/grupos`: Mis grupos;
  - `/jugar/grupos/grupo?id=…`: un grupo, con su torneo actual, su historial y sus integrantes;
  - `/jugar/grupos/torneo?id=…`: un torneo con su clasificación;
  - `/jugar/grupos/invitacion?c=…`: abrir una invitación;
  - `/g/<token>`: el enlace público que se comparte (§7).
- **Reconocimiento del torneo:** una **medalla plateada con el ícono del grupo** y un aro
  violeta. En el perfil, la insignia plateada dice «Campeón · [torneo] · Nov 2026». No usa
  el trofeo ni el dorado, que siguen siendo sólo del Don Tito de Oro.

## 3. Decisiones pendientes: recomendación y ejemplo

Todos los ejemplos usan **hoy = jueves 26/11/2026**. Las fechas son siempre días argentinos.

### 3.1 Duración: 7 días, 15 días y «un mes completo»

- **Recomendación:**
  - **Una semana:** 7 días argentinos seguidos, el primero y el último incluidos.
  - **Medio mes:** 15 días seguidos, con la misma regla.
  - **Un mes completo:** el **mes calendario siguiente**, del 1 al último día (28 a 31 días).
    Coincide con el mes del ranking general y con su cierre, y es lo que la gente entiende por
    «el mes de diciembre».
  - Un día sin tanda cuenta como día del torneo, pero no suma a nadie (igual que en el ranking).
- **Ejemplo:** creado hoy:
  - una semana va del vie 27/11 al jue 3/12;
  - medio mes, del vie 27/11 al vie 11/12;
  - un mes completo, del mar 1/12 al jue 31/12 (31 días).
  - El mensaje de invitación dice «por 7 días», «por 15 días» o «por 31 días».
- **Alternativa:** un mes completo = 30 días fijos desde mañana. Es más simple de explicar en
  el mensaje, pero queda desfasado del mes del ranking y del Don Tito de Oro.

### 3.2 Inicio: cuándo empieza y qué pasa si se crea a mitad del día

- **Recomendación:**
  - Un torneo **nunca empieza el día en que se crea**. Arranca a las **00:00 de un día
    siguiente**: por defecto mañana, o el día que elija el creador dentro de los próximos 14
    días.
  - Así nadie arranca con la partida de hoy ya jugada, o sin jugar, según la hora en que se
    armó el torneo.
  - El torneo de un mes completo empieza siempre el día 1.
- **Ejemplo:** Alex crea «Semana de cine» hoy a las 18:30. Martina ya jugó la trivia de hoy y
  Lucho todavía no. El torneo empieza el vie 27/11 a las 00:00 y la partida de hoy no cuenta
  para ninguno de los dos.
- **Alternativa:** empezar hoy si se crea antes de cierta hora. Obliga a explicar un corte
  horario y deja partidas de hoy a medias entre quienes ya jugaron y quienes no.

### 3.3 Inscripción: hasta cuándo se entra y si cuenta lo ya jugado

- **Recomendación:**
  - Ser parte del grupo **es** jugar sus torneos: no hay una inscripción aparte por torneo.
  - Se puede entrar mientras el torneo está **programado o en juego**, hasta las 23:59 del
    último día, si hay lugar y las inscripciones del grupo están abiertas.
  - Al entrar, **cuentan todos los desafíos del período, también los que esa persona ya jugó
    antes de entrar**. Es su misma partida de la trivia diaria, jugada en competencia antes
    de saber del torneo: no se juega de nuevo ni se copia, y entrar tarde no castiga a nadie.
  - Lo jugado **antes del primer día del torneo nunca cuenta**.
  - Antes de confirmar se muestra exactamente qué partidas suman y en qué puesto quedaría.
- **Ejemplo:** a «Maratón de noviembre» (vie 20/11 al vie 4/12) Alex entra hoy, día 7.
  - Cuentan sus partidas del 20, 22, 23 y 25/11: 16 aciertos en 4 partidas, 5.º de 12.
  - El 21 y el 24 no jugó, así que no suman.
  - La de hoy contará cuando la juegue.
- **Alternativa:** contar sólo lo jugado desde el ingreso. Es más «justo» en apariencia, pero
  castiga a quien recibe tarde el enlace. Además, el resultado previo ya fue competitivo, así
  que no hay ventaja que evitar.

### 3.4 Resultados: qué desafíos participan

- **Recomendación:**
  - Cuenta un desafío si y sólo si **su fecha** (la del desafío, no la de la partida) cae
    entre el primer y el último día del torneo, ambos incluidos.
  - **Nunca el acumulado del mes.**
  - Cuenta la misma partida que va al ranking general: la primera competitiva de cada desafío,
    con sus anulaciones.
  - Una partida que termina después de medianoche cuenta para el día de su desafío (P-04).
  - Invitados y archivo no suman.
  - **El grupo no tiene una clasificación mensual propia:** la regla anterior de §3.7 («al
    entrar cuenta el acumulado del mes» y «Campeón de [grupo] · Mes») queda reemplazada por
    los torneos. El de un mes completo cumple ese papel. **Confirmar.**
- **Ejemplo:** «Semana de cine» va del lun 23/11 al dom 29/11.
  - Cuentan los desafíos del 23 al 29. Un torneo del 27/11 al 3/12 contaría 4 de noviembre y
    3 de diciembre: el cruce de mes no importa.
  - Los aciertos de Martina del 1 al 22/11 siguen en el ranking general y no entran al torneo.
- **Alternativa:** ninguna recomendable. Aplicar el acumulado del mes contradice la base.

### 3.5 Cierre: partidas pendientes y anulaciones antes del campeón

- **Recomendación:**
  - **En juego** desde las 00:00 del primer día hasta las 00:00 del día siguiente al último.
  - **En revisión** durante 24 h más, el mismo margen que el cierre del ranking mensual:
    - las partidas del último día terminan hasta las 00:30, con la regla de cierre que ya
      existe;
    - una pregunta todavía puede anularse;
    - la tabla puede moverse y no hay campeón.
  - **Terminado** desde las 00:00 del segundo día posterior al último:
    - la tabla se congela;
    - se otorga la medalla al primero (a todos, si hay empate exacto);
    - una anulación posterior **no** la cambia, igual que con el Don Tito de Oro.
  - Hay campeón sólo si **al menos dos integrantes jugaron** algún desafío del período. Si no,
    termina «sin campeón».
  - Se cierra sin tareas programadas: lo hace la primera lectura posterior al plazo, como
    `trivia_cerrar_mes`.
- **Ejemplo:** «Quincena de estrenos» (11/11 al 25/11) está **en revisión hoy, 26/11**, con
  Rocío 1.ª por 25,7 s sobre Alex. Si a las 15:00 se anula una pregunta del 25/11, la tabla
  se recalcula. El viernes 27/11 a las 00:00 queda terminado y Rocío (o quien quede primero)
  recibe la medalla.
- **Alternativa:** cerrar al terminar el último día. Es más rápido, pero un campeón podría
  cambiar después por una anulación, y eso ya se descartó para el Don Tito de Oro.

### 3.6 Administración

- **Recomendación** (sigue P-09 donde ya estaba aprobada):
  - **Salir:** cualquier integrante.
    - Deja de aparecer en el torneo en curso.
    - Sus resultados siguen en el ranking general y en las tablas finales de los torneos
      terminados.
    - Puede volver con un enlace vigente. Si el torneo sigue, reaparece con sus partidas del
      período, porque son las mismas.
  - **Quitar:** sólo quien administra. Es salir **más un bloqueo**: no puede volver por enlace
    hasta que lo desbloquee quien administra.
  - **Bloqueados:** una lista en Administrar, con «Desbloquear».
  - **Transferir:** a cualquier integrante. Quien administraba queda como integrante.
    **Quien administra no puede salir** sin transferir antes.
  - **Eliminar una cuenta:**
    - torneos programados o en juego: la persona desaparece;
    - torneos terminados: su fila queda como «Cuenta eliminada», sin nombre ni avatar, y una
      medalla otorgada no se reasigna;
    - si era quien administraba, la administración pasa a quien esté hace más tiempo en el
      grupo;
    - un grupo sin integrantes se elimina.
  - Además, quien administra puede renombrar el grupo, renovar el enlace (el anterior deja de
    funcionar), abrir o cerrar las inscripciones y **cancelar un torneo programado**. Un
    torneo en juego no se cancela ni cambia de fechas.
- **Ejemplo:**
  - Alex quita a Gonza de «Cinéfilos del jueves»: Gonza sale de «Semana de cine» y su enlace
    viejo le muestra «No podés entrar a este grupo».
  - Después Alex transfiere la administración a Martina y recién ahí puede salir.
- **Alternativa:** quitar sin bloquear. Pero entonces el enlace vigente lo deja volver al
  instante y quitar no tiene efecto.

### 3.7 Continuidad: otro torneo en el mismo grupo y superposición

- **Recomendación:**
  - **Un torneo por vez y sin superposición.** Mientras hay uno programado o en juego, se
    puede **programar el siguiente** para que empiece el día después de que termine el
    actual. Así siempre hay una sola tabla viva y una sola respuesta a «¿cómo vamos?».
  - El grupo, sus integrantes y su enlace siguen igual entre torneos.
  - Cada torneo terminado queda en el historial con su tabla final y su campeón.
- **Ejemplo:**
  - «Semana de cine» termina el dom 29/11.
  - Si Alex intenta crear otro desde el vie 27/11, la pantalla avisa que se superpone y le
    propone empezar el lun 30/11.
  - También puede elegir un mes completo: diciembre no choca.
- **Alternativa:** permitir torneos superpuestos, por ejemplo una semana dentro de un mes.
  Es más flexible, pero cada partida movería dos tablas del mismo grupo a la vez y la
  pantalla del grupo necesitaría elegir qué torneo mostrar.

## 4. Recorridos del prototipo

| Recorrido | Pantalla (`#…`) | Qué muestra |
|---|---|---|
| Mis grupos | `mis-grupos` | Grupos con el estado de su torneo y tu puesto, límites usados, crear e invitación simulada; sin sesión, el pedido de cuenta |
| Crear grupo | `crear-grupo` | Nombre (32 caracteres), 10 íconos, vista previa, cupo restante |
| Crear torneo | `crear-torneo/cinefilos` | Nombre, las tres duraciones, inicio (14 días), resumen en vivo y aviso de superposición |
| Compartir invitación | `compartir/…` | El mensaje exacto del dueño con datos dinámicos, «Compartir» (Web Share / WhatsApp / Android), copiar mensaje y copiar enlace |
| Invitación sin sesión | `invitacion/sin-sesion` → `login` | La invitación, «Iniciar sesión para entrar» / «Crear una cuenta» y el aviso de que vuelve a la invitación |
| Confirmar ingreso | `confirmar` | Fechas, juego, reglas, qué partidas ya jugadas cuentan, puesto al entrar, qué ven los demás y cupo de grupos |
| Estados del enlace | `invitacion/invalido` y siguientes | Renovado o inválido, inscripciones cerradas, grupo lleno, límite de 5, bloqueado, torneo terminado |
| Torneo | `torneo/pendiente`, `activo`, `en_revision`, `terminado` | Estado, días del período, podio, tabla, sin puesto, «Tu puesto» y reglas |
| Campeón e historial | `campeon/…` | Medalla, insignia plateada, historial con empate exacto y «sin campeón» |
| Administración | `admin/cinefilos` | Renombrar, enlace y renovación, inscripciones, programar y cancelar, quitar con bloqueo, desbloquear y transferir |

## 5. Mensaje de invitación

Con la estructura del dueño. Nombre, cantidad de días y enlace salen del torneo
(`mensajeInvitacionTorneo`, con test que fija el texto exacto):

```
¡Hola! Sumate al torneo "Semana de cine" que armé en Yump Play. 🏆

Son preguntas rápidas de cine y series, una vez al día por 7 días, y cada segundo cuenta. Respondé rápido y mirá si me pasás en la tabla 👇
https://app.yump.ar/g/Hk2v9QpLx7cT
```

- El enlace es **del grupo** y renovable. Entrar por él suma al grupo y, por eso, al torneo
  actual y a los siguientes.
- Es distinto del enlace para compartir un desafío (`/jugar/trivia?desafio=…`).
- Se comparte con `compartir()`, la misma pieza del resultado y del premio:
  - en la app, la hoja nativa de Android;
  - en la web, Web Share o WhatsApp.

## 6. Qué se reutiliza sin duplicar partidas

- **Ninguna partida ni resultado se copia por grupo ni por torneo.** La clasificación de un
  torneo se calcula al pedirla:
  - fuente: `trivia_partida_totales` (027) ⨝ `trivia_desafios` (fecha dentro del período) ⨝
    integrantes del grupo;
  - agrupada por persona; son a lo sumo 50 personas × 31 desafíos;
  - es el mismo total que ya alimenta el ranking mensual: una anulación lo rehace y el torneo
    lo ve en la lectura siguiente.
- **Lo único que se congela** es la tabla final al terminar, como `trivia_ranking_final`, para
  que salidas, bajas o anulaciones tardías no la cambien.
- **Tablas previstas** (no creadas):
  - `grupos`;
  - `grupo_miembros`;
  - `grupo_bloqueos`;
  - `torneos`: `grupo`, `juego` con check `'trivia'`, `nombre`, `duracion`, `inicio`, `fin`,
    `creado_por`, `cancelado_en`;
  - `torneo_tabla_final`;
  - `torneo_campeones`, la medalla, separada de `trivia_premios` (que sigue siendo del
    Don Tito de Oro).
- **Patrones que se reutilizan de 026/027 y de las salas:**
  - funciones `security definer` con revoke/grant explícitos;
  - candado por usuario (`pg_advisory_xact_lock`) para los límites de 3 y 5, y por grupo para
    los 50;
  - cierre perezoso sin `pg_cron`, como `trivia_cerrar_mes`;
  - interruptor remoto en `juegos_config` (sumando una clave `grupos`), para poder publicar el
    AAB con los grupos apagados;
  - baja de cuenta con desvinculación de lo cerrado (P-09).
- **Piezas del cliente que se reutilizan:**
  - cabecera, subnavegación, tarjetas, tabla, `PosC`, podio con la llamita y barra «Tu puesto»;
  - `avatarSrc` y `nombreVisible` (perfil de registro, nunca el correo);
  - `compartir()` y `MensajeCompartir`;
  - el acordeón de reglas.
- **Lo que no se reutiliza:** las salas de Yumpeá como grupos, por los motivos de
  `YUMP-PLAY.md` §7.6: son efímeras, sin enlace renovable y con participantes anónimos.

## 7. Enlaces: cambios que tienen que viajar en el AAB

1. **App Link nuevo `/g/`:**
   - un `intent-filter` con `android:autoVerify="true"`, host `app.yump.ar` y
     `pathPrefix="/g/"` en `android/app/src/main/AndroidManifest.xml`;
   - es un cambio **nativo**: sólo llega con un AAB nuevo;
   - `assetlinks.json` ya cubre el host, así que no cambia.
2. **Traducción en `lib/enlaces-app.ts`** (lista blanca, con tests):
   - `https://app.yump.ar/g/<token>` → `/jugar/grupos/invitacion/?c=<token>`;
   - el token es base64url, de largo fijo; cualquier otra forma no navega.
3. **Rutas fijas en el export:** las de §2 llevan el identificador en la query, como
   `/s/?id=` y `/t/?tipo=&id=`, porque Capacitor no puede enumerar segmentos dinámicos.
4. **Web:**
   - `/g/[token]` como ruta dinámica fuera del artefacto (como `/sala/[id]`, en `APP_FUERA`);
   - genera la vista previa para WhatsApp: nombre del torneo y de quien invita, sin leer datos
     privados (D-05 / R-07);
   - después lleva a la invitación.
5. **Volver al destino después de iniciar sesión:**
   - hoy `/cuenta` no recuerda de dónde se vino;
   - se suma `?volver=` con lista blanca: sólo rutas de invitación, como hace `destinoSeguro`
     en el panel;
   - se guarda en `sessionStorage` para sobrevivir a la confirmación por correo;
   - en Supabase, la URL de retorno tiene que estar en la allowlist de Redirect URLs (cambio
     de panel, se hace con el despliegue).
6. **Opcional, a decidir:** los enlaces de desafío (`/jugar/trivia?desafio=`) hoy abren el
   navegador aunque la app esté instalada. Sumar `/jugar/` al mismo AAB costaría un filtro
   más.

## 8. Qué se verificó y qué no

- **Navegador local, 375 px y 1366 px:**
  - las 17 pantallas y variantes sin desborde horizontal y sin imágenes rotas;
  - la consola sólo muestra el aviso de hidratación `data-theme`, que ya existía en toda la
    app.
- **Recorridos probados con clics:**
  - sin sesión → invitación → iniciar sesión → confirmar → entrar → torneo «Maratón de
    noviembre», con «Tu puesto #5»;
  - crear torneo:
    - con el inicio del vie 27/11 avisa la superposición y bloquea «Crear»;
    - con un mes completo propone del 1/12 al 31/12;
    - el nombre escrito llega al mensaje de «Compartir».
- **Tests:**
  - `lib/grupos/torneo-nucleo.test.ts` (8): duraciones, inicio, mes calendario, estados,
    alcance, mensaje exacto, clasificación con empates y sin puesto, superposición;
  - `prototipo.test.ts` (6): guardas, sin backend, sin trofeo dorado, juego identificado,
    subnavegación y portada aprobadas intactas, marcas de propuesta;
  - suite completa: 2711 tests, 2695 pasan, 0 fallan (el resto se omite);
  - `tsc` pasa.
- **No verificado:** lector de pantalla real, Android y el botón «Compartir» en un teléfono.
  En escritorio sin Web Share abre WhatsApp Web.

## 9. Siguiente paso

1. El dueño revisa el prototipo y decide §3.1 a §3.7, la confirmación de §3.4 (el grupo sin
   clasificación mensual propia) y, si quiere, el punto opcional de §7.6.
2. Con eso: migración 028 local (grupos y torneos), funciones con candados, pantallas reales
   en las rutas de §2, el App Link `/g/` y la vuelta tras iniciar sesión.
3. Después, la prueba manual del dueño, todo en local. Sin push, merge, deploy, migraciones
   remotas ni AAB hasta su autorización.
