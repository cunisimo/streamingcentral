-- «Su música»: una sola revisión manual alcanza para verificar (decisión del dueño, 07/12/2026).
--
-- Reemplaza SÓLO la restricción `musica_album_verificado` de 023. Para estar `verificado`, un
-- álbum sigue necesitando:
--   1. dos fuentes https de dominios distintos (`musica_cantidad_fuentes`, sin cambios);
--   2. UNA revisión registrada (`primera_revision_en is not null`);
--   3. un enlace verificado como mínimo, y ningún identificador sin su fecha de verificación.
-- La segunda revisión pasa a ser OPCIONAL: si se registra, tiene que ser posterior a la primera
-- (igual que antes). `musica_segunda_revision_con_primera` (segunda exige primera), los formatos de
-- identificadores, el trigger que impide publicar un vínculo sobre un álbum no verificado, RLS y
-- la RPC `musica_de_titulo` no se tocan.
--
-- 🔴 El `is not null` sigue siendo imprescindible: un CHECK que evalúa a NULL PASA.
-- `not valid` + `validate`: la validación recorre las filas existentes (todas cumplen, porque la
-- regla nueva es más laxa que la anterior) sin bloquear lecturas.

begin;

alter table public.musica_albumes drop constraint musica_album_verificado;

alter table public.musica_albumes add constraint musica_album_verificado check (
  estado <> 'verificado' or (
    public.musica_cantidad_fuentes(fuentes) >= 2
    and primera_revision_en is not null
    and (segunda_revision_en is null or segunda_revision_en > primera_revision_en)
    and (spotify_verificado_en is not null or youtube_verificado_en is not null)
    and (spotify_album_id is null or spotify_verificado_en is not null)
    and (youtube_music_id is null or youtube_verificado_en is not null)
  )
) not valid;

alter table public.musica_albumes validate constraint musica_album_verificado;

commit;
