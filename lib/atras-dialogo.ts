// Atrás de Android con un diálogo abierto: lo cierra en vez de navegar o salir de la app.
// PURO y apto para el cliente. Un diálogo registra su cierre al abrirse y lo retira al
// cerrarse; `AtrasNativo` consulta primero acá. Se atiende el último registrado (pila).
type Cierre = () => void;
const pila: Cierre[] = [];

export function registrarCierreConAtras(cerrar: Cierre): () => void {
  pila.push(cerrar);
  return () => {
    const i = pila.lastIndexOf(cerrar);
    if (i >= 0) pila.splice(i, 1);
  };
}

/** true si había un diálogo y se cerró: el Atrás ya quedó atendido. */
export function atenderAtrasEnDialogo(): boolean {
  const cerrar = pila.pop();
  if (!cerrar) return false;
  cerrar();
  return true;
}
