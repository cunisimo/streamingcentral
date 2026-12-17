// Regenera el arte PROVISORIO de la muestra (Chrome headless).
// Uso: node arte/generar.mjs <ruta a chrome.exe>   → deja PNG en arte/salida; se pasan a WebP a mano.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const aca = dirname(fileURLToPath(import.meta.url)); const salida = join(aca, "salida"); mkdirSync(salida, { recursive: true });
for (const [n, w, h] of [["hero", 1500, 500], ["ganadores", 360, 440], ["votos", 390, 440]])
  execFileSync(process.argv[2], ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--default-background-color=00000000", "--virtual-time-budget=6000", `--window-size=${w},${h}`, `--screenshot=${join(salida, n + ".png")}`, pathToFileURL(join(aca, n + ".html")).href], { stdio: "ignore" });
