import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormControl } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { EmpleadosService } from 'src/app/protected/services/empleados.service';
import { NominaService } from 'src/app/protected/services/nomina.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { PrinterPDFService } from 'src/app/protected/services/printer-pdf.service';
import { NominaGenerarComponent } from '../mdl/nomina-generar/nomina-generar.component';
import { NominaReciboComponent } from '../mdl/nomina-recibo/nomina-recibo.component';
import { MotivoCancelacionComponent } from '../../sales/mdl/motivo-cancelacion/motivo-cancelacion.component';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { fn_textoCombo } from '../../../utils/combo-texto.util';
import { ActionAuthorizationComponent } from '../../security/users/mdl/action-authorization/action-authorization.component';
import { NominaPagoTransferenciaComponent } from '../mdl/nomina-pago-transferencia/nomina-pago-transferencia.component';
import { FORMAS_PAGO_NOMINA, FORMA_PAGO_TRANSFERENCIA, fn_estatusNomina, fn_formaPagoDesc } from 'src/app/protected/utils/nomina-estatus.util';
import { fn_redondear } from 'src/app/protected/utils/numero.util';

// Lista de nómina (analisis/007): un renglón por CORRIDA (lote), con
// el detalle de sus empleados desplegable en línea — sin modal
// intermedio, pero sin ensuciar la pantalla con cientos de recibos
// sueltos. Los recibos se cargan bajo demanda al expandir y se cachean.

