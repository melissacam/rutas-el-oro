import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Fondo vivo: 3 manchas de la paleta (mint/cyan/blue arriba, magenta/amber abajo).
 * Se pintan con gradientes radiales —ya difusos por naturaleza— en lugar de `filter: blur()`,
 * que en Android obliga a re-rasterizar cada cuadro. Solo se anima `transform` (compositor),
 * muy lento, y se detiene con prefers-reduced-motion.
 */
@Component({
  selector: 're-fondo-vivo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fondo" aria-hidden="true">
      <span class="mancha mancha--norte"></span>
      <span class="mancha mancha--costa"></span>
      <span class="mancha mancha--oro"></span>
      <span class="grano"></span>
    </div>
  `,
  styles: [
    `
      .fondo {
        position: fixed;
        inset: 0;
        z-index: -1;
        overflow: hidden;
        pointer-events: none;
        background: radial-gradient(140% 90% at 50% 0%, var(--re-noche-2), var(--re-noche) 60%);
      }
      :host-context(body.tema-claro) .fondo {
        background: radial-gradient(140% 90% at 50% 0%, #ffffff, var(--re-niebla) 60%);
      }
      .mancha {
        position: absolute;
        border-radius: 50%;
        will-change: transform;
        animation: deriva 46s ease-in-out infinite alternate;
      }
      .mancha--norte {
        width: 120vmax;
        height: 120vmax;
        top: -70vmax;
        left: -40vmax;
        background: radial-gradient(
          closest-side,
          rgba(var(--re-mint-rgb), 0.38),
          rgba(var(--re-cyan-rgb), 0.22) 45%,
          rgba(var(--re-blue-rgb), 0) 100%
        );
      }
      .mancha--costa {
        width: 100vmax;
        height: 100vmax;
        top: -45vmax;
        right: -55vmax;
        background: radial-gradient(closest-side, rgba(var(--re-blue-rgb), 0.42), rgba(var(--re-blue-rgb), 0) 100%);
        animation-duration: 58s;
        animation-delay: -12s;
      }
      .mancha--oro {
        width: 110vmax;
        height: 110vmax;
        bottom: -75vmax;
        left: -25vmax;
        background: radial-gradient(
          closest-side,
          rgba(var(--re-magenta-rgb), 0.26),
          rgba(var(--re-amber-rgb), 0.16) 50%,
          rgba(var(--re-amber-rgb), 0) 100%
        );
        animation-duration: 64s;
        animation-delay: -30s;
      }
      :host-context(body.tema-claro) .mancha {
        opacity: 0.55;
      }
      /* grano muy sutil: evita el "banding" de los gradientes en pantallas de 8 bits */
      .grano {
        position: absolute;
        inset: 0;
        opacity: 0.06;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E");
      }
      @keyframes deriva {
        0% {
          transform: translate3d(0, 0, 0) scale(1);
        }
        50% {
          transform: translate3d(6vmax, 4vmax, 0) scale(1.06);
        }
        100% {
          transform: translate3d(-4vmax, 7vmax, 0) scale(0.97);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .mancha {
          animation: none;
        }
      }
    `,
  ],
})
export class FondoVivoComponent {}
