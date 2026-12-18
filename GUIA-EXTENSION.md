# Guía: agregar la anulación de un pedido (permitida hasta 2 horas después de registrado)

Para: desarrolladora o desarrollador que acaba de llegar. **Esta guía no implementa la anulación**: dice qué construir, dónde y cómo comprobarlo. Las decisiones marcadas **[Confirmar]** son del negocio: anótalas en `DECISIONES.md` y avisa antes de codificar si cambian el diseño.

## 1. Objetivo y alcance

Una líder puede anular un pedido **registrado hace 2 horas o menos**. Al anular: el pedido deja de contar para el valor de la campaña (escala y ganancia), el cupo vuelve a quedar disponible y la operación es segura ante reintentos y concurrencia.

**Fuera de alcance:** anular pedidos ya facturados (no existe ese estado), anulaciones parciales de líneas, reactivar un pedido anulado, interfaz de usuario (se deja como paso opcional), notificaciones.

## 2. Criterios de aceptación

1. `DELETE`/`POST` de anulación sobre un pedido propio de la zona con `creado_en` ≤ 2 h → 200 y estado `ANULADO`.
2. Pasadas las 2 h → 409 `ANULACION_FUERA_DE_PLAZO`, sin cambios.
3. Pedido inexistente (o de otra campaña) → 404 `PEDIDO_NO_ENCONTRADO`.
4. Pedido de una asesora de **otra zona** → 403 `ZONA_NO_PERMITIDA`, sin revelar datos y sin cambios.
5. Sin token válido → 401; rol distinto de `lider` → 403.
6. Anular dos veces es seguro: la segunda devuelve el mismo resultado sin efectos nuevos **[Confirmar: 200 idempotente o 409 `PEDIDO_YA_ANULADO`; recomendado: 200 idempotente]**.
7. Tras anular, el resumen de la asesora refleja: `pedidos` −1, `valorEscala` −productos del pedido, porcentaje y `gananciaEstimada` recalculados con el nuevo valor (puede bajar de tramo, **retroactivamente** sobre todo el acumulado), `cupoDisponible` + (productos + ayudas del pedido).
8. Dos anulaciones concurrentes del mismo pedido, o una anulación concurrente con un registro de la misma asesora, nunca dejan el cupo mal (ni doble restitución ni sobregiro).
9. Un pedido anulado no cuenta para el pedido mínimo ni el cupo en registros posteriores y no se puede volver a registrar con su `Idempotency-Key` original como si siguiera vigente **[Confirmar: repetir el POST original con la misma clave devuelve el 201 original o 409; recomendado: 409 `PEDIDO_ANULADO`]**.

## 3. Archivos existentes que debes leer primero

| Archivo                                                             | Por qué                                                                                                               |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `apps/api/src/pedidos/http/pedidos.controller.ts`                   | Rutas `v1/campanas/:campana/...`, guard de líder, mapeo de errores. Aquí va la nueva ruta (controlador delgado)       |
| `apps/api/src/pedidos/aplicacion/registrar-pedido.use-case.ts`      | Patrón a copiar: transacción + `pessimistic_write` sobre la **asesora** + autorización por zona antes de cambiar nada |
| `apps/api/src/pedidos/aplicacion/resumen-asesora.use-case.ts`       | Cómo se calculan escala, ganancia y cupo (no los dupliques)                                                           |
| `apps/api/src/pedidos/persistencia/referencia.repository.ts`        | `consumo()`: **suma todos los pedidos de la asesora**; hay que filtrar por estado (ver §5)                            |
| `apps/api/src/pedidos/dominio/politicas.ts`                         | Políticas puras: `porcentajeParaValor`, `calcularGanancia`, `calcularCupoDisponible`                                  |
| `apps/api/src/pedidos/dominio/errores.ts`, `http/errores.filter.ts` | Cómo declarar un código de negocio y su estado HTTP                                                                   |
| `apps/api/src/pedidos/persistencia/pedido.entity.ts`                | Entidad con `estado`, `creadoEn`                                                                                      |
| `apps/api/src/database/migrations/1781000000000-PedidosCampana.ts`  | `estado ... CHECK (estado IN ('REGISTRADO'))`, índice cubriente `ix_pedido_campana_asesora`                           |
| `apps/api/test/integration/pedidos.integration-spec.ts`             | Plantilla de pruebas contra PostgreSQL real (`registrar`, `resumen`, `contarPedidos`, `sembrar` en `beforeEach`)      |
| `apps/api/src/pedidos/auth/lider.guard.ts`                          | De dónde sale la zona (solo del JWT firmado)                                                                          |

