# Portal Líder — registro de pedidos de campaña (DS-FS-20261120-ay0o)

Cortes verticales de **Parte 1** (API y persistencia) y **Parte 2** (pantalla "Pedido de campaña") sobre un monolito NestJS 11 + TypeORM + PostgreSQL 17 (`apps/api`) y React 19 + Vite (`apps/web`). Estado detallado al final. Decisiones y supuestos: `DECISIONES.md`; análisis del incidente: `INCIDENTE.md`; riesgos: `RIESGOS.md`; guía para agregar la anulación de pedidos: `GUIA-EXTENSION.md`.

## Cómo abrir la pantalla (empieza aquí)

> **La pantalla "Pedido de campaña" está en la ruta `/pedido-campana`.** La página de inicio `/` es la base del proyecto (solo "Home" y "System status") y **no enlaza** a la pantalla (decisión D-17 en `DECISIONES.md`: añadir el enlace cambiaba una imagen de referencia visual). Escribe la URL completa.

**Modo desarrollo (recomendado para evaluar; muestra los datos de la semilla):**

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env        # y completa JWT_SECRET (ver "Instalación")
pnpm db:up; pnpm db:migrate; pnpm db:seed
pnpm dev                           # API :3000 y web :5173
pnpm --silent token:lider --zona Z-112     # copia el token
```

Abre **http://localhost:5173/pedido-campana**, pega el token y busca `A-10233` (zona Z-112; `A-10587` también es Z-112; `A-20941` y `A-20977` requieren un token de zona `Z-207`). Si el puerto 5173 muestra otra aplicación, otro proceso de Vite lo ocupa: ciérralo y reinicia `pnpm dev` desde esta carpeta.

**Modo contenedores (`pnpm docker:up`, web en http://localhost:8080/pedido-campana):** construye las imágenes con el código actual (**vuelve a ejecutar `pnpm docker:up` después de cambiar código**: las imágenes antiguas no traen la pantalla y responden "página no encontrada"). Ejecuta las migraciones, pero **no carga la semilla**: el `seed` se niega a correr con `NODE_ENV=production` para no borrar datos por accidente, así que con la base de contenedores vacía toda búsqueda da "asesora no encontrada". Para cargar los datos de ejemplo en **esa** base (solo la de contenedores; borra sus tablas de negocio) sobrescribe el entorno de forma explícita:

```powershell
docker compose -f compose.yaml -f compose.full.yaml run --rm --no-deps -e NODE_ENV=development api node dist/database/seed/seed.cli.js
```

Sale `Seed C14-2026 aplicado: 5 asesoras, 413 pedidos históricos.` Repetirlo restablece el estado original (útil tras registrar pedidos de prueba). Después genera el token con `pnpm --silent token:lider --zona Z-112`.

## Requisitos

| Herramienta | Versión                                                               |
| ----------- | --------------------------------------------------------------------- |
| Node.js     | 26 (`.nvmrc`)                                                         |
| pnpm        | 12.29.0 (`npm install -g pnpm@12.29.0`; Node 26 no trae Corepack)     |
| Docker      | Docker Desktop con Compose v2 (PostgreSQL de desarrollo y de pruebas) |

## Instalación y puesta en marcha (PowerShell, raíz del repositorio)

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env
# Genera la llave de firma de los tokens y pégala en JWT_SECRET= dentro de .env (mínimo 32 caracteres):
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

pnpm db:up              # PostgreSQL de desarrollo (puerto 5432)
pnpm db:migrate         # crea las tablas (migración 1781000000000-PedidosCampana)
pnpm db:seed            # datos de la sección 4.1 + 413 pedidos históricos (BORRA los datos de negocio de esa base)
pnpm dev:api            # API en http://localhost:3000/api   (pnpm dev levanta además la web)
```

`pnpm db:seed` es determinista y repetible: cada ejecución deja exactamente el mismo estado (A-10233 → pedido `C14-000001`; A-10587 → 412 pedidos `C14-000002` a `C14-000413`; el siguiente pedido nuevo es `C14-000414`). No se ejecuta con `NODE_ENV=production`.

### Token de prueba (no existe API de autenticación)

