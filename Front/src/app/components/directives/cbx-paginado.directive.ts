import { Directive, EventEmitter, Input, NgZone, OnDestroy, OnInit, Output } from '@angular/core';
import { MatAutocomplete } from '@angular/material/autocomplete';
import { Subscription } from 'rxjs';

// Scroll infinito para un combo (mat-autocomplete): cuando el usuario
// llega al final de la lista (con la rueda o bajando con las flechas),
// avisa con (cargarMas) para que la pantalla pida la siguiente página.
// Lo que se pide y cómo se acumula lo resuelve ComboPaginado.
//
//   <mat-autocomplete appCbxPaginado (cargarMas)="oCbx.fn_cargarMas()">
//
// Al llegar la página, el usuario se queda donde iba: Material, cada vez
// que cambian las opciones, vuelve a marcar la primera (autoActiveFirstOption)
// y la lista brinca al inicio. Por eso antes de pedir se guarda la posición
// del scroll y la opción marcada, y se restauran cuando Material termina.

interface PosicionGuardada {
  iScrollTop: number;
  iActiva: number;
  iOpciones: number;
  iVence: number;
}

@Directive({
  selector: 'mat-autocomplete[appCbxPaginado]'
})
export class CbxPaginadoDirective implements OnInit, OnDestroy {

  @Output() cargarMas = new EventEmitter<void>();

  // Página que el usuario está viendo (la del último renglón visible),
  // para el pie "Pág. 2 de 124 · 20 de 1,234". Solo avisa cuando cambia.
  @Output() paginaVisible = new EventEmitter<number>();

  @Input() cbxPorPagina: number = 10;

  private iPaginaAvisada: number = 0;

  // Pixeles antes del final en los que ya se pide la siguiente página.
  private readonly iMargen: number = 24;

  // Cuánto se espera una página para restaurar la posición; pasado ese
  // tiempo ya no se toca (el usuario pudo haber escrito otra búsqueda).
  private readonly iEsperaMs: number = 5000;

  // Ya llegó la página: margen para que Material haga su "marcar la
  // primera" y se le deshaga.
  private readonly iGraciaMs: number = 1000;

  private aSubs: Subscription[] = [];
  private subOpciones?: Subscription;
  private subActiva?: Subscription;
  private elPanel: HTMLElement | null = null;
  private oPosicion: PosicionGuardada | null = null;
  private iActivaAnterior: number = -1;

  private readonly fnScroll = () => {
    const el = this.elPanel;
    this.fn_avisarPagina();
    if( el && el.scrollTop + el.clientHeight >= el.scrollHeight - this.iMargen ){
      this.fn_pedirMas();
    }
  };

  // Página del último renglón real que se alcanza a ver arriba del pie.
  private fn_avisarPagina(): void {

    const el = this.elPanel;
    if( !el ) return;

    const aReales = this.autocomplete.options.filter( o => !o.disabled );
    if( aReales.length === 0 ) return;

    const elPie = el.querySelector( '.cbx-pie' ) as HTMLElement | null;
    const iBordeAbajo = el.scrollTop + el.clientHeight - ( elPie?.offsetHeight || 0 );

    let iUltimaVisible = 0;
    for( let i = 0; i < aReales.length; i++ ){
      const elOp = aReales[ i ]._getHostElement();
      if( elOp.offsetTop + elOp.offsetHeight / 2 <= iBordeAbajo ){
        iUltimaVisible = i;
      }else{
        break;
      }
    }

    const iPagina = Math.floor( iUltimaVisible / Math.max( 1, this.cbxPorPagina ) ) + 1;
    if( iPagina !== this.iPaginaAvisada ){
      this.iPaginaAvisada = iPagina;
      this.zone.run( () => this.paginaVisible.emit( iPagina ) );
    }
  }

  constructor(
    private autocomplete: MatAutocomplete
    , private zone: NgZone
  ) { }

  ngOnInit(): void {
    this.aSubs.push(
      this.autocomplete.opened.subscribe( () => {
        // El panel se pinta después de "opened".
        setTimeout( () => this.fn_escuchar() );
      }),
      this.autocomplete.closed.subscribe( () => this.fn_soltar() ),
      // Bajando con las flechas: al marcar la última opción también se
      // pide la siguiente página.
      this.autocomplete.optionActivated.subscribe( ( ev ) => {
        const iUltima = this.autocomplete.options.length - 1;
        const iActiva = this.autocomplete.options.toArray().indexOf( ev.option as any );
        if( ev.option && iActiva >= 0 && iActiva >= iUltima - 1 ){
          this.fn_pedirMas();
        }
      })
    );
  }

  ngOnDestroy(): void {
    this.fn_soltar();
    this.aSubs.forEach( s => s.unsubscribe() );
  }

  private fn_pedirMas(): void {
    const el = this.elPanel;
    this.oPosicion = {
      iScrollTop: el ? el.scrollTop : 0,
      iActiva: this.autocomplete._keyManager?.activeItemIndex ?? -1,
      iOpciones: this.fn_contarOpciones(),
      iVence: Date.now() + this.iEsperaMs
    };
    this.zone.run( () => this.cargarMas.emit() );
  }