## 4. API propuesta

`POST /api/v1/campanas/{campana}/pedidos/{numeroPedido}/anulacion` (sin cuerpo). Se prefiere `POST` a `DELETE` porque no se borra: se cambia el estado y se conserva la auditoría.

- 200: `{ "numeroPedido": "C14-000414", "estado": "ANULADO", "anuladoEn": "2026-11-20T15:04:05.000Z" }`.
- Errores en el formato existente `{codigo, mensaje, campos[]}`: 400 `FORMATO_INVALIDO` (número de pedido con formato inválido, p. ej. `^C\d{2}-\d{6}$`), 401, 403, 404, 409 `ANULACION_FUERA_DE_PLAZO`.
- Declara el contrato también en Swagger (como las rutas actuales) y respeta `Cache-Control: no-store`.

## 5. Cambios de persistencia (nueva migración; nunca edites la existente)

1. Crear `apps/api/src/database/migrations/<timestamp>-AnulacionPedido.ts`:
   - Reemplazar el `CHECK` de `estado` por `IN ('REGISTRADO','ANULADO')` (requiere `DROP CONSTRAINT` del check auto-nombrado; consúltalo con `\d pedido`).
   - `ALTER TABLE pedido ADD COLUMN anulado_en timestamptz, ADD COLUMN anulado_por varchar(64)`.
   - `CHECK ((estado = 'ANULADO') = (anulado_en IS NOT NULL))`.
   - Escribe el `down` y pruébalo con `pnpm db:migrate:revert`.
2. **Excluir anulados de todo agregado.** Edita `ReferenciaRepository.consumo()` (`WHERE ... AND estado = 'REGISTRADO'`). Lo usan el resumen **y** el registro (cupo): un solo cambio cubre ambos, pero verifícalo.
3. **Índice:** `ix_pedido_campana_asesora` no incluye `estado`. Para mantener la consulta cubierta, recréalo `... (campana, asesora_codigo) INCLUDE (valor_productos, valor_ayudas_venta, estado)` o conviértelo en parcial `WHERE estado = 'REGISTRADO'`; mide con `pnpm perf` que el p95 del resumen no empeora (A-90001, 450 pedidos).
4. Actualiza la entidad `pedido.entity.ts` y la semilla solo si necesitas fixtures de anulados (la semilla original debe seguir dejando 412 pedidos en A-10587).

## 6. Autorización

- La zona sale **solo** del JWT firmado (`lider.guard.ts`), nunca del cuerpo ni de la URL.
- Como `numeroPedido` no trae zona, carga el pedido, luego su asesora y compara `asesora.zona` con la de la líder **antes** de cualquier cambio. Orden de respuestas recomendado (como S-8): 404 si el pedido no existe, 403 si es de otra zona.
- No registres ni devuelvas datos personales (la respuesta no los necesita).

## 7. Concurrencia y restitución de crédito

Usa el mismo patrón del registro, en **una transacción**:

1. Buscar el pedido (sin bloqueo) para saber su asesora; abrir transacción.
2. `SELECT ... FOR UPDATE` de la **fila de la asesora** (mismo orden de bloqueo que el registro: así no hay interbloqueos y se serializa con registros de esa asesora).
3. Volver a leer el pedido ya con el bloqueo; validar zona, estado (idempotencia) y plazo.
4. **Plazo:** compara con el reloj **de la base** (`now() - creado_en <= interval '2 hours'`), no con el del servidor ni el de la tableta. La frontera exacta (2 h 00 min 00 s) debe estar decidida **[Confirmar: inclusiva]**.
5. `UPDATE pedido SET estado='ANULADO', anulado_en=now(), anulado_por=$sub WHERE id=$1 AND estado='REGISTRADO'` y comprueba `affected = 1`.
6. **No guardes cupo ni ganancia derivados**: se calculan siempre desde los pedidos `REGISTRADO` (`consumo()`), así la restitución es automática y no hay segundo lugar que corregir. Esa es la razón de §5.2.

## 8. Recalculo de la ganancia

