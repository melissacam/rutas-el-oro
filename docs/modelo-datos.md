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
| busqueda | string | texto normalizado para el buscador; se recalcula al crear y editar |

- La API expone y recibe `coordenadas: { lat, lng }`. Internamente se guarda en GeoJSON porque el índice `2dsphere` exige el orden `[lng, lat]`.
- Validación: `lat ∈ [-4.10, -2.95]`, `lng ∈ [-80.50, -79.30]` (caja aproximada de la provincia; incluye el archipiélago de Jambelí y la Isla Santa Clara, ≈ −80.44).
- Cantones: Machala, Arenillas, Atahualpa, Balsas, Chilla, El Guabo, Huaquillas, Las Lajas, Marcabelí, Pasaje, Piñas, Portovelo, Santa Rosa, Zaruma.

Índices:
- `{ ubicacion: '2dsphere' }`
- `{ canton: 1, estado: 1 }` → catálogo filtrado e indicadores
- `{ estado: 1, categoriaId: 1 }` → catálogo por categoría
- `{ operadorId: 1, estado: 1 }` → "mis destinos"
- Búsqueda: campo `busqueda` (nombre + cantón + descripción en minúsculas y sin tildes, `select: false`) consultado con una expresión regular escapada. Se descartó el índice `$text`: no encuentra palabras incompletas ("Zaru"), y la app busca mientras el usuario escribe (con debounce). Con un catálogo provincial (cientos de destinos), el filtro por `estado` reduce el conjunto antes de aplicar el regex.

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
| clientId | string (UUID v4) | **único por visitante** (`{visitanteId, clientId}`); lo genera la app al crear el borrador |
| visitanteId | ObjectId | |
| destinoId | ObjectId | copia, para listar por destino |
| salidaId | ObjectId | copia, para los indicadores |
| calificacion | int | 1–5 |
| texto | string | 10–1000 |
| visible | bool | por defecto `true` |
| ocultamiento | subdoc? | `{ actorId, fecha, motivo }` cuando se oculta |

Índices: `{ reservaId: 1 }` único, `{ visitanteId: 1, clientId: 1 }` único, `{ destinoId: 1, visible: 1, createdAt: -1 }`, `{ salidaId: 1, visible: 1 }`.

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
El itinerario es personal y debe funcionar sin red, así que **no tiene colección**. Se guarda en el almacenamiento local (Capacitor Preferences) con la clave `re:<userId>:itinerario`:

```ts
{
  version: 1;
  actualizadoEn: string | null;  // última sincronización con el servidor → "Actualizado: <fecha>"
  items: {
    destinoId: string;
    snapshot: { nombre: string; imagen: string | null; canton: Canton; categoria: Categoria | null }; // copia para mostrarlo sin red
    fechaTentativa: string | null; // YYYY-MM-DD (se formatea en UTC para no correrse un día)
    orden: number;                 // posición tras ion-reorder
    agregadoEn: string;
    actualizadoEn: string;         // última copia del snapshot desde el servidor
    disponible: boolean;           // false si el destino respondió 404 (archivado o devuelto a borrador)
  }[];
}
```

El snapshot se refresca cuando hay red: al abrir el itinerario, al deslizar para actualizar y al abrir la ficha del destino. Sin red se muestra tal cual, con su fecha de actualización.

### Datos locales por cuenta
Toda clave personal lleva el prefijo `re:<userId>:` (el id de 24 caracteres hex se valida antes de usarlo como clave). Solo el token vive en una clave global (`re:sesion`).

| Clave | Contenido |
|---|---|
| `re:sesion` | token, vencimiento y usuario de la sesión activa (se borra al cerrar sesión) |
| `re:<userId>:itinerario` | itinerario (arriba) |
| `re:<userId>:cola-resenas` | borradores de reseñas con su estado (D6) |
| `re:<userId>:reservas` | última lista de Mis reservas, para verla y reseñar sin red |

Cerrar sesión no borra los datos de la cuenta: al volver a ingresar con la misma cuenta, su itinerario y sus reseñas pendientes siguen ahí. Otra cuenta en el mismo teléfono nunca los lee, porque los servicios cargan solo el espacio del usuario activo y lo descargan de memoria al cambiar de cuenta. La cola solo envía borradores con el token de su dueño.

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

