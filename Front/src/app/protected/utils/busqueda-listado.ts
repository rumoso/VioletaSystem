// Búsqueda de un listado con espera (analisis/047). Mismo criterio que
// ComboPaginado (analisis/046):
//
//   - Se consulta solo si el texto cambió. Las flechas, Shift, Inicio,
//     etc. también disparan keyup y no deben ir al Back.
//   - Una búsqueda nueva descarta la respuesta de la anterior: si la
//     primera tarda más, no pisa el resultado de la que el usuario
//     escribió después.
//   - La pantalla de carga (bShowSpinner) solo se muestra en la primera
//     carga. Buscar no oscurece la pantalla: el listado anterior se queda
//     a la vista hasta que llega el nuevo.
//
// Uso:
//   oBusqueda = new BusquedaListado();
//   keyup:    if( this.oBusqueda.fn_cambio( this.sBusqueda ) ) this.timeBusqueda.next(...)
//   cargar:   const iPet = this.oBusqueda.fn_nueva();
//             this.bShowSpinner = this.oBusqueda.fn_bSpinner();
//             ...subscribe( resp => { if( !this.oBusqueda.fn_vigente( iPet ) ) return; ... } )
export class BusquedaListado {

  private iPeticion = 0;
  private sUltimo: string | null = null;
  private bPrimera = true;

  // true si el texto es distinto al último buscado (y lo recuerda).
  fn_cambio( sTexto: string | null | undefined ): boolean {
    const s = ( sTexto ?? '' ).trim();
    if( s === this.sUltimo ){
      return false;
    }
    this.sUltimo = s;
    return true;
  }

  // Número de la petición que se va a lanzar.
  fn_nueva(): number {
    return ++this.iPeticion;
  }

  // ¿Sigue siendo la última petición lanzada?
  fn_vigente( iPeticion: number ): boolean {
    return iPeticion === this.iPeticion;
  }

  // true solo la primera vez: la carga inicial sí muestra la pantalla de
  // carga; las búsquedas y recargas no.
  fn_bSpinner(): boolean {
    const b = this.bPrimera;
    this.bPrimera = false;
    return b;
  }

}
