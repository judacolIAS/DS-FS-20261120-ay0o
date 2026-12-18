# Registro de decisiones — DS-FS-20261120-ay0o

Inicio: 17:35 (registrada por la persona evaluada) 

Fin de la Parte 1: _17:56 pm_

Fin de la Parte 2: _19:10 pm_

Fin de la Parte 3: _19:22 pm_

> Las horas no las completa la IA. Los resultados medidos están en la sección "Qué probé y qué no"; no hay cifras inventadas.

## Supuestos

| #    | Supuesto                                                                                                                                                                           | Por qué lo asumí                                                                                                     | Qué cambiaría si es falso                                                                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| S-1  | `valorCatalogo` de la respuesta 201 = productos **más** ayudas de venta; `valorAyudasVenta` es la parte de ayudas.                                                                 | El ejemplo: 2 × 89.900 + 1 × 25.000 = 204.800 con `valorAyudasVenta` 25.000.                                         | Cambiar `respuestaDe` en `registrar-pedido.use-case.ts` (una línea) y su prueba.               |
| S-2  | Los datos históricos son **fixtures importados**; no se les aplica el pedido mínimo ni se validan contra el catálogo. Sus líneas llevan precios unitarios sintéticos.              | 18.640.000 / 412 ≈ 45.243 por pedido: con 4 líneas distintas del catálogo cada pedido costaría ≥ 103.400, imposible. | Si fueran pedidos reales con precios de catálogo, las cifras del enunciado no serían posibles. |
| S-3  | Los 412 pedidos de A-10587 tienen de 4 a 6 líneas (dentro de 4–8), distribuidas de forma determinista; 22 de ellos llevan una ayuda de venta (2 × AV-901 + 20 × AV-915 = 410.000). | Es la única combinación de AV-901/AV-915 que suma exactamente 410.000 con 22 líneas de ayuda.                        | Otro reparto de líneas no cambia ningún agregado.                                              |
| S-4  | El número de pedido es `C<nn>-<secuencia de 6 dígitos>` con **una secuencia global** (`pedido_secuencia_seq`); el ejemplo `C14-000413` es ilustrativo.                             | El seed ya consume 1–413 (A-10233 = 1, A-10587 = 2–413); el siguiente nuevo es `C14-000414`, sin colisiones.         | Una secuencia por campaña exigiría una tabla de contadores o una secuencia por campaña.        |
| S-5  | Solo existe la campaña C14-2026; otra campaña válida en formato responde 404 `CAMPANA_NO_ENCONTRADA`.                                                                              | El enunciado solo entrega datos de C14-2026.                                                                         | Agregar filas a `campana`, `producto_campana` y `escala_ganancia`.                             |
| S-6  | Redondeo de la ganancia: mitad hacia arriba al peso entero (`floor((valor × % + 50) / 100)`).                                                                                      | El enunciado exige pesos enteros pero no dice cómo redondear.                                                        | Cambiar `calcularGanancia` (función pura con pruebas de frontera).                             |
| S-7  | El ámbito de idempotencia es (campaña, `sub` de la líder, `Idempotency-Key`). Dos líderes pueden usar la misma clave sin interferir.                                               | Varias líderes comparten tableta; la clave solo debe proteger los reintentos de una misma persona.                   | Ampliar o reducir el índice único `ux_pedido_idempotencia`.                                    |
| S-8  | Una asesora inexistente responde 404 antes que 403 por zona (una líder puede saber que un código no existe, pero no ver datos de otra zona).                                       | El enunciado define 404 "asesora inexistente" y 403 "asesora de otra zona" sin precedencia.                          | Invertir el orden en `autorizarAsesora`.                                                       |
| S-9  | El código de asesora en la ruta/registro de acceso no se considera dato personal (la cédula, el celular y la cuenta sí).                                                           | El enunciado lista como datos personales solo cédula, celular y cuenta de pago.                                      | Enmascarar el código en el log de peticiones (`request-context.middleware.ts`).                |
| S-10 | Los productos se distinguen de las ayudas de venta en pantalla por el prefijo `AV-` (no hay endpoint de catálogo).                                                                 | El contrato no entrega el catálogo y no se permiten endpoints extra.                                                 | Se consultaría el tipo real desde un endpoint de catálogo.                                     |
| S-11 | Las líderes usan tokens externos pegados en la pantalla (sin proveedor de autenticación).                                                                                          | El enunciado fija JWT firmados y prohíbe un proveedor nuevo.                                                         | Se integraría el flujo real de inicio de sesión.                                               |
| S-12 | El modelo de carga (reflexión media 30 s, 15 % escrituras) es mío.                                                                                                                 | El enunciado da 1.200 tabletas activas pero no la frecuencia de uso.                                                 | Se recalibraría `PERF_REFLEXION_S` / `PERF_PROPORCION_ESCRITURA`.                              |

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
- **Decisión:** `pnpm perf` (revisado en la Parte 2): siembra la semilla **intacta** (A-10587 = 412 pedidos) y crea una **fixture aislada** (A-90001, empresaria con exactamente 450 pedidos + 200 asesoras de escritura con cupo máximo, `fixture-rendimiento.ts`). Fase 1: modelo abierto de **1.200 tabletas activas** con reflexión exponencial de media 30 s, 85 % GET / 15 % POST, 60 s (≈ 40 peticiones/s teóricas); las tabletas activas no son peticiones simultáneas (se informa el máximo simultáneo observado). Fase 2: saturación con 50 simultáneas. El programa falla si algún GET no es 200 o algún POST no es 201 (así no se miden rechazos por cupo) o si los pedidos creados no cuadran con los 201.
- **Por qué:** reproducible con un comando y honesto sobre su alcance.
- **Consecuencias y trade-offs:** una sola máquina, cliente y servidor compartiendo CPU, sin red real ni 1.200 conexiones; **no demuestra** el objetivo de producción.
- **Supuestos del modelo (míos, no del enunciado):** reflexión media 30 s, 15 % de escrituras, escrituras repartidas en 200 asesoras (con `PERF_ASESORAS_ESCRITURA=1` se mide el peor caso de bloqueo de fila, no ejecutado en el registro de abajo).
- **Dónde se ve:** `apps/api/test/perf/{medir-rendimiento,fixture-rendimiento}.ts`.

