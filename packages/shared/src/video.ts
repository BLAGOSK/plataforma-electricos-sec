/**
 * Enlaces de video externos: el administrador pega el enlace (o el código de inserción) de la
 * plataforma donde está el video y la plataforma lo reproduce sin almacenarlo.
 *
 * El reproductor solo inserta URLs construidas aquí a partir de plataformas conocidas, así no se
 * puede incrustar una página arbitraria.
 */

export type PlataformaVideo = 'youtube' | 'vimeo' | 'google-drive' | 'onedrive' | 'sharepoint' | 'loom' | 'dailymotion' | 'archivo';

export interface VideoExterno {
  plataforma: PlataformaVideo;
  /** Nombre para mostrar */
  nombre: string;
  /** `iframe` para reproductores embebidos; `archivo` para un .mp4/.webm reproducido con <video> */
  modo: 'iframe' | 'archivo';
  /** URL normalizada para insertar (es lo que se guarda) */
  embedUrl: string;
}

export const PLATAFORMAS_VIDEO = 'YouTube, Vimeo, Google Drive, OneDrive, SharePoint/Stream, Loom, Dailymotion o un archivo .mp4/.webm';

const NOMBRES: Record<PlataformaVideo, string> = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  'google-drive': 'Google Drive',
  onedrive: 'OneDrive',
  sharepoint: 'SharePoint / Stream',
  loom: 'Loom',
  dailymotion: 'Dailymotion',
  archivo: 'Archivo de video',
};

const video = (plataforma: PlataformaVideo, embedUrl: string, modo: VideoExterno['modo'] = 'iframe'): VideoExterno => ({
  plataforma,
  nombre: NOMBRES[plataforma],
  modo,
  embedUrl,
});

/** "1h2m3s", "90s", "90" → segundos */
function segundos(t: string | null): number | null {
  if (!t) return null;
  if (/^\d+$/.test(t)) return Number(t);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m || !m[0]) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** Acepta el código <iframe …> que entregan las plataformas al elegir «Insertar». */
function extraerUrl(entrada: string): string {
  const txt = entrada.trim();
  const src = txt.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  return (src ? src[1]! : txt).replace(/&amp;/g, '&');
}

/**
 * Reconoce el enlace de un video y devuelve cómo insertarlo, o `null` si la plataforma no está
 * admitida. Es idempotente: aplicada a su propio `embedUrl` devuelve el mismo resultado.
 */
export function resolverVideo(entrada: string | null | undefined): VideoExterno | null {
  if (!entrada?.trim()) return null;
  let url: URL;
  try {
    url = new URL(extraerUrl(entrada));
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase().replace(/^www\.|^m\./, '');
  const partes = url.pathname.split('/').filter(Boolean);
  const id11 = (v: string | undefined) => (v && /^[\w-]{11}$/.test(v) ? v : null);

  // YouTube: watch?v=, youtu.be/, shorts/, live/, embed/
  if (['youtube.com', 'youtube-nocookie.com', 'youtu.be', 'music.youtube.com'].includes(host)) {
    const id =
      host === 'youtu.be'
        ? id11(partes[0])
        : partes[0] === 'watch' || partes.length === 0
          ? id11(url.searchParams.get('v') ?? undefined)
          : ['embed', 'shorts', 'live', 'v'].includes(partes[0]!)
            ? id11(partes[1])
            : null;
    if (!id) return null;
    const inicio = segundos(url.searchParams.get('t') ?? url.searchParams.get('start'));
    return video('youtube', `https://www.youtube-nocookie.com/embed/${id}${inicio ? `?start=${inicio}` : ''}`);
  }

  // Vimeo: vimeo.com/123, vimeo.com/123/hash (no listado), player.vimeo.com/video/123?h=hash
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const i = partes.findIndex((p) => /^\d+$/.test(p));
    if (i < 0) return null;
    const hash = url.searchParams.get('h') ?? (partes[i + 1] && /^[\da-f]+$/i.test(partes[i + 1]!) ? partes[i + 1] : null);
    return video('vimeo', `https://player.vimeo.com/video/${partes[i]}${hash ? `?h=${hash}` : ''}`);
  }

  // Google Drive: /file/d/<id>/view, /open?id=<id>, /uc?id=<id> (el archivo debe estar compartido)
  if (host === 'drive.google.com') {
    const id = partes[0] === 'file' && partes[1] === 'd' ? partes[2] : url.searchParams.get('id');
    if (!id || !/^[\w-]{10,}$/.test(id)) return null;
    return video('google-drive', `https://drive.google.com/file/d/${id}/preview`);
  }

  // OneDrive personal: el código «Insertar» apunta a onedrive.live.com/embed?…
  if (host === 'onedrive.live.com' && partes[0] === 'embed') {
    return video('onedrive', `https://onedrive.live.com/embed${url.search}`);
  }

  // SharePoint / Microsoft Stream: enlace del código «Insertar» (…/_layouts/15/embed.aspx?…)
  if (/^[a-z0-9-]+(-my)?\.sharepoint\.com$/.test(host) && /\/_layouts\/15\/embed\.aspx$/i.test(url.pathname)) {
    return video('sharepoint', `https://${host}${url.pathname}${url.search}`);
  }

  // Loom: /share/<id> o /embed/<id>
  if (host === 'loom.com' && ['share', 'embed'].includes(partes[0] ?? '') && /^[\da-f]{32}$/i.test(partes[1] ?? '')) {
    return video('loom', `https://www.loom.com/embed/${partes[1]}`);
  }

  // Dailymotion: /video/<id>, dai.ly/<id>, /embed/video/<id>
  if (host === 'dailymotion.com' || host === 'dai.ly' || host === 'geo.dailymotion.com') {
    const i = partes.indexOf('video');
    const id = host === 'dai.ly' ? partes[0] : host === 'geo.dailymotion.com' ? url.searchParams.get('video') : i >= 0 ? partes[i + 1] : null;
    if (!id || !/^[a-z0-9]+$/i.test(id)) return null;
    return video('dailymotion', `https://www.dailymotion.com/embed/video/${id}`);
  }

  // Archivo de video directo (servidor propio, CDN, bucket público…)
  if (/\.(mp4|webm|ogv|ogg|mov)$/i.test(url.pathname)) {
    return video('archivo', url.toString(), 'archivo');
  }

  return null;
}
