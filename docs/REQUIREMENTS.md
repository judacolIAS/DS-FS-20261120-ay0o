# Business requirements

Status: **awaiting the assessment specification.** No business requirement exists in this repository and none may be invented.

When the specification is supplied, paste it verbatim below, then derive the table in `docs/ASSESSMENT.md` (IDs `R-01`, `R-02`, ...) with the `analyze-requirements` skill.

## Specification (verbatim)

_Not yet provided._

## Ambiguities and assumptions

| #   | Ambiguity | Reversible default chosen | Confirmed by human? |
| --- | --------- | ------------------------- | ------------------- |


# Prueba técnica — Desarrollador de Software (full-stack) — DS-FS-20261120-ay0o

## 1. Antes de empezar

- Tienes 120 minutos desde que abres este documento. Registra en DECISIONES.md la hora de inicio, la hora en que terminaste la Parte 1 y la hora de fin.
- Lee todo el enunciado antes de empezar. Las tres partes son obligatorias.
- Tiempo sugerido: Parte 1 30 min · Parte 2 25 min · Parte 3 20 min · DECISIONES.md 12 min.
- Si el tiempo no alcanza, trabaja en este orden: Parte 1, Parte 2, Parte 3. Entrega lo que tengas y explica en DECISIONES.md qué faltó y cómo lo resolverías.
- No se espera: más de un corte vertical; diseño visual propio de alta fidelidad; despliegue en la nube; integración con proveedores reales de autenticación; más endpoints, pantallas o entidades de los indicados.
- Si algo es ambiguo, no preguntes: decide, documenta el supuesto en DECISIONES.md y sigue.
- Se valora la solución más adecuada para el contexto descrito: rendimiento, seguridad, mantenibilidad y buenas prácticas. Que funcione no basta.

## 2. Contexto de negocio

Belleza Andina S.A.S. vende cosméticos y artículos para el hogar por catálogo en Colombia. Tiene 52.000 asesoras independientes activas en 610 zonas, cada una a cargo de una líder zonal. El año tiene 18 campañas de tres semanas, cada una con su lista de precios. La asesora compra a precio de catálogo, revende y recibe una ganancia según el valor acumulado de sus pedidos en la campaña. Las empresarias registran pedidos a nombre de su grupo y llegan a 450 pedidos por campaña. El 70 % de los pedidos de una campaña entra en sus últimas 48 horas.

Las líderes registran los pedidos en el Portal Líder desde tabletas que la compañía deja en cada oficina de zona y lleva a las reuniones de campaña en los municipios; varias líderes usan la misma tableta durante el día. Un pedido registrado dos veces se factura y despacha dos veces, y la asesora lo devuelve a su costo.

En el cierre de la campaña C13-2026 el portal actual falló durante horas. Se decidió construir de nuevo el registro de pedidos como un corte vertical que será la referencia del resto del portal.

## 3. Objetivo

Construir el corte vertical de registro de pedidos de la campaña C14-2026 (API, persistencia y pantalla de la líder) con el cálculo correcto de la ganancia y del cupo, protección de los datos personales de las asesoras y un análisis del incidente de C13-2026 que evite repetirlo.

## 4. Datos iniciales y glosario

Estos son los únicos insumos de la prueba. No necesitas buscar información externa.

### 4.1 Datos de ejemplo

Asesoras (CSV):

```csv
codigo,nombre,cedula,celular,cuenta_pago,zona,tipo,cupo_credito,saldo_pendiente
A-10233,Luz Marina Ospina Gil,43871245,3104528871,Bancolombia ahorros 61200457710,Z-112,asesora,900000,0
A-10587,Yuliana Restrepo Mesa,1036654821,3017764120,Davivienda ahorros 488102339045,Z-112,empresaria,25000000,1250000
A-11002,Diana Patricia Cano,32558190,3152290034,Nequi 3152290034,Z-112,asesora,400000,180000
A-20941,Sandra Milena Ríos,1017223390,3006617745,Bancolombia ahorros 61288830125,Z-207,asesora,700000,0
A-20977,Martha Lucía Vélez,42998761,3128840092,BBVA ahorros 0013055871,Z-207,empresaria,5000000,0
```

Lista de precios de la campaña C14-2026 (CSV):

```csv
codigo,descripcion,tipo,precio_catalogo
P-3301,Fragancia Brisa 50 ml,producto,89900
P-3315,Crema corporal avena 400 ml,producto,32500
P-3420,Labial mate larga duración,producto,27900
P-3488,Set ollas antiadherentes x3,producto,219000
P-3502,Base líquida tono medio,producto,45900
P-3517,Kit cuidado facial,producto,124900
AV-901,Catálogos C14 paquete x10,ayuda_venta,25000
AV-915,Bolsas de entrega paquete x50,ayuda_venta,18000
```

