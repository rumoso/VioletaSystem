import { Directive, HostListener, Optional, Self } from '@angular/core';
import { NgControl } from '@angular/forms';
import { fnLimpiarTexto } from '../../protected/utils/limpiar-texto.util';

/**
 * Textos sin espacios sobrantes (analisis/049).
 *
 * Al salir de un campo de texto (con ngModel o formControlName) se quitan
 * los espacios al inicio/fin y los dobles entre palabras, y el valor limpio
 * se escribe en el modelo: el usuario ve lo que se va a guardar y un
 * `required` ve vacío un campo que solo tenía espacios.
 *
 * Aplica sola (sin tocar templates). No aplica a contraseñas, combos
 * (matAutocomplete), montos (currencyMask, appDecimalNumber) ni a campos
 * con el atributo `sinLimpiar` o `campoSecreto` (contraseñas type="text").
 */
@Directive({
  // Literal (el compilador AOT no evalúa .join()).
  selector:
    'input[ngModel]:not([type]):not([matAutocomplete]):not([currencyMask]):not([appDecimalNumber]):not([appDecimalNumberNeg]):not([sinLimpiar]):not([campoSecreto])' +
    ', ' +
    'input[type=text][ngModel]:not([matAutocomplete]):not([currencyMask]):not([appDecimalNumber]):not([appDecimalNumberNeg]):not([sinLimpiar]):not([campoSecreto])' +
    ', ' +
    'input[type=search][ngModel]:not([matAutocomplete]):not([currencyMask]):not([appDecimalNumber]):not([appDecimalNumberNeg]):not([sinLimpiar]):not([campoSecreto])' +
    ', ' +
    'textarea[ngModel]:not([matAutocomplete]):not([currencyMask]):not([appDecimalNumber]):not([appDecimalNumberNeg]):not([sinLimpiar]):not([campoSecreto])' +
    ', ' +
    'input[formControlName]:not([type]):not([matAutocomplete]):not([currencyMask]):not([appDecimalNumber]):not([appDecimalNumberNeg]):not([sinLimpiar]):not([campoSecreto])' +
    ', ' +
    'input[type=text][formControlName]:not([matAutocomplete]):not([currencyMask]):not([appDecimalNumber]):not([appDecimalNumberNeg]):not([sinLimpiar]):not([campoSecreto])' +
    ', ' +
    'input[type=search][formControlName]:not([matAutocomplete]):not([currencyMask]):not([appDecimalNumber]):not([appDecimalNumberNeg]):not([sinLimpiar]):not([campoSecreto])' +
    ', ' +
    'textarea[formControlName]:not([matAutocomplete]):not([currencyMask]):not([appDecimalNumber]):not([appDecimalNumberNeg]):not([sinLimpiar]):not([campoSecreto])'
})
export class LimpiarTextoDirective {

  constructor( @Optional() @Self() private ngControl: NgControl ) {}

  @HostListener( 'blur' )
  onBlur(): void {

    const oControl = this.ngControl?.control;
    const sValor = oControl?.value;
    if( !oControl || typeof sValor !== 'string' ) return;

    const sLimpio = fnLimpiarTexto( sValor );
    if( sLimpio === sValor ) return;

    oControl.setValue( sLimpio );
    // Con [(ngModel)] el setValue no llega a la variable del componente.
    this.ngControl.viewToModelUpdate( sLimpio );
  }
}
