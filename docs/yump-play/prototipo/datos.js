/* Datos FICTICIOS del prototipo. Ningún nombre corresponde a una cuenta real.
   Las preguntas son de muestra (no son el banco real) y las respuestas
   correctas están acá a la vista porque el prototipo no tiene servidor: en la
   implementación real la solución NUNCA viaja al cliente antes de responder. */
window.JT_DATOS = {
  hoy: { iso: "2026-11-21", largo: "Sábado 21 de noviembre", numero: 47 },
  mes: "Noviembre 2026",
  segundosPorPregunta: 20,

  // Juegos disponibles. La portada recorre esta lista: sumar un juego = sumar
  // una entrada, no rediseñar. Sólo se publican los que tienen `disponible`.
  juegos: [
    {
      id: "trivia", nombre: "Trivia diaria",
      arte: "img/hero-trivia-760.webp", arteSet: "img/hero-trivia-760.webp 760w, img/hero-trivia-1400.webp 1400w",
      bajada: "Cinco preguntas de cine y series. Una tanda por día, igual para todos.",
      disponible: true,
    },
    // { id: "mundial", nombre: "Mundial", disponible: false }  ← no se muestra
    // { id: "cuadrantes", nombre: "¿Quién es?", disponible: false } ← no se muestra
  ],

  preguntas: [
    {
      texto: "En «Volver al futuro», ¿a qué año viaja Marty McFly desde 1985?",
      opciones: ["1945", "1955", "1965", "1975"], correcta: 1,
      explicacion: "Marty llega al 5 de noviembre de 1955, el día en que Doc Brown imagina el condensador de flujo.",
      titulo: { nombre: "Volver al futuro", tipo: "movie", id: 105, anio: 1985 },
    },
    {
      texto: "¿Quién dirigió «Relatos salvajes» (2014)?",
      opciones: ["Juan José Campanella", "Lucrecia Martel", "Damián Szifron", "Pablo Trapero"], correcta: 2,
      explicacion: "La escribió y dirigió Damián Szifron; fue nominada al Oscar a mejor película extranjera.",
      titulo: { nombre: "Relatos salvajes", tipo: "movie", id: 265195, anio: 2014 },
    },
    {
      texto: "En «Interestelar», ¿cómo se llama el robot que acompaña a Cooper y bromea con su nivel de humor?",
      opciones: ["HAL", "TARS", "EVA", "Johnny 5"], correcta: 1,
      explicacion: "TARS tiene su «nivel de humor» configurable; Cooper se lo baja varias veces durante el viaje.",
      titulo: { nombre: "Interestelar", tipo: "movie", id: 157336, anio: 2014 },
    },
    {
      texto: "En «Breaking Bad», ¿qué materia enseñaba Walter White antes de su doble vida?",
      opciones: ["Física", "Biología", "Matemática", "Química"], correcta: 3,
      explicacion: "Era profesor de química en una secundaria de Albuquerque.",
      titulo: { nombre: "Breaking Bad", tipo: "tv", id: 1396, anio: 2008 },
    },
    {
      texto: "¿En qué año ganó «El secreto de sus ojos» el Oscar a mejor película extranjera?",
      opciones: ["2008", "2010", "2012", "2014"], correcta: 1,
      explicacion: "La ceremonia fue en marzo de 2010; es el segundo Oscar del cine argentino después de «La historia oficial».",
      titulo: { nombre: "El secreto de sus ojos", tipo: "movie", id: 25376, anio: 2009 },
    },
  ],

  yo: { nombre: "Facu (vos)", avatar: "img/avatar-popcorn.webp" },

  // Ranking del mes. Orden: aciertos desc, tiempo total asc. Tiempos en décimas.
  ranking: [
    { nombre: "Lola Cinéfila", avatar: "img/avatar-lola.webp", aciertos: 98, tiempo: 18342, partidas: 20 },
    { nombre: "Coco_TV", avatar: "img/avatar-coco.webp", aciertos: 96, tiempo: 17120, partidas: 20 },
    { nombre: "Marquesina", avatar: "img/avatar-claqueta.webp", aciertos: 96, tiempo: 19855, partidas: 20 },
    { nombre: "Astro Pochoclo", avatar: "img/avatar-astronauta.webp", aciertos: 93, tiempo: 16010, partidas: 19 },
    { nombre: "Gata Noir", avatar: "img/avatar-cat.webp", aciertos: 91, tiempo: 20877, partidas: 20 },
    { nombre: "Fini", avatar: "img/avatar-fini.webp", aciertos: 91, tiempo: 20877, partidas: 20 },
    { nombre: "Cohete", avatar: "img/avatar-rocket.webp", aciertos: 89, tiempo: 15433, partidas: 18 },
    { nombre: "Juan Palomo", avatar: "img/avatar-juanpalomo.webp", aciertos: 88, tiempo: 21900, partidas: 20 },
    { nombre: "Luna de Netflix", avatar: "img/avatar-moon.webp", aciertos: 86, tiempo: 19010, partidas: 19 },
    { nombre: "Pocho", avatar: "img/avatar-pocho.webp", aciertos: 84, tiempo: 22111, partidas: 20 },
  ],
  miPosicion: { pos: 123, aciertos: 71, tiempo: 21045, partidas: 18, totalParticipantes: 1284 },

  historicos: ["Octubre 2026", "Septiembre 2026"],

  vitrina: [
    { mes: "Octubre 2026", nombre: "Lola Cinéfila", avatar: "img/avatar-lola.webp", aciertos: 141, partidas: 31 },
    { mes: "Septiembre 2026", nombre: "Coco_TV", avatar: "img/avatar-coco.webp", aciertos: 137, partidas: 30, empate: "Marquesina" },
    { mes: "Agosto 2026", nombre: "Gata Noir", avatar: "img/avatar-cat.webp", aciertos: 139, partidas: 31 },
    { mes: "Julio 2026", nombre: "Astro Pochoclo", avatar: "img/avatar-astronauta.webp", aciertos: 132, partidas: 31 },
  ],

  iconosGrupo: ["🍿", "🎬", "🎞️", "🛋️", "📺", "🏆", "🎭", "🦖", "👽", "🧉"],
  grupos: [
    { id: "sillon", nombre: "Los del sillón", icono: "🛋️", miembros: 7, miPos: 2, admin: true, inscripcion: true,
      campeones: [{ mes: "Octubre 2026", nombre: "Coco_TV" }],
      tabla: [
        { nombre: "Coco_TV", avatar: "img/avatar-coco.webp", aciertos: 96, tiempo: 17120, partidas: 20 },
        { nombre: "Facu (vos)", avatar: "img/avatar-popcorn.webp", aciertos: 71, tiempo: 21045, partidas: 18, yo: true },
        { nombre: "Tía Marta", avatar: "img/avatar-crown.webp", aciertos: 71, tiempo: 24502, partidas: 19 },
        { nombre: "Pocho", avatar: "img/avatar-pocho.webp", aciertos: 66, tiempo: 22111, partidas: 16 },
        { nombre: "Monstruo", avatar: "img/avatar-monster.webp", aciertos: 40, tiempo: 9012, partidas: 9 },
        { nombre: "Fini", avatar: "img/avatar-fini.webp", aciertos: 22, tiempo: 4877, partidas: 5, nuevo: true },
        { nombre: "Juan Palomo", avatar: "img/avatar-juanpalomo.webp", aciertos: 0, tiempo: 0, partidas: 0 },
      ] },
    { id: "oficina", nombre: "Oficina 3B", icono: "🎬", miembros: 23, miPos: 9, admin: false, inscripcion: true,
      campeones: [{ mes: "Octubre 2026", nombre: "Marquesina" }, { mes: "Septiembre 2026", nombre: "Marquesina" }],
      tabla: [] },
  ],
  limites: { miembros: 50, creados: 3, pertenencia: 5 },

  archivo: [
    { n: 46, fecha: "Viernes 20/11", tema: "Clásicos de los 80", jugado: { aciertos: 4, tiempo: 612 } },
    { n: 45, fecha: "Jueves 19/11", tema: "Series argentinas", jugado: { aciertos: 3, tiempo: 801 } },
    { n: 44, fecha: "Miércoles 18/11", tema: "Animación", jugado: null },
    { n: 43, fecha: "Martes 17/11", tema: "Bandas sonoras", jugado: { aciertos: 5, tiempo: 540 } },
    { n: 42, fecha: "Lunes 16/11", tema: "Terror", jugado: null },
  ],

  // Calendario editorial ficticio de diciembre.
  editorial: {
    mes: "Diciembre 2026", primerDia: 1, // 1/12/2026 cae martes (0=lun, 1=mar)
    estados: {
      1: "lista", 2: "lista", 3: "lista", 4: "revision", 5: "revision", 6: "borrador",
      7: "falta", 8: "lista", 9: "borrador", 10: "falta", 11: "falta", 12: "falta",
      13: "falta", 14: "falta", 15: "falta", 16: "falta", 17: "falta", 18: "falta",
      19: "falta", 20: "falta", 21: "falta", 22: "falta", 23: "falta", 24: "lista",
      25: "lista", 26: "falta", 27: "falta", 28: "falta", 29: "falta", 30: "falta", 31: "revision",
    },
  },
};
