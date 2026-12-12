import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { AuthService } from 'src/app/auth/services/auth.service';
import { ResponseGet } from 'src/app/interfaces/general.interfaces';
import { MetalInventarioService } from 'src/app/protected/services/metal-inventario.service';
import { UsersService } from 'src/app/protected/services/users.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { MetalKardexModalComponent } from './metal-kardex-modal/metal-kardex-modal.component';
import { ActionAuthorizationComponent } from '../../security/users/mdl/action-authorization/action-authorization.component';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { of } from 'rxjs';
import { fn_textoCombo } from '../../../utils/combo-texto.util';

@Component({
  selector: 'app-metal-inventario',
  templateUrl: './metal-inventario.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './metal-inventario.component.css']
})
export class MetalInventarioComponent implements OnInit, OnDestroy {

  oVista = new VistaLista( 'inventarioMetal' );

// #region VARIABLES

  public _idSucursal: number = environment.idSucursal;

  title = 'Inventario de Metal';
  bShowSpinner: boolean = false;

  idUserLogON: number = 0;

  bCanVer: boolean = false;
  // Un permiso por operación manual. bCanTransferir = tiene al menos uno.
  bCanAltaSucursal: boolean = false;
  bCanTraspasoTecnico: boolean = false;
  bCanDevolucionTecnico: boolean = false;
  bCanTransferir: boolean = false;

  saldosSucursal: any[] = [];
  // Saldos del técnico elegido en el movimiento manual (devolución técnico → sucursal)
  saldosTecnicoMov: any[] = [];

  // Campos del movimiento manual, para llevar el foco de uno al siguiente
  @ViewChild('tbxMovTecnico') tbxMovTecnico?: ElementRef;
  @ViewChild('tbxMovProducto') tbxMovProducto?: ElementRef;
  @ViewChild('tbxMovGramos') tbxMovGramos?: ElementRef;
  @ViewChild('tbxMovReferencia') tbxMovReferencia?: ElementRef;

  // Origen obligatorio (sucursal o técnico). Al quedar completo se muestra
  // el sumarizado; el histórico de un metal se abre en MetalKardexModalComponent.
  parametersForm: any = {
    tipoPropietario: '',
    idTecnico: 0,
    tecnicoDesc: '',
    idProduct: 0   // filtro de metal sobre el sumarizado (0 = todos)
  };

  // Sumarizado por producto del origen consultado
  resumenList: any[] = [];
  bResumenCargado: boolean = false;

  // Transferencia manual
  bShowTransferForm: boolean = false;
  productosMetal: any[] = [];
  sOperacion: string = 'ENTRADA'; // ENTRADA | TRASPASO_ST | TRASPASO_TS
  transferForm: any = {
    idProduct: 0,
    productoDesc: '',
    gramos: '',
    idTecnico: 0,
    tecnicoDesc: '',
    referencia: ''
  };

// #endregion

  constructor(
    private servicesGServ: ServicesGService
    , private metalInvServ: MetalInventarioService
    , private usersServ: UsersService
    , private authServ: AuthService
    , private pageTitleServ: PageTitleService
    ) { }

  ngOnDestroy(): void {
    this.pageTitleServ.clear();
  }

  async ngOnInit() {

    this.authServ.checkSession();
    this.pageTitleServ.set('toll', 'Inventario de Metal', 'Saldos y kardex de metal por sucursal y técnico');
    this.idUserLogON = await this.authServ.getIdUserSession();

    this.bCanVer = this.authServ.hasPermissionAction('tall_MetalInvVer');
    this.bCanAltaSucursal = this.authServ.hasPermissionAction('tall_MetalInvAltaSucursal');
    this.bCanTraspasoTecnico = this.authServ.hasPermissionAction('tall_MetalInvTraspasoTecnico');
    this.bCanDevolucionTecnico = this.authServ.hasPermissionAction('tall_MetalInvTransferir');
    this.bCanTransferir = this.bCanAltaSucursal || this.bCanTraspasoTecnico || this.bCanDevolucionTecnico;

    this.sOperacion = this.fn_operacionInicial();

    if (this.bCanVer) {
      this.fn_getProductosMetal();
      this.fn_getSaldos();
    }

  }

// #region MÉTODOS PARA EL FRONT

  // La sucursal SIEMPRE maneja solo oro fino y plata fina.
  fn_esFino( p: any ): boolean {
    return p?.barCode === 'METAL-ORO-24' || p?.barCode === 'METAL-PLATA-1000';
  }

