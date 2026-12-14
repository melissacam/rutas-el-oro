# Evidencias

Lista de comprobación de los requisitos. Cada uno se apoya en dos cosas:

- **Pruebas automáticas** de la API: `cd api && npm test` corre 81 pruebas e2e con MongoDB en memoria, sin tocar Atlas.
- **Capturas** de la app. Las `android-*` salen del APK debug en el emulador (Pixel 10, Android 17), con la API corriendo en la PC y los datos de `npm run seed`. Las `web-*` salen de Chrome con una ventana de 412 × 915.

Las capturas están reducidas a 540 px de ancho.

## Cómo reproducir

1. `cd api && npm run seed && npm run start:dev`
2. `cd app && npm run android:ejecutar` (con el emulador abierto). También sirve `npm start` para el navegador.
3. Ingresa con las cuentas del [README](../../README.md#cuentas-y-datos-de-demostración). La contraseña es `RutasElOro2026!`.
4. Para probar sin conexión en Android, activa el **modo avión** del emulador. En Chrome, usa DevTools → Network → Offline.

## Lista de comprobación

### Android (Capacitor)

- [x] Ícono y pantalla de arranque propios, sin los de la plantilla: [arranque](android-01-arranque.jpg), [ícono](android-02-icono.jpg)
- [x] La app llega a la API de la PC desde el emulador (`10.0.2.2`). El tráfico sin cifrar está acotado por `network_security_config.xml`
- [x] La barra de estado cambia con el tema: [oscuro](android-03-busqueda.jpg), [claro](android-15-tema-claro.jpg), [sobre el mapa](android-07-mapa.jpg)
- [x] La sesión, el itinerario y la cola de reseñas sobreviven a un reinicio real del proceso (`am force-stop`): [cola tras reiniciar](android-12-cola-tras-reinicio.jpg)
- [x] El JWT no aparece en logcat (`loggingBehavior: 'none'`); `allowBackup="false"`
- [x] Se compilan las variantes debug y release (`assembleDebug`, `assembleRelease`)

### RF01 Sesión y datos por usuario

- [x] Registro siempre como VISITANTE; email repetido → 409; contraseña con argon2id; token alterado → 401 (`auth.e2e-spec.ts`)
- [x] Límite de intentos de ingreso → 429 (`rate-limit.e2e-spec.ts`)
- [x] Las pestañas cambian según el rol: [visitante](android-16-itinerario.jpg), [operador](android-17-operador-panel.jpg), [admin](android-18-admin-revision.jpg)
- [x] Aislamiento por cuenta: visitante2 no ve el itinerario ni las reseñas de visitante1 en el mismo teléfono. Las llaves locales son `re:<userId>:…` (ver [modelo de datos](../modelo-datos.md#datos-locales-por-cuenta))

### RF02 Catálogo, detalle y mapa

- [x] Búsqueda por texto con espera de 400 ms y filtros por cantón y categoría: [búsqueda](android-03-busqueda.jpg)
- [x] El catálogo solo muestra destinos PUBLICADO; el ARCHIVADO desaparece pero conserva su historial (`destinos.e2e-spec.ts`)
- [x] Ficha con salidas, reseñas y promedio: [detalle](android-04-detalle.jpg), [reseñas y promedio](web-10-ficha-resenas-promedio.jpg)
- [x] Mapa Leaflet con teselas de OpenStreetMap y un marcador por destino: [mapa](android-07-mapa.jpg)
- [x] "Abrir en app de mapas" lanza el intent `geo:`, que abre Google Maps en el emulador: [intent](android-08-intent-geo.jpg)
- [x] Sin red, el catálogo muestra el estado de error con "Reintentar", y los filtros se recuperan solos al volver la conexión: [sin red](android-14-catalogo-sin-red.jpg)

### RF03 Gestión del operador y revisión del admin

- [x] Un operador no edita, no envía a revisión ni ve los borradores de otro (403/404); el `operadorId` del cuerpo se ignora (`destinos.e2e-spec.ts`)
- [x] Coordenadas fuera de El Oro → 422 con el campo señalado; la Isla Santa Clara sí vale
- [x] Coordenadas elegidas en el mapa: [formulario](web-01-operador-coordenadas-mapa.jpg); envío a revisión: [en revisión](web-02-operador-en-revision.jpg)
- [x] El admin devuelve a borrador con motivo obligatorio y el operador lo ve: [devolver](web-03-admin-devuelve.jpg), [motivo](web-04-operador-ve-motivo.jpg)
- [x] Transición inválida → 409 `TRANSICION_INVALIDA`; editar en revisión → 409 `DESTINO_NO_EDITABLE`
- [x] Salidas: no se cambia la capacidad ni la fecha con reservas activas (409), y la carrera entre editar la capacidad y reservar deja el aforo coherente (`salidas.e2e-spec.ts`)

### RF04 Reservas en línea con `Idempotency-Key`

- [x] Hoja de reserva y confirmación en el dispositivo: [hoja](android-05-hoja-reserva.jpg), [confirmada](android-06-reserva-confirmada.jpg)
- [x] Sin red, la hoja lo explica y deshabilita el botón: [sin red](web-05-reserva-sin-red.jpg)
- [x] Último cupo: dos reservas simultáneas → exactamente un 201 y un 409; con 10 peticiones simultáneas por 3 cupos → 3 × 201, 7 × 409 y ningún 500 (`reservas.e2e-spec.ts`)
- [x] Misma clave y mismo cuerpo → misma respuesta, una sola reserva y cupos descontados una vez; la misma clave enviada 5 veces a la vez → una sola reserva
- [x] Misma clave con otro cuerpo → 422 `IDEMPOTENCY_KEY_REUTILIZADA`; sin clave → 400
- [x] Dos cancelaciones simultáneas → una 200 y una 409; los cupos se liberan una sola vez

### RF05 Itinerario sin conexión

- [x] En modo avión el itinerario sigue disponible y dice "Actualizado: <fecha> · sin conexión": [modo avión](android-09-itinerario-modo-avion.jpg)
- [x] Reordenar con `ion-reorder` (arrastre real) y el orden persiste: [ordenando](web-06-itinerario-reorder.jpg)
- [x] La fecha tentativa vacía se muestra como "Sin fecha": [itinerario](android-16-itinerario.jpg)
- [x] Mis reservas en modo avión muestra la copia guardada con su fecha: [copia](android-10-reservas-copia-modo-avion.jpg)

### RF06 Cola de reseñas

- [x] Reseña escrita en modo avión → **Pendiente**: [pendiente](android-11-resena-pendiente.jpg)
- [x] Reinicio de la app todavía en modo avión → sigue Pendiente: [tras reiniciar](android-12-cola-tras-reinicio.jpg)
- [x] Se quita el modo avión → **Sincronizada** sin tocar nada: [sincronizada](android-13-cola-sincronizada.jpg)
- [x] La API no responde → reintentos con espera creciente y "Próximo intento en …": [espera](web-07-cola-backoff.jpg)
- [x] Otro dispositivo publicó primero → **Requiere corrección**, sin reintentos: [corrección](web-08-requiere-correccion.jpg)
- [x] Dos envíos simultáneos del mismo borrador → un 201 y un 200 con la misma reseña; queda 1 documento. La idempotencia se revisa antes que la elegibilidad (`resenas.e2e-spec.ts`)

### RF07 Indicadores y moderación

- [x] Cifras de toda la provincia, con la ocupación como cifra principal y un medidor: [cifras](android-20-admin-cifras.jpg)
- [x] Reservas por estado: barra con paleta validada para daltonismo y tabla con nombres, números y porcentajes: [tabla](android-21-admin-cifras-tabla.jpg)
- [x] Las Lajas: 5 de 10 cupos (50 %), la cancelada no suma; Portovelo cuenta el destino ARCHIVADO; sin salidas → `null` ("Sin datos"), no 0 (`moderacion-indicadores.e2e-spec.ts`)
- [x] Bandeja de moderación con Visibles, Ocultas y Todas: [reseñas](android-19-admin-resenas.jpg)
- [x] Ocultar exige motivo; con dos admins a la vez → un 200 y un 409, y una sola auditoría
- [x] La reseña oculta sale del listado público, del promedio y de los indicadores; el autor ve el motivo: [autor](web-09-autor-ve-motivo-ocultamiento.jpg)

## Accesibilidad y diseño

- [x] Cada estado lleva texto además de color (insignias Pendiente, Sincronizada, Visible, Oculta; píldora "Sin conexión")
- [x] Todos los campos tienen `label` o `aria-label`; las fechas del itinerario dicen a qué destino pertenecen
- [x] Iconos SVG propios, fuentes locales, sin emojis; textos en español de Ecuador
- [x] Contrastes y paleta documentados en [diseno.md](../diseno.md); guía viva en `/style-guide`

## Qué falta hacer a mano

- Probar en un **teléfono físico**: se usa el APK debug y la IP de la PC (ver el README). Lo verificado aquí corrió en el emulador.
- Firmar un APK release: hace falta un keystore propio, que no se versiona (`*.jks` y `*.keystore` están en `.gitignore`).
