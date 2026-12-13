# Rutas de El Oro

Caso de estudio de Programación Móvil. Es una app Ionic + Angular para explorar destinos turísticos de la provincia de El Oro (Ecuador), reservar salidas guiadas y consultar el itinerario sin conexión. La acompaña una API REST (NestJS + MongoDB) que controla permisos, cupos y estados.

> 🚧 En construcción. Este README se completa en la Fase 8 (instalación, variables de entorno, usuarios de prueba, semilla y pruebas).

## Estructura

```
├── api/    # NestJS 11 + Mongoose 8 (Node 24)
├── app/    # Ionic 7.2.0 + Angular 16.2 + Capacitor 8
└── docs/   # modelo de datos, diagramas Mermaid, openapi.yaml, evidencias
```

## Documentación de diseño

- [Modelo de datos y decisiones de consistencia](docs/modelo-datos.md)
- [Diagramas: ER, estados de Destino, Reserva y Salida, secuencias de la demo](docs/diagramas.md)
- [Contrato OpenAPI 3](docs/openapi.yaml). También se sirve en `/api/docs` cuando la API corre.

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
| MongoDB Atlas | 8.0 (replica set) |
| Android | SDK platform 36, build-tools 36; requiere JDK 21 |
