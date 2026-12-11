import type { VideoExterno } from '@electricos/shared';

/** Reproductor de la plataforma externa (iframe) o del archivo de video (<video>). */
export function ReproductorExterno({ externo, titulo }: { externo: VideoExterno; titulo: string }) {
  return (
    <div className="aspect-video overflow-hidden rounded-xl bg-black">
      {externo.modo === 'archivo' ? (
        <video src={externo.embedUrl} controls preload="metadata" className="h-full w-full" aria-label={titulo}>
          Tu navegador no puede reproducir este video.
        </video>
      ) : (
        <iframe
          src={externo.embedUrl}
          title={titulo}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      )}
    </div>
  );
}
