# Calculadora de conductores y disipación térmica (origen: «ABSolute Conductor» v1.0.3)

La app HTML independiente «ABSolute Conductor» v1.0.3 se incorporó a la plataforma como dos extensiones:

| Extensión | Slug | Módulo de cálculo | UI |
|---|---|---|---|
| Dimensionamiento de conductores | `conductores` | `packages/shared/src/calculos/conductores.ts` | `apps/web/src/features/extensiones/herramientas/Conductores.tsx` |
| Disipación térmica de tableros | `disipacion-termica` | `packages/shared/src/calculos/disipacionTermica.ts` | `apps/web/src/features/extensiones/herramientas/DisipacionTermica.tsx` |

Los cálculos son **módulos puros** en `@electricos/shared` (sin DOM ni React), con pruebas unitarias en
`packages/shared/src/calculos/*.test.ts`. La API podrá reutilizarlos sin cambios cuando se guarden memorias de cálculo en el proyecto.

## Qué se portó

- **Conductores:** corriente de diseño (P o I, factor de demanda y de arranque/servicio), factores de temperatura y agrupamiento
  (aire / suelo), selección por capacidad de corriente y por caída de tensión (R a temperatura de servicio + reactancia),
  verificación térmica de cortocircuito `S ≥ Icc·√t / k`, listado de circuitos y conversor mm² ↔ AWG.
- **Disipación térmica:** método completo de IEC TR 60890:2022 (Ae con factores b de la Tabla 3, k/c/d/x de las Fig. 3–8 y Tablas 1, 4 y 5),
  curva característica, capacidad máxima de disipación, dimensionamiento de ventilación natural, balance de ventilación forzada
  (Anexo K, corregido por altitud), climatización, pérdidas por equipo `P = n·Pn·(Ib/In)²` y advertencias de validez.

## Qué cambió respecto de la v1.0.3

- **Nuevo criterio de coordinación con la protección** (IEC 60364-4-43 §433.1): se elige el interruptor normalizado inmediatamente
  superior a Ib y se exige `Ic ≥ In`. Activado por defecto; se puede desactivar.
- Validación de datos de entrada con mensajes en español y advertencias cuando la temperatura o el n° de circuitos quedan fuera de las tablas.
- Se eliminó la pantalla de inicio de sesión propia (usaba credenciales fijas en el código): el acceso lo controla la plataforma
  (extensión activa por usuario).
- El selector «N° conductores activos» de la v1.0.3 no intervenía en el cálculo; ahora define el factor fn de la tabla Nº4.6.
- La exportación usa CSV compatible con Excel (separador `;`, coma decimal) en lugar de SheetJS desde CDN.
- El listado se guarda en el navegador (`localStorage`); al implementar el guardado en el proyecto se moverá a la API.

## Tablas normativas: RIC N°04

Desde esta versión las capacidades de corriente **ya no son las de la v1.0.3**: se transcribieron desde el Pliego Técnico
Normativo RIC N°04 (SEC) a `packages/shared/src/calculos/conductoresTablas.ts`:

- **Tabla Nº4.4** (conductores de cobre aislados, hasta tres conductores con carga): 70 °C (H07V, H07Z1, THWN, NYIFY) para los
  métodos A1, B1 y E; 90 °C (THHN, RV, RV-K, RZ1, RZ1-K) para A1, A2, B1, B2, D1, D2, E y F. Secciones milimétricas y AWG/kcmil.
- **Tabla Nº4.6**: factor fn por cantidad de conductores activos en un mismo ducto (reemplaza el factor por circuitos agrupados).
- **Tabla Nº4.7**: factor ft por tramos de temperatura (columnas 70 °C, 90 °C aire y 90 °C enterrado).
- Capacidad corregida según §6.2.6: `Ic = It · fn · ft`.

Consecuencias respecto de la v1.0.3:

- Se eliminaron el aluminio (la tabla Nº4.4 es solo para cobre), el método C y el método D único (ahora D1 en ducto enterrado y
  D2 directamente enterrado). La temperatura de servicio de 75 °C no existe en el RIC.
- La tabla del RIC no separa 2 y 3 conductores cargados: entrega un solo valor para «hasta tres conductores con carga». Usarla en
  circuitos monofásicos (2 conductores) es conservador.
- k de cortocircuito según la aislación: 115 (70 °C), 100 (THHN, termoplástico 90 °C) y 143 (XLPE/EPR 90 °C), IEC 60364-4-43 Tabla 43A.
- El método F no tiene columna en la tabla Nº4.7: se usa la de A1–E y se advierte al usuario.

## Observaciones sobre el documento oficial

Se respetaron los valores publicados, pero algunos se ven irregulares y conviene confirmarlos con la SEC o con la versión vigente:

- 90 °C, D1: 1,5 mm² = 19 A y AWG 14 (2,08 mm²) = 30 A.
- 90 °C, D2: 3,31 mm² = 39 A y 4 mm² = 59 A (salto de 51 %).
- 90 °C, B1 y B2: AWG 14 y 2,5 mm² tienen el mismo valor (24 A).

Las curvas de IEC TR 60890 son lecturas de las figuras; la Ed. 2022 trae ecuaciones (Tablas 6–11) que podrían reemplazarlas.
