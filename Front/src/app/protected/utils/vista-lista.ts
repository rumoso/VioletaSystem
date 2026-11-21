// Vista lista / tarjetas de las pantallas de lista (docs/migracion-diseno.md).
// Recuerda la vista elegida por pantalla en localStorage. En pantalla angosta
// el CSS compartido (estilos/vio-lista.css) siempre muestra tarjetas, sin
// importar lo elegido.

export type TipoVista = 'lista' | 'tarjetas';

export class VistaLista {

  vista: TipoVista = 'lista';

  private readonly sClave: string;

  constructor( sPantalla: string, vistaInicial: TipoVista = 'lista' ) {
    this.sClave = 'vistaLista_' + sPantalla;
    this.vista = vistaInicial;
    try {
      const v = localStorage.getItem( this.sClave );
      if ( v === 'lista' || v === 'tarjetas' ) {
        this.vista = v;
      }
    } catch ( e ) { }
  }

  get bTarjetas(): boolean {
    return this.vista === 'tarjetas';
  }

  set( v: TipoVista ): void {
    this.vista = v;
    try { localStorage.setItem( this.sClave, v ); } catch ( e ) { }
  }

}
