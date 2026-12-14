# Rutas de El Oro

Caso de estudio de Programación Móvil. Es una app Ionic + Angular + Capacitor para explorar destinos turísticos de la provincia de El Oro (Ecuador), reservar salidas guiadas, armar un itinerario que funciona sin conexión y dejar reseñas. La acompaña una API REST (NestJS + MongoDB Atlas) que controla permisos, cupos y estados.

Actores: **visitante** (explora, reserva, reseña), **operador** (publica destinos y salidas, registra asistencia) y **admin** (revisa destinos, modera reseñas y consulta indicadores).

## Estructura

```
├── api/    # NestJS 11 + Mongoose 9 (Node 24)
├── app/    # Ionic 7.2.0 + Angular 16.2 + Capacitor 8.7 (Android en app/android)
└── docs/   # modelo de datos, diagramas Mermaid, openapi.yaml, sistema visual, evidencias
```

## Requisitos

| Para | Necesitas |
|---|---|
| API y app web | Node.js 24 y npm 11. Una base MongoDB que corra como replica set (Atlas sirve: las reservas usan transacciones) |
| Pruebas de la API | Nada más: levantan MongoDB en memoria (`mongodb-memory-server`, binario 8.2.6). La primera vez descargan el binario |
| Android | JDK 21, Android SDK (platform 36, build-tools 36) y un emulador o un teléfono con depuración USB |

## 1. API

```bash
cd api
npm install
cp .env.example .env     # completa MONGODB_URI y JWT_SECRET (ver abajo)
npm run seed             # borra y recrea los datos de demo (idempotente)
npm run start:dev        # http://localhost:3000/api · Swagger en /api/docs
npm test                 # 81 pruebas e2e con MongoDB en memoria; no toca Atlas
```

Variables de `api/.env` (el archivo está en `.gitignore`; `.env.example` solo tiene marcadores):

| Variable | Qué es |
|---|---|
| `MONGODB_URI` | Cadena de conexión `mongodb+srv://…/rutas_el_oro` |
| `JWT_SECRET` | Secreto largo y aleatorio: `node -e "console.log(require('crypto').randomBytes(64).toString('base64url'))"` |
| `JWT_EXPIRES_IN` | Vigencia del token (por defecto `1d`) |
| `PORT` | Puerto HTTP (por defecto 3000) |
| `CORS_ORIGINS` | Orígenes permitidos. Incluye `http://localhost`, que es el origen de la app dentro de Android |
| `LOGIN_RATE_LIMIT`, `LOGIN_RATE_TTL_MS` | Intentos de ingreso por IP y ventana (5 por minuto) |

> npm 11 no ejecuta scripts de instalación sin permiso. No hace falta aprobar ninguno: `argon2` trae binarios precompilados y `@scarf/scarf` es telemetría.

## 2. App en el navegador

Con la API corriendo:

```bash
cd app
npm install
npm start            # http://localhost:8100  (guía de estilo en /style-guide)
npm run typecheck
npm run build        # genera www/
```

La app busca la API en `http://<mismo host>:3000/api`. Para otra dirección se fija `localStorage['re.apiUrl']`.

## 3. App en Android

```bash
cd app
npm run android:sync       # ng build + cap sync android
npm run android:abrir      # abre el proyecto en Android Studio (Run ▶)
# o, sin Android Studio, con el emulador ya abierto:
npm run android:ejecutar   # ng build + cap run android
```

Por línea de comandos (Windows; en macOS o Linux usa `./gradlew`):

```bash
cd app/android
# JAVA_HOME debe apuntar a un JDK 21 (Gradle 8.14 no corre con Java 25)
gradlew.bat assembleDebug          # app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

`app/android/local.properties` (no versionado) indica dónde está el SDK: `sdk.dir=C\:\\Users\\<usuario>\\AppData\\Local\\Android\\Sdk`. Android Studio lo crea solo.

**Cómo llega el teléfono a la API**

| Dónde corre la app | URL de la API | Qué hacer |
|---|---|---|
| Emulador | `http://10.0.2.2:3000/api` (10.0.2.2 es la PC vista desde el emulador) | Nada: es el valor por defecto en Android |
| Teléfono físico (misma red wifi) | `http://<IP de la PC>:3000/api` | Usa el APK **debug**. Abre la app, conéctala a la PC y en `chrome://inspect` ejecuta `localStorage.setItem('re.apiUrl', 'http://192.168.x.x:3000/api')`; luego recarga |

Decisiones de la configuración nativa (`app/capacitor.config.ts`, `app/android/app/src/*/res/xml/network_security_config.xml`):

