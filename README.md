# Rutas de El Oro

Caso de estudio de Programación Móvil. Es una app Ionic + Angular para explorar destinos turísticos de la provincia de El Oro (Ecuador), reservar salidas guiadas y consultar el itinerario sin conexión. La acompaña una API REST (NestJS + MongoDB) que controla permisos, cupos y estados.

> 🚧 En construcción. Este README se completa en la Fase 8 (instalación, variables de entorno, usuarios de prueba, semilla y pruebas).

## Estructura

```
├── api/    # NestJS 11 + Mongoose 9 (Node 24)
├── app/    # Ionic 7.2.0 + Angular 16.2 + Capacitor 8
└── docs/   # modelo de datos, diagramas Mermaid, openapi.yaml, evidencias
```

## Documentación de diseño

- [Modelo de datos y decisiones de consistencia](docs/modelo-datos.md)
- [Diagramas: ER, estados de Destino, Reserva y Salida, secuencias de la demo](docs/diagramas.md)
- [Contrato OpenAPI 3](docs/openapi.yaml). También se sirve en `/api/docs` cuando la API corre.
- [Sistema visual: paleta, contraste, vidrio y componentes](docs/diseno.md)

## App (avance de la Fase 7)

Con la API corriendo en el puerto 3000:

```bash
cd app
npm install
npm start          # http://localhost:8100  (guía de estilo en /style-guide)
npm run typecheck
npx ng build       # genera www/
```

La app busca la API en `http://<mismo host>:3000/api`. En el emulador Android usa `10.0.2.2`. Para un teléfono físico se fija con `localStorage['re.apiUrl']`.

| Rol | Pantallas |
|---|---|
| Sin cuenta | Explorar (filtros por cantón, categoría y texto; scroll infinito), Mapa, detalle con próximas salidas |
| Visitante | Lo anterior, más reservar (solo en línea, con `Idempotency-Key`), Itinerario (sin conexión, ordenable), Mis reservas (cancelar antes del cierre; reseñas con cola offline; editar una reseña publicada, incluso si fue ocultada, y ver el motivo de moderación) y Perfil |
| Operador | Mis destinos (crear o editar en borrador, coordenadas desde el mapa, enviar a revisión), programar salidas, registrar asistencia |
| Admin | Revisión (publicar, devolver con motivo, archivar, historial), Reseñas (ocultar con motivo y volver a mostrar) y Cifras (indicadores por cantón y rango de fechas) |

Los guards de rutas solo ocultan pantallas. La API vuelve a validar rol y propiedad en cada operación.

**Sin conexión (Fase 6).** Lo que funciona sin red y cómo probarlo:

| Función | Sin red | Detalle |
|---|---|---|
| Itinerario | Sí, completo | Agregar desde la ficha, quitar, ordenar (ion-reorder) y fecha tentativa. Muestra "Actualizado: <fecha>" de la última copia desde el servidor |
| Escribir reseña | Sí | Se guarda en una cola persistente y se envía sola: Pendiente → Sincronizada, o Requiere corrección (409/422, sin reintento). Red o 5xx se reintentan con backoff exponencial (2 s, 4 s, 8 s… hasta 5 min) y al volver la conexión |
| Mis reservas | Solo lectura | Muestra la última copia guardada con su fecha. Cancelar necesita conexión |
| Reservar | No | La hoja lo dice claramente y deshabilita el botón: el cupo solo se garantiza en el servidor |

