# Mundialito Yump

Juego de Yump Play en el que **ganan las películas y las series**. Diseño aprobado por el dueño el
13/12/2026 (la muestra de [`prototipo-mundialito/`](prototipo-mundialito/README.md)). Las reglas
también se aprobaron ese día y, más tarde el mismo 13/12, el dueño aprobó **resolver por sorteo** los
empates y los cruces sin votos. Eso **reemplazó** las prórrogas, los cruces pendientes y la reapertura
manual de la versión anterior. Implementación **local**, en la rama `proto/mundialito-yump`, **sin
commit, push ni publicación**. El estado vigente está en [`docs/ESTADO.md`](../ESTADO.md).

## 1. Reglas (aprobadas el 13/12/2026, con la resolución por sorteo)

- **Formato.** 16 películas o series por mundial: octavos, cuartos, semifinales y final. Yump elige los
  títulos y arma el cuadro antes de publicar.
- **Duración.** 48 horas por ronda. Todos los cruces de una ronda abren y cierran juntos. El mundial dura
  siempre 8 días.
- **Votación.**
  - Hay que iniciar sesión para votar. Sin sesión se puede mirar todo el mundial.
  - Un voto por cuenta y por cruce. Después de confirmar, el voto no se cambia.
- **Resultados.**
  - Después de votar se ven los porcentajes parciales. Quien no votó no los ve.
  - Al cerrar el cruce se ven las cantidades y los porcentajes finales.
- **Resolución al cierre.**
  - Si un título tiene más votos, avanza.
  - Si empatan, o si el cruce no recibió votos, se hace un **sorteo automático** entre los dos.
  - No hay prórrogas, cruces pendientes ni reapertura manual. El administrador no elige ganadores.
- **El sorteo.**
  - Usa aleatoriedad segura y se hace **una sola vez**.
  - Queda registrado en el cruce con su motivo (`empate` o `sin_votos`).
  - Una recarga, un reintento o un cierre simultáneo no lo cambian.
- **Rondas.** La siguiente empieza con todos los cruces anteriores resueltos y sus participantes definidos.
  Cada ronda conserva sus 48 horas completas.
- **Cómo se muestra un sorteo.**
  - Titular: «⚽ ¡Por penales! Avanza Interestelar.» En la placa de la final (15/12) no se repite el
    triunfo: «La ganadora es…», el título, el mundial y el marcador, y debajo «⚽ ¡Por penales!» con la
    explicación.
  - Debajo, según el caso: «El cruce terminó empatado y se resolvió por sorteo.» o «El cruce no recibió
    votos y se resolvió por sorteo.» En la final: «La final terminó empatada y se resolvió por sorteo.» o
    «La final no recibió votos y se resolvió por sorteo.» (aprobado el 13/12).
  - Al público no se le explica cómo se sortea: sólo «Sorteo automático registrado el …». El motivo y el
    valor sorteado se ven en el panel.
  - Los mensajes de WhatsApp tampoco presentan un sorteo como una victoria por votos (§1.2).
- **Placa de la ganadora y «Ganadores» (ajuste del dueño, 15/12/2026).**
  - Colores de Yump (degradé rosa → naranja en el marco del póster y el resplandor); el dorado queda
    **sólo en la copa**.
  - La copa es `public/juegos/mundialito/copa-yump.webp`: la misma copa de siempre con el **símbolo oficial**
    (`assets/brand/yump-simbolo.png`, sin modificar, sólo escalado) en el medallón, en lugar del triángulo
    de «play» que no era el logo. La usan la placa, «Ganadores», la portada y el cuadro.
  - Ambientación: luces de estadio (dos haces blancos), destellos que titilan suave y confeti moderado
    (rosa, naranja y blanco), todo CSS (`Festejo` en `Piezas.tsx`). El confeti queda alrededor del póster y
    se apaga antes del texto; con «reducir movimiento» queda quieto.
  - Jerarquía sin repetir «campeona»: «La ganadora es…» → título → nombre del mundial → resultado de la
    final. Las tarjetas de «Ganadores» siguen el mismo criterio y el tema claro u oscuro.
- **Mensajes de WhatsApp (15/12/2026)** — en líneas, con un emoji por línea y el enlace solo al final:
  - Mundial en juego: «🎬 ¡Se juega «X» en Mundialito Yump!» / «🏆 Van los octavos: elegí tus favoritas y
    llevalas hasta la final.» / «🗳️ Votá acá 👇». En la final: «🎬 ¡Se juega la final de «X»…» / «🏆 Quedan
    dos: elegí cuál se queda con el título.»
  - Cruce: «🔥 A vs. B: ¿cuál pasa a cuartos?» (o «¿cuál gana la final?») / «🗳️ Elegí tu favorita en «X» de
    Mundialito Yump.» / «👇 Votá acá».
  - Ganadora por votos: «🏆 ¡A ganó «X»!» / «🎬 La comunidad la eligió en Mundialito Yump.» / «📊 Final: 58 %
    contra 42 % ante B.» / «👇 Mirá su recorrido».
  - Por penales: «⚽ ¡Por penales! A se quedó con «X» en Mundialito Yump.» / «🤝 La final ante B terminó
    empatada (3 a 3) y se definió por sorteo.» o «🎲 La final ante B no recibió votos y se definió por
    sorteo.» / «👇 Mirá su recorrido». Sin «ganó» ni porcentajes.
