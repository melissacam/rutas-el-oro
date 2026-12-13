# Diagramas — Rutas de El Oro

Los diagramas se escriben en Mermaid. GitHub y VS Code (con la extensión *Markdown Preview Mermaid Support*) los renderizan directamente.

## 1. Diagrama entidad-relación

```mermaid
erDiagram
    USUARIO ||--o{ DESTINO : "opera (OPERADOR)"
    USUARIO ||--o{ RESERVA : "hace (VISITANTE)"
    USUARIO ||--o{ RESENA : "escribe"
    USUARIO ||--o{ CLAVE_IDEMPOTENCIA : "envía"
    CATEGORIA ||--o{ DESTINO : "clasifica"
    DESTINO ||--o{ SALIDA : "programa"
    DESTINO ||--o{ RESENA : "recibe"
    SALIDA ||--o{ RESERVA : "contiene"
    RESERVA ||--o| RESENA : "origina (máx. 1)"
    USUARIO ||--o{ AUDITORIA : "actúa"

    USUARIO {
        ObjectId _id PK
        string nombre
        string email UK
        string passwordHash
        string rol "VISITANTE|OPERADOR|ADMIN"
    }
    CATEGORIA {
        ObjectId _id PK
        string nombre
        string slug UK
        string icono
    }
    DESTINO {
        ObjectId _id PK
        ObjectId operadorId FK
        ObjectId categoriaId FK
        string nombre
        string descripcion
        string canton "enum 14 cantones"
        string_array imagenes
        GeoPoint ubicacion "2dsphere [lng,lat]"
        string estado "BORRADOR|EN_REVISION|PUBLICADO|ARCHIVADO"
        Transicion_array historial "de,a,actorId,fecha,motivo"
    }
    SALIDA {
        ObjectId _id PK
        ObjectId destinoId FK
        ObjectId operadorId FK "copia del destino"
        Date fechaInicio
        Date cierreReservas "menor que fechaInicio"
        int capacidad
        int cuposDisponibles "0..capacidad"
        string estado "PROGRAMADA|CANCELADA"
    }
    RESERVA {
        ObjectId _id PK
        ObjectId salidaId FK
        ObjectId visitanteId FK
        int cupos
        string estado "CONFIRMADA|CANCELADA|ASISTIDA"
        string idempotencyKey
        Date createdAt
    }
    RESENA {
        ObjectId _id PK
        ObjectId reservaId FK,UK
        string clientId "UK con visitanteId; UUID del borrador"
        ObjectId visitanteId FK
        ObjectId destinoId FK
        ObjectId salidaId FK
        int calificacion "1..5"
        string texto
        bool visible
        Ocultamiento ocultamiento "actorId,fecha,motivo"
    }
    CLAVE_IDEMPOTENCIA {
        ObjectId _id PK
        ObjectId usuarioId FK "UK con key"
        string key "UK con usuarioId"
        string requestHash
        int status
        object respuesta
        Date createdAt "TTL 48h"
    }
    AUDITORIA {
        ObjectId _id PK
        string entidad
        ObjectId entidadId
        string accion
        ObjectId actorId FK
        Date fecha
        object detalle
    }
```

## 2. Estados de Destino

```mermaid
stateDiagram-v2
    [*] --> BORRADOR : Operador crea
    BORRADOR --> EN_REVISION : Operador dueño envía a revisión
    EN_REVISION --> PUBLICADO : Admin publica
    EN_REVISION --> BORRADOR : Admin devuelve (motivo obligatorio)
    PUBLICADO --> BORRADOR : Admin devuelve (motivo obligatorio)
    BORRADOR --> ARCHIVADO : Admin archiva
    EN_REVISION --> ARCHIVADO : Admin archiva
    PUBLICADO --> ARCHIVADO : Admin archiva
    ARCHIVADO --> [*]

    note right of BORRADOR
        Solo aquí el operador dueño
        puede editar el contenido.
        Las salidas se programan y
        editan también en PUBLICADO.
    end note
    note right of PUBLICADO
        Único estado visible
        en el catálogo público.
    end note
    note left of ARCHIVADO
        Fuera del catálogo; conserva
        historial, salidas y reseñas.
    end note
```

