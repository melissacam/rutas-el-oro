# Modelo de datos — Rutas de El Oro

Base de datos: MongoDB Atlas (replica set), base `rutas_el_oro`, acceso con Mongoose.
Convenciones: `_id` ObjectId; `createdAt`/`updatedAt` automáticos (`timestamps: true`); fechas en UTC (ISO 8601 en la API).

Diagramas: [diagramas.md](diagramas.md) · Contrato: [openapi.yaml](openapi.yaml)

---

## 1. Colecciones

### `usuarios`
| Campo | Tipo | Reglas |
|---|---|---|
| nombre | string | 2–80 caracteres |
| email | string | minúsculas, **único** |
| passwordHash | string | argon2id; nunca se devuelve en la API (`select: false`) |
| rol | enum | `VISITANTE` \| `OPERADOR` \| `ADMIN` |

Índices: `{ email: 1 }` único.
El registro público solo crea `VISITANTE`; operadores y admin vienen de la semilla.

### `categorias`
| Campo | Tipo | Reglas |
|---|---|---|
| nombre | string | |
| slug | string | **único** (`playa-y-manglar`, `patrimonio`, …) |
| icono | string | clave del icono SVG propio (`ola`, `manglar`, `lingote`, …) |

### `destinos`
| Campo | Tipo | Reglas |
|---|---|---|
| operadorId | ObjectId → usuarios | propietario; inmutable |
| nombre | string | 3–120 |
| descripcion | string | 20–4000 |
| canton | enum | uno de los 14 cantones |
| categoriaId | ObjectId → categorias | |
| imagenes | string[] | URLs, máx. 8 |
| ubicacion | GeoJSON Point | `{ type: 'Point', coordinates: [lng, lat] }` |
| estado | enum | `BORRADOR` \| `EN_REVISION` \| `PUBLICADO` \| `ARCHIVADO` |
| historial | subdoc[] | `{ de, a, actorId, fecha, motivo? }` (solo se agrega) |

- La API expone y recibe `coordenadas: { lat, lng }`. Internamente se guarda en GeoJSON porque el índice `2dsphere` exige el orden `[lng, lat]`.
- Validación: `lat ∈ [-4.10, -2.95]`, `lng ∈ [-80.40, -79.30]` (caja aproximada de la provincia, incluye el archipiélago de Jambelí).
- Cantones: Machala, Arenillas, Atahualpa, Balsas, Chilla, El Guabo, Huaquillas, Las Lajas, Marcabelí, Pasaje, Piñas, Portovelo, Santa Rosa, Zaruma.

Índices:
- `{ ubicacion: '2dsphere' }`
- `{ canton: 1, estado: 1 }` → catálogo filtrado e indicadores
- `{ estado: 1, categoriaId: 1 }` → catálogo por categoría
- `{ operadorId: 1, estado: 1 }` → "mis destinos"
- índice de texto `{ nombre: 'text', descripcion: 'text' }` con `default_language: 'spanish'` → búsqueda

### `salidas`
| Campo | Tipo | Reglas |
|---|---|---|
| destinoId | ObjectId → destinos | |
| operadorId | ObjectId → usuarios | se copia del destino (ver decisión D4) |
| fechaInicio | Date | futura al crear |
| cierreReservas | Date | **< fechaInicio** |
| capacidad | int | 1–200 |
| cuposDisponibles | int | `0 ≤ cuposDisponibles ≤ capacidad` |
| estado | enum | `PROGRAMADA` \| `CANCELADA` |

Índices: `{ destinoId: 1, fechaInicio: 1 }`, `{ operadorId: 1, fechaInicio: 1 }`.
"Cerrada" (no admite reservas) y "en curso" (permite marcar asistencia) **no se guardan**: se calculan con `cierreReservas` y `fechaInicio`. Así no hace falta un proceso programado que pueda quedar desfasado.

