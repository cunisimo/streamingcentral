// Guards TEXTUALES sobre supabase/migrations/024_musica_canciones.sql (CP2D) y la
// reversión. La batería que SÍ ejecuta contra Postgres (roles, MFA, RPC, reversión,
// compatibilidad con la 023) es scripts/su-musica/probar-024.mjs + verificar-024.sql.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";

const leer = (p: string) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const sinComentarios = (s: string) => s.split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
const SQL = sinComentarios(leer("supabase/migrations/024_musica_canciones.sql"));
const RPC = /create function public\.musica_de_titulo[\s\S]*?\n\$\$;/.exec(SQL)?.[0] ?? "";

test("la 023 aplicada en Producción NO cambió: mismo SQL (sin comentarios) que el del 7/11/2026", () => {
  const t = leer("supabase/migrations/023_musica.sql").split("\n").map((l) => l.replace(/--.*$/, "")).filter((l) => !/^\s*$/.test(l)).join("\n") + "\n";
  assert.equal(createHash("sha256").update(t).digest("hex"), "bac51cd3fcd7da8c41aaf500ef9b6ed1b87bcac30dc8caf99c3fc30bf1df00f7");
});

test("la 024 aplicada en Producción NO cambió: mismo SQL (sin comentarios) que el del 17/11/2026", () => {
  const t = leer("supabase/migrations/024_musica_canciones.sql").split("\n").map((l) => l.replace(/--.*$/, "")).filter((l) => !/^\s*$/.test(l)).join("\n") + "\n";
  assert.equal(createHash("sha256").update(t).digest("hex"), "b8a579b83337f3025b3ebe4a3d331228a7ebefd71fc283c78a0d2668b4a46472");
});

test("la 024 exige la 023 y se niega a correr dos veces", () => {
  assert.match(SQL, /024 requiere la 023/);
  assert.match(SQL, /024 ya está aplicada/);
});

test("anon no recibe nada salvo la RPC; la tabla nueva parte de cero con RLS y una sola policy MFA", () => {
  const grants = [...SQL.matchAll(/grant\s+[^;]*?\bto\s+[^;]*;/gi)].map((m) => m[0]);
  assert.deepEqual(grants.filter((g) => /\banon\b/.test(g)), ["grant execute on function public.musica_de_titulo(integer, text) to anon, authenticated;"]);
  assert.match(SQL, /alter table public\.musica_canciones enable row level security;/);
  assert.match(SQL, /revoke all on public\.musica_canciones from public, anon, authenticated;/);
  assert.match(SQL, /create policy "[^"]+" on public\.musica_canciones\s+for all to authenticated\s+using \(public\.is_admin_mfa\(\)\) with check \(public\.is_admin_mfa\(\)\);/);
  assert.doesNotMatch(SQL, /force row level security/);
  assert.equal([...SQL.matchAll(/create policy/g)].length, 1);
});

test("toda función nueva revoca el EXECUTE de PUBLIC; el validador sólo para authenticated", () => {
  for (const f of ["musica_artistas_tmdb_validos(text[], jsonb)", "musica_de_titulo(integer, text)"]) {
    assert.ok(SQL.includes(`revoke all on function public.${f} from public, anon, authenticated;`), f);
  }
  assert.ok(SQL.includes("grant execute on function public.musica_artistas_tmdb_validos(text[], jsonb) to authenticated;"));
});

test("la RPC nueva: definer, search_path vacío, estable, estricta, ≤ 8 filas, sin SQL dinámico", () => {
  assert.ok(RPC, "no se encontró la RPC");
  for (const c of [/\bsecurity definer\b/, /\bstable\b/, /\bstrict\b/, /set search_path = ''/, /limit 8;/, /t\.publicado/, /a\.estado = 'verificado'/]) assert.match(RPC, c);
  assert.doesNotMatch(RPC, /\bexecute\b|\binsert\b|\bupdate\b|\bdelete\b/i);
  const salida = /returns table \(([\s\S]*?)\)\nlanguage/.exec(RPC)?.[1] ?? "";
  assert.deepEqual(salida.split(",").map((c) => c.trim().split(/\s+/)[0]),
    ["titulo", "edicion", "clase", "relacion", "artistas", "artistas_tmdb", "anio", "spotify_album_id", "youtube_music_id", "temporada", "canciones"]);
});