- **Reconocimiento.** Ganan los títulos. No hay puntos, premios ni insignias para las personas: Mundialito
  no aparece en «Mi vitrina».
- **Compartir.** Abre WhatsApp directo con el mensaje y el enlace, como «Invitar» en los torneos. Las
  alternativas (otra app, copiar, reintentar) aparecen sólo si la apertura falla.
- **Edición.** Una vez iniciado el mundial, los participantes y el cuadro no se pueden editar. Los
  resultados y los avances se resuelven solos. La carga y la administración (editar,
  cancelar, retirar y duplicar) las aprobó el dueño el 13/12 (§6).

### 1.1 Supuestos propios (no decididos por el dueño, a confirmar)

1. ~~El emoji ⚽ también va en el titular de la final.~~ **Aprobado por el dueño el 13/12.**
2. **La ronda siguiente abre en el momento lógico**: cuando cierra la anterior, no cuando alguien entra a
   mirar. Como ahora todos los cruces se resuelven en ese cierre, la ronda dura siempre sus 48 h y el
   mundial, 8 días. Si nadie entra durante horas, al primer acceso la ronda ya figura abierta desde ese
   cierre.
3. **Regla del sorteo (aceptada por el dueño el 13/12 como implementación interna):** toma 32 bits de
   `gen_random_bytes` (pgcrypto). Un valor par gana el primer título del cruce y uno impar, el segundo. El
   valor, la regla, el motivo y la hora se guardan en el cruce; al público sólo se le muestra la hora.
4. **Borrar una cuenta borra sus votos.**
   - Si el cruce estaba abierto, ese voto deja de contar.
   - Si ya estaba resuelto, el resultado guardado no cambia.
5. **Interruptor propio** (`mundialito_config.activo`), que **nace apagado**. Apagado, sólo lo ve un admin
   con 2FA. Además, la tarjeta en `/jugar` depende del área Yump Play.
6. **Programar** exige nombre, temática, los 16 títulos y una fecha futura, como mucho a 180 días (la
   descripción es opcional). Un programado no se edita: se desprograma. Un mundial cancelado no se
   reprograma (se puede duplicar). Aprobado por el dueño el 13/12 (§6).

## 2. Arquitectura

- **Base: `supabase/migrations/034_mundialito.sql`.** Su reversa es `034_mundialito_down.sql`. Es aditiva
  y además reemplaza `juegos_estado()` con la misma firma, agregando la clave `mundialito`.
  - Tablas: `mundialito_config`, `mundiales`, `mundial_titulos`, `mundial_cruces` y `mundial_votos`.
  - Todas tienen RLS y ningún privilegio directo. Todo pasa por funciones `security definer`.
- **Inmutabilidad: la imponen triggers, no el panel.**
  - Los títulos se editan sólo antes del comienzo (`mundialito_editable`: borrador, o programado y
    todavía sin empezar).
  - Desde el comienzo, el mundial y el cuadro quedan fijos.
  - Un cruce resuelto no cambia (tampoco su sorteo).
  - Un ganador sólo se escribe desde el resolvedor (`mundialito_ganador_manual` si se intenta a mano, aun
    como dueño de la base).
  - Un voto no se modifica (`mundialito_voto_definitivo`).
- **Resolución sin programador.** El mundial se resuelve en forma perezosa (como los torneos, `028`): al
  leerlo, al votar y en el panel.
  - `mundialito_resolver` toma un candado exclusivo por mundial y los votos toman el mismo candado
    compartido. Así un voto en el borde del cierre espera y cuenta, o llega tarde y se rechaza; nunca se
    pierde a medias.
  - Cuenta sólo los votos con `votado_en < cierra`.
  - El sorteo se hace dentro del candado exclusivo, sobre la fila del cruce bloqueada y todavía en
    `votacion`. Otra resolución simultánea, una recarga o un reintento ya la encuentran `resuelto` y no la
    tocan. Un `CHECK` exige que el motivo coincida con los votos (0 a 0 → `sin_votos`; iguales → `empate`)
    y que un cruce ganado por votos no tenga votos iguales.
- **Funciones públicas.**
  - `mundialito_portada`, `mundialito_ver` y `mundialito_mis_votos` admiten anon y authenticated.
  - `mundialito_votar` exige sesión.
  - Los parciales sólo se devuelven a quien votó ese cruce.
