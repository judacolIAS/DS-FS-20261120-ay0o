# Registro de decisiones — DS-FS-20261120-ay0o

Inicio: 17:35 (registrada por la persona evaluada) · Fin de la Parte 1: _pendiente: la registra la persona evaluada_ · Fin: _pendiente_

> Las horas no las completa la IA. Los resultados medidos están en la sección "Qué probé y qué no"; no hay cifras inventadas.

## Supuestos

| #   | Supuesto                                                                                                                                                                           | Por qué lo asumí                                                                                                     | Qué cambiaría si es falso                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| S-1 | `valorCatalogo` de la respuesta 201 = productos **más** ayudas de venta; `valorAyudasVenta` es la parte de ayudas.                                                                 | El ejemplo: 2 × 89.900 + 1 × 25.000 = 204.800 con `valorAyudasVenta` 25.000.                                         | Cambiar `respuestaDe` en `registrar-pedido.use-case.ts` (una línea) y su prueba.               |
| S-2 | Los datos históricos son **fixtures importados**; no se les aplica el pedido mínimo ni se validan contra el catálogo. Sus líneas llevan precios unitarios sintéticos.              | 18.640.000 / 412 ≈ 45.243 por pedido: con 4 líneas distintas del catálogo cada pedido costaría ≥ 103.400, imposible. | Si fueran pedidos reales con precios de catálogo, las cifras del enunciado no serían posibles. |
| S-3 | Los 412 pedidos de A-10587 tienen de 4 a 6 líneas (dentro de 4–8), distribuidas de forma determinista; 22 de ellos llevan una ayuda de venta (2 × AV-901 + 20 × AV-915 = 410.000). | Es la única combinación de AV-901/AV-915 que suma exactamente 410.000 con 22 líneas de ayuda.                        | Otro reparto de líneas no cambia ningún agregado.                                              |
| S-4 | El número de pedido es `C<nn>-<secuencia de 6 dígitos>` con **una secuencia global** (`pedido_secuencia_seq`); el ejemplo `C14-000413` es ilustrativo.                             | El seed ya consume 1–413 (A-10233 = 1, A-10587 = 2–413); el siguiente nuevo es `C14-000414`, sin colisiones.         | Una secuencia por campaña exigiría una tabla de contadores o una secuencia por campaña.        |
| S-5 | Solo existe la campaña C14-2026; otra campaña válida en formato responde 404 `CAMPANA_NO_ENCONTRADA`.                                                                              | El enunciado solo entrega datos de C14-2026.                                                                         | Agregar filas a `campana`, `producto_campana` y `escala_ganancia`.                             |
| S-6 | Redondeo de la ganancia: mitad hacia arriba al peso entero (`floor((valor × % + 50) / 100)`).                                                                                      | El enunciado exige pesos enteros pero no dice cómo redondear.                                                        | Cambiar `calcularGanancia` (función pura con pruebas de frontera).                             |
| S-7 | El ámbito de idempotencia es (campaña, `sub` de la líder, `Idempotency-Key`). Dos líderes pueden usar la misma clave sin interferir.                                               | Varias líderes comparten tableta; la clave solo debe proteger los reintentos de una misma persona.                   | Ampliar o reducir el índice único `ux_pedido_idempotencia`.                                    |
| S-8 | Una asesora inexistente responde 404 antes que 403 por zona (una líder puede saber que un código no existe, pero no ver datos de otra zona).                                       | El enunciado define 404 "asesora inexistente" y 403 "asesora de otra zona" sin precedencia.                          | Invertir el orden en `autorizarAsesora`.                                                       |
| S-9 | El código de asesora en la ruta/registro de acceso no se considera dato personal (la cédula, el celular y la cuenta sí).                                                           | El enunciado lista como datos personales solo cédula, celular y cuenta de pago.                                      | Enmascarar el código en el log de peticiones (`request-context.middleware.ts`).                |

## Decisiones

### D-01 Monolito modular por capas dentro de `src/pedidos`

- **Tema:** arquitectura
- **Contexto:** un solo corte vertical que será referencia del resto del portal; 30 min.
- **Alternativas consideradas:** (a) controlador + servicio único con TypeORM directo: lo más rápido, pero mezcla reglas con HTTP y con SQL y no se prueba sin base; (b) hexagonal completa con puertos/adaptadores por repositorio: más archivos y abstracciones sin variabilidad real; (c) capas `dominio` / `aplicacion` / `persistencia` / `http` en un módulo Nest.
- **Decisión:** (c). `dominio/politicas.ts` son funciones puras; dos casos de uso separados (registro y resumen); el controlador solo autentica, valida formato y delega.
- **Por qué:** permite probar las políticas sin Nest ni base de datos y deja un patrón copiable. No hay puertos porque no hay segunda implementación.
- **Consecuencias y trade-offs:** los casos de uso dependen de TypeORM (`DataSource`/`EntityManager`); aceptable en un monolito con una sola base.
- **Dónde se ve:** `apps/api/src/pedidos/*`.

