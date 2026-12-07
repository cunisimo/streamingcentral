// Guards TEXTUALES sobre supabase/migrations/023_musica.sql («Su música»).
//
// No ejecutan SQL: fijan propiedades que, si se pierden en una edición, abren la
// base o rompen el contrato. La batería que SÍ ejecuta contra Postgres, con roles
// y MFA reales, es scripts/su-musica/probar-local.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const leer = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8").replace(/\r\n/g, "\n");
// Sin comentarios: una advertencia en prosa no tiene que satisfacer ni romper un guard.
const sql = leer("supabase/migrations/023_musica.sql").split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
const rpc = /create or replace function public\.musica_de_titulo[\s\S]*?\n\$\$;/.exec(sql)?.[0] ?? "";

test("la migración no carga datos ni agrega infraestructura", () => {
  assert.doesNotMatch(sql, /insert\s+into/i, "los álbumes se cargan en otro checkpoint");
  assert.doesNotMatch(sql, /cron\.|net\.http|pg_net/i);
});

test("anon no recibe nada salvo la RPC", () => {
  const grants = [...sql.matchAll(/grant\s+[^;]*?\bto\s+[^;]*;/gi)].map((m) => m[0]);
  const aAnon = grants.filter((g) => /\banon\b/.test(g));
  assert.deepEqual(aAnon, ["grant execute on function public.musica_de_titulo(integer, text) to anon, authenticated;"]);
});

test("las dos tablas parten de cero, con RLS y sin FORCE", () => {
  for (const t of ["musica_albumes", "musica_titulos"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${t} from public, anon, authenticated`));
    assert.match(sql, new RegExp(`create policy "[^"]+" on public\\.${t}\\s+for all to authenticated\\s+using \\(public\\.is_admin_mfa\\(\\)\\) with check \\(public\\.is_admin_mfa\\(\\)\\)`));
    assert.doesNotMatch(sql, new RegExp(`alter table public\\.${t} force row level security`));
  }
  assert.equal([...sql.matchAll(/create policy/g)].length, 2, "una policy nueva necesita revisión");
});

test("la RPC es definer con search_path vacío, estable, estricta y sin SQL dinámico", () => {
  assert.ok(rpc, "no se encontró la RPC");
  for (const clausula of [/\bsecurity definer\b/, /\bstable\b/, /\bstrict\b/, /set search_path = ''/, /limit 8;/]) {
    assert.match(rpc, clausula);
  }
  assert.doesNotMatch(rpc, /\bexecute\b|\binsert\b|\bupdate\b|\bdelete\b/i);
  assert.match(rpc, /from public\.musica_titulos t/);
  assert.match(rpc, /join public\.musica_albumes a/);
  assert.match(rpc, /t\.publicado/);
  assert.match(rpc, /a\.estado = 'verificado'/);
});

test("la RPC no devuelve campos internos", () => {
  const cuerpo = /as \$\$([\s\S]*?)\$\$/.exec(rpc)?.[1] ?? "";
  const seleccion = /select([\s\S]*?)from public\.musica_titulos/.exec(cuerpo)?.[1] ?? "";
  for (const interno of ["fuentes", "notas", "estado", "primera_revision_en", "segunda_revision_en", "verificado_en", "mb_release_group", "creado_en", "\\.id\\b", "\\*"]) {
    assert.doesNotMatch(seleccion, new RegExp(interno), `la RPC expone ${interno}`);
  }
  const salida = /returns table \(([\s\S]*?)\)\nlanguage/.exec(rpc)?.[1] ?? "";
  assert.deepEqual(
    salida.split(",").map((c) => c.trim().split(/\s+/)[0]),
    ["titulo", "edicion", "clase", "relacion", "artistas", "anio", "destacadas", "spotify_album_id", "youtube_music_id", "temporada"],
  );
});