Escala de ganancia de C14-2026, según el valor de la campaña a precio de catálogo:

| Valor de la campaña | Ganancia |
|---|---|
| Hasta 299.999 | 20 % |
| 300.000 a 799.999 | 25 % |
| 800.000 a 1.499.999 | 30 % |
| Desde 1.500.000 | 35 % |

Pedido mínimo de C14-2026: 100.000 a precio de catálogo para pasar a facturación.

Pedidos ya registrados en C14-2026: A-10233 tiene un pedido de 270.000 (solo productos). A-10587 tiene 412 pedidos de 4 a 8 líneas que suman 18.640.000, de los cuales 410.000 son ayudas de venta. Las demás asesoras no tienen pedidos.

Registro del Portal Líder actual durante el cierre de C13-2026 (30 líneas; srv es el servidor, web la telemetría del navegador, db la base de datos, ops y soporte son anotaciones del equipo):

```text
01 15:02:11 srv INFO  GET  /campanas/C13-2026/asesoras/A-08812/resumen 200 142ms pedidos=3 pool=12/40
02 15:02:13 srv INFO  POST /campanas/C13-2026/pedidos 201 310ms asesora=A-08812 pedido=C13-771203
03 15:04:40 srv INFO  GET  /campanas/C13-2026/asesoras/A-31877/resumen 200 1890ms pedidos=388 pool=19/40
04 15:04:41 web WARN  resumen lento 1890ms zona=Z-311 sondeo_resumen=15s
05 15:05:02 srv INFO  GET  /campanas/C13-2026/asesoras/A-10587/resumen 200 2240ms pedidos=431 pool=24/40
06 15:05:10 srv INFO  GET  /campanas/C13-2026/asesoras/A-31877/resumen 200 2105ms pedidos=388 pool=27/40
07 15:05:12 srv WARN  consulta lenta 2010ms resumen_asesora (pedido JOIN linea_pedido WHERE asesora=? AND campana=?) filas=5126 indice=ix_pedido_asesora_campana
08 15:05:16 web ERROR resumen timeout cliente=3000ms zona=Z-112 intento=1/3
09 15:05:16 web INFO  reintento inmediato resumen zona=Z-112 intento=2/3
10 15:05:17 srv INFO  GET  /campanas/C13-2026/asesoras/A-10587/resumen 200 2950ms pedidos=431 pool=36/40
11 15:05:19 web ERROR resumen timeout cliente=3000ms zona=Z-112 intento=2/3
12 15:05:19 web INFO  reintento inmediato resumen zona=Z-112 intento=3/3
13 15:05:21 srv WARN  pool agotado activas=40/40 en_espera=14
14 15:05:22 srv INFO  GET  /campanas/C13-2026/asesoras/A-08812/resumen 200 3420ms pedidos=3 pool=40/40
15 15:05:23 srv INFO  pedido=C13-771640 asesora=A-20113 commit=ok 4870ms
16 15:05:23 srv ERROR POST /campanas/C13-2026/pedidos 504 timeout_gateway=5000ms asesora=A-20113
17 15:05:23 web ERROR enviar pedido 504 zona=Z-207 intento=1/3
18 15:05:23 web INFO  reintento inmediato enviar pedido zona=Z-207 intento=2/3
19 15:05:28 srv INFO  POST /campanas/C13-2026/pedidos 201 4410ms asesora=A-20113 pedido=C13-771655
20 15:05:30 srv INFO  GET  /campanas/C13-2026/asesoras/A-55120/resumen 200 4120ms pedidos=2 pool=40/40
21 15:05:31 db  WARN  cpu=97% conexiones=40 consultas_activas=38 consulta_dominante=resumen_asesora
22 15:05:34 web ERROR resumen timeout cliente=3000ms zona=Z-405 intento=3/3 mensaje="Sin conexión. Verifica tu red."
23 15:05:40 srv ERROR GET  /campanas/C13-2026/asesoras/A-10587/resumen 500 espera_pool=10000ms
24 15:06:00 web INFO  tabletas_activas=1180 sondeo_resumen=15s
25 15:06:00 srv INFO  peticiones_por_segundo resumen=212 pedidos=31
26 16:10:00 ops INFO  se amplía el pool a 80 conexiones
27 16:22:41 srv WARN  pool agotado activas=80/80 en_espera=31
28 16:22:45 db  WARN  cpu=100% conexiones=80 consultas_activas=79 consulta_dominante=resumen_asesora
29 17:05:00 ops INFO  se desactiva el sondeo del resumen en web; resumen p95=900ms pool=31/80
30 17:40:12 soporte INFO ticket 88213 pedido duplicado C13-771640 y C13-771655 asesora=A-20113
```

### 4.2 Contrato de API o sistema bajo prueba