### D-16 Lo que decidí no hacer

- **Tema:** otro
- Sin Redis, CQRS, colas, microservicios, endpoints extra, API de autenticación ni caché de resumen (el agregado indexado cumple en la medición local).
- Sin `Retry-After`/limitación de tasa (el módulo `@nestjs/throttler` ya está como dependencia pero no se configuró: queda como riesgo).
- Sin cifrado de columnas personales ni rotación de llaves JWT.
- Sin migrar el contrato de errores del analizador de JSON.

### D-17 Pantalla "Pedido de campaña": reutilizar la infraestructura web y no tocar el cliente HTTP más de lo necesario

- **Tema:** diseño frontend
- **Alternativas:** (a) cliente `fetch` propio para la feature; (b) extender `apiRequest`.
- **Decisión:** (b): se añadieron `headers` opcionales y la lectura del contrato de errores `{codigo, mensaje, campos[]}` (con `problem+json` como respaldo) en `apps/web/src/shared/api/{client,api-error}.ts`. Cambios aditivos; las 59 pruebas web previas siguen pasando.
- **Dónde:** `apps/web/src/features/pedido-campana/` (`api.ts`, `esquema.ts`, `errores.ts`, `pedido-campana-page.tsx`); ruta `/pedido-campana` en `apps/web/src/app/router.tsx`.
- **Trade-off:** no hay enlace en el menú superior. Añadirlo hacía envolver el menú en móvil y rompía la línea base visual de Windows (comprobado: 1 diferencia en `system-status-mobile`); no regeneré líneas base, así que la pantalla se abre en `/pedido-campana`. Si se quiere en el menú hay que revisar y regenerar esa imagen.

### D-18 Sesión de prueba solo en memoria