MongoDB aplica el filtro y el `$inc` de forma atómica sobre el documento, así que de dos peticiones simultáneas por 1 cupo solo una coincide. La otra recibe `null` → **409 `SIN_CUPOS`**. El descuento y el `insert` de la reserva van en la **misma transacción**: si falla la inserción, el cupo no queda "perdido".

**Transacción con `session.withTransaction()`.** Con dos transacciones sobre la misma salida, MongoDB aborta una con `WriteConflict`, etiquetado `TransientTransactionError`. `withTransaction()` reintenta el callback completo ante `TransientTransactionError` y `UnknownTransactionCommitResult`. En el reintento, el `findOneAndUpdate` condicional se evalúa con el estado ya confirmado: si el otro se llevó el último cupo, devuelve `null` y el resultado es un **409 `SIN_CUPOS`** limpio. Un conflicto de concurrencia **nunca termina en 500**. Si los reintentos se agotan (límite de 120 s del driver), también se responde 409 `SIN_CUPOS`, pero sin guardar la clave, para que el cliente pueda volver a intentar con la misma.

**D2. La idempotencia está respaldada por un índice único.**
`POST /reservas` exige el header `Idempotency-Key`; si falta, responde 400 `IDEMPOTENCY_KEY_REQUERIDA`. Flujo:

1. **Dentro de `withTransaction`**:
   a. busca `{usuarioId, key}`; si existe, sale del callback y responde lo guardado (paso 3);
   b. hace el `findOneAndUpdate` condicional de D1; si da `null`, lanza `SinCuposError`, y la transacción aborta sin cambios;
   c. inserta la reserva;
   d. inserta la clave con `{ requestHash, status: 201, respuesta }`. Así la reserva y su clave se confirman juntas o no se confirma ninguna.
2. **409 por falta de cupos**: el registro de la clave con `status: 409` se inserta **fuera** de la transacción abortada, con un `insertOne` normal. Si no, el aborto también lo borraría. Así un reintento con la misma clave recibe el mismo 409.
3. **Reintento con la misma clave**: con el mismo `requestHash` se devuelve exactamente el `status` y la `respuesta` guardados, con el header `Idempotent-Replayed: true` y sin crear nada. Con otro cuerpo responde **422 `IDEMPOTENCY_KEY_REUTILIZADA`**.
4. **Dos peticiones simultáneas con la misma clave**: el índice único `{usuarioId, key}` hace fallar a la segunda. Si es `WriteConflict`, `withTransaction` la reintenta y en el paso 1a ya ve la clave confirmada. Si es **E11000** (clave duplicada, no transitorio), se captura y se relee la clave: si ya tiene respuesta, se devuelve; si todavía no es visible, se responde **409 `EN_PROCESO`**, para que el cliente reintente en unos segundos.
5. Los errores 5xx **no** se guardan: el cliente puede reintentarlos.

**D3. Las transiciones de estado son condicionales.**
Toda transición usa el estado de origen como filtro: `findOneAndUpdate({ _id, estado: 'CONFIRMADA' }, { $set: { estado: 'CANCELADA' } })`. Solo si devolvió documento se hace `$inc: { cuposDisponibles: +cupos }`, en la misma transacción. Una segunda cancelación no coincide y no libera cupos otra vez; responde **409 `TRANSICION_INVALIDA`**. Lo mismo vale para destinos (`publicar` exige `estado: 'EN_REVISION'`) y para la asistencia.

**D4. La propiedad se verifica en el servidor, con datos del servidor.**
`operadorId` se toma del token al crear y nunca del cuerpo. En `salidas` se copia el `operadorId` del destino para comprobar la propiedad en una sola consulta (`{ _id, operadorId: user.id }`). Si no es el dueño, la API responde **403**. Si no existe, **404**. El rol se comprueba con guards de Nest y la propiedad en la capa de servicio.

