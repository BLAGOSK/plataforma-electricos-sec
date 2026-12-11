import { describe, expect, it } from 'vitest';
import { resolverVideo } from './video';

describe('resolverVideo', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?t=90', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90'],
    ['https://youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://www.youtube.com/live/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://vimeo.com/76979871', 'https://player.vimeo.com/video/76979871'],
    ['https://vimeo.com/76979871/abc123def0', 'https://player.vimeo.com/video/76979871?h=abc123def0'],
    ['https://player.vimeo.com/video/76979871?h=abc123', 'https://player.vimeo.com/video/76979871?h=abc123'],
    ['https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing', 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/preview'],
    ['https://drive.google.com/open?id=1AbCdEfGhIjKlMnOp', 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/preview'],
    ['https://onedrive.live.com/embed?resid=ABC!123&authkey=!XyZ', 'https://onedrive.live.com/embed?resid=ABC!123&authkey=!XyZ'],
    [
      'https://empresa.sharepoint.com/sites/capacitacion/_layouts/15/embed.aspx?UniqueId=1234-abcd&embed=%7B%7D',
      'https://empresa.sharepoint.com/sites/capacitacion/_layouts/15/embed.aspx?UniqueId=1234-abcd&embed=%7B%7D',
    ],
    ['https://www.loom.com/share/0123456789abcdef0123456789abcdef', 'https://www.loom.com/embed/0123456789abcdef0123456789abcdef'],
    ['https://www.dailymotion.com/video/x8abcd1', 'https://www.dailymotion.com/embed/video/x8abcd1'],
    ['https://dai.ly/x8abcd1', 'https://www.dailymotion.com/embed/video/x8abcd1'],
    ['https://cdn.empresa.cl/videos/medicion.mp4', 'https://cdn.empresa.cl/videos/medicion.mp4'],
  ])('%s', (entrada, esperado) => {
    const r = resolverVideo(entrada);
    expect(r?.embedUrl).toBe(esperado);
    // Idempotente: lo guardado se vuelve a reconocer igual
    expect(resolverVideo(r!.embedUrl)?.embedUrl).toBe(esperado);
  });

  it('acepta el código <iframe> de «Insertar»', () => {
    const codigo = '<iframe width="560" height="315" src="https://www.youtube.com/embed/dQw4w9WgXcQ?si=x&amp;start=5" frameborder="0" allowfullscreen></iframe>';
    expect(resolverVideo(codigo)?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=5');
  });

  it('distingue archivos directos de reproductores embebidos', () => {
    expect(resolverVideo('https://cdn.empresa.cl/a.webm')?.modo).toBe('archivo');
    expect(resolverVideo('https://vimeo.com/1')?.modo).toBe('iframe');
  });

  it.each([
    '',
    'no es un enlace',
    'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v=corto',
    'https://sitio-cualquiera.com/pagina',
    'https://drive.google.com/drive/folders/abc',
    'https://empresa.sharepoint.com/sites/x/Documentos/video.aspx',
    'javascript:alert(1)',
    'https://evil.com/youtube.com/watch?v=dQw4w9WgXcQ',
  ])('rechaza «%s»', (entrada) => {
    expect(resolverVideo(entrada)).toBeNull();
  });
});
