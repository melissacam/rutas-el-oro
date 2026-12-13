import { NgFor, NgIf } from '@angular/common';
import { Component, inject, Input, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { CatalogoService } from '../../core/api/catalogo.service';
import { GestionService } from '../../core/api/gestion.service';
import { ErrorApp } from '../../core/errores';
import { Destino, EstadoDestino, Transicion } from '../../core/modelos';
import { AvisosService } from '../../compartido/avisos.service';
import { EstadoInsigniaComponent } from '../../compartido/estado/estado-insignia.component';
import { FechaPipe, iconoDeCategoria } from '../../compartido/formato';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { MapaComponent, MarcadorMapa } from '../../compartido/mapa/mapa.component';
import { PortadaDestinoComponent } from '../../compartido/portada/portada-destino.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';

const TEXTO_ESTADO: Record<EstadoDestino, string> = {
  BORRADOR: 'Borrador',
  EN_REVISION: 'En revisión',
  PUBLICADO: 'Publicado',
  ARCHIVADO: 'Archivado',
};

@Component({
  selector: 're-revisar-destino',
  standalone: true,
  imports: [NgIf, NgFor, RouterLink, IonicModule, IconoComponent, EstadoInsigniaComponent, PortadaDestinoComponent, MapaComponent, EstadoVacioComponent, FechaPipe],
  template: `
    <ion-header class="header-vidrio condensado ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/tabs/revision" text="" icon="arrow-back-outline" aria-label="Volver"></ion-back-button></ion-buttons>
        <ion-title><span class="titulo-header">Revisar destino</span></ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true">
      <main class="pagina">
        <ion-skeleton-text *ngIf="estado === 'cargando'" [animated]="true" class="sk"></ion-skeleton-text>
        <div *ngIf="estado === 'error'" class="vidrio tarjeta-organica">
          <re-estado-vacio titulo="No pudimos abrir el destino" [texto]="error"><ion-button (click)="cargar()">Reintentar</ion-button></re-estado-vacio>
        </div>

        <ng-container *ngIf="estado === 'listo' && destino as d">
          <article class="vidrio tarjeta-organica cabecera">
            <re-portada-destino class="portada mascara-organica" [destino]="d" />
            <div>
              <div class="meta">
                <re-estado [estado]="d.estado" />
                <span *ngIf="d.categoria as c" class="chip chip--gota"><re-icono [nombre]="icono" />{{ c.nombre }}</span>
              </div>
              <h1 class="display display-m">{{ d.nombre }}</h1>
              <p class="dato-linea"><re-icono nombre="ruta" />{{ d.canton }}</p>
            </div>
          </article>

          <section class="seccion">
            <p class="descripcion">{{ d.descripcion }}</p>
          </section>

          <section class="seccion">
            <re-mapa class="mini-mapa" [marcadores]="marcador" [centro]="d.coordenadas" [zoom]="12" [etiqueta]="'Ubicación de ' + d.nombre" />
            <p class="dato-linea"><re-icono nombre="brujula" /><span class="cifra">{{ d.coordenadas.lat.toFixed(5) }}, {{ d.coordenadas.lng.toFixed(5) }}</span></p>
          </section>

          <!-- Decisión -->
          <section class="seccion vidrio tarjeta-organica bloque-vidrio">
            <h2 class="display">Decisión</h2>
            <p class="texto-suave" *ngIf="d.estado === 'EN_REVISION'">Revisa nombre, descripción, cantón y ubicación. Si algo falta, devuélvelo con un motivo claro para el operador.</p>
            <p class="texto-suave" *ngIf="d.estado === 'PUBLICADO'">Está en el catálogo. Puedes devolverlo a borrador (con motivo) o archivarlo: conserva historial, salidas y reseñas.</p>
            <p class="texto-suave" *ngIf="d.estado === 'BORRADOR'">El operador todavía lo está preparando.</p>
            <p class="texto-suave" *ngIf="d.estado === 'ARCHIVADO'">Archivado. No hay más transiciones posibles.</p>
            <div class="fila-acciones">
              <ion-button *ngIf="d.estado === 'EN_REVISION'" (click)="publicar()" [disabled]="procesando">
                <re-icono nombre="sincronizada" slot="start" />Publicar
              </ion-button>
              <ion-button *ngIf="d.estado === 'EN_REVISION' || d.estado === 'PUBLICADO'" class="boton-vidrio" (click)="devolver()" [disabled]="procesando">
                <re-icono nombre="corregir" slot="start" />Devolver a borrador
              </ion-button>
              <ion-button *ngIf="d.estado !== 'ARCHIVADO'" fill="outline" color="danger" (click)="archivar()" [disabled]="procesando">Archivar</ion-button>
            </div>
          </section>

          <!-- Historial -->
          <section class="seccion">
            <div class="seccion__titulo"><h2 class="display">Historial</h2></div>
            <ol class="historial">
              <li *ngFor="let h of historial">
                <span class="punto" aria-hidden="true"></span>
                <div>
                  <strong>{{ h.de ? texto(h.de) + ' → ' : 'Creado como ' }}{{ texto(h.a) }}</strong>
                  <span class="texto-suave">{{ h.fecha | fecha: 'completa' }}</span>
                  <p *ngIf="h.motivo" class="motivo">“{{ h.motivo }}”</p>
                </div>
              </li>
            </ol>
          </section>
        </ng-container>
      </main>
    </ion-content>
  `,
  styles: [
    `
      .sk { height: 320px; border-radius: 26px; --background: rgba(var(--re-cyan-rgb), 0.12); }
      .cabecera { display: grid; grid-template-columns: 34% 1fr; gap: 1rem; padding: 0.8rem 1rem 1rem 0.8rem; align-items: center; }
      .portada { height: 130px; --tam-icono: 2.6rem; }
      .meta { display: flex; flex-wrap: wrap; gap: 0.4rem; }
      h1 { margin: 0.5rem 0 0.25rem; }
      .descripcion { margin: 0 0.25rem; line-height: 1.6; white-space: pre-line; }
      .mini-mapa { height: 200px; border-radius: 22px 22px 22px 8px; border: 1px solid var(--ion-border-color); margin-bottom: 0.5rem; }
      h2 { margin: 0 0 0.4rem; font-size: 1.2rem; }
      .historial { list-style: none; margin: 0; padding: 0 0 0 0.4rem; }
      .historial li { position: relative; display: flex; gap: 0.8rem; padding: 0 0 1rem 0; }
      .historial li:not(:last-child)::after {
        content: ''; position: absolute; left: 6px; top: 16px; bottom: 0; width: 2px;
        background: repeating-linear-gradient(to bottom, var(--re-texto-suave) 0 3px, transparent 3px 7px); opacity: 0.5;
      }
      .punto { flex: none; width: 14px; height: 14px; margin-top: 3px; border-radius: 50% 50% 50% 20%; background: var(--re-cyan); }
      .historial div { display: grid; gap: 0.15rem; font-size: 0.88rem; }
      .motivo { margin: 0.2rem 0 0; padding: 0.4rem 0.65rem; border-radius: 12px; background: var(--re-sobre-vidrio); font-style: italic; }
    `,
  ],
})
export class RevisarDestinoPage implements OnInit {
  @Input({ required: true }) id!: string;

  private readonly catalogo = inject(CatalogoService);
  private readonly gestion = inject(GestionService);
  private readonly avisos = inject(AvisosService);

  destino: Destino | null = null;
  estado: 'cargando' | 'listo' | 'error' = 'cargando';
  error = '';
  procesando = false;

  get icono() {
    return iconoDeCategoria(this.destino?.categoria?.icono);
  }
  get marcador(): MarcadorMapa[] {
    return this.destino ? [{ id: this.destino.id, coordenadas: this.destino.coordenadas, titulo: this.destino.nombre, tono: 'amber' }] : [];
  }
  get historial(): Transicion[] {
    return [...(this.destino?.historial ?? [])].reverse();
  }

  texto(e: EstadoDestino): string {
    return TEXTO_ESTADO[e];
  }

  ngOnInit(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.estado = 'cargando';
    try {
      this.destino = await this.catalogo.detalle(this.id);
      this.estado = 'listo';
    } catch (e) {
      this.error = e instanceof ErrorApp ? e.message : 'Error inesperado.';
      this.estado = 'error';
    }
  }

  async publicar(): Promise<void> {
    const ok = await this.avisos.confirmar({ titulo: '¿Publicar destino?', mensaje: 'Aparecerá en el catálogo para todos los visitantes.', aceptar: 'Publicar' });
    if (ok) await this.ejecutar(() => this.gestion.publicar(this.id), 'Publicado: ya está en el catálogo.');
  }

  async devolver(): Promise<void> {
    const motivo = await this.avisos.pedirTexto({
      titulo: 'Devolver a borrador',
      mensaje: 'Explica al operador qué debe corregir (mínimo 5 caracteres).',
      etiqueta: 'Motivo',
      aceptar: 'Devolver',
    });
    if (motivo) await this.ejecutar(() => this.gestion.devolver(this.id, motivo), 'Devuelto a borrador con tu motivo.');
  }

  async archivar(): Promise<void> {
    const ok = await this.avisos.confirmar({
      titulo: '¿Archivar destino?',
      mensaje: 'Saldrá del catálogo, pero conserva su historial, salidas y reseñas.',
      aceptar: 'Archivar',
      peligro: true,
    });
    if (ok) await this.ejecutar(() => this.gestion.archivar(this.id), 'Destino archivado.');
  }

  private async ejecutar(accion: () => Promise<Destino>, exito: string): Promise<void> {
    this.procesando = true;
    try {
      this.destino = await accion();
      await this.avisos.mostrar(exito, 'exito');
    } catch (e) {
      await this.avisos.mostrar(e instanceof ErrorApp ? e.message : 'No pudimos completar la acción.', 'error');
      await this.cargar();
    } finally {
      this.procesando = false;
    }
  }
}
