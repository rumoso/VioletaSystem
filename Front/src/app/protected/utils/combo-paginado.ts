import { Observable } from 'rxjs';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';

// Estado de un combo con scroll infinito (directiva appCbxPaginado):
// fn_buscar() empieza desde la primera página (al escribir o abrir),
// fn_cargarMas() agrega la siguiente al final. Se detiene cuando una
// página llega incompleta. Si se escribe mientras llega una página, la
// respuesta vieja se descarta.
//
// Tope de iMaximo resultados por búsqueda: pasando de ahí nadie busca con
// scroll, conviene escribir más; el combo lo avisa con bTopado.

export class ComboPaginado<T = any> {

  aItems: T[] = [];
  bHayMas: boolean = false;
  bCargando: boolean = false;

  // Total de registros que cumplen la búsqueda (lo manda el Back en la
  // primera página) y página que el usuario está viendo (la directiva
  // appCbxPaginado la actualiza con el scroll).
  iTotal: number | null = null;
  iPaginaVisible: number = 1;

  private _iPeticion: number = 0;

  // Texto de la última búsqueda; null = la siguiente va sí o sí.
  private _sUltimaBusqueda: string | null = null;

  constructor(
    private fnConsulta: ( start: number, limit: number ) => Observable<ResponseGet>
    , private fnRespuesta: ( resp: ResponseGet, bPrimeraPagina: boolean ) => void = () => {}
    , private fnError: () => void = () => {}
    , readonly iPagina: number = 10
    , readonly iMaximo: number = 100
  ) { }

  // Se llegó al tope y todavía había más: hay que escribir para afinar.
  get bTopado(): boolean {
    return this.aItems.length >= this.iMaximo && ( this.iTotal ?? 0 ) > this.aItems.length;
  }

  get iPaginas(): number {
    return Math.max( 1, Math.ceil( ( this.iTotal ?? this.aItems.length ) / this.iPagina ) );
  }

  // Pie del desplegable: a la izquierda lo que está pasando, a la derecha
  // dónde va el usuario. Ej. "Pág. 2 de 124 · 20 de 1,234".
  get bConPie(): boolean {
    return this.aItems.length > 0;
  }

  get sEstado(): string {
    if( this.bCargando ) return 'Cargando más…';
    if( this.bTopado ) return 'Escribe para afinar la búsqueda…';
    return '';
  }

  get sConteo(): string {
    const fn = ( n: number ) => n.toLocaleString( 'es-MX' );
    const iPag = Math.min( this.iPaginaVisible, this.iPaginas );
    const sTotal = this.iTotal !== null ? fn( this.iTotal ) : fn( this.aItems.length );
    return `Pág. ${ fn( iPag ) } de ${ fn( this.iPaginas ) } · ${ fn( this.aItems.length ) } de ${ sTotal }`;
  }

  // sTexto: lo escrito en el combo. Si no cambió desde la última búsqueda
  // no se vuelve a consultar: las teclas que no escriben (flechas para
  // moverse en el desplegable, Enter, Shift, Tab…) también disparan el
  // keyup de las pantallas, y una consulta nueva regresaría la lista a la
  // página 1. Sin sTexto se busca siempre.
  fn_buscar( sTexto?: string ): void {
    if( sTexto !== undefined ){
      const sNormal = String( sTexto ?? '' ).trim();
      if( this._sUltimaBusqueda !== null && sNormal === this._sUltimaBusqueda ){
        return;
      }
      this._sUltimaBusqueda = sNormal;
    }
    this.aItems = [];
    this.bHayMas = false;
    this.iTotal = null;
    this.iPaginaVisible = 1;
    this._fn_traer( 0 );
  }

  fn_cargarMas(): void {
    if( !this.bHayMas || this.bCargando ) return;
    this._fn_traer( this.aItems.length );
  }

  // Para pantallas cuyo input busca en (input) sin espera propia: busca
  // 500 ms después de la última tecla (regla de combos: nunca consultar
  // en cada letra). Las que ya tienen debounceTime(500) usan fn_buscar.
  fn_buscarDespues( sTexto: string, iEsperaMs: number = 500 ): void {
    clearTimeout( this._tEspera );
    this._tEspera = setTimeout( () => this.fn_buscar( sTexto ), iEsperaMs );
  }

  private _tEspera: any = null;

  fn_limpiar(): void {
    clearTimeout( this._tEspera );
    this._iPeticion++;
    this._sUltimaBusqueda = null;
    this.aItems = [];
    this.bHayMas = false;
    this.bCargando = false;
    this.iTotal = null;
    this.iPaginaVisible = 1;
  }

  private _fn_traer( iStart: number ): void {

    const iPeticion = ++this._iPeticion;
    this.bCargando = true;

    this.fnConsulta( iStart, this.iPagina )
    .subscribe({
      next: ( resp: ResponseGet ) => {
        if( iPeticion !== this._iPeticion ) return;
        this.bCargando = false;

        const aPagina: T[] = resp.status === 0 && Array.isArray( resp.data ) ? resp.data : [];
        if( iStart === 0 ){
          const nTotal = Number( ( resp as any ).total );
          this.iTotal = isFinite( nTotal ) && ( resp as any ).total !== null && ( resp as any ).total !== undefined ? nTotal : null;
        }

        const aTodos = iStart === 0 ? aPagina : [ ...this.aItems, ...aPagina ];
        this.aItems = aTodos.slice( 0, this.iMaximo );
        this.bHayMas = aPagina.length === this.iPagina && this.aItems.length < this.iMaximo;

        this.fnRespuesta( resp, iStart === 0 );
      },
      error: () => {
        if( iPeticion !== this._iPeticion ) return;
        this.bCargando = false;
        this.bHayMas = false;
        this.fnError();
      }
    });
  }

}
