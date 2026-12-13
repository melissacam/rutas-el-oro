# Sistema visual: "vidrio líquido" de El Oro

Referencia viva: ruta `/style-guide` de la app (`app/src/app/paginas/style-guide/`).

## Paleta y contraste (WCAG 2.x)

| Color | Base | Texto sobre oscuro `#0B1430` | Texto sobre claro `#F3F7FB` |
|---|---|---|---|
| Menta | `#34E5A4` | 11.14:1 | `#0F714D` (−30 %) 5.59:1 |
| Cian | `#34CDE5` | 9.52:1 | `#0F6471` (−30 %) 6.33:1 |
| Ámbar | `#E5A434` | 8.38:1 | `#714D0F` (−30 %) 7.04:1 |
| Azul | `#3475E5` | 4.17:1 → como texto usa el tint (+15 %): 7.15:1 | shade `#14479F` 8.02:1 |
| Magenta | `#E53475` | 4.39:1 → como texto usa el tint: 6.79:1 | shade `#9F1447` 7.32:1 |

- El shade de −20 % de menta, cian y ámbar no llega a 4.5:1 sobre el fondo claro (3.14, 3.69 y 4.21). Por eso, como texto, en el tema claro se usa la variante de −30 %.
- Con texto blanco, los rellenos de botón son azul `#1D66E2` (5.18:1) y magenta `#D91C61` (4.90:1). El azul base solo da 4.36:1.
- Texto principal `#EAF2FF` sobre `#0B1430`: 16.11:1. Texto secundario `#A9B8D6`: 9.09:1. En el tema claro, `#4A5B75`: 6.41:1.
- Ningún estado se comunica solo con color: la insignia `re-estado` siempre lleva texto, icono y color.

Correspondencia con Ionic: `primary` = relleno azul, `secondary` = cian, `tertiary`/`warning` = ámbar, `success` = menta, `danger` = relleno magenta (`app/src/theme/_ionic.scss`).

## Capas de vidrio

- `.vidrio`: degradado translúcido, `backdrop-filter: blur(20px) saturate(160%)`, borde degradado de 1 px (máscara `xor`), reflejo radial y sombra tintada de azul. Si el navegador no soporta `backdrop-filter` (`@supports`), cae a un fondo casi opaco.
- `.vidrio--ligero`: el mismo aspecto, pero sin desenfoque. Se usa en elementos que se repiten en listas largas.
- Nunca se anida vidrio dentro de vidrio: el interior pasa a ser `--re-sobre-vidrio`.
- Las barras (header condensado y tab bar) añaden `--re-velo-barra` bajo el vidrio para que el texto que pasa por debajo no compita con el título.

## Rendimiento en Android

- El fondo vivo usa 3 manchas de `radial-gradient` que se animan solo con `transform`, en ciclos de 46–64 s. Así se evitan los filtros `blur()` animados.
- El desenfoque solo va en las superficies fijas o en pocas tarjetas. En las listas se usa `.vidrio--ligero`.
- La directiva del header condensable solo toca el DOM cuando cambia de estado, no en cada evento de scroll.
- Con `prefers-reduced-motion` se detienen el fondo y las escalas de presión.

## Para no parecer "hecho por IA"

- Formas orgánicas: radios asimétricos, borde inferior en ola (`.borde-ola`), fotos con máscara de "piedra de río" y chips en forma de gota.
- Iconos propios (`compartido/icono/iconos.ts`): hoja de banano, manglar, lingote, pepita, cacao, ola, cerro, balcón zarumeño y brújula, además de los de navegación y estado. Están en 24×24 con trazo de 1.75. Ionicons solo se usa para cerrar y volver.
- La calificación se muestra con pepitas de oro, no con estrellas.
- Fuentes locales (`@fontsource-variable`, funcionan sin red): Bricolage Grotesque para títulos y Plus Jakarta Sans para el texto. No se usan Inter ni Roboto.
- No hay emojis ni degradados morado-azul. El texto está en español de Ecuador ("Revisa el correo", "Tu ruta todavía está en blanco").
- Los estados vacíos y de error llevan una ilustración propia: cerros, ruta punteada y manglar. Hay una variante sin red.

## Componentes compartidos

| Selector | Uso |
|---|---|
| `re-icono` | `nombre`, `etiqueta` (si se indica, el icono es accesible; si no, es decorativo), `macizo` |
| `re-estado` | insignia para Destino, Salida, Reserva y la cola de reseñas |
| `re-calificacion` | solo lectura o editable (grupo de radios; se maneja con las flechas) |
| `re-estado-vacio` | ilustración + título + texto + acción proyectada; variante `sin-red` |
| `ion-content[reHeaderCondensable]` | condensa el `ion-header.header-vidrio` hermano |
| `re-fondo-vivo` | fondo animado global |
