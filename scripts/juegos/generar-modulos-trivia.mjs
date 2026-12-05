// «Trivia Yump» · imágenes de los accesos de la portada (05/12/2026). Se generan UNA vez desde
// las ilustraciones ya aprobadas de public/juegos/trivia (sin texto incrustado) y se guardan
// como webp transparentes de 260 px de alto (el módulo las muestra a ~120 px: 2x).
//   node scripts/juegos/generar-modulos-trivia.mjs
import sharp from "sharp";
const D = "public/juegos/trivia";
const ALTO = 260;
const chico = (f, h) => sharp(`${D}/${f}.webp`).resize({ height: h }).webp({ quality: 82 }).toBuffer();

for (const [origen, destino] of [["tito-telefono", "mod-torneos"], ["trofeo", "mod-premio"], ["tito-claqueta", "mod-archivo"]]) {
  await sharp(`${D}/${origen}.webp`).resize({ height: ALTO }).webp({ quality: 82, alphaQuality: 90 }).toFile(`${D}/${destino}.webp`);
}

// Vitrina de campeones: tres trofeos en fila (el del centro adelante), sin texto.
const lado = await sharp(await chico("trofeo", 190)).modulate({ brightness: 0.8 }).toBuffer();
const centro = await chico("trofeo", ALTO);
const mL = await sharp(lado).metadata(), mC = await sharp(centro).metadata();
const ancho = mC.width + mL.width * 2 - 40;
await sharp({ create: { width: ancho, height: ALTO, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([
    { input: lado, left: 0, top: ALTO - mL.height },
    { input: lado, left: ancho - mL.width, top: ALTO - mL.height },
    { input: centro, left: Math.round((ancho - mC.width) / 2), top: 0 },
  ]).webp({ quality: 82, alphaQuality: 90 }).toFile(`${D}/mod-vitrina.webp`);
console.log("ok");
