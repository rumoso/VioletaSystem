// Colores e íconos del menú (analisis/048-colores-e-iconos-de-menus.md).
//
// Cada sección (menú padre) tiene un ícono y un color; cada pantalla tiene
// su ícono y usa el color de su sección. Aquí se calcula, a partir del
// color de la sección, todo lo que se pinta: degradado del encabezado,
// fondo del ícono, borde, etiqueta y si el ícono va claro u oscuro.
//
// Funciones puras. Los componentes las llaman al RECIBIR el menú y guardan
// el resultado en el objeto (`oEstilo`, `sIcono`); el template solo lee
// propiedades, nunca llama funciones en cada ciclo.
//
// Adaptado de AgroEnvases (`seccion-menus.component.ts`: getHeaderStyle,
// getCardIconStyle, adjustColor).

export const COLOR_MENU_DEFECTO = '#7B1FA2';
export const ICONO_MENU_GENERICO = 'apps';

// Paleta que combina con el morado de Violeta (analisis/048, punto 3).
export const PALETA_MENU: { sNombre: string; sColor: string }[] = [
  { sNombre: 'Morado Violeta', sColor: '#7B1FA2' },
  { sNombre: 'Morado oscuro',  sColor: '#4A148C' },
  { sNombre: 'Índigo',         sColor: '#3949AB' },
  { sNombre: 'Azul',           sColor: '#1E88E5' },
  { sNombre: 'Turquesa',       sColor: '#00897B' },
  { sNombre: 'Verde',          sColor: '#43A047' },
  { sNombre: 'Ámbar',          sColor: '#F9A825' },
  { sNombre: 'Naranja',        sColor: '#FB8C00' },
  { sNombre: 'Rojo',           sColor: '#E53935' },
  { sNombre: 'Rosa',           sColor: '#D81B60' },
  { sNombre: 'Gris azulado',   sColor: '#546E7A' },
];

const RX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const RX_ICONO = /^[a-z0-9_]+$/;

const COLOR_CLARO = '#FFFFFF';
const COLOR_OSCURO = '#1E293B';

// Estilo de una sección: custom properties de CSS para `[ngStyle]`. Los
// hijos del elemento las heredan, así un solo objeto pinta la etiqueta,
// las tarjetas y los íconos de la sección.
export interface EstiloSeccion {
  [sVariable: string]: string;
}

export const fn_esColorValido = ( sColor: any ): boolean => RX_COLOR.test( String( sColor || '' ).trim() );

// Color de la sección o el morado del tema si no tiene (o no es válido).
export const fn_colorSeccion = ( sColor: any ): string => {
  const s = String( sColor || '' ).trim();
  return RX_COLOR.test( s ) ? s.toUpperCase() : COLOR_MENU_DEFECTO;
};

// Aclara (+) u oscurece (-) cada canal la misma cantidad.
export const fn_ajustarColor = ( sHex: string, iCantidad: number ): string => {
  const n = parseInt( fn_colorSeccion( sHex ).substring( 1 ), 16 );
  const r = Math.min( 255, Math.max( 0, ( n >> 16 ) + iCantidad ) );
  const g = Math.min( 255, Math.max( 0, ( ( n >> 8 ) & 0xFF ) + iCantidad ) );
  const b = Math.min( 255, Math.max( 0, ( n & 0xFF ) + iCantidad ) );
  return '#' + [ r, g, b ].map( v => v.toString( 16 ).padStart( 2, '0' ) ).join( '' ).toUpperCase();
};

// Luminancia relativa (WCAG).
const fn_luminancia = ( sHex: string ): number => {
  const n = parseInt( fn_colorSeccion( sHex ).substring( 1 ), 16 );
  const aCanales = [ ( n >> 16 ) & 0xFF, ( n >> 8 ) & 0xFF, n & 0xFF ].map( c => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow( ( v + 0.055 ) / 1.055, 2.4 );
  });
  return 0.2126 * aCanales[0] + 0.7152 * aCanales[1] + 0.0722 * aCanales[2];
};

