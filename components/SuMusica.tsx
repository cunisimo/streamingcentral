"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase";
import { hrefPersona } from "@/lib/rutas";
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
  return (
    <li className="musica-alb">
      <div className="musica-tipo">{a.etiqueta}{temporada && <> · {temporada}</>}</div>
      <h3 className="musica-titulo">
        {a.titulo}
        {a.edicion && <span className="musica-ed"> · {a.edicion}</span>}
      </h3>
      {(a.artistas.length > 0 || a.anio != null) && (
        <p className="musica-meta">
          {a.artistas.map((ar, i) => (
            <Fragment key={`${i}:${ar.nombre}`}>
              {i > 0 && ", "}
              {/* Sólo con un id TMDB: la ficha de persona (web o Android, el
                  helper decide la ruta) muestra su sección «Música». */}
              {ar.tmdbId != null ? <Link className="musica-artista" href={hrefPersona(ar.tmdbId)}>{ar.nombre}</Link> : ar.nombre}
            </Fragment>
          ))}
          {a.artistas.length > 0 && a.anio != null && " · "}
          {a.anio != null && a.anio}
        </p>
      )}
      {a.canciones.length > 0 && (
        <>
          <p className="musica-dest-h">Destacadas</p>
          {/* No es el orden de pistas del disco: lista sin numerar. */}
          <ul className="musica-dest">
            {a.canciones.map((c) => (
              <li key={c.clave} className="musica-cancion">
                <span className="musica-cancion-t">{c.titulo}</span>
                {(c.spotifyUrl || c.youtubeMusicUrl) && (
                  <span className="musica-pistas">
                    {c.spotifyUrl && <Enlace href={c.spotifyUrl} plataforma="Spotify" nombre={c.titulo} pista />}
                    {c.youtubeMusicUrl && <Enlace href={c.youtubeMusicUrl} plataforma="YouTube Music" nombre={c.titulo} pista />}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {/* Con canciones arriba, el rótulo evita confundir los botones del álbum con
          los de la última canción. */}
      {(a.spotifyUrl || a.youtubeMusicUrl) && a.canciones.length > 0 && <p className="musica-dest-h">Álbum completo</p>}
      {(a.spotifyUrl || a.youtubeMusicUrl) && (
        <div className="musica-links">
          {a.spotifyUrl && <Enlace href={a.spotifyUrl} plataforma="Spotify" nombre={a.titulo} />}
          {a.youtubeMusicUrl && <Enlace href={a.youtubeMusicUrl} plataforma="YouTube Music" nombre={a.titulo} />}
        </div>
      )}
    </li>
  );
}

// Un solo <a> para álbumes y canciones: la URL llega SIEMPRE de los constructores
// de lib/su-musica.ts (host fijo), y siempre abre fuera de Yump sin opener.
function Enlace({ href, plataforma, nombre, pista = false }: { href: string; plataforma: string; nombre: string; pista?: boolean }) {
  const etiqueta = pista
    ? `Escuchar «${nombre}» en ${plataforma} (se abre fuera de Yump)`
    : `Abrir el álbum «${nombre}» en ${plataforma} (se abre fuera de Yump)`;
  return (
    <a className={pista ? "musica-pista" : "musica-link"} href={href} target="_blank" rel="noopener noreferrer" aria-label={etiqueta}>
      <span>{plataforma}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
    </a>
  );
}
