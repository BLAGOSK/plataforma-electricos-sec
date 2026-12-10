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
  superior a Ib y se exige `Iz ≥ In`. Activado por defecto; se puede desactivar. Ejemplo: 15 kW, 380 V, B2 → la v1.0.3 recomendaba 6 mm²
  (Iz 31 A), pero con un automático de 32 A corresponde 10 mm².
- Validación de datos de entrada con mensajes en español y advertencias cuando la temperatura o el n° de circuitos quedan fuera de las tablas.
- Se eliminó la pantalla de inicio de sesión propia (usaba credenciales fijas en el código): el acceso lo controla la plataforma
  (extensión activa por usuario).
- El selector «N° conductores activos» de la v1.0.3 no intervenía en el cálculo; se retiró para no inducir a error (ver pendientes).
- La exportación usa CSV compatible con Excel (separador `;`, coma decimal) en lugar de SheetJS desde CDN.
- El listado se guarda en el navegador (`localStorage`); al implementar el guardado en el proyecto se moverá a la API.

## Pendientes de validación normativa (importante)

Las tablas de capacidad de corriente se copiaron **tal cual** desde la v1.0.3 (`conductoresTablas.ts`) y deben revisarse contra
RIC N°04 / IEC 60364-5-52 antes de usar los resultados en un proyecto. Observaciones encontradas al portarlas:

1. **Método D (enterrado):** los valores de cobre (22, 29, 38, 47, 63, 81, 104… A) coinciden con los de IEC 60364-5-52 para
   **2 conductores cargados**. Para circuitos trifásicos (3 conductores cargados) la norma da valores ~17–20 % menores
   (18, 24, 31, 39, 52, 67, 86… A). Hoy el cálculo trifásico enterrado puede sobrestimar la capacidad.
2. **Métodos A1 y A2** tienen tablas idénticas; en IEC 60364-5-52 son distintas.
3. Revisar en general si cada tabla corresponde a 2 o 3 conductores cargados. Lo correcto es tener ambos juegos y elegir según el
   sistema (monofásico/bifásico = 2, trifásico = 3), reincorporando el selector de conductores cargados.
4. Las curvas de IEC TR 60890 son lecturas de las figuras; la Ed. 2022 trae ecuaciones (Tablas 6–11) que podrían reemplazarlas.

Cuando un ingeniero valide las tablas, basta con reemplazar los arreglos de `conductoresTablas.ts` y actualizar las pruebas.
