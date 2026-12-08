# Lanzamiento Android 1.4.0 (`versionCode 6`)

> Estado vigente en [`ESTADO.md`](ESTADO.md). Preparado el 05/12/2026 por pedido del dueño.
> **AAB definitivo GENERADO el 07/12/2026 y reemplazado esa noche con el aviso del ranking (§7). Nada subido a Google Play.** El dueño aprobó la
> prueba del APK (popup compacto y «Su música» incluidos).

## 1. Qué incluye y en qué estado está (comprobado el 05/12/2026)

| Funcionalidad | Web (`app.yump.ar`) | Base de Producción | En el próximo AAB |
|---|---|---|---|
| Yump Play: trivia, ranking, premios, torneos, invitaciones, Mi vitrina y las correcciones de UX | Publicado (PR #10 … #27) | 026–031 aplicadas; **área ABIERTA al público** (`juegos_config.yump_play = true`, lista de prueba vacía) | Sí (interfaz empaquetada) |
| «¿Sabías que?» | Publicado (merge `7f88d41`) | 025 aplicada | Sí |
| «Su música» | **Integrada y publicada** (PR #34, merge `7be5cc34`; `/api/person?filmografia=v3` comprobado) | 023/024/033 aplicadas; **Interestelar publicado el 07/12** (único álbum) | Sí; se ve en las fichas con álbum publicado |
| Buscador (títulos primero, «Quizás buscabas…», «interestella») | Publicado (PR #29, #32) | — | Sí (la vista); el orden ya llega al AAB publicado |
| Rendimiento del Home y «Elegidas para vos» | Publicado (PR #13, #14; copia utilizable 02/12) | — | Ya llega al AAB publicado (es el servidor) |
| Presentación «¡Llegó Yump Play!» | Publicado **apagado** (PR #34) | **032 APLICADA** (05/12, 23:08 UTC); interruptor en `false` | Sí; apagada hasta encender el interruptor |

«Su música» estaba sólo en la rama local `feat/su-musica-cp2d` (10 commits sobre un `main` del
7/11). Se fusionó con el `main` actual resolviendo los tres conflictos conocidos sin perder nada
(`.gitignore`, `globals.css`, `DetailView`). En la ficha el orden queda **Reseñas → Su música →
¿Sabías que? → relacionados** (aprobado por el dueño el 05/12). Ejemplo para revisión: base local
descartable con los fixtures del CP2 (`node scripts/su-musica/revision-cp2.mjs`), ficha de
Interestelar; captura en `docs/medidas/2026-12-05-lanzamiento-1.4/su-musica-integrada-movil.jpg`.
**No se cargó nada en Producción.**

## 2. Bloqueos reales

1. ~~«Su música» no tiene contenido en Producción.~~ **Resuelto el 07/12:** Interestelar
   publicado con una revisión (migración `033`); procedimiento en
   [`SU-MUSICA-CARGA.md`](SU-MUSICA-CARGA.md). Con un solo álbum, la sección se ve en pocas fichas.
2. ~~La migración `032` no está aplicada en Producción.~~ **Resuelto:** aplicada el 05/12/2026 a las
   23:08 UTC con autorización del dueño (ver §3.1). El interruptor sigue en `false`.
3. **No hay teléfono conectado.** Ninguna prueba de §5 está hecha en un teléfono.
4. **La actualización real sobre la Yump de Play no se puede probar sin Play.** Play vuelve a
   firmar con la clave de aplicación; un APK firmado con la clave de subida no se instala encima.
   Ver §4, opciones B y C.

## 3. Presentación «¡Llegó Yump Play!»

Título, texto y botón aprobados; una sola ×; el botón lleva a `/jugar`. **Tarjeta compacta**
(PR #37, pedido del dueño): en celular margen lateral `max(4vw, 16px, área segura)` y tope de
340 px (90–91 % del ancho en 320/360 px, 82 % en 412 px); desde 600 px de ancho, tope de 400 px.
La × y el botón quedan fuera de la zona desplazable y el arte se achica en pantallas bajas
(≤ 640 y ≤ 480 px de alto). Medido en navegador en 320×480, 320×568, 360×640, 412×915, 640×280,
740×360, 768×1024 y 1366×768: tarjeta, × y botón siempre dentro de la pantalla. Capturas
`popup-yump-play-movil-v2.jpg` y `popup-yump-play-apaisado-v2.jpg`. Arte: el fondo de la
trivia con Don Tito y el teléfono (`public/juegos/trivia/`). Capturas:
`docs/medidas/2026-12-05-lanzamiento-1.4/popup-yump-play-{movil,escritorio}.jpg`.

- **Una vez por usuario:** con cuenta en `juegos_presentaciones_vistas` (032); invitado en el
  dispositivo (`localStorage`). Cerrar, Escape, Atrás de Android o el botón la marcan.
- **Sólo en el Home** y sólo si la sesión entró por el Home: nunca sobre el onboarding, una
  partida, una ficha ni una entrada por enlace o invitación (la sesión que entró así no la ve).
- **Sólo con Yump Play activo para quien mira** (`acceso` de `juegos_estado`). Los AAB
  anteriores no la tienen.
- **No demora el Home:** comparte la consulta del banner (cero pedidos nuevos) y aparece 1,2 s
  después.
- **Interruptor público:** `juegos_presentaciones.activa` para `yump-play-1.4`, nace en `false`.
  Encender (con la 032 aplicada y la versión aprobada):
  `update juegos_presentaciones set activa = true, actualizado_en = now() where clave = 'yump-play-1.4';`
  No hace falta AAB ni deploy.
- **Compilación de prueba:** la ignora (bandera de build `NEXT_PUBLIC_YUMP_PLAY_PRESENTACION=prueba`,
  sólo con `build-capacitor --presentacion-prueba`). `verificarNoEsPrueba` hace fallar cualquier
  `bundleRelease` con esa marca o con `-PcompilacionPrueba=true`.
- **Verificado en navegador** (servidor local + base aislada con el interruptor encendido sólo
  allí): aparece en móvil y escritorio; la × y el botón la marcan; no se repite al recargar; una
  sesión que entra por una ficha no la ve; el botón abre `/jugar`; foco en el botón. En SQL
  (base aislada, todo con ROLLBACK): la marca por cuenta, idempotente; `anon` no puede marcar ni
  leer la tabla; ida/vuelta/ida de la 032. En Producción: la web no la muestra.

### 3.1 La `032` en Producción (05/12/2026, 23:08 UTC, autorizada por el dueño)

- **Antes:** sin `juegos_presentaciones` ni `juegos_presentaciones_vistas`, sin
  `juegos_presentacion_vista()`, y `juegos_estado()` con la forma de la 029.
- **Aplicación:** el archivo de la migración tal cual, en una transacción, y `notify pgrst`.
- **Después (comprobado por SQL):** fila `yump-play-1.4` con `activa = false`; 0 vistas; RLS activo
  en las dos tablas, sin políticas ni privilegios para `anon`/`authenticated` (un `select` como
  cualquiera de los dos da «permission denied»); `juegos_estado()` ejecutable por `anon` y
  `authenticated` y devuelve `presentacion: false`, `presentacion_vista: false` además de
  `yump_play`/`acceso`; `juegos_presentacion_vista()` sólo para `authenticated` (`anon`:
  «permission denied»). La marca por cuenta con una sesión real no se probó en Producción (se
  probó en la base aislada) para no tocar cuentas reales.
- **Web:** en `app.yump.ar` el Home consulta `juegos_estado`, el banner aparece, el popup no;
  `/jugar` responde 200.
- **Reversión:** `032_yump_play_presentacion_down.sql` (vuelve `juegos_estado()` a la forma de la
  029 y borra las tablas y la función nuevas).

## 4. Compilación instalable de prueba

**Archivo vigente (05/12, noche, popup compacto):**
`D:\DESARROLLO\stream central\releases\Yump-prueba-1.4.0-vc6-popup-compacto.apk` (10.651.350
bytes, SHA-256 `92a52f9d689706f0e78959d50bb4c40c9f9246915ed3f8ec182215b696162bac`), rama
`release/1.4.0` en `90738ed` (incluye PR #37). Mismo paquete, versión y firma que el anterior: se
instala ENCIMA de la primera «Yump prueba» conservando sus datos.
Anterior (reemplazado): `Yump-prueba-1.4.0-vc6.apk` (SHA-256 `a580a30f…c59a`, popup a lo ancho).

- `ar.yump.app.prueba`, «Yump prueba», `6 (1.4.0)`: **una copia aparte**, se instala al lado de la
  Yump de Play sin tocarla ni sus datos.
- Contra la API y la base de **Producción** (datos reales; tu cuenta funciona).
- Firmado con el certificado de subida (`2D:18:A7:…:95:AE`, el de los AAB 4 y 5).
- **Medición de Meta apagada por defecto** en esta copia (no registra instalación ni aperturas).
- Presentación de Yump Play en modo revisión (ignora el interruptor público).
- Rama `release/1.4.0` (`8ff2df5`, en GitHub, sin merge). Paquete revisado antes de empaquetar:
  sin `localhost`/`127.0.0.1` de configuración, sin Previews, sin `service_role`, tokens ni `.env`.
  `.env.local` y `keystore.properties` se copiaron sin abrirse y se borraron al terminar.

**Pasos para instalarla (dueño):**
1. Pasar el APK al teléfono e instalarlo (permitir «instalar apps desconocidas» para el
   administrador de archivos que uses).
2. Abrir «Yump prueba»: el Home debe cargar y, a los ~1 s, mostrar «¡Llegó Yump Play!».
3. Para probar enlaces de torneo con esta copia: Ajustes → Apps → Yump prueba → Abrir de forma
   predeterminada → agregar `app.yump.ar` (la verificación automática sólo vale para la app de
   Play). Si el teléfono sigue mandando el enlace a la Yump de Play, quitarle temporalmente ese
   permiso a la de Play y devolvérselo al terminar.
4. Para ver el popup otra vez: borrar los datos de «Yump prueba» (vuelve a ser invitado).

**Opciones para la «actualización sobre la app existente»:**
- **A (sin Play, recomendada para esta ronda):** con la copia, comprobar sesión, preferencias y
  datos *entre aperturas*; la conservación al actualizar la garantiza Android cuando coinciden
  paquete y firma, y eso sólo se cumple con la app de Play.
- **B (Play, prueba interna):** subir el AAB a la pista de prueba interna e instalar la
  actualización desde Play sobre tu Yump. Es la única prueba real de actualización. Requiere tu
  autorización (hoy está prohibido subir nada).
- **C (sin Play, destructiva):** desinstalar la Yump de Play e instalar un APK `ar.yump.app` firmado
  con la clave de subida. Pierde los datos locales de esa instalación. No recomendada.

## 5. Verificación en Android (todo pendiente: requiere el teléfono)

| Prueba | Quién | Nota |
|---|---|---|
| Actualización conservando sesión, preferencias y datos | Dueño | Ver §4 (A/B/C) |
| Home, plataformas y «Elegidas para vos» | Dueño | |
| Búsqueda, sugerencias y fichas | Dueño | p. ej. «interestella», «la casa de papl» |
| «¿Sabías que?» y sus enlaces externos | Dueño | En una ficha con curiosidad publicada |
| «Su música» y sus enlaces | Dueño | **Sin contenido en Producción no se puede probar** con esta copia; CP2E ya la aprobó en un Motorola Edge 60 con fixtures |
| Trivia: tiempo, respuestas, resultado, regreso y reanudación | Dueño | Usa intentos reales de tu cuenta (o como invitado) |
| Ranking, torneos y Mi vitrina | Dueño | |
| «Invitar a alguien» → WhatsApp con el mensaje correcto | Dueño | |
| Enlaces de torneo con la app abierta y cerrada | Dueño | Paso 3 de §4 |
| Inicio de sesión y retorno a la invitación | Dueño | |
| Modo invitado y bloqueo del intento | Dueño | |
| Atrás de Android, navegación, teclado y áreas seguras | Dueño | Atrás con el popup abierto debe cerrarlo, no salir |
| Popup: apertura, cierre y que no se repita | Dueño | Con tu cuenta, cerrarla la marca también en la base (032 aplicada): no debería salir en otro dispositivo con la misma cuenta |

Claude no usó intentos ni datos del dueño. Lo único verificado por Claude está en §3 (navegador
y SQL local) y en la inspección del APK.

## 6. Versión y notas

- **`versionCode 6`, `versionName 1.4.0`** (MINOR). Comprobado por Claude en Play Console el
  07/12/2026 (sólo lectura): «Todos los app bundles» lista 5 versiones (1 a 5) en todos los
  canales; la mayor es `5 (1.3.0)`.
- `applicationId ar.yump.app` y firma de subida sin cambios.
- **Notas de la versión para Google Play (es-419, 416 caracteres, tope 500):**

  ```
  ¡Llegó Yump Play! Jugá Trivia Yump, subí en el ranking, sumate a torneos e invitá a tus amigos, y guardá tus premios en Mi vitrina.
  Fichas con más para descubrir: «¿Sabías que?» con curiosidades y «Su música» con la banda sonora para escuchar en Spotify o YouTube Music.
  Buscador mejorado: primero los títulos, y si escribís con algún error te sugiere lo que quisiste decir.
  Inicio y «Elegidas para vos» más rápidos.
  ```

  Si se publica antes de encender el popup, las notas siguen valiendo: Yump Play ya está abierto
  al público y se entra desde el banner del Home.

## 7. AAB definitivo — GENERADO el 07/12/2026, reemplazado esa noche (sin subir a Play)

- **Archivo:** `D:\DESARROLLO\stream central\releases\Yump-1.4.0-vc6.aab`, 9.114.971 bytes.
- **SHA-256:** `50a4669bd76a3db06259114dd89ae5374b32a704f4b4f07aec96b95a07c8f534`.
- **Commit:** `9dda97e` (rama `feat/aviso-ranking-1.4` = `main` `03ba17a` + el aviso del ranking en
  «Cómo se juega»).
- **Reemplaza** al primero (`b8e2bdc`, SHA-256 `24df942b…a492d0e52`, 9.114.812 bytes) por pedido
  del dueño. Comparados archivo por archivo: manifest, `dex`, recursos y certificado iguales; en el
  paquete web sólo cambia el fragmento de `/jugar/trivia` (el texto y nombres minificados) y el id
  de compilación. Antes: `tsc` sin errores y `npm test` 2891 pasan, 0 fallos.
- **Cómo se compiló:** `node scripts/build-capacitor.mjs --release --api-base=https://app.yump.ar`
  (sin `--presentacion-prueba`), `npx cap sync android`, `./gradlew :app:bundleRelease` (sin
  `-PcompilacionPrueba`) con el JBR 21; `.env.local` y `keystore.properties` copiados sin abrirse
  y borrados al terminar. `verificarNoEsPrueba`: «el paquete web no es el de prueba».
- **Controles:** firma de subida `2D:18:A7:…:95:AE` (`jar verified.`); `ar.yump.app`,
  `versionCode 6`, `versionName 1.4.0`, nombre Yump; sin `debuggable`/`usesCleartextTraffic`;
  Meta activado por defecto y desactivable (la elección guardada se respeta); popup sin modo
  revisión (obedece a `juegos_presentaciones.activa` y al registro de vistas); sin secretos,
  `.env`, source maps, keystores, URLs locales de configuración, Previews ni herramientas de
  revisión local. Detalle en `ESTADO.md` (07/12, tarde).
- **La configuración de «Yump prueba»** (nombre, `.prueba`, modo revisión del popup, Meta apagado)
  sólo existe con las banderas de la compilación de prueba; no está en el AAB y
  `verificarNoEsPrueba` impide que llegue a uno. El mecanismo queda para futuras pruebas.
- **Confirmado el 08/12** (SHA-256 recalculado, igual al esperado por el dueño; no se regeneró). El
  mismo aviso está publicado en `app.yump.ar` desde el merge `16d7581`.
- **Pendiente (dueño):** subir el AAB en Play Console con las notas de §6, revisar la Seguridad de
  los datos y coordinar el encendido del popup (`update juegos_presentaciones set activa = true,
  actualizado_en = now() where clave = 'yump-play-1.4';`, recién con la versión publicada).
