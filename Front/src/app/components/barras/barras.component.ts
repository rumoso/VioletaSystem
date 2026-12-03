import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';

// Barras sencillas con el estilo de las gráficas del panel del director
// (analisis/057 y 058). Sin chart.js: son divs con su altura o su ancho en
// porcentaje, así que pesan nada y se ven igual en todo el sistema.
//
//   bHorizontal = false  columnas (series en el tiempo). Con muchas barras
//                        se desplaza a lo ancho en vez de encimar etiquetas.
//   bHorizontal = true   renglones (categorías: vendedor, tipo de venta),
//                        con el nombre completo a la izquierda.
//
// `valor2` es una segunda barra al lado (por ejemplo, el mismo mes del año
// anterior); `sLeyenda1`/`sLeyenda2` la explican.

export interface Barra {
  etiqueta: string;
  valor: number;
  valor2?: number | null;
  sTooltip?: string;
}

@Component({
  selector: 'app-barras',
  templateUrl: './barras.component.html',
  styleUrls: ['./barras.component.css']
})
export class BarrasComponent implements OnChanges {

  @Input() aBarras: Barra[] = [];
  @Input() bHorizontal: boolean = false;
  @Input() sLeyenda1: string = '';
  @Input() sLeyenda2: string = '';
  @Input() bClic: boolean = false;
  @Input() sVacio: string = 'Sin registros';

  @Output() OClic = new EventEmitter<number>();

  // Calculado una vez por cambio de datos, no en cada detección.
  aVista: { etiqueta: string; valor: number; valor2: number | null; pct: number; pct2: number; sValor: string; sValor2: string; sTooltip: string }[] = [];
  bConSegunda: boolean = false;
  bAncha: boolean = false;

  ngOnChanges(): void {

    const a = this.aBarras || [];
    this.bConSegunda = a.some( ( b ) => b.valor2 !== undefined && b.valor2 !== null );

    const nMax = Math.max( 0, ...a.map( ( b ) => Math.max( Number( b.valor ) || 0, Number( b.valor2 ) || 0 ) ) );

    this.aVista = a.map( ( b ) => {
      const v = Number( b.valor ) || 0;
      const v2 = b.valor2 === undefined || b.valor2 === null ? null : ( Number( b.valor2 ) || 0 );
      return {
        etiqueta: b.etiqueta,
        valor: v,
        valor2: v2,
        pct: nMax > 0 ? Math.max( 0, v ) / nMax * 100 : 0,
        pct2: nMax > 0 && v2 !== null ? Math.max( 0, v2 ) / nMax * 100 : 0,
        sValor: this.fn_corto( v ),
        sValor2: v2 === null ? '' : this.fn_corto( v2 ),
        sTooltip: b.sTooltip || ''
      };
    });

    // Más de 16 columnas no caben con etiqueta legible: cada columna toma
    // un ancho fijo y la gráfica se desplaza.
    this.bAncha = !this.bHorizontal && this.aVista.length > 16;

  }

  // 1,234,567 → "1.2M"; 31,640 → "31.6k"; 950 → "950".
  fn_corto( n: number ): string {
    const a = Math.abs( n );
    if( a >= 1000000 ){
      return `${ ( Math.round( n / 100000 ) / 10 ).toString() }M`;
    }
    if( a >= 1000 ){
      return `${ ( Math.round( n / 100 ) / 10 ).toString() }k`;
    }
    return `${ Math.round( n ) }`;
  }

  fn_clic( i: number ): void {
    if( this.bClic ){
      this.OClic.emit( i );
    }
  }

}