test("la RPC sólo expone ids de canciones VERIFICADOS y nunca campos internos", () => {
  assert.match(RPC, /'spotify_track_id', case when c\.spotify_verificado_en is not null then c\.spotify_track_id end/);
  assert.match(RPC, /'youtube_video_id', case when c\.youtube_verificado_en is not null then c\.youtube_video_id end/);
  assert.match(RPC, /order by c\.posicion/);
  for (const interno of ["fuentes", "notas", "estado,", "revision_en", "verificado_en'", "mb_release_group", "creado_en", "a\\.id,", "\\*"]) {
    assert.doesNotMatch(RPC.replace(/a\.estado = 'verificado'/, ""), new RegExp(interno), interno);
  }
});

test("canciones: hasta 5 por álbum (posición 1–5 única), ids con formato fijo y fecha sólo con id", () => {
  assert.match(SQL, /posicion\s+smallint not null check \(posicion between 1 and 5\)/);
  assert.match(SQL, /unique \(album_id, posicion\)/);
  assert.match(SQL, /spotify_track_id ~ '\^\[0-9A-Za-z\]\{22\}\$'/);
  assert.match(SQL, /youtube_video_id ~ '\^\[A-Za-z0-9_-\]\{11\}\$'/);
  assert.match(SQL, /check \(spotify_verificado_en is null or spotify_track_id is not null\)/);
  assert.match(SQL, /check \(youtube_verificado_en is null or youtube_video_id is not null\)/);
});

test("artistas: mapa por NOMBRE validado (claves ⊆ artistas, enteros positivos), nunca NULL", () => {
  assert.match(SQL, /add column artistas_tmdb jsonb not null default '\{\}'::jsonb/);
  assert.match(SQL, /check \(public\.musica_artistas_tmdb_validos\(artistas, artistas_tmdb\)\)/);
  assert.match(SQL, /e\.key <> all \(coalesce\(p_artistas, '\{\}'::text\[\]\)\)/);
  assert.match(SQL, /select coalesce\(/, "el validador nunca devuelve NULL");
});

test("las destacadas existentes se migran antes de soltar la columna", () => {
  const migra = SQL.indexOf("insert into public.musica_canciones (album_id, posicion, titulo)");
  const suelta = SQL.indexOf("alter table public.musica_albumes drop column destacadas;");
  const recrea = SQL.indexOf("create function public.musica_de_titulo");
  assert.ok(migra > 0 && suelta > migra && recrea > suelta, `${migra} ${suelta} ${recrea}`);
});

test("reversión: inerte entera; REVERTIR_024_RPC no borra datos; ELIMINAR_024 exige revertir y tablas sin datos", () => {
  const rev = leer("supabase/musica-reversion.sql");
  assert.deepEqual(rev.split("\n").filter((l) => l.trim() && !l.startsWith("--")), [], "todo comando va comentado con `--| `");
  const bloque = (n: string) => new RegExp(`@bloque ${n}\\n([\\s\\S]*?)-- @fin`).exec(rev)?.[1] ?? "";
  const revertir = bloque("REVERTIR_024_RPC");
  assert.ok(revertir, "falta REVERTIR_024_RPC");
  assert.doesNotMatch(revertir, /drop table|drop column|\bdelete\b|\btruncate\b/i, "revertir no destruye datos");
  assert.match(revertir, /grant execute on function public\.musica_de_titulo\(integer, text\) to anon, authenticated;/);
  assert.match(revertir, /security definer set search_path = ''/);
  const eliminar = bloque("ELIMINAR_024");
  assert.match(eliminar, /Correr antes REVERTIR_024_RPC/);
  assert.match(eliminar, /exists \(select 1 from public\.musica_canciones\)/);
  assert.match(bloque("ELIMINAR"), /La 024 está aplicada/);
});

test("verificar-024 sólo corre en una base descartable y termina en ROLLBACK", () => {
  const v = leer("supabase/verificar-024.sql");
  assert.match(v, /yump\.prueba_descartable/);
  assert.match(v, /\nrollback;\s*$/);
  assert.doesNotMatch(v.replace(/--.*$/gm, ""), /\bcommit\b/i);
});
