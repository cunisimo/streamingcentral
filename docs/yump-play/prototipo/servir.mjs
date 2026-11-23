// Servidor estático mínimo para el prototipo (sin dependencias).
// Uso: node docs/yump-play/prototipo/servir.mjs  →  http://localhost:3150
// También se puede abrir index.html con doble clic: no necesita servidor.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = dirname(fileURLToPath(import.meta.url));
const PUERTO = Number(process.env.PORT) || 3150;
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml" };

createServer(async (req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const rel = normalize(ruta === "/" ? "/index.html" : ruta).replace(/^([/\\])+/, "");
  const archivo = join(RAIZ, rel);
  if (!archivo.startsWith(RAIZ)) { res.writeHead(403).end(); return; }
  try {
    const cuerpo = await readFile(archivo);
    res.writeHead(200, { "Content-Type": TIPOS[extname(archivo)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(cuerpo);
  } catch { res.writeHead(404).end("No encontrado"); }
}).listen(PUERTO, "127.0.0.1", () => console.log(`Prototipo en http://localhost:${PUERTO}`));