### `reservas`
| Campo | Tipo | Reglas |
|---|---|---|
| salidaId | ObjectId → salidas | |
| visitanteId | ObjectId → usuarios | |
| cupos | int | 1–10 |
| estado | enum | `CONFIRMADA` \| `CANCELADA` \| `ASISTIDA` |
| idempotencyKey | string | UUID enviado por el cliente |
| canceladaEn / asistidaEn | Date? | |

Índices: `{ salidaId: 1, estado: 1 }` (aforo, asistencia, indicadores), `{ visitanteId: 1, createdAt: -1 }` (mis reservas), `{ visitanteId: 1, idempotencyKey: 1 }` único (red de seguridad, ver D2).

### `resenas`
| Campo | Tipo | Reglas |
|---|---|---|
| reservaId | ObjectId → reservas | **único** |
| clientId | string (UUID v4) | **único**; lo genera la app al crear el borrador |
| visitanteId | ObjectId | |
| destinoId | ObjectId | copia, para listar por destino |
| salidaId | ObjectId | copia, para los indicadores |
| calificacion | int | 1–5 |
| texto | string | 10–1000 |
| visible | bool | por defecto `true` |
| ocultamiento | subdoc? | `{ actorId, fecha, motivo }` cuando se oculta |

Índices: `{ reservaId: 1 }` único, `{ clientId: 1 }` único, `{ destinoId: 1, visible: 1, createdAt: -1 }`, `{ salidaId: 1, visible: 1 }`.

### `claves_idempotencia`
| Campo | Tipo | Reglas |
|---|---|---|
| usuarioId | ObjectId | |
| key | string | valor del header `Idempotency-Key` |
| ruta | string | `POST /reservas` |
| requestHash | string | SHA-256 del cuerpo normalizado |
| status | int | código HTTP de la respuesta original |
| respuesta | object | cuerpo exacto de la respuesta original |
| createdAt | Date | TTL de 48 h |

Índices: `{ usuarioId: 1, key: 1 }` único; `{ createdAt: 1 }` con `expireAfterSeconds: 172800`.

### `auditoria`
`{ entidad, entidadId, accion, actorId, fecha, detalle }`. Registra la cancelación de reservas, la asistencia, el ocultamiento y la restauración de reseñas, y los cambios de salidas. Las transiciones de destino viven además en `destinos.historial` para leerlas sin joins.
Índice: `{ entidad: 1, entidadId: 1, fecha: -1 }`.

### Itinerario (solo en el dispositivo)
El itinerario es personal y debe funcionar sin red, así que **no tiene colección**. Se guarda en el almacenamiento local con el espacio de nombres `u:<userId>:itinerario`: `{ destinoId, snapshot del destino, fechaTentativa, orden, actualizadoEn }`.

---

## 2. Decisiones que afectan la consistencia

**D1. El aforo se descuenta de forma atómica y condicional.**
Leer los cupos, comparar en Node y luego escribir permite que dos operadores vendan el último cupo. En su lugar se usa un solo `findOneAndUpdate` cuyo filtro incluye la condición de negocio:

```js
salidas.findOneAndUpdate(
  { _id, estado: 'PROGRAMADA', cuposDisponibles: { $gte: n }, cierreReservas: { $gt: now } },
  { $inc: { cuposDisponibles: -n } },
  { session, new: true })
```

MongoDB aplica el filtro y el `$inc` de forma atómica sobre el documento, así que de dos peticiones simultáneas por 1 cupo solo una coincide. La otra recibe `null` → **409 `CUPOS_AGOTADOS`**. El descuento y el `insert` de la reserva van en la **misma transacción**: si falla la inserción, el cupo no queda "perdido".

**D2. La idempotencia está respaldada por un índice único.**
`POST /reservas` exige el header `Idempotency-Key`. Dentro de la transacción de la reserva se inserta también el documento de `claves_idempotencia` con la respuesta final. Si llega un reintento con la misma clave:
- con el mismo `requestHash` → se devuelve el `status` y la `respuesta` guardados, sin crear nada;
- con otro cuerpo → **422 `IDEMPOTENCY_KEY_REUTILIZADA`**.