const fn_contraste = ( sA: string, sB: string ): number => {
  const a = fn_luminancia( sA );
  const b = fn_luminancia( sB );
  return ( Math.max( a, b ) + 0.05 ) / ( Math.min( a, b ) + 0.05 );
};

// Ícono (o texto) sobre el color de la sección: blanco mientras se lea
// bien (contraste 3:1, el mínimo para íconos); si el color es claro
// (amarillo, ámbar, naranja claro) va oscuro.
export const fn_colorIcono = ( sColor: any ): string => {
  const sBase = fn_colorSeccion( sColor );
  return fn_contraste( sBase, COLOR_CLARO ) >= 3 ? COLOR_CLARO : COLOR_OSCURO;
};

// Color de la etiqueta (texto del color de la sección sobre fondo claro):
// se oscurece hasta que se lea sobre blanco.
export const fn_colorEtiqueta = ( sColor: any ): string => {
  let s = fn_colorSeccion( sColor );
  let i = 0;
  while( fn_contraste( s, COLOR_CLARO ) < 4.5 && i < 12 ){
    s = fn_ajustarColor( s, -20 );
    i++;
  }
  return s;
};

export const fn_degradadoEncabezado = ( sColor: any ): string => {
  const s = fn_colorSeccion( sColor );
  return `linear-gradient(135deg, ${ fn_ajustarColor( s, -50 ) } 0%, ${ s } 60%, ${ fn_ajustarColor( s, 45 ) } 100%)`;
};

export const fn_fondoIcono = ( sColor: any ): string => {
  const s = fn_colorSeccion( sColor );
  return `linear-gradient(135deg, ${ fn_ajustarColor( s, -20 ) }, ${ fn_ajustarColor( s, 20 ) })`;
};

export const fn_colorBorde = ( sColor: any ): string => fn_colorSeccion( sColor );

// Fondo suave (tinte) para etiquetas y pastillas.
export const fn_fondoSuave = ( sColor: any ): string => `${ fn_colorSeccion( sColor ) }1A`;

export const fn_estiloSeccion = ( sColor: any ): EstiloSeccion => {
  const s = fn_colorSeccion( sColor );
  return {
    '--sec-color': s,
    '--sec-borde': fn_colorBorde( s ),
    '--sec-etiqueta': fn_colorEtiqueta( s ),
    '--sec-suave': fn_fondoSuave( s ),
    '--sec-sombra': `${ s }38`,
    '--sec-fondo-icono': fn_fondoIcono( s ),
    '--sec-encabezado': fn_degradadoEncabezado( s ),
    '--sec-icono': fn_colorIcono( s ),
  };
};

// Un ícono guardado que no es un nombre de Material Icons (p. ej. una
// ruta de imagen vieja) se ignora para no pintar texto suelto.
const fn_iconoLimpio = ( sIcono: any ): string => {
  const s = String( sIcono || '' ).trim();
  return RX_ICONO.test( s ) ? s : '';
};

// Sección → ícono genérico.
export const fn_iconoSeccion = ( sIconoSeccion: any ): string =>
  fn_iconoLimpio( sIconoSeccion ) || ICONO_MENU_GENERICO;

// Pantalla → su sección → ícono genérico.
export const fn_iconoPantalla = ( sIconoPantalla: any, sIconoSeccion: any ): string =>
  fn_iconoLimpio( sIconoPantalla ) || fn_iconoSeccion( sIconoSeccion );

// Agrega a cada sección del menú (`{ icon, color, subMenus: [] }`, como lo
// regresa authController) su `sIcono` y `oEstilo`, y a cada pantalla su
// `sIcono`. Modifica y regresa el mismo arreglo: las pantallas que ya lo
// usan (permisos, flecha del header) siguen viendo los mismos objetos.
export const fn_decorarMenu = ( aMenus: any[] ): any[] => {
  ( aMenus || [] ).forEach( ( menu: any ) => {
    menu.sIcono = fn_iconoSeccion( menu.icon );
    menu.oEstilo = fn_estiloSeccion( menu.color );
    ( menu.subMenus || [] ).forEach( ( sub: any ) => {
      sub.sIcono = fn_iconoPantalla( sub.icon, menu.icon );
    });
  });
  return aMenus || [];
};