```powershell
$token = pnpm --silent token:lider --zona Z-112     # opciones: --sub, --rol (por defecto lider), --minutos (60)
```

El token se firma con `JWT_SECRET` (HS256) y trae `sub`, `rol`, `zona` y `exp`. La API solo confía en esos claims firmados.

### Ejemplos de uso

```powershell
$h = @{ Authorization = "Bearer $token" }
$base = 'http://localhost:3000/api/v1/campanas/C14-2026'

# Resumen (200)
Invoke-RestMethod "$base/asesoras/A-10233/resumen" -Headers $h

# Registrar un pedido (201). Envía SIEMPRE Idempotency-Key: así un reintento no duplica el pedido.
$cuerpo = '{"codigoAsesora":"A-10233","lineas":[{"codigoProducto":"P-3301","cantidad":2},{"codigoProducto":"AV-901","cantidad":1}]}'
Invoke-RestMethod "$base/pedidos" -Method Post -Headers ($h + @{ 'Idempotency-Key' = 'tableta-7-0001' }) -ContentType 'application/json' -Body $cuerpo
```

Contrato (sección 4.2 del enunciado): `POST /api/v1/campanas/{campana}/pedidos` → 201 `{numeroPedido, valorCatalogo, valorAyudasVenta, estado}` y `GET /api/v1/campanas/{campana}/asesoras/{codigo}/resumen` → 200 con los campos del enunciado (`cedula` y `cuentaPago` enmascaradas a los 4 últimos dígitos; el celular nunca se devuelve). Errores `{codigo, mensaje, campos:[{campo, mensaje}]}`:

| Estado | `codigo`                                              | Cuándo                                                                                                             |
| ------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 400    | `FORMATO_INVALIDO`                                    | formato, cantidades, 1–20 líneas, productos repetidos, `Idempotency-Key`; detalle por campo (`lineas[1].cantidad`) |
| 401    | `NO_AUTENTICADO`                                      | token ausente, mal firmado, vencido, algoritmo distinto de HS256 o claims inválidos                                |
| 403    | `ROL_NO_PERMITIDO`, `ZONA_NO_PERMITIDA`               | rol distinto de `lider`; asesora de otra zona (también en repeticiones idempotentes)                               |
| 404    | `CAMPANA_`/`ASESORA_`/`PRODUCTO_NO_ENCONTRADO`        | campaña, asesora o producto inexistentes                                                                           |
| 409    | `CUPO_INSUFICIENTE`, `CLAVE_IDEMPOTENCIA_REUTILIZADA` | el pedido supera el cupo; misma clave con otra solicitud                                                           |
| 422    | `PEDIDO_MINIMO_NO_ALCANZADO`                          | menos de 100.000 en productos (las ayudas de venta no cuentan)                                                     |

### Idempotencia

`Idempotency-Key` (1–128 caracteres `A-Za-z0-9._:-`) es opcional para no romper el contrato publicado. Con la clave: misma clave + misma solicitud (aunque las líneas vengan en otro orden) devuelve el **201 original** sin crear otro pedido ni consumir cupo; la misma clave con otra solicitud devuelve 409. El ámbito es (campaña, líder `sub`, clave). **Sin la clave no hay protección contra duplicados ante un reintento incierto**: los clientes deben enviarla.

## Pruebas

```powershell
pnpm check                                   # lint, formato, tipos, pruebas unitarias (API y web), pruebas de herramientas y build
pnpm db:up:test                              # PostgreSQL aislado para pruebas (puerto 5433, base assessment_test)
pnpm test:integration                        # 73 pruebas contra PostgreSQL real, incluidas las concurrentes y los seeds
pnpm test:negocio                            # UN comando: unitarias + integración + build + E2E de negocio (chromium, Chrome, Edge, Firefox, móvil)
pnpm perf                                    # medición de rendimiento (resumen y registro); ver más abajo
pnpm check:full                              # todo lo anterior + Playwright (todos los proyectos)
```

