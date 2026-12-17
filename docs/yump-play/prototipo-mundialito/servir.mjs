// Servidor de la muestra de «Mundialito Yump» (sin dependencias, sin backend).
// Uso: node docs/yump-play/prototipo-mundialito/servir.mjs  →  http://localhost:3190
// Sirve el CSS y las imágenes REALES del repo (app/globals.css y public/), sin copiarlos: lo que
// se ve es la línea de diseño vigente. Con «--red» también escucha en la red local (probar en un teléfono).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const REPO = join(AQUI, "..", "..", "..");
const PUERTO = Number(process.env.PORT) || 3190;
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };

function resolver(ruta) {
  if (ruta === "/globals.css") return [join(REPO, "app"), "globals.css"];
  if (/^\/(juegos|brand)\//.test(ruta)) return [join(REPO, "public"), ruta.slice(1)];
  return [AQUI, ruta === "/" ? "index.html" : ruta.slice(1)];
}

createServer(async (req, res) => {
  try {
    const [raiz, rel] = resolver(decodeURIComponent(new URL(req.url, "http://x").pathname));
    const archivo = normalize(join(raiz, rel));
    if (!archivo.startsWith(raiz + sep) || !TIPOS[extname(archivo)]) { res.writeHead(403).end(); return; }
    const cuerpo = await readFile(archivo);
    res.writeHead(200, { "Content-Type": TIPOS[extname(archivo)], "Cache-Control": "no-store" });
    res.end(cuerpo);
  } catch { res.writeHead(404).end("No encontrado"); }
}).listen(PUERTO, process.argv.includes("--red") ? "0.0.0.0" : "127.0.0.1", () => console.log(`Muestra en http://localhost:${PUERTO}`));
