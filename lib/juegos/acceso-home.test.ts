import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bannerVisible } from "./acceso-home.ts";

test("el banner sigue el acceso de quien consulta; sin `acceso` (antes de la 029), el interruptor público", () => {
  assert.equal(bannerVisible({ yump_play: false, acceso: true }), true, "cuenta de la prueba con el Home público apagado");
  assert.equal(bannerVisible({ yump_play: false, acceso: false }), false, "cualquier otra cuenta o sin sesión");
  assert.equal(bannerVisible({ yump_play: true, acceso: true }), true, "abierto al público");
  assert.equal(bannerVisible({ yump_play: true }), true);
  assert.equal(bannerVisible({ yump_play: false }), false);
  assert.equal(bannerVisible(null), false, "mientras consulta o si falla, nada");
});

test("la 029 devuelve el interruptor público y el acceso por cuenta, y la consulta sigue abierta", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/029_yump_play_acceso_home.sql", import.meta.url), "utf8");
  assert.match(sql, /jsonb_build_object\('yump_play', juegos_area_publica\(\), 'acceso', juegos_area_activa\(\)\)/);
  assert.match(sql, /grant execute on function juegos_estado\(\) to anon, authenticated;/);
  const comp = readFileSync(new URL("../../components/juegos/YumpPlayBanner.tsx", import.meta.url), "utf8");
  const estado = readFileSync(new URL("../../components/juegos/estado-juegos.ts", import.meta.url), "utf8");
  assert.ok(comp.includes("bannerVisible(useEstadoJuegos(ready, uid))") && estado.includes("[ready, uid]"), "el banner usa el acceso y se recalcula al cambiar la cuenta");
});