  // Fino que la sucursal tiene de un metal ('oro' | 'plata')
  fn_finoSucursal( tipoMetal: string ): number {
    let nFino = 0;
    for (const s of this.saldosSucursal) {
      if (s.idPropietario == this._idSucursal && s.tipoMetal === tipoMetal) {
        nFino = Math.round( ( nFino + ( parseFloat(s.gramos) || 0 ) ) * 100 ) / 100;
      }
    }
    return nFino;
  }

  // Equivalente en fino de lo capturado en el movimiento manual
  get gramosFinoMov(): number {
    const p = this.productoSeleccionado;
    const gramos = parseFloat(this.transferForm.gramos) || 0;
    if (!p || gramos <= 0) return 0;
    const base = p.tipoMetal === 'plata' ? 1000 : 24;
    return Math.round( gramos * parseFloat(p.medida) / base * 100 ) / 100;
  }

  // Texto de lo disponible en el origen para el producto elegido
  get disponibleOrigenDesc(): string {
    const p = this.productoSeleccionado;
    if (!p) return '';
    if (this.sOperacion === 'TRASPASO_ST') {
      return `La sucursal tiene ${ this.fn_finoSucursal(p.tipoMetal) } g de ${ p.tipoMetal === 'plata' ? 'plata fina' : 'oro fino' }`;
    }
    if (this.sOperacion === 'TRASPASO_TS') {
      return `El técnico tiene ${ p.disponible } g de ${ p.name }`;
    }
    return '';
  }

  // Productos que se pueden mover según la operación:
  //  - Entrada a sucursal: solo oro fino / plata fina.
  //  - Sucursal → técnico: cualquier kilataje/ley del catálogo; la sucursal
  //    convierte y se le descuenta el equivalente en fino.
  //  - Técnico → sucursal: solo lo que ese técnico tiene, con sus gramos.
  get productosOrigen(): any[] {
    if (this.sOperacion === 'ENTRADA') {
      return this.productosMetal.filter( p => this.fn_esFino(p) );
    }
    if (this.sOperacion === 'TRASPASO_ST') {
      return this.productosMetal;
    }
    return this.saldosTecnicoMov
      .map( s => ({
        idProduct: s.idProduct,
        name: s.productName,
        tipoMetal: s.tipoMetal,
        medida: s.medida,
        disponible: Math.round( ( parseFloat(s.gramos) || 0 ) * 100 ) / 100
      }) )
      .filter( p => p.disponible > 0 );
  }

  get productoSeleccionado(): any {
    return this.productosOrigen.find( p => p.idProduct == this.transferForm.idProduct );
  }

  // Producto de metal: la lista ya está completa en pantalla (catálogo
  // corto, búsqueda simple), así que no se consulta al Back. Igual se
  // pagina con ComboPaginado para que tenga el mismo desplegable y pie que
  // el resto de los combos (analisis/046).
  private fn_productosMetalFiltrados(): any[] {
    const sSearch = (this.transferForm.productoDesc || '').toLowerCase();
    if (!sSearch || this.transferForm.idProduct) {
      return this.productosOrigen;
    }
    return this.productosOrigen.filter( p => p.name.toLowerCase().includes(sSearch) );
  }

  readonly oCbxProductosMetal = new ComboPaginado(
    ( start, limit ) => {
      const aLista = this.fn_productosMetalFiltrados();
      return of({ status: 0, message: '', data: aLista.slice( start, start + limit ), total: aLista.length } as any as ResponseGet);
    }
  );

  get filteredProductosMetal(): any[] {
    return this.oCbxProductosMetal.aItems;
  }

  // Al escribir o abrir: se vuelve a armar desde la página 1 (la lista de
  // origen cambia con la operación y el técnico).
  cbxProducto_Filtrar() {
    this.oCbxProductosMetal.fn_limpiar();
    this.oCbxProductosMetal.fn_buscar( this.transferForm.productoDesc );
  }

  get productoPlaceholder(): string {
    if (this.sOperacion === 'TRASPASO_TS' && !this.transferForm.idTecnico) return 'Primero elige el técnico...';
    if (this.sOperacion === 'TRASPASO_TS' && this.productosOrigen.length === 0) return 'El técnico no tiene metal';
    if (this.sOperacion === 'TRASPASO_ST') return 'Kilataje o ley a entregar...';
    return 'Buscar producto...';
  }

