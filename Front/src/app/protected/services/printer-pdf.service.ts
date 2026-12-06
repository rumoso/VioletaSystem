import { Injectable } from '@angular/core';

// jspdf + jspdf-autotable pesan cientos de KB y solo se usan al generar un PDF;
// por eso se cargan con import() dinámico en _fn_cargarLibs (chunk aparte, una
// sola descarga por sesión) y no viajan en el bundle de la pantalla.
import { firstValueFrom } from 'rxjs';
import { fn_redondear, fn_importeConLetra, fn_minutosDeHoras, fn_minutosDesc } from 'src/app/protected/utils/numero.util';
import { fn_estatusNomina, fn_lineasPagoRecibo } from 'src/app/protected/utils/nomina-estatus.util';

@Injectable({
  providedIn: 'root'
})
export class PrinterPDFService {

  constructor(
  ) { }

  // Carga perezosa de las librerías de PDF. import() ya cachea el módulo, así que
  // llamarla en cada PDF solo cuesta la descarga la primera vez.
  private async _fn_cargarLibs() {
    const [jspdfMod, autoTableMod] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    return { jsPDF: jspdfMod.jsPDF, autoTable: autoTableMod.default };
  }

  async generarPDFVerificacionEntradas(filtros: any, listaVerificaciones: any[]) {
  const { jsPDF, autoTable } = await this._fn_cargarLibs();
  const doc = new jsPDF({ orientation: 'landscape' });

  doc.addImage(this.imgBase64, 'PNG', 20, 10, 20, 20);

  let line = 15;
  const titulo = 'Reporte de Verificación de Entradas';
  doc.text(titulo, 50, line);
  line += 10;

  doc.setFontSize(10);

  // Filtros
  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  if (filtros.startDate && filtros.endDate) {
    doc.text(
      `Rango de fechas: ${formatDate(filtros.startDate)} al ${formatDate(filtros.endDate)}`,
      50,
      line
    );
    line += 6;
  }
  if (filtros.noEntrada) {
    doc.text(`# Entrada: ${filtros.noEntrada}`, 50, line);
    line += 6;
  }
  if (filtros.productDesc) {
    doc.text(`Producto: ${filtros.productDesc}`, 50, line);
    line += 6;
  }
  if (typeof filtros.bPending !== 'undefined') {
    doc.text(`Pendiente: ${filtros.bPending ? 'Sí' : 'No'}`, 50, line);
    line += 6;
  }

  line += 2;

  autoTable(doc, {
    startY: line,
    head: [[
      '# Entrada', 'Código de barras', 'Nombre', 'Cantidad', 'Registrado por', 'Creado', 'Verificado', 'Mostrador', 'Activo'
    ]],
    body: listaVerificaciones.map((row: any) => [
      row.noEntrada,
      row.barCode,
      row.productName,
      row.cantidad,
      row.userName,
      row.createDate ? new Date(row.createDate).toLocaleDateString('es-MX') : '',
      row.firmaVer == 1 ? 'Sí' : 'No',
      row.firmaMost == 1 ? 'Sí' : 'No',
      row.active ? 'Sí' : 'No'
    ]),
    theme: 'grid',
    headStyles: { fontSize: 8 },
    bodyStyles: { fontSize: 7 },
    columnStyles: {
      3: { halign: 'right' }
    }
  });

  doc.save('ReporteVerificacionEntradas.pdf');
  const blobUrl = doc.output('bloburl');
  window.open(blobUrl, '_blank');
  }

  // Cómo se reparte un renglón del recibo entre las dos columnas. Las
  // comisiones son el caso especial: van del lado que les toque según
  // su signo (la bitácora puede dar un neto negativo), no por su
  // `tipo`. Vive aquí para que el modal y el listado no puedan
  // separarse en su criterio.
  private _fn_esPercepcion(item: any): boolean {
    return item.bEsComisiones ? Number(item.monto) >= 0 : item.tipo === 'PERCEPCION';
  }