Las pruebas de integración nunca tocan la base de desarrollo: exigen una base cuyo nombre termina en `_test` (ver `docs/TESTING.md`). Cubren fronteras de escala, ganancia retroactiva, exclusión de ayudas de venta, pedido mínimo, cupo insuficiente, formatos inválidos, productos y asesoras inexistentes, zonas cruzadas, autenticación, enmascaramiento, idempotencia (incluida la carrera), reversión y sobregiro concurrente.

### Medición de rendimiento

```powershell
pnpm db:up:test
pnpm perf        # ≈ 80 s; escribe un informe JSON en la salida estándar
```

Usa la API real sobre la base `_test` (rechaza otras). Primero ejecuta la semilla **intacta** (A-10587 sigue con exactamente 412 pedidos) y luego crea una **fixture aislada** (`apps/api/test/perf/fixture-rendimiento.ts`): A-90001, empresaria con exactamente 450 pedidos (la que se consulta), y 200 asesoras de escritura con cupo máximo para que los POST medidos sean 201 y no rechazos por cupo.

- **Fase 1, carga modelada de 1.200 tabletas activas** (modelo abierto con tiempo de reflexión): cada tableta alterna reflexión ~ Exponencial(media 30 s) y una petición; 15 % registros (POST) y 85 % consultas (GET); 60 s; arranque escalonado; generador pseudoaleatorio con semilla (`PERF_SEMILLA`). Tasa teórica = 1.200 / 30 s = **40 peticiones/s**. _Tabletas activas no son peticiones simultáneas_: las simultáneas ≈ tasa × latencia y el informe muestra el máximo observado.
- **Fase 2, saturación**: bucle cerrado sin reflexión con 50 peticiones simultáneas (2.000 GET y 300 POST).
- El programa **falla** si alguna respuesta no es 200 (GET) o 201 (POST) o si el conteo de pedidos no cuadra con los 201 recibidos.
- Variables: `PERF_TABLETAS`, `PERF_REFLEXION_S`, `PERF_PROPORCION_ESCRITURA`, `PERF_DURACION_S`, `PERF_ASESORAS_ESCRITURA` (1 = peor caso de bloqueo de fila), `PERF_SAT_RESUMENES`, `PERF_SAT_PEDIDOS`, `PERF_SAT_CONCURRENCIA`, `PERF_SEMILLA`.

Es una medición **local**: cliente y servidor comparten proceso, CPU y PostgreSQL de Docker en una sola máquina, sin red real, y es una sola ejecución. La capacidad de producción con 1.200 tabletas reales **no está verificada**. Resultados registrados: `DECISIONES.md` → "Qué probé y qué no".

## Parte 2: pantalla "Pedido de campaña"

```powershell
pnpm db:up; pnpm db:migrate; pnpm db:seed   # base de desarrollo con la semilla
pnpm dev                                    # web en http://localhost:5173/pedido-campana
pnpm --silent token:lider --zona Z-112      # token de prueba (pegarlo en la pantalla)
```

Flujo: pegar el token → buscar una asesora (p. ej. `A-10233`) → ver el resumen enmascarado → agregar líneas (`P-3315` x1, ...) → **Registrar pedido**. Los códigos `AV-` se marcan como ayuda de venta. La pantalla no está en el menú superior (ver D-17); se abre por la URL.

- **Privacidad:** token, resumen y borrador solo en memoria; **recargar/cerrar la pestaña o cerrar sesión descarta el borrador** (D-18).
- **Conexión:** sin sondeos; si se pierde la respuesta del registro el pedido queda "incierto", se conserva y se reintenta con la **misma** clave de idempotencia (manual, automático acotado o al volver la red) (D-19).
- **Pruebas:** `pnpm test:negocio` (todo lo de negocio en un comando; requiere `pnpm db:up:test`, Chrome y Edge instalados), `pnpm --filter web test` (componentes), `tests/e2e/pedido-campana*.spec.ts` contra API y base `assessment_e2e_test` reales y sembradas (incluye una prueba de 2 minutos reales sin conexión, solo en chromium). Resultados reales y límites en `DECISIONES.md`.

## Estructura de la Parte 1