- **`androidScheme: 'http'`.** La API de desarrollo no tiene TLS. Con el esquema por defecto (`https://localhost`), el WebView bloquea las llamadas a `http://10.0.2.2` por contenido mixto.
- **Tráfico sin cifrar acotado.** La variante release solo lo permite hacia `10.0.2.2` y `localhost`. La debug lo abre a cualquier host, para poder usar la IP de la PC desde un teléfono. Una API publicada debe servirse por https.
- **`allowBackup="false"`.** El token de sesión y los datos locales no viajan a los respaldos de Google.
- **`loggingBehavior: 'none'`.** Por defecto, Capacitor escribe en logcat cada resultado de plugin, incluido el JWT que devuelve Preferences al restaurar la sesión. Para depurar se usa `chrome://inspect`.
- **Barra de estado.** `@capacitor/status-bar` cambia el color de los iconos del sistema junto con el tema de la app (claros sobre el tema oscuro, oscuros sobre el claro).
- **Ícono y pantalla de arranque propios.** Son drawables vectoriales con el ícono "lingote" de la app, sin PNG por densidad.

> La carpeta del proyecto contiene "Programación". El Android Gradle Plugin rechaza las rutas con caracteres no ASCII, salvo que se active `android.overridePathCheck=true` (ya está en `gradle.properties`). Con AGP 8.13 la compilación funciona. Si alguna herramienta fallara, compila desde una unidad virtual: `subst R: "<ruta del proyecto>"`.

## Cuentas y datos de demostración

Contraseña común: `RutasElOro2026!` (en la base solo se guarda su hash argon2id).

| Correo | Rol |
|---|---|
| admin@rutas.ec | ADMIN |
| operador.a@rutas.ec | OPERADOR (Jambelí, Puerto Bolívar, Zaruma, El Sexmo) |
| operador.b@rutas.ec | OPERADOR (Magner Turner, Puyango, Arenillas, Buenaventura) |
| visitante1@rutas.ec | VISITANTE (Daniela Ramírez) |
| visitante2@rutas.ec | VISITANTE (Jorge Aguilar) |

Escenarios que deja `npm run seed`. Las fechas son relativas al momento en que se corre:

| Salida | Para qué sirve |
|---|---|
| Isla Jambelí, en 7 días (capacidad 6, queda 1 cupo) | Disputa por el último cupo: dos reservas simultáneas dan un 201 y un 409 `SIN_CUPOS` |
| Centro de Zaruma, empezó hace 2 h | El operador A registra la asistencia de visitante1 y visitante2 |
| Puyango A y B, ya realizadas (capacidad 4 + 6) | Indicadores de Las Lajas: 5 de 10 cupos ocupados, es decir 50 %. La reserva cancelada no cuenta |
| Puyango A, reserva ASISTIDA de visitante1 (sin reseña) | Reseña creada sin conexión. visitante2 ya tiene reseñas sembradas en Puyango A y Magner Turner |
| Zaruma, en 5 días (visitante1 con 2 cupos) | Cancelar libera 2 cupos una sola vez |
| Mina El Sexmo (destino en revisión) | No admite reservas: 409 `SALIDA_NO_DISPONIBLE` |
| Museo Magner Turner (destino archivado) | Conserva su salida y su reserva en el historial, y cuenta en los indicadores de Portovelo |

## Qué hace la app

| Requisito | Dónde se ve |
|---|---|
| RF01 Sesión | Ingresar y registrarse. La sesión se restaura al abrir la app. Los datos locales van en `re:<userId>:…`, así que dos cuentas en el mismo teléfono no ven el itinerario ni las reseñas de la otra |
| RF02 Catálogo | Explorar con scroll infinito y filtros por cantón, categoría y texto (con espera de 400 ms al escribir). Ficha del destino con salidas, reseñas y promedio. Mapa Leaflet con teselas de OpenStreetMap y botón "Abrir en app de mapas" (intent `geo:`) |
| RF03 Gestión | El operador crea y edita destinos en borrador (coordenadas desde el mapa), los envía a revisión, programa salidas y registra asistencia. El admin publica, devuelve con motivo o archiva, y ve el historial de transiciones |
| RF04 Reservas | Solo en línea, con `Idempotency-Key`: un reintento por mala señal no duplica la reserva ni descuenta cupos dos veces. Se puede cancelar antes del cierre |
| RF05 Itinerario | Funciona sin conexión: agregar, quitar, ordenar con `ion-reorder` y fijar una fecha tentativa. Muestra "Actualizado: <fecha>" |
| RF06 Reseñas | Cola persistente con estados Pendiente → Sincronizada o Requiere corrección. Reintento con espera creciente (2 s, 4 s, 8 s… hasta 5 min) y al volver la conexión. El autor puede editar su reseña |
| RF07 Indicadores | El admin ve por cantón y rango de fechas: ocupación, salidas, reservas por estado, calificación promedio y reseñas visibles. También modera reseñas (ocultar con motivo y volver a mostrar) |

Los guards de rutas solo ocultan pantallas. La API vuelve a validar rol y propiedad en cada operación.

**Sin conexión**

| Función | Sin red | Detalle |
|---|---|---|
| Itinerario | Sí, completo | Guardado en el teléfono. La cabecera indica la fecha de la última copia y que se está sin conexión |
| Escribir reseña | Sí | Queda Pendiente y se envía sola. Un 409 o 422 la deja en Requiere corrección, sin reintento. Las fallas de red o 5xx se reintentan |
| Mis reservas | Solo lectura | Muestra la última copia guardada con su fecha. Cancelar necesita conexión |
| Catálogo, ficha, mapa | No | Pantalla de error con "Reintentar". Los filtros de categoría se cargan solos cuando vuelve la red |
| Reservar | No | La hoja lo dice y deshabilita el botón: el cupo solo se garantiza en el servidor |