@Component({
  selector: 'app-nomina-list',
  templateUrl: './nomina-list.component.html',
  styleUrls: ['../../estilos/vio-lista.css', '../estilos/personal-lista.css', './nomina-list.component.css']
})
export class NominaListComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'nominaList' );

  bShowSpinner: boolean = false;
  catlist: any[] = [];

  // Expansión en línea: qué corridas están abiertas, sus recibos ya
  // cargados, y cuáles están cargando en este momento.
  expandidas: Set<number> = new Set<number>();
  recibosPorNomina: { [idNomina: number]: any[] } = {};
  cargandoRecibos: Set<number> = new Set<number>();

  estatusControl: FormControl = new FormControl('');

  empleadoSearchControl: FormControl = new FormControl('');
  // Combo de empleados con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046). Sin los ya elegidos en el filtro: el filtro va en la consulta.
  private _sBusquedaEmpleado: string = '';
  readonly oCbxEmpleados = new ComboPaginado(
    ( start, limit ) => this.empleadosServ.CCbxGetEmpleadosCombo( this._sBusquedaEmpleado, start, limit, { aExcluir: this.empleadosFiltro.map( e => e.id ) } )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get empleadosEncontrados(): any[] {
    return this.oCbxEmpleados.aItems;
  }
  set empleadosEncontrados( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxEmpleados.fn_limpiar();
    }else{
      this.oCbxEmpleados.aItems = aValor;
    }
  }
  get bBuscandoEmpleados(): boolean {
    return this.oCbxEmpleados.bCargando;
  }
  empleadosFiltro: any[] = [];

  pagination: Pagination = {
    search: '',
    length: 10,
    pageSize: 10,
    pageIndex: 0,
    pageSizeOptions: [5, 10, 25, 100]
  }

  constructor(
    private authServ: AuthService
    , private servicesGServ: ServicesGService
    , private nominaServ: NominaService
    , private empleadosServ: EmpleadosService
    , private pageTitleServ: PageTitleService
    , private printerServ: PrinterPDFService
    ) {
      this.empleadoSearchControl.valueChanges
        .pipe(debounceTime(500))
        .subscribe((valor: any) => {
          if (typeof valor === 'string' && valor.trim().length > 0) {
            this.fn_buscarEmpleados(valor);
          } else {
            this.empleadosEncontrados = [];
          }
        });
    }

  ngOnInit(): void {
    this.authServ.checkSession();
    this.pageTitleServ.set('payments', 'Nómina', 'Corridas de pago y recibos por empleado');
    this.fn_getList();
  }

  ngOnDestroy(): void {
    this.pageTitleServ.clear();
  }

  get bPuedeGenerar(): boolean {
    return this.authServ.hasPermissionAction('nomina_Generar');
  }

  get bPuedeExcluir(): boolean {
    return this.authServ.hasPermissionAction('nomina_Generar');
  }

  get bPuedeEliminar(): boolean {
    return this.authServ.hasPermissionAction('nomina_Eliminar');
  }

  // Aprobar (analisis/054): el botón lo ve quien prepara la nómina o
  // quien aprueba; la autorización nomina_Aprobar se pide en el momento.
  get bPuedeAprobar(): boolean {
    return this.authServ.hasPermissionAction('nomina_Generar') || this.authServ.hasPermissionAction('nomina_Aprobar');
  }

  // nomina_Pagar desde analisis/054: registrar pagos por transferencia.
  get bPuedeRegistrarTransferencia(): boolean {
    return this.authServ.hasPermissionAction('nomina_Pagar');
  }

  get bPuedeCambiarFormaPago(): boolean {
    return this.authServ.hasPermissionAction('nomina_Generar');
  }

  readonly aFormasPago = FORMAS_PAGO_NOMINA;
  readonly fn_estatus = fn_estatusNomina;
  readonly fn_formaPagoDesc = fn_formaPagoDesc;

  fn_bTransferencia( recibo: any ): boolean {
    return Number(recibo?.idFormaPago) === FORMA_PAGO_TRANSFERENCIA;
  }

  fn_bFormaPagoEditable( recibo: any ): boolean {
    return this.bPuedeCambiarFormaPago && (recibo.estatus === 'BORRADOR' || recibo.estatus === 'APROBADA');
  }

  // "2 aprobados · 3 pagados de 6"
  fn_avanceDesc( item: any ): string {
    const aPartes: string[] = [];
    if (Number(item.iAprobados) > 0) { aPartes.push(`${ item.iAprobados } aprobado${ Number(item.iAprobados) === 1 ? '' : 's' }`); }
    if (Number(item.iPagados) > 0) { aPartes.push(`${ item.iPagados } pagado${ Number(item.iPagados) === 1 ? '' : 's' }`); }
    return aPartes.length ? `${ aPartes.join(' · ') } de ${ item.iEmpleados }` : '';
  }

  fn_tooltipEstatus( r: any ): string {
    if (r.estatus === 'CANCELADA') { return r.motivoCancelacion || ''; }
    if (r.estatus === 'PAGADA' && r.pagadaDateDesc) {
      return `Pagado el ${ r.pagadaDateDesc }${ r.referenciaPago ? ' · transferencia, ref. ' + r.referenciaPago : '' }`;
    }
    if (r.estatus === 'APROBADA' && r.aprobadaDateDesc) {
      return `Aprobado${ r.aproboNombre ? ' por ' + r.aproboNombre : '' } el ${ r.aprobadaDateDesc }`;
    }
    return '';
  }

  get bPuedeCancelar(): boolean {
    return this.authServ.hasPermissionAction('nomina_Cancelar');
  }

  private fn_buscarEmpleados( search: string ) {
    this._sBusquedaEmpleado = search;
    this.oCbxEmpleados.fn_buscar( search );
  }

  readonly fn_txtEmpleadoFiltro = fn_textoCombo('');

  fn_agregarEmpleadoFiltro( empleado: any ) {
    this.empleadosFiltro.push(empleado);
    this.empleadosEncontrados = this.empleadosEncontrados.filter(e => e.id !== empleado.id);
    this.empleadoSearchControl.setValue('', { emitEvent: false });
    this.fn_buscar();
  }

  fn_quitarEmpleadoFiltro( empleado: any ) {
    this.empleadosFiltro = this.empleadosFiltro.filter(e => e.id !== empleado.id);
    this.fn_buscar();
  }

  fn_buscar() {
    this.pagination.pageIndex = 0;
    this.fn_getList();
  }

  changePagination(pag: Pagination) {
    this.pagination = pag;
    this.fn_getList();
  }

  fn_getList() {

    this.bShowSpinner = true;
    this.nominaServ.CGetList(this.pagination, this.estatusControl.value || '', this.empleadosFiltro.map(e => e.id))
      .subscribe({
        next: (resp: ResponseGet) => {
          this.catlist = resp.data.rows;
          this.pagination.length = resp.data.count;
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
        }
      });
  }

  fn_generar() {

    this.servicesGServ.showModalWithParams(NominaGenerarComponent, {}, '440px')
    .afterClosed().subscribe({
      next: (idNueva: any) => {
        if (idNueva) {
          // Sin modal: la corrida nueva queda ya expandida en el
          // listado, así se ven sus empleados de inmediato.
          this.expandidas.add(idNueva);
          this.fn_cargarRecibos(idNueva);
          this.fn_getList();
        }
      }
    });
  }

  // El rango de fechas es opcional (analisis/007): sin fechas, la
  // corrida tomó todo lo pendiente al generarse.
  fn_periodoDesc( item: any ): string {
    if (item.fechaInicioDesc && item.fechaFinDesc) { return `${ item.fechaInicioDesc } — ${ item.fechaFinDesc }`; }
    if (item.fechaInicioDesc) { return `Desde ${ item.fechaInicioDesc }`; }
    if (item.fechaFinDesc) { return `Hasta ${ item.fechaFinDesc }`; }
    return `Todo lo pendiente — generada el ${ item.createDateDesc }`;
  }

  // ---- Expansión en línea del detalle por empleado ----

  // Los recibos de una corrida ya cargada; [] mientras no lo esté (el
  // template distingue "cargando" de "vacío" con cargandoRecibos).
  fn_recibos( idNomina: number ): any[] {
    return this.recibosPorNomina[idNomina] || [];
  }

  fn_toggle( item: any ) {

    if (this.expandidas.has(item.id)) {
      this.expandidas.delete(item.id);
      return;
    }

    this.expandidas.add(item.id);

    if (!this.recibosPorNomina[item.id]) {
      this.fn_cargarRecibos(item.id);
    }
  }

  private fn_cargarRecibos( idNomina: number ) {

    this.cargandoRecibos.add(idNomina);

    this.nominaServ.CGetDetalle(idNomina)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.recibosPorNomina[idNomina] = resp.status === 0 ? (resp.data.recibos || []) : [];
          this.cargandoRecibos.delete(idNomina);
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.recibosPorNomina[idNomina] = [];
          this.cargandoRecibos.delete(idNomina);
        }
      });
  }

  // Tras cualquier cambio dentro de una corrida hay que refrescar sus
  // recibos Y el renglón maestro (los totales del lote cambiaron).
  private fn_refrescarCorrida( idNomina: number ) {
    delete this.recibosPorNomina[idNomina];
    if (this.expandidas.has(idNomina)) {
      this.fn_cargarRecibos(idNomina);
    }
    this.fn_getList();
  }

  fn_abrirRecibo( item: any, recibo: any ) {

    this.servicesGServ.showModalWithParams(NominaReciboComponent, { idNominaRecibo: recibo.id }, '620px')
    .afterClosed().subscribe({
      next: () => { this.fn_refrescarCorrida(item.id); }
    });

  }

  // Excluye solo a este empleado de la corrida (permiso nomina_Generar,
  // solo BORRADOR); la corrida sigue viva con los demás.
  fn_excluir( item: any, recibo: any ) {

    this.servicesGServ.showDialog('¿Estás seguro?'
      , `Está a punto de excluir a "${ recibo.nombreEmpleado }" de esta nómina`
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: (resp) => {
        if (resp) {
          this.bShowSpinner = true;
          this.nominaServ.CExcluirRecibo(recibo.id)
            .subscribe({
              next: (resp2: any) => {
                this.servicesGServ.showSnakbar(resp2.message);
                this.bShowSpinner = false;
                if (resp2.status === 0) {
                  this.fn_refrescarCorrida(item.id);
                }
              },
              error: (ex: HttpErrorResponse) => {
                console.log(ex)
                this.servicesGServ.showSnakbar('Problemas con el servicio');
                this.bShowSpinner = false;
              }
            });
        }
      }
    });
  }

  // PDF del recibo de un empleado sin abrir el modal: se trae su
  // detalle y se manda al mismo generador que usa el modal (el
  // servicio decide qué renglón va de cada lado).
  fn_pdfRecibo( recibo: any ) {

    this.bShowSpinner = true;

    this.nominaServ.CGetRecibo(recibo.id)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.bShowSpinner = false;
          if (resp.status === 0) {
            this.printerServ.generarPDFReciboNomina(resp.data.recibo, resp.data.detalle);
          } else {
            this.servicesGServ.showSnakbar(resp.message);
          }
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
        }
      });
  }

  // ---- Acciones sobre UN empleado (analisis/013) ----

  // Aprobar UN recibo (analisis/054): primero el aviso (días
  // incompletos incluidos). Si el conectado tiene nomina_Aprobar aprueba
  // directo, sin código; si no, se pide la autorización de alguien que
  // sí lo tenga. Una autorización por recibo; no se guarda.
  fn_aprobarRecibo( item: any, recibo: any ) {

    const iIncompletas = Number(recibo.iIncompletas) || 0;
    const sNeto = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(fn_redondear(recibo.neto));
    const bApruebaDirecto = this.authServ.hasPermissionAction('nomina_Aprobar');

    this.servicesGServ.showDialog('¿Aprobar recibo?'
      , `Se aprobará el recibo de "${ recibo.nombreEmpleado }" (neto ${ sNeto }).`
        + (iIncompletas > 0 ? ` Tiene ${ iIncompletas } día(s) incompleto(s) en el periodo: no suman horas.` : '')
        + ' Ya aprobado no se puede editar.'
        + (bApruebaDirecto ? '' : ' Se pedirá la autorización de quien aprueba.')
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: (resp) => {
        if (resp && bApruebaDirecto) {
          // 0 = sin autorizante: el Back toma al conectado y valida su permiso.
          this.fn_aprobarReciboConAutorizacion(item, recibo, 0);
        } else if (resp) {
          this.servicesGServ.showModalWithParams(ActionAuthorizationComponent, {
            actionName: 'nomina_Aprobar'
            , bShowAlert: false
            , sTitulo: `Aprobar el recibo de ${ recibo.nombreEmpleado }`
          }, '400px')
          .afterClosed().subscribe({
            next: (auth_idUser: any) => {
              if (Number(auth_idUser) > 0) {
                this.fn_aprobarReciboConAutorizacion(item, recibo, Number(auth_idUser));
              }
            }
          });
        }
      }
    });
  }

  private fn_aprobarReciboConAutorizacion( item: any, recibo: any, auth_idUser: number ) {

    this.bShowSpinner = true;
    this.nominaServ.CAprobarRecibo(recibo.id, auth_idUser)
      .subscribe({
        next: (resp2: any) => {
          this.servicesGServ.showSnakbar(resp2.message);
          this.bShowSpinner = false;
          if (resp2.status === 0) {
            this.fn_refrescarCorrida(item.id);
          }
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
        }
      });
  }

  // Efectivo o Transferencia, mientras no esté pagado (nomina_Generar).
  fn_cambiarFormaPago( item: any, recibo: any, idFormaPago: any ) {

    const iForma = Number(idFormaPago);
    if (iForma === Number(recibo.idFormaPago)) { return; }

    this.bShowSpinner = true;
    this.nominaServ.CCambiarFormaPago(recibo.id, iForma)
      .subscribe({
        next: (resp2: any) => {
          this.servicesGServ.showSnakbar(resp2.message);
          this.bShowSpinner = false;
          this.fn_refrescarCorrida(item.id);
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
          this.fn_refrescarCorrida(item.id);
        }
      });
  }

  // Transferencia: referencia y firma del empleado, sin egreso (analisis/054).
  fn_registrarTransferencia( item: any, recibo: any ) {

    this.servicesGServ.showModalWithParams(NominaPagoTransferenciaComponent, {
      idNominaRecibo: recibo.id,
      nombreEmpleado: recibo.nombreEmpleado
    }, '460px')
    .afterClosed().subscribe({
      next: (bPagado: any) => {
        if (bPagado) {
          this.fn_refrescarCorrida(item.id);
        }
      }
    });
  }

  fn_cancelarRecibo( item: any, recibo: any ) {

    // Motivo en modal Angular, nunca window.prompt (regla del sistema):
    // el mismo modal que "Cancelar pago" dentro del recibo.
    this.servicesGServ.showModalWithParams(MotivoCancelacionComponent, {
      titulo: recibo.estatus === 'PAGADA' ? 'Cancelar pago' : 'Cancelar recibo aprobado',
      mensaje: recibo.estatus === 'PAGADA'
        ? `Se cancelará el pago de "${ recibo.nombreEmpleado }"${ recibo.idEgreso ? ' y su egreso de caja ' + recibo.idEgreso : '' }.`
        : `Se cancelará el recibo aprobado de "${ recibo.nombreEmpleado }"; sus horas y comisiones quedan libres.`,
      sLabelMotivo: 'Motivo de la cancelación',
      sBotonConfirmar: 'Cancelar recibo'
    }, '520px')
    .afterClosed().subscribe({
      next: (motivo: any) => {
        if (motivo) {
          this.fn_cancelarReciboConMotivo(item, recibo, motivo);
        }
      }
    });
  }

  private fn_cancelarReciboConMotivo( item: any, recibo: any, motivo: string ) {

    this.bShowSpinner = true;
    this.nominaServ.CCancelarRecibo(recibo.id, String(motivo).trim())
      .subscribe({
        next: (resp2: any) => {
          this.servicesGServ.showSnakbar(resp2.message);
          this.bShowSpinner = false;
          if (resp2.status === 0) {
            this.fn_refrescarCorrida(item.id);
          }
        },
        error: (ex: HttpErrorResponse) => {
          console.log(ex)
          this.servicesGServ.showSnakbar('Problemas con el servicio');
          this.bShowSpinner = false;
        }
      });
  }

  // ---- Acciones sobre la corrida completa (el lote) ----
  // Sin aprobación ni pago en lote (analisis/054): se aprueba y se paga
  // recibo por recibo.

  // Eliminación física (permiso especial nomina_Eliminar, solo
  // BORRADOR) de la corrida completa.
  fn_eliminar( item: any ) {

    this.servicesGServ.showDialog('¿Estás seguro?'
      , `Está a punto de ELIMINAR POR COMPLETO la nómina "${ this.fn_periodoDesc(item) }" (${ item.iEmpleados } empleado(s)). Esta acción no se puede deshacer.`
      , '¿Desea continuar?'
      , 'Si', 'No')
    .afterClosed().subscribe({
      next: (resp) => {
        if (resp) {
          this.bShowSpinner = true;
          this.nominaServ.CDelete(item.id)
            .subscribe({
              next: (resp2: any) => {
                this.servicesGServ.showSnakbar(resp2.message);
                this.bShowSpinner = false;
                if (resp2.status === 0) {
                  this.expandidas.delete(item.id);
                  delete this.recibosPorNomina[item.id];
                  this.fn_getList();
                }
              },
              error: (ex: HttpErrorResponse) => {
                console.log(ex)
                this.servicesGServ.showSnakbar('Problemas con el servicio');
                this.bShowSpinner = false;
              }
            });
        }
      }
    });
  }

}
