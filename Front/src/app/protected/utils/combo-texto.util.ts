// Texto que muestra un combo (mat-autocomplete) al elegir una opción.
//
// Las opciones de los combos guardan el registro completo
// ([value]="item"). Sin [displayWith], Angular Material escribe ese
// objeto en el input y se alcanza a ver "[object Object]" hasta que el
// manejador de (optionSelected) pone el nombre. Con [displayWith] el
// input recibe directamente el texto.
//
// Uso en el componente:
//   readonly fn_txtNombre = fn_textoCombo('name');
// y en el autocomplete:
//   <mat-autocomplete [displayWith]="fn_txtNombre" ...>
//
// sCampo vacío: el combo no deja texto al elegir (por ejemplo, el que
// agrega la opción a una lista y limpia el campo).
export function fn_textoCombo( sCampo: string ): ( valor: any ) => string {
  return ( valor: any ): string => {
    if( valor === null || valor === undefined ){
      return '';
    }
    if( typeof valor !== 'object' ){
      return String( valor );
    }
    if( !sCampo ){
      return '';
    }
    const v = valor[ sCampo ];
    return v === null || v === undefined ? '' : String( v );
  };
}
