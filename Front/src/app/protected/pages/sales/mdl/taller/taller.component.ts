import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnInit, ViewChild, ElementRef } from '@angular/core';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialog } from '@angular/material/dialog';
import { MatSelect } from '@angular/material/select';
import { MatDatepicker } from '@angular/material/datepicker';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { SalesService } from 'src/app/protected/services/sales.service';
import { FxrateService } from 'src/app/protected/services/fxrate.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { Subject, debounceTime } from 'rxjs';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { UsersService } from 'src/app/protected/services/users.service';
import { CustomersService } from 'src/app/protected/services/customers.service';
import { ProductsService } from 'src/app/protected/services/products.service';
import { environment } from 'src/environments/environment';
import { MetalClienteImagesComponent } from './metal-cliente-images.component';
import { TallerHeaderImagesComponent } from './taller-header-images.component';
import { ServiciosExternosModalComponent } from './servicios-externos-modal/servicios-externos-modal.component';
import { SeleccionarProductoModalComponent } from './seleccionar-producto-modal.component';
import { TallerFirmaModalComponent } from './taller-firma-modal.component';
import { TallerFirmaHistorialModalComponent } from './taller-firma-historial-modal.component';
import { TallerResponsablesDevolucionModalComponent } from './taller-responsables-devolucion-modal.component';
import { PaymentsComponent } from '../payments/payments.component';
import { ActionAuthorizationComponent } from '../../../security/users/mdl/action-authorization/action-authorization.component';
import { PrintTicketService } from 'src/app/protected/services/print-ticket.service';
import { GarantiaComponent } from '../garantia/garantia.component';
import { MotivoCancelacionComponent } from '../motivo-cancelacion/motivo-cancelacion.component';
import { TallerReimprimirComponent } from '../taller-reimprimir/taller-reimprimir.component';
import { fn_trackIndice, fn_trackPor } from 'src/app/protected/utils/track-by';
import { fn_textoCombo } from 'src/app/protected/utils/combo-texto.util';

@Component({
  selector: 'app-taller',
  templateUrl: './taller.component.html',
  styleUrls: ['../../../estilos/vio-lista.css', '../../../estilos/vio-modal.css', './taller.component.css']
})
export class TallerComponent implements OnInit {

  // trackBy de las tablas (analisis/047).
  readonly trackIndice = fn_trackIndice;
  readonly trackManoObra = fn_trackPor('idManoObra');
  readonly trackMetalAgranel = fn_trackPor('idMetalAgranel');
  readonly trackMetalCliente = fn_trackPor('idMetalCliente');

  //#region VARIABLES

  idUserLogON: number = 0;
  bShowSpinner: boolean = false;
  title: string = 'Taller';

  @ViewChild('cbxSellerCBX') cbxSellerCBX!: ElementRef;
  @ViewChild('cbxCustomerCBX') cbxCustomerCBX!: ElementRef;
  @ViewChild('descripcionInput') descripcionInput!: ElementRef;
  @ViewChild('refaccionCantidadInput') refaccionCantidadInput!: ElementRef;
  @ViewChild('refaccionProductoPrecioInput') refaccionProductoPrecioInput!: ElementRef;
  @ViewChild('refaccionPorDefinirDescInput') refaccionPorDefinirDescInput!: ElementRef;
  @ViewChild('refaccionPorDefinirCantidadInput') refaccionPorDefinirCantidadInput!: ElementRef;
  @ViewChild('refaccionPorDefinirCostoInput') refaccionPorDefinirCostoInput!: ElementRef;
  @ViewChild('refaccionPorDefinirPrecioInput') refaccionPorDefinirPrecioInput!: ElementRef;
  @ViewChild('metalAgranelGramosInput') metalAgranelGramosInput!: ElementRef;
  @ViewChild('metalAgranelKilatesSelect', { read: ElementRef }) metalAgranelKilatesSelect!: ElementRef;
  @ViewChild('metalAgranelKilatesSelectRef') metalAgranelKilatesSelectRef!: MatSelect;
  @ViewChild('metalAgranelValorMetalInput') metalAgranelValorMetalInput!: ElementRef;
  // Trabajo interno (analisis/052): en lugar del valor va el costo del día.
  @ViewChild('metalAgranelCostoInternoInput') metalAgranelCostoInternoInput!: ElementRef;
  @ViewChild('metalClienteGramosInput') metalClienteGramosInput!: ElementRef;
  @ViewChild('metalClienteKilatesSelect', { read: ElementRef }) metalClienteKilatesSelect!: ElementRef;
  @ViewChild('metalClienteKilatesSelectRef') metalClienteKilatesSelectRef!: MatSelect;
  @ViewChild('metalClienteAgregarBtn', { read: ElementRef }) metalClienteAgregarBtn!: ElementRef;
  @ViewChild('cbxServiciosExternosCBX') cbxServiciosExternosCBX!: ElementRef;
  @ViewChild('servicioExternoCantidadInput') servicioExternoCantidadInput!: ElementRef;
  @ViewChild('servicioExternoCostoInput', { read: ElementRef }) servicioExternoCostoInput!: ElementRef;
  @ViewChild('servicioExternoPrecioInput', { read: ElementRef }) servicioExternoPrecioInput!: ElementRef;
  @ViewChild('manoObraCantidadInput') manoObraCantidadInput!: ElementRef;
  @ViewChild('manoObraPrecioInput') manoObraPrecioInput!: ElementRef;
  @ViewChild('cbxProductss') cbxProductss!: ElementRef;
  @ViewChild('cbxTecnicosCBX') cbxTecnicosCBX!: ElementRef;

  private timeCBXskeyup: Subject<any> = new Subject<any>();

  tallerForm: any = {
    idTaller: 0,
    idSale: '',
    idSeller_idUser: 0,
    sellerDesc: '',
    sellerResp: '',
    idCustomer: 0,
    customerDesc: '',
    customerResp: '',
    descripcion: '',
    fechaIngreso: new Date(),
    fechaPrometidaEntrega: '',
    fechaEntrega: '',
    status: '',
    idTallerStatus: 0,
    manoObraPrecio: '',
    // Garantías (analisis/016): idTallerOrigen es la ÚNICA fuente del
    // vínculo, porque el folio ya no lo lleva dentro.
    bEsGarantia: 0,
    // Utilidad guardada del folio (analisis/023): la calcula el servidor.
    utilidad: 0,
    utilidadCobrada: 0,
    idTallerOrigen: '',
    idTallerOrigenID: 0,
    origenClienteDesc: '',
    origenFechaEntrega: '',
    headerImagesCount: 0,
    pagado: 0,
    pendingAmount: 0,
    saleTotal: 0,
    // Vueltas de una garantía reabierta (analisis/034): el dinero de
    // arriba es de la vuelta que se ve; saldoAnterior es lo que dejó
    // pendiente la anterior.
    iVuelta: 1,
    iVueltaActual: 1,
    bVueltaAnterior: 0,
    saldoAnterior: 0
  };

  // Un botón por vuelta. Vacío si el folio nunca se reabrió.
  aVueltas: any[] = [];

  oFirmaStatus: any = null;
    oPagos: any[] = [];

    // Garantías levantadas SOBRE este folio (solo si es un taller normal).
    aGarantias: any[] = [];

    // Precio de la garantía: se captura a mano. No hay ningún cálculo
    // detrás — es lo que se le va a cobrar al cliente, que puede ser
    // nada. El costo interno (refacciones, mano de obra, metal) se sigue
    // registrando aparte como en cualquier folio.
    //
    // Arranca VACÍO, no en '0': el 0 va en el placeholder. Un campo de
    // dinero con un 0 escrito obliga a borrarlo antes de teclear el
    // importe — es el mismo criterio que ya se aplicó en Pagos.
    precioGarantia: any = '';

    // Control del patrón chip ↔ campo editable en el header
      // Valores: 'seller' | 'customer' | 'fechaPrometida' | 'fechaEntregada' | null
      editingHeaderField: string | null = null;

      // ViewChilds de los datepickers del header (referenciados desde ng-templates)
      @ViewChild('pickerPromesa') pickerPromesaRef!: MatDatepicker<any>;
      @ViewChild('pickerEntrega') pickerEntregaRef!: MatDatepicker<any>;

      // ViewChilds de los <input> dentro de los <ng-template> de los chips del header
      // (vendedor y cliente ya están declarados arriba: cbxSellerCBX, cbxCustomerCBX)
      @ViewChild('cbxFechaPrometidaInput') cbxFechaPrometidaInput!: ElementRef;

      // Foco pendiente: si llega un pedido de foco antes de que la vista esté lista
      // (típico en ngOnInit), se aplica apenas Angular termina el primer render.
      private _pendingFocusField: 'seller' | 'customer' | 'fechaPrometida' | 'fechaEntregada' | null = null;
      private _focusApplied = false;

      /**
       * Cadena de foco inteligente para talleres NUEVOS.
       * Abre el chip del campo correspondiente y enfoca su input.
       * Si el campo es una fecha, además abre el datepicker.
       * Usado en: ngOnInit (al crear), optionSelected (vendedor/cliente),
       *            dateChange (fechas).
       *
       * Estrategia de focus robusta: dos intentos con setTimeout (200ms y 500ms)
       * porque el chip se renderiza dentro de un <ng-template> que Angular tarda
       * en materializar, y el <mat-autocomplete> de Material añade un overlay que
       * puede interferir si el foco se aplica muy temprano.
       */
      fn_focusHeaderField(field: 'seller' | 'customer' | 'fechaPrometida' | 'fechaEntregada' | null): void {
        if (!field) return;
        this.editingHeaderField = field;
        this._pendingFocusField = field;

        // Si es fecha, NO enfocar el input: el usuario pidió que el foco quede
        // en el datepicker (popup de Material) al pasar a la fecha prometida.
        // El input es solo un disparador; el <input [matDatepicker]> ya está
        // conectado al picker via template, así que picker.open() funciona sin focus.
        if (field === 'fechaPrometida') {
          // Doble intento: 200ms (ng-template ya renderizado) y 500ms (respaldo)
          const tryOpen = (delay: number) => {
            setTimeout(() => {
              if (this._pendingFocusField !== field) return;
              this.fn_openHeaderDatepicker('prometida');
            }, delay);
          };
          tryOpen(200);
          tryOpen(500);
          return;
        }

        const tryFocus = (delay: number) => {
          setTimeout(() => {
            // Solo aplicar si sigue siendo el mismo pedido y no se aplicó antes
            if (this._pendingFocusField !== field) return;

            let inputRef: ElementRef | undefined;
            switch (field) {
              case 'seller':           inputRef = this.cbxSellerCBX; break;
              case 'customer':         inputRef = this.cbxCustomerCBX; break;
              case 'fechaEntregada':   return;
            }
            const el: HTMLElement | undefined = inputRef?.nativeElement;
            if (el && document.activeElement !== el) {
              el.focus();
              // Si después del focus el navegador lo rechazó (sigue otro elemento activo),
              // lo intentamos de nuevo en el siguiente tick
              if (document.activeElement !== el) {
                setTimeout(() => { if (document.activeElement !== el) el.focus(); }, 0);
              }
            }
          }, delay);
        };

        // Primer intento: 200ms (cubre el render del ng-template + primer paint de Material)
        tryFocus(200);
        // Segundo intento de respaldo: 500ms (cubre el caso donde el overlay del autocomplete
        // o el primer paint del Material form-field desplazó el input)
        tryFocus(500);
      }

      fn_editHeaderField(field: string): void {
        this.editingHeaderField = field;
      }

      fn_closeHeaderField(): void {
        this.editingHeaderField = null;
      }

      /**
       * Abre el datepicker del header correspondiente.
       * Se llama desde el HTML (input click o icono click) porque las template refs
       * dentro de <ng-template> no son accesibles directamente desde el template.
       */
      fn_openHeaderDatepicker(which: 'prometida' | 'entrega'): void {
        setTimeout(() => {
          const picker =
            which === 'prometida' ? this.pickerPromesaRef :
            this.pickerEntregaRef;
          if (picker) {
            picker.open();
          }
        }, 0);
      }

  // VARIABLES DE REFACCIONES
  refaccionTipo: string = 'producto'; // 'producto' o 'porDefinir'
  // Índice del tab activo del mat-tab-group (0 = Producto, 1 = Por Definir).
  // Refleja refaccionTipo pero permite que mat-tab-group controle el cambio
  // vía two-way binding sin disparar el radio button legacy.
  refaccionTabIndex: number = 0;

  productosList: any[] = [];
  refaccionForm: any = {
    tipo: 'producto',
    idRefaccion: 0,
    idProduct: 0,
    productDesc: '',
    cantidad: 1,
    precio: '',
    costo: '',
    // Inventario (analisis/033): existencia del producto escogido, y lo
    // que el renglón que se edita ya tiene fuera de su producto original.
    catInventary: 0,
    idProductOriginal: 0,
    nFueraPropio: 0
  };

  refaccionesList: any[] = [];
  totalRefacciones: number = 0;

  // VARIABLES DE SERVICIOS EXTERNOS
  servicioExternoForm: any = {
    idServicioExternoDetalle: 0,
    idServicioExterno: 0,
    servicioExternoDesc: '',
    cantidad: 1,
    precio: '',
    costo: ''
  };
  serviciosExternosList: any[] = [];
  totalServiciosExternos: number = 0;

  // VARIABLES DE METAL AGRANEL
  metalTipo: string = 'oro'; // 'oro' o 'plata'

  metalAgranelForm: any = {
    idMetalAgranel: 0,
    tipo: 'oro',
    gramos: '',
    kilates: 0,
    valorMetal: '',
    costoMetal: ''
  };

  kilatajes_oro: number[] = [8, 10, 12, 14, 16, 18, 20, 22, 24];
  kilatajes_plata: number[] = [1000, 925, 720];
  metalAgranelList: any[] = [];
  totalMetalAgranel: number = 0;

  get kilatajes(): number[] {
    return this.metalTipo === 'plata' ? this.kilatajes_plata : this.kilatajes_oro;
  }

  // VARIABLES DE ACTIVO DEL CLIENTE
  metalClienteTipo: string = 'oro'; // 'oro' o 'plata'

  metalClienteForm: any = {
    idMetalCliente: 0,
    tipo: 'oro',
    gramos: '',
    kilates: 0,
    valorMetal: '',
    costoMetal: ''
  };

  kilatajes_oro_cliente: number[] = [8, 10, 12, 14, 16, 18, 20, 22, 24];
  kilatajes_plata_cliente: number[] = [1000, 925, 720];
  metalClienteList: any[] = [];
  totalMetalCliente: number = 0;

  get kilatajes_cliente(): number[] {
    return this.metalClienteTipo === 'plata' ? this.kilatajes_plata_cliente : this.kilatajes_oro_cliente;
  }

  //#region METAL ENTREGADO POR EL TÉCNICO (analisis/044)
  //
  // Lo que cada técnico entregó en la pieza se captura bajo su renglón de
  // mano de obra y se le descuenta de su inventario cuando el encargado
  // acepta el folio (en una rápida, al entregarse). Reemplaza a la
  // sección "Metal final": mismos renglones (taller_metal_final), sin
  // costo ni precio y sin tener que elegir al técnico.

  // Renglones de la vuelta que se está viendo.
  metalFinalList: any[] = [];

  // Saldos de metal de los técnicos del folio, por kilataje/ley.
  private _aSaldosTecnicos: any[] = [];

  // Captura en línea de cada técnico: sobrevive a las recargas de la lista.
  private _oMetalEntregadoForm: { [ idUserTecnico: number ]: any } = {};

  // Técnicos con metal capturado que ya no tienen mano de obra en el
  // folio: se siguen viendo para poder quitarles el renglón.
  aMetalEntregadoSinManoObra: any[] = [];

  // Algún técnico no tiene en su inventario lo que entregó: el encargado
  // no puede aceptar hasta que cuadre.
  bMetalEntregadoNoCubre: boolean = false;
  sMetalEntregadoNoCubre: string = '';

  // Lo capturado todavía no se descuenta: es cuando importa el saldo del
  // técnico. Con el encargado de taller, o en una rápida en Pedido.
  get bMetalEntregadoPendiente(): boolean {

    if( this.bInterno || this.bVueltaAnterior || !( Number( this.tallerForm.idTaller ) > 0 ) ){
      return false;
    }

    const idStatus = Number( this.tallerForm.idTallerStatus );

    return idStatus === 8 || ( this.bRapida && idStatus === 2 );
  }

  // Lo captura quien puede aceptar el folio como encargado; en la rápida,
  // quien la está trabajando. En cualquier otro estatus es solo lectura.
  get bMetalEntregadoEditable(): boolean {
    return this.bMetalEntregadoPendiente && !this.bIsReadOnly;
  }

  //#endregion

  //#region ADVERTENCIA DE "PONER METAL" (analisis/044)

  // Asignar ya no mueve metal ni se bloquea. Si a la sucursal no le
  // alcanza el fino para lo que el folio va a poner, se advierte mientras
  // está en Pedido y se pide confirmar al asignar. Ya asignado no se
  // avisa nada: el metal es asunto de Inventario de Metal.
  private _sAlertaMetalSucursal: string = '';

  get bAlertaMetalSucursalAplica(): boolean {
    return Number( this.tallerForm.idTaller ) > 0
        && Number( this.tallerForm.idTallerStatus ) === 2
        && !this.bRapida && !this.bInterno && !this.bVueltaAnterior;
  }

  get sAlertaMetalSucursal(): string {
    return this.bAlertaMetalSucursalAplica ? this._sAlertaMetalSucursal : '';
  }

  //#endregion

  // VARIABLES DE MANO DE OBRA
  manoObraForm: any = {
    idManoObra: 0,
    idTecnico: 0,
    tecnicoDesc: '',
    precio: ''
  };
  manoObraList: any[] = [];
  totalManoObra: number = 0;
  totalTaller: number = 0;
  // Combo de técnicos (mano de obra) con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxTecnicos = new ComboPaginado(
    ( start, limit ) => this.userServ.CCbxGetTecnicosCombo( this.manoObraForm.tecnicoDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxTecnicos(): any[] {
    return this.oCbxTecnicos.aItems;
  }
  set cbxTecnicos( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxTecnicos.fn_limpiar();
    }else{
      this.oCbxTecnicos.aItems = aValor;
    }
  }

  selectCajas: any = {
    idSucursal: 0,
    idCaja: 0,
    cajaDesc: '',
    idPrinter: 0
  }

  selectPrinter: any = {
    idSucursal: 0,
    idPrinter: 0,
    printerName: ''
  }

  tall_CreateEditHeader: boolean = false;
  tall_CreateOrder: boolean = false;
  tall_AssignOrder: boolean = false;
  tall_FinalizeOrder: boolean = false;
  tall_DeliverOrder: boolean = false;
  tall_FirmaAsignado: boolean = false;
  tall_FirmaFinalizado: boolean = false;
  tall_FirmaEntregado: boolean = false;
  tall_ViewFirmaHistorial: boolean = false;
  tall_AddRefaccion: boolean = false;
  tall_DeleteRefaccion: boolean = false;
  tall_AddServicioExterno: boolean = false;
  tall_DeleteServicioExterno: boolean = false;
  tall_ManageServiciosExternos: boolean = false;
  tall_AddMetalAgranel: boolean = false;
  tall_DeleteMetalAgranel: boolean = false;
  tall_AddMetalCliente: boolean = false;
  tall_DeleteMetalCliente: boolean = false;
  tall_ViewMetalClienteImages: boolean = false;
  tall_AddManoObra: boolean = false;
  tall_DeleteManoObra: boolean = false;
  tall_EditManoObraPrecio: boolean = false;
  tall_ViewHeaderImages: boolean = false;
  tall_MakePayment: boolean = false;
  tall_verCostos: boolean = false;
  tall_DevolutionClient: boolean = false;

  // Encargado de taller y bloqueo (analisis/029)
  tall_PasarAEncargado: boolean = false;
  tall_AceptarComoEncargado: boolean = false;
  // Trabajo interno (analisis/052).
  tall_CrearInterno: boolean = false;
  tall_FirmarComoEncargadoSucursal: boolean = false;
  tall_DesbloquearTaller: boolean = false;

  // Corregir cliente, vendedor o fecha de ingreso de un folio que ya no
  // es cotización (analisis/029 punto 7). Es acción especial: se pide al
  // momento, no basta con tenerla asignada al puesto.
  tall_EditEncabezadoBloqueado: boolean = false;

  bShowActionAuthorization: boolean = false;

  //#region ENCARGADO DE TALLER (analisis/029)

  // Catálogo de estatus: el nombre que se muestra sale de aquí y no de
  // una lista escrita a mano, porque el catálogo ya creció una vez
  // (estatus 8) y volvería a quedar desfasado.
  aTallerStatusCat: any[] = [];

  // Encargados de la sucursal DEL FOLIO (no la del usuario conectado).
  aEncargados: any[] = [];
  bSinEncargado: boolean = false;
  bSoyEncargado: boolean = false;