  // Recibo de nómina de un empleado (analisis/007 y 013). Es un
  // documento que se ENTREGA EN MANO al empleado, así que sigue el
  // formato de un recibo formal y no el de un reporte interno:
  // identificación del emisor y del empleado, periodo, desglose de
  // percepciones y deducciones, neto con letra y espacio de firma.
  // Async por la carga perezosa de jspdf; los llamadores lo disparan sin esperar.
  async generarPDFReciboNomina(recibo: any, detalle: any[]) {

    const { jsPDF, autoTable } = await this._fn_cargarLibs();

    const percepciones = (detalle || []).filter(d => this._fn_esPercepcion(d));
    const deducciones = (detalle || []).filter(d => !this._fn_esPercepcion(d));

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const M = 16;                       // margen
    const anchoUtil = pageWidth - M * 2;
    const half = M + anchoUtil / 2;

    const TINTA: [number, number, number] = [33, 33, 33];
    const SUAVE: [number, number, number] = [120, 120, 120];
    const LINEA: [number, number, number] = [205, 205, 205];
    const INDIGO: [number, number, number] = [40, 53, 147];
    const VERDE: [number, number, number] = [27, 94, 32];
    const ROJO: [number, number, number] = [183, 28, 28];
    const FONDO: [number, number, number] = [245, 246, 250];

    const fnMoneda = (monto: any) =>
      `$${ (fn_redondear(monto)).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }`;

    const sVal = (v: any) => (v === null || v === undefined || String(v).trim() === '') ? '—' : String(v).trim();

    // ── Encabezado: emisor + identificación del documento ──
    doc.addImage(this.imgBase64, 'PNG', M, 14, 17, 17);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
    doc.text(sVal(recibo.sucursalNombre).toUpperCase(), M + 22, 19);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(SUAVE[0], SUAVE[1], SUAVE[2]);
    let yEmisor = 23.5;
    if (recibo.sucursalDescripcion) {
      doc.text(String(recibo.sucursalDescripcion), M + 22, yEmisor);
      yEmisor += 3.6;
    }
    if (recibo.sucursalDireccion) {
      doc.text(String(recibo.sucursalDireccion), M + 22, yEmisor);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(INDIGO[0], INDIGO[1], INDIGO[2]);
    doc.text('RECIBO DE NÓMINA', pageWidth - M, 19, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(SUAVE[0], SUAVE[1], SUAVE[2]);
    doc.text(`Folio ${ String(recibo.idNominaRecibo || '').padStart(6, '0') }`, pageWidth - M, 24.5, { align: 'right' });

    // Chip de estatus
    // Texto y color del estatus en un solo lugar (analisis/054).
    const oEstatus = fn_estatusNomina(recibo.estatus);
    const sEstatus = oEstatus.sTexto.toUpperCase();
    const colorEstatus: [number, number, number] = oEstatus.rgb;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    const anchoChip = doc.getTextWidth(sEstatus) + 7;
    doc.setFillColor(colorEstatus[0], colorEstatus[1], colorEstatus[2]);
    doc.roundedRect(pageWidth - M - anchoChip, 27, anchoChip, 5, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.text(sEstatus, pageWidth - M - anchoChip / 2, 30.5, { align: 'center' });

    doc.setDrawColor(LINEA[0], LINEA[1], LINEA[2]);
    doc.setLineWidth(0.4);
    doc.line(M, 35, pageWidth - M, 35);

    // Rótulo de sección reutilizable
    const fnSeccion = (titulo: string, y: number): number => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(INDIGO[0], INDIGO[1], INDIGO[2]);
      doc.text(titulo.toUpperCase(), M, y);
      doc.setDrawColor(INDIGO[0], INDIGO[1], INDIGO[2]);
      doc.setLineWidth(0.3);
      doc.line(M, y + 1.4, pageWidth - M, y + 1.4);
      return y + 5;
    };

    let y = fnSeccion('Datos del empleado', 42);

    // Solo se imprimen RFC/CURP/NSS si existen: etiquetas con "—" en un
    // documento que se entrega en mano se ven a medio llenar.
    const datos: string[][] = [
      ['Nombre', sVal(recibo.nombreEmpleado), 'No. de empleado', String(recibo.idEmpleado || '—')],
      ['Puesto', sVal(recibo.puesto), 'Fecha de ingreso', sVal(recibo.fechaIngresoDesc)]
    ];
    const fiscales: string[] = [];
    if (recibo.rfc) fiscales.push(`RFC: ${ recibo.rfc }`);
    if (recibo.curp) fiscales.push(`CURP: ${ recibo.curp }`);
    if (recibo.nss) fiscales.push(`NSS: ${ recibo.nss }`);

    const sPeriodo = (recibo.fechaInicioDesc && recibo.fechaFinDesc)
      ? `${ recibo.fechaInicioDesc } al ${ recibo.fechaFinDesc }`
      : 'No especificado';
    datos.push(['Periodo de pago', sPeriodo, 'Fecha de emisión', new Date().toLocaleDateString('es-MX')]);
    if (fiscales.length > 0) {
      datos.push(['Datos fiscales', fiscales.join('   '), '', '']);
    }

    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      body: datos,
      theme: 'plain',
      styles: { fontSize: 8.5, cellPadding: { top: 1.4, bottom: 1.4, left: 0, right: 2 }, textColor: TINTA },
      columnStyles: {
        0: { cellWidth: 30, textColor: SUAVE, fontSize: 7.5 },
        1: { cellWidth: 62, fontStyle: 'bold' },
        2: { cellWidth: 30, textColor: SUAVE, fontSize: 7.5 },
        3: { fontStyle: 'bold' }
      }
    });
    y = (doc as any).lastAutoTable.finalY + 7;

    // ── Asistencia del periodo (solo si hay algo que reportar) ──
    // Tiempo en horas y minutos ("46 h 16 min"), nunca horas decimales.
    const horasTrab = fn_minutosDeHoras(recibo.horasTrabajadas);
    const horasEsp = fn_minutosDeHoras(recibo.horasEsperadas);

    if (horasTrab > 0 || horasEsp > 0) {

      y = fnSeccion('Asistencia del periodo', y);

      const diferencia = horasTrab - horasEsp;
      const iRetardos = Number(recibo.iRetardos) || 0;
      const iFaltas = Number(recibo.iFaltas) || 0;

      autoTable(doc, {
        startY: y,
        margin: { left: M, right: M },
        head: [['Horas trabajadas', 'Horas esperadas', 'Diferencia', 'Retardos', 'Faltas']],
        body: [[
          fn_minutosDesc(horasTrab),
          fn_minutosDesc(horasEsp),
          fn_minutosDesc(diferencia, true),
          String(iRetardos),
          String(iFaltas)
        ]],
        theme: 'grid',
        styles: { halign: 'center', lineColor: LINEA, lineWidth: 0.2 },
        headStyles: { fillColor: FONDO, textColor: SUAVE, fontSize: 7, fontStyle: 'bold' },
        bodyStyles: { fontSize: 10, fontStyle: 'bold', textColor: TINTA },
        didParseCell: (data: any) => {
          if (data.section !== 'body') { return; }
          const bMalo =
            (data.column.index === 2 && diferencia < 0) ||
            (data.column.index === 3 && iRetardos > 0) ||
            (data.column.index === 4 && iFaltas > 0);
          if (bMalo) { data.cell.styles.textColor = ROJO; }
        }
      });

      y = (doc as any).lastAutoTable.finalY + 7;
    }

    // ── Comentarios de RH sobre los días del periodo (analisis/062) ──
    // Solo informan: no cambian horas ni montos.
    const comentarios: any[] = recibo.comentariosAsistencia || [];

    if (comentarios.length > 0) {

      y = fnSeccion('Comentarios de asistencia', y);

      const fnDia = (f: string) => {
        const [ yy, mm, dd ] = String(f || '').split('-');
        return dd ? `${ dd }-${ mm }-${ yy }` : String(f || '');
      };

      autoTable(doc, {
        startY: y,
        margin: { left: M, right: M },
        head: [['Día', 'Comentario', 'Autor']],
        body: comentarios.map(c => [ fnDia(c.fecha), String(c.comentario || ''), sVal(c.autor) ]),
        theme: 'grid',
        styles: { fontSize: 8, lineColor: LINEA, lineWidth: 0.2, textColor: TINTA, overflow: 'linebreak' },
        headStyles: { fillColor: FONDO, textColor: SUAVE, fontSize: 7, fontStyle: 'bold' },
        columnStyles: {
          0: { cellWidth: 22 },
          2: { cellWidth: 38, textColor: SUAVE }
        }
      });

      y = (doc as any).lastAutoTable.finalY + 7;
    }

    // ── Percepciones / deducciones ──
    y = fnSeccion('Percepciones y deducciones', y);

    const anchoCol = (anchoUtil - 6) / 2;

    autoTable(doc, {
      startY: y,
      margin: { left: M, right: pageWidth - M - anchoCol },
      head: [['Percepciones', 'Importe']],
      body: percepciones.length > 0
        ? percepciones.map(p => [p.conceptoDesc, fnMoneda(p.monto)])
        : [['Sin percepciones', '']],
      theme: 'grid',
      styles: { fontSize: 8.5, lineColor: LINEA, lineWidth: 0.2, textColor: TINTA },
      headStyles: { fillColor: FONDO, textColor: VERDE, fontSize: 7.5, fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'right', cellWidth: 28 } }
    });
    const finPercepciones = (doc as any).lastAutoTable.finalY;

