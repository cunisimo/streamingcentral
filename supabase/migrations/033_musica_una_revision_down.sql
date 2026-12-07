-- Reversión de 033: vuelve a exigir DOS revisiones (forma de 023).
--
-- ⚠️ Falla (y no cambia nada) si hay álbumes `verificado` con una sola revisión: antes de
-- revertir, registrar su segunda revisión real o pasarlos a `borrador`/`retirado`. No inventar
-- una segunda revisión para que la reversión pase.

begin;

alter table public.musica_albumes drop constraint musica_album_verificado;

alter table public.musica_albumes add constraint musica_album_verificado check (
  estado <> 'verificado' or (
    public.musica_cantidad_fuentes(fuentes) >= 2
    and primera_revision_en is not null
    and segunda_revision_en is not null
    and segunda_revision_en > primera_revision_en
    and (spotify_verificado_en is not null or youtube_verificado_en is not null)
    and (spotify_album_id is null or spotify_verificado_en is not null)
    and (youtube_music_id is null or youtube_verificado_en is not null)
  )
);

commit;