```
apps/api/src/pedidos/
  dominio/       políticas puras (escala, ganancia, mínimo, cupo, huella, máscara) y errores de negocio
  aplicacion/    registrar-pedido.use-case.ts (transacción + bloqueo + idempotencia), resumen-asesora.use-case.ts
  persistencia/  Asesora y Pedido (entidades), lectura de datos de referencia por campaña
  auth/          verificación JWT HS256, guard de líder, generador de tokens de prueba
  http/          controlador delgado, DTOs, filtro de errores del contrato
apps/api/src/database/migrations/1781000000000-PedidosCampana.ts
apps/api/src/database/seed/  datos de 4.1 y siembra determinista
apps/api/test/integration/pedidos.integration-spec.ts
apps/api/test/perf/{medir-rendimiento,fixture-rendimiento}.ts
```

## Variables de entorno (`.env`, validadas al arrancar; ver `.env.example`)

`JWT_SECRET` (obligatoria, ≥ 32 caracteres, nunca en el código), `DATABASE_URL`, `TEST_DATABASE_URL` (el nombre de la base debe terminar en `_test`), `API_PORT`, `CORS_ORIGINS`, `LOG_LEVEL`, `DB_POOL_MAX`, `DB_SSL`, `POSTGRES_*`.

## Otros comandos

Despliegue completo en contenedores (`pnpm docker:up`, requiere `JWT_SECRET` en `.env`), pruebas de navegador (`pnpm test:e2e:ci`), auditoría de dependencias (`pnpm deps:audit`), migraciones (`pnpm db:migrate:status`, `pnpm db:migrate:revert`; variantes `:test`): ver `docs/CI.md`, `docs/TESTING.md`, `docs/DEPLOYMENT.md`.

## Solución de problemas

| Síntoma                                            | Causa / solución                                                                       |
| -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| La API no arranca: `"JWT_SECRET" is required`      | falta la llave en `.env` (ver instalación)                                             |
| 401 con un token recién generado                   | la API se inició con otro `JWT_SECRET`; reinicia la API tras cambiar `.env`            |
| `pnpm token` muestra "ERR_PNPM_TOKEN_UNAUTHORIZED" | `token` es un comando de pnpm; usa `pnpm token:lider`                                  |
| Las pruebas se niegan a ejecutarse                 | `TEST_DATABASE_URL` debe apuntar a una base que termine en `_test` (`pnpm db:up:test`) |
| `relation "asesora" does not exist`                | falta `pnpm db:migrate` (o `pnpm db:migrate:test` para la base de pruebas)             |
| Playwright sale con código 2                       | hay otra ejecución de Playwright activa en este repositorio (ver `docs/TESTING.md`)    |

## Estado de implementación y limitaciones

| Requisito                                                   | Estado                                                                                                         |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Dos endpoints y contratos 4.2, errores por campo            | implementado y probado (integración)                                                                           |
| Cálculo de ganancia/cupo/mínimo, políticas puras            | implementado y probado (unitarias e integración)                                                               |
| JWT HS256, zona en cada petición incluidas repeticiones     | implementado y probado                                                                                         |
| Bloqueo pesimista, sin sobregiro, número generado por la BD | implementado y probado con transacciones concurrentes reales                                                   |
| Idempotencia                                                | implementado y probado; sin el encabezado no hay deduplicación (por diseño del contrato)                       |
| Seed (412 pedidos, 18.640.000, 410.000 en ayudas)           | implementado y probado                                                                                         |
| Rendimiento (p95 resumen ≤ 300 ms, registro ≤ 500 ms)       | medido **en local**, ver `DECISIONES.md`; no verificado con 1.200 tabletas                                     |
| Interfaz "Pedido de campaña" (Parte 2)                      | implementada; probada con Vitest y Playwright (ver `DECISIONES.md`); sin revisión manual de lector de pantalla |
| INCIDENTE/RIESGOS/GUIA-EXTENSION (Parte 3)                  | documentos escritos; la anulación **no** está implementada (solo la guía)                                      |

Limitaciones conocidas: los datos personales se guardan sin cifrar en la base; el JSON malformado responde con el formato `problem+json` de la infraestructura base (no el de la sección 4.2); la numeración usa una secuencia global; los históricos son fixtures con precios sintéticos (supuesto S-2); no hay limitación de tasa ni rotación de llaves.