  // Quién hace de encargado del folio: el de taller, o en un trabajo
  // interno el de sucursal (analisis/052). Lo dice el servidor.
  sEncargado: string = 'encargado de taller';
  sAccionEncargado: string = 'tall_AceptarComoEncargado';

  // ¿Puede aceptar, rechazar o editar en lugar del encargado con la
  // autorización especial que corresponde a este folio?
  get bPuedeAutorizarEncargado(): boolean {
    return this.bTrabajoInterno ? this.tall_FirmarComoEncargadoSucursal : this.tall_AceptarComoEncargado;
  }

  // Autorización especial vigente en esta apertura del modal: quien la
  // presentó puede editar y aceptar en lugar del encargado. Se manda al
  // servidor en cada escritura porque el candado vive allá.
  idUserAutorizaEncargado: number = 0;

  // Estatus a los que se puede regresar un folio bloqueado. Nunca a
  // Cotización: el folio real ya está generado.
  readonly aEstatusRegreso: any[] = [
    { idTallerStatus: 2, nombre: 'Pedido de taller' },
    { idTallerStatus: 3, nombre: 'Asignado' },
    { idTallerStatus: 8, nombre: 'Encargado de taller' }
  ];

  /**
   * Autorización especial que acompaña a las escrituras del folio
   * mientras está con el encargado. Vacío cuando no hace falta, para no
   * mandar un campo de más en los folios normales.
   */
  get oAuthEncargado(): any {
    return this.idUserAutorizaEncargado > 0 && this.bEnEncargado
      ? { auth_idUser: this.idUserAutorizaEncargado }
      : {};
  }

  // El folio está esperando la revisión del encargado de taller.
  get bEnEncargado(): boolean {
    return Number( this.tallerForm.idTallerStatus ) === 8;
  }

  // Bloqueado = de Finalizado/Mostrador en adelante. Se deduce del
  // estatus para no tener dos fuentes de verdad que se contradigan.
  get bBloqueado(): boolean {
    const idStatus = Number( this.tallerForm.idTallerStatus );
    return idStatus === 4 || idStatus === 5 || idStatus === 6 || idStatus === 7;
  }

  // Quien abre el folio puede aceptarlo o rechazarlo sin pedir nada más.
  get bPuedeComoEncargado(): boolean {
    return this.bSoyEncargado || this.idUserAutorizaEncargado > 0;
  }

  /** Nombre del estatus actual, tomado del catálogo. */
  get sStatusNombre(): string {
    const idStatus = Number( this.tallerForm.idTallerStatus );

    // Un folio entregado se distingue por su saldo (analisis/032): la
    // misma etiqueta que muestra la lista, para que no digan cosas
    // distintas del mismo folio.
    if( idStatus === 5 ){
      return this.bEnCredito ? 'En crédito' : 'Entregado / Pagado';
    }

    // Un trabajo interno termina en mostrador (analisis/052).
    if( this.bInternoTerminado ){
      return this.sStatusCatNombre + ' · Terminado';
    }

    return this.sStatusCatNombre;
  }

  // El nombre tal cual del catálogo, sin la etiqueta de saldo: es lo que
  // lee la banda de bloqueo ("El folio está en Entregado"), donde la
  // etiqueta derivada no encaja en la frase.
  get sStatusCatNombre(): string {
    const idStatus = Number( this.tallerForm.idTallerStatus );
    const oStatus = this.aTallerStatusCat.find( s => Number( s.idTallerStatus ) === idStatus );
    return oStatus ? oStatus.nombre : 'Status ' + idStatus;
  }

  // Entregado y debiendo. Tolerancia de un centavo, igual que la comisión
  // del vendedor (analisis/028).
  get bEnCredito(): boolean {
    return Number( this.tallerForm.idTallerStatus ) === 5
        && Math.round( ( parseFloat( this.tallerForm.pendingAmount ) || 0 ) * 100 ) / 100 >= 0.01;
  }

  //#endregion

  //#region ENCABEZADO CONGELADO (analisis/029 punto 7)

  // Autorización especial vigente para corregir cliente, vendedor o fecha
  // de ingreso. Dura lo que dure esta apertura del modal, igual que la
  // del encargado: el servidor la vuelve a validar en cada guardado.
  idUserAutorizaEncabezado: number = 0;

  /**
   * En cuanto el folio deja de ser Cotización, cliente, vendedor y fecha
   * de ingreso identifican el folio y el compromiso con el cliente: se
   * congelan. La descripción y la fecha prometida siguen libres.
   */
  get bEncabezadoCongelado(): boolean {
    return Number( this.tallerForm.idTaller ) > 0
        && Number( this.tallerForm.idTallerStatus ) !== 1;
  }

  /**
   * Los tres campos congelados solo se abren con la autorización
   * especial, y nunca por encima del bloqueo general (folio bloqueado,
   * cancelado o con firma pendiente): ahí no se edita nada.
   */
  get bEncabezadoEditable(): boolean {

    if( this.bIsReadOnly ){
      return false;
    }

    return !this.bEncabezadoCongelado || this.idUserAutorizaEncabezado > 0;
  }

  /**
   * Hay que mostrar el candado y la razón: el folio está congelado, no
   * hay autorización vigente y el bloqueo general no está mandando (si
   * mandara, ya hay banda propia y el candado sobra).
   */
  get bMostrarCandadoEncabezado(): boolean {
    return this.bEncabezadoCongelado
        && this.idUserAutorizaEncabezado === 0
        && !this.bIsReadOnly;
  }

  //#endregion

  // Colapsable: el form de "técnico + precio + AGREGAR" arranca oculto para
  // ahorrar espacio. Click en "+ Agregar mano de obra" lo expande; al guardar
  // o cancelar se vuelve a colapsar.
  bShowManoObraForm: boolean = false;

  // Colapsable: el form de refacción arranca oculto. Mismo patrón que
  // Mano de Obra: el header se muestra siempre, el body solo cuando hay
  // registros o el form está abierto.
  bShowRefaccionForm: boolean = false;

  // Colapsable: el form de servicios externos sigue el mismo patrón que
  // refacciones y mano de obra.
  bShowServicioExternoForm: boolean = false;

  // Colapsable: el form de metal a granel y activo del cliente.
  bShowMetalAgranelForm: boolean = false;
  bShowMetalClienteForm: boolean = false;

  // Bandera que indica si este taller es una "rápida": una versión simplificada
  // del taller sin F. Prometida, sin refacciones "Por Definir" y sin Servicios Externos.
  // Se recibe desde el llamador del modal (taller-list) vía ODataP.bRapida.
  bRapida: boolean = false;

  // Borrador interno (analisis/041): al abrir para crear ya existe un
  // taller en el servidor, así que las secciones se capturan desde el
  // inicio. Su folio NUNCA se pinta: el título dice "Nuevo taller" /
  // "Nueva rápida" hasta que se crea la cotización, el pedido o la rápida.
  bInterno: boolean = false;

  // TRABAJO INTERNO (analisis/052): un trabajo para la propia joyería.
  // Cliente fijo (Violeta interno), sin vendedor ni fecha prometida, sin
  // cobro; todo es costo (el precio de refacciones, metal y servicios es
  // su costo) y solo genera el destajo del técnico. Termina en mostrador.
  // No confundir con `bInterno`, que es el borrador invisible del 041.
  bTrabajoInterno: boolean = false;

  // Ya en mostrador: ahí termina, nunca se entrega.
  get bInternoTerminado(): boolean {
    return this.bTrabajoInterno && Number( this.tallerForm.idTallerStatus ) === 4;
  }

  // El modal se cerró antes de que el servidor terminara de crear el
  // borrador: en cuanto llegue, se descarta.
  private _bModalCerrado: boolean = false;

  // Evita abrir dos veces la confirmación de cierre (botón + Esc).
  private _bConfirmandoCierre: boolean = false;

  // Lo que va donde iba el folio: el folio real, o "Nuevo taller" /
  // "Nueva rápida" mientras es borrador (o mientras se crea).
  get sTituloEncabezado(): string {

    if (Number( this.tallerForm.idTaller ) > 0 && !this.bInterno) {
      return this.tallerForm.idSale;
    }

    if (this.bInterno || !( this.ODataP && this.ODataP.idTaller > 0 )) {
      return this.bTrabajoInterno ? 'Nuevo trabajo interno' : ( this.bRapida ? 'Nueva rápida' : 'Nuevo taller' );
    }

    return this.title;
  }

  get bIsReadOnly(): boolean {

    // Un taller cancelado (analisis/022) es solo consulta, sin excepción
    // de permisos.
    if( this.bCancelado ){
      return true;
    }

    // Una vuelta anterior de una garantía reabierta (analisis/034): ya se
    // entregó, solo se consulta.
    if( this.bVueltaAnterior ){
      return true;
    }

    // Bloqueo del analisis/029: de Finalizado/Mostrador en adelante el
    // folio se congela SIEMPRE. Ya no existe el permiso que lo abría
    // (tall_EditAfterEntregado se retiró); para tocarlo hay que
    // regresarlo de estatus con autorización especial.
    if( this.bBloqueado ){
      return true;
    }

    // Mientras el folio está con el encargado solo él lo edita — o quien
    // haya presentado la autorización especial en esta misma apertura.
    if( this.bEnEncargado ){
      return !this.bPuedeComoEncargado;
    }

    // Lo de siempre: con la firma del estatus pendiente no se captura.
    return this.oFirmaStatus?.firma === 0;
  }

  get bCancelado(): boolean {
    return Number( this.tallerForm.idTallerStatus ) === 7;
  }

  //#region VUELTAS DE UNA GARANTÍA (analisis/034)

  // Se está viendo una vuelta ya cerrada: todo en consulta y sin
  // acciones. La actual es la única que se trabaja.
  get bVueltaAnterior(): boolean {
    return Number( this.tallerForm.bVueltaAnterior ) === 1;
  }

  // "Reabrir garantía" solo en una garantía entregada, viendo su vuelta
  // actual. Se muestra aunque el usuario no tenga el permiso: es
  // especial y la autorización se pide al momento. El servidor lo vuelve
  // a validar.
  get bPuedeReabrirGarantia(): boolean {
    return Number( this.tallerForm.idTaller ) > 0
        && this.bEsGarantia
        && !this.bVueltaAnterior
        && Number( this.tallerForm.idTallerStatus ) === 5;
  }

  fn_verVuelta( iVuelta: number ): void {
    if( Number( iVuelta ) === Number( this.tallerForm.iVuelta ) ){
      return;
    }
    this.fn_getTallerData( this.tallerForm.idTaller, iVuelta );
  }

  //#endregion

  // Días que lleva vencida la fecha prometida de entrega. Mismo criterio
  // que el listado (getTallerPaginado): solo Cotización, Pedido y Asignado;
  // sin fecha prometida (rápidas) nunca vence.
  get iDiasVencido(): number {
    const iDias = this._iDiasDesdePrometida;
    return iDias !== null && iDias > 0 ? iDias : 0;
  }

  // La fecha prometida es hoy: todavía a tiempo, pero hay que entregar.
  get bVenceHoy(): boolean {
    return this._iDiasDesdePrometida === 0;
  }

  // Días de hoy menos la fecha prometida (negativo = aún falta, 0 = hoy).
  // null cuando el folio no aplica (no guardado, otro estatus, sin fecha).
  private get _iDiasDesdePrometida(): number | null {

    const idStatus = Number( this.tallerForm.idTallerStatus );
    const fecha = this.tallerForm.fechaPrometidaEntrega;

    if( !( Number( this.tallerForm.idTaller ) > 0 ) || idStatus < 1 || idStatus > 3 || !fecha ){
      return null;
    }

    let oPrometida: Date;
    if( fecha instanceof Date ){
      oPrometida = new Date( fecha.getFullYear(), fecha.getMonth(), fecha.getDate() );
    }else{
      const [ y, m, d ] = String( fecha ).substring( 0, 10 ).split('-').map( Number );
      if( !y || !m || !d ){
        return null;
      }
      oPrometida = new Date( y, m - 1, d );
    }

    const oHoy = new Date();
    const oHoySinHora = new Date( oHoy.getFullYear(), oHoy.getMonth(), oHoy.getDate() );
    return Math.round( ( oHoySinHora.getTime() - oPrometida.getTime() ) / 86400000 );
  }

  //#endregion

  constructor(
    private dialogRef: MatDialogRef<TallerComponent>
    , @Inject(MAT_DIALOG_DATA) public ODataP: any

    , private _adapter: DateAdapter<any>
    , @Inject(MAT_DATE_LOCALE) private _locale: string

    , private authServ: AuthService
    , private salesServ: SalesService
    , private fxrateServ: FxrateService
    , private servicesGServ: ServicesGService
    , private userServ: UsersService
    , private customersServ: CustomersService
    , private productsServ: ProductsService
    , private dialog: MatDialog
    , private printTicketServ: PrintTicketService

  ) { }

  async ngOnInit() {

    this.authServ.checkSession();
    this.idUserLogON = await this.authServ.getIdUserSession();

    this._locale = 'mx';
    this._adapter.setLocale(this._locale);

    var oActions = await this.authServ.fn_getActionsSesion( this.idUserLogON ); // de la sesión (analisis/047)
    this.tall_CreateEditHeader       = oActions.some((action: any) => action.name === 'tall_CreateEditHeader');
    this.tall_CreateOrder            = oActions.some((action: any) => action.name === 'tall_CreateOrder');
    this.tall_AssignOrder            = oActions.some((action: any) => action.name === 'tall_AssignOrder');
    this.tall_FinalizeOrder          = oActions.some((action: any) => action.name === 'tall_FinalizeOrder');
    this.tall_DeliverOrder           = oActions.some((action: any) => action.name === 'tall_DeliverOrder');
    this.tall_FirmaAsignado          = oActions.some((action: any) => action.name === 'tall_FirmaAsignado');
    this.tall_FirmaFinalizado        = oActions.some((action: any) => action.name === 'tall_FirmaFinalizado');
    this.tall_FirmaEntregado         = oActions.some((action: any) => action.name === 'tall_FirmaEntregado');
    this.tall_ViewFirmaHistorial     = oActions.some((action: any) => action.name === 'tall_ViewFirmaHistorial');
    this.tall_AddRefaccion           = oActions.some((action: any) => action.name === 'tall_AddRefaccion');
    this.tall_DeleteRefaccion        = oActions.some((action: any) => action.name === 'tall_DeleteRefaccion');
    this.tall_AddServicioExterno     = oActions.some((action: any) => action.name === 'tall_AddServicioExterno');
    this.tall_DeleteServicioExterno  = oActions.some((action: any) => action.name === 'tall_DeleteServicioExterno');
    this.tall_ManageServiciosExternos= oActions.some((action: any) => action.name === 'tall_ManageServiciosExternos');
    this.tall_AddMetalAgranel        = oActions.some((action: any) => action.name === 'tall_AddMetalAgranel');
    this.tall_DeleteMetalAgranel     = oActions.some((action: any) => action.name === 'tall_DeleteMetalAgranel');
    this.tall_AddMetalCliente        = oActions.some((action: any) => action.name === 'tall_AddMetalCliente');
    this.tall_DeleteMetalCliente     = oActions.some((action: any) => action.name === 'tall_DeleteMetalCliente');
    this.tall_ViewMetalClienteImages = oActions.some((action: any) => action.name === 'tall_ViewMetalClienteImages');
    this.tall_AddManoObra            = oActions.some((action: any) => action.name === 'tall_AddManoObra');
    this.tall_DeleteManoObra         = oActions.some((action: any) => action.name === 'tall_DeleteManoObra');
    this.tall_EditManoObraPrecio     = oActions.some((action: any) => action.name === 'tall_EditManoObraPrecio');
    this.tall_ViewHeaderImages       = oActions.some((action: any) => action.name === 'tall_ViewHeaderImages');
    this.tall_MakePayment            = oActions.some((action: any) => action.name === 'tall_MakePayment');
    this.tall_verCostos              = oActions.some((action: any) => action.name === 'tall_verCostos');
    this.tall_DevolutionClient       = oActions.some((action: any) => action.name === 'tall_DevolutionClient');
    this.tall_PasarAEncargado        = oActions.some((action: any) => action.name === 'tall_PasarAEncargado');
    this.tall_AceptarComoEncargado   = oActions.some((action: any) => action.name === 'tall_AceptarComoEncargado');
    this.tall_CrearInterno           = oActions.some((action: any) => action.name === 'tall_CrearInterno');
    this.tall_FirmarComoEncargadoSucursal = oActions.some((action: any) => action.name === 'tall_FirmarComoEncargadoSucursal');
    this.tall_DesbloquearTaller      = oActions.some((action: any) => action.name === 'tall_DesbloquearTaller');    this.tall_EditEncabezadoBloqueado= oActions.some((action: any) => action.name === 'tall_EditEncabezadoBloqueado');

    this.fn_loadProductos();
    this.fn_getTallerStatusCat();

    this.timeCBXskeyup
      .pipe( debounceTime(500) )
      .subscribe( ( cbxKeyUp: any ) => {

        if( cbxKeyUp.iOption == 1 ){
          this.cbxCustomers_Search();
        }else if( cbxKeyUp.iOption == 2 ){
          this.cbxSellers_Search();
        }

      });

    this.timeCBXskeyup
    .pipe(
      debounceTime(500)
    )
    .subscribe( value => {
      if(value.sOption == 'cbxProduct'){
        this.cbxProducts_Search();
      }else if(value.sOption == 'cbxCustomerCBX'){
        this.cbxCustomers_Search();
      }else if(value.sOption == 'cbxSellerCBX'){
        this.cbxSellers_Search();
      }else if(value.sOption == 'cbxServiciosExternos'){
        this.cbxServiciosExternos_Search();
      }else if(value.sOption == 'cbxTecnicos'){
        this.cbxTecnicos_Search();
      }

    })

    // Un trabajo interno nunca es rápida (analisis/052).
    this.bTrabajoInterno = !!(this.ODataP && this.ODataP.bTrabajoInterno);
    this.bRapida = !this.bTrabajoInterno && !!(this.ODataP && this.ODataP.bRapida);

    // Un solo camino de cierre para el botón, Esc y el clic fuera
    // (analisis/041): el borrador puede pedir confirmación antes.
    this.dialogRef.disableClose = true;
    this.dialogRef.keydownEvents().subscribe( ( event: KeyboardEvent ) => {
      if( event.key === 'Escape' ){
        this.fn_cerrarModal();
      }
    });
    this.dialogRef.backdropClick().subscribe( () => this.fn_cerrarModal() );

    if (this.ODataP && this.ODataP.idTaller > 0) {
      this.fn_getTallerData(this.ODataP.idTaller);
    } else {
      // Taller nuevo: se crea el borrador para que todas las secciones se
      // capturen desde el inicio, sin gastar ningún folio (analisis/041).
      this.fn_crearInterno();

      // Si es un taller nuevo, abrir el chip del vendedor y enfocar su input.
      // (No se puede enfocar directamente el nativeElement del input porque
      //  está dentro de un <ng-template> que aún no se ha renderizado.)
      // Un trabajo interno no lleva vendedor: solo descripción.
      if (!this.bTrabajoInterno) {
        this.fn_focusHeaderField('seller');
      }
    }

    this.selectCajas = this.ODataP.selectCajas;
    this.selectPrinter = this.ODataP.selectPrinter;

  }

  // Reimprimir abre el modal de selección (analisis/030): desde ahí se
  // elige cliente, taller y/o cada técnico. Antes imprimía directo un solo
  // papel sin decir para quién era. No cambia nada del folio, así que
  // funciona bloqueado, entregado o cancelado.
  //
  // La RÁPIDA usa el mismo selector: al generarla salen el ticket de la
  // joyería y el de cada técnico, así que ya hay qué elegir.
  fn_printTicketTaller() {

    if (this.selectPrinter.idPrinter <= 0) {
      this.servicesGServ.showSnakbar('No hay impresora seleccionada');
      return;
    }

    // En cotización no hay nada que elegir: solo existe el del cliente.
    if (Number( this.tallerForm.idTallerStatus ) === 1) {
      this.fn_printTicketCotizacion();
      return;
    }

    const oParams: any = {
      idTaller: this.tallerForm.idTaller,
      idSale: this.tallerForm.idSale,
      selectPrinter: this.selectPrinter,
      manoObraList: this.manoObraList,
      // Trabajo interno (analisis/052): sin ticket de cliente.
      bSinCliente: this.bTrabajoInterno
    };
    this.servicesGServ.showModalWithParams( TallerReimprimirComponent, oParams, '520px');

  }

  /**
   * Qué secciones se ven en un folio que ya no se captura (entregado,
   * en mostrador, en devolución o cancelado): SOLO las que llevaron
   * algo. Si el folio no tuvo metal, la sección de metal estorba — no
   * hay nada que leer ahí y tampoco se puede agregar.
   *
   * Mientras el folio sí se captura se muestran todas, aunque estén
   * vacías: son justamente las que hay que poder llenar.
   */
  fn_mostrarSeccion( aLista: any[] ): boolean {

    if( !this.bIsReadOnly ){
      return true;
    }

    return ( aLista || [] ).length > 0;
  }