Los datos locales van en `re:<userId>:…`, así que dos cuentas en el mismo teléfono no ven el itinerario ni las reseñas de la otra (ver [modelo de datos](docs/modelo-datos.md#datos-locales-por-cuenta)). Para probarlo en Chrome: DevTools → Network → Offline. La semilla deja una reserva ASISTIDA de visitante1 en Puyango, sin reseña, para la demostración.

**Reseñas moderadas e indicadores (Fase 7).**

- La ficha de cada destino muestra sus reseñas visibles (5 por página) y la calificación promedio. El promedio se calcula al leer, con una agregación sobre las reseñas visibles. No se guarda en el destino, así que ocultar, mostrar o editar una reseña lo actualiza sin pasos extra.
- Ocultar (`POST /api/resenas/:id/ocultar`) exige un motivo de al menos 5 caracteres. Es una transición condicional (`visible: true → false`) dentro de una transacción con su registro de auditoría: si dos admins ocultan a la vez, uno recibe 200 y el otro 409 `TRANSICION_INVALIDA`, y queda una sola auditoría. `POST …/mostrar` funciona igual y guarda el motivo anterior en la auditoría.
- El autor edita con `PATCH /api/resenas/:id`. Una reseña oculta sigue oculta después de editarla: editar no es una vía para saltarse la moderación.
- `GET /api/admin/indicadores?canton=&desde=&hasta=` cuenta las salidas no canceladas del rango, incluidos los destinos archivados. Devuelve reservas por estado, cupos ocupados (confirmadas + asistidas) sobre capacidad, ocupación, calificación promedio y reseñas visibles. Cuando no hay datos responde `null`, que la app muestra como "Sin datos" en lugar de 0 %. La app envía las fechas como días completos en hora de Ecuador (UTC−5).
- En la pantalla Cifras, la barra de reservas usa una paleta validada para daltonismo en los temas claro y oscuro. Cada estado lleva también su nombre y su número en una tabla, así que el color nunca es la única señal.

**Aviso de seguridad (dependencias).** `npm audit --omit=dev` reporta vulnerabilidades en Angular 16, que ya no tiene soporte. Las correcciones existen solo en Angular 20 o posterior, y esas versiones no son compatibles con Ionic 7.2.0, que el enunciado exige en versión exacta. Para reducir el riesgo, la app nunca usa `[innerHTML]`, `bypassSecurityTrust*` ni HTML construido con datos de la API o del usuario: todo se muestra con interpolación, que Angular escapa. Los iconos SVG son constantes del código.

## API

```bash
cd api
npm install
cp .env.example .env     # completa MONGODB_URI y JWT_SECRET
npm run seed             # borra y recrea los datos de demo (idempotente)
npm run start:dev        # http://localhost:3000/api · Swagger en /api/docs
npm test                 # e2e con MongoDB en memoria (replica set); no toca Atlas
```

Cuentas de prueba (contraseña común `RutasElOro2026!`, guardada en la base solo como hash argon2id):

| Correo | Rol |
|---|---|
| admin@rutas.ec | ADMIN |
| operador.a@rutas.ec | OPERADOR (Jambelí, Puerto Bolívar, Zaruma, El Sexmo) |
| operador.b@rutas.ec | OPERADOR (Magner Turner, Puyango, Arenillas, Buenaventura) |
| visitante1@rutas.ec | VISITANTE |
| visitante2@rutas.ec | VISITANTE |

Escenarios que deja la semilla. Las fechas son relativas al momento en que se corre `npm run seed`:

| Salida | Para qué sirve |
|---|---|
| Isla Jambelí, en 7 días (capacidad 6, queda 1 cupo) | Disputa por el último cupo: dos reservas simultáneas dan un 201 y un 409 `SIN_CUPOS` |
| Centro de Zaruma, empezó hace 2 h | El operador A registra la asistencia de visitante1 y visitante2 |
| Puyango A y B, ya realizadas (capacidad 4 + 6) | Indicadores de Las Lajas: 5 de 10 cupos ocupados, es decir 50 %. La reserva cancelada no cuenta |
| Puyango A, reserva ASISTIDA de visitante1 (sin reseña) | Reseña creada sin conexión. visitante2 ya tiene reseñas sembradas en Puyango A y Magner Turner |
| Zaruma, en 5 días (visitante1 con 2 cupos) | Cancelar libera 2 cupos una sola vez |
| Mina El Sexmo (destino en revisión) | No admite reservas: 409 `SALIDA_NO_DISPONIBLE` |
| Museo Magner Turner (destino archivado) | Conserva su salida y su reserva en el historial |

> npm 11 no ejecuta scripts de instalación sin permiso. No hace falta aprobar ninguno: `argon2` trae binarios precompilados y `@scarf/scarf` es telemetría.

## ¿Por qué MongoDB?

1. **Modelo de documentos.** Un destino con sus imágenes, coordenadas e historial de transiciones se lee y escribe como una unidad. El historial y el ocultamiento de reseñas son subdocumentos que solo se agregan, sin tablas de unión.
2. **Transacciones multi-documento.** MongoDB Atlas corre como replica set, así que el descuento de cupos y la creación de la reserva (o la cancelación y la liberación de cupos) se confirman juntos o no se confirman.
3. **Operaciones atómicas condicionales.** `findOneAndUpdate` con la condición de negocio en el filtro (`cuposDisponibles >= n`, `estado: 'CONFIRMADA'`) evita las carreras de "leer, comparar y escribir". Esto resuelve el caso de dos operadores vendiendo el último cupo.
4. **Índices únicos para la idempotencia.** `{usuarioId, key}` en las claves de idempotencia, más `reservaId` y `clientId` en las reseñas. Así la base de datos rechaza los duplicados aunque lleguen dos reintentos a la vez desde una zona con conectividad intermitente.
5. **Geoespacial y agregaciones.** El índice `2dsphere` sirve para las coordenadas. El aggregation pipeline calcula los indicadores de ocupación y calificación sin sacar los datos de la base.

## Versiones verificadas (Fase 0)

| Herramienta | Versión |
|---|---|
| Node.js / npm | 24.21.0 / 11.19.0 |
| Ionic CLI | 7.2.1 |
| `@ionic/angular` | 7.2.0 (exacto) |
| Angular | 16.2.x (CLI local 16.2.16) |
| Capacitor | 8.x |
| NestJS CLI | 11.0.23 |
| NestJS / Mongoose / driver mongodb | 11.2 / 9.13.4 / 7.9.1 (Mongoose 8 descartado por avisos críticos del driver 6.x) |
| Jest / mongodb-memory-server | 30 / 12.0.0 |
| MongoDB Atlas | 8.0 (replica set) |
| Android | SDK platform 36, build-tools 36; requiere JDK 21 |
