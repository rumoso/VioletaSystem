import { Directive, ElementRef, HostListener, Input, OnChanges, Renderer2, RendererStyleFlags2 } from '@angular/core';

/**
 * Campo de contraseña / código que el navegador NO reconoce como contraseña.
 *
 * Chrome y Edge ofrecen "¿Guardar contraseña?" y rellenan cuentas guardadas
 * para cualquier input que sea (o haya sido alguna vez) type="password",
 * aunque lleve autocomplete="off". Por eso los campos secretos del sistema
 * son siempre type="text" y el enmascarado lo hace esta directiva con CSS
 * (-webkit-text-security: disc): se ven puntos, pero para el administrador
 * de contraseñas del navegador es un texto común y nunca ofrece guardarlo.
 *
 * Uso:
 *   <input type="text" campoSecreto ...>                     siempre oculto
 *   <input type="text" [campoSecreto]="hidePwd" ...>          con botón de ojo
 *
 * Mientras está oculto no deja copiar, cortar ni arrastrar el texto.
 * Si el navegador no soporta -webkit-text-security (Firefox viejo), el campo
 * cae a type="password" para no mostrar la contraseña en claro.
 * LimpiarTextoDirective no toca estos campos (selector :not([campoSecreto])).
 */
@Directive({
  selector: 'input[campoSecreto]'
})
export class CampoSecretoDirective implements OnChanges {

  private static readonly bSoportaMascara: boolean =
    typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
      && CSS.supports( '-webkit-text-security', 'disc' );

  // '' (atributo sin valor) cuenta como oculto.
  @Input() campoSecreto: boolean | '' = true;

  private get bOculto(): boolean {
    return this.campoSecreto === '' || this.campoSecreto === true;
  }

  constructor( private el: ElementRef<HTMLInputElement>, private renderer: Renderer2 ) {
    this.fn_aplicar();
  }

  ngOnChanges(): void {
    this.fn_aplicar();
  }

  private fn_aplicar(): void {
    const oInput = this.el.nativeElement;

    this.renderer.setAttribute( oInput, 'autocapitalize', 'off' );
    this.renderer.setAttribute( oInput, 'autocorrect', 'off' );
    this.renderer.setAttribute( oInput, 'spellcheck', 'false' );

    if( CampoSecretoDirective.bSoportaMascara ){
      this.renderer.setProperty( oInput, 'type', 'text' );
      this.renderer.setStyle( oInput, '-webkit-text-security', this.bOculto ? 'disc' : 'none', RendererStyleFlags2.DashCase );
    }else{
      this.renderer.setProperty( oInput, 'type', this.bOculto ? 'password' : 'text' );
    }
  }

  @HostListener( 'copy', ['$event'] )
  @HostListener( 'cut', ['$event'] )
  @HostListener( 'dragstart', ['$event'] )
  onCopiar( event: Event ): void {
    if( this.bOculto ) event.preventDefault();
  }
}