- **Tema:** seguridad/privacidad
- **Decisión:** la líder pega un JWT generado fuera (`pnpm --silent token:lider --zona Z-112`). Token, resumen (caché de TanStack Query bajo la raíz `pedido-campana`), borrador y envío pendiente viven únicamente en estado de React: nada en `localStorage`, `sessionStorage`, cookies ni consola. `cerrarSesion` aborta las peticiones en vuelo (`AbortController`), cancela y elimina las consultas, borra el token y cambia la "época" para desmontar el formulario (descarta el borrador). Un 401 hace lo mismo con un mensaje. 403 de zona se muestra como error sin datos.
- **Consecuencia aceptada (trade-off):** cerrar o recargar la pestaña, cerrar sesión o salir de la pantalla **descarta el borrador y cualquier envío pendiente**. Es deliberado por la tableta compartida: se prefiere perder un borrador a dejar datos personales en el dispositivo. Un pedido cuyo envío quedó incierto y se pierde al recargar puede estar registrado en el servidor: la líder debe consultar el resumen (contador de pedidos) antes de repetirlo.
- **Dónde:** `sesion.tsx`, `sesion-contexto.ts`, `iniciar-sesion-form.tsx`.

### D-19 Envío con intención + clave de idempotencia y estado "incierto"

- **Tema:** conectividad/idempotencia
- **Alternativas:** `useMutation` con `retry`; cola con persistencia (descartada por D-18); máquina de estados propia.
- **Decisión:** `use-envio-pedido.ts`. Una intención = una `crypto.randomUUID()` + una solicitud congelada. Fallo de red, tiempo agotado, 408/429/5xx o respuesta ilegible → estado **incierto**: el borrador se bloquea, se conserva la misma clave y solicitud, y se reintenta (a) a mano con "Reintentar ahora", (b) automáticamente con espera creciente 2-4-8-16-30 s (acotado, ≈60 s; no se encadenan reintentos inmediatos; solo con `navigator.onLine`), (c) un intento inmediato cuando vuelve la conexión. Nunca se genera clave nueva para reintentar. Un 4xx de negocio (409/422/400/403/404) resuelve la intención: el siguiente envío usa clave nueva. El doble clic se ignora con un candado (`enCurso`). Los resultados se descartan si la sesión se cerró mientras tanto.
- **Resumen:** sin `refetchInterval`, `refetchOnWindowFocus` ni `refetchOnReconnect`, `staleTime: Infinity`; tras el 201 se invalida la consulta una vez (un GET).
- **Límite conocido:** después de agotar los automáticos solo queda el reintento manual; no hay Retry-After del servidor.

### D-20 Productos frente a ayudas de venta y formato de pesos

- **Decisión:** no existe endpoint de catálogo (D-16), así que la distinción en pantalla se basa en el prefijo `AV-` (misma regla de formato que el servidor); la etiqueta es solo informativa, el servidor sigue siendo la fuente de verdad. Los valores se calculan en enteros y se muestran con `Intl` `es-CO`/COP sin decimales (`formato.ts`). Los códigos de producto se normalizan (recortar y mayúsculas) antes de validar.

### D-21 Semilla en la base E2E

- **Decisión:** `prepareE2eDatabase` recibe la semilla como parámetro y `prepare-e2e-database.ts` le pasa `sembrar` (el `playwright.config.ts` importa el módulo y no debe cargar entidades TypeORM). Las pruebas E2E firman sus tokens con `firmarJwt` y `JWT_SECRET` de `.env`. Para que los navegadores en paralelo no se pisen, cada proyecto registra con su propia asesora (chromium A-20941, chrome A-20977, msedge A-10587, firefox A-11002); A-10233 solo se lee.

### D-22 Revisión de brechas de requisitos (después de la Parte 2)