  // Lleva el foco a un campo del movimiento manual (espera a que Angular lo pinte)
  private fn_focoMov( sCampo: 'tecnico' | 'producto' | 'gramos' | 'referencia' ) {
    setTimeout( () => {
      const oRef = sCampo === 'tecnico' ? this.tbxMovTecnico
        : sCampo === 'producto' ? this.tbxMovProducto
        : sCampo === 'gramos' ? this.tbxMovGramos
        : this.tbxMovReferencia;
      oRef?.nativeElement?.focus();
    }, 100 );
  }

  // Al cambiar la operación se limpia todo lo de adelante y el foco pasa al
  // siguiente campo: técnico en los traspasos, producto en la entrada.
  fn_operacionChange() {
    this.transferForm = { idProduct: 0, productoDesc: '', gramos: '', idTecnico: 0, tecnicoDesc: '', referencia: '' };
    this.saldosTecnicoMov = [];
    this.fn_focoMov( this.sOperacion === 'ENTRADA' ? 'producto' : 'tecnico' );
  }

  fn_gramosEnter() {
    this.fn_focoMov('referencia');
  }

  get equivalenteFino(): string {
    const p = this.productoSeleccionado;
    const fino = this.gramosFinoMov;
    if (!p || fino <= 0) return '';
    return `${ fino } g de ${ p.tipoMetal === 'plata' ? 'plata fina' : 'oro fino' }`;
  }

  fn_toggleTransferForm() {
    this.bShowTransferForm = !this.bShowTransferForm;
    if (this.bShowTransferForm) {
      this.sOperacion = this.fn_operacionInicial();
      this.fn_operacionChange();
    }
  }

  get idPropietarioKardex(): number {
    return this.parametersForm.tipoPropietario === 'SUCURSAL'
      ? this._idSucursal
      : ( this.parametersForm.tipoPropietario === 'TECNICO' ? ( this.parametersForm.idTecnico || 0 ) : 0 );
  }

  // Sumarizado con el filtro de metal aplicado
  get resumenFiltrado(): any[] {
    if (!this.parametersForm.idProduct) return this.resumenList;
    return this.resumenList.filter( r => r.idProduct == this.parametersForm.idProduct );
  }

  // Total en fino por metal del sumarizado (oro fino / plata fina)
  get totalesFino(): any[] {
    const aTotales: any[] = [];
    for (const r of this.resumenFiltrado) {
      let t = aTotales.find( x => x.tipoMetal === r.tipoMetal );
      if (!t) {
        t = { tipoMetal: r.tipoMetal, desc: r.tipoMetal === 'plata' ? 'Plata fina' : 'Oro fino', gramosFino: 0 };
        aTotales.push(t);
      }
      t.gramosFino = Math.round( ( t.gramosFino + ( parseFloat(r.gramosFino) || 0 ) ) * 100 ) / 100;
    }
    return aTotales;
  }

  get bOrigenCompleto(): boolean {
    return this.fn_origenValido(false);
  }

  fn_origenValido( bAvisar: boolean = true ): boolean {
    if (!this.parametersForm.tipoPropietario) {
      if (bAvisar) this.servicesGServ.showSnakbar('Selecciona el origen (sucursal o técnico)');
      return false;
    }
    if (this.parametersForm.tipoPropietario === 'TECNICO' && !this.parametersForm.idTecnico) {
      if (bAvisar) this.servicesGServ.showSnakbar('Selecciona el técnico');
      return false;
    }
    return true;
  }

  fn_limpiarConsulta() {
    this.resumenList = [];
    this.bResumenCargado = false;
    this.parametersForm.idProduct = 0;
  }

  fn_buscar() {
    if (!this.fn_origenValido()) return;
    this.fn_getResumen();
  }

  // Vuelve a traer los saldos sin tocar los filtros (Limpiar los borra)
  fn_actualizar() {
    this.fn_getSaldos();
    this.fn_getResumen();
  }

  // Histórico de movimientos del metal, en modal
  fn_verDetalleProducto( item: any ) {
    if (!this.fn_origenValido()) return;
    const paramsMDL: any = {
      tipoPropietario: this.parametersForm.tipoPropietario,
      idPropietario: this.idPropietarioKardex,
      origenDesc: this.parametersForm.tipoPropietario === 'SUCURSAL' ? 'Sucursal' : this.parametersForm.tecnicoDesc,
      idProduct: item.idProduct,
      productName: item.productName,
      tipoMetal: item.tipoMetal,
      gramos: item.gramos,
      gramosFino: item.gramosFino
    };
    // A todo el ancho de la pantalla: la tabla de movimientos trae muchas columnas
    this.servicesGServ.showModalWithParamsv2( MetalKardexModalComponent, paramsMDL,
      { width: '98vw', maxWidth: '98vw', maxHeight: '100vh', autoFocus: false } );
  }

