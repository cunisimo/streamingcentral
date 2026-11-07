"use client";
import { useState } from "react";
import SuMusica from "@/components/SuMusica";
import type { MediaType } from "@/lib/types";

// Casos de scripts/su-musica/fixtures-cp2.sql. TODO es ficticio: los títulos de
// los álbumes dicen «(prueba)» y los identificadores que abren algo apuntan a
// álbumes reales de OTRAS películas, elegidos sólo para comprobar que el enlace
// abre la plataforma correcta. No son datos editoriales ni están verificados
// para estos títulos.
const CASOS: { tipo: MediaType; id: number; nombre: string }[] = [
  { tipo: "movie", id: 900001, nombre: "0 álbumes" },
  { tipo: "movie", id: 157336, nombre: "1 álbum (Interestelar, referencia visual)" },
  { tipo: "movie", id: 900002, nombre: "2 álbumes" },
  { tipo: "movie", id: 900003, nombre: "4 álbumes («Ver 2 más»)" },
  { tipo: "tv", id: 900004, nombre: "Serie con temporadas" },
  { tipo: "movie", id: 900005, nombre: "Id de YouTube no admitido (PL…)" },
];

export default function RevisionMusica({ lejos }: { lejos: boolean }) {
  const [i, setI] = useState(1);
  const c = CASOS[i];
  return (
    <>
      <p className="cm-msg info">
        Revisión local de «Su música» (CP2). No es una pantalla de producto: datos FICTICIOS de una base local
        descartable. Cambiar de caso NO remonta el componente, para probar que no quedan datos del anterior.
      </p>
      <div className="gtags" role="group" aria-label="Casos">
        {CASOS.map((x, j) => (
          <button key={`${x.tipo}:${x.id}`} type="button" className="gt" aria-pressed={j === i} onClick={() => setI(j)}
            style={j === i ? { borderColor: "var(--accent)", color: "var(--text)" } : undefined}>
            {x.nombre}
          </button>
        ))}
      </div>
      <div className="dttl" style={{ marginTop: 18 }}>{c.nombre}</div>
      <p className="dcast">Ficha {c.tipo}:{c.id}</p>
      <p className="dcast"><b>Música:</b> (el dato de compositores de TMDB sigue arriba, sin cambios)</p>
      {lejos && <div style={{ height: 1600 }} aria-hidden="true" />}
      <div className="resenas" style={{ padding: "14px 16px" }}><span className="resenas-t">RESEÑAS · 0</span></div>
      {/* Sin `key`: la MISMA instancia recibe otro título. */}
      <SuMusica tipo={c.tipo} id={c.id} />
      <div className="dsec-h" style={{ marginTop: 28 }}>También te puede interesar</div>
      <p className="dcast">(rieles de relacionados)</p>
    </>
  );
}
