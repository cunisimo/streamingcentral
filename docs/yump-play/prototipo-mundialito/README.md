# Mundialito Yump · muestra navegable

> **Antecedente.** El diseño se aprobó el 13/12/2026 y el juego real ya está implementado en local: ver
> [`../MUNDIALITO.md`](../MUNDIALITO.md). Esta muestra queda como referencia visual; sus datos y reglas
> (voto editable, plazos, etc.) pueden no coincidir con las reglas aprobadas.

Prototipo visual con datos ficticios (10/12/2026). No es el juego: no hay backend, migraciones ni
cambios en la app. Los votos quedan sólo en el navegador donde se prueba.

## Abrir

```
node docs/yump-play/prototipo-mundialito/servir.mjs
```

→ <http://localhost:3190>. La barra de arriba es para revisar (no es parte del diseño): salta a cualquier
pantalla, cambia Celular/Escritorio, tema, votos con ejemplos o ninguno, parcial sí/no y barras de Android.
Con `--red` se puede abrir desde un teléfono en la misma red (`http://<IP de la PC>:3190`). Necesita
internet para los pósters (TMDB) y la tipografía.

## Dónde ver cada caso

| Caso | Dónde |
|---|---|
| Votos pendientes y hechos | Noches de terror (octavos), Copa del cine argentino (cuartos) |
| Ronda con todo votado | Viaje al futuro (semifinales) |
| Final por votar | La gran animada |
| Elegida eliminada | Copa del cine argentino → Octavos; Mis votos |
| Mundial terminado | Series que marcaron época, Mafia y policiales, Comedias de los 90, El living de las sitcoms |
| Mis votos vacío | Barra de revisión → Votos: Ninguno |
| Placa de la campeona | Cualquier mundial terminado; versión compacta en Ganadores |
| Compartir por WhatsApp | Botón «Compartir» en un mundial, en un cruce ya votado y en la campeona |
| Falla al abrir WhatsApp | Barra de revisión → «WhatsApp falla» |

## Supuestos (nada de esto está aprobado)

1. **Plazos:** todos los cruces de una ronda abren y cierran juntos. «Cierra en 2 días» es ilustrativo.
2. **Voto:** uno por cruce, se confirma y después no se puede cambiar.
3. **Resultado parcial:** se ve recién después de votar, marcado «Propuesta». Se puede apagar para comparar.
4. **Porcentajes sin cantidad de votos**, también en los cruces cerrados.
5. **Empates:** sin definir en la muestra. *Superado:* el juego aprobado resuelve empates y cruces sin
   votos por penales, con un único sorteo registrado (`../MUNDIALITO.md` §1).
6. **Cuenta:** no se representó si hace falta iniciar sesión para votar.
7. **Textos de estado:** «Avanzó», «Eliminada», «Campeona», «Abierta».
8. **Mundiales, temáticas, fechas y resultados** inventados. Títulos, años y pósters son reales, de TMDB.
9. **Arte provisional:** la tarjeta «Mundialito Yump», la copa y el Don Tito con boleta de «Mis votos»
   se armaron sobre recursos existentes y necesitan aprobación. La copa es distinta de Don Tito de Oro, que es de
   Trivia. La imagen de cada mundial se compone con cuatro de sus pósters: no requiere arte por mundial.
10. **Compartir (13/12):** «Compartir» abre WhatsApp directo con el mensaje armado (`wa.me/?text=`, sin
    destinatario), como «Invitar a alguien» de los torneos. En la muestra se simula la apertura y el enlace es un
    marcador («[enlace al cruce]»), no una dirección pública. Sólo si la apertura falla aparecen «Otra app»,
    «Copiar mensaje» y «Reintentar». Hay tres mensajes: invitar a votar un mundial, invitar a votar un cruce
    (después de votarlo) y compartir a la campeona. Sus textos y el emoji 🏆 son propuestas.
11. **Placa de la campeona (13/12):** póster como protagonista, fondo de cine armado con el mismo póster, copa
    del Mundialito, cinta «Campeona» y el resultado de la final. Reconoce al título, no a una persona.
12. **Fuera de la muestra:** Trivia, el resto de la barra inferior y el Inicio (sólo de referencia).

## Para cuando se construya

- `estilos.css` trae sólo lo nuevo (prefijo `mu-`); lo demás es el `app/globals.css` real.
- Copia la regla de áreas seguras del PR #47. Cuando ese PR se integre, el bloque sobra.
- La app Android se exporta estática: no puede enumerar mundiales en la ruta. Harán falta rutas fijas con
  el mundial en la consulta.