  fn_kardexPropietarioChange() {
    this.parametersForm.idTecnico = 0;
    this.parametersForm.tecnicoDesc = '';
    this.fn_limpiarConsulta();
    if (this.parametersForm.tipoPropietario === 'SUCURSAL') {
      this.fn_buscar();
    }
  }

  parametersForm_Clear(){
    this.parametersForm = { tipoPropietario: '', idTecnico: 0, tecnicoDesc: '', idProduct: 0 };
    this.fn_limpiarConsulta();
  }

// #endregion

// #region CONEXIONES AL BACK

  fn_getProductosMetal() {
    this.metalInvServ.CCbxGetProductosMetal()
    .subscribe({
      next: (resp: ResponseGet) => {
        if (resp.status === 0) {
          this.productosMetal = resp.data || [];
        }
      },
      error: () => {}
    });
  }

  fn_getSaldos() {
    this.metalInvServ.CGetMetalInventarioSaldos('SUCURSAL', 0)
    .subscribe({
      next: (resp: ResponseGet) => {
        if (resp.status === 0) {
          this.saldosSucursal = resp.data.rows || [];
        }
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar('Error al cargar los saldos');
      }
    });
  }

  fn_getResumen() {
    if (!this.fn_origenValido(false)) return;
    this.bShowSpinner = true;
    this.metalInvServ.CGetMetalInventarioResumen(this.parametersForm.tipoPropietario, this.idPropietarioKardex)
    .subscribe({
      next: (resp: ResponseGet) => {
        if (resp.status === 0) {
          this.resumenList = resp.data.rows || [];
          // Si el metal filtrado ya no viene en el sumarizado, se quita el filtro
          if (!this.resumenList.some( r => r.idProduct == this.parametersForm.idProduct )) {
            this.parametersForm.idProduct = 0;
          }
          this.bResumenCargado = true;
        } else {
          this.servicesGServ.showSnakbar(resp.message);
        }
        this.bShowSpinner = false;
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar(ex.error?.message || 'Error al cargar el sumarizado');
        this.bShowSpinner = false;
      }
    });
  }

  // La primera operación que el usuario sí puede hacer.
  private fn_operacionInicial(): string {
    return this.bCanAltaSucursal ? 'ENTRADA'
      : this.bCanTraspasoTecnico ? 'TRASPASO_ST'
      : 'TRASPASO_TS';
  }