test("toda función nueva revoca el EXECUTE que Postgres da a PUBLIC", () => {
  const funciones = [...sql.matchAll(/create or replace function public\.(\w+)\(([^)]*)\)/g)];
  assert.equal(funciones.length, 3);
  for (const [, nombre] of funciones) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${nombre}\\([^)]*\\) from public, anon, authenticated`), nombre);
  }
});

test("el identificador de YouTube Music no admite URL ni parámetros, sin exigir un prefijo", () => {
  const m = /youtube_music_id ~ '([^']+)'/.exec(sql);
  assert.ok(m, "falta la validación");
  const re = new RegExp(m[1]);
  for (const bueno of ["OLAK5uy_nRPEHguh4jfQ7EDMCmZdS_lw9fqRSTT80", "PL4BDLy6aKxBAxpXqaCQSImgxZCddRMuf1", "RDCLAK5uy_kOsYSBxoUGcH9CVrdvMrd037xXn9e9PKc", "MPREb_7hJCzLXtQWR"]) {
    assert.ok(re.test(bueno), bueno);
  }
  for (const malo of ["https://evil.example/x", "evil.example/playlist", "PLabc123456&list=otro", "PLabc123456?x=1", "PLabc123456#f", "PLabc 123456", "PLabc/123456", "PLabc%20123456", "PLabc.123456", "-PLabc12345", "corto"]) {
    assert.ok(!re.test(malo), malo);
  }
});

test("verificado exige dos fuentes y dos revisiones", () => {
  const c = /constraint musica_album_verificado check \(([\s\S]*?)\n  \)\n\);/.exec(sql)?.[1] ?? "";
  assert.match(c, /musica_cantidad_fuentes\(fuentes\) >= 2/);
  // Un CHECK que evalúa a NULL pasa: sin estos dos, se verificaba sin segunda
  // revisión. Lo encontró scripts/su-musica/probar-local.mjs.
  assert.match(c, /primera_revision_en is not null/);
  assert.match(c, /segunda_revision_en is not null/);
  assert.match(c, /segunda_revision_en > primera_revision_en/);
  assert.match(c, /spotify_album_id is null or spotify_verificado_en is not null/);
  assert.match(c, /youtube_music_id is null or youtube_verificado_en is not null/);
});

test("mb_release_group no es único: dos ediciones lo comparten", () => {
  assert.match(sql, /mb_release_group\s+uuid,/);
  assert.doesNotMatch(sql, /mb_release_group\s+uuid\s+unique/);
});

test("la reversión es inerte si se ejecuta entera", () => {
  const rev = leer("supabase/musica-reversion.sql");
  const activas = rev.split("\n").filter((l) => l.trim() && !l.startsWith("--"));
  assert.deepEqual(activas, [], "todo comando va comentado con `--| `");
  for (const b of ["CORTAR_LECTURA", "DESPUBLICAR", "RESTAURAR_LECTURA", "RESTAURAR_PUBLICADOS", "ELIMINAR"]) {
    assert.match(rev, new RegExp(`-- @bloque ${b}\\n`));
  }
  const cortar = /@bloque CORTAR_LECTURA\n([\s\S]*?)-- @fin/.exec(rev)?.[1] ?? "";
  const despublicar = /@bloque DESPUBLICAR\n([\s\S]*?)-- @fin/.exec(rev)?.[1] ?? "";
  assert.doesNotMatch(cortar + despublicar, /\bdrop\b|\bdelete\b|\btruncate\b/i, "cortar y despublicar no destruyen datos");
  assert.match(despublicar, /create table public\.musica_respaldo_publicados/, "sin respaldo no se sabe qué restaurar");
  // La barrera de ELIMINAR tiene que depender de los datos, no de una marca que
  // el mismo bloque se pone a sí mismo.
  const eliminar = /@bloque ELIMINAR\n([\s\S]*?)-- @fin/.exec(rev)?.[1] ?? "";
  assert.match(eliminar, /exists \(select 1 from public\.musica_albumes\)/);
  assert.match(eliminar, /exists \(select 1 from public\.musica_titulos\)/);
  assert.doesNotMatch(eliminar, /set_config/, "una confirmación que se fija el propio bloque no protege nada");
});

test("la verificación se niega a correr fuera de la base descartable y termina en ROLLBACK", () => {
  const v = leer("supabase/verificar-023.sql");
  assert.match(v, /yump\.prueba_descartable/);
  assert.match(v, /\nrollback;\s*$/);
  assert.doesNotMatch(v.replace(/--.*$/gm, ""), /\bcommit\b/i);
});

// 033 (07/12/2026, decisión del dueño): UNA revisión alcanza; el resto de 023 se conserva.
test("033: verificado exige una revisión y conserva fuentes y fechas de verificación", () => {
  const m = leer("supabase/migrations/033_musica_una_revision.sql").split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
  const c = /add constraint musica_album_verificado check \(([\s\S]*?)\n\) not valid;/.exec(m)?.[1] ?? "";
  assert.match(c, /musica_cantidad_fuentes\(fuentes\) >= 2/);
  assert.match(c, /primera_revision_en is not null/);
  assert.match(c, /segunda_revision_en is null or segunda_revision_en > primera_revision_en/);
  assert.doesNotMatch(c, /segunda_revision_en is not null/);
  assert.match(c, /spotify_verificado_en is not null or youtube_verificado_en is not null/);
  assert.match(c, /spotify_album_id is null or spotify_verificado_en is not null/);
  assert.match(c, /youtube_music_id is null or youtube_verificado_en is not null/);
  assert.match(m, /validate constraint musica_album_verificado/);
  // Sólo esa restricción: nada de RLS, grants, la RPC ni el trigger.
  assert.doesNotMatch(m, /policy|grant|revoke|musica_de_titulo|trigger|drop table|musica_titulos/i);
});