  // Técnicos DISTINTOS del folio: un técnico con varios renglones de mano
  // de obra sigue siendo UN ticket, por eso se deduplica por idUserTecnico.
  fn_tecnicosDelFolio(): any[] {
    const aTecnicos: any[] = [];
    for (const mo of (this.manoObraList || [])) {
      const idTecnico = Number(mo.idUserTecnico) || 0;
      if (idTecnico <= 0) { continue; }
      if (!aTecnicos.some(t => t.idUserTecnico === idTecnico)) {
        aTecnicos.push({ idUserTecnico: idTecnico, tecnicoDesc: mo.tecnicoDesc || '' });
      }
    }
    return aTecnicos;
  }

  // Imprime el ticket de cada técnico del folio. Se usa al asignar y
  // también al crear el pedido cuando el folio ya trae técnicos.
  // Regresa false si no hay impresora (no salió ningún papel).
  private fn_printTicketsTecnicos(): boolean {
    if (!( this.selectPrinter?.idPrinter > 0 )) { return false; }
    for (const tecnico of this.fn_tecnicosDelFolio()) {
      this.printTicketServ.printTicketTaller('TallerHeader', this.tallerForm.idTaller, this.selectPrinter.idPrinter, 1, false, false, 'TECNICO', tecnico.tecnicoDesc);
    }
    return true;
  }

  // Al nacer el pedido salen el del cliente y el del sobre del taller.
  // El del técnico NO: ese sale al ASIGNAR, que es cuando el técnico
  // recibe la pieza. Antes salía en los dos momentos y el técnico
  // terminaba con el mismo papel duplicado.
  private fn_printTicketsPedido() {
    if (this.selectPrinter.idPrinter <= 0) { return; }
    this.printTicketServ.printTicketTaller('TallerHeader', this.tallerForm.idTaller, this.selectPrinter.idPrinter, 1, false, false, 'CLIENTE');
    this.printTicketServ.printTicketTaller('TallerHeader', this.tallerForm.idTaller, this.selectPrinter.idPrinter, 1, false, false, 'TALLER');
  }

  // Una COTIZACIÓN solo tiene un papel: el del cliente, con sus totales
  // (es lo que se le está cotizando). No hay sobre ni técnico todavía.
  // Regresa false si no hay impresora.
  private fn_printTicketCotizacion(): boolean {
    if (!( this.selectPrinter?.idPrinter > 0 )) { return false; }
    this.printTicketServ.printTicketTaller('TallerHeader', this.tallerForm.idTaller, this.selectPrinter.idPrinter, 1, true, false, 'CLIENTE');
    return true;
  }

  // Al generar la RÁPIDA salen el ticket de la joyería (el del sobre) y
  // el de cada técnico con mano de obra. El del cliente no: la rápida se
  // marca entregada cuando caja cobra todo su saldo. Regresa false si no
  // hay impresora.
  private fn_printTicketsRapida(): boolean {
    if (!( this.selectPrinter?.idPrinter > 0 )) { return false; }
    this.printTicketServ.printTicketTaller('TallerHeader', this.tallerForm.idTaller, this.selectPrinter.idPrinter, 1, false, false, 'TALLER');
    this.fn_printTicketsTecnicos();
    return true;
  }

  fn_ShowPayments(){
      if(this.selectCajas.idCaja > 0){

        let OParams: any = {
          idCaja: this.ODataP.selectCajas.idCaja,
          idCustomer: this.tallerForm.idCustomer,
          idSale: this.tallerForm.idSale,
          idTaller: this.tallerForm.idTaller,
          relationType: 'V',
          idSeller_idUser: this.tallerForm.idSeller_idUser,
          idSaleType: 1, //this.dataStone.idSaleType,
          saleTypeDesc: this.tallerForm.saleTypeDesc,
          total: this.totalTaller,
          pendingAmount: this.tallerForm.pendingAmount,//this.tallerForm.pendingAmount,

          selectCajas: this.ODataP.selectCajas
        }

          this.servicesGServ.showModalWithParams( PaymentsComponent, OParams, '1500px')
          .afterClosed().subscribe({
            next: ( resp ) =>{
              this.fn_getTallerData( this.tallerForm.idTaller );
            }
        });

      }
    }

  //#region CONEXIONES AL BACK

  // El catálogo de estatus se lee una vez al abrir el modal: de ahí sale
  // el nombre que se muestra en la banda de firma.
  fn_getTallerStatusCat() {
    this.salesServ.CTallerGetStatusCat()
      .subscribe({
        next: (resp: ResponseGet) => {
          this.aTallerStatusCat = resp.status === 0 ? resp.data : [];
        },
        error: () => {}
      });
  }

  fn_loadProductos() {
    // TODO: Cargar productos del back
    // Por ahora, agregamos datos de ejemplo
    this.productosList = [
      { idProduct: 1, name: 'Producto 1', price: 100, cost: 50 },
      { idProduct: 2, name: 'Producto 2', price: 200, cost: 100 },
      { idProduct: 3, name: 'Producto 3', price: 150, cost: 75 }
    ];
  }

  getTallerRefaccciones(idTaller: number) {

    // Recarga de una sección: no oscurece la pantalla (analisis/047). La
    // escritura que la dispara ya mostró y apaga su propia pantalla de carga.
    var oParams: any = {
      idTaller: idTaller
    }
    this.salesServ.getTallerRefaccciones( oParams )
    .subscribe({
      next: (resp: ResponseGet) => {
        if (resp.status === 0) {
          this.refaccionesList = resp.data.refaccionesDetail;
          this.fn_calcularTotalRefacciones();
        }
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar(ex.error.message || 'Error al cargar los datos');
      }
    })

  }

  getTallerServiciosExternos(idTaller: number) {

    // Recarga de una sección: no oscurece la pantalla (analisis/047). La
    // escritura que la dispara ya mostró y apaga su propia pantalla de carga.
    var oParams: any = {
      idTaller: idTaller
    }
    this.salesServ.getTallerServiciosExternos( oParams )
    .subscribe({
      next: (resp: ResponseGet) => {
        if (resp.status === 0) {
          this.serviciosExternosList = resp.data.serviciosExternosDetail;
          this.fn_calcularTotalServiciosExternos();
        }
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar(ex.error.message || 'Error al cargar los datos');
      }
    })

  }

  getTallerMetalesAgranel(idTaller: number) {

    // Recarga de una sección: no oscurece la pantalla (analisis/047). La
    // escritura que la dispara ya mostró y apaga su propia pantalla de carga.
    var oParams: any = {
      idTaller: idTaller
    }
    this.salesServ.getTallerMetalesAgranel( oParams )
    .subscribe({
      next: (resp: ResponseGet) => {
        if (resp.status === 0) {
          this.metalAgranelList = resp.data.metalesAgranelDetail;
          this.fn_calcularTotalMetalAgranel();
          this.fn_loadAlertaMetalSucursal();
        }
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar(ex.error.message || 'Error al cargar los datos');
      }
    })

  }

  getTallerMetalesCliente(idTaller: number) {

    // Recarga de una sección: no oscurece la pantalla (analisis/047). La
    // escritura que la dispara ya mostró y apaga su propia pantalla de carga.
    var oParams: any = {
      idTaller: idTaller
    }
    this.salesServ.getTallerMetalesCliente( oParams )
    .subscribe({
      next: (resp: ResponseGet) => {
        if (resp.status === 0) {
          this.metalClienteList = resp.data.metalesClienteDetail;
          this.fn_calcularTotalMetalCliente();
          // El metal del cliente entra a la sucursal: su fino cambió.
          this.fn_loadAlertaMetalSucursal();
        }
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar(ex.error.message || 'Error al cargar los datos');
      }
    })

  }

  // iVuelta: vuelta que se quiere ver de una garantía reabierta
  // (analisis/034). Sin ella, la actual: es la que se trabaja.
  fn_getTallerData(idTaller: number, iVuelta: number = 0) {

    this.bShowSpinner = true;
    var oParams: any = {
      idTaller: idTaller,
      iVuelta: iVuelta
    }
    this.salesServ.CGetTallerByID( oParams )
    .subscribe({
      next: (resp: ResponseGet) => {
        this.bShowSpinner = false;
        if (resp.status === 0) {
          const data = resp.data.oTaller;

          // La bandera de rápida se persiste en BD: al consultar un taller existente
          // prevalece lo guardado, no lo que traía el modal al abrirse.
          this.bRapida = !!(data.bRapida && data.bRapida != 0);
          this.bInterno = !!(data.bInterno && data.bInterno != 0);
          this.bTrabajoInterno = !!(data.bTrabajoInterno && data.bTrabajoInterno != 0);

          this.tallerForm = {
            idTaller: data.idTaller || 0,
            idSale: data.idSale,
            descripcion: data.descripcion || '',
            fechaIngreso: data.fechaIngreso + 'T10:27:51.000Z' || '',
            fechaPrometidaEntrega: data.fechaPrometida ? data.fechaPrometida + 'T10:27:51.000Z' : '',
            fechaEntrega: data.fechaEntrega || '',
            idCustomer: data.idCustomer || 0,
            customerDesc: data.customerDesc || '',
            idSeller_idUser: data.idSeller_idUser || 0,
            sellerDesc: data.sellerDesc || '',
            idTallerStatus: data.idTallerStatus || 0,
            // Vacío si es 0: el 0 va en el placeholder, para no tener que
            // borrarlo antes de teclear (llega de la BD como "0.00").
            manoObraPrecio: Number( data.manoObraPrecio ) > 0 ? Number( data.manoObraPrecio ) : '',
            bEsGarantia: data.bEsGarantia || 0,
            idTallerOrigen: data.idTallerOrigen || '',
            idTallerOrigenID: data.idTallerOrigenID || 0,
            origenClienteDesc: data.origenClienteDesc || '',
            origenFechaEntrega: data.origenFechaEntrega || '',
            pagado: data.pagado || 0,
            pendingAmount: data.pendingAmount || 0,
            saleTotal: data.saleTotal || 0,
            cancelDateDesc: data.cancelDateDesc || '',
            motivoCancelacion: data.motivoCancelacion || '',
            cancelUserDesc: data.cancelUserDesc || '',
            // Utilidad guardada del folio (analisis/023).
            utilidad: data.utilidad || 0,
            utilidadCobrada: data.utilidadCobrada || 0,
            // Vuelta que se ve (analisis/034). En una vuelta cerrada el
            // encabezado y el dinero son los suyos, y además se sabe
            // cómo se cerró.
            iVuelta: data.iVuelta || 1,
            iVueltaActual: data.iVueltaActual || 1,
            bVueltaAnterior: data.bVueltaAnterior || 0,
            saldoAnterior: data.saldoAnterior || 0,
            fechaReaperturaDesc: data.fechaReaperturaDesc || '',
            motivoReapertura: data.motivoReapertura || '',
            autorizaReaperturaDesc: data.autorizaReaperturaDesc || '',
            entregaDesc: data.entregaDesc || ''
          };

          this.aVueltas = resp.data.aVueltas || [];

          this.refaccionesList = resp.data.refaccionesDetail || [];
          this.serviciosExternosList = resp.data.serviciosExternos || [];
          this.metalAgranelList = resp.data.metalesAgranel || [];
          this.metalClienteList = resp.data.metalesCliente || [];
          this.metalFinalList = resp.data.metalesFinal || [];
          this.manoObraList = resp.data.oManoObra || [];
          this.oFirmaStatus = resp.data.oFirmaStatus || null;
          this.oPagos = resp.data.oPagos || [];
          this.aGarantias = resp.data.oGarantias || [];

          // El precio de la garantía es el que ya tenga guardado el
          // folio. Se lee ANTES de recalcular totales porque
          // fn_calcularTotalTaller lo usa como total cuando es garantía.
          // Solo se precarga si el folio ya trae un precio guardado; si
          // sigue en 0 el campo se queda vacío mostrando el placeholder.
          this.precioGarantia = ( this.bEsGarantia && Number( data.saleTotal ) > 0 )
              ? Number( data.saleTotal )
              : '';

          this.fn_calcularTotalRefacciones();
          this.fn_calcularTotalServiciosExternos();
          this.fn_calcularTotalMetalAgranel();
          this.fn_calcularTotalMetalCliente();
          this.fn_calcularTotalManoObra();
          this.fn_calcularTotalTaller();
          this.fn_loadTallerHeaderImagesCount(idTaller);
          this.fn_loadAlertaMetalSucursal();
          this.fn_loadMetalEntregado();

          // Con el folio en manos del encargado hay que saber, antes de
          // pintar nada, si quien lo abrió es encargado de ESA sucursal:
          // de eso dependen los botones y el candado de captura.
          if( this.bEnEncargado ){
            this.fn_getEncargadosByTaller();
          }
        }
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar(ex.error.message || 'Error al cargar los datos');
        this.bShowSpinner = false;
      }
    })

  }

  fn_saveTaller() {

    if (this.tallerForm.descripcion.trim().length == 0 || this.tallerForm.idSeller_idUser == 0 || this.tallerForm.idCustomer == 0) {
      this.servicesGServ.showSnakbar('Debe completar los campos requeridos: Vendedor, Cliente y Descripción');
      return;
    }

    const oParams: any = {
      // Autorización especial vigente: el servidor la exige para
      // escribir mientras el folio está con el encargado (analisis/029).
      ...this.oAuthEncargado,
      idTaller: this.tallerForm.idTaller,
      idSale: this.tallerForm.idSale || '',
      idSeller_idUser: this.tallerForm.idSeller_idUser,
      idCustomer: this.tallerForm.idCustomer,
      descripcion: this.tallerForm.descripcion,
      fechaIngreso: this.fn_fechaAISO( this.tallerForm.fechaIngreso ),
      fechaPrometidaEntrega: this.tallerForm.fechaPrometidaEntrega,
      bRapida: this.bRapida ? 1 : 0,
      idUser: this.idUserLogON
    };

    // El precio de una garantía se captura a mano, así que viaja con el
    // guardado del encabezado — el mismo botón "Actualizar". Solo se
    // manda cuando el folio ES garantía: en un taller normal el Back
    // calcula el total desde sus renglones y no debe recibirlo.
    // Vacío se manda como 0, que es un valor válido.
    if( this.bEsGarantia ){
      oParams.precioTotal = this.precioGarantia === '' || this.precioGarantia === null
        ? 0
        : Number( this.precioGarantia );
    }

    // Autorización del candado del encabezado (punto 7). Pisa a la del
    // encargado porque es la que el servidor revisa para estos tres
    // campos; si el folio está además con el encargado, quien autoriza
    // el encabezado es el que queda registrado en la escritura.
    if( this.idUserAutorizaEncabezado > 0 ){
      oParams.auth_idUser = this.idUserAutorizaEncabezado;
    }

    this.bShowSpinner = true;
    this.salesServ.CSaveTallerHeader(oParams)
    .subscribe({
      next: (resp: ResponseGet) => {

        // El rechazo del encabezado congelado (punto 7) ya trae el texto
        // que hay que leer — qué campo se intentó cambiar y que hace
        // falta autorización — así que se muestra tal cual.
        if (resp.status !== 0) {
          this.servicesGServ.showSnakbar(resp.message);
          this.bShowSpinner = false;
          return;
        }

        this.servicesGServ.showAlertIA(resp);
        if (resp.status === 0) {
          // Un taller ya no nace aquí: nace como borrador y se vuelve
          // real con fn_convertirInterno (analisis/041).
          this.tallerForm.idTaller = resp.data.idTaller;
          this.tallerForm.idSale = resp.data.idSale;

          this.fn_getTallerData(this.tallerForm.idTaller);
        }
        this.bShowSpinner = false;
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar(ex.error.message || 'Error al guardar');
        this.bShowSpinner = false;
      }
    })

  }


  //#endregion

  //#region MÉTODOS DE REFACCIONES

  fn_changeRefaccionTipo(tipo: string) {
    this.refaccionTipo = tipo;
    this.refaccionForm.tipo = tipo;
    this.refaccionTabIndex = tipo === 'producto' ? 0 : 1;
    this.fn_resetRefaccionForm();

    // Focus on product combo when selecting "Producto"
    if (tipo === 'producto') {
      this.fn_focusProductCombo();
    }
  }

  /**
   * Cambio de tab (mat-tab-group) → refleja el cambio en refaccionTipo
   * usando el método legacy para mantener la lógica centralizada
   * (reset del form + focus en input).
   */
  fn_onRefaccionTabChange(index: number): void {
    const tipo = index === 0 ? 'producto' : 'porDefinir';
    if (tipo !== this.refaccionTipo) {
      this.fn_changeRefaccionTipo(tipo);
    }
  }

  fn_validateRefaccionProductoPrecio(): boolean {
    // Trabajo interno (analisis/052): no se vende, el precio es el costo.
    if (this.bTrabajoInterno) {
      this.refaccionForm.precio = parseFloat(this.refaccionForm.costo) || 0;
      return true;
    }
    const costo  = parseFloat(this.refaccionForm.costo)  || 0;
    const precio = parseFloat(this.refaccionForm.precio) || 0;
    if (costo > 0) {
      const minPrecio = parseFloat((costo * 1.30).toFixed(2));
      if (precio < minPrecio) {
        this.servicesGServ.showSnakbar(
          `El precio mínimo permitido es ${minPrecio.toLocaleString('en-US', { style: 'currency', currency: 'USD' })} (costo + 30%)`
        );
        this.refaccionForm.precio = minPrecio;
        return false;
      }
    }
    return true;
  }

  /**
   * Limpia los campos del form de refacción. NO toca el flag
   * bShowRefaccionForm: el form sigue abierto/colapsado como esté.
   * Usar fn_closeRefaccionForm() cuando se quiera limpiar Y colapsar.
   */
  fn_resetRefaccionForm() {
    this.refaccionForm = {
      tipo: this.refaccionTipo,
      idRefaccion: 0,
      idProduct: 0,
      productDesc: '',
      cantidad: 1,
      precio: '',
      costo: '',
      catInventary: 0,
      idProductOriginal: 0,
      nFueraPropio: 0
    };
  }

  /** Bloquea teclas de decimales/signos en campos de cantidad (solo enteros). */
  fn_blockDecimalKey(event: KeyboardEvent): void {
    if (['.', ',', 'e', 'E', '+', '-'].includes(event.key)) {
      event.preventDefault();
    }
  }

  /** Normaliza la cantidad a un entero >= 1 al perder el foco. */
  fn_sanitizeCantidadEntero(form: any): void {
    let val = Math.round(Number(form.cantidad));
    if (isNaN(val) || val < 1) val = 1;
    form.cantidad = val;
  }

  /**
   * Cierra el form de refacción: limpia los campos + colapsa el body.
   * Llamar después de un save exitoso o al cancelar explícitamente.
   */
  fn_closeRefaccionForm() {
    this.fn_resetRefaccionForm();
    this.bShowRefaccionForm = false;
  }

  fn_focusNextRefaccion(campo: string) {
    if (campo === 'cantidad') {
      this.nextInputFocus(this.refaccionPorDefinirCantidadInput, 50);
    } else if (campo === 'costo') {
      this.nextInputFocus(this.refaccionPorDefinirCostoInput, 50);
    } else if (campo === 'precio') {
      this.nextInputFocus(this.refaccionPorDefinirPrecioInput, 50);
    }
  }

  fn_focusProductCombo() {
    setTimeout(() => {
      if (this.cbxProductss?.nativeElement) {
        this.cbxProductss.nativeElement.focus();
      }
    }, 50);
  }

  /**
   * Precio que trae un producto, para el campo del form: un cero se
   * manda VACÍO para que se vea el placeholder. Si se deja el 0 escrito,
   * lo que el usuario teclee se le pega adelante — un precio de 3000
   * terminaba capturado como 03000.
   */
  private _fn_precioParaCaptura( nPrecio: any ): any {
    const n = parseFloat( nPrecio );
    return ( !n || isNaN(n) ) ? '' : n;
  }

  fn_focusRefaccionProductoPrecio() {
    this.nextInputFocus(this.refaccionProductoPrecioInput, 50);
  }

  fn_onProductoChange() {
    const producto = this.productosList.find(p => p.idProduct === this.refaccionForm.idProduct);
    if (producto) {
      this.refaccionForm.productDesc = producto.name;
      this.refaccionForm.precio = this.bTrabajoInterno
        ? ( parseFloat( producto.cost ) || 0 )
        : this._fn_precioParaCaptura( producto.price );
      this.refaccionForm.costo = producto.cost;
    }
  }