    autoTable(doc, {
      startY: y,
      margin: { left: half + 3, right: M },
      head: [['Deducciones', 'Importe']],
      body: deducciones.length > 0
        ? deducciones.map(d => [d.conceptoDesc, fnMoneda(d.bEsComisiones ? -d.monto : d.monto)])
        : [['Sin deducciones', '']],
      theme: 'grid',
      styles: { fontSize: 8.5, lineColor: LINEA, lineWidth: 0.2, textColor: TINTA },
      headStyles: { fillColor: FONDO, textColor: ROJO, fontSize: 7.5, fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'right', cellWidth: 28 } }
    });
    const finDeducciones = (doc as any).lastAutoTable.finalY;

    y = Math.max(finPercepciones, finDeducciones) + 8;

    // ── Totales y neto ──
    const neto = fn_redondear(recibo.neto);
    const anchoTotales = 78;
    const xTotales = pageWidth - M - anchoTotales;

    autoTable(doc, {
      startY: y,
      margin: { left: xTotales, right: M },
      body: [
        ['Total de percepciones', fnMoneda(recibo.totalPercepciones)],
        ['Total de deducciones', fnMoneda(-recibo.totalDeducciones)]
      ],
      theme: 'plain',
      styles: { fontSize: 9, cellPadding: { top: 1.2, bottom: 1.2, left: 0, right: 0 }, textColor: TINTA },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
      didParseCell: (data: any) => {
        if (data.row.index === 1 && data.column.index === 1) {
          data.cell.styles.textColor = ROJO;
        }
      }
    });
    y = (doc as any).lastAutoTable.finalY + 2;

    // Caja del neto: es el dato que el empleado busca primero.
    doc.setFillColor(FONDO[0], FONDO[1], FONDO[2]);
    doc.setDrawColor(INDIGO[0], INDIGO[1], INDIGO[2]);
    doc.setLineWidth(0.4);
    doc.roundedRect(xTotales, y, anchoTotales, 11, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(INDIGO[0], INDIGO[1], INDIGO[2]);
    doc.text('NETO A PAGAR', xTotales + 3, y + 7);

    doc.setFontSize(12);
    doc.setTextColor(neto < 0 ? ROJO[0] : TINTA[0], neto < 0 ? ROJO[1] : TINTA[1], neto < 0 ? ROJO[2] : TINTA[2]);
    doc.text(fnMoneda(neto), xTotales + anchoTotales - 3, y + 7.5, { align: 'right' });

    y += 15;

    // Importe con letra: lo que impide que alguien altere la cifra.
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
    const sLetra = `SON: ${ fn_importeConLetra(neto) }`;
    doc.text(doc.splitTextToSize(sLetra, anchoUtil), M, y);
    y += 4.5 * doc.splitTextToSize(sLetra, anchoUtil).length + 6;

    // Aprobación y pago (analisis/054): quién aprobó y, si ya se pagó,
    // quién entregó y quién recibió, o la referencia de la transferencia.
    const aLineasPago = fn_lineasPagoRecibo(recibo);
    if (aLineasPago.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(SUAVE[0], SUAVE[1], SUAVE[2]);
      for (const sLinea of aLineasPago) {
        const aPartes = doc.splitTextToSize(sLinea, anchoUtil);
        doc.text(aPartes, M, y);
        y += 3.8 * aPartes.length;
      }
      y += 3;
    }

    // ── Firma ──
    // Si ya no cabe con holgura, se pasa a la hoja siguiente: una firma
    // pegada al borde inferior no se puede usar.
    if (y > pageHeight - 46) {
      doc.addPage();
      y = 40;
    }

    const anchoFirma = 78;
    const xFirma = (pageWidth - anchoFirma) / 2;
    const yFirma = Math.max(y + 14, pageHeight - 44);

    doc.setDrawColor(TINTA[0], TINTA[1], TINTA[2]);
    doc.setLineWidth(0.3);
    doc.line(xFirma, yFirma, xFirma + anchoFirma, yFirma);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
    doc.text(sVal(recibo.nombreEmpleado), pageWidth / 2, yFirma + 4.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(SUAVE[0], SUAVE[1], SUAVE[2]);
    doc.text('Recibí de conformidad el importe neto de este recibo', pageWidth / 2, yFirma + 9, { align: 'center' });

    // ── Pie en todas las hojas ──
    const totalPaginas = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= totalPaginas; i++) {
      doc.setPage(i);
      doc.setDrawColor(LINEA[0], LINEA[1], LINEA[2]);
      doc.setLineWidth(0.3);
      doc.line(M, pageHeight - 16, pageWidth - M, pageHeight - 16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(SUAVE[0], SUAVE[1], SUAVE[2]);
      doc.text('Documento informativo de control interno. No es un comprobante fiscal digital (CFDI).', M, pageHeight - 11.5);
      doc.text(`Página ${ i } de ${ totalPaginas }`, pageWidth - M, pageHeight - 11.5, { align: 'right' });
    }

    const sNombre = (recibo.nombreEmpleado || 'recibo').replace(/[^\wÀ-ÿ]+/g, '_');
    doc.save(`Recibo_${ sNombre }_${ String(recibo.idNominaRecibo || '') }.pdf`);
    const blobUrl = doc.output('bloburl');
    window.open(blobUrl, '_blank');
  }

  imgBase64: any = 'data:image/png;base64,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'; // tu imagen

}
