import { AsyncPipe, NgFor, NgIf } from '@angular/common';
import { Component, inject, Input, OnInit } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { CatalogoService } from '../../core/api/catalogo.service';
import { GestionService } from '../../core/api/gestion.service';
import { ErrorApp } from '../../core/errores';
import { BBOX_EL_ORO, Canton, CANTONES, Coordenadas, dentroDeElOro, Destino, DestinoEntrada, Salida } from '../../core/modelos';
import { AvisosService } from '../../compartido/avisos.service';
import { EstadoInsigniaComponent } from '../../compartido/estado/estado-insignia.component';
import { aValorLocal, deValorLocal } from '../../compartido/fechas-locales';
import { cupos, FechaPipe } from '../../compartido/formato';
import { IconoComponent } from '../../compartido/icono/icono.component';
import { MapaComponent } from '../../compartido/mapa/mapa.component';
import { EstadoVacioComponent } from '../../compartido/vacio/estado-vacio.component';
import { SesionService } from '../../core/sesion.service';

type CampoDestino = 'nombre' | 'descripcion' | 'canton' | 'categoriaId' | 'imagenes' | 'lat' | 'lng';
type CampoSalida = 'fechaInicio' | 'cierreReservas' | 'capacidad';

function urlsValidas(c: AbstractControl): ValidationErrors | null {
  const lineas = lineasDe(c.value as string);
  if (lineas.length > 8) return { demasiadas: true };
  return lineas.every((l) => /^https?:\/\/\S+$/i.test(l)) ? null : { url: true };
}

function lineasDe(texto: string): string[] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

function fechasSalida(g: AbstractControl): ValidationErrors | null {
  const inicio = deValorLocal(g.get('fechaInicio')?.value as string);
  const cierre = deValorLocal(g.get('cierreReservas')?.value as string);
  if (!inicio || !cierre) return null;
  return cierre >= inicio ? { cierreTarde: true } : null;
}

@Component({
  selector: 're-destino-form',
  standalone: true,
  imports: [NgIf, NgFor, AsyncPipe, ReactiveFormsModule, RouterLink, IonicModule, IconoComponent, EstadoInsigniaComponent, MapaComponent, EstadoVacioComponent, FechaPipe],
  templateUrl: './destino-form.page.html',
  styleUrls: ['./destino-form.page.scss'],
})
export class DestinoFormPage implements OnInit {
  /** 'nuevo' o el id del destino. */
  @Input({ required: true }) id!: string;

  private readonly fb = inject(FormBuilder);
  private readonly gestion = inject(GestionService);
  private readonly catalogo = inject(CatalogoService);
  private readonly avisos = inject(AvisosService);
  private readonly router = inject(Router);
  private readonly sesion = inject(SesionService);