Si dos peticiones con la misma clave llegan a la vez, el índice único `{usuarioId, key}` hace que una de las transacciones aborte (E11000 o WriteConflict). Esa petición relee la clave ya confirmada y responde lo mismo que la primera. El 409 por falta de cupos también se guarda (fuera de la transacción abortada), para que el reintento reciba el mismo 409. Los errores 5xx **no** se guardan: el cliente puede reintentarlos.

**D3. Las transiciones de estado son condicionales.**
Toda transición usa el estado de origen como filtro: `findOneAndUpdate({ _id, estado: 'CONFIRMADA' }, { $set: { estado: 'CANCELADA' } })`. Solo si devolvió documento se hace `$inc: { cuposDisponibles: +cupos }`, en la misma transacción. Una segunda cancelación no coincide y no libera cupos otra vez; responde **409 `TRANSICION_INVALIDA`**. Lo mismo vale para destinos (`publicar` exige `estado: 'EN_REVISION'`) y para la asistencia.

**D4. La propiedad se verifica en el servidor, con datos del servidor.**
`operadorId` se toma del token al crear y nunca del cuerpo. En `salidas` se copia el `operadorId` del destino para comprobar la propiedad en una sola consulta (`{ _id, operadorId: user.id }`). Si no es el dueño, la API responde **403**. Si no existe, **404**. El rol se comprueba con guards de Nest y la propiedad en la capa de servicio.

**D5. Hay restricciones sobre salidas con reservas activas.**
Si existe una reserva `CONFIRMADA` o `ASISTIDA` en la salida, cambiar `fechaInicio`, `cierreReservas` o `capacidad` responde **409 `SALIDA_CON_RESERVAS`**. Sin reservas activas, cambiar la capacidad reinicia `cuposDisponibles = capacidad`. La verificación y la actualización van en una transacción, para que no se cuele una reserva entre ambas.

**D6. Las reseñas son idempotentes por `clientId` y únicas por reserva.**
El orden de comprobación es:
1. ¿Ya existe una reseña con ese `clientId` del mismo visitante? → **200** con la reseña existente (reenvío de la cola).
2. ¿La reserva es del visitante y está `ASISTIDA`? Si no → **403/422 `NO_ELEGIBLE`**, con un motivo legible.
3. Se inserta. Si choca con el índice único de `reservaId` (otro borrador para la misma reserva) → **409 `RESENA_YA_EXISTE`**.

Los índices únicos garantizan la regla aunque haya dos envíos simultáneos desde la cola.

**D7. Edición de destinos según su estado.**
El operador solo edita en `BORRADOR`. Así lo publicado siempre es lo que revisó el admin. Para corregir algo publicado, el admin lo devuelve a borrador con un motivo. `ARCHIVADO` es terminal: no aparece en el catálogo, pero conserva salidas, reservas y reseñas.

**D8. Los indicadores son nulos, no cero, cuando no hay datos.**
Se calculan con un aggregation pipeline:
1. `destinos` filtrados por `canton` (índice `{canton, estado}`);
2. `$lookup` a `salidas` por `{destinoId, fechaInicio}` en el rango de fechas, excluyendo las `CANCELADA`;
3. `$lookup` a `reservas` por `{salidaId, estado}`;
4. `$lookup` a `resenas` visibles por `salidaId`.

`ocupacion = Σ cupos(CONFIRMADA + ASISTIDA) / Σ capacidad`. Si el denominador es 0 → `null`. `calificacionPromedio` es `null` si no hay reseñas visibles. La app muestra "Sin datos" cuando el valor es `null`.

---

## 3. Formato de error común
```json
{ "statusCode": 409, "codigo": "CUPOS_AGOTADOS", "mensaje": "Ya no quedan cupos suficientes para esta salida.", "detalles": [] }
```
La app decide con `codigo`, no con el texto: con un 4xx marca "Requiere corrección" y conserva el borrador; con un error de red o un 5xx deja la operación pendiente en la cola.
