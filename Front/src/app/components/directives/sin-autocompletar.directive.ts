import { Directive, ElementRef, HostBinding, Renderer2 } from '@angular/core';

/**
 * Sin autocompletado del navegador en todo el sistema.
 *
 * Aplica sola (sin tocar templates) a todo <form>, <input> y <textarea>:
 * pone autocomplete="off" para que el navegador no muestre la lista de
 * valores escritos antes ni rellene datos guardados. Pisa cualquier valor
 * escrito en el template (también "new-password"/"current-password").
 * Se pone al crear el elemento (no espera a la primera detección de cambios)
 * y el HostBinding lo mantiene aunque otro binding intente cambiarlo.
 *
 * Los combos del sistema (mat-autocomplete) no se afectan: su lista es de
 * Angular, no del navegador, y Material ya pone el mismo autocomplete="off".
 *
 * Las contraseñas NO se protegen con esto (Chrome/Edge ignoran "off" en
 * type="password"): van con type="text" + `campoSecreto`
 * (ver campo-secreto.directive.ts).
 */
@Directive({
  selector: 'form, input, textarea'
})
export class SinAutocompletarDirective {

  @HostBinding( 'attr.autocomplete' ) readonly autocomplete = 'off';

  constructor( el: ElementRef<HTMLElement>, renderer: Renderer2 ) {
    renderer.setAttribute( el.nativeElement, 'autocomplete', 'off' );
  }

}
