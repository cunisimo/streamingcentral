"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import type { MediaType } from "@/lib/types";
import { normalizarAlbumes, parametrosRpc, subtituloMusica, textoTemporada, type AlbumMusica } from "@/lib/su-musica";
import { entornoNavegador, iniciarCarga } from "@/lib/su-musica-carga";
import { Acordeon } from "./ResenasSeccion";

// «Su música»: álbumes editoriales del título, después de las reseñas y antes de
// «También te puede interesar». Diseño y contrato en docs/SU-MUSICA.md.
//
// - Es un ACORDEÓN, el mismo de Reseñas (`Acordeon`), cerrado al entrar y sin
//   ventana con scroll propio. Al abrir muestra todos los álbumes (máx. 8, el
//   tope de la RPC): no hay «Ver N más».
// - Lee SÓLO la RPC pública `musica_de_titulo`, directo a Supabase como
//   `ScScore`: no pasa por `/api/title`, ni por Redis, ni por ninguna API de
//   música. UNA consulta, cuando el ancla se acerca (una pantalla de margen):
//   así se sabe si hay música ANTES de mostrar el acordeón, y abrirlo no consulta.
// - Sin álbumes, mientras carga o con error: NO se dibuja nada (ni acordeón vacío,
//   ni espacio reservado, ni mensaje). Sólo queda el ancla de 0 px.
// - Los enlaces salen de identificadores validados (`lib/su-musica.ts`), con
//   host fijo, y se abren con `target="_blank"`: en la web, otra pestaña; en el
//   contenedor Android, el mismo mecanismo que los enlaces legales y de
//   suscripción (docs/CAPACITOR.md §4.e).

async function consultarMusica(params: { p_tmdb_id: number; p_tipo: MediaType }): Promise<AlbumMusica[]> {
  const { data, error } = await supabaseBrowser().rpc("musica_de_titulo", params);
  if (error) return [];
  return normalizarAlbumes(data, params.p_tipo);
}

export default function SuMusica({ tipo, id }: { tipo: MediaType; id: number }) {
  const clave = `${tipo}:${id}`;
  const ancla = useRef<HTMLDivElement>(null);
  // El resultado viaja con la clave del título que lo pidió: si la instancia
  // cambia de título, lo anterior deja de verse aunque llegue tarde.
  const [estado, setEstado] = useState<{ clave: string; albumes: AlbumMusica[] } | null>(null);

  useEffect(() => {
    const params = parametrosRpc(tipo, id);
    const el = ancla.current;
    if (!params || !el) return;
    const carga = iniciarCarga(el, () => consultarMusica(params), (albumes) => setEstado({ clave, albumes }), entornoNavegador());
    return () => carga.soltar();
  }, [clave, tipo, id]);

  const albumes = estado?.clave === clave ? estado.albumes : [];

  return (
    <>
      <div ref={ancla} className="musica-ancla" aria-hidden="true" />
      {albumes.length > 0 && (
        <Acordeon titulo="SU MÚSICA" subtitulo={subtituloMusica(tipo)} etiqueta="Su música" ventana={false}>
          <ul className="musica-lista">
            {albumes.map((a) => <Album key={a.clave} a={a} />)}
          </ul>
        </Acordeon>
      )}
    </>
  );
}

function Album({ a }: { a: AlbumMusica }) {
  const temporada = textoTemporada(a.temporada);
  const meta = [a.artistas.join(", "), a.anio != null ? String(a.anio) : null].filter(Boolean).join(" · ");
  return (
    <li className="musica-alb">
      <div className="musica-tipo">{a.etiqueta}{temporada && <> · {temporada}</>}</div>
      <h3 className="musica-titulo">
        {a.titulo}
        {a.edicion && <span className="musica-ed"> · {a.edicion}</span>}
      </h3>
      {meta && <p className="musica-meta">{meta}</p>}
      {a.destacadas.length > 0 && (
        <>
          <p className="musica-dest-h">Destacadas</p>
          {/* No es el orden de pistas del disco: lista sin numerar. */}
          <ul className="musica-dest">
            {a.destacadas.map((c, i) => <li key={`${i}:${c}`}>{c}</li>)}
          </ul>
        </>
      )}
      {(a.spotifyUrl || a.youtubeMusicUrl) && (
        <div className="musica-links">
          {a.spotifyUrl && <Enlace href={a.spotifyUrl} plataforma="Spotify" album={a.titulo} />}
          {a.youtubeMusicUrl && <Enlace href={a.youtubeMusicUrl} plataforma="YouTube Music" album={a.titulo} />}
        </div>
      )}
    </li>
  );
}

function Enlace({ href, plataforma, album }: { href: string; plataforma: string; album: string }) {
  return (
    <a className="musica-link" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Abrir «${album}» en ${plataforma} (se abre fuera de Yump)`}>
      <span>{plataforma}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
    </a>
  );
}