  fn_agregarRefaccion() {
    // Validaciones
    if (this.refaccionTipo === 'producto') {
      if (this.refaccionForm.idProduct === 0) {
        this.servicesGServ.showSnakbar('Debe seleccionar un producto');
        return;
      }
      if (this.refaccionForm.cantidad <= 0) {
        this.servicesGServ.showSnakbar('La cantidad debe ser mayor a 0');
        return;
      }
      const nDisponible = this.fn_refaccionDisponible();
      if (Number(this.refaccionForm.cantidad) > nDisponible) {
        this.servicesGServ.showAlert('W', 'Alerta!', `Solo hay ${ nDisponible } en existencia.`, true);
        return;
      }
      // Trabajo interno (analisis/052): no se vende, el precio es el costo.
      if (!this.bTrabajoInterno && !this.fn_validateRefaccionProductoPrecio()) return;
    } else {
      if (!this.refaccionForm.productDesc.trim()) {
        this.servicesGServ.showSnakbar('La descripción es requerida');
        return;
      }
      if (this.refaccionForm.cantidad <= 0) {
        this.servicesGServ.showSnakbar('La cantidad debe ser mayor a 0');
        return;
      }
    }

    // Trabajo interno: el precio es el costo (el servidor lo vuelve a
    // imponer). En una "Por definir" lo que se captura es el costo.
    if (this.bTrabajoInterno) {
      if (this.refaccionTipo === 'porDefinir') {
        this.refaccionForm.costo = parseFloat(this.refaccionForm.precio) || 0;
      }
      this.refaccionForm.precio = parseFloat(this.refaccionForm.costo) || 0;
    }

    // Preparar objeto para enviar al backend
    const oParams: any = {
      // Autorización especial vigente: el servidor la exige para
      // escribir mientras el folio está con el encargado (analisis/029).
      ...this.oAuthEncargado,
      idTaller: this.tallerForm.idTaller,
      idSale: this.tallerForm.idSale,
      refaccion: {
        tipo: this.refaccionTipo,
        idRefaccion: this.refaccionForm.idRefaccion,
        idProduct: this.refaccionForm.idProduct,
        productDesc: this.refaccionForm.productDesc,
        cantidad: this.refaccionForm.cantidad,
        precio: this.refaccionForm.precio,
        costo: this.refaccionForm.costo,
        total: this.refaccionForm.cantidad * this.refaccionForm.precio
      }
    };
    console.log('Enviando al backend:', oParams);
    this.bShowSpinner = true;
    this.salesServ.CAddRefaccionTaller(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.servicesGServ.showAlertIA(resp, false);
          if (resp.status === 0) {
            this.getTallerRefaccciones( this.tallerForm.idTaller );
            this.fn_closeRefaccionForm();

            // Focus según el tipo de refacción
            if (this.refaccionTipo === 'producto') {
              this.fn_focusProductCombo();
            } else if (this.refaccionTipo === 'porDefinir') {
              setTimeout(() => {
                this.refaccionPorDefinirDescInput?.nativeElement?.focus();
              }, 50);
            }
          }
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error.message || 'Error al guardar refacción');
          this.bShowSpinner = false;
        }
      });
  }

  fn_eliminarRefaccion(item: any) {

    const idRefaccion = item.idRefaccion;

    // Si el renglón ya sacó sus piezas, regresan al inventario (analisis/033).
    const nRegresan = Number(item.bAfectoInventario) === 1 ? this.fn_num( item.cantidad ) : 0;
    const sMensaje = nRegresan > 0
      ? `Está a punto de eliminar una refacción: ${ nRegresan } ${ nRegresan === 1 ? 'pieza regresa' : 'piezas regresan' } al inventario`
      : 'Está a punto de eliminar una refacción';

    this.servicesGServ.showDialog('¿Estás seguro?'
        , sMensaje
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: async( resp ) =>{
            if(resp){

              this.bShowSpinner = true;

              const oParams: any = {
                // Autorización especial vigente: el servidor la exige para
                // escribir mientras el folio está con el encargado (analisis/029).
                ...this.oAuthEncargado,
                idRefaccion: idRefaccion,
                idUser: this.idUserLogON
              };

              this.salesServ.CDeleteRefaccionTaller(oParams)
                .subscribe({
                  next: (resp: ResponseDB_CRUD) => {
                    if (resp.status === 0) {
                      // Si era la que se estaba editando, la edición se quita.
                      if (Number(this.refaccionForm.idRefaccion) === Number(idRefaccion)) {
                        this.fn_closeRefaccionForm();
                      }
                      this.getTallerRefaccciones( this.tallerForm.idTaller );
                      this.fn_calcularTotalRefacciones();
                    }
                    this.servicesGServ.showAlertIA( resp );
                    this.bShowSpinner = false;
                  },
                  error: (ex: HttpErrorResponse) => {
                    this.servicesGServ.showSnakbar(ex.error.message || 'Error al eliminar refacción');
                    this.bShowSpinner = false;
                  }
                });

            }
          }
        });
  }

  fn_changeProductoFromPorDefinir(item: any) {
    // Abrir modal para seleccionar un producto
    const dialogRef = this.dialog.open(SeleccionarProductoModalComponent, {
      width: '600px',
      maxHeight: '90vh',
      data: {
        productosList: this.productosList,
        refaccionActual: item
      }
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result && result.idProduct > 0) {
        // El modal ya no deja escoger un producto sin existencia; aquí se
        // revisa que alcance para la cantidad del renglón (analisis/033).
        const nHay = this.fn_num( result.catInventary );
        if (this.fn_num( item.cantidad ) > nHay) {
          this.servicesGServ.showAlert('W', 'Alerta!', `Solo hay ${ nHay } en existencia de ${ result.name }.`, true);
          return;
        }

        // Usuario seleccionó un producto
        this.bShowSpinner = true;

        const oParams: any = {
          // Autorización especial vigente: el servidor la exige para
          // escribir mientras el folio está con el encargado (analisis/029).
          ...this.oAuthEncargado,
          idTaller: this.tallerForm.idTaller,
          idSale: this.tallerForm.idSale,
          refaccion: {
            tipo: 'producto',
            idRefaccion: item.idRefaccion,
            idProduct: result.idProduct,
            productDesc: result.name,
            cantidad: item.cantidad,
            precio: result.price,
            costo: result.cost,
            total: item.cantidad * result.price
          }
        };

        this.salesServ.CAddRefaccionTaller(oParams)
          .subscribe({
            next: (resp: ResponseGet) => {
              if (resp.status === 0) {
                this.servicesGServ.showSnakbar('Refacción actualizada correctamente');
                this.getTallerRefaccciones(this.tallerForm.idTaller);
              } else {
                this.servicesGServ.showAlertIA(resp);
              }
              this.bShowSpinner = false;
            },
            error: (ex: HttpErrorResponse) => {
              this.servicesGServ.showSnakbar(ex.error.message || 'Error al actualizar refacción');
              this.bShowSpinner = false;
            }
          });
      }
    });
  }

  // ── Inventario de refacciones (analisis/033) ──
  // La pantalla solo avisa antes; el servidor valida lo mismo con el
  // producto bloqueado, que es lo que manda.

  fn_num(v: any): number {
    return Math.round((parseFloat(v) || 0) * 100) / 100;
  }

  /** Lo que puede tomar el renglón: lo que hay, más lo que él mismo ya
   *  tiene fuera si sigue siendo el mismo producto. */
  fn_refaccionDisponible(): number {
    const f = this.refaccionForm;
    const nPropio = Number(f.idProduct) === Number(f.idProductOriginal) ? this.fn_num( f.nFueraPropio ) : 0;
    return this.fn_num( this.fn_num( f.catInventary ) + nPropio );
  }

  fn_existenciaDesc(item: any): string {
    const n = this.fn_num( item?.catInventary );
    return n > 0 ? `${ n } en existencia` : 'Sin existencia';
  }

  get bTallerEsCotizacion(): boolean {
    return Number( this.tallerForm.idTallerStatus ) === 1;
  }

  /** Nota bajo el form de producto: cuántas hay y, en cotización, cuándo
   *  se descuentan. */
  get sRefaccionInventarioNota(): string {
    if (this.refaccionTipo !== 'producto' || !(Number(this.refaccionForm.idProduct) > 0)) {
      return '';
    }
    const sHay = `Disponibles: ${ this.fn_refaccionDisponible() }`;
    return this.bTallerEsCotizacion
      ? `${ sHay } · en cotización no se descuentan: salen del inventario al pasar a Pedido`
      : `${ sHay } · se descuentan del inventario al guardar`;
  }

  fn_calcularTotalRefacciones() {
    this.totalRefacciones = this.refaccionesList.reduce((total, ref) => total + parseFloat( ref.total ), 0);
    this.fn_calcularTotalTaller();
  }

  //#endregion MÉTODOS DE REFACCIONES

  //#region MÉTODOS DE MANO DE OBRA

  fn_agregarManoObra() {
    // Validaciones
    if (this.manoObraForm.idTecnico === 0) {
      this.servicesGServ.showSnakbar('Debe seleccionar un técnico');
      return;
    }

    if (this.manoObraForm.precio <= 0) {
      this.servicesGServ.showSnakbar('El precio debe ser mayor a 0');
      return;
    }

    // Preparar objeto para enviar al backend
    const oParams: any = {
      // Autorización especial vigente: el servidor la exige para
      // escribir mientras el folio está con el encargado (analisis/029).
      ...this.oAuthEncargado,
      idTaller: this.tallerForm.idTaller,
      idSale: this.tallerForm.idSale,
      manoObra: {
        idManoObra: this.manoObraForm.idManoObra,
        idTecnico: this.manoObraForm.idTecnico,
        tecnicoDesc: this.manoObraForm.tecnicoDesc,
        precio: this.manoObraForm.precio
      }
    };

    this.bShowSpinner = true;
    this.salesServ.CAddManoObraTaller(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.servicesGServ.showAlertIA(resp, false);
          if (resp.status === 0) {
            // Recargar la lista de mano de obra
            this.getTallerManoObra(this.tallerForm.idTaller);
            this.fn_resetManoObraForm();
            // Colapsar el form después de guardar
            this.bShowManoObraForm = false;
          }
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error.message || 'Error al guardar mano de obra');
          this.bShowSpinner = false;
        }
      });
  }

  fn_eliminarManoObra(item: any) {
    this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de eliminar una mano de obra'
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: async( resp ) =>{
            if(resp){

              this.bShowSpinner = true;

              const oParams: any = {
                // Autorización especial vigente: el servidor la exige para
                // escribir mientras el folio está con el encargado (analisis/029).
                ...this.oAuthEncargado,
                idManoObra: item.idManoObra,
                idUser: this.idUserLogON
              };

              this.salesServ.CDeleteManoObraTaller(oParams)
                .subscribe({
                  next: (resp: ResponseDB_CRUD) => {
                    if (resp.status === 0) {
                      // Si era la que se estaba editando, la edición se quita.
                      if (Number(this.manoObraForm.idManoObra) === Number(item.idManoObra)) {
                        this.fn_resetManoObraForm();
                      }
                      this.getTallerManoObra( this.tallerForm.idTaller );
                      this.fn_calcularTotalManoObra();
                    }
                    this.servicesGServ.showAlertIA( resp );
                    this.bShowSpinner = false;
                  },
                  error: (ex: HttpErrorResponse) => {
                    this.servicesGServ.showSnakbar(ex.error.message || 'Error al eliminar mano de obra');
                    this.bShowSpinner = false;
                  }
                });

            }
          }
        });
  }

  fn_calcularTotalManoObra() {
    this.totalManoObra = this.manoObraList.reduce((total, mo) => total + parseFloat( mo.precio ), 0);
    this.fn_calcularTotalTaller();
  }

  fn_calcularTotalTaller() {
    let manoObraTotal = this.totalManoObra;

    // Si no hay técnicos agregados, sumar el precio de mano de obra general
    if (this.manoObraList.length === 0 && this.tallerForm.manoObraPrecio > 0) {
      manoObraTotal += parseFloat(this.tallerForm.manoObraPrecio);
    }

    // En una garantía el total que se le cobra al cliente NO se calcula:
    // es el precio capturado a mano (normalmente 0). Los costos internos
    // se siguen registrando, pero no forman el precio.
    if( this.bEsGarantia ){
      // Vacío cuenta como 0 — es un valor válido, no un dato faltante.
      this.totalTaller = Number( this.precioGarantia ) || 0;
      return;
    }

    this.totalTaller = this.totalRefacciones + this.totalServiciosExternos + this.totalMetalAgranel + manoObraTotal;
  }

  // ── Garantías (analisis/016) ──

  get bEsGarantia(): boolean {
    return Number( this.tallerForm.bEsGarantia ) === 1;
  }

  // Solo un folio ENTREGADO que no sea ya una garantía puede originar una.
  get bPuedeLevantarGarantia(): boolean {
    return Number( this.tallerForm.idTallerStatus ) === 5
        && !this.bEsGarantia
        && Number( this.tallerForm.idTaller ) > 0;
  }

  ev_fn_precioGarantia_change(): void {

    // Se respeta el vacío: no se rellena con 0 a la fuerza.
    if( this.precioGarantia === '' || this.precioGarantia === null ){
      this.fn_calcularTotalTaller();
      return;
    }

    const n = Number( this.precioGarantia );
    this.precioGarantia = ( isNaN(n) || n < 0 ) ? '' : Math.round( n * 100 ) / 100;
    this.fn_calcularTotalTaller();

  }

  // Al entrar al campo se selecciona lo que haya, para escribir encima
  // sin borrar primero. Mismo comportamiento que el importe en Pagos.
  ev_fn_seleccionarTexto( event: any ): void {

    const oInput = event?.target;
    if( !oInput ) return;

    setTimeout(() => oInput.select(), 0);

  }

  // Abre el modal con ESTE folio ya preseleccionado: aquí no hay nada
  // que buscar, ya se sabe sobre cuál se levanta.
  fn_LevantarGarantia(): void {

    const paramsMDL: any = {
      oTallerOrigen: {
        idTaller: this.tallerForm.idTaller,
        idSale: this.tallerForm.idSale,
        customerDesc: this.tallerForm.customerDesc,
        sellerDesc: this.tallerForm.sellerDesc,
        fechaEntregaDesc: this.tallerForm.fechaEntrega
      }
    };

    this.servicesGServ.showModalWithParams( GarantiaComponent, paramsMDL, '820px')
    .afterClosed().subscribe({
      next: ( resp ) => {

        if( resp && resp.idTaller ){
          // Se salta directo al folio nuevo. No se recarga este
          // primero: se está cerrando de todas formas, y al volver
          // aquí la garantía ya aparecerá en su lista.
          this.fn_AbrirTaller( resp.idTaller );
        }

      }
    });

  }

  // Navegar entre el folio de origen y sus garantías. Se cierra este
  // modal devolviendo el id a abrir: quien lo abrió (taller-list) es
  // el que sabe cómo levantar otro detalle.
  fn_AbrirTaller( idTaller: number ): void {

    if( !idTaller ){
      return;
    }

    this.dialogRef.close({ irATaller: idTaller });
  }

  fn_resetManoObraForm() {
    this.manoObraForm = {
      idManoObra: 0,
      idTecnico: 0,
      tecnicoDesc: '',
      precio: ''
    };
    this.bShowManoObraForm = false;
  }

  fn_toggleManoObraForm(): void {
    // Si está cerrando (estaba abierto), también resetea el form
    if (this.bShowManoObraForm) {
      this.fn_resetManoObraForm();
    } else {
      this.bShowManoObraForm = true;
      setTimeout(() => {
        if (this.cbxTecnicosCBX && this.cbxTecnicosCBX.nativeElement) {
          this.cbxTecnicosCBX.nativeElement.focus();
        }
      }, 50);
    }
  }

  fn_toggleRefaccionForm(): void {
    // Si está cerrando (estaba abierto), también resetea el form
    if (this.bShowRefaccionForm) {
      this.fn_closeRefaccionForm();
    } else {
      this.bShowRefaccionForm = true;
      // Dar foco al primer input del form:
      // - producto → cbxProductss
      // - porDefinir → refaccionPorDefinirDescInput
      // 80ms para dar tiempo a que Angular renderice el ng-template del body.
      // Se reintenta a 250ms por si el primer intento es aún antes del mount.
      const tryFocus = (attempt: number) => {
        const target: ElementRef | undefined =
          this.refaccionTipo === 'porDefinir' ? this.refaccionPorDefinirDescInput : this.cbxProductss;
        const el: HTMLElement | undefined = target?.nativeElement;
        if (el && document.body.contains(el)) {
          el.focus();
        } else if (attempt < 2) {
          setTimeout(() => tryFocus(attempt + 1), 150);
        }
      };
      setTimeout(() => tryFocus(0), 80);
    }
  }

  fn_saveManoObraPrecio() {
    if (this.tallerForm.idTaller === 0 || this.tallerForm.idSale === '') {
      return; // No guardar si no hay taller cargado
    }

    const oParams: any = {
      // Autorización especial vigente: el servidor la exige para
      // escribir mientras el folio está con el encargado (analisis/029).
      ...this.oAuthEncargado,
      idTaller: this.tallerForm.idTaller,
      manoObraPrecio: this.tallerForm.manoObraPrecio,

      idUserLogON: this.idUserLogON,
      idSucursalLogON: 0
    };

    this.salesServ.CUpdateManoObraPrecio(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {
          if (resp.status === 0) {
            this.servicesGServ.showSnakbar('Mano de Obra actualizada correctamente');
            // Pasar el foco al combo de técnicos después de guardar
            this.nextInputFocus(this.cbxTecnicosCBX, 100);
            // Recalcular total del taller
            this.fn_calcularTotalTaller();
          } else {
            this.servicesGServ.showSnakbar('Error al actualizar mano de obra');
          }
        },
        error: (ex) => {
          this.servicesGServ.showSnakbar('Error al guardar mano de obra');
        }
      });
  }

  getTallerManoObra(idTaller: number) {
    var oParams: any = {
      idTaller: idTaller
    };
    this.salesServ.CGetTallerManoObra(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.manoObraList = resp.status === 0 ? resp.data : [];
          this.fn_calcularTotalManoObra();
          // Cambió quién tiene mano de obra: el subgrid de metal
          // entregado y los saldos se arman de nuevo (analisis/044).
          this.fn_loadMetalEntregado();
        },
        error: (ex) => {
          this.servicesGServ.showSnakbar('Error al cargar mano de obra');
        }
      });
  }

  editManoObraGrid( item: any ){
    this.manoObraForm = {
      idManoObra: item.idManoObra,
      idTecnico: item.idUserTecnico,
      tecnicoDesc: item.tecnicoDesc,
      precio: parseFloat(item.precio)
    };
    // Abrir el form para que el usuario vea los datos cargados y pueda modificar
    this.bShowManoObraForm = true;

    // El técnico ya viene puesto: lo que se edita es el precio.
    this.fn_focusYSelecciona( () => this.manoObraCantidadInput );
  }

  //#endregion MÉTODOS DE MANO DE OBRA

  //#region MÉTODOS DE SERVICIOS EXTERNOS

  fn_agregarServicioExterno() {
    // Validaciones
    if (this.servicioExternoForm.idServicioExterno === 0) {
      this.servicesGServ.showSnakbar('Debe seleccionar un servicio externo');
      return;
    }

    if (this.servicioExternoForm.cantidad <= 0) {
      this.servicesGServ.showSnakbar('La cantidad debe ser mayor a 0');
      return;
    }

    // Trabajo interno (analisis/052): se captura un solo monto, el costo,
    // y el precio es ese mismo.
    if (this.bTrabajoInterno) {
      this.servicioExternoForm.costo = parseFloat(this.servicioExternoForm.precio) || 0;
      this.servicioExternoForm.precio = this.servicioExternoForm.costo;
      if (!( this.servicioExternoForm.precio > 0 )) {
        this.servicesGServ.showSnakbar('El costo debe ser mayor a 0');
        return;
      }
    }

    if (this.servicioExternoForm.precio <= 0) {
      this.servicesGServ.showSnakbar('El precio debe ser mayor a 0');
      return;
    }

    if (parseFloat(this.servicioExternoForm.precio) < parseFloat(this.servicioExternoForm.costo)) {
      this.servicesGServ.showSnakbar('El precio no puede ser menor al costo');
      return;
    }

    // Preparar objeto para enviar al backend
    const oParams: any = {
      // Autorización especial vigente: el servidor la exige para
      // escribir mientras el folio está con el encargado (analisis/029).
      ...this.oAuthEncargado,
      idTaller: this.tallerForm.idTaller,
      idSale: this.tallerForm.idSale,
      servicioExterno: {
        idServicioExternoDetalle: this.servicioExternoForm.idServicioExternoDetalle,
        idServicioExterno: this.servicioExternoForm.idServicioExterno,
        nombre: this.servicioExternoForm.servicioExternoDesc,
        cantidad: this.servicioExternoForm.cantidad,
        precio: this.servicioExternoForm.precio,
        costo: this.servicioExternoForm.costo,
        total: this.servicioExternoForm.cantidad * this.servicioExternoForm.precio
      }
    };

    this.bShowSpinner = true;
    this.salesServ.CAddServicioExternoTaller(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.servicesGServ.showAlertIA(resp, false);
          if (resp.status === 0) {
            // Recargar la lista de servicios externos
            this.getTallerServiciosExternos(this.tallerForm.idTaller);
            this.fn_closeServicioExternoForm();
            // Devolver el foco al combobox de servicios externos después de agregar
            this.nextInputFocus(this.cbxServiciosExternosCBX, 100);
          }
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error.message || 'Error al guardar servicio externo');
          this.bShowSpinner = false;
        }
      });
  }

  fn_eliminarServicioExterno(item: any) {
    this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de eliminar un servicio externo'
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: async( resp ) =>{
            if(resp){

              this.bShowSpinner = true;

              const oParams: any = {
                // Autorización especial vigente: el servidor la exige para
                // escribir mientras el folio está con el encargado (analisis/029).
                ...this.oAuthEncargado,
                idServicioExternoDetalle: item.idServicioExternoDetalle,
                idUser: this.idUserLogON
              };

              this.salesServ.CDeleteServicioExternoTaller(oParams)
                .subscribe({
                  next: (resp: ResponseDB_CRUD) => {
                    if (resp.status === 0) {
                      // Si era el que se estaba editando, la edición se quita.
                      if (Number(this.servicioExternoForm.idServicioExternoDetalle) === Number(item.idServicioExternoDetalle)) {
                        this.fn_closeServicioExternoForm();
                      }
                      this.getTallerServiciosExternos( this.tallerForm.idTaller );
                      this.fn_calcularTotalServiciosExternos();
                    }
                    this.servicesGServ.showAlertIA( resp );
                    this.bShowSpinner = false;
                  },
                  error: (ex: HttpErrorResponse) => {
                    this.servicesGServ.showSnakbar(ex.error.message || 'Error al eliminar servicio externo');
                    this.bShowSpinner = false;
                  }
                });

            }
          }
        });
  }

  fn_calcularTotalServiciosExternos() {
    this.totalServiciosExternos = this.serviciosExternosList.reduce((total, serv) => total + parseFloat( serv.total ), 0);
    this.fn_calcularTotalTaller();
  }

  fn_resetServicioExternoForm() {
    this.servicioExternoForm = {
      idServicioExternoDetalle: 0,
      idServicioExterno: 0,
      servicioExternoDesc: '',
      cantidad: 1,
      precio: '',
      costo: ''
    };
  }

  fn_closeServicioExternoForm() {
    this.fn_resetServicioExternoForm();
    this.bShowServicioExternoForm = false;
  }

  fn_toggleServicioExternoForm(): void {
    if (this.bShowServicioExternoForm) {
      this.fn_closeServicioExternoForm();
    } else {
      this.bShowServicioExternoForm = true;
      // Dar foco al input del combo de servicios externos.
      const tryFocus = (attempt: number) => {
        const el: HTMLElement | undefined = this.cbxServiciosExternosCBX?.nativeElement;
        if (el && document.body.contains(el)) {
          el.focus();
        } else if (attempt < 2) {
          setTimeout(() => tryFocus(attempt + 1), 150);
        }
      };
      setTimeout(() => tryFocus(0), 80);
    }
  }

  abrirModalServiciosExternos(): void {
    const dialogRef = this.dialog.open(ServiciosExternosModalComponent, {
      width: '900px',
      maxHeight: '90vh',
      panelClass: 'custom-dialog-container'
    });

    dialogRef.afterClosed().subscribe(result => {
      // Recargar la lista de servicios externos después de cerrar el modal
      if (this.tallerForm.idTaller > 0) {
        this.getTallerServiciosExternos(this.tallerForm.idTaller);
      }
    });
  }

  //#endregion MÉTODOS DE SERVICIOS EXTERNOS

  //#region MÉTODOS DE METAL AGRANEL

  fn_changeMetalTipo(tipo: string) {
    this.metalTipo = tipo;
    this.metalAgranelForm.tipo = tipo;
    this.fn_resetMetalAgranelForm();
    this.nextInputFocus( this.metalAgranelGramosInput, 100);
  }

  fn_resetMetalAgranelForm() {
    this.metalAgranelForm = {
      idMetalAgranel: 0,
      tipo: this.metalTipo,
      gramos: '',
      kilates: 0,
      valorMetal: '',
      costoMetal: '',
      costPricePerGram: 0
    };
  }

  fn_closeMetalAgranelForm() {
    this.fn_resetMetalAgranelForm();
    this.bShowMetalAgranelForm = false;
  }

  fn_toggleMetalAgranelForm(): void {
    if (this.bShowMetalAgranelForm) {
      this.fn_closeMetalAgranelForm();
    } else {
      this.bShowMetalAgranelForm = true;
      // Dar foco al input de gramos.
      const tryFocus = (attempt: number) => {
        const el: HTMLElement | undefined = this.metalAgranelGramosInput?.nativeElement;
        if (el && document.body.contains(el)) {
          el.focus();
        } else if (attempt < 2) {
          setTimeout(() => tryFocus(attempt + 1), 150);
        }
      };
      setTimeout(() => tryFocus(0), 80);
    }
  }

  fn_validateMetalAgranel(): boolean {
    const costPricePerGram = this.metalAgranelForm.costPricePerGram || 0;
    const gramos           = parseFloat(this.metalAgranelForm.gramos) || 0;
    const valorMetal       = parseFloat(this.metalAgranelForm.valorMetal) || 0;

    if (costPricePerGram > 0 && gramos > 0) {
      const minValor = parseFloat((costPricePerGram * gramos * 1.30).toFixed(2));
      if (valorMetal < minValor) {
        this.servicesGServ.showSnakbar(
          `El valor mínimo permitido es ${minValor.toLocaleString('en-US', { style: 'currency', currency: 'USD' })} (costo + 30%)`
        );
        this.metalAgranelForm.valorMetal = minValor;
        return false;
      }
    }
    return true;
  }

  fn_agregarMetalAgranel() {
    // Validaciones
    if (this.metalAgranelForm.gramos <= 0) {
      this.servicesGServ.showSnakbar('Los gramos deben ser mayor a 0');
      return;
    }

    // Trabajo interno (analisis/052): no se vende, el valor es el costo
    // del día (el servidor lo calcula y lo impone).
    if (this.bTrabajoInterno) {
      const nCosto = Math.round( ( Number( this.metalAgranelForm.costPricePerGram ) || 0 ) * ( parseFloat( this.metalAgranelForm.gramos ) || 0 ) * 100 ) / 100;
      this.metalAgranelForm.valorMetal = nCosto;
      this.metalAgranelForm.costoMetal = nCosto;
    }

    if (!this.bTrabajoInterno && this.metalAgranelForm.valorMetal <= 0) {
      this.servicesGServ.showSnakbar('El valor del metal debe ser mayor a 0');
      return;
    }

    if (!this.bTrabajoInterno && !this.fn_validateMetalAgranel()) return;

    // Preparar objeto para enviar al backend
    const oParams: any = {
      // Autorización especial vigente: el servidor la exige para
      // escribir mientras el folio está con el encargado (analisis/029).
      ...this.oAuthEncargado,
      idTaller: this.tallerForm.idTaller,
      idSale: this.tallerForm.idSale,
      metalAgranel: {
        idMetalAgranel: this.metalAgranelForm.idMetalAgranel,
        tipo: this.metalAgranelForm.tipo,
        gramos: this.metalAgranelForm.gramos,
        kilates: this.metalAgranelForm.kilates,
        valorMetal: this.metalAgranelForm.valorMetal,
        costoMetal: this.metalAgranelForm.costoMetal || 0,
        total: this.metalAgranelForm.gramos * this.metalAgranelForm.valorMetal
      }
    };

    this.bShowSpinner = true;
    this.salesServ.CAddMetalAgranel(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.servicesGServ.showAlertIA(resp, false);
          if (resp.status === 0) {
            // Recargar la lista de metales
            this.getTallerMetalesAgranel(this.tallerForm.idTaller);
            this.fn_closeMetalAgranelForm();
          }
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error.message || 'Error al guardar metal');
          this.bShowSpinner = false;
        }
      });
  }

  /**
   * Sanitiza en cada tecleo/pegado un campo decimal (gramos, valor del metal, etc.)
   * para que nunca tenga más de `maxDecimals` dígitos después del punto.
   * Ej: gramos (maxDecimals=1) → "2.2"; valor del metal (maxDecimals=2) → "8957.25".
   */
  fn_onDecimalInputChange(value: string, form: any, field: string, maxDecimals: number): void {
    let raw = (value ?? '').toString().replace(',', '.').replace(/[^0-9.]/g, '');
    const firstDot = raw.indexOf('.');
    if (firstDot !== -1) {
      raw = raw.slice(0, firstDot + 1) + raw.slice(firstDot + 1).replace(/\./g, '').slice(0, maxDecimals);
    }
    form[field] = raw;
  }

  /** Al perder el foco, convierte el campo a número redondeado a `decimals` decimales. */
  fn_normalizeDecimalBlur(form: any, field: string, decimals: number): void {
    if (form[field] === '' || form[field] === null || form[field] === undefined) return;
    const val = parseFloat(form[field]);
    const factor = Math.pow(10, decimals);
    form[field] = isNaN(val) ? '' : Math.round(val * factor) / factor;
  }

  fn_calculateMetalValue() {
    // Validar que haya gramos ingresados
    if (!this.metalAgranelForm.gramos || this.metalAgranelForm.gramos <= 0 || !this.metalAgranelForm.kilates) {
      this.metalAgranelForm.valorMetal = '';
      return;
    }

    // Obtener el precio del kilataje
    this.fxrateServ.CGetPriceByKilataje(this.metalAgranelForm.kilates)
      .subscribe({
        next: (resp: any) => {
          if (resp.status === 0 && resp.data) {
            // Calcular: gramos * precio, redondeado a 2 decimales (ej. 8957.25)
            const pricePerGram = resp.data.price;
            this.metalAgranelForm.costPricePerGram = parseFloat(resp.data.costPrice) || 0;
            this.metalAgranelForm.valorMetal = Math.round(this.metalAgranelForm.gramos * pricePerGram * 100) / 100;
            this.metalAgranelForm.costoMetal = Math.round(this.metalAgranelForm.gramos * this.metalAgranelForm.costPricePerGram * 100) / 100;
          } else {
            this.servicesGServ.showSnakbar('No se encontró precio para este kilataje');
            this.metalAgranelForm.valorMetal = '';
            this.metalAgranelForm.costoMetal = '';
          }
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar('Error al obtener el precio: ' + (ex.error.message || 'Error desconocido'));
          this.metalAgranelForm.valorMetal = '';
          this.metalAgranelForm.costoMetal = '';
        }
      });
  }

  fn_eliminarMetalAgranel(idMetalAgranel: number) {
    this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de eliminar un metal'
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: async( resp ) =>{
            if(resp){

              this.bShowSpinner = true;

              const oParams: any = {
                // Autorización especial vigente: el servidor la exige para
                // escribir mientras el folio está con el encargado (analisis/029).
                ...this.oAuthEncargado,
                idMetalAgranel: idMetalAgranel,
                idUser: this.idUserLogON
              };

              this.salesServ.CDeleteMetalAgranel(oParams)
                .subscribe({
                  next: (resp: ResponseDB_CRUD) => {
                    if (resp.status === 0) {
                      // Si era el que se estaba editando, la edición se quita.
                      if (Number(this.metalAgranelForm.idMetalAgranel) === Number(idMetalAgranel)) {
                        this.fn_closeMetalAgranelForm();
                      }
                      this.getTallerMetalesAgranel( this.tallerForm.idTaller );
                      this.fn_calcularTotalMetalAgranel();
                    }
                    this.servicesGServ.showAlertIA( resp );
                    this.bShowSpinner = false;
                  },
                  error: (ex: HttpErrorResponse) => {
                    this.servicesGServ.showSnakbar(ex.error.message || 'Error al eliminar metal');
                    this.bShowSpinner = false;
                  }
                });

            }
          }
        });
  }

  fn_calcularTotalMetalAgranel() {
    this.totalMetalAgranel = this.metalAgranelList.reduce((total, metal) => total + (parseFloat(metal.valorMetal) || 0), 0);
    this.fn_calcularTotalTaller();
  }

  editMetalAgranelGrid( item: any ){
    this.metalTipo = item.tipo;
    this.metalAgranelForm = {
      idMetalAgranel: item.idMetalAgranel,
      tipo: item.tipo,
      gramos: Math.round(parseFloat(item.gramos) * 10) / 10,
      kilates: parseInt(item.kilates) || 8,
      valorMetal: parseFloat(item.valorMetal),
      costoMetal: parseFloat(item.costoMetal) || 0,
      costPricePerGram: 0
    };
    // Abrir el form para que el usuario vea los datos cargados y pueda modificar
    this.bShowMetalAgranelForm = true;
    // Cargar costPrice para poder validar el mínimo al editar
    this.fn_loadMetalCostPrice(this.metalAgranelForm.kilates);

    // Los gramos y el kilataje ya vienen: lo que se ajusta es el valor
    // (en un trabajo interno, el costo).
    this.fn_focusYSelecciona( () => this.bTrabajoInterno ? this.metalAgranelCostoInternoInput : this.metalAgranelValorMetalInput );
  }

  fn_loadMetalCostPrice(kilates: number) {
    if (!kilates) return;
    this.fxrateServ.CGetPriceByKilataje(kilates)
      .subscribe({
        next: (resp: any) => {
          if (resp.status === 0 && resp.data) {
            this.metalAgranelForm.costPricePerGram = parseFloat(resp.data.costPrice) || 0;
          }
        },
        error: () => {}
      });
  }

  //#endregion MÉTODOS DE METAL AGRANEL

  //#region MÉTODOS DE ACTIVO DEL CLIENTE

  fn_changeMetalClienteTipo(tipo: string) {
    this.metalClienteTipo = tipo;
    this.metalClienteForm.tipo = tipo;
    this.fn_resetMetalClienteForm();
    this.nextInputFocus( this.metalClienteGramosInput, 100);
  }

  fn_resetMetalClienteForm() {
    this.metalClienteForm = {
      idMetalCliente: 0,
      tipo: this.metalClienteTipo,
      gramos: '',
      kilates: 0,
      valorMetal: '',
      costoMetal: ''
    };
  }

  fn_closeMetalClienteForm() {
    this.fn_resetMetalClienteForm();
    this.bShowMetalClienteForm = false;
  }

  fn_toggleMetalClienteForm(): void {
    if (this.bShowMetalClienteForm) {
      this.fn_closeMetalClienteForm();
    } else {
      this.bShowMetalClienteForm = true;
      // Dar foco al input de gramos.
      const tryFocus = (attempt: number) => {
        const el: HTMLElement | undefined = this.metalClienteGramosInput?.nativeElement;
        if (el && document.body.contains(el)) {
          el.focus();
        } else if (attempt < 2) {
          setTimeout(() => tryFocus(attempt + 1), 150);
        }
      };
      setTimeout(() => tryFocus(0), 80);
    }
  }

  fn_calculateMetalClienteValue() {
    // Validar que haya gramos ingresados
    if (!this.metalClienteForm.gramos || this.metalClienteForm.gramos <= 0 || !this.metalClienteForm.kilates) {
      this.metalClienteForm.valorMetal = '';
      return;
    }

    // Obtener el precio del kilataje
    this.fxrateServ.CGetPriceByKilataje(this.metalClienteForm.kilates)
      .subscribe({
        next: (resp: any) => {
          if (resp.status === 0 && resp.data) {
            // Calcular: gramos * precio, redondeado a 2 decimales (ej. 8957.25)
            const pricePerGram = resp.data.price;
            const costPricePerGram = parseFloat(resp.data.costPrice) || 0;
            this.metalClienteForm.valorMetal = Math.round(this.metalClienteForm.gramos * pricePerGram * 100) / 100;
            this.metalClienteForm.costoMetal = Math.round(this.metalClienteForm.gramos * costPricePerGram * 100) / 100;
          } else {
            this.servicesGServ.showSnakbar('No se encontró precio para este kilataje');
            this.metalClienteForm.valorMetal = '';
            this.metalClienteForm.costoMetal = '';
          }
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar('Error al obtener el precio: ' + (ex.error.message || 'Error desconocido'));
          this.metalClienteForm.valorMetal = '';
          this.metalClienteForm.costoMetal = '';
        }
      });
  }

  fn_agregarMetalCliente() {
    // Validaciones
    if (this.metalClienteForm.gramos <= 0) {
      this.servicesGServ.showSnakbar('Los gramos deben ser mayor a 0');
      return;
    }

    // Ya no se muestra costo ni valor: no se exige precio del kilataje. Si
    // existe, se sigue guardando como referencia.
    if (!this.metalClienteForm.kilates) {
      this.servicesGServ.showSnakbar('Seleccione el kilataje o la ley');
      return;
    }

    // Preparar objeto para enviar al backend
    const oParams: any = {
      // Autorización especial vigente: el servidor la exige para
      // escribir mientras el folio está con el encargado (analisis/029).
      ...this.oAuthEncargado,
      idTaller: this.tallerForm.idTaller,
      idSale: this.tallerForm.idSale,
      metalCliente: {
        idMetalCliente: this.metalClienteForm.idMetalCliente,
        tipo: this.metalClienteForm.tipo,
        gramos: this.metalClienteForm.gramos,
        kilates: this.metalClienteForm.kilates,
        valorMetal: this.metalClienteForm.valorMetal,
        costoMetal: this.metalClienteForm.costoMetal || 0,
        total: this.metalClienteForm.gramos * this.metalClienteForm.valorMetal
      }
    };

    this.bShowSpinner = true;
    this.salesServ.CAddMetalCliente(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.servicesGServ.showAlertIA(resp, false);
          if (resp.status === 0) {
            // Recargar la lista de metales
            this.getTallerMetalesCliente(this.tallerForm.idTaller);
            this.fn_closeMetalClienteForm();
          }
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error.message || 'Error al guardar metal del cliente');
          this.bShowSpinner = false;
        }
      });
  }

  fn_eliminarMetalCliente(idMetalCliente: number) {
    this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de eliminar un metal del cliente'
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: async( resp ) =>{
            if(resp){

              this.bShowSpinner = true;

              const oParams: any = {
                // Autorización especial vigente: el servidor la exige para
                // escribir mientras el folio está con el encargado (analisis/029).
                ...this.oAuthEncargado,
                idMetalCliente: idMetalCliente,
                idUser: this.idUserLogON
              };

              this.salesServ.CDeleteMetalCliente(oParams)
                .subscribe({
                  next: (resp: ResponseDB_CRUD) => {
                    if (resp.status === 0) {
                      // Si era el que se estaba editando, la edición se quita.
                      if (Number(this.metalClienteForm.idMetalCliente) === Number(idMetalCliente)) {
                        this.fn_closeMetalClienteForm();
                      }
                      this.getTallerMetalesCliente( this.tallerForm.idTaller );
                      this.fn_calcularTotalMetalCliente();
                    }
                    this.servicesGServ.showAlertIA( resp );
                    this.bShowSpinner = false;
                  },
                  error: (ex: HttpErrorResponse) => {
                    this.servicesGServ.showSnakbar(ex.error.message || 'Error al eliminar metal del cliente');
                    this.bShowSpinner = false;
                  }
                });

            }
          }
        });
  }

  fn_calcularTotalMetalCliente() {
    this.totalMetalCliente = this.metalClienteList.reduce((total, metal) => total + (parseFloat(metal.valorMetal) || 0), 0);
    this.fn_calcularTotalTaller();
  }

  editMetalClienteGrid( item: any ){
    this.metalClienteTipo = item.tipo;
    this.metalClienteForm = {
      idMetalCliente: item.idMetalCliente,
      tipo: item.tipo,
      gramos: Math.round(parseFloat(item.gramos) * 10) / 10,
      kilates: parseInt(item.kilates) || 8,
      valorMetal: parseFloat(item.valorMetal),
      costoMetal: parseFloat(item.costoMetal) || 0
    };
    // Abrir el form para que el usuario vea los datos cargados y pueda modificar
    this.bShowMetalClienteForm = true;

    // El metal del cliente se pesa: lo que se corrige son los gramos.
    this.fn_focusYSelecciona( () => this.metalClienteGramosInput );
  }

  //#region MÉTODOS DE METAL ENTREGADO POR EL TÉCNICO (analisis/044)

  /**
   * Trae los renglones de metal entregado con el saldo de cada técnico.
   * Solo hace falta mientras lo capturado sigue sin descontarse; en los
   * demás estatus basta con lo que ya trajo el folio.
   */
  fn_loadMetalEntregado(): void {

    if( !this.bMetalEntregadoPendiente ){
      this._aSaldosTecnicos = [];
      this.fn_armarMetalEntregado();
      return;
    }

    this.salesServ.getTallerMetalesFinal({ idTaller: this.tallerForm.idTaller })
    .subscribe({
      next: (resp: ResponseGet) => {
        if( resp.status === 0 ){
          this.metalFinalList = resp.data.metalesFinalDetail || [];
          this._aSaldosTecnicos = resp.data.saldosTecnicos || [];
        }
        this.fn_armarMetalEntregado();
      },
      error: (ex: HttpErrorResponse) => {
        console.log( ex );
        this.fn_armarMetalEntregado();
      }
    });
  }

  /**
   * Arma, por técnico, sus renglones y el cuadre contra su inventario:
   * cuánto entregó de cada kilataje/ley, cuánto tiene y cuánto le falta.
   * Todas las sumas y restas se redondean aquí, no en la plantilla.
   */
  fn_armarMetalEntregado(): void {

    const fn_r2 = ( n: any ): number => Math.round( ( parseFloat( n ) || 0 ) * 100 ) / 100;
    const fn_kilatesDesc = ( tipo: string, kilates: any ): string =>
      tipo === 'plata' ? `Ley ${ Number( kilates ) }` : `${ Number( kilates ) } K`;
    const fn_metalDesc = ( tipo: string, kilates: any ): string =>
      tipo === 'plata' ? `Plata ley ${ Number( kilates ) }` : `Oro ${ Number( kilates ) }K`;

    const bPendiente = this.bMetalEntregadoPendiente;
    const aFaltas: string[] = [];

    const fn_bloque = ( idUserTecnico: number, tecnicoDesc: string, bSinManoObra: boolean ): any => {

      const oPorMetal: { [ key: string ]: any } = {};

      const fn_metal = ( tipo: string, kilates: any ): any => {
        const key = `${ tipo }|${ Number( kilates ) }`;
        if( !oPorMetal[ key ] ){
          oPorMetal[ key ] = { key, sDesc: fn_metalDesc( tipo, kilates ), entregado: 0, saldo: 0, faltante: 0, bNoCubre: false };
        }
        return oPorMetal[ key ];
      };

      if( bPendiente ){
        for( const s of this._aSaldosTecnicos ){
          if( Number( s.idUserTecnico ) === idUserTecnico ){
            fn_metal( s.tipo, s.kilates ).saldo = fn_r2( s.gramos );
          }
        }
      }

      const aMios = this.metalFinalList.filter( m => Number( m.idUserTecnico ) === idUserTecnico );

      for( const m of aMios ){
        const oMetal = fn_metal( m.tipo, m.kilates );
        oMetal.entregado = fn_r2( oMetal.entregado + fn_r2( m.gramos ) );
      }

      const resumen: any[] = [];

      for( const key of Object.keys( oPorMetal ) ){
        const r = oPorMetal[ key ];
        r.bNoCubre = bPendiente && r.entregado > r.saldo;
        r.faltante = r.bNoCubre ? fn_r2( r.entregado - r.saldo ) : 0;
        if( r.entregado > 0 || r.saldo !== 0 ){
          resumen.push( r );
        }
      }

      const renglones = aMios.map( m => ({
        ...m,
        sKilates: fn_kilatesDesc( m.tipo, m.kilates ),
        bNoCubre: !!oPorMetal[ `${ m.tipo }|${ Number( m.kilates ) }` ]?.bNoCubre
      }));

      if( !this._oMetalEntregadoForm[ idUserTecnico ] ){
        this._oMetalEntregadoForm[ idUserTecnico ] = { tipo: 'oro', gramos: '', kilates: 0, descripcion: '' };
      }

      const bNoCubre = resumen.some( r => r.bNoCubre );

      if( bNoCubre ){
        aFaltas.push( `${ tecnicoDesc }: ` + resumen.filter( r => r.bNoCubre )
          .map( r => `${ r.sDesc }, entregó ${ r.entregado } g y tiene ${ r.saldo } g (faltan ${ r.faltante } g)` ).join( '; ' ) );
      }

      return {
        idUserTecnico,
        tecnicoDesc,
        bSinManoObra,
        renglones,
        resumen,
        bNoCubre,
        form: this._oMetalEntregadoForm[ idUserTecnico ]
      };
    };

    // El subgrid va bajo el PRIMER renglón de mano de obra de cada técnico.
    const oVistos: { [ idUserTecnico: number ]: boolean } = {};

    for( const mo of this.manoObraList ){
      const idUserTecnico = Number( mo.idUserTecnico ) || 0;
      mo._oMetal = null;
      if( idUserTecnico > 0 && !oVistos[ idUserTecnico ] ){
        oVistos[ idUserTecnico ] = true;
        mo._oMetal = fn_bloque( idUserTecnico, mo.tecnicoDesc, false );
      }
    }

    const aSinManoObra: any[] = [];

    for( const m of this.metalFinalList ){
      const idUserTecnico = Number( m.idUserTecnico ) || 0;
      if( idUserTecnico > 0 && !oVistos[ idUserTecnico ] ){
        oVistos[ idUserTecnico ] = true;
        aSinManoObra.push( fn_bloque( idUserTecnico, m.tecnicoDesc || 'Técnico', true ) );
      }
    }

    this.aMetalEntregadoSinManoObra = aSinManoObra;
    this.bMetalEntregadoNoCubre = aFaltas.length > 0;
    this.sMetalEntregadoNoCubre = aFaltas.join( ' | ' );
  }

  // Metal entregado: Enter avanza gramos → kilataje (se abre) →
  // descripción. `el` es un input o el MatSelect del kilataje.
  fn_focusCampoMetalEntregado( el: any, bAbrir: boolean = false ): void {
    setTimeout(() => {
      el?.focus();
      if( bAbrir ){
        el?.open?.();
      }
    }, 0);
  }

  fn_agregarMetalEntregado( oMetal: any ): void {

    const oForm = oMetal.form;
    const gramos = Math.round( ( parseFloat( oForm.gramos ) || 0 ) * 10 ) / 10;

    if( !( gramos > 0 ) ){
      this.servicesGServ.showSnakbar('Los gramos deben ser mayor a 0');
      return;
    }

    if( !( Number( oForm.kilates ) > 0 ) ){
      this.servicesGServ.showSnakbar( oForm.tipo === 'plata' ? 'Selecciona la ley' : 'Selecciona el kilataje' );
      return;
    }

    const oParams: any = {
      // Autorización especial vigente: el servidor la exige para
      // escribir mientras el folio está con el encargado (analisis/029).
      ...this.oAuthEncargado,
      idTaller: this.tallerForm.idTaller,
      idSale: this.tallerForm.idSale,
      metalFinal: {
        idMetalFinal: 0,
        idUserTecnico: oMetal.idUserTecnico,
        descripcion: oForm.descripcion || '',
        tipo: oForm.tipo,
        gramos: gramos,
        kilates: oForm.kilates
      }
    };

    this.bShowSpinner = true;
    this.salesServ.CAddMetalFinal(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {
          this.servicesGServ.showAlertIA(resp, false);
          if (resp.status === 0) {
            oForm.gramos = '';
            oForm.kilates = 0;
            oForm.descripcion = '';
            this._fn_recargarTrasMetalEntregado();
          }
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error.message || 'Error al guardar el metal entregado');
          this.bShowSpinner = false;
        }
      });
  }

  fn_eliminarMetalEntregado( item: any ): void {
    this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de quitar un renglón de metal entregado por el técnico'
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: ( resp ) => {
            if( !resp ){
              return;
            }

            this.bShowSpinner = true;

            const oParams: any = {
              // Autorización especial vigente: el servidor la exige para
              // escribir mientras el folio está con el encargado (analisis/029).
              ...this.oAuthEncargado,
              idMetalFinal: item.idMetalFinal
            };

            this.salesServ.CDeleteMetalFinal(oParams)
              .subscribe({
                next: (respDel: any) => {
                  this.servicesGServ.showAlertIA(respDel, false);
                  if (respDel.status === 0) {
                    this._fn_recargarTrasMetalEntregado();
                  }
                  this.bShowSpinner = false;
                },
                error: (ex: HttpErrorResponse) => {
                  this.servicesGServ.showSnakbar(ex.error.message || 'Error al quitar el metal entregado');
                  this.bShowSpinner = false;
                }
              });
          }
        });
  }

  // Una rápida ya pagada se entrega sola en cuanto su técnico cubre lo
  // capturado: ahí cambia el folio completo, no solo esta lista.
  private _fn_recargarTrasMetalEntregado(): void {
    if( this.bRapida ){
      this.fn_getTallerData( this.tallerForm.idTaller );
    }else{
      this.fn_loadMetalEntregado();
    }
  }

  //#endregion MÉTODOS DE METAL ENTREGADO POR EL TÉCNICO

  //#region ADVERTENCIA DE "PONER METAL" (analisis/044)

  fn_loadAlertaMetalSucursal(): void {

    if( !this.bAlertaMetalSucursalAplica ){
      this._sAlertaMetalSucursal = '';
      return;
    }

    this.salesServ.CGetTallerAlertaMetalSucursal({ idTaller: this.tallerForm.idTaller })
      .subscribe({
        next: (resp: ResponseGet) => {
          this._sAlertaMetalSucursal = resp.status === 0 && resp.data && !resp.data.bAlcanza
            ? ( resp.data.mensaje || '' )
            : '';
        },
        error: () => {}
      });
  }

  //#endregion

  openMetalClienteImagesDialog(item: any) {
    let OParams: any = {
      idMetalCliente: item.idMetalCliente
    }

      this.servicesGServ.showModalWithParams( MetalClienteImagesComponent, OParams, '900px')
      .afterClosed().subscribe({
        next: ( resp ) =>{
          this.getTallerMetalesCliente( this.tallerForm.idTaller );
        }
    });
  }

  openTallerHeaderImagesDialog() {
    let OParams: any = {
      idTaller: this.tallerForm.idTaller,
      bSoloLectura: this.bCancelado
    }

      this.servicesGServ.showModalWithParams( TallerHeaderImagesComponent, OParams, '900px')
      .afterClosed().subscribe({
        next: ( resp ) =>{
          // Recargar el conteo de imágenes después de cerrar el diálogo
          this.fn_loadTallerHeaderImagesCount(this.tallerForm.idTaller);
        }
    });
  }

  fn_loadTallerHeaderImagesCount(idTaller: number) {
    const oParams: any = {
      idTaller: idTaller
    };
    this.salesServ.getMetalClienteImages(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {
          if (resp.status === 0) {
            const imagesArray = resp.data.imagesDetail || [];
            this.tallerForm.headerImagesCount = imagesArray.length;
          }
        },
        error: (ex: HttpErrorResponse) => {
          // Silenciosamente ignorar errores en el conteo
          this.tallerForm.headerImagesCount = 0;
        }
      });
  }

  // ── BORRADOR INTERNO (analisis/041) ───────────────────────────
  // Al abrir para crear ya existe un taller en el servidor (estatus 1,
  // bInterno). El folio de verdad se gasta solo con "Crear cotización",
  // "Crear pedido de taller" o "Crear Rápida". Su folio no se muestra en
  // ningún lado, ni en mensajes.

  fn_crearInterno(): void {

    this.bShowSpinner = true;

    this.salesServ.CCrearTallerInterno({ bRapida: this.bRapida ? 1 : 0, bTrabajoInterno: this.bTrabajoInterno ? 1 : 0 })
      .subscribe({
        next: (resp: ResponseGet) => {
          this.bShowSpinner = false;

          if (resp.status === 0 && resp.data?.idTaller > 0) {

            // Se cerró mientras se creaba: nadie lo va a usar.
            if (this._bModalCerrado) {
              this.salesServ.CDescartarTallerInterno(resp.data.idTaller).subscribe({ next: () => {}, error: () => {} });
              return;
            }

            this.tallerForm.idTaller = resp.data.idTaller;
            this.tallerForm.idSale = resp.data.idSale;
            this.tallerForm.idTallerStatus = 1;
            this.tallerForm.headerImagesCount = 0;
            this.bInterno = true;

            // Trabajo interno: el cliente es siempre Violeta interno.
            if (this.bTrabajoInterno) {
              this.tallerForm.idCustomer = resp.data.idCustomer || 0;
              this.tallerForm.customerDesc = resp.data.sCliente || 'VIOLETA INTERNO';
              this.tallerForm.customerResp = '';
            }
            return;
          }

          this.servicesGServ.showSnakbar(resp.message || 'No se pudo abrir la captura.');
          this.fn_closeDialog();
        },
        error: (ex: HttpErrorResponse) => {
          this.bShowSpinner = false;
          this.servicesGServ.showSnakbar(ex.error?.message || 'No se pudo abrir la captura.');
          this.fn_closeDialog();
        }
      });

  }

  // destino: 'COTIZACION' (Crear cotización) o 'PEDIDO' (Crear pedido de
  // taller / Crear Rápida). Los datos obligatorios del encabezado se
  // piden aquí, no para poder ver las secciones.
  fn_convertirInterno( sDestino: 'COTIZACION' | 'PEDIDO' ): void {

    if (String(this.tallerForm.descripcion || '').trim().length == 0 || this.tallerForm.idSeller_idUser == 0 || this.tallerForm.idCustomer == 0) {
      this.servicesGServ.showSnakbar('Debe completar los campos requeridos: Vendedor, Cliente y Descripción');
      return;
    }

    // Toda rápida lleva importe: se marca entregada cuando caja cobra su
    // saldo, y sin importe no habría nada que cobrar.
    if (this.bRapida) {
      this.fn_calcularTotalTaller();
      if (!( Math.round( ( Number( this.totalTaller ) || 0 ) * 100 ) / 100 > 0 )) {
        this.servicesGServ.showSnakbar('La orden rápida debe tener importe: captura la mano de obra o lo que lleve antes de generarla.');
        return;
      }
    }

    // Igual que hoy: el pedido de taller pregunta antes (mueve las
    // refacciones), la cotización y la rápida no.
    if (sDestino === 'PEDIDO' && !this.bRapida) {
      this.servicesGServ.showDialog('¿Estás seguro?'
          , 'Se va a crear el pedido de taller'
          , '¿Desea continuar?'
          , 'Si', 'No')
          .afterClosed().subscribe({
            next: (resp) => {
              if (resp) {
                this._fn_convertirInterno(sDestino);
              }
            }
          });
      return;
    }

    this._fn_convertirInterno(sDestino);

  }

  private _fn_convertirInterno( sDestino: 'COTIZACION' | 'PEDIDO' ): void {

    this.fn_calcularTotalTaller();

    const oParams: any = {
      idTaller: this.tallerForm.idTaller,
      destino: sDestino,
      idSeller_idUser: this.tallerForm.idSeller_idUser,
      idCustomer: this.tallerForm.idCustomer,
      descripcion: this.tallerForm.descripcion,
      fechaIngreso: this.fn_fechaAISO( this.tallerForm.fechaIngreso ),
      fechaPrometidaEntrega: this.tallerForm.fechaPrometidaEntrega,
      precioTotal: this.totalTaller
    };

    this.bShowSpinner = true;

    this.salesServ.CConvertirTallerInterno(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {

          if (resp.status === 0) {

            this.tallerForm.idSale = resp.data.idSale;
            this.tallerForm.idTallerStatus = resp.data.idTallerStatus;
            this.bInterno = false;

            // La rápida nace pendiente de entrega y saca de una vez el
            // ticket de la joyería y el de cada técnico. El pedido de
            // taller directo no imprime nada.
            if (this.bRapida) {
              this.servicesGServ.showSnakbar( this.fn_printTicketsRapida()
                ? 'Orden rápida generada: queda pendiente de entrega.'
                : 'Orden rápida generada, pero no hay impresora seleccionada: los tickets no salieron.' );
            } else if (sDestino === 'COTIZACION') {
              // La cotización solo saca el ticket del cliente.
              this.servicesGServ.showSnakbar( this.fn_printTicketCotizacion()
                ? resp.message
                : resp.message + ' No hay impresora seleccionada: el ticket del cliente no salió.' );
            } else {
              this.servicesGServ.showSnakbar( resp.message );
            }

            this.fn_getTallerData(this.tallerForm.idTaller);
            return;
          }

          this.bShowSpinner = false;
          this.servicesGServ.showSnakbar(resp.message || 'No se pudo crear el folio');

          // El borrador ya no existe (lo limpió la depuración de un día).
          if (resp.data?.bCapturaExpirada) {
            this._bModalCerrado = true;
            this.fn_closeDialog();
          }
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error?.message || 'No se pudo crear el folio');
          this.bShowSpinner = false;
        }
      });

  }

  // ── "CREAR TRABAJO INTERNO" (analisis/052) ────────────────────
  // Solo pide la descripción. Firman dos personas distintas, cada una
  // con su código o rostro: primero el encargado de taller y después el
  // encargado de sucursal. Si cualquiera cancela no se crea nada. Con las
  // dos firmas el borrador pasa a Pedido con folio TALLI.
  fn_crearTrabajoInterno(): void {

    if (String(this.tallerForm.descripcion || '').trim().length == 0) {
      this.servicesGServ.showSnakbar('Debe capturar la descripción del trabajo interno');
      return;
    }

    if (this.bShowActionAuthorization) {
      return;
    }

    this._fn_pedirFirma('tall_AceptarComoEncargado', 'Firma del encargado de taller', ( idUserTaller: number ) => {
      this._fn_pedirFirma('tall_FirmarComoEncargadoSucursal', 'Firma del encargado de sucursal', ( idUserSucursal: number ) => {

        if (idUserTaller === idUserSucursal) {
          this.servicesGServ.showSnakbar('Las dos firmas deben ser de personas distintas.');
          return;
        }

        this._fn_convertirTrabajoInterno( idUserTaller, idUserSucursal );
      });
    });

  }

  // Una firma con el modal de autorización. Solo sigue si alguien firmó.
  private _fn_pedirFirma( sAccion: string, sTitulo: string, fnSiguiente: ( idUser: number ) => void ): void {

    this.bShowActionAuthorization = true;
    const paramsMDL: any = { actionName: sAccion, bShowAlert: false, sTitulo };

    this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
      .afterClosed().subscribe({
        next: ( auth_idUser ) => {
          this.bShowActionAuthorization = false;
          if ( auth_idUser ) {
            fnSiguiente( Number( auth_idUser ) );
          }
        }
      });

  }

  private _fn_convertirTrabajoInterno( idUserTaller: number, idUserSucursal: number ): void {

    const oParams: any = {
      idTaller: this.tallerForm.idTaller,
      destino: 'INTERNO',
      descripcion: this.tallerForm.descripcion,
      fechaIngreso: this.fn_fechaAISO( this.tallerForm.fechaIngreso ),
      auth_idUserTaller: idUserTaller,
      auth_idUserSucursal: idUserSucursal
    };

    this.bShowSpinner = true;

    this.salesServ.CConvertirTallerInterno(oParams)
      .subscribe({
        next: (resp: ResponseGet) => {

          if (resp.status === 0) {
            this.tallerForm.idSale = resp.data.idSale;
            this.tallerForm.idTallerStatus = resp.data.idTallerStatus;
            this.bInterno = false;
            this.servicesGServ.showSnakbar( resp.message );
            this.fn_getTallerData(this.tallerForm.idTaller);
            return;
          }

          this.bShowSpinner = false;
          this.servicesGServ.showSnakbar(resp.message || 'No se pudo crear el trabajo interno');

          if (resp.data?.bCapturaExpirada) {
            this._bModalCerrado = true;
            this.fn_closeDialog();
          }
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error?.message || 'No se pudo crear el trabajo interno');
          this.bShowSpinner = false;
        }
      });

  }

  // ¿El borrador ya tiene algo? Cualquier campo del encabezado (la fecha
  // de ingreso no cuenta: se llena sola), algún renglón de sección o
  // alguna foto.
  private fn_hayCapturaInterna(): boolean {

    const f = this.tallerForm;

    const bEncabezado = Number( f.idSeller_idUser ) > 0
      || Number( f.idCustomer ) > 0
      || String( f.sellerDesc || '' ).trim().length > 0
      || String( f.customerDesc || '' ).trim().length > 0
      || String( f.descripcion || '' ).trim().length > 0
      || !!f.fechaPrometidaEntrega
      || Number( f.manoObraPrecio ) > 0;

    const bSecciones = [
      this.refaccionesList,
      this.serviciosExternosList,
      this.metalAgranelList,
      this.metalClienteList,
      this.metalFinalList,
      this.manoObraList
    ].some( a => ( a || [] ).length > 0 );

    return bEncabezado || bSecciones || Number( f.headerImagesCount ) > 0;
  }

  // Único camino de cierre: botón, Esc y clic fuera. Un folio real cierra
  // como siempre. Un borrador se descarta; si tiene algo capturado, antes
  // se pregunta.
  fn_cerrarModal(): void {

    if (this._bConfirmandoCierre) {
      return;
    }

    if (!this.bInterno) {
      this._bModalCerrado = true;
      this.fn_closeDialog();
      return;
    }

    if (!this.fn_hayCapturaInterna()) {
      this._fn_descartarYCerrar();
      return;
    }

    this._bConfirmandoCierre = true;

    this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Se perderá lo capturado'
        , '¿Cerrar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: (resp) => {
            this._bConfirmandoCierre = false;
            if (resp) {
              this._fn_descartarYCerrar();
            }
          }
        });

  }

  // Se cierra sin esperar al servidor ni avisar si falla: lo que quede lo
  // recoge la limpieza de un día.
  private _fn_descartarYCerrar(): void {

    const idTaller = Number( this.tallerForm.idTaller ) || 0;

    if (idTaller > 0) {
      this.salesServ.CDescartarTallerInterno(idTaller).subscribe({ next: () => {}, error: () => {} });
    }

    // bInterno se queda prendido: el título no debe cambiar al folio
    // durante la animación de cierre.
    this._bModalCerrado = true;
    this.fn_closeDialog();

  }

  // ── ÓRDENES RÁPIDAS (analisis/031) ────────────────────────────
  fn_createTallerOrder() {
    this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de convertir este taller en un pedido'
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: (resp) => {
            if (resp) {
              this.bShowSpinner = true;

              // Calcular el total del taller
              this.fn_calcularTotalTaller();

              const oParams: any = {
                idTaller: this.tallerForm.idTaller,
                idTallerStatus: 2,
                precioTotal: this.totalTaller,
                idUser: this.idUserLogON
              };

              this.salesServ.CUpdateTallerStatus(oParams)
                .subscribe({
                  next: (respUpdate: ResponseDB_CRUD) => {
                    if (respUpdate.status === 0) {
                      this.servicesGServ.showSnakbar('Pedido de taller creado correctamente');
                      this.tallerForm.idTallerStatus = 2;
                      if ((respUpdate as any).data?.idSale) {
                        this.tallerForm.idSale = (respUpdate as any).data.idSale;
                      }
                      // Cliente + taller + un ticket por técnico (analisis/030)
                      this.fn_printTicketsPedido();
                      this.fn_loadAlertaMetalSucursal();
                    } else {
                      this.servicesGServ.showSnakbar('Error al crear el pedido de taller');
                    }
                    this.bShowSpinner = false;
                  },
                  error: (ex: HttpErrorResponse) => {
                    this.servicesGServ.showSnakbar(ex.error.message || 'Error al crear pedido de taller');
                    this.bShowSpinner = false;
                  }
                });
            }
          }
        });
  }

  fn_assignTallerOrder() {

    if (!this.bShowActionAuthorization) {
      this.bShowActionAuthorization = true;
      var paramsMDL: any = { actionName: 'tall_AssignOrder', bShowAlert: false };
      this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
      .afterClosed().subscribe({
        next: ( auth_idUser ) =>{
          this.bShowActionAuthorization = false;
          if( auth_idUser ){
            this._fn_assignTallerOrder();
          }
        }
      });
    }

  }

  // Asignar ya no mueve metal ni se bloquea (analisis/044). Antes de
  // confirmar se pregunta al servidor si a la sucursal le alcanza el fino
  // para "Poner metal": si no, la confirmación lo dice y quien asigna
  // decide si sigue.
  _fn_assignTallerOrder() {

    this.bShowSpinner = true;

    this.salesServ.CGetTallerAlertaMetalSucursal({ idTaller: this.tallerForm.idTaller })
      .subscribe({
        next: (resp: ResponseGet) => {
          this.bShowSpinner = false;
          this._fn_confirmarAsignacion( resp.status === 0 && resp.data && !resp.data.bAlcanza ? resp.data : null );
        },
        error: () => {
          this.bShowSpinner = false;
          this._fn_confirmarAsignacion( null );
        }
      });
  }

  private _fn_confirmarAsignacion( oAlerta: any ) {

    let oDialogo;

    if( oAlerta ){

      const aMetales: string[] = [];
      if( oAlerta.oro?.faltante > 0 ){ aMetales.push('oro fino'); }
      if( oAlerta.plata?.faltante > 0 ){ aMetales.push('plata fina'); }

      oDialogo = this.servicesGServ.showDialog('Advertencia'
        , `La sucursal no tiene ${ aMetales.join(' ni ') } suficiente para lo que va a poner en este folio. ${ oAlerta.mensaje }`
        , '¿Asignar de todos modos?'
        , 'Si', 'No', '480px');

    }else{

      oDialogo = this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de asignar este pedido de taller'
        , '¿Desea continuar?'
        , 'Si', 'No');

    }

    oDialogo.afterClosed().subscribe({
          next: (resp) => {
            if (resp) {
              this.bShowSpinner = true;

              const oParams: any = {
                idTaller: this.tallerForm.idTaller,
                idTallerStatus: 3,
                precioTotal: this.totalTaller,
                idUser: this.idUserLogON
              };

              this.salesServ.CUpdateTallerStatus(oParams)
                .subscribe({
                  next: (respUpdate: ResponseDB_CRUD) => {
                    if (respUpdate.status === 0) {
                      this.tallerForm.idTallerStatus = 3;
                      // Al asignar sale el ticket de cada técnico del folio:
                      // si al crear el pedido todavía no había técnico, este
                      // es el momento en que ese papel se imprime
                      // (analisis/030). Sin impresora se avisa, no se calla.
                      this.servicesGServ.showSnakbar( this.fn_printTicketsTecnicos()
                        ? 'Pedido de taller asignado: se imprimió el ticket de cada técnico.'
                        : 'Pedido de taller asignado, pero no hay impresora seleccionada: los tickets de los técnicos no salieron.' );
                      this.fn_insertFirmaStatus(3);
                      // Ya asignado no se advierte nada del metal.
                      this.fn_loadAlertaMetalSucursal();
                    } else {
                      this.servicesGServ.showAlertIA(respUpdate);
                    }
                    this.bShowSpinner = false;
                  },
                  error: (ex: HttpErrorResponse) => {
                    this.servicesGServ.showSnakbar(ex.error.message || 'Error al asignar pedido de taller');
                    this.bShowSpinner = false;
                  }
                });
            }
          }
        });
  }

  // El técnico termina y manda el folio a revisión del encargado
  // (analisis/029). Antes este botón saltaba directo a
  // Finalizado/Mostrador; ahora ese paso solo lo da el encargado al
  // aceptar, y el servidor rechaza el salto.
  fn_pasarAEncargado() {

    this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de mandar este folio al encargado de taller para su revisión'
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: (resp) => {
            if (resp) {
              this.bShowSpinner = true;

              const oParams: any = {
                idTaller: this.tallerForm.idTaller,
                idTallerStatus: 8,
                precioTotal: this.totalTaller,
                idUser: this.idUserLogON
              };

              this.salesServ.CUpdateTallerStatus(oParams)
                .subscribe({
                  next: (respUpdate: ResponseDB_CRUD) => {
                    if (respUpdate.status === 0) {
                      this.servicesGServ.showSnakbar('Folio enviado al encargado de taller');
                      this.tallerForm.idTallerStatus = 8;
                      // La firma del estatus queda pendiente igual que en
                      // los demás pasos; el encargado la aprueba al aceptar.
                      this.fn_insertFirmaStatus(8);
                      this.fn_getEncargadosByTaller();
                      // Con el encargado se captura el metal que entregó
                      // cada técnico (analisis/044).
                      this.fn_loadMetalEntregado();
                    } else {
                      this.servicesGServ.showAlertIA(respUpdate);
                    }
                    this.bShowSpinner = false;
                  },
                  error: (ex: HttpErrorResponse) => {
                    this.servicesGServ.showSnakbar(ex.error.message || 'Error al mandar el folio al encargado');
                    this.bShowSpinner = false;
                  }
                });
            }
          }
        });
  }

  //#region ACEPTACIÓN Y RECHAZO DEL ENCARGADO (analisis/029)

  /** Quiénes son los encargados de la sucursal DEL FOLIO. */
  fn_getEncargadosByTaller(): void {

    this.salesServ.CGetEncargadosByTaller({ idTaller: this.tallerForm.idTaller })
      .subscribe({
        next: (resp: ResponseGet) => {
          if (resp.status === 0) {
            this.aEncargados    = resp.data.rows || [];
            this.bSinEncargado  = !!resp.data.bSinEncargado;
            this.bSoyEncargado  = !!resp.data.bSoyEncargado;
            // En un trabajo interno el encargado es el de sucursal.
            this.sEncargado       = resp.data.sEncargado || 'encargado de taller';
            this.sAccionEncargado = resp.data.sAccionEncargado || 'tall_AceptarComoEncargado';
          }
        },
        error: () => {
          // Sin el dato se asume lo más restrictivo: no soy encargado.
          this.aEncargados   = [];
          this.bSinEncargado = false;
          this.bSoyEncargado = false;
        }
      });

  }

  /**
   * Pide la autorización especial de tall_AceptarComoEncargado y ejecuta
   * la acción con el id de quien autorizó. Si quien está en pantalla ya
   * es encargado de la sucursal, no se pide nada.
   */
  private fn_conAutorizacionEncargado( fnAccion: ( auth_idUser: number ) => void ): void {

    if (this.bSoyEncargado) {
      fnAccion(0);
      return;
    }

    if (this.bShowActionAuthorization) {
      return;
    }

    this.bShowActionAuthorization = true;
    const paramsMDL: any = { actionName: this.sAccionEncargado, bShowAlert: false };

    this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
      .afterClosed().subscribe({
        next: ( auth_idUser ) => {
          this.bShowActionAuthorization = false;
          if ( auth_idUser ) {
            // Queda vigente mientras el modal siga abierto: con ella se
            // puede además editar el folio en lugar del encargado.
            this.idUserAutorizaEncargado = Number( auth_idUser );
            fnAccion( Number( auth_idUser ) );
          }
        }
      });

  }

  /** Nombres de los encargados de la sucursal, para la banda de aviso. */
  fn_encargadosDesc(): string {
    return this.aEncargados.map( e => e.name ).join(', ');
  }

  /**
   * Candado del encabezado (analisis/029 punto 7): pide la autorización
   * especial para corregir cliente, vendedor o fecha de ingreso de un
   * folio que ya no es cotización. Queda vigente mientras el modal siga
   * abierto, igual que la del encargado, y viaja al servidor en el
   * guardado del encabezado — el candado de verdad vive allá.
   */
  fn_autorizarEdicionEncabezado(): void {

    if( this.bShowActionAuthorization ){
      return;
    }

    this.bShowActionAuthorization = true;
    const paramsMDL: any = { actionName: 'tall_EditEncabezadoBloqueado', bShowAlert: false };

    this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px' )
      .afterClosed().subscribe({
        next: ( auth_idUser ) => {
          this.bShowActionAuthorization = false;
          if( auth_idUser ){
            this.idUserAutorizaEncabezado = Number( auth_idUser );
            this.servicesGServ.showSnakbar('Autorizado: puede corregir cliente, vendedor y fecha de ingreso');
          }
        }
      });

  }

  /**
   * Fecha que se manda al servidor. El datepicker deja un Date en hora
   * local y al serializarlo a JSON se va a UTC, con lo que en México la
   * fecha se recorre un día; el servidor compara la fecha de ingreso
   * contra la guardada, así que ese corrimiento pediría autorización sin
   * que nadie hubiera cambiado nada. Se manda armada a mano.
   */
  private fn_fechaAISO( valor: any ): string {

    if( !valor ){
      return '';
    }

    if( valor instanceof Date ){
      const sMes = ( '0' + ( valor.getMonth() + 1 ) ).slice( -2 );
      const sDia = ( '0' + valor.getDate() ).slice( -2 );
      return `${ valor.getFullYear() }-${ sMes }-${ sDia }`;
    }

    return String( valor );
  }

  /** Solo pide la autorización, para poder capturar sin aceptar todavía. */
  fn_autorizarEdicionComoEncargado(): void {
    this.fn_conAutorizacionEncargado(() => {
      this.servicesGServ.showSnakbar('Autorizado: puede editar el folio en lugar del encargado');
    });
  }

  fn_aceptarComoEncargado(): void {

    // Sin el metal que el técnico entregó no se acepta (analisis/044).
    // El servidor lo vuelve a validar; aquí solo se evita el viaje.
    if (this.bMetalEntregadoNoCubre) {
      this.servicesGServ.showAlertIA({
        status: 1,
        message: `No se puede aceptar el folio: el técnico no tiene en su inventario el metal que entregó. ${ this.sMetalEntregadoNoCubre }. Corrija la captura o traspásele metal en Inventario de Metal.`
      });
      return;
    }

    this.fn_conAutorizacionEncargado(( auth_idUser: number ) => {

      this.servicesGServ.showDialog('¿Estás seguro?'
          , 'Al aceptar, el folio pasa a Finalizado/Mostrador y queda bloqueado: ya no se podrá modificar'
          , '¿Desea continuar?'
          , 'Si', 'No')
          .afterClosed().subscribe({
            next: (resp) => {
              if (!resp) return;

              this.bShowSpinner = true;

              const oParams: any = {
                idTaller: this.tallerForm.idTaller,
                precioTotal: this.totalTaller
              };
              if (auth_idUser > 0) {
                oParams.auth_idUser = auth_idUser;
              }

              this.salesServ.CAceptarTallerComoEncargado(oParams)
                .subscribe({
                  next: (respUpdate: any) => {
                    if (respUpdate.status === 0) {
                      this.servicesGServ.showSnakbar(respUpdate.message || 'Folio aceptado');
                      this.tallerForm.idTallerStatus = 4;
                      // La firma de Finalizado/Mostrador queda pendiente
                      // igual que antes: la aceptación del encargado no
                      // sustituye a la conformidad de mostrador.
                      this.fn_insertFirmaStatus(4);
                      this.fn_getTallerData(this.tallerForm.idTaller);
                    } else {
                      this.servicesGServ.showAlertIA(respUpdate);
                      // Si fue por el metal del técnico, que se vea en su subgrid.
                      this.fn_loadMetalEntregado();
                    }
                    this.bShowSpinner = false;
                  },
                  error: (ex: HttpErrorResponse) => {
                    this.servicesGServ.showSnakbar(ex.error.message || 'Error al aceptar el folio');
                    this.bShowSpinner = false;
                  }
                });
            }
          });

    });

  }

  fn_rechazarComoEncargado(): void {

    this.fn_conAutorizacionEncargado(( auth_idUser: number ) => {

      // El motivo es obligatorio y se captura en el modal de motivo que
      // ya usan la cancelación y la devolución: nada de window.prompt.
      const paramsMDL: any = {
        titulo: 'Rechazar el folio',
        mensaje: 'El folio regresa con el técnico (Asignado) para que lo corrija. El motivo queda en el historial de firmas.',
        sLabelMotivo: 'Motivo del rechazo',
        sBotonConfirmar: 'Rechazar'
      };

      this.servicesGServ.showModalWithParams( MotivoCancelacionComponent, paramsMDL, '520px')
        .afterClosed().subscribe({
          next: ( motivo: any ) => {
            if (!motivo) return;

            this.bShowSpinner = true;

            const oParams: any = {
              idTaller: this.tallerForm.idTaller,
              motivo: motivo
            };
            if (auth_idUser > 0) {
              oParams.auth_idUser = auth_idUser;
            }

            this.salesServ.CRechazarTallerComoEncargado(oParams)
              .subscribe({
                next: (respUpdate: any) => {
                  if (respUpdate.status === 0) {
                    this.servicesGServ.showSnakbar(respUpdate.message || 'Folio rechazado: regresó con el técnico');
                    this.idUserAutorizaEncargado = 0;
                    this.fn_getTallerData(this.tallerForm.idTaller);
                  } else {
                    this.servicesGServ.showAlertIA(respUpdate);
                  }
                  this.bShowSpinner = false;
                },
                error: (ex: HttpErrorResponse) => {
                  this.servicesGServ.showSnakbar(ex.error.message || 'Error al rechazar el folio');
                  this.bShowSpinner = false;
                }
              });
          }
        });

    });

  }

  //#endregion

  fn_deliverTallerOrder() {

    if (!this.bShowActionAuthorization) {
      this.bShowActionAuthorization = true;
      var paramsMDL: any = { actionName: 'tall_DeliverOrder', bShowAlert: false };
      this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
      .afterClosed().subscribe({
        next: ( auth_idUser ) =>{
          this.bShowActionAuthorization = false;
          if( auth_idUser ){
            this._fn_deliverTallerOrder(auth_idUser);
          }
        }
      });
    }

  }

  _fn_deliverTallerOrder(auth_idUser: any) {
    this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Está a punto de marcar este pedido como entregado'
        , '¿Desea continuar?'
        , 'Si', 'No')
        .afterClosed().subscribe({
          next: (resp) => {
            if (resp) {
              this.bShowSpinner = true;

              const oParams: any = {
                idTaller: this.tallerForm.idTaller,
                idTallerStatus: 5,
                precioTotal: this.totalTaller,
                idUser: this.idUserLogON,
                auth_idUser: auth_idUser
              };

              this.salesServ.CUpdateTallerStatus(oParams)
                .subscribe({
                  next: (respUpdate: any) => {
                    if (respUpdate.status === 0) {
                      this.servicesGServ.showSnakbar('Pedido de taller entregado correctamente');
                      this.tallerForm.idTallerStatus = 5;
                      this.tallerForm.fechaEntrega = respUpdate.data.fechaEntrega;
                      // El ticket del cliente NO sale aquí: la entrega
                      // queda con la firma pendiente, y el papel es el
                      // comprobante de una entrega ya aprobada. Sale al
                      // aprobarse la firma (_fn_openFirmaModal).
                      this.fn_insertFirmaStatus(5);
                    } else {
                      this.servicesGServ.showSnakbar('Error al entregar el pedido de taller');
                    }
                    this.bShowSpinner = false;
                  },
                  error: (ex: HttpErrorResponse) => {
                    this.servicesGServ.showSnakbar(ex.error.message || 'Error al entregar pedido de taller');
                    this.bShowSpinner = false;
                  }
                });
            }
          }
        });
  }

  /**
   * Desbloquear un folio (analisis/029): regresarlo a un estatus previo
   * con autorización especial y motivo. Solo desde Finalizado/Mostrador;
   * un folio entregado ya no se toca y el servidor lo rechaza.
   */
  fn_regresarEstatus(): void {

    if (this.bShowActionAuthorization) {
      return;
    }

    this.bShowActionAuthorization = true;
    const paramsMDL: any = { actionName: 'tall_DesbloquearTaller', bShowAlert: false };

    this.servicesGServ.showModalWithParams(ActionAuthorizationComponent, paramsMDL, '400px')
      .afterClosed().subscribe({
        next: (auth_idUser) => {
          this.bShowActionAuthorization = false;
          if (!auth_idUser) return;

          const dialogRef = this.dialog.open(TallerFirmaModalComponent, {
            data: {
              idTaller: this.tallerForm.idTaller,
              currentStatus: this.tallerForm.idTallerStatus,
              bRegresarEstatus: true,
              bRegresoAPedido: true,
              aEstatusDestino: this.aEstatusRegreso
            },
            disableClose: true
          });

          dialogRef.afterClosed().subscribe((result: any) => {
            if (result) {
              this._fn_procesarRegresarEstatus(Number(auth_idUser), result.targetStatus, result.comentario);
            }
          });
        }
      });

  }

  _fn_procesarRegresarEstatus(auth_idUser: number, targetStatus: number, motivo: string): void {

    this.bShowSpinner = true;

    const oParams: any = {
      idTaller: this.tallerForm.idTaller,
      idTallerStatus: targetStatus,
      motivo: motivo,
      auth_idUser: auth_idUser
    };

    // El servidor hace todo en una transacción: reversa metal final y
    // destajo, deja el estatus destino y registra quién autorizó.
    this.salesServ.CRegresarEstatusTaller(oParams)
      .subscribe({
        next: (respUpdate: any) => {
          if (respUpdate.status === 0) {
            this.servicesGServ.showSnakbar(respUpdate.message || 'Folio desbloqueado');
            this.idUserAutorizaEncargado = 0;
            this.fn_getTallerData(this.tallerForm.idTaller);
          } else {
            this.servicesGServ.showAlertIA(respUpdate);
          }
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error.message || 'Error al regresar el estatus');
          this.bShowSpinner = false;
        }
      });
  }

  /**
   * Reabrir una garantía entregada (analisis/034): la pieza regresó otra
   * vez. Pide la autorización especial y el motivo; el folio vuelve a
   * Pedido de taller en una vuelta nueva, en blanco. Lo de la vuelta que
   * se cierra queda en consulta y no se reversa nada.
   */
  fn_reabrirGarantia(): void {

    if (this.bShowActionAuthorization) {
      return;
    }

    this.bShowActionAuthorization = true;
    const paramsMDL: any = { actionName: 'tall_ReabrirGarantia', bShowAlert: false };

    this.servicesGServ.showModalWithParams(ActionAuthorizationComponent, paramsMDL, '400px')
      .afterClosed().subscribe({
        next: (auth_idUser) => {
          this.bShowActionAuthorization = false;
          if (!auth_idUser) return;

          const paramsMotivo: any = {
            titulo: 'Reabrir garantía',
            mensaje: `El folio regresa a Pedido de taller en la vuelta ${ Number( this.tallerForm.iVueltaActual ) + 1 }, en blanco. `
              + 'Lo de esta vuelta queda en consulta y no se reversa nada. Si quedó saldo pendiente, pasa a la vuelta nueva.',
            sLabelMotivo: 'Motivo de la reapertura',
            sBotonConfirmar: 'Reabrir'
          };

          this.servicesGServ.showModalWithParams( MotivoCancelacionComponent, paramsMotivo, '520px')
            .afterClosed().subscribe({
              next: ( motivo: any ) => {
                if (!motivo) return;
                this._fn_procesarReabrirGarantia( Number( auth_idUser ), motivo );
              }
            });
        }
      });
  }

  _fn_procesarReabrirGarantia(auth_idUser: number, motivo: string): void {

    this.bShowSpinner = true;

    const oParams: any = {
      idTaller: this.tallerForm.idTaller,
      motivo: motivo,
      auth_idUser: auth_idUser
    };

    this.salesServ.CReabrirGarantiaTaller(oParams)
      .subscribe({
        next: (resp: any) => {
          if (resp.status === 0) {
            this.servicesGServ.showSnakbar(resp.message || 'Garantía reabierta');
            this.fn_getTallerData(this.tallerForm.idTaller);
          } else {
            this.servicesGServ.showAlertIA(resp);
          }
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error.message || 'Error al reabrir la garantía');
          this.bShowSpinner = false;
        }
      });
  }

  fn_devolutionTallerOrder(): void {
    if (!this.bShowActionAuthorization) {
      this.bShowActionAuthorization = true;
      var paramsMDL: any = { actionName: 'tall_DevolutionClient', bShowAlert: false };
      this.servicesGServ.showModalWithParams(ActionAuthorizationComponent, paramsMDL, '400px')
        .afterClosed().subscribe({
          next: (auth_idUser) => {
            this.bShowActionAuthorization = false;
            if (auth_idUser) {
              const dialogRef = this.dialog.open(TallerFirmaModalComponent, {
                data: { idTaller: this.tallerForm.idTaller, idTallerStatus: 6, bDevolucion: true },
                disableClose: true
              });
              dialogRef.afterClosed().subscribe((result: any) => {
                if (result) {
                  this._fn_procesarDevolucion(auth_idUser, result.comentario);
                }
              });
            }
          }
        });
    }
  }

  _fn_procesarDevolucion(auth_idUser: number, motivo: string): void {
    this.bShowSpinner = true;
    const oParamsStatus: any = {
      idTaller: this.tallerForm.idTaller,
      idTallerStatus: 6,
      precioTotal: this.totalTaller,
      idUser: this.idUserLogON
    };
    this.salesServ.CUpdateTallerStatus(oParamsStatus)
      .subscribe({
        next: (respUpdate: any) => {
          if (respUpdate.status === 0) {
            this.salesServ.CInsertUpdateTallerFirma({
              idFirma: 0,
              idTaller: this.tallerForm.idTaller,
              idTallerStatus: 6,
              idUserCreate: this.idUserLogON,
              firma: 1,
              idUserFirma: auth_idUser,
              comentario: motivo
            }).subscribe({ next: () => {}, error: () => {} });
            this.servicesGServ.showSnakbar('Devolución registrada correctamente');
            this.tallerForm.idTallerStatus = 6;
          } else {
            this.servicesGServ.showSnakbar(respUpdate.message || 'Error al registrar la devolución');
          }
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          this.servicesGServ.showSnakbar(ex.error.message || 'Error al registrar la devolución');
          this.bShowSpinner = false;
        }
      });
  }

  fn_reInsertFirmaStatusWithAuth( idTallerStatus: number ): void {

    if (!this.bShowActionAuthorization) {
      this.bShowActionAuthorization = true;
      const actionMap: any = { 3: 'tall_AssignOrder', 4: 'tall_FinalizeOrder', 5: 'tall_DeliverOrder' };
      var paramsMDL: any = { actionName: actionMap[idTallerStatus] || 'tall_AssignOrder', bShowAlert: false };
      this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
      .afterClosed().subscribe({
        next: ( auth_idUser ) =>{
          this.bShowActionAuthorization = false;
          if( auth_idUser ){
            this.fn_insertFirmaStatus( idTallerStatus );
            // Re-Asignar: el folio vuelve con los técnicos, así que su
            // ticket sale de nuevo, igual que al asignar.
            if( Number( idTallerStatus ) === 3 && !this.fn_printTicketsTecnicos() ){
              this.servicesGServ.showSnakbar('No hay impresora seleccionada: los tickets de los técnicos no salieron.');
            }
          }
        }
      });
    }

  }

  fn_insertFirmaStatus( idTallerStatus: number ): void {
    this.salesServ.CInsertUpdateTallerFirma({
      idFirma: 0,
      idTaller: this.tallerForm.idTaller,
      idTallerStatus,
      idUserCreate: this.idUserLogON
    }).subscribe({
      next: (r: any) => {
        this.oFirmaStatus = { firma: 0, idFirma: r.insertID, idTallerStatus, comentario: '', userFirmaDesc: '' };
      }
    });
  }

  fn_openFirmaModal(): void {

    if (!this.bShowActionAuthorization) {
      this.bShowActionAuthorization = true;
      const actionMap: any = { 3: 'tall_FirmaAsignado', 4: 'tall_FirmaFinalizado', 5: 'tall_FirmaEntregado' };
      var paramsMDL: any = { actionName: actionMap[this.tallerForm.idTallerStatus] || 'tall_FirmaAsignado', bShowAlert: false };
      this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
      .afterClosed().subscribe({
        next: ( auth_idUser ) =>{
          this.bShowActionAuthorization = false;
          if( auth_idUser ){
            this._fn_openFirmaModal();
          }
        }
      });
    }

  }

  _fn_openFirmaModal(): void {
    const dialogRef = this.dialog.open(TallerFirmaModalComponent, {
      data: {
        idFirma: this.oFirmaStatus?.idFirma || 0,
        idTaller: this.tallerForm.idTaller,
        idTallerStatus: this.tallerForm.idTallerStatus,
        idUserLogON: this.idUserLogON
      },
      disableClose: true
    });
    dialogRef.afterClosed().subscribe((result: any) => {
      if (result) {
        this.oFirmaStatus = {
          ...this.oFirmaStatus,
          firma: result.firma,
          comentario: result.comentario,
          firmaDesc: result.firma === 1 ? 'Aprobado' : 'Rechazado',
          userFirmaDesc: ''
        };

        // El ticket del cliente es el comprobante de la entrega, así que
        // sale cuando la entrega queda APROBADA, no al mover el estatus:
        // una firma rechazada no entrega nada.
        if( result.firma === 1
            && Number( this.tallerForm.idTallerStatus ) === 5
            && this.selectPrinter?.idPrinter > 0 ){
          this.printTicketServ.printTicketTaller(
            'TallerHeader', this.tallerForm.idTaller, this.selectPrinter.idPrinter, 1, true, true, 'CLIENTE');
        }
      }
    });
  }

  fn_openFirmaHistorialModal(): void {
    this.dialog.open(TallerFirmaHistorialModalComponent, {
      data: {
        idTaller: this.tallerForm.idTaller,
        idSale: this.tallerForm.idSale
      },
      maxWidth: '960px',
      width: '90vw'
    });
  }

  fn_openResponsablesDevolucion(): void {
    this.dialog.open(TallerResponsablesDevolucionModalComponent, {
      data: {
        idTaller: this.tallerForm.idTaller,
        totalTaller: this.totalTaller
      },
      disableClose: false,
      maxWidth: '820px',
      width: '95vw'
    });
  }

  //#endregion MÉTODOS DE ACTIVO DEL CLIENTE

  //#region MÉTODOS DEL FRONT

  editRefaccionGrid( item: any ){

    this.refaccionTipo = item.idProduct > 0 ? 'producto' : 'porDefinir'; // 'producto' o 'porDefinir'

    this.refaccionForm = {
      tipo: this.refaccionTipo,
      idRefaccion: item.idRefaccion,
      idProduct: item.idProduct,
      productDesc: item.productDesc,
      cantidad: parseInt(item.cantidad, 10) || 1,
      precio: this._fn_precioParaCaptura( item.precio ),
      costo: parseFloat(item.costo),
      catInventary: this.fn_num( item.catInventary ),
      idProductOriginal: Number(item.idProduct) || 0,
      nFueraPropio: Number(item.bAfectoInventario) === 1 ? this.fn_num( item.cantidad ) : 0
    };
    // Abrir el form para que el usuario vea los datos cargados y pueda modificar
    this.bShowRefaccionForm = true;
  }

  editServicioExternoGrid( item: any ){

    this.servicioExternoForm = {
      idServicioExternoDetalle: item.idServicioExternoDetalle,
      idServicioExterno: item.idServicioExterno,
      servicioExternoDesc: item.servicioExtName,
      cantidad: parseFloat(item.cantidad),
      precio: parseFloat(item.precio),
      costo: parseFloat(item.costo)
    };
    // Abrir el form para que el usuario vea los datos cargados y pueda modificar
    this.bShowServicioExternoForm = true;

    // El servicio ya viene puesto: lo que se corrige es el precio.
    this.fn_focusYSelecciona( () => this.servicioExternoPrecioInput );
  }

  fn_closeDialog(data?: any): void {
    this.dialogRef.close(data);
  }

  fn_cancel() {
    this.fn_cerrarModal();
  }

  //--------------------------------------------------------------------------
    // MÉTODOS PARA COMBO DE ÁREAS

    // Combo de productos (refacción) con scroll infinito (de 10 en 10, tope de 100) y
    // pie con página y total (regla de combos, analisis/046).
    readonly oCbxProducts = new ComboPaginado(
      ( start, limit ) => this.productsServ.CCbxGetProductsCombo( { iOption: 2, search: this.refaccionForm.productDesc, start, limit } )
      , () => {}
      , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
    );

    // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
    get cbxProducts(): any[] {
      return this.oCbxProducts.aItems;
    }
    set cbxProducts( aValor: any[] ) {
      if( !aValor || aValor.length === 0 ){
        this.oCbxProducts.fn_limpiar();
      }else{
        this.oCbxProducts.aItems = aValor;
      }
    }

    cbxProducts_Search() {
      this.oCbxProducts.fn_buscar( this.refaccionForm.productDesc );
    }

    readonly fn_txtRefaccion = ( valor: any ): string => {
      if( valor === null || valor === undefined ){ return ''; }
      if( typeof valor !== 'object' ){ return String( valor ); }
      return valor.nameConcat || valor.name || '';
    };

    cbxProducts_SelectedOption( event: MatAutocompleteSelectedEvent ) {

      this.cbxProducts_Clear();

      const ODataCbx: any = event.option.value;

      // Sin existencia no se escoge (analisis/033). Si es el producto
      // del renglón que se edita, cuenta lo que él ya tiene fuera.
      const nPropio = Number(ODataCbx.idProduct) === Number(this.refaccionForm.idProductOriginal)
        ? this.fn_num( this.refaccionForm.nFueraPropio ) : 0;
      if (this.fn_num( ODataCbx.catInventary ) + nPropio <= 0) {
        this.servicesGServ.showAlert('W', 'Alerta!', `${ ODataCbx.nameConcat || ODataCbx.name }: sin existencia.`, true);
        return;
      }

      this.refaccionForm.catInventary = this.fn_num( ODataCbx.catInventary );
      this.refaccionForm.idProduct = ODataCbx.idProduct;
      // nameConcat trae "barCode - name" (mismo formato que se ve en el combo),
      // así queda visible en la lista de refacciones igual que en la búsqueda.
      this.refaccionForm.productDesc = ODataCbx.nameConcat || ODataCbx.name;
      this.refaccionForm.costo = ODataCbx.cost;
      this.refaccionForm.precio = this._fn_precioParaCaptura( ODataCbx.price );
      this.nextInputFocus( this.refaccionCantidadInput, 100);

    }

    cbxProducts_Clear(){
      this.refaccionForm.idProduct = 0;
      this.refaccionForm.catInventary = 0;
      this.refaccionForm.productDesc = '';
      this.refaccionForm.costo = '';
      this.refaccionForm.precio = '';
    }
    //--------------------------------------------------------------------------

  //#endregion MÉTODOS DE COMBOS PRODUCTOS

  //#region MÉTODOS DE COMBOS CLIENTES Y VENDEDORES

  cbxCustomers: any[] = [];

  CBXskeyup( iOption: number, txt: string ){

    let cbxKeyUp: any = {
      iOption: iOption,
      txt: txt
    }

    this.timeCBXskeyup.next( cbxKeyUp );
  }

  // Combo de clientes con scroll infinito (de 10 en 10): al llegar al
  // final de la lista se pide la siguiente página.
  readonly oCbxCustomers = new ComboPaginado(
    ( start, limit ) => this.customersServ.CCbxGetCustomersCombo( this.tallerForm.customerDesc, this.idUserLogON, start, limit )
    , ( resp, bPrimera ) => {
        this.cbxCustomers = this.oCbxCustomers.aItems;
        if( bPrimera ){
          this.tallerForm.customerResp = resp.status === 0 ? '' : resp.message;
        }
      }
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  cbxCustomers_Search() {
    this.oCbxCustomers.fn_buscar( this.tallerForm.customerDesc );
  }

  readonly fn_txtCliente = fn_textoCombo( 'name' );

  cbxCustomers_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxCustomers_Clear();

    const ODataCbx: any = event.option.value;

    this.tallerForm.idCustomer =  ODataCbx.idCustomer;
    this.tallerForm.customerDesc = ODataCbx.name;

    if (this.bRapida) {
      // En rápidas no hay F. Prometida: cliente → descripción directo.
      this.fn_closeHeaderField();
      this.nextInputFocus(this.descripcionInput, 80);
    } else {
      // Cadena de foco: cliente → fecha prometida (abre chip + abre datepicker)
      this.fn_focusHeaderField('fechaPrometida');
    }

  }

  cbxCustomers_Clear(){
    this.tallerForm.idCustomer = 0;
    this.tallerForm.customerDesc = '';
    this.tallerForm.customerResp = '';
  }

  cbxSellers: any[] = [];

  // Combo de vendedores con scroll infinito (de 10 en 10).
  readonly oCbxSellers = new ComboPaginado(
    ( start, limit ) => this.userServ.CCbxGetSellersCombo( this.tallerForm.sellerDesc, this.idUserLogON, start, limit )
    , ( resp, bPrimera ) => {
        this.cbxSellers = this.oCbxSellers.aItems;
        if( bPrimera ){
          this.tallerForm.sellerResp = resp.status === 0 ? '' : resp.message;
        }
      }
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  cbxSellers_Search() {
    this.oCbxSellers.fn_buscar( this.tallerForm.sellerDesc );
  }

  readonly fn_txtVendedor = fn_textoCombo( 'name' );

  cbxSellers_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxSellers_Clear();

    const ODataCbx: any = event.option.value;

    this.tallerForm.idSeller_idUser =  ODataCbx.idUser;
    this.tallerForm.sellerDesc = ODataCbx.name;
    this.tallerForm.sellerResp = '';

    // Cadena de foco: vendedor → cliente (abre chip + enfoca input del autocomplete)
    this.fn_focusHeaderField('customer');

  }

  cbxSellers_Clear(){
    this.tallerForm.idSeller_idUser = 0;
    this.tallerForm.sellerDesc = '';
    this.tallerForm.sellerResp = '';
  }

  /**
   * Foco al editar un renglón: además de enfocar, SELECCIONA el valor
   * que ya trae, para escribir encima sin borrarlo. Se usa en los grids
   * (mano de obra, servicios externos, metal), donde lo que se corrige
   * casi siempre es ese importe.
   *
   * Recibe una FUNCIÓN que devuelve el input, no el input: al editar
   * desde el grid el formulario todavía no está en pantalla, así que el
   * `@ViewChild` vale `undefined` en ese momento y hay que volver a
   * leerlo cuando el form ya se pintó.
   */
  private fn_focusYSelecciona( fnInput: () => ElementRef | any, time: number = 150 ) {
    setTimeout(() => {
      const ref: any = fnInput();
      const el: any = ref?.nativeElement ?? ref;
      if( el && typeof el.focus === 'function' ){
        el.focus();
        if( typeof el.select === 'function' ){
          el.select();
        }
      }
    }, time);
  }

  nextInputFocus(inputRef: ElementRef | HTMLElement | any, time: number) {
    setTimeout(() => {
      const el: HTMLElement | undefined = inputRef?.nativeElement ?? inputRef;
      if (el && typeof (el as any).focus === 'function') {
        (el as HTMLElement).focus();
        // Al llegar a un campo se selecciona lo que tenga, para escribir encima.
        // Los botones y mat-select no tienen select(): ahí solo pasa el foco.
        if (typeof (el as any).select === 'function') {
          (el as any).select();
        }
      }
    }, time);
  }



  //--------------------------------------------------------------------------

  // Combo de servicios externos con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxServiciosExternos = new ComboPaginado(
    ( start, limit ) => this.salesServ.CCbxGetServiciosExternosCombo( this.servicioExternoForm.servicioExternoDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxServiciosExternos(): any[] {
    return this.oCbxServiciosExternos.aItems;
  }
  set cbxServiciosExternos( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxServiciosExternos.fn_limpiar();
    }else{
      this.oCbxServiciosExternos.aItems = aValor;
    }
  }

  cbxServiciosExternos_Search() {
    this.oCbxServiciosExternos.fn_buscar( this.servicioExternoForm.servicioExternoDesc );
  }

  readonly fn_txtServicioExterno = fn_textoCombo( 'name' );

  cbxServiciosExternos_SelectedOption(event: MatAutocompleteSelectedEvent) {
    this.cbxServiciosExternos_Clear();
    const ODataCbx: any = event.option.value;
    this.servicioExternoForm.idServicioExterno = ODataCbx.id;
    this.servicioExternoForm.servicioExternoDesc = ODataCbx.name;
    this.nextInputFocus( this.servicioExternoCantidadInput, 100);
  }

  cbxServiciosExternos_Clear() {
    this.servicioExternoForm.idServicioExterno = 0;
    this.servicioExternoForm.servicioExternoDesc = '';
  }

  fn_focusServicioExternoCosto() {
    this.nextInputFocus(this.servicioExternoCostoInput, 100);
  }

  fn_focusServicioExternoPrecio() {
    this.nextInputFocus(this.servicioExternoPrecioInput, 100);
  }

  fn_focusMetalAgranelKilates() {
    this.nextInputFocus(this.metalAgranelKilatesSelect, 100);
    setTimeout(() => {
      this.metalAgranelKilatesSelectRef?.open();
    }, 150);
  }

  fn_focusMetalAgranelValor() {
    // Trabajo interno: no hay valor que capturar; Enter en el costo agrega.
    this.nextInputFocus(this.bTrabajoInterno ? this.metalAgranelCostoInternoInput : this.metalAgranelValorMetalInput, 100);
  }

  fn_focusMetalClienteKilates() {
    this.nextInputFocus(this.metalClienteKilatesSelect, 100);
    setTimeout(() => {
      this.metalClienteKilatesSelectRef?.open();
    }, 150);
  }

  fn_focusMetalClienteAgregar() {
    this.nextInputFocus(this.metalClienteAgregarBtn, 100);
  }

  fn_onMetalAgranelKilatesChange() {
    this.fn_calculateMetalValue();
    this.fn_focusMetalAgranelValor();
  }

  fn_onMetalClienteKilatesChange() {
    this.fn_calculateMetalClienteValue();
    this.fn_focusMetalClienteAgregar();
  }

  //--------------------------------------------------------------------------

  // MÉTODOS PARA COMBO DE TÉCNICOS

  cbxTecnicos_Search() {
    this.oCbxTecnicos.fn_buscar( this.manoObraForm.tecnicoDesc );
  }

  readonly fn_txtTecnico = fn_textoCombo( 'nombre' );

  cbxTecnicos_SelectedOption(event: MatAutocompleteSelectedEvent) {
    this.cbxTecnicos_Clear();
    const ODataCbx: any = event.option.value;
    this.manoObraForm.idTecnico = ODataCbx.id;
    this.manoObraForm.tecnicoDesc = ODataCbx.nombre;
    this.nextInputFocus( this.manoObraCantidadInput, 100);
  }

  cbxTecnicos_Clear() {
    this.manoObraForm.idTecnico = 0;
    this.manoObraForm.tecnicoDesc = '';
  }

  //--------------------------------------------------------------------------

  comboBoxKeyUp(sOption: string, txt: string, event: KeyboardEvent) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
      let oCbxKeyUp: any = { sOption, txt: txt };
      this.timeCBXskeyup.next(oCbxKeyUp);
    }
  }

  //#endregion MÉTODOS DE COMBOS CLIENTES Y VENDEDORES
}

