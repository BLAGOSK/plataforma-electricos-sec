/** Muestra un SVG generado por la propia herramienta (el mismo que va en el informe). */
export function FiguraSvg({ svg, className }: { svg: string; className?: string }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: svg }} />;
}