Cada transición agrega `{ de, a, actorId, fecha, motivo }` a `historial` y se ejecuta de forma condicional (`findOneAndUpdate({ _id, estado: <origen> })`). Si el estado ya cambió, responde 409.

## 3. Estados de Reserva

```mermaid
stateDiagram-v2
    [*] --> CONFIRMADA : POST /reservas<br/>(descuento atómico de cupos + Idempotency-Key)
    CONFIRMADA --> CANCELADA : Titular cancela antes de cierreReservas<br/>($inc +cupos solo si la transición ocurrió)
    CONFIRMADA --> ASISTIDA : Operador dueño marca asistencia<br/>después de fechaInicio
    CANCELADA --> [*]
    ASISTIDA --> [*] : habilita 1 reseña

    note right of CONFIRMADA
        Sin cupos suficientes o con
        reservas cerradas no se crea:
        409 SIN_CUPOS / RESERVAS_CERRADAS
    end note
```

## 4. Estados de Salida

```mermaid
stateDiagram-v2
    [*] --> PROGRAMADA : Operador dueño programa
    PROGRAMADA --> CANCELADA : Operador cancela (solo sin reservas activas)
    state PROGRAMADA {
        [*] --> Abierta
        Abierta --> Cerrada : now >= cierreReservas
        Cerrada --> EnCurso : now >= fechaInicio
    }
```

`Abierta`, `Cerrada` y `EnCurso` son subestados **calculados** a partir de las fechas; no se guardan.

## 5. Secuencia: disputa por el último cupo

```mermaid
sequenceDiagram
    autonumber
    participant A as App visitante 1
    participant B as App visitante 2
    participant API as API (ReservasService)
    participant DB as MongoDB (transacción)

    par Simultáneo
        A->>API: POST /reservas {salidaId, cupos:1}<br/>Idempotency-Key: k1
    and
        B->>API: POST /reservas {salidaId, cupos:1}<br/>Idempotency-Key: k2
    end
    Note over API,DB: session.withTransaction(): WriteConflict se reintenta, nunca 500
    API->>DB: findOneAndUpdate({_id, cuposDisponibles>=1, cierre>now}, $inc -1)
    DB-->>API: salida (cupos 1 → 0)
    API->>DB: insert reserva + clave k1 · commit
    API-->>A: 201 Created (reserva CONFIRMADA)
    API->>DB: findOneAndUpdate({_id, cuposDisponibles>=1, ...})
    DB-->>API: null (sin coincidencia)
    API->>DB: abort · insertOne clave k2 (409) fuera de la tx
    API-->>B: 409 SIN_CUPOS
    Note over A,B: Reintento de A con k1 → mismo 201 y mismo cuerpo, sin crear otra reserva
```

## 6. Secuencia: reseña creada sin conexión

```mermaid
sequenceDiagram
    autonumber
    participant U as Visitante
    participant App as App (cola persistente)
    participant Net as @capacitor/network
    participant API as API

    U->>App: Escribe reseña (sin red)
    App->>App: Borrador {clientId: UUID, ...}<br/>estado "Pendiente" en re:<userId>:cola-resenas
    Note over App: La app se cierra y se reabre: la cola sigue ahí
    Net-->>App: networkStatusChange(connected)
    loop Reintento con backoff exponencial
        App->>API: POST /resenas {clientId, reservaId, ...}<br/>(idempotencia antes que elegibilidad)
        alt 201 nueva o 200 ya existía (mismo clientId)
            API-->>App: reseña
            App->>App: estado "Sincronizada"
        else 409 / 422 (NO_ELEGIBLE, validación, RESENA_YA_EXISTE)
            API-->>App: {codigo, mensaje}
            App->>App: "Requiere corrección (motivo)"<br/>conserva el texto local, sin reintento
        else Error de red / 5xx
            App->>App: sigue "Pendiente", siguiente intento
        end
    end
```