  fn_transferir() {

    if (!this.transferForm.idProduct) {
      this.servicesGServ.showSnakbar('Selecciona el producto de metal');
      return;
    }
    if (!this.transferForm.gramos || this.transferForm.gramos <= 0) {
      this.servicesGServ.showSnakbar('Los gramos deben ser mayores a 0');
      return;
    }
    if ((this.sOperacion === 'TRASPASO_ST' || this.sOperacion === 'TRASPASO_TS') && !this.transferForm.idTecnico) {
      this.servicesGServ.showSnakbar('Selecciona el técnico');
      return;
    }
    // No se puede mover más de lo que tiene el origen (el servidor lo
    // vuelve a validar). La sucursal entrega el kilataje/ley que se pida,
    // pero lo que se le descuenta es su equivalente en fino.
    const oProd = this.productoSeleccionado;
    if (!oProd) {
      this.servicesGServ.showSnakbar('Selecciona el producto de metal de la lista');
      return;
    }
    if (this.sOperacion === 'TRASPASO_ST') {
      const nFinoSucursal = this.fn_finoSucursal(oProd.tipoMetal);
      if (this.gramosFinoMov > nFinoSucursal) {
        const sFino = oProd.tipoMetal === 'plata' ? 'plata fina' : 'oro fino';
        this.servicesGServ.showSnakbar(`La sucursal solo tiene ${ nFinoSucursal } g de ${ sFino } y este traspaso ocupa ${ this.gramosFinoMov } g`);
        return;
      }
    }
    if (this.sOperacion === 'TRASPASO_TS') {
      const nGramos = Math.round( ( parseFloat(this.transferForm.gramos) || 0 ) * 100 ) / 100;
      if (nGramos > oProd.disponible) {
        this.servicesGServ.showSnakbar(`El técnico solo tiene ${ oProd.disponible } g de ${ oProd.name }`);
        return;
      }
    }

    var oParams: any = {
      idProduct: this.transferForm.idProduct,
      gramos: this.transferForm.gramos,
      referencia: this.transferForm.referencia || ''
    };

    if (this.sOperacion === 'ENTRADA') {
      oParams.tipoMovimiento = 'ENTRADA';
      oParams.tipoOrigen = 'EXTERNO';
      oParams.idOrigen = 0;
      oParams.tipoDestino = 'SUCURSAL';
      oParams.idDestino = this._idSucursal;
    } else if (this.sOperacion === 'TRASPASO_ST') {
      oParams.tipoMovimiento = 'TRASPASO';
      oParams.tipoOrigen = 'SUCURSAL';
      oParams.idOrigen = this._idSucursal;
      oParams.tipoDestino = 'TECNICO';
      oParams.idDestino = this.transferForm.idTecnico;
    } else {
      oParams.tipoMovimiento = 'TRASPASO';
      oParams.tipoOrigen = 'TECNICO';
      oParams.idOrigen = this.transferForm.idTecnico;
      oParams.tipoDestino = 'SUCURSAL';
      oParams.idDestino = this._idSucursal;
    }

    const bFirmaRecibido = this.sOperacion === 'TRASPASO_ST';

    this.servicesGServ.showDialog('¿Estás seguro?'
    , `Está a punto de registrar el movimiento (${ this.equivalenteFino })`
      + ( bFirmaRecibido ? `. ${ this.transferForm.tecnicoDesc } debe firmar de recibido` : '' )
    , '¿Desea continuar?'
    , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{
        if (!resp) return;
        if (bFirmaRecibido) {
          this.fn_firmaRecibidoTecnico(oParams);
        } else {
          this.fn_addMovimiento(oParams);
        }
      }
    });

  }

  // Traspaso sucursal → técnico: el técnico que recibe firma (código o
  // rostro). Sin firma, o si firma alguien más, no se registra.
  bShowActionAuthorization: boolean = false;

  private fn_firmaRecibidoTecnico( oParams: any ) {

    if (this.bShowActionAuthorization) return;
    this.bShowActionAuthorization = true;

    const idTecnico = this.transferForm.idTecnico;
    const sTecnico = this.transferForm.tecnicoDesc;

    const paramsMDL: any = {
      actionName: 'tall_MetalInvRecibir',
      bShowAlert: false,
      sTitulo: `Firma de recibido de ${ sTecnico }`
    };

    this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px' )
    .afterClosed().subscribe({
      next: ( auth_idUser ) => {
        this.bShowActionAuthorization = false;
        if (!auth_idUser) return;
        if (Number(auth_idUser) !== Number(idTecnico)) {
          this.servicesGServ.showSnakbar(`Debe firmar el técnico que recibe: ${ sTecnico }`);
          return;
        }
        oParams.auth_idUser = auth_idUser;
        this.fn_addMovimiento(oParams);
      }
    });

  }

  private fn_addMovimiento( oParams: any ) {
    this.bShowSpinner = true;
    this.metalInvServ.CAddMetalInventarioMovimiento(oParams)
    .subscribe({
      next: (resp: any) => {
        this.servicesGServ.showAlertIA(resp);
        if (resp.status === 0) {
          this.fn_toggleTransferForm();
          this.fn_getSaldos();
          this.fn_getResumen();
        }
        this.bShowSpinner = false;
      },
      error: (ex: HttpErrorResponse) => {
        this.servicesGServ.showSnakbar(ex.error.message || 'Error al registrar el movimiento');
        this.bShowSpinner = false;
      }
    });
  }