  readonly categorias$ = this.catalogo.categorias$;
  readonly cantones = CANTONES;
  readonly bbox = BBOX_EL_ORO;
  readonly cupos = cupos;

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]],
    descripcion: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(4000)]],
    canton: ['' as Canton | '', [Validators.required]],
    categoriaId: ['', [Validators.required]],
    imagenes: ['', [urlsValidas]],
    lat: [null as number | null, [Validators.required, Validators.min(BBOX_EL_ORO.latMin), Validators.max(BBOX_EL_ORO.latMax)]],
    lng: [null as number | null, [Validators.required, Validators.min(BBOX_EL_ORO.lngMin), Validators.max(BBOX_EL_ORO.lngMax)]],
  });

  readonly formSalida = this.fb.nonNullable.group(
    {
      fechaInicio: ['', [Validators.required]],
      cierreReservas: ['', [Validators.required]],
      capacidad: [8, [Validators.required, Validators.min(1), Validators.max(200)]],
    },
    { validators: fechasSalida },
  );

  destino: Destino | null = null;
  salidas: Salida[] = [];
  /** 'ajeno': el destino es de otro operador. La API igual respondería 403 a cualquier cambio. */
  estado: 'cargando' | 'listo' | 'error' | 'ajeno' = 'cargando';
  error: string | null = null;
  guardando = false;
  enviando = false;
  creandoSalida = false;
  mostrarFormSalida = false;
  avisoMapa: string | null = null;
  private servidor: Partial<Record<CampoDestino, string>> = {};
  private servidorSalida: Partial<Record<CampoSalida, string>> = {};

  constructor() {
    this.form.valueChanges.subscribe(() => (this.servidor = {}));
    this.formSalida.valueChanges.subscribe(() => (this.servidorSalida = {}));
    // Al elegir el inicio, sugerir el cierre 12 h antes si aún está vacío.
    this.formSalida.controls.fechaInicio.valueChanges.subscribe((v) => {
      const inicio = deValorLocal(v);
      if (inicio && !this.formSalida.controls.cierreReservas.value) {
        this.formSalida.controls.cierreReservas.setValue(aValorLocal(new Date(inicio.getTime() - 12 * 3600_000)));
      }
    });
  }

  get nuevo(): boolean {
    return this.id === 'nuevo';
  }

  /** La API solo deja editar el Destino en BORRADOR (las salidas sí, salvo ARCHIVADO). */
  get editable(): boolean {
    return this.nuevo || this.destino?.estado === 'BORRADOR';
  }

  get coordenadas(): Coordenadas | null {
    const { lat, lng } = this.form.getRawValue();
    return lat !== null && lng !== null && dentroDeElOro({ lat, lng }) ? { lat, lng } : null;
  }

  get ultimaDevolucion(): { motivo: string; fecha: string } | null {
    const h = [...(this.destino?.historial ?? [])].reverse().find((t) => t.a === 'BORRADOR' && t.de !== null && t.motivo);
    return h && this.destino?.estado === 'BORRADOR' ? { motivo: h.motivo ?? '', fecha: h.fecha } : null;
  }

  get minimoFecha(): string {
    return aValorLocal(new Date(Date.now() + 3600_000));
  }

  async ngOnInit(): Promise<void> {
    if (this.nuevo) {
      this.estado = 'listo';
      return;
    }
    await this.cargar();
  }

  async cargar(): Promise<void> {
    this.estado = 'cargando';
    try {
      const [d, s] = await Promise.all([this.catalogo.detalle(this.id), this.catalogo.salidas(this.id)]);
      if (d.operadorId !== this.sesion.usuario()?.id) {
        this.destino = d;
        this.estado = 'ajeno';
        return;
      }
      this.aplicar(d);
      this.salidas = s.sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
      this.estado = 'listo';
    } catch (e) {
      this.error = e instanceof ErrorApp ? e.message : 'Error inesperado.';
      this.estado = 'error';
    }
  }

  mensaje(campo: CampoDestino): string | null {
    if (this.servidor[campo]) return this.servidor[campo] ?? null;
    const c = this.form.controls[campo];
    if (!c.touched || c.valid) return null;
    if (c.hasError('required')) return campo === 'canton' || campo === 'categoriaId' ? 'Elige una opción.' : 'Este campo es obligatorio.';
    if (c.hasError('minlength')) return campo === 'descripcion' ? 'Cuenta un poco más: al menos 20 caracteres.' : 'Escribe al menos 3 caracteres.';
    if (c.hasError('maxlength')) return 'Es demasiado largo.';
    if (c.hasError('min') || c.hasError('max')) return 'Debe estar dentro de la provincia de El Oro.';
    if (c.hasError('url')) return 'Cada línea debe ser un enlace que empiece con https://';
    if (c.hasError('demasiadas')) return 'Máximo 8 fotos.';
    return null;
  }

  mensajeSalida(campo: CampoSalida): string | null {
    if (this.servidorSalida[campo]) return this.servidorSalida[campo] ?? null;
    const c = this.formSalida.controls[campo];
    if (campo === 'cierreReservas' && this.formSalida.hasError('cierreTarde') && c.touched) {
      return 'El cierre de reservas debe ser antes del inicio.';
    }
    if (!c.touched || c.valid) return null;
    if (c.hasError('required')) return 'Este campo es obligatorio.';
    if (c.hasError('min') || c.hasError('max')) return 'Entre 1 y 200 cupos.';
    return null;
  }

  elegirEnMapa(c: Coordenadas): void {
    if (!this.editable) return;
    if (!dentroDeElOro(c)) {
      this.avisoMapa = 'Ese punto queda fuera de la provincia de El Oro. Toca dentro del recuadro punteado.';
      return;
    }
    this.avisoMapa = null;
    this.form.patchValue({ lat: c.lat, lng: c.lng });
    this.form.controls.lat.markAsTouched();
    this.form.controls.lng.markAsTouched();
    this.form.markAsDirty();
  }

  async guardar(): Promise<boolean> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.guardando || !this.editable) return false;
    this.guardando = true;
    const v = this.form.getRawValue();
    const entrada: DestinoEntrada = {
      nombre: v.nombre.trim(),
      descripcion: v.descripcion.trim(),
      canton: v.canton as Canton,
      categoriaId: v.categoriaId,
      imagenes: lineasDe(v.imagenes),
      coordenadas: { lat: Number(v.lat), lng: Number(v.lng) },
    };
    try {
      if (this.nuevo) {
        const d = await this.gestion.crearDestino(entrada);
        await this.avisos.mostrar('Borrador guardado. Cuando esté listo, envíalo a revisión.', 'exito');
        await this.router.navigate(['/operador/destino', d.id], { replaceUrl: true });
        this.id = d.id;
        this.aplicar(d);
      } else {
        this.aplicar(await this.gestion.actualizarDestino(this.id, entrada));
        await this.avisos.mostrar('Cambios guardados.', 'exito');
      }
      return true;
    } catch (e) {
      this.mostrarErrorDestino(e);
      return false;
    } finally {
      this.guardando = false;
    }
  }

  async enviarARevision(): Promise<void> {
    if (!this.destino || this.enviando) return;
    if (this.form.dirty && !(await this.guardar())) return;
    const ok = await this.avisos.confirmar({
      titulo: '¿Enviar a revisión?',
      mensaje: 'Administración revisará el destino antes de publicarlo. Mientras tanto no podrás editarlo.',
      aceptar: 'Enviar',
    });
    if (!ok) return;
    this.enviando = true;
    try {
      this.aplicar(await this.gestion.enviarARevision(this.destino.id));
      await this.avisos.mostrar('Enviado a revisión. Te avisaremos con su nuevo estado aquí mismo.', 'exito');
    } catch (e) {
      await this.avisos.mostrar(e instanceof ErrorApp ? e.message : 'No pudimos enviarlo.', 'error');
    } finally {
      this.enviando = false;
    }
  }

  async crearSalida(): Promise<void> {
    this.formSalida.markAllAsTouched();
    if (this.formSalida.invalid || !this.destino || this.creandoSalida) return;
    const v = this.formSalida.getRawValue();
    const inicio = deValorLocal(v.fechaInicio);
    const cierre = deValorLocal(v.cierreReservas);
    if (!inicio || !cierre) return;
    this.creandoSalida = true;
    try {
      const s = await this.gestion.crearSalida(this.destino.id, {
        fechaInicio: inicio.toISOString(),
        cierreReservas: cierre.toISOString(),
        capacidad: Number(v.capacidad),
      });
      this.salidas = [s, ...this.salidas].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
      this.formSalida.reset({ fechaInicio: '', cierreReservas: '', capacidad: 8 });
      this.mostrarFormSalida = false;
      await this.avisos.mostrar('Salida programada.', 'exito');
    } catch (e) {
      if (e instanceof ErrorApp && e.detalles.length) {
        for (const c of ['fechaInicio', 'cierreReservas', 'capacidad'] as const) {
          const d = e.detalleDe(c);
          if (d) this.servidorSalida[c] = d;
        }
      } else {
        await this.avisos.mostrar(e instanceof ErrorApp ? e.message : 'No pudimos programar la salida.', 'error');
      }
    } finally {
      this.creandoSalida = false;
    }
  }

  porId(_: number, s: Salida): string {
    return s.id;
  }

  private aplicar(d: Destino): void {
    this.destino = d;
    this.form.reset(
      {
        nombre: d.nombre,
        descripcion: d.descripcion,
        canton: d.canton,
        categoriaId: d.categoria?.id ?? '',
        imagenes: d.imagenes.join('\n'),
        lat: d.coordenadas.lat,
        lng: d.coordenadas.lng,
      },
      { emitEvent: false },
    );
    if (this.editable) this.form.enable({ emitEvent: false });
    else this.form.disable({ emitEvent: false });
  }

  private mostrarErrorDestino(e: unknown): void {
    if (!(e instanceof ErrorApp)) {
      void this.avisos.mostrar('No pudimos guardar.', 'error');
      return;
    }
    if (e.detalles.length) {
      const mapa: Record<string, CampoDestino> = {
        nombre: 'nombre',
        descripcion: 'descripcion',
        canton: 'canton',
        categoriaId: 'categoriaId',
        imagenes: 'imagenes',
        'coordenadas.lat': 'lat',
        'coordenadas.lng': 'lng',
        coordenadas: 'lat',
      };
      for (const d of e.detalles) {
        const campo = mapa[d.campo] ?? (d.campo.startsWith('imagenes') ? 'imagenes' : null);
        if (campo && !this.servidor[campo]) this.servidor[campo] = d.mensaje;
      }
    }
    void this.avisos.mostrar(e.message, 'error');
    if (e.codigo === 'DESTINO_NO_EDITABLE' || e.status === 403) void this.cargar();
  }
}