**D5. Indicadores: incluyen destinos archivados y son nulos, no cero, cuando no hay datos.**
Se calculan con un aggregation pipeline:
1. `destinos` filtrados por `canton` (índice `{canton, estado}`), **en todos los estados, incluido `ARCHIVADO`**;
2. `$lookup` a `salidas` por `{destinoId, fechaInicio}` en el rango de fechas, excluyendo las salidas `CANCELADA` (no tienen reservas activas y solo inflarían la capacidad);
3. `$lookup` a `reservas` por `{salidaId, estado}`;
4. `$lookup` a `resenas` visibles por `salidaId`.

*Por qué se incluye `ARCHIVADO`:* archivar solo saca el destino del catálogo público. Sus salidas ya ocurrieron y sus reservas y reseñas siguen en el historial. Si se excluyera, la ocupación y la calificación de un periodo pasado cambiarían retroactivamente cada vez que el admin archiva un destino.

`ocupacion = Σ cupos(CONFIRMADA + ASISTIDA) / Σ capacidad`. Si el denominador es 0 → `null`. `calificacionPromedio` es `null` si no hay reseñas visibles. La app muestra "Sin datos" cuando el valor es `null`.

**D6. Las reseñas son idempotentes por `clientId` y únicas por reserva.**
El orden de comprobación es: **primero la idempotencia, después la elegibilidad.**
1. ¿Ya existe una reseña con `{visitanteId, clientId}`? → **200** con la reseña existente (reenvío de la cola). Va primero porque, si la reserva cambiara después de sincronizar, el reenvío del mismo borrador debe seguir reconociéndose como ya hecho y no como un error.
2. ¿La reserva es del visitante y está `ASISTIDA`? Si no → **422 `NO_ELEGIBLE`**, con un motivo legible ("Tu reserva aún no registra asistencia").
3. Se inserta. Si choca con el índice único de `reservaId` (otro borrador para la misma reserva) → **409 `RESENA_YA_EXISTE`**. Si choca con `{visitanteId, clientId}` (doble envío simultáneo) → se relee y se responde 200 con la existente.

Los índices únicos garantizan la regla aunque haya dos envíos simultáneos desde la cola.

**Comportamiento de la cola en la app:**

| Respuesta | Estado del borrador | ¿Reintenta? |
|---|---|---|
| 200 / 201 | Sincronizada | — |
| 409 / 422 | Requiere corrección (muestra `mensaje`), conserva el texto local | **No**, hasta que el usuario corrija y reenvíe |
| Error de red / timeout / 5xx | Pendiente | Sí, con backoff exponencial |
| 401 | Pendiente (pide volver a iniciar sesión) | Tras el login |

**D7. Edición: el bloqueo por estado aplica al Destino, no a sus Salidas.**
- **Destino:** el operador dueño solo edita el contenido en `BORRADOR`. Así lo publicado siempre es lo que revisó el admin. Para corregir algo publicado, el admin lo devuelve a borrador con un motivo. `ARCHIVADO` es terminal: no aparece en el catálogo, pero conserva salidas, reservas y reseñas.
- **Salidas:** el operador dueño puede crear y editar salidas de sus destinos en cualquier estado excepto `ARCHIVADO`, **incluido `PUBLICADO`**, que es justamente cuando se venden. Las reservas solo se aceptan si el destino está `PUBLICADO` (409 `SALIDA_NO_DISPONIBLE` si no).
- **Salidas con reservas activas:** si existe una reserva `CONFIRMADA` o `ASISTIDA`, cambiar `fechaInicio`, `cierreReservas` o `capacidad` responde **409 `SALIDA_CON_RESERVAS`**. Sin reservas activas, cambiar la capacidad reinicia `cuposDisponibles = capacidad`. La verificación y la actualización van en una transacción, para que no se cuele una reserva entre ambas.

---

## 3. Formato de error común
```json
{ "statusCode": 409, "codigo": "SIN_CUPOS", "mensaje": "Ya no quedan cupos suficientes para esta salida.", "detalles": [] }
```
La app decide con `codigo` y `statusCode`, no con el texto. Para las reseñas sigue la tabla de D6: con 409/422 marca "Requiere corrección" y conserva el borrador; con un error de red o un 5xx deja la operación pendiente en la cola.