Autenticación: cada petición trae `Authorization: Bearer <JWT HS256>` con los claims `sub` (usuario de la líder), `rol` (`lider`) y `zona`. Firma los tokens de prueba con una llave leída de una variable de entorno.

`POST /api/v1/campanas/{campana}/pedidos`

```json
{"codigoAsesora": "A-10233",
 "lineas": [{"codigoProducto": "P-3301", "cantidad": 2},
            {"codigoProducto": "AV-901", "cantidad": 1}]}
```

Formato: `codigoAsesora` A- y 5 dígitos; `codigoProducto` P- y 4 dígitos o AV- y 3 dígitos; `cantidad` entera de 1 a 24; de 1 a 20 líneas, sin productos repetidos.

Respuesta 201:

```json
{"numeroPedido": "C14-000413", "valorCatalogo": 204800,
 "valorAyudasVenta": 25000, "estado": "REGISTRADO"}
```

`GET /api/v1/campanas/{campana}/asesoras/{codigo}/resumen`

Respuesta 200:

```json
{"codigo": "A-10233", "nombre": "Luz Marina Ospina Gil", "zona": "Z-112",
 "cedula": "XXXX1245", "cuentaPago": "XXXX7710", "pedidos": 1,
 "valorEscala": 270000, "porcentajeGanancia": 20,
 "gananciaEstimada": 54000, "cupoDisponible": 630000}
```

Errores de ambos endpoints, con el cuerpo `{"codigo": "...", "mensaje": "...", "campos": [{"campo": "lineas[1].cantidad", "mensaje": "..."}]}`: 400 formato inválido (detalle por campo), 403 asesora de otra zona, 404 asesora o producto inexistente, 409 cupo insuficiente, 422 no alcanza el pedido mínimo.

### 4.3 Glosario del dominio

- Asesora: vendedora independiente; no es empleada de la compañía.
- Empresaria: asesora que registra pedidos a nombre de su grupo. Le aplican las mismas reglas.
- Líder zonal: empleada que registra y consulta pedidos de las asesoras de su zona.
- Campaña: periodo de tres semanas con código C<nn>-<año>.
- Ayuda de venta: material que la asesora compra para vender (catálogos, bolsas). Se cobra y consume cupo, pero no genera ganancia y no cuenta para la escala ni para el pedido mínimo.
- Valor de la campaña: suma, a precio de catálogo, de los productos de todos los pedidos de la asesora en la campaña.
- Escala de ganancia: el porcentaje del rango que alcanza el valor de la campaña se aplica a todo ese valor. Si un pedido hace subir a la asesora de rango, el nuevo porcentaje aplica también a sus pedidos anteriores de la campaña.
- Cupo disponible: cupo de crédito menos saldo pendiente menos el valor a precio de catálogo de los pedidos de la campaña, incluidas las ayudas de venta. Un pedido que lo supere se rechaza completo.
- Datos personales de la asesora: cédula, celular y cuenta de pago, protegidos por la Ley 1581 de 2012. La líder solo necesita los cuatro últimos dígitos de la cédula y de la cuenta para confirmar la identidad de la asesora.


## 5. Lo que debes resolver

### 5.1 Parte 1: Corte vertical: API y persistencia (30 min)

Construir desde cero los 2 endpoints y las 2 entidades descritos, con sus reglas de negocio y pruebas.

Los endpoints son los de la sección 4.2 y las entidades son Asesora y Pedido; las líneas son parte del pedido; la lista de precios y la escala son datos de referencia. El registro valida formato, zona, productos, pedido mínimo y cupo. El resumen devuelve el valor de la campaña, el porcentaje y la ganancia estimada y el cupo disponible de la asesora. Dos pedidos de una asesora pueden llegar a la vez desde tabletas distintas. Incluye un script que genere los datos de la sección 4.1, incluidos los 412 pedidos de A-10587.

Entregables de esta parte: código del servidor, pruebas del servidor, README.md.

### 5.2 Parte 2: Corte vertical: interfaz (25 min)

Construir la pantalla y el formulario que consumen tu API, con validación coherente en cliente y servidor, accesibilidad WCAG 2.2 AA y protección de los datos sensibles en ambas capas.

La pantalla Pedido de campaña permite a la líder buscar una asesora por código, ver su resumen y registrar un pedido agregando líneas de producto y cantidad. Luego muestra el número de pedido y el resumen actualizado. Si se cae la conexión mientras la líder digita o envía, no debe perder lo digitado ni tener que repetir el pedido. Cada error indica qué corregir en su campo.

Entregables de esta parte: código del cliente, pruebas del cliente.

### 5.3 Parte 3: Incidente, riesgos y extensión (20 min)

Analizar el incidente descrito, que cruza cliente y servidor, registrar los riesgos técnicos y dejar una guía para que un desarrollador junior extienda el corte.

