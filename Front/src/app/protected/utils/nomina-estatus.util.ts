// Estatus y forma de pago de la nómina (analisis/054), en UN solo lugar
// para la lista, el recibo, el PDF y la pantalla de caja.
//
// El recibo pasa por BORRADOR → APROBADA → PAGADA (o CANCELADA). Aprobar
// congela el recibo; pagar es entregar el dinero (en caja con firmas, o
// por transferencia con referencia y firma del empleado).

export const FORMA_PAGO_EFECTIVO = 1;
export const FORMA_PAGO_TRANSFERENCIA = 6;

export const FORMAS_PAGO_NOMINA = [
  { id: FORMA_PAGO_EFECTIVO, name: 'Efectivo' },
  { id: FORMA_PAGO_TRANSFERENCIA, name: 'Transferencia' }
];

export interface EstatusNomina {
  sTexto: string;
  sClase: string;                      // clase del chip (personal-lista.css)
  rgb: [number, number, number];       // color del chip en el PDF
}

const _ESTATUS: { [s: string]: EstatusNomina } = {
  BORRADOR:  { sTexto: 'Borrador',  sClase: 'pcl-chip-neutro',   rgb: [40, 53, 147] },
  APROBADA:  { sTexto: 'Aprobada',  sClase: 'pcl-chip-aprobada', rgb: [191, 120, 0] },
  PAGADA:    { sTexto: 'Pagada',    sClase: 'pcl-chip-activo',   rgb: [27, 94, 32] },
  CANCELADA: { sTexto: 'Cancelada', sClase: 'pcl-chip-inactivo', rgb: [183, 28, 28] }
};

export const fn_estatusNomina = ( sEstatus: string ): EstatusNomina =>
  _ESTATUS[ String(sEstatus || '') ] || { sTexto: String(sEstatus || ''), sClase: 'pcl-chip-neutro', rgb: [40, 53, 147] };

export const fn_formaPagoDesc = ( idFormaPago: any ): string =>
  Number(idFormaPago) === FORMA_PAGO_TRANSFERENCIA ? 'Transferencia' : 'Efectivo';

// "Aprobado por … el …" y, si está pagado, "Pagado el … · entregó … ·
// recibió …" o "Transferencia, ref. …". Para el recibo y su PDF.
export const fn_lineasPagoRecibo = ( r: any ): string[] => {

  const aLineas: string[] = [];
  if (!r) { return aLineas; }

  if (r.aprobadaDateDesc) {
    aLineas.push(`Aprobado${ r.aproboNombre ? ' por ' + r.aproboNombre : '' } el ${ r.aprobadaDateDesc }`);
  }

  if (r.estatus === 'PAGADA' || (r.estatus === 'CANCELADA' && r.pagadaDateHoraDesc)) {
    const sFecha = r.pagadaDateHoraDesc || r.pagadaDateDesc || '';
    if (r.referenciaPago) {
      aLineas.push(`Pagado el ${ sFecha } · Transferencia, ref. ${ r.referenciaPago }`
        + `${ r.recibioNombre ? ' · firmó ' + r.recibioNombre : '' }${ r.pagoNombre ? ' · registró ' + r.pagoNombre : '' }`);
    } else if (r.recibioNombre) {
      aLineas.push(`Pagado el ${ sFecha } · entregó ${ r.pagoNombre || '—' } · recibió ${ r.recibioNombre }`
        + `${ r.idEgreso ? ' · egreso ' + r.idEgreso : '' }`);
    } else if (sFecha) {
      // Neto en cero o negativo, o pagado antes de analisis/054: sin firmas.
      aLineas.push(`Pagado el ${ sFecha }${ r.pagoNombre ? ' · registró ' + r.pagoNombre : '' }`);
    }
  }

  return aLineas;
};