- **Ya estaba implementado:** idempotencia por clave en servidor (carrera incluida) y en cliente (clave única por intención, estado incierto, sin claves nuevas al reintentar), sin sondeo, reintentos acotados 2-4-8-16-30 s, cierre de sesión que borra caché/borrador/token y aborta peticiones, enmascaramiento en la API, axe en varios estados.
- **Corregido/añadido:** (1) fixture de rendimiento aislada con 450 pedidos y modelo de 1.200 tabletas con tiempo de reflexión (antes se insertaban 38 pedidos extra en A-10587, mezclando semilla y medición, y se medía con concurrencia fija); (2) pruebas de integración de "respuesta perdida" (un solo pedido, cupo descontado una vez: 304.700) y de dos pedidos intencionales idénticos con claves distintas (dos pedidos, 609.400), y de que ninguna asesora sembrada expone cédula/celular/cuenta completos ni en errores; (3) pruebas de componente con temporizadores simulados: 120 s sin conexión conservan el borrador, sin GET de resumen, sin POST sin conexión y como máximo 5 reintentos automáticos espaciados, mismos clave y solicitud; edición bloqueada mientras el envío está pendiente; otra líder no ve rastros; cierre de sesión con POST en vuelo; (4) E2E: privacidad en red/DOM/almacenamiento/consola, otra líder tras cerrar sesión, axe con datos / error local / error del servidor (producto inexistente) / registro exitoso, foco y asociación de errores, flujo solo con teclado, y 125 s reales sin conexión (solo chromium); (5) tras un registro exitoso el foco pasa al aviso `role="status"` (el botón enviado se deshabilita y perdía el foco); (6) comando raíz `pnpm test:negocio`; (7) el texto de uso del generador de tokens citaba el comando `pnpm token`, que no existe.
- **Decisión sobre "evitar duplicados al editar un envío pendiente":** el borrador, la búsqueda y el envío se bloquean mientras hay un envío en curso o incierto; la única salida del estado incierto es reintentar la **misma** intención. No se ofrece "editar y reenviar" porque una clave distinta con otra carga podría duplicar un pedido ya confirmado. Trade-off: si la líder se equivocó en el borrador, debe esperar el resultado y registrar uno nuevo.
- **E2E:** `prepare-e2e-database.ts` sube el cupo de A-11002 y crea A-80001..A-80005 solo en la base E2E (el cupo de semilla 220.000 no alcanza para varios pedidos de prueba y los conteos de pruebas en paralelo se pisaban).
- **Registros y artefactos revisados:** el filtro de errores registra método, ruta sin consulta, requestId y nombre del error (nunca cuerpo, cabeceras ni token); `test-results/api.log` de una corrida real no contiene cédulas, celulares, cuentas, nombres ni JWT (búsqueda ejecutada). Los `trace.zip` de Playwright de pruebas fallidas **sí** contienen el JWT de prueba y respuestas (enmascaradas): no se suben fuera ni se versionan (`test-results` ignorado), y el secreto de CI es desechable. Los diagnósticos del navegador no imprimen datos personales (prueba E2E); `console.error` de los límites de error solo recibe el objeto de error.

### D-23 Parte 3: documentos de incidente, riesgos y extensión

- **Tema:** proceso
- **Contexto:** el enunciado pide INCIDENTE.md, RIESGOS.md y GUIA-EXTENSION.md con evidencia.
- **Alternativas consideradas:** (a) texto genérico sobre "buenas prácticas": rápido pero no demuestra nada; (b) citar cada línea del registro de 30 líneas y atar cada prevención a un archivo y a una prueba ejecutada; (c) implementar la anulación como prueba de concepto: excede el pedido ("no implementes la anulación") y el tiempo.
- **Decisión:** (b); en la guía, la anulación se deja como diseño con criterios de aceptación y pruebas de frontera, y las decisiones de negocio abiertas quedan marcadas **[Confirmar]**.
- **Por qué:** la evaluación pide causa raíz en la capa correcta con las líneas que la prueban, y que una persona nueva extienda el corte sin ayuda.
- **Consecuencias y trade-offs:** del incidente solo conozco el registro: lo que no está en él (gateway, esquema real del portal anterior) está marcado como inferencia. La medición local no verifica 1.200 tabletas (R-04).
- **Dónde se ve:** `INCIDENTE.md`, `RIESGOS.md`, `GUIA-EXTENSION.md`.

## Qué probé y qué no