### D-02 Dos entidades; líneas dentro del pedido como `jsonb`; datos de referencia sin entidad

- **Tema:** datos
- **Contexto:** "solo dos entidades: Asesora y Pedido; las líneas son parte del pedido; lista de precios y escala son datos de referencia".
- **Alternativas consideradas:** (a) tabla `pedido_linea` + `@OneToMany` (tercera entidad y un JOIN en cada resumen: justo lo que falló en C13); (b) `jsonb` con instantáneas dentro del pedido; (c) tablas de referencia como entidades.
- **Decisión:** (b) para líneas; tablas `campana`, `producto_campana`, `escala_ganancia` (clave por campaña) leídas con SQL parametrizado, sin entidad.
- **Por qué:** el agregado se lee y escribe completo, las líneas son inmutables y nunca se consultan por separado; el resumen no las toca porque los totales se precalculan.
- **Consecuencias y trade-offs:** no se puede consultar "producto X en pedidos" con integridad referencial en las líneas (solo con `jsonb`); se acepta porque el catálogo es por campaña y las líneas son un snapshot. Un `CHECK` limita 1–20 líneas.
- **Dónde se ve:** migración `1781000000000-PedidosCampana.ts`, `pedido.entity.ts`.

### D-03 Totales precalculados y agregado indexado para el resumen

- **Tema:** rendimiento
- **Contexto:** C13 se cayó por `pedido JOIN linea_pedido` con ~5.000 filas por resumen (INCIDENTE: se documenta en la Parte 3).
- **Alternativas consideradas:** (a) cargar pedidos y líneas en Node y sumar; (b) JOIN y SUM en SQL; (c) columnas `valor_productos` / `valor_ayudas_venta` por pedido + `SUM` sobre un índice que las incluye; (d) tabla de acumulados por asesora (actualizada en cada pedido).
- **Decisión:** (c): `ix_pedido_campana_asesora (campana, asesora_codigo) INCLUDE (valor_productos, valor_ayudas_venta)`.
- **Por qué:** 450 filas de índice por resumen, sin tocar el heap ni las líneas; (d) añadiría otra escritura y un invariante más que mantener sin necesitarlo todavía.
- **Consecuencias y trade-offs:** el total debe ser coherente con las líneas (se calcula en una sola función al registrar y hay `CHECK >= 0`); si el agregado creciera mucho, pasar a (d).
- **Dónde se ve:** `referencia.repository.ts#consumo`, migración, medición en "Qué probé".

### D-04 Bloqueo pesimista de la fila de la asesora y recálculo del cupo dentro de la transacción

- **Tema:** datos
- **Contexto:** dos pedidos de una asesora pueden llegar a la vez desde tabletas distintas; no se puede sobregirar el cupo.
- **Alternativas consideradas:** (a) validar fuera y confiar en un `CHECK`: el cupo depende de una suma, no de una columna; (b) aislamiento SERIALIZABLE con reintentos: correcto pero obliga a reintentar y complica; (c) `SELECT ... FOR UPDATE` sobre la asesora; (d) columna `cupo_consumido` con `UPDATE ... WHERE` condicional.
- **Decisión:** (c), y el cupo se recalcula con `SUM` después de obtener el bloqueo.
- **Por qué:** el invariante es por asesora; serializar por asesora no bloquea a las demás. (d) duplica estado.
- **Consecuencias y trade-offs:** pedidos de la misma asesora se serializan (medido: ver rendimiento); se bloquea la fila solo tras autorizar la zona, para que un llamador no autorizado no pueda retener el bloqueo.
- **Dónde se ve:** `registrar-pedido.use-case.ts`; pruebas de concurrencia en `pedidos.integration-spec.ts` (12 solicitudes simultáneas → 1 pedido; 12 → exactamente 4).

### D-05 Idempotencia con `Idempotency-Key`, huella canónica e índice único parcial