El registro de 30 líneas de la sección 4.1 es del portal actual. En INCIDENTE.md explica la causa raíz con las líneas que la prueban, las hipótesis que descartaste y cómo la previene tu corte. En RIESGOS.md registra los riesgos técnicos de tu corte con probabilidad, impacto y mitigación verificable. En GUIA-EXTENSION.md deja lo necesario para que un desarrollador recién llegado agregue la anulación de un pedido, permitida hasta 2 horas después de registrado.

Entregables de esta parte: INCIDENTE.md, RIESGOS.md, GUIA-EXTENSION.md.


## 6. Requisitos no funcionales y restricciones

- Rendimiento: el resumen responde en p95 ≤ 300 ms para una empresaria con 450 pedidos en la campaña y el registro en p95 ≤ 500 ms, con 1.200 tabletas activas en el cierre.
- En las reuniones de campaña la conexión se cae hasta por 2 minutos.
- Al cerrar sesión no queda en el navegador ningún dato personal de una asesora.
- Autorización en el servidor: la líder solo consulta y registra pedidos de asesoras de su zona.
- La interfaz cumple WCAG 2.2 AA y funciona en Chrome, Edge y Firefox, en tableta y escritorio.
- Montos en pesos enteros. Ningún secreto en el código.

## 7. Verificación y calidad

Tu entrega debe incluir pruebas automatizadas que se ejecuten con un solo comando documentado en el README, y al menos una verificación no funcional: una medición de rendimiento del endpoint más exigido y una revisión automática de accesibilidad de la pantalla. Indica en DECISIONES.md qué probaste, qué no y por qué.

## 8. Registro de decisiones

DECISIONES.md es obligatorio y se evalúa tanto como la solución. Registra cada decisión que tomes, no solo las grandes: tecnología, arquitectura, patrones, diseño, datos, seguridad, rendimiento, pruebas y lo que decidiste no hacer. Para cada una explica qué alternativas consideraste y por qué elegiste la tuya en este contexto. En la sustentación tendrás que defender cada decisión registrada.

```markdown
# Registro de decisiones — DS-FS-20261120-ay0o
Inicio: <hora> · Fin de la Parte 1: <hora> · Fin: <hora>

## Supuestos
| # | Supuesto | Por qué lo asumí | Qué cambiaría si es falso |
|---|---|---|---|

## Decisiones
### D-01 <Título corto>
- **Tema:** stack | arquitectura | patrón | diseño | datos | seguridad | rendimiento | pruebas | operación | proceso | otro
- **Contexto:** qué problema o restricción obliga a decidir.
- **Alternativas consideradas:** al menos dos, con pros y contras en este contexto.
- **Decisión:** qué elegí.
- **Por qué:** la razón determinante, con datos del enunciado si aplica.
- **Consecuencias y trade-offs:** qué gano, qué sacrifico, qué deuda acepto.
- **Dónde se ve:** archivo, componente, commit o artefacto.

(Una entrada por cada decisión: no solo las grandes. Incluye lo que decidiste no hacer.)

## Lo que dejé fuera y por qué

## Si tuviera más tiempo
```

## 9. Uso de IA

Puedes usar asistentes de IA durante la prueba. No necesitas entregar tus conversaciones con la IA.
Ten presente que la evaluación no termina con la entrega. En una sustentación de 30 minutos, sin asistencia de IA, tendrás que:
- explicar tu solución de memoria y recorrerla sin ayuda;
- defender cada decisión de DECISIONES.md y las alternativas que descartaste;
- adaptar tu solución en vivo a un cambio que se te planteará;
- responder por cualquier parte de lo que entregaste.

Lo que no puedas explicar o defender en la sustentación no cuenta como evidencia, aunque esté en la entrega. Usa la IA como apoyo, pero toma tú cada decisión y asegúrate de entender todo lo que entregas.

## 10. Criterio de completitud

Tu prueba está completa cuando se cumple todo lo siguiente:
- Parte 1: Los endpoints responden según las reglas de negocio y sus pruebas pasan con un solo comando.
- Parte 2: La pantalla y el formulario funcionan contra tu API, la validación es coherente en ambas capas y las pruebas pasan.
- Parte 3: INCIDENTE.md ubica la causa raíz en la capa correcta con evidencia y GUIA-EXTENSION.md permite extender el corte sin ayuda.
- DECISIONES.md registra cada decisión con sus alternativas y las tres horas.

Una parte incompleta se evalúa por lo que muestra; lo que no alcanzaste a hacer se explorará en la sustentación.

## 11. Entrega

Entrega un repositorio Git con commits pequeños y descriptivos (la historia de commits se revisa) y un README con los comandos para instalar, ejecutar y probar.

Archivos obligatorios:
- `README.md`
- `DECISIONES.md`
- `INCIDENTE.md`
- `RIESGOS.md`
- `GUIA-EXTENSION.md`

