import { Directive, ElementRef, HostListener, Input, Renderer2 } from '@angular/core';

/**
 * <ion-header class="header-vidrio">…</ion-header>
 * <ion-content [scrollEvents]="true" reHeaderCondensable> … </ion-content>
 * Añade la clase `condensado` al <ion-header> hermano (misma página) cuando el scroll pasa el umbral.
 * Solo toca el DOM cuando cambia el estado (no en cada evento de scroll): evita trabajo en Android de gama baja.
 */
@Directive({
  selector: 'ion-content[reHeaderCondensable]',
  standalone: true,
})
export class HeaderCondensableDirective {
  @Input() umbral = 24;

  private condensado = false;
  private header: Element | null = null;

  constructor(
    private readonly renderer: Renderer2,
    private readonly host: ElementRef<HTMLElement>,
  ) {}

  @HostListener('ionScroll', ['$event'])
  alDesplazar(ev: Event): void {
    const scrollTop = (ev as CustomEvent<{ scrollTop?: number }>).detail?.scrollTop ?? 0;
    const debe = scrollTop > this.umbral;
    if (debe === this.condensado) return;
    this.condensado = debe;
    this.header ??= this.host.nativeElement.parentElement?.querySelector(':scope > ion-header') ?? null;
    if (!this.header) return;
    if (debe) this.renderer.addClass(this.header, 'condensado');
    else this.renderer.removeClass(this.header, 'condensado');
  }
}