- **Tema:** patrón
- **Contexto:** un pedido registrado dos veces se factura dos veces; las tabletas pierden conexión y reintentan (C13: tickets de duplicados).
- **Alternativas consideradas:** (a) deduplicar por contenido: dos pedidos legítimos iguales serían rechazados (prohibido en el enunciado); (b) tabla aparte de claves con respuesta guardada; (c) columnas `idempotency_key` + `huella_solicitud` + `lider_sub` en `pedido` e índice único parcial.
- **Decisión:** (c). La huella es SHA-256 de {asesora, líneas ordenadas por producto}. Misma clave + misma huella → 201 original; misma clave + otra huella → 409 `CLAVE_IDEMPOTENCIA_REUTILIZADA`.
- **Por qué:** una sola transacción crea el pedido y la clave: no hay estado intermedio. La carrera de dos peticiones con la misma clave la resuelve el índice único: la perdedora responde como repetición.
- **Consecuencias y trade-offs:** sin el encabezado no hay deduplicación (el contrato publicado no lo exige); **los clientes deben enviarlo** para que un reintento incierto sea seguro. La repetición no tiene vencimiento (la clave vive con el pedido). La respuesta repetida se reconstruye del pedido guardado.
- **Dónde se ve:** `registrar-pedido.use-case.ts`, `ux_pedido_idempotencia`, bloque "idempotencia" de las pruebas.

### D-06 La repetición se evalúa después de autenticar y autorizar la zona, antes del mínimo y del cupo

- **Tema:** seguridad
- **Contexto:** una repetición no debe fallar por cupo (ya consumido por el pedido original) ni saltarse la autorización.
- **Alternativas consideradas:** buscar la clave antes de todo (permitiría reproducir pedidos de otra zona); evaluar mínimo/cupo primero (rechazaría repeticiones legítimas).
- **Decisión:** orden: token → formato → campaña → asesora/zona → bloqueo → repetición → catálogo → mínimo → cupo → insertar.
- **Por qué:** ver contexto. Probado: repetición con cupo agotado devuelve 201; repetición desde otra zona devuelve 403.
- **Consecuencias y trade-offs:** una repetición toma el bloqueo de la fila brevemente.
- **Dónde se ve:** pruebas "la repetición sigue devolviendo 201…" y "…también exige zona…".

### D-07 JWT HS256 verificado a mano con `node:crypto`

- **Tema:** seguridad
- **Contexto:** la autenticación real no se implementa; solo se verifica `Authorization: Bearer <JWT HS256>` con llave en variable de entorno.
- **Alternativas consideradas:** `jsonwebtoken` / `@nestjs/jwt` (dependencia más, superficie de configuración para aceptar `none`/algoritmos) o verificación propia de ~60 líneas.
- **Decisión:** verificación propia: exige `alg` exactamente `HS256`, firma con comparación de tiempo constante, `exp` obligatorio y futuro, `sub` no vacío, `zona` con formato `Z-nnn`; rol distinto de `lider` → 403; cualquier otra falla → 401 genérico. Los tokens de prueba se generan con `pnpm token:lider` (no hay API de login).
- **Por qué:** el contrato es mínimo y fijo; menos dependencias; todos los casos hostiles están probados (llave ajena, alterado, vencido, `none`, HS512).
- **Consecuencias y trade-offs:** sin rotación de llaves ni `kid`, sin `iss`/`aud`; aceptable para este corte, se anota como riesgo. La zona autorizada sale **solo** del claim firmado, nunca del cliente.
- **Dónde se ve:** `auth/jwt-hs256.ts`, `auth/lider.guard.ts`, `generar-token.cli.ts`.

### D-08 Secreto JWT por variable de entorno, obligatoria y validada

- **Tema:** seguridad
- **Contexto:** "ningún secreto en el código".
- **Alternativas consideradas:** valor por defecto de desarrollo (queda en Git y termina en producción), secreto aleatorio por arranque (rompe el script de tokens).
- **Decisión:** `JWT_SECRET` (≥ 32 caracteres) requerido por Joi en todos los entornos; `.env.example` lo deja vacío; las pruebas generan una llave aleatoria por proceso; CI usa un valor desechable documentado como no secreto.
- **Por qué:** fallar al arrancar es mejor que arrancar con una llave conocida.
- **Consecuencias y trade-offs:** hasta el comando de migraciones exige la variable (usa la misma validación de entorno).
- **Dónde se ve:** `env.validation.ts`, `.env.example`, `set-test-env.ts`.

### D-09 Contrato de error propio por controlador, sin tocar el filtro global