**Probado (ejecutado):** pruebas unitarias de políticas (frontera de escala, redondeo, mínimo, cupo, huella, máscara), del JWT (llave, alteración, vencimiento, `none`, HS512, claims) y del mapeo de campos; 37 pruebas de integración nuevas contra PostgreSQL real (seed y resúmenes de ambas asesoras, 401/403/404/400/409/422, idempotencia incluida la carrera, sobregiro concurrente, reversión), más las 31 de la base.
**Medido** (`pnpm perf` revisado, una sola ejecución local; Node 26.15, Windows 11, 16 CPU, 31 GiB, PostgreSQL en Docker en la misma máquina, pool 10, cliente y servidor en el mismo proceso). Fase 1, 1.200 tabletas activas, 60 s, 3.014 peticiones, 50,2 peticiones/s observadas (la teórica es 40: el arranque escalonado uniforme concentra peticiones al inicio), **máximo 8 simultáneas**: GET resumen de A-90001 (450 pedidos) 2.579 respuestas 200 → p50 9,1 ms, **p95 16,7 ms**, p99 26,2 ms, máx 90,7 ms; POST registro 435 respuestas 201 → p50 19,2 ms, **p95 36,9 ms**, p99 66,3 ms, máx 119,7 ms. Fase 2, saturación con 50 simultáneas: GET 2.000 → p95 127,9 ms (524 rps); POST 300 → p95 187,1 ms (310 rps). **0 errores, 0 rechazos por cupo (409)**; pedidos antes 863 → después 1.598 = +735 = suma de los 201. Ambos p95 quedan bajo 300/500 ms en esta máquina. **No verificado:** capacidad real con 1.200 tabletas en red, otra máquina para la base, el peor caso de una sola asesora con muchos POST concurrentes (las pruebas de concurrencia de integración cubren su corrección, no su latencia), ni repetibilidad (una ejecución; sin intervalos de confianza).
**Parte 2 y revisión de brechas (ejecutado, versión final):** `pnpm check` código 0 (87 unitarias de API, 87 de web —de ellas 28 de la pantalla—, 7 de herramientas, lint, formato, tipos y build); `pnpm test:integration` 73 pruebas pasan (incluidas respuesta perdida con cupo descontado una vez, claves distintas con contenido idéntico, privacidad de las 5 asesoras); Playwright con chromium, Chrome, Edge, Firefox, móvil (Pixel 7) y visual: 156 pasaron, 11 omitidas, 1 falló (la prueba axe de registro en Firefox por exceder 30 s bajo carga paralela) y 1 quedó sin ejecutar por ser serial; se subió el tiempo de esa prueba a 90 s y las dos specs `pedido-campana*` se repitieron en Firefox y chromium: 11 pasaron, 1 omitida. No repetí toda la suite después de ese único cambio de tiempo máximo. Cubre: resumen enmascarado, zona ajena, validación, registro con un solo GET de refresco, respuesta perdida con misma clave, privacidad en red/DOM/almacenamiento/consola, cierre de sesión y otra líder, 125 s reales sin conexión (solo chromium), axe en estados con datos/error local/error del servidor/éxito/sin conexión/tablet 834×1112, flujo solo con teclado. Un fallo real de contraste lo detectó axe y se corrigió. **Comando único `pnpm test:negocio`** (ejecutado al final): unitarias 87+87 y integración 73 pasaron; en el tramo E2E falló 1 prueba (respuesta perdida en chromium) por una condición de carrera **de la propia prueba** (`route.abort` sobre una ruta ya cerrada), no del producto; la corregí (la captura del error) y repetí `pedido-campana.spec` en chromium, Chrome, Edge y Firefox dos veces: 32 pasaron cada vez. **No repetí `test:negocio` completo tras esa corrección.**
**No probado / pendiente:** carga real de 1.200 clientes y red; reintentos automáticos completos durante una caída real (con red caída solo se verificó que no hay solicitudes; los reintentos con espera creciente se verificaron con temporizadores simulados); revisión manual de teclado/lector de pantalla y contraste fuera de axe (axe no demuestra cumplimiento WCAG); Edge/Chrome solo con los canales instalados localmente; lectura de los datos personales en reposo; rotación de llaves; migración sobre datos existentes distintos del seed.

## Lo que dejé fuera y por qué

- La **anulación de pedidos** no está implementada (solo se pidió la guía `GUIA-EXTENSION.md`).
- Cifrado de datos personales en reposo, cierre de sesión por inactividad, `statement_timeout` y limitación de tasa (ver `RIESGOS.md`).
- Revisión manual con lector de pantalla y pruebas en dispositivos físicos.

## Si tuviera más tiempo

- Medir con un generador externo y 1.200 conexiones, y repetir la medición varias veces.
- Cifrar cédula/celular/cuenta, rotación de llaves (`kid`) y `iss`/`aud`.
- Limitar la tasa por líder y registrar métricas de bloqueo de fila.
- Normalizar el error de JSON malformado al contrato de la sección 4.2.
