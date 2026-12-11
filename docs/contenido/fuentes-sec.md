# Fuentes públicas del contenido normativo

El catálogo de ejemplo (`apps/api/prisma/seed-data/catalogo.ts` y su espejo `apps/web/src/mocks/tiposTE.ts` / `mocks/aprendizaje.ts`) se corrigió con fuentes públicas. **Todo sigue marcado como referencial** (`referencial: true`) hasta que un experto lo valide; los PDF de los pliegos siguen siendo archivos de muestra.

## Qué está respaldado por una fuente

| Contenido | Fuente | Dato |
|---|---|---|
| Títulos de los 19 pliegos RIC | Res. Ex. SEC N°33.877 del 30-12-2020, publicada en el Diario Oficial el 12-01-2021 (vigencia a los 180 días) | Se corrigen N°14 «Exigencias de eficiencia energética para edificios» y N°16 «Subsistemas de distribución». Se eliminan las ediciones inventadas «Ed. 2 (2023)»: todos quedan como «Res. Ex. N°33.877 (2020)». |
| TE1, TE2, TE3 | [ChileAtiende, ficha 2656: Declaración de instalaciones a través de e-Declarador](https://www.chileatiende.gob.cl/fichas/2656) | TE1 = instalación eléctrica interior; TE2 = puesta en servicio de obras de alumbrado público; TE3 = instalación de cerco eléctrico. Sin costo; la SEC responde en 10 días hábiles; declara un instalador autorizado con clave de e-Declarador; se adjuntan planos, memoria explicativa y lo que pida el sistema. |
| TE4 | [ChileAtiende, ficha 48597: Puesta en servicio de generadoras residenciales (TE4)](https://www.chileatiende.gob.cl/fichas/48597) | Documentos: formulario de solicitud de conexión, formulario de respuesta de conexión, planos, declaración del propietario y fotografías. Según el caso: memoria explicativa, memoria de cálculo estructural, informe de ensayos de la unidad de generación y lista de autoverificación. |
| TE6 | Manual SEC del trámite TE6, Res. Ex. N°26.339 (2018) | «Comunicación de energización de infraestructura para la carga de vehículos eléctricos». Documentos: planos, memoria explicativa, certificados del cargador, manual de incorporación de usuario, informe de imágenes; opcional el manual de mantenimiento. Solo un instalador clase A declara conexiones en media tensión. |

## Cambios respecto del contenido anterior

- **TE2 y TE3 estaban mal asignados.** Antes TE2 era «media tensión» y TE3 «alumbrado público». Las instalaciones de consumo en media tensión se declaran como TE1 (instalación interior con subestación particular), por eso TE1 suma el RIC N°13 y un documento opcional «Antecedentes de la subestación».
- Los proyectos, asesores y videos de ejemplo se reasignaron: subestaciones → TE1, alumbrado → TE2.
- El TE3 (cerco eléctrico) es nuevo; sus documentos son una propuesta a validar.

## Pendiente de validación experta

- Lista exacta de documentos de TE1, TE2 y TE3 por tipo de instalación (las fuentes solo dicen «planos, memoria explicativa y lo que pida el sistema»).
- Reglamento específico de cercos eléctricos y su norma técnica.
- Pliegos RIC que aplican a cada TE y las descripciones breves de cada pliego.
- Requisitos del checklist de cada TE.
- Reemplazar los PDF de muestra por los pliegos oficiales.

## Bases de datos existentes

El seed solo carga el catálogo en una base vacía. En una base ya poblada, el administrador ajusta los tipos TE desde **Administración → Tipos TE**; no hay migración automática, para no tocar los proyectos que ya usan el catálogo.
