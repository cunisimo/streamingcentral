# Ruleta: ampliación de 300 (2026-12-04)

Paquete preparado en local y **sin ejecutar**. Lo aplica el dueño a mano en el SQL Editor de Supabase (Producción).

- **Propuesta:** `data/ruleta-propuesta-ampliacion-2026-12-04-1704.json`. Se cargan los 300 `ids`; la reserva de 17 no se carga.
- **Referencia:** `data/produccion-foto-2026-12-03-post-sql.json` (2026-12-03T20:22:27Z), con 2901 títulos y 3000 disponibilidades AR.
- **Generador:** `generar.mjs`. No usa la red y aborta si algún archivo de salida ya existe.
- **Auditoría automática:** `auditoria.json`. Los hashes de cada archivo están en `MANIFIESTO.json`.
- **Registro de cambios de texto y contexto:** `correcciones-auditoria-2026-12-04.json` (las 15 correcciones de la auditoría) y `correcciones-decisiones-2026-12-04.json` (las decisiones del dueño).

## Orden

| Archivo | Qué hace | Escribe |
|---|---|---|
| `00-verificaciones-previas.sql` | Ocho consultas, cada una con su valor esperado | No |
| `01-parte-1-de-4-titulos.sql` | Inserta los 300 en `roulette_titles` (sólo columnas de datos) | Sí |
| `02-parte-2-de-4-disponibilidad.sql` | Inserta la disponibilidad de los 294 que no la tienen | Sí |
| `03-parte-3-de-4-textos.sql` | Escribe razón, advertencia y atención de los 300, sólo donde las tres están vacías | Sí |
| `04-parte-4-de-4-sagas.sql` | Escribe `collection_name` de 59, sólo donde está vacío | Sí |
| `99-verificaciones-posteriores.sql` | Diez consultas, cada una con su valor esperado | No |
| `90-reversion.sql` | Deshace la carga entera. Correr sólo si hace falta | Sí |

Cada parte de carga es una transacción (`begin` … `commit`). Antes y después de escribir, un bloque `do $$ … $$` comprueba conteos y huellas. Si una comprobación falla, el bloque lanza `raise exception` y la transacción se deshace entera. Una parte que falla no deja nada a medias.

## Protecciones

- Los títulos se insertan con `on conflict do nothing`.
- La disponibilidad se inserta con `on conflict do nothing`. Las 6 filas que ya existen (chips: 5255, 142308, 451500, 520172, 549053, 643882) no están en la parte 2 y se conservan tal cual. Sus proveedores coinciden con los locales.
- Los textos se escriben sólo si `razon`, `advertencia` y `atencion` están las tres en `null`. La parte 3 aborta si alguno de los 300 ya tiene texto, contexto o exclusión.
- La saga se escribe sólo si `collection_name` está en `null`.
- `requiere_contexto` no se escribe: ninguno de los 300 lo requiere y queda en `false`, que es su valor por defecto.
- `excluido_motivo` no se escribe.
- Las partes 1, 2 y 4 comprueban dentro de su transacción que la huella de los 2901 títulos previos no cambió. La parte 2 comprueba lo mismo con las 3000 disponibilidades previas.

## Valores esperados

|  | Antes | Después |
|---|---|---|
| `roulette_titles` | 2901 | 3201 |
| `title_availability` AR | 3000 | 3294 |
| Con razón / con advertencia | 2759 / 2282 | 3059 / 2582 |
| `requiere_contexto` / excluidos | 144 / 86 | 144 / 86 |
| Servibles chicos / corta / larga (total) | 258 / 276 / 1282 (1816) | 302 / 298 / 1516 (2116) |

Huellas md5:

| Huella | Valor |
|---|---|
| 3000 disponibilidades previas (antes = después) | `31e405dcc304d1bd74023698621c4b9d` |
| 2901 títulos previos (antes = después) | `ac256b1856135345c2ebac0c3a51e0fc` |
| Disponibilidad de los 300, antes (sólo las 6 que existen) | `df616dd04f5c62f4dacb68991f89f371` |
| Disponibilidad de los 300, después | `5d00b2029a47888af9a37eb28f801132` |
| Datos de los 300 | `f1ee85640ebd507c69c6741f3094e5c5` |
| Textos, contexto y saga de los 300 | `0f6513a123ac1ed6f54e91c4f8f547cd` |

La huella de los **textos** de los 2901 previos no sale de la foto, porque la foto sólo guarda si hay texto. Se anota en la previa 8 y la posterior 7 tiene que dar ese mismo valor.

## Qué no se probó

En el entorno local no hay Postgres. Ninguna sentencia se ejecutó contra una base, así que la sintaxis y las huellas no están probadas en Postgres. Las huellas se calcularon en JS con el mismo formato que las expresiones SQL. Después se recalcularon por separado a partir del texto de los `VALUES` del SQL y coinciden.

Si la diferencia de formato entre JS y Postgres existiera, la transacción abortaría sin escribir nada. En ese caso no forzar nada: avisar.