**Reseñas moderadas e indicadores**

- El promedio de calificación se calcula al leer, con una agregación sobre las reseñas visibles. No se guarda en el destino, así que ocultar, mostrar o editar una reseña lo actualiza sin pasos extra.
- Ocultar exige un motivo de al menos 5 caracteres. Es una transición condicional (`visible: true → false`) dentro de una transacción con su registro de auditoría: si dos admins ocultan a la vez, uno recibe 200 y el otro 409 `TRANSICION_INVALIDA`, y queda una sola auditoría.
- Una reseña oculta sigue oculta después de que su autor la edita: editar no es una vía para saltarse la moderación. El autor ve el motivo.
- Los indicadores cuentan las salidas no canceladas del rango e incluyen los destinos archivados. Cuando no hay datos, la API responde `null` y la app muestra "Sin datos" en vez de 0 %. Las fechas se toman como días completos en hora de Ecuador (UTC−5).
- La barra de reservas por estado usa una paleta validada para daltonismo en ambos temas, y va acompañada de una tabla con nombres y números: el color nunca es la única señal.

## Seguridad

- La URI de Atlas y el `JWT_SECRET` viven solo en `api/.env`, que no se versiona.
- Las contraseñas se guardan con argon2id, el ingreso tiene límite de intentos por IP y los tokens JWT (HS256) expiran.
- Cada operación valida rol y propiedad en la API: un operador no puede tocar los destinos ni las salidas de otro, y un visitante solo ve sus reservas y reseñas.
- **Dependencias.** `npm audit --omit=dev` reporta vulnerabilidades en Angular 16, que ya no tiene soporte. Las correcciones existen solo en Angular 20 o posterior, y esas versiones no son compatibles con Ionic 7.2.0, que el enunciado exige en versión exacta. Para reducir el riesgo, la app nunca usa `[innerHTML]`, `bypassSecurityTrust*` ni HTML construido con datos de la API o del usuario: todo se muestra con interpolación, que Angular escapa. Los iconos SVG son constantes del código.

## Documentación

- [Modelo de datos y decisiones de consistencia](docs/modelo-datos.md)
- [Diagramas: ER, estados de Destino, Reserva y Salida, secuencias de la demo](docs/diagramas.md)
- [Contrato OpenAPI 3](docs/openapi.yaml): 29 rutas y 33 operaciones, las mismas que exponen los controladores. Con la API corriendo también se sirve en `/api/docs`
- [Sistema visual: paleta, contraste, vidrio y componentes](docs/diseno.md)
- [Lista de evidencias con capturas del emulador Android](docs/evidencias/README.md)

## ¿Por qué MongoDB?

1. **Modelo de documentos.** Un destino con sus imágenes, coordenadas e historial de transiciones se lee y escribe como una unidad. El historial y el ocultamiento de reseñas son subdocumentos que solo se agregan, sin tablas de unión.
2. **Transacciones multi-documento.** MongoDB Atlas corre como replica set, así que el descuento de cupos y la creación de la reserva (o la cancelación y la liberación de cupos) se confirman juntos o no se confirman.
3. **Operaciones atómicas condicionales.** `findOneAndUpdate` con la condición de negocio en el filtro (`cuposDisponibles >= n`, `estado: 'CONFIRMADA'`) evita las carreras de "leer, comparar y escribir". Esto resuelve el caso de dos personas reservando el último cupo.
4. **Índices únicos para la idempotencia.** `{usuarioId, key}` en las claves de idempotencia, más `reservaId` y `{visitanteId, clientId}` en las reseñas. Así la base de datos rechaza los duplicados aunque lleguen dos reintentos a la vez desde una zona con conectividad intermitente.
5. **Geoespacial y agregaciones.** El índice `2dsphere` sirve para las coordenadas. El aggregation pipeline calcula los indicadores de ocupación y calificación sin sacar los datos de la base.

## Versiones verificadas

| Herramienta | Versión |
|---|---|
| Node.js / npm | 24.21.0 / 11.19.0 |
| `@ionic/angular` | 7.2.0 (exacto) |
| Angular | 16.2.x (CLI local 16.2.16) |
| Capacitor (core, android, cli) | 8.7.1 · plugins network y preferences 8.0.1, status-bar 8.0.4 |
| Leaflet | 1.9.4 |
| NestJS / Mongoose / driver mongodb | 11.2 / 9.13.4 / 7.9.1 (Mongoose 8 descartado por avisos críticos del driver 6.x) |
| Jest / mongodb-memory-server | 30 / 12.0.0 (binario MongoDB 8.2.6) |
| MongoDB Atlas | 8.0 (replica set) |
| Android | compileSdk y targetSdk 36, minSdk 24, AGP 8.13.0, Gradle 8.14.3, JDK 21 |
| Emulador de prueba | Pixel 10, Android 17 (API 37), imagen Google APIs con Play Store |
