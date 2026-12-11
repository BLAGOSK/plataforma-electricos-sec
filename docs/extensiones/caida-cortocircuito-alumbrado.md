# Caída de tensión, cortocircuito y alumbrado + informes compartidos

Tres extensiones con cálculo real, mismo formato que conductores y disipación térmica (calculadora · cálculos guardados · fundamento normativo).

| Extensión | Slug | Módulo de cálculo (puro, con pruebas) | UI |
|---|---|---|---|
| Caída de tensión | `caida-tension` | `packages/shared/src/calculos/caidaTension.ts` | `herramientas/caida/` |
| Corriente de cortocircuito | `cortocircuito` | `packages/shared/src/calculos/cortocircuito.ts` | `herramientas/cortocircuito/` |
| Cálculo de alumbrado | `alumbrado` | `packages/shared/src/calculos/alumbrado.ts` | `herramientas/alumbrado/` |

## Criterios normativos

- **Caída de tensión — RIC N°03 §5.1.3:** alimentadores y subalimentadores ≤ 3 % con la corriente máxima; total en el punto más
  desfavorable ≤ 5 %. Los circuitos finales solo quedan sujetos al total. ΔV = k·I·L·(R·cos φ + X·sen φ) (IEC 60364-5-52 Anexo G),
  con R a la temperatura de servicio (70/90 °C) y conductores en paralelo solo desde 50 mm² (RIC N°04 §5.28).
- **Cortocircuito — IEC 60909-0:2016** (el RIC no fija método de cálculo): red MT, transformador con factor KT, cables con R20
  (máxima) y ≈1,5·R20 (mínima), c máx. 1,10 / c mín. 0,95. Verifica poder de corte (Icu ≥ I"k máx. en el punto de instalación) y
  disparo magnético con la falla fase-neutro mínima al final del tramo (curvas B/C/D de IEC 60898-1 o Im regulable).
- **Alumbrado — RIC N°10 §5.3 y Anexo 10.1** (Ēm, UGRL, U0, Ra según UNE-EN 12464-1, transcritos para 37 recintos).
  Método de los lúmenes + malla punto a punto (EN 12464-1 §4.4, banda perimetral 0,5 m), VEEI (el pliego exige informarlo, sin
  límite) y circuitos según RIC N°10 §5.1.4.4 (Σ P ≤ 90 % de U·In).

### Valores referenciales (a reemplazar por datos del fabricante)

- Tabla genérica de factores de utilización (`TABLA_CU`) y distribución I(γ) = I0·cosᵐγ: el usuario puede ingresar el CU de la ficha.
- Pérdidas en el cobre típicas del transformador cuando no se ingresa el dato de placa.
- Reactancia típica de cables BT (0,07–0,10 Ω/km).

## Informes compartidos (`apps/web/src/features/extensiones/informes`)

- Cada herramienta arma una `MemoriaCalculo` (`packages/shared/src/informes/memoria.ts`): bloques de datos, tablas,
  verificaciones, textos y figuras SVG. Se pasa a `HerramientaLayout` con la prop `memoria`, que muestra **Guardar cálculo**, **Excel** e **Informe**.
- **Guardar:** `memoriasStore` (localStorage, compartido por todas las extensiones, asociado al proyecto elegido). La pestaña
  «Cálculos guardados» permite seleccionar cálculos de cualquier herramienta y armar un único informe o libro del proyecto.
- **Excel:** `.xlsx` real generado sin dependencias (`informes/xlsx.ts`, ZIP «store» + SpreadsheetML con estilos), portada con
  datos del proyecto/instalador/documento e índice, y una hoja por cálculo.
- **Informe:** documento HTML A4 autónomo (`informeHtml.ts`) que se abre en una pestaña para imprimir o guardar como PDF: datos
  del proyecto e instalador (desde la sesión y el proyecto, editables y recordados), índice, secciones, figuras y firma.
- Conductores y disipación térmica también generan su memoria y comparten la pestaña de cálculos guardados.

Cuando exista el endpoint de memorias del proyecto, se reemplaza la persistencia de `memoriasStore` por el servicio sin cambiar su interfaz.