// #endregion

  //--------------------------------------------------------------------------
  // COMBO DE TÉCNICOS (transferencia)

  // Combo de técnicos (traspaso) con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxTecnicos = new ComboPaginado(
    ( start, limit ) => this.usersServ.CCbxGetTecnicosCombo( this.transferForm.tecnicoDesc, start, limit )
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

  // Si ya hay un técnico seleccionado, el clic lo limpia para buscar de nuevo
  cbxTecnicos_Click() {
    if (this.transferForm.idTecnico) {
      this.cbxTecnicos_Clear();
    }
    this.cbxTecnicos_Search();
  }

  cbxTecnicos_Search() {
    this.oCbxTecnicos.fn_buscar( this.transferForm.tecnicoDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxTecnicos_Search_Escribiendo() {
    this.oCbxTecnicos.fn_buscarDespues( this.transferForm.tecnicoDesc );
  }

  readonly fn_txtTecnico = fn_textoCombo( 'nombre' );

  cbxTecnicos_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const ODataCbx: any = event.option.value;

    this.transferForm.idTecnico = ODataCbx.id;
    this.transferForm.tecnicoDesc = ODataCbx.nombre;

    // Cambió el técnico: se limpia lo de adelante
    this.transferForm.idProduct = 0;
    this.transferForm.productoDesc = '';
    this.transferForm.gramos = '';
    this.saldosTecnicoMov = [];

    // En la devolución el origen es el técnico: se carga lo que tiene
    if (this.sOperacion === 'TRASPASO_TS') {
      this.fn_getSaldosTecnicoMov();
    } else {
      this.fn_focoMov('producto');
    }

  }

  cbxTecnicos_Clear(){
    this.transferForm.idTecnico = 0;
    this.transferForm.tecnicoDesc = '';
    this.transferForm.idProduct = 0;
    this.transferForm.productoDesc = '';
    this.transferForm.gramos = '';
    this.saldosTecnicoMov = [];
  }

  fn_getSaldosTecnicoMov() {
    const idTecnico = this.transferForm.idTecnico;
    this.metalInvServ.CGetMetalInventarioSaldos('TECNICO', idTecnico)
    .subscribe({
      next: (resp: ResponseGet) => {
        // Si mientras tanto cambiaron de técnico, esta respuesta ya no aplica
        if (idTecnico !== this.transferForm.idTecnico) return;
        this.saldosTecnicoMov = resp.status === 0 ? ( resp.data.rows || [] ) : [];
        if (this.productosOrigen.length === 0) {
          this.servicesGServ.showSnakbar('Ese técnico no tiene metal para devolver');
        }
        this.fn_focoMov('producto');
      },
      error: () => {
        this.servicesGServ.showSnakbar('Error al cargar el metal del técnico');
      }
    });
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // COMBO DE TÉCNICOS (filtro del kardex)

  // Combo de técnicos (filtro del kardex) con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxTecnicosKardex = new ComboPaginado(
    ( start, limit ) => this.usersServ.CCbxGetTecnicosCombo( this.parametersForm.tecnicoDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxTecnicosKardex(): any[] {
    return this.oCbxTecnicosKardex.aItems;
  }
  set cbxTecnicosKardex( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxTecnicosKardex.fn_limpiar();
    }else{
      this.oCbxTecnicosKardex.aItems = aValor;
    }
  }

  cbxTecnicosKardex_Click() {
    if (this.parametersForm.idTecnico) {
      this.cbxTecnicosKardex_Clear();
    }
    this.cbxTecnicosKardex_Search();
  }

  cbxTecnicosKardex_Search() {
    this.oCbxTecnicosKardex.fn_buscar( this.parametersForm.tecnicoDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxTecnicosKardex_Search_Escribiendo() {
    this.oCbxTecnicosKardex.fn_buscarDespues( this.parametersForm.tecnicoDesc );
  }

  readonly fn_txtTecnicoKardex = fn_textoCombo( 'nombre' );

  cbxTecnicosKardex_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const ODataCbx: any = event.option.value;

    this.parametersForm.idTecnico = ODataCbx.id;
    this.parametersForm.tecnicoDesc = ODataCbx.nombre;

    this.fn_limpiarConsulta();
    this.fn_buscar();

  }

  cbxTecnicosKardex_Clear(){
    this.parametersForm.idTecnico = 0;
    this.parametersForm.tecnicoDesc = '';
    this.fn_limpiarConsulta();
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // COMBO DE PRODUCTO DE METAL (con buscador)

  cbxProducto_Click() {
    if (this.transferForm.idProduct) {
      this.cbxProducto_Clear();
    }
    this.cbxProducto_Filtrar();
  }

  readonly fn_txtProducto = fn_textoCombo( 'name' );

  cbxProducto_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    if(!event.option.value){
      return;
    }

    const ODataCbx: any = event.option.value;

    this.transferForm.idProduct = ODataCbx.idProduct;
    this.transferForm.productoDesc = ODataCbx.name;

    this.fn_focoMov('gramos');

  }

  cbxProducto_Clear(){
    this.transferForm.idProduct = 0;
    this.transferForm.productoDesc = '';
  }
  //--------------------------------------------------------------------------

}