No requiere código nuevo si §5.2 está bien: `resumen-asesora.use-case.ts` vuelve a calcular `valorEscala`, `porcentajeParaValor`, `calcularGanancia` y `calcularCupoDisponible` con los pedidos vigentes. Ejemplo para verificar a mano: A-10587 (18.230.000 en escala, 35 %); anular un pedido de 100.000 en productos deja 18.130.000 (sigue 35 %). Un caso con cambio de tramo: asesora con 300.000 exactos (25 %) que anula 1 pedido y baja a 299.999 o menos (20 %) — **toda** la ganancia cambia al 20 %.

## 9. Pruebas obligatorias (en `pedidos.integration-spec.ts`, base `_test` real)

Para fijar el tiempo sin esperar 2 h, actualiza `creado_en` por SQL en la prueba (`UPDATE pedido SET creado_en = now() - interval '...'`).

- Frontera: 1 h 59 min → 200; 2 h 00 min 00 s → según **[Confirmar]**; 2 h 00 min 01 s → 409. Nada cambia en el 409.
- Resumen antes/después: `pedidos`, `valorEscala`, porcentaje, ganancia y cupo; incluye un pedido con ayudas de venta (la ayuda restituye cupo pero no cambia la escala) y un caso de cambio de tramo.
- 404 pedido inexistente, 400 formato, 401, 403 rol, 403 otra zona (y que el pedido sigue `REGISTRADO`).
- Idempotencia: anular dos veces, y 10 anulaciones simultáneas del mismo pedido → un solo `ANULADO` y el cupo restituido **una** vez.
- Carrera anular ∥ registrar de la misma asesora con cupo al límite: el resultado es válido en ambos órdenes y el cupo final coincide con `consumo()`.
- Registro posterior: el cupo restituido permite un pedido que antes daba 409 `CUPO_INSUFICIENTE`.
- Regresión: que todas las pruebas actuales sigan verdes (la semilla debe seguir dando 412 y los resúmenes del enunciado).
- Unitarias de dominio si añades una política pura `puedeAnularse(creadoEn, ahora)`.

## 10. Pasos sugeridos (orden)

1. Rama nueva; lee §3 y corre `pnpm db:up:test && pnpm test:integration` para ver el estado verde de partida.
2. Escribe primero las pruebas de §9 (fallan).
3. Migración + entidad (§5); `pnpm db:migrate:test` si lo usas localmente (revisa los scripts `db:migrate:*` del `package.json`).
4. Filtrar `consumo()` (§5.2) y confirmar que las pruebas del resumen siguen verdes.
5. Caso de uso `AnularPedidoUseCase` en `apps/api/src/pedidos/aplicacion/` (transacción, §7) + errores nuevos en `dominio/errores.ts` + estados HTTP en `errores.filter.ts`.
6. Ruta en `pedidos.controller.ts` (delgada: valida el parámetro, llama al caso de uso).
7. `pnpm perf` antes y después: el p95 del resumen no debe empeorar.
8. Documenta en `DECISIONES.md` cada **[Confirmar]** resuelto y actualiza `README.md`.
9. (Opcional) botón "Anular" en la pantalla con TanStack Query (`useMutation` + invalidar solo la clave del resumen una vez); nunca reintentos automáticos de la anulación sin ser idempotente.

## 11. Definición de terminado

- Criterios de la §2 cubiertos por pruebas que **fallaron antes y pasan ahora**.
- `pnpm check`, `pnpm test:integration` y `pnpm test:negocio` verdes; la migración sube y baja.
- Sin datos personales en respuestas ni registros nuevos; sin SQL concatenado (parámetros `$1`).
- Resumen del enunciado (A-10233 y A-10587) sin cambios.
- `pnpm perf` sin degradación y su resultado anotado (no inventes cifras).
- `DECISIONES.md`, `README.md` y `RIESGOS.md` actualizados; PR pequeño y revisable.

## 12. Cómo pedir ayuda y qué revisaremos en el PR

- Si algo del negocio no está claro (los **[Confirmar]**), decide lo reversible, anótalo y pregunta; no te bloquees.
- Atascos típicos: el nombre del `CHECK` (míralo en `psql`); pruebas que dependen del orden (cada prueba parte de `sembrar` en `beforeEach`); olvidar excluir anulados en el **registro** (no solo en el resumen).
- Puntos de revisión: ¿se bloquea la fila de la asesora antes de leer el estado?; ¿el plazo usa el reloj de la base?; ¿se valida la zona antes de cambiar?; ¿hay prueba de carrera y de frontera?; ¿el índice cubre la consulta?
- Tú eliges los nombres internos y la estructura dentro de estas restricciones.