- **Panel.** Funciones `mundialito_admin_*`, que exigen `is_admin_mfa()`.
- **Cliente.**
  - `lib/mundialito/nucleo.ts` es puro: tipos, textos, rutas, mensajes para compartir y errores.
  - `lib/mundialito/cliente.ts` hace las llamadas RPC directas.
  - Pantallas en `components/juegos/mundialito/` y rutas FIJAS con query (`app/jugar/mundialito/{,mundial,cruce,cuadro,ganadores,votos}`),
    aptas para el export de Capacitor.
  - Estilos `mu-*` en `app/globals.css`.
  - Volver tras iniciar sesión: `destinoMundialito` es una lista blanca (sólo un cruce o un mundial).
- **Panel editorial (aprobado el 13/12, §6).**
  - `app/admin/mundialito` y `components/admin/mundialito/MundialitoAdmin.tsx`; reglas puras en
    `lib/mundialito/editorial.ts` (calendario, datos faltantes, intercambio y mezcla, acciones por estado y motivo).
  - Ya empezado, es de solo lectura: muestra cada cruce y, si se sorteó, el motivo, la hora y el valor.
- **Áreas seguras (PR #47).**
  - No se copió ninguna regla del PR. Las pantallas usan `NavYump`, que hereda el cambio cuando se integre
    el PR.
  - Lo propio que queda fijo o pegajoso (las pestañas del cuadro) usa `--safe-t`, `--safe-l` y `--safe-r`.
  - Hay que revisarlo cuando se integre #47.

## 3. Pruebas (13/12/2026; repetidas sobre la versión final el 15/12/2026)

| Qué | Cómo | Resultado |
|---|---|---|
| Base: permisos, voto único, parciales, **40 votos simultáneos**, **12 votos duplicados simultáneos de una cuenta → 1**, voto en el borde del cierre, cierre por votos, **empate con votos y cruces sin votos por sorteo**, **10 lecturas simultáneas al vencer una ronda → un solo sorteo por cruce** (auditado con un trigger de la batería), **recargas, reintentos y escrituras directas no cambian el sorteo**, **final empatada por sorteo**, **mundial sin ningún voto que termina solo en 8 días**, cuenta borrada, Mis votos, interruptor, API (PostgREST) | `scripts/mundialito/pruebas-local.mjs` en una instancia aislada (reloj de prueba). El 15/12, en la instancia descartable `yump-mundialito-bateria` (`MUNDIALITO_INSTANCIA=bateria`, puertos 557xx), porque la batería se niega a correr donde está el recorrido manual del dueño; se apagó y borró al terminar | 23/23 (15/12) |
| Circuito editorial aprobado (§6) en la base: nombre y temática obligatorios, descripción opcional, portada válida; **programado no se edita** (guardar, reprogramar y escritura directa → rechazados); desprogramar → borrador sin fecha ni cruces, editar y volver a programar | batería, prueba 3 | incluida |
| **Permisos de cancelar, retirar y duplicar:** una cuenta sin admin+2FA → `sin_permiso`; sin sesión → `permission denied` | batería | incluida |
| **Cancelar antes del comienzo:** motivo obligatorio (vacío o nulo → rechazado), no se cancela dos veces, no se reprograma ni se edita, nunca se publica aunque pase su fecha; un borrador no se cancela (se borra) | batería | incluida |
| **Cancelar en curso:** detiene los votos (también los que esperan el candado), conserva votos y cruces cerrados, el público ve «Cancelado» con el motivo, sin campeona ni final, nada abierto, la ronda detenida no se resuelve ni se sortea aunque pase su cierre, «Mis votos» conserva los votos, y ni como dueño de la base se reanuda, se cambia el motivo ni se toca un cruce | batería | incluida |
| **Terminado:** no se cancela, conserva su resultado | batería | incluida |
| **Retirar / restaurar:** fuera de portada, «Ganadores» y «Mis votos»; el enlace directo (público, con sesión y admin) da `mundialito_no_disponible`; registros, sorteos y votos intactos; restaurar lo deja igual; un cancelado retirado y restaurado sigue cancelado y sin votos; en curso → «primero cancelalo»; programado → no retirable | batería | incluida |
| **Duplicar:** borrador «Copia de …» con nombre, temática, descripción, portada y los 16 participantes en el mismo orden; sin fechas, cruces, votos, sorteos, motivo ni ganadora; el original no cambia. **Al programar la copia, los octavos se arman de las posiciones copiadas** (1-2, 3-4…): los 8 cruces tienen los mismos dos títulos que los del original, sin ganador, resolución, sorteo, votos ni rondas siguientes definidas (agregado el 15/12) | batería | incluida |
| Reversa y reaplicación de 034 | down y up sobre la instancia aislada; la batería la reaplica | OK |
| **La batería no deja residuos** | conteo de mundiales, títulos, cruces, votos, cuentas y factores 2FA antes y después, más las tablas y el trigger auxiliares | 0 → 0 en todo; el 15/12, además, contado a mano al final: 0 mundiales, títulos, cruces, votos, cuentas y factores, sin reloj, tabla ni trigger auxiliares e interruptor apagado; la instancia del recorrido, con huella idéntica antes y después (corregido el 13/12: la limpieza no borraba las copias «Copia de [PRUEBA] …» ni la cuenta admin de la batería, cuyos factores 2FA insertados por SQL impedían borrarla; ahora un borrado fallido hace fallar la corrida) |
| Núcleo: «¡Por penales!», textos de la final, motivos y mensajes de WhatsApp (los textos nuevos del 15/12, línea por línea) | `lib/mundialito/nucleo.test.ts` | 7/7 (15/12) |
| Panel: hora argentina, calendario, datos faltantes (descripción opcional), grupos con «Retirados», acciones por estado, motivo | `lib/mundialito/editorial.test.ts` | 5/5 (15/12) |
| Todo el repositorio | `npm test` | 2919 pasan, 0 fallan (repetido el 15/12) |
| Tipos y build | `npx tsc --noEmit` y `next build` | 0 errores; OK (15/12, versión final) |
| Navegador (panel de Claude) | recorrido con datos de prueba | ver §3.1 |

### 3.1 Verificado en navegador (NO en teléfono)

- **Cruces y finales por penales, sin sesión**, en tema oscuro y claro: titular «⚽ ¡Por penales! Avanza …»,
  explicación por caso, «Sorteo automático registrado el …» sin par/impar, las dos finales sorteadas,
  «Ganadores» y WhatsApp. Recargas sin cambios.
- **Cancelado en curso (13/12, sin sesión):** la portada lo lista en «Mundiales finalizados» con
  «CANCELADO» y el motivo, sin campeona; la página del mundial muestra «Cancelado», el motivo y «La
  votación se detuvo en cuartos… No hay campeona.», sólo «Ver cuadro», la ronda detenida como «Votación
  detenida»; el cuadro dice «Cancelado» y conserva los porcentajes y los penales de octavos.
- **Retirado (13/12):** no aparece en la portada ni en «Ganadores»; el enlace directo al mundial y al
  cuadro muestra «Este mundial no está disponible.».

- **Con sesión, cuenta local de verificación (13/12):** «Tu voto» en cruces sorteados en los tres casos:
  octavos de «Copa del cine argentino» empatados 8 a 8 con la elegida **eliminada** («Tu elegida quedó
  eliminada»), octavos de «Viaje al futuro» con la elegida que **avanzó** y la final de «Mafia y
  policiales» con la elegida **campeona**. Cada uno con «⚽ ¡Por penales!…», la marca «Avanzó»/«Campeona»
  y «Sorteo automático registrado el …». «Mis votos» muestra Eliminada / Avanzó / Campeona.
- **Panel `/admin/mundialito` con la administradora local (2FA), 13/12:**
  - **Registro del sorteo:** cada cruce por penales muestra «Por penales · empate» o «· sin votos»,
    «Sorteo registrado dom 13-12 16:58 · valor …»; los demás, «Resuelto por votos».
  - **Grupos** Borradores, Programados, En curso, Terminados, Cancelados y Retirados con sus cantidades.
  - **En curso:** sólo «Cancelar mundial…» y «Duplicar»; la nota «para retirarlo, primero hay que
    cancelarlo». **Terminado:** sin «Cancelar»; «Retirar…» y «Duplicar».
  - **Duplicar:** abrió «Copia de Copa del cine argentino» en el paso 1, con los 16 participantes en el
    mismo orden, sin fecha ni cruces (comprobado también en la base).
  - **Programado:** solo lectura, octavos con «Abre …»; «Desprogramar para editar» → editor de cinco pasos;
    se cambió la descripción, «Guardar borrador» y «Programar» lo dejaron programado otra vez; los avisos
    «Volvió a borrador…» y «Programado…» se ven después del cambio de estado.
  - **Cancelar en curso:** «Confirmar cancelación» deshabilitado hasta escribir el motivo y marcar
    «Entiendo que la cancelación es definitiva»; después, «Cancelado», motivo con fecha y cruces en
    «Votación detenida (cancelado)». En el público: cruce con «Votación detenida», «Mundial cancelado», el
    motivo y «Este cruce no llegó a cerrarse», sin botones de voto.
  - **Retirar / Volver a mostrar:** retirado, el enlace directo dice «Este mundial no está disponible» y
    no figura en la portada; restaurado, vuelve **cancelado** (no se reanuda). Un terminado retirado
    («Series que marcaron época») vuelve con su campeona y su recorrido.
  - Ajustes surgidos de esta prueba: los avisos de confirmación ya no se pierden al cambiar de estado; un
    programado muestra «Abre …» en vez de «Votación · cierra …»; la ayuda de portada distingue «sin
    participantes» de «participantes sin imagen de fondo».
  Estas acciones se hicieron sobre los datos de muestra y después **se volvió a sembrar** el recorrido.

- **Placa, «Ganadores» y mensajes (15/12, sin modificar datos):**
  - Placas de las dos finales por penales (empatada 6 a 6 y sin votos) en ancho de teléfono y de escritorio:
    «La ganadora es…», título, mundial, marcador «Penales», «⚽ ¡Por penales!» con la explicación, copa con el
    símbolo oficial, luces y confeti sin tapar el texto. Ninguna pantalla dice «campeona».
  - «Ganadores» en tema claro y oscuro. Contraste medido sobre la tarjeta: textos 4,8:1 a 16,8:1 en claro y
    6:1 a 16,2:1 en oscuro; los enlaces se oscurecieron en claro (de 4,1:1 a #C4173F) para pasar 4,5:1.
  - Enlace `wa.me` generado y leído (sin abrir WhatsApp) para: mundial en octavos, en semifinales y en la
    final, cruce de octavos y las dos finales por penales. La **ganadora por votos** no tiene ejemplo visible
    en los datos de muestra (la única es la del mundial retirado): queda cubierta por el test.
  - «Reducir movimiento»: comprobada la regla en la hoja de estilos, no emulada.

**No probado:** teléfono real, Android y App Links, WhatsApp abriéndose de verdad, VoiceOver y TalkBack.

## 4. Versión navegable con datos de prueba

Se arma en la instancia **aislada**: nunca la base local de `streamingcentral` ni `yump-pruebas`.

```
node scripts/mundialito/instancia.mjs preparar
YUMP_PROYECTO_LOCAL=yump-mundialito node --env-file=.env.mundialito-local scripts/mundialito/recorrido-local.mjs preparar
```

- **App.** Configuración `mundialito-app` del `launch.json` de la carpeta superior, en `http://localhost:3195`.
  - Usa `.env.sala-local` (TMDB) y `.env.mundialito-local`.
- **Mundiales.**
  - Noches de terror: octavos.
  - Copa del cine argentino: cuartos. En octavos, un cruce **empatado** y otro **sin votos**, los dos por
    penales.
  - Comedias de los 90: **CANCELADO en cuartos** con un motivo de ejemplo, con un cruce de octavos **sin
    votos**.
  - Viaje al futuro: semifinales, con un empate en octavos y un cruce sin votos en cuartos.
  - La gran animada: final abierta, con una semifinal **empatada**.
  - Series que marcaron época: terminado, final ganada por votos, **RETIRADO de la vista pública**
    (para probar «Volver a mostrar»).
  - Mafia y policiales: terminado, con la final **empatada** → campeona por penales.
  - El living de las sitcoms: terminado, con la final **sin votos** → campeona por penales.
  - Para el panel: «Duelo de clásicos» (programado en 2 días: se desprograma para editarlo) y **«Maratón de sagas»,
    el borrador de ejemplo**: 9 de 16 participantes, sin descripción ni fecha, para recorrer la carga
    completa.
- **Títulos y votos.** Los títulos y pósters son reales (los de la muestra); los votos son de cuentas
  ficticias locales.
- **Cuentas.** Un admin con 2FA y una persona «revisora» con votos hechos. Con
  `MUNDIALITO_CLAVE_VERIFICACION`, además una cuenta de verificación que vota del mismo lado que la
  revisora en los cruces empatados (se descuenta un voto ficticio: el empate se mantiene). Las credenciales están en
  `.recorrido-mundialito.local.json`, ignorado por Git.
- **Comandos.**
  - **Acceso para el dueño:** `… recorrido-local.mjs acceso` imprime en SU terminal las direcciones, el
    correo y la contraseña de la administradora local y de la revisora, y el código 2FA vigente. Son
    cuentas descartables de la instancia aislada, no cuentas reales.
  - Código del admin: `… recorrido-local.mjs codigo`.
  - Para limpiar: `… recorrido-local.mjs terminar`.
  - Para apagar la instancia: `node scripts/mundialito/instancia.mjs detener`.
- **Errores 403 esperables.** En esa instancia, «Mi lista», votos e historial dan 403, porque `supabase
  start` no trae esos permisos. Son ajenos a Mundialito.

## 5. Publicación (cada paso requiere autorización del dueño)

Nada de esto se hizo: al 15/12/2026 no hay merge, deploy, migración remota, APK ni AAB.

### 5.1 Web: orden y procedimiento

**Orden decidido por el dueño (17/12/2026): primero la base, después el código.** Así ninguna pantalla
publicada consulta una base sin preparar. **Pasos 1 y 2 hechos el 17/12/2026** (§5.4); 3 y 4 pendientes.

1. **Migración `supabase/migrations/034_mundialito.sql`** en Producción, con el código actual de `main`
   todavía publicado, desde el SQL Editor de Supabase como las anteriores. Es **aditiva**: crea
   `mundialito_config` (una fila, `activo = false`: **Mundialito queda apagado**), `mundiales`,
   `mundial_titulos`, `mundial_cruces` y `mundial_votos` con RLS, las funciones `mundialito_*` y
   reemplaza `juegos_estado()` con la misma forma de 032 más la clave `mundialito`. **No inserta mundiales
   ni votos.** El código publicado no cambia de comportamiento: no llama a ninguna función nueva e ignora
   la clave nueva de `juegos_estado()`. Verificación (sólo lectura):
   ```sql
   select activo from public.mundialito_config;               -- false
   select count(*) from public.mundiales;                      -- 0
   select juegos_estado() ? 'mundialito';                      -- true
   select juegos_estado() -> 'yump_play';                      -- el mismo valor que antes de aplicar
   ```
   Y en `app.yump.ar`, la portada de Yump Play y la trivia siguen igual.
2. **Integrar el PR** en `main` (el dueño) y **comprobar el deploy**: Vercel en `success` para el commit
   de `main`; con el interruptor apagado, la portada de Yump Play **no** lista Mundialito y
   `/jugar/mundialito` dice «Mundialito Yump no está disponible en este momento»; `/admin/mundialito`
   abre con un admin con 2FA.
3. **Primer mundial real**, cargado por el dueño en `/admin/mundialito` (admin con 2FA): cinco pasos,
   «Programar» con fecha futura. Con el interruptor apagado sólo lo ven los admins con 2FA
   (`juegos_estado().mundialito` es `activo or is_admin_mfa()`), lo que permite revisarlo en Producción.
4. **Encender** (sin deploy ni AAB):
   ```sql
   update public.mundialito_config set activo = true, actualizado_en = now();
   ```
   Para que aparezca en `/jugar`, el área Yump Play también tiene que estar encendida (confirmarlo en
   `ESTADO.md` antes de publicar). **Apagar** es la misma sentencia con `false`: la portada de Yump Play
   deja de listarlo, `/jugar/mundialito` dice «Mundialito Yump no está disponible en este momento» y las
   funciones públicas no muestran ni aceptan votos (los admins con 2FA siguen viéndolo). No borra nada.
5. **Reversión completa** (sólo si hiciera falta y con autorización): primero apagar; después
   `supabase/migrations/034_mundialito_down.sql`, que **borra tablas, votos y funciones** y devuelve
   `juegos_estado()` a la forma de 032. Con votos reales es destructivo: preferir apagar el interruptor.

### 5.2 Datos de prueba: no viajan a Producción

- Los mundiales ficticios, sus votos y las cuentas de prueba viven **sólo** en la instancia aislada
  `yump-mundialito` (Docker local). No están en ninguna migración ni en el repositorio: los crean
  `scripts/mundialito/recorrido-local.mjs` y `pruebas-local.mjs`, que escriben con `docker exec` en el
  contenedor local y se niegan a correr si la URL de Supabase no es `127.0.0.1`/`localhost` (`urlLocal`) o
  si la base no es la de Mundialito.
- `.env.mundialito-local`, `.supabase-mundialito/` y `.recorrido-mundialito.local.json` están en
  `.gitignore`. La batería se limpia sola (§3) y `recorrido-local.mjs terminar` borra el recorrido.

### 5.3 Android: el próximo AAB (Mundialito + PR #47)

- **Mundialito necesita un AAB nuevo**: el bundle de 1.4.0 no trae `/jugar/mundialito` (sí lo sirve la
  web). Por la convención de versiones es MINOR (funcionalidad visible): `versionName` 1.5.0 y
  `versionCode` mayor al último subido (lo confirma el dueño en Play Console).
- **Depende del PR #47** (`fix/areas-seguras-android`, «la flecha de volver respeta el área segura
  superior»). Las pantallas de Mundialito usan la misma barra `NavYump` (`.jt-nav-cont`) que corrige
  #47: sin él, en Android la flecha de «Volver» de Mundialito quedaría debajo de la barra de estado,
  igual que en la trivia. Las pestañas fijas del cuadro (`.mu-cuadro-tabs`) ya usan `top:var(--safe-t)`,
  el mismo criterio de #47.
- **Conflictos con #47** (simulados con `git merge-tree` sobre esta rama, ver el PR): sólo
  `docs/ESTADO.md` (la línea «Actualizado el …» y bloques en la misma zona). `app/globals.css` se integra
  sin conflicto (#47 toca `.jt-subnav` y `.jt-nav-cont`; Mundialito agrega su bloque aparte) y el test de
  #47 (`lib/juegos/navegacion.test.ts`) no cambia con Mundialito. Después de integrar los dos, correr
  `npm test`: el test de #47 recorre su lista de pantallas; conviene sumar las de Mundialito.
- **REQUISITO del dueño (17/12/2026) — enlaces de Mundialito:** un enlace compartido
  (`https://app.yump.ar/jugar/mundialito/mundial/?id=…` o `…/cruce/?m=…&c=…`) tiene que **abrir la app
  instalada en ese mundial o cruce**, y **la web** si la app no está instalada. Hoy no ocurre:
  `/jugar/mundialito` no está en los App Links del manifest Android (`AndroidManifest.xml`, que hoy cubre
  `/sala/`, `/titulo/movie|tv/` y `/torneo/`) ni en `lib/enlaces-app.ts`, así que siempre abre la web.
  A implementar para ese AAB:
  - `intent-filter` con `autoVerify` para el `pathPrefix` `/jugar/mundialito/` (los mensajes usan
    `/mundial/?id=` y `/cruce/?m=&c=`, con barra final antes del `?`).
  - Traducción en `lib/enlaces-app.ts` a la ruta interna del contenedor **conservando los parámetros**
    (`id`, o `m` y `c`), validados como UUID (`esId`) y por lista blanca, como `/torneo/<token>`; con la
    app cerrada y en segundo plano.
  - `assetlinks.json` de `app.yump.ar` ya declara la app: comprobar que cubre la ruta nueva (los App Links
    verifican el dominio, no la ruta).
  - Prueba en teléfono real: app instalada (cerrada y abierta) → abre el mundial o el cruce exacto; sin la
    app → la web. Un enlace con `id` inválido abre la portada de Mundialito, no un error.
- **El próximo AAB reúne:** Mundialito, la corrección de áreas seguras del PR #47 y los enlaces de
  Mundialito que abren la app (requisito de arriba). El PR #47 todavía **no** se integró.
- **Pendiente para cuando se arme el paquete:** probar en un teléfono Android real (áreas seguras,
  compartir por WhatsApp, votar con sesión, enlaces a la app y a la web). Nada de eso está probado.


### 5.4 Publicación web hecha (17/12/2026)

Autorizada por el dueño. Herramienta: Supabase CLI 2.111 enlazada al proyecto de Producción
(`supabase db query --linked`, como 033). Nada de esto viaja en Git salvo este registro.

| Paso | Hora (UTC) | Resultado |
|---|---|---|
| Estado previo | 23:03 | Sin objetos `mundial*`; `juegos_estado()` = forma de 032 (`yump_play`, `acceso`, `presentacion` en `true`) |
| Respaldo | 23:05–23:09 | `respaldos-produccion/2026-12-17-antes-de-034/` fuera del repo: roles, esquema, datos, permisos exactos (1130 sentencias), conteos (100 tablas), `SHA256SUMS.txt`, `LEEME.txt`. No restaurado de prueba |
| Ensayo 034 | 23:10 | Transacción abortada por excepción: catálogo **idéntico** al de la base local (5 tablas RLS, 35 funciones con el mismo md5/`security definer`/EXECUTE, 4 triggers, 10 índices), interruptor `false`, 0 filas. Después: Producción sin cambios |
| Ensayo 034 + down | 23:11 | Abortado: 0 tablas y 0 funciones `mundialito*`; `juegos_estado()` igual a la previa salvo CRLF→LF; EXECUTE igual |
| **034 aplicada** | 23:12 | UNA transacción, archivo idéntico a la rama (sha256 `b08810903094…`), con el código anterior publicado. Catálogo igual al ensayo |
| Permisos efectivos | 23:13 | Como `anon`/`authenticated` (abortado): tablas → 42501; `juegos_estado` → `mundialito: false`; `mundialito_portada` → `activo: false`, listas vacías; `mundialito_ver` → `mundialito_inexistente`; `mundialito_votar` → 42501 (anon) / `mundialito_sin_sesion`; `mundialito_admin_lista` → 42501 / `mundialito_sin_permiso`; `mundialito_resolver` → 42501; `update mundialito_config` → 42501 |
| **Merge PR #48** | 23:14 | `main` = `a86b36b` (merge commit) |
| **Deploy** | ~23:16 | Vercel Production `success` para `a86b36b` |
| Producción sin sesión | 23:16 | `/jugar`: sólo Trivia. `/jugar/mundialito`: «no está disponible en este momento». Trivia (desafío del 17/12 + ranking) y Home OK |
| Panel (admin + 2FA del dueño, Chrome) | 23:17 | `/admin/mundialito`: «Interruptor público: apagado», 0 en todos los estados, «Crear borrador» disponible (no usado). `/jugar` muestra Mundialito sólo a ese admin. Consola sin errores |
| Estado final | 23:17 | `activo = false`, 0 mundiales, 0 votos |

**Límites:** el respaldo no se restauró de prueba; la verificación pública fue en navegador de
escritorio, no en un teléfono; no se probó crear un mundial en Producción (lo hace el dueño).
**Reversión:** apagar ya está; si hiciera falta quitarlo, revertir el merge en `main` y después
`034_mundialito_down.sql` (sin votos reales todavía no pierde datos).

## 6. Carga y administración de mundiales — APROBADO por el dueño (13/12/2026)

El dueño aprobó el 13/12 el recorrido de cinco pasos con las tres opciones de portada (mosaico por
defecto) y las reglas de administración de §6.2–§6.4. Implementado en local; nada en Producción.

### 6.1 Recorrido (cinco pasos, con barra fija Anterior / Guardar / Siguiente)

1. **Datos y portada.** Nombre (3-60) y temática (etiqueta corta, hasta 30) **obligatorios**; descripción
   breve (hasta 160) **opcional**; imagen de portada, con recursos que ya existen:
   - *Mosaico automático* (por defecto): los primeros cuatro pósters del cuadro, como hoy;
   - *Ilustración de Mundialito* (`public/juegos/mundialito/hero-mundialito-800.webp`);
   - *Imagen de fondo de un participante*: el backdrop de TMDB que trae la búsqueda del panel
     (`/api/admin-search` ahora devuelve `fondo`). Se guarda sólo el path (`mundiales.portada`,
     `mundial_titulos.fondo`) y la base rechaza cualquier otra cosa.
   Sin subir archivos ni generar imágenes.
2. **Participantes.** Búsqueda en TMDB con póster, título, año y «Película»/«Serie». Un título repetido
   no se puede agregar («Ya está»). Grilla de 16 fichas con «Reemplazar» (elige el nuevo en la búsqueda
   y queda en el mismo lugar del cuadro) y «Quitar».
3. **Octavos.** Los ocho cruces con póster y «vs». Dos modos: **«Mezclar al azar»** (repetible) y **a
   mano**: tocar un título y después otro los intercambia. Una ayuda explica que los cruces vecinos se
   enfrentan en cuartos.
4. **Vista previa.** La tarjeta de la portada y la cabecera con los octavos, armadas con los MISMOS
   componentes públicos y lo que hay en el editor (también lo no guardado), sin botones activos.
5. **Programar.** Fecha y hora con la etiqueta «hora de Argentina (UTC−3)» y la tabla de las cuatro rondas
   de 48 h y el cierre del mundial. **Revisión**: lista lo que falta (con «Ir a …») e impide programar
   un mundial incompleto, con la fecha pasada o con cambios sin guardar. El borrador se guarda en
   cualquier momento sin fecha.

### 6.2 Editar

- **Sólo el borrador se edita.** Un mundial programado se muestra de sólo lectura con «Desprogramar para
  editar»: vuelve a borrador sin fecha ni cruces, se revisa y se vuelve a programar. La base lo exige
  (`mundialito_editable` = borrador; el trigger rechaza cambios directos).
- **Desde el comienzo** los participantes, el cuadro y los votos los bloquean triggers de la base.
- La lista separa **Borradores, Programados, En curso, Terminados, Cancelados y Retirados**.

### 6.3 Cancelar y retirar de la vista pública

- **Cancelar** (programado o en curso): pide **motivo obligatorio** (3-200, público) y una confirmación
  («Entiendo que la cancelación es definitiva»). No se deshace.
  - *Antes del comienzo:* no hay votos; queda en «Cancelados» y nunca se publica.
  - *En curso:* se detienen los votos en el acto (con el candado de resolución, también los que estaban
    en vuelo); se conservan los votos y los cruces cerrados; el público ve «Cancelado» con el motivo en
    la portada («Mundiales finalizados»), el mundial, el cuadro, el cruce y «Mis votos», **sin campeona**.
    No aparece en «Ganadores».
  - *Terminado:* no se cancela; conserva su resultado.
- **Retirar de la vista pública** (terminado o cancelado): acción distinta y **reversible** («Volver a
  mostrar»). Lo saca de la portada, «Ganadores», «Mis votos» y el cuadro; el enlace directo dice «Este
  mundial no está disponible». Los registros se conservan. **Si está en curso, primero hay que
  cancelarlo.** Restaurar un cancelado no lo reanuda.
- Ninguna acción borra votos ni permite elegir un ganador.

### 6.4 Duplicar como borrador

Desde cualquier mundial: crea «Copia de …» con nombre, temática, descripción, portada, los 16
participantes y su orden (el cuadro). **No copia** fechas, votos, resultados, sorteos, motivo ni campeona.