  // Opciones reales (sin "Cargando más…" ni "Escribe para afinar…", que
  // van deshabilitadas).
  private fn_contarOpciones(): number {
    return this.autocomplete.options.filter( o => !o.disabled ).length;
  }

  private fn_escuchar(): void {
    this.fn_soltar();
    const el: HTMLElement | undefined = this.autocomplete.panel?.nativeElement;
    if( !el ) return;
    this.elPanel = el;
    // Fuera de Angular: el scroll dispara muchos eventos y solo interesa
    // el que llega al final.
    this.zone.runOutsideAngular( () => el.addEventListener( 'scroll', this.fnScroll, { passive: true } ) );
    this.subOpciones = this.autocomplete.options.changes.subscribe( () => {
      this.fn_restaurar();
      // Nueva búsqueda o página nueva: recalcular la página a la vista.
      setTimeout( () => setTimeout( () => this.fn_avisarPagina() ) );
    });
    this.iPaginaAvisada = 0;
    this.fn_avisarPagina();
    this.iActivaAnterior = this.autocomplete._keyManager?.activeItemIndex ?? -1;
    this.subActiva = this.autocomplete._keyManager?.change.subscribe( ( i: number ) => {
      this.fn_vigilarActiva( i );
      // Material mueve el scroll justo después de este aviso (en el mismo
      // keydown): se corrige en cuanto termina.
      Promise.resolve().then( () => this.fn_activaSobrePie() );
    });
  }

  // Al bajar con ↓, Material deja la opción marcada pegada al borde de
  // abajo del panel sin saber que ahí está el pie fijo, y la opción queda
  // escondida detrás. Se sube el scroll lo que tape el pie.
  private fn_activaSobrePie(): void {

    const el = this.elPanel;
    const oActiva = this.autocomplete._keyManager?.activeItem as any;
    if( !el || !oActiva || typeof oActiva._getHostElement !== 'function' ) return;

    const elPie = el.querySelector( '.cbx-pie' ) as HTMLElement | null;
    if( !elPie ) return;

    const elOp: HTMLElement = oActiva._getHostElement();
    const iBordeVisible = el.scrollTop + el.clientHeight - elPie.offsetHeight;
    const iFondoOpcion = elOp.offsetTop + elOp.offsetHeight;

    if( iFondoOpcion > iBordeVisible ){
      el.scrollTop += iFondoOpcion - iBordeVisible;
    }
  }

  private fn_soltar(): void {
    this.elPanel?.removeEventListener( 'scroll', this.fnScroll );
    this.elPanel = null;
    this.subOpciones?.unsubscribe();
    this.subOpciones = undefined;
    this.subActiva?.unsubscribe();
    this.subActiva = undefined;
    this.oPosicion = null;
  }

  // Mientras se espera una página, la opción marcada no puede brincar a
  // la primera: o es Material reaccionando a las opciones nuevas, o la
  // flecha ↓ dando la vuelta porque la última es "Cargando más…". Se
  // regresa a donde iba. Subir de la 2 a la 1 con ↑ sí se respeta.
  private fn_vigilarActiva( i: number ): void {

    const iAnterior = this.iActivaAnterior;
    this.iActivaAnterior = i;

    const oPos = this.oPosicion;
    if( !oPos || Date.now() > oPos.iVence ) return;
    if( i !== 0 || iAnterior === 1 || oPos.iActiva <= 0 ) return;

    Promise.resolve().then( () => {
      if( this.oPosicion !== oPos || !this.elPanel ) return;
      const iDestino = Math.max( iAnterior, oPos.iActiva );
      if( iDestino < this.autocomplete.options.length ){
        this.autocomplete._keyManager.setActiveItem( iDestino );
      }
      this.elPanel.scrollTop = Math.max( this.elPanel.scrollTop, oPos.iScrollTop );
    });
  }

  // Material reacciona al cambio de opciones en el siguiente tick
  // (delay(0)) y ahí marca la primera; se restaura un tick después.
  private fn_restaurar(): void {

    const oPos = this.oPosicion;
    if( !oPos ) return;

    if( Date.now() > oPos.iVence ){
      this.oPosicion = null;
      return;
    }

    setTimeout( () => setTimeout( () => {

      if( this.oPosicion !== oPos || !this.elPanel ) return;

      const iActual = this.autocomplete._keyManager.activeItemIndex ?? -1;
      if( oPos.iActiva > 0 && iActual < oPos.iActiva && oPos.iActiva < this.autocomplete.options.length ){
        this.autocomplete._keyManager.setActiveItem( oPos.iActiva );
      }
      this.elPanel.scrollTop = Math.max( this.elPanel.scrollTop, oPos.iScrollTop );

      // Ya llegó la página nueva: un momento más de vigilancia y se suelta.
      if( this.fn_contarOpciones() > oPos.iOpciones ){
        oPos.iVence = Math.min( oPos.iVence, Date.now() + this.iGraciaMs );
      }

    }));
  }

}
