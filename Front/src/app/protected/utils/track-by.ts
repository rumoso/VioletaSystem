// trackBy para *ngFor (analisis/047). Sin trackBy, cada recarga de un
// listado (buscar, paginar, refrescar) le da a Angular objetos nuevos y
// vuelve a crear todos los renglones del DOM. Con trackBy reutiliza los
// renglones y solo actualiza lo que cambió.

// Por el primer campo con valor de la lista (p. ej. 'idSale'); si el
// renglón no trae ninguno (renglón nuevo sin guardar), por su posición.
export const fn_trackPor = ( ...aCampos: string[] ) =>
  ( iIndice: number, item: any ): any => {
    for( const sCampo of aCampos ){
      const v = item?.[ sCampo ];
      if( v !== undefined && v !== null && v !== '' ) return v;
    }
    return iIndice;
  };

// Por posición: para renglones que pueden repetir id (el mismo producto
// dos veces en una nota) o que no traen uno.
export const fn_trackIndice = ( iIndice: number ): number => iIndice;