- **Tema:** diseño
- **Contexto:** el enunciado fija `{codigo, mensaje, campos[]}`; la base usa RFC 9457 (`problem+json`).
- **Alternativas consideradas:** cambiar el filtro global (rompe contratos y pruebas existentes); un filtro específico de los endpoints de pedidos.
- **Decisión:** `ErroresContratoFilter` a nivel del controlador; mapea `ErrorNegocio` (código → estado) y los 400 del `ValidationPipe` (`lineas.1.cantidad` → `lineas[1].cantidad`); errores inesperados → 500 genérico `ERROR_INTERNO`, sin detalles.
- **Por qué:** cumple el contrato y reutiliza validación/logging globales.
- **Consecuencias y trade-offs:** un JSON malformado se detecta antes de llegar al controlador y responde con el formato `problem+json` de la base (limitación documentada). Los códigos de error son `FORMATO_INVALIDO`, `NO_AUTENTICADO`, `ROL_NO_PERMITIDO`, `ZONA_NO_PERMITIDA`, `CAMPANA_NO_ENCONTRADA`, `ASESORA_NO_ENCONTRADA`, `PRODUCTO_NO_ENCONTRADO`, `CUPO_INSUFICIENTE`, `CLAVE_IDEMPOTENCIA_REUTILIZADA`, `PEDIDO_MINIMO_NO_ALCANZADO`.
- **Dónde se ve:** `http/errores.filter.ts`.

### D-10 Enteros en COP, ganancia redondeada de forma determinista

- **Tema:** diseño
- **Contexto:** "montos en pesos enteros"; la ganancia (35 % de valores enteros) puede tener fracción.
- **Alternativas consideradas:** `numeric`/decimales (innecesario), `Math.round` de punto flotante (riesgo de errores binarios), truncar (sesgo hacia abajo).
- **Decisión:** columnas `integer`; `calcularGanancia = floor((valor × porcentaje + 50) / 100)` con aritmética entera (mitad hacia arriba). Máximo teórico del dominio (≈ 2,1 × 10^9 × 35) cabe en un `number` seguro.
- **Por qué:** determinista y probado en las fronteras (…,5 sube; …,2 baja).
- **Consecuencias y trade-offs:** `integer` de PostgreSQL limita cada pedido/acumulado a 2.147.483.647 (muy por encima de cualquier cupo del enunciado).
- **Dónde se ve:** `politicas.ts`, `politicas.spec.ts`.

### D-11 Privacidad: DTOs explícitos, enmascaramiento, `no-store`, registros sin datos personales

- **Tema:** seguridad
- **Contexto:** Ley 1581 de 2012; la líder solo necesita los 4 últimos dígitos.
- **Alternativas consideradas:** devolver la entidad y ocultar campos (un campo nuevo se filtraría solo); cifrar en reposo (fuera de alcance).
- **Decisión:** el resumen se construye campo por campo; `cedula` y `cuentaPago` salen como `XXXX` + 4 dígitos; el celular no se expone; `Cache-Control: no-store` en éxito y error; los registros no incluyen cuerpos, cabeceras, tokens ni datos personales (el middleware ya registraba solo método, ruta, estado y duración).
- **Por qué:** minimiza la exposición por construcción. Probado que el cuerpo no contiene celular ni cédula completa y que las claves del JSON son exactamente las del contrato.
- **Consecuencias y trade-offs:** cédula, celular y cuenta se guardan **en claro** en la base (cifrado a nivel de columna queda como mejora). La ruta del log contiene el código de asesora (S-9).
- **Dónde se ve:** `resumen-asesora.use-case.ts`, `enmascararUltimosCuatro`, pruebas de privacidad.

### D-12 Numeración generada por la base de datos

- **Tema:** datos
- **Contexto:** `MAX+1` produce duplicados bajo concurrencia.
- **Alternativas consideradas:** `MAX+1` con bloqueo de tabla (serializa todo), UUID (no cumple `C14-000413`), secuencia + columna generada.
- **Decisión:** `secuencia` con `nextval` y `numero` como columna `GENERATED ... STORED` y `UNIQUE`.
- **Por qué:** sin carreras; los huecos por pedidos revertidos son aceptables (la numeración no tiene que ser contigua).
- **Consecuencias y trade-offs:** secuencia global, no por campaña (S-4).
- **Dónde se ve:** migración; prueba de 12 pedidos simultáneos con números distintos.

### D-13 Seed determinista dentro de una transacción

- **Tema:** datos
- **Contexto:** el script debe generar los datos de 4.1 incluidos los 412 pedidos, de forma repetible.
- **Alternativas consideradas:** datos aleatorios con semilla (opaco), SQL estático (352 filas ilegibles), generación pura y determinista.
- **Decisión:** `pedidosHistoricosA10587()` es una función pura (sin azar ni reloj); `sembrar()` trunca y recrea todo en una transacción y reinicia la secuencia; el CLI se niega con `NODE_ENV=production` y, en modo test, verifica que la base termine en `_test`.
- **Por qué:** repetible, verificable (las pruebas comprueban 412 pedidos, 18.640.000 y 410.000).
- **Consecuencias y trade-offs:** `pnpm db:seed` **borra** los datos de negocio de la base a la que apunta (documentado).
- **Dónde se ve:** `database/seed/*`.

