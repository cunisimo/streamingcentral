// Cargador de módulos para `sync-catalogo-local.mjs`: transpila con el compilador de
// TypeScript del proyecto los .ts de supabase/functions (escritos para Deno).
// Node 24 sabe quitar tipos, pero no elimina los imports que sólo traen tipos
// (`import { RawProviderInfo } …` sin `type`), y esos módulos fallan al enlazar.
// `transpileModule` sí los elimina. No toca ningún otro archivo.
import { readFile } from "node:fs/promises";
import ts from "typescript";

export async function load(url, context, siguiente) {
  if (url.startsWith("file:") && url.endsWith(".ts") && url.includes("/supabase/functions/")) {
    const fuente = await readFile(new URL(url), "utf8");
    const { outputText } = ts.transpileModule(fuente, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      fileName: url,
    });
    return { format: "module", source: outputText, shortCircuit: true };
  }
  return siguiente(url, context);
}