### D-14 Pruebas de integración con PostgreSQL real y transacciones concurrentes reales

- **Tema:** pruebas
- **Contexto:** el riesgo principal (sobregiro, duplicados) solo existe con una base real.
- **Alternativas consideradas:** mocks del repositorio (no prueban bloqueos ni constraints), `pg-mem` (no implementa `FOR UPDATE`).
- **Decisión:** reutilizar la infraestructura aislada (`assessment_test`, protegida) y sembrar antes de cada prueba; las carreras son peticiones HTTP concurrentes reales (`Promise.all`).
- **Por qué:** ver contexto. Se comprobó además que las pruebas de concurrencia ejercen el bloqueo (1 de 12 pasa).
- **Consecuencias y trade-offs:** más lentas que las unitarias (~segundos).
- **Dónde se ve:** `test/integration/pedidos.integration-spec.ts`.

### D-15 Medición de rendimiento reproducible, sin afirmar el objetivo de 1.200 tabletas

- **Tema:** rendimiento
- **Contexto:** objetivo p95 ≤ 300 ms (resumen, 450 pedidos) y ≤ 500 ms (registro) con 1.200 tabletas.
- **Alternativas consideradas:** herramienta externa (autocannon/k6: dependencia más), script propio con `fetch` y concurrencia controlada.
- **Decisión:** `pnpm perf`: levanta la API real sobre la base `_test`, siembra, deja a A-10587 con 450 pedidos y mide por HTTP; imprime entorno, carga y percentiles.
- **Por qué:** reproducible con un comando y honesto sobre su alcance.
- **Consecuencias y trade-offs:** una sola máquina, cliente y servidor compartiendo CPU, sin red real ni 1.200 conexiones; **no demuestra** el objetivo de producción.
- **Dónde se ve:** `apps/api/test/perf/medir-rendimiento.ts`.

### D-16 Lo que decidí no hacer

- **Tema:** otro
- Sin Redis, CQRS, colas, microservicios, endpoints extra, API de autenticación ni caché de resumen (el agregado indexado cumple en la medición local).
- Sin `Retry-After`/limitación de tasa (el módulo `@nestjs/throttler` ya está como dependencia pero no se configuró: queda como riesgo).
- Sin cifrado de columnas personales ni rotación de llaves JWT.
- Sin migrar el contrato de errores del analizador de JSON.

## Qué probé y qué no

**Probado (ejecutado):** pruebas unitarias de políticas (frontera de escala, redondeo, mínimo, cupo, huella, máscara), del JWT (llave, alteración, vencimiento, `none`, HS512, claims) y del mapeo de campos; 37 pruebas de integración nuevas contra PostgreSQL real (seed y resúmenes de ambas asesoras, 401/403/404/400/409/422, idempotencia incluida la carrera, sobregiro concurrente, reversión), más las 31 de la base.
**Medido** (`pnpm perf`, 17:48 hora local, Node 26.15, Windows 11, 16 CPU, 31 GiB, PostgreSQL 17 en Docker en la misma máquina, pool 10): resumen de A-10587 con 450 pedidos, 2.000 peticiones, concurrencia 50 → p50 94 ms, **p95 165 ms**, p99 212 ms, máx 271 ms, 475 rps; registro, 300 peticiones, concurrencia 20, una sola asesora (peor caso por el bloqueo) → p50 143 ms, **p95 189 ms**, p99 200 ms, 130 rps. Es una medición local de una ejecución; **no** prueba el objetivo con 1.200 tabletas.
**No probado / pendiente:** carga real de 1.200 clientes y red; pérdida de conexión; revisión de accesibilidad (Parte 2); lectura de los datos personales en reposo; rotación de llaves; migración sobre datos existentes distintos del seed.

## Lo que dejé fuera y por qué

Partes 2 y 3 (interfaz e INCIDENTE/RIESGOS/GUIA-EXTENSION): fuera del alcance de este bloque de 30 minutos.

## Si tuviera más tiempo

- Medir con un generador externo y 1.200 conexiones, y repetir la medición varias veces.
- Cifrar cédula/celular/cuenta, rotación de llaves (`kid`) y `iss`/`aud`.
- Limitar la tasa por líder y registrar métricas de bloqueo de fila.
- Normalizar el error de JSON malformado al contrato de la sección 4.2.
