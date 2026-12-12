import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { ActivatedRoute, Router } from '@angular/router';
import { switchMap } from 'rxjs';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { FamiliesService } from 'src/app/protected/services/families.service';
import { GroupsService } from 'src/app/protected/services/groups.service';
import { OriginService } from 'src/app/protected/services/origin.service';
import { ProductsService } from 'src/app/protected/services/products.service';
import { QualityService } from 'src/app/protected/services/quality.service';
import { SucursalesService } from 'src/app/protected/services/sucursales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { environment } from 'src/environments/environment';
import { InventarylogComponent } from '../mdl/inventarylog/inventarylog.component';
import { SuppliersService } from 'src/app/protected/services/suppliers.service';
import { SuppliersComponent } from '../suppliers/suppliers.component';
import { CatComponent } from '../mdl/cat/cat.component';
import { PrintTicketService } from 'src/app/protected/services/print-ticket.service';
import { PrintersService } from 'src/app/protected/services/printers.service';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';
import { CajaImpresoraService } from 'src/app/protected/services/caja-impresora.service';
import { fn_textoCombo } from '../../../utils/combo-texto.util';

@Component({
  selector: 'app-product',
  templateUrl: './product.component.html',
  styleUrls: ['./product.component.css']
})
export class ProductComponent implements OnInit {

  // true si el modal guardó algo; el listado que lo abrió solo recarga
  // en ese caso (analisis/047).
  bGuardado: boolean = false;

  private _appMain: string = environment.appMain;

  @ViewChild('cbxSucursalCBX') cbxSucursalCBX!: ElementRef;

  title: string = 'Producto';
  bShowSpinner: boolean = false;
  idProduct: number = 0;

  idUserLogON: number = 0;

  // true cuando se abre como modal (product-list); false cuando se entra por
  // las rutas product / editProduct/:id (no hay MatDialogRef ni MAT_DIALOG_DATA).
  bModal: boolean = false;

  inventaryLoglist: any[] = [];

  prod_EditGrupos: boolean = false;
  prod_EditFamilias: boolean = false;
  prod_ModAutorizado: boolean = false;
  prod_UpdatePrice: boolean = false;

  //-------------------------------
  // VARIABLES PARA LA PAGINACIÓN
  iRows: number = 0;
  pagination: Pagination = {
    search:'',
    length: 10,
    pageSize: 10,
    pageIndex: 0,
    pageSizeOptions: [5, 10, 25, 100]
  }
  //-------------------------------

  selectPrinter: any = {
    idSucursal: 0,
    idPrinter: 0,
    printerName: ''
  }

  ////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getInventarylogByIdProductWithPage();
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getInventarylogByIdProductWithPage();
    }
    ////************************************************ */

  constructor(
    private cajaImpServ: CajaImpresoraService,
    @Optional() private dialogRef: MatDialogRef<ProductComponent>
    ,@Optional() @Inject(MAT_DIALOG_DATA) public OParamsData: any

    , private servicesGServ: ServicesGService
    , private productsServ: ProductsService
    , private fb: FormBuilder
    , private router: Router
    , private activatedRoute: ActivatedRoute

    , private _adapter: DateAdapter<any>
    , @Inject(MAT_DATE_LOCALE) private _locale: string

    , private familiesServ: FamiliesService
    , private groupsServ: GroupsService
    , private originServ: OriginService
    , private qualityServ: QualityService
    , private sucursalesServ: SucursalesService
    , private suppliersServ: SuppliersService

    , private authServ: AuthService
    , private printTicketServ: PrintTicketService
    , private printersServ: PrintersService
    ) { }

    productForm: any = {
      idSucursal: 0,
      sucursalDesc: '',
      idProduct: 0,
      createDate: '',
      barCode: '',
      name: '',
      gramos: null,
      cost: null,
      price: null,
      idFamily: 0,
      familyDesc: '',
      idGroup: 0,
      groupDesc: '',
      idQuality: 0,
      qualityDesc: '',
      idOrigin: 0,
      originDesc: '',
      idSupplier: 0,
      supplierDesc: '',
      noEntrada: '',
      active: true,
      bSalable: true,
      addInv: 1,
      idUser: 0,
      bImprimir: true,
      bAutorizado: false
    };

    async ngOnInit() {
      this.authServ.checkSession();
      this.idUserLogON = await this.authServ.getIdUserSession();

      var oActions = await this.authServ.fn_getActionsSesion( this.idUserLogON ); // de la sesión (analisis/047)
      this.prod_EditGrupos = oActions.some( ( action: any ) => action.name === 'prod_EditGrupos');
      this.prod_EditFamilias = oActions.some( ( action: any ) => action.name === 'prod_EditFamilias');
      this.prod_ModAutorizado = oActions.some( ( action: any ) => action.name === 'prod_ModAutorizado');
      this.prod_UpdatePrice = oActions.some( ( action: any ) => action.name === 'prod_UpdatePrice');

      this.fn_getSelectPrintByIdUser( this.idUserLogON );

      this._locale = 'mx';
      this._adapter.setLocale(this._locale);

      // Como modal el id llega en MAT_DIALOG_DATA; por ruta, en el parámetro :id
      this.bModal = !!this.dialogRef;
      const idParam: number = Number( this.OParamsData?.id ?? this.activatedRoute.snapshot.params['id'] ?? 0 ) || 0;

      if( idParam > 0 ){

        this.idProduct = idParam;
        this.productForm.idProduct = idParam;

        this.bShowSpinner = true;

        this.activatedRoute.params
          .pipe(
            switchMap( ({ id }) => this.productsServ.CGetProductByID( this.idProduct ) )
          )
          .subscribe( ( resp: any ) => {
            console.log(resp)
             if(resp.status == 0){

              this.idProduct = resp.data.idProduct;

              this.productForm = {
                idProduct: resp.data.idProduct,
                idSucursal: resp.data.idSucursal,
                sucursalDesc: resp.data.sucursalDesc,
                createDate: resp.data.createDate,
                barCode: resp.data.barCode,
                name: resp.data.name,
                gramos: this.fn_numOVacio( resp.data.gramos ),
                cost: this.fn_numOVacio( resp.data.cost ),
                price: this.fn_numOVacio( resp.data.price ),
                idFamily: resp.data.idFamily,
                familyDesc: resp.data.familyDesc,
                idGroup: resp.data.idGroup,
                groupDesc: resp.data.groupDesc,
                idQuality: resp.data.idQuality,
                qualityDesc: resp.data.qualityDesc,
                idOrigin: resp.data.idOrigin,
                originDesc: resp.data.originDesc,
                idSupplier: resp.data.idSupplier,
                supplierDesc: resp.data.supplierDesc,
                active: resp.data.active,
                bSalable: Number( resp.data.bSalable ?? 1 ) !== 0,
                addInv: 1,
                idUser: this.idUserLogON,
                bAutorizado: resp.data.bAutorizado
               };

               // Al editar se muestran sus valores tal cual (analisis/036).
               this._idGrupoAnterior = Number( resp.data.idGroup ) || 0;


               this.fn_getInventarylogByIdProductWithPage();
             }else{
              this.servicesGServ.showSnakbar(resp.message);
             }
             this.bShowSpinner = false;
          } )

      }else{
        this.fn_focoInicialAlta();
      }

    }

    // Alta: con una sola sucursal disponible se deja elegida y el foco
    // arranca en Proveedor; con varias, arranca en Sucursal.
    private fn_focoInicialAlta(){
      this.sucursalesServ.CCbxGetSucursalesCombo( '', this.idUserLogON, 0, 2 )
        .subscribe({
          next: ( resp: ResponseGet ) => {
            const aSucursales: any[] = resp.status === 0 && Array.isArray( resp.data ) ? resp.data : [];
            const nTotal = Number( ( resp as any ).total );
            const bUnica = aSucursales.length === 1 && !( nTotal > 1 );

            if( bUnica && !( this.productForm.idSucursal > 0 ) ){
              this.productForm.idSucursal = aSucursales[0].idSucursal;
              this.productForm.sucursalDesc = aSucursales[0].name;
            }

            setTimeout (() => {
              this.ev_fn_nextInput_keyup_enter( bUnica ? 'cbxSupplierM' : 'cbxSucursalM' );
            }, 300);
          },
          error: () => {
            this.ev_fn_nextInput_keyup_enter( 'cbxSucursalM' );
          }
        });
    }

    // Costo, precio y gramos se muestran vacíos (placeholder 0) en vez de
    // un 0 escrito; al Back siempre viajan como número.
    private fn_numOVacio( valor: any ): number | null {
      const n = Number( valor ) || 0;
      return n === 0 ? null : n;
    }

    private fn_datosParaGuardar(): any {
      return {
        ...this.productForm,
        gramos: Number( this.productForm.gramos ) || 0,
        cost: Number( this.productForm.cost ) || 0,
        price: Number( this.productForm.price ) || 0
      };
    }

    close(){
      if( this.dialogRef ){
        this.dialogRef.close( true );
      }else{
        // Abierto por ruta: regresa a la pantalla anterior o al catálogo
        if( window.history.length > 1 ){
          window.history.back();
        }else{
          this.changeRoute( 'productList' );
        }
      }
    }

    fn_ClearForm(){
      this.idProduct = 0;
      this.productForm.idProduct = 0;
      this.productForm.createDate = '';
      this.productForm.barCode = '';
      this.productForm.name = '';
      this.productForm.gramos = null;
      this.productForm.cost = null;
      this.productForm.price = null;
      this.productForm.idFamily = 0;
      this.productForm.familyDesc = '';
      this.productForm.idGroup = 0;
      this.productForm.groupDesc = '';
      this._idGrupoAnterior = 0;
      this.productForm.idQuality = 0;
      this.productForm.qualityDesc = '';
      this.productForm.idOrigin = 0;
      this.productForm.originDesc = '';
      this.productForm.active = true;
      this.productForm.bSalable = true;
      this.productForm.addInv = 1;
      this.productForm.bImprimir = true;
      this.productForm.bAutorizado = false;

      setTimeout (() => {

        this.ev_fn_nextInput_keyup_enter( 'barCodeM' );

      }, 3000);

    }

    ev_fn_nextInput_keyup_enter( idInput: any ){
      setTimeout (() => {
        document.getElementById( idInput )?.focus();
      }, 100);
    }

    changeRoute( route: string ): void {
      this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
    }

    showCat( sOption: string ){

      var OParams: any = {
        sOption: sOption
      }

      // Quita el foco del combo: si no, su panel de opciones queda abierto
      // encima del modal del catálogo.
      const oFoco = document.activeElement as HTMLElement | null;
      oFoco?.blur();

      this.servicesGServ.showModalWithParams( CatComponent, OParams, '860px')
      .afterClosed().subscribe({
        next: ( resp: any ) =>{

        }
      });
    }

    fn_validForm(){
      var bOK = false

      if( this.productForm.idSucursal > 0
      && this.productForm.idFamily > 0
      && this.productForm.idGroup > 0
      && this.productForm.idQuality > 0
      && this.productForm.idOrigin > 0
      && this.productForm.barCode.length > 0
      && this.productForm.name.length > 0
      && ( Number( this.productForm.cost ) || 0 ) >= 0
      && ( Number( this.productForm.price ) || 0 ) > 0
      && ( !this.productForm.bAutorizado || this.prod_ModAutorizado ) ){
        bOK = true;
      }

      return bOK;
    }

    fn_updateProductPrice() {

      var oParams = {
        idProduct: this.idProduct,
        price: Number( this.productForm.price ) || 0
      }

      if(this.idProduct > 0){
        this.servicesGServ.showDialog('¿Estás seguro?'
        , 'Se actualizará el precio del producto'
        , '¿Desea continuar?'
        , 'Si', 'No')
          .afterClosed().subscribe({
          next: ( resp: any ) =>{
            if(resp){
              this.bShowSpinner = true;
              this.productsServ.updateProductPrice( oParams )
                .subscribe({
                  next: (resp: ResponseDB_CRUD) => {
                    this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)
                    if( resp.status === 0 ){
                      this.servicesGServ.showAlert('S', 'OK!', resp.message, true);
                    }
                    else{
                      this.servicesGServ.showAlert('W', 'Alerta!', resp.message, true);
                    }
                    this.bShowSpinner = false;
                  },
                  error: (ex) => {
                    this.servicesGServ.showSnakbar( "Problemas con el servicio" );
                    this.bShowSpinner = false;
                  }
                })
            }
          }
        });


      }
    }

    fn_saveProduct() {

      this.productForm.idUser = this.idUserLogON ;

      this.bShowSpinner = true;

      if(this.idProduct > 0){
        this.productsServ.CUpdateProduct( this.fn_datosParaGuardar() )
          .subscribe({
            next: (resp: ResponseDB_CRUD) => {
              this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)

              if( resp.status === 0 ){
                this.servicesGServ.showAlert('S', 'OK!', resp.message, true);
              }
              else{
                this.servicesGServ.showAlert('W', 'Alerta!', resp.message, true);
              }
              this.bShowSpinner = false;

            },
            error: (ex) => {

              this.servicesGServ.showSnakbar( "Problemas con el servicio" );
              this.bShowSpinner = false;

            }
          })
      }else{
      this.productsServ.CInsertProduct( this.fn_datosParaGuardar() )
        .subscribe({
          next: (resp: ResponseDB_CRUD) => {
            this.bGuardado = true; // hubo escritura: al cerrar, el listado se recarga (analisis/047)

            if( resp.status === 0 ){
              this.idProduct = resp.insertID;

              this.productForm.idProduct = resp.insertID;

              this.servicesGServ.showAlert('S', 'OK!', resp.message, true);

              this.ev_PrintTicket();

              this.fn_ClearForm();

              setTimeout (() => {
                this.ev_fn_nextInput_keyup_enter( 'barCodeM' );
              }, 3500);

            }
            else{
              this.servicesGServ.showAlert('W', 'Alerta!', resp.message, true);
            }

            this.bShowSpinner = false;

          },
          error: (ex) => {

            this.servicesGServ.showSnakbar( "Problemas con el servicio" );
            this.bShowSpinner = false;

          }
        })
      }
    }

    fn_getInventarylogByIdProductWithPage() {

      this.bShowSpinner = true;
      this.productsServ.CGetInventarylogByIdProductWithPage( this.pagination, this.idProduct )
      .subscribe({
        next: (resp: ResponseGet) => {
          console.log(resp)
          this.inventaryLoglist = resp.data.rows;
          this.pagination.length = resp.data.count;
          this.bShowSpinner = false;
        },
        error: (ex: HttpErrorResponse) => {
          console.log( ex )
          this.servicesGServ.showSnakbar( ex.error.data );
          this.bShowSpinner = false;
        }
      })
    }

  fn_getProductByBarCode() {

    if( this.productForm.idProduct == 0 && this.productForm.barCode.length > 0){

      // Validar el código es una lectura: no oscurece la pantalla (analisis/047).

      this.productsServ.CGetProductByBarCode( this.productForm.barCode, this.idUserLogON )
        .subscribe({
          next: (resp: ResponseGet) => {

            if( resp.status === 0 ){

              this.servicesGServ.showAlert('W', 'Alerta!', 'Ese código de barras ya existe.', false);

            }


          },
          error: (ex) => {

            this.servicesGServ.showSnakbar( "Problemas con el servicio" );

          }
        })

    }
  }

  fn_getSelectPrintByIdUser( idUser: number ) {
    // La impresora del usuario sale de CajaImpresoraService, que la pide
    // una vez por sesión (analisis/047). Con caja abierta y sin impresora
    // elegida, queda la de la caja (misma regla que Ventas y Taller).
    this.cajaImpServ.fn_cargar( idUser ).then( () => {
      this.selectPrinter.idSucursal = this.cajaImpServ.selectPrinter.idSucursal;
      this.selectPrinter.idPrinter = this.cajaImpServ.selectPrinter.idPrinter;
      this.selectPrinter.printerName = this.cajaImpServ.selectPrinter.printerName;
    });
  }


    //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE Familias

  // Combo de familias con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxFamilies = new ComboPaginado(
    ( start, limit ) => this.familiesServ.CCbxGetFamiliesCombo( this.productForm.familyDesc, start, limit, Number( this.productForm.idGroup ) || 0 )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxFamiliesList(): any[] {
    return this.oCbxFamilies.aItems;
  }
  set cbxFamiliesList( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxFamilies.fn_limpiar();
    }else{
      this.oCbxFamilies.aItems = aValor;
    }
  }

  cbxFamilies_Search() {
    this.oCbxFamilies.fn_buscar( this.productForm.familyDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  // Lo escrito ya no es la opción elegida: se suelta la selección (sin
  // borrar el texto). Al enfocar NO se limpia: Material regresa el foco al
  // input justo después de elegir con el mouse y eso borraba la selección.
  cbxFamilies_Search_Escribiendo() {
    this.productForm.idFamily = 0;
    this.oCbxFamilies.fn_buscarDespues( this.productForm.familyDesc );
  }

  readonly fn_txtFamilia = fn_textoCombo( 'name' );

  cbxFamilies_SelectedOption( event: any ) {

    this.cbxFamilies_Clear();

    const rol: any = event.option.value;

    this.productForm.idFamily = rol.idFamily;
    this.productForm.familyDesc = rol.name;

    this.ev_fn_nextInput_keyup_enter( 'cbxQualityM' );

  }

  cbxFamilies_Clear(){
    this.productForm.idFamily = 0;
    this.productForm.familyDesc = '';
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE GRUPOS

  // Combo de grupos con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxGroups = new ComboPaginado(
    ( start, limit ) => this.groupsServ.CCbxGetGroupsCombo( this.productForm.groupDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxGroupsList(): any[] {
    return this.oCbxGroups.aItems;
  }
  set cbxGroupsList( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxGroups.fn_limpiar();
    }else{
      this.oCbxGroups.aItems = aValor;
    }
  }

  cbxGroups_Search() {
    this.oCbxGroups.fn_buscar( this.productForm.groupDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxGroups_Search_Escribiendo() {
    if( Number( this.productForm.idGroup ) > 0 ){
      this._idGrupoAnterior = Number( this.productForm.idGroup );
    }
    this.productForm.idGroup = 0;
    this.oCbxGroups.fn_buscarDespues( this.productForm.groupDesc );
  }

  readonly fn_txtGrupo = fn_textoCombo( 'name' );

  cbxGroups_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxGroups_Clear();

    const rol: any = event.option.value;

    // analisis/036: otro grupo ⇒ Familia, Calidad y Origen se escogen de nuevo.
    if( Number( rol.idGroup ) !== this._idGrupoAnterior ){
      this.fn_limpiarDependientesDeGrupo();
    }

    this.productForm.idGroup = rol.idGroup;
    this.productForm.groupDesc = rol.name;
    this._idGrupoAnterior = Number( rol.idGroup ) || 0;

    this.ev_fn_nextInput_keyup_enter( 'cbxFamiliesM' );

  }

  // Al enfocar el combo se vacía para buscar (comportamiento de siempre):
  // se recuerda el grupo para no borrar Familia, Calidad y Origen si se
  // vuelve a escoger el mismo.
  cbxGroups_Clear(){
    if( Number( this.productForm.idGroup ) > 0 ){
      this._idGrupoAnterior = Number( this.productForm.idGroup );
    }
    this.productForm.idGroup = 0;
    this.productForm.groupDesc = '';
  }

  // Tache del combo de grupo: limpia el grupo y lo que depende de él.
  cbxGroups_Limpiar(){
    this.cbxGroups_Clear();
    this._idGrupoAnterior = 0;
    this.fn_limpiarDependientesDeGrupo();
  }

  // analisis/036: Familia, Calidad y Origen dependen del grupo.
  private _idGrupoAnterior: number = 0;

  private fn_limpiarDependientesDeGrupo(){
    this.cbxFamilies_Clear();
    this.cbxQuality_Clear();
    this.cbxOrigin_Clear();
    this.cbxFamiliesList = [];
    this.cbxQualityList = [];
    this.cbxOriginList = [];
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE CALIDAD

  // Combo de calidades con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxQuality = new ComboPaginado(
    ( start, limit ) => this.qualityServ.CCbxGetQualityCombo( this.productForm.qualityDesc, start, limit, Number( this.productForm.idGroup ) || 0 )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxQualityList(): any[] {
    return this.oCbxQuality.aItems;
  }
  set cbxQualityList( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxQuality.fn_limpiar();
    }else{
      this.oCbxQuality.aItems = aValor;
    }
  }

  cbxQuality_Search() {
    this.oCbxQuality.fn_buscar( this.productForm.qualityDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxQuality_Search_Escribiendo() {
    this.productForm.idQuality = 0;
    this.oCbxQuality.fn_buscarDespues( this.productForm.qualityDesc );
  }

  readonly fn_txtCalidad = fn_textoCombo( 'name' );

  cbxQuality_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxQuality_Clear();

    const rol: any = event.option.value;

    this.productForm.idQuality = rol.idQuality;
    this.productForm.qualityDesc = rol.name;

    this.ev_fn_nextInput_keyup_enter( 'cbxOriginM' );

  }

  cbxQuality_Clear(){
    this.productForm.idQuality = 0;
    this.productForm.qualityDesc = '';
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ORIGEN

  // Combo de orígenes con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxOrigin = new ComboPaginado(
    ( start, limit ) => this.originServ.CCbxGetOriginCombo( this.productForm.originDesc, start, limit, Number( this.productForm.idGroup ) || 0 )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxOriginList(): any[] {
    return this.oCbxOrigin.aItems;
  }
  set cbxOriginList( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxOrigin.fn_limpiar();
    }else{
      this.oCbxOrigin.aItems = aValor;
    }
  }

  cbxOrigin_Search() {
    this.oCbxOrigin.fn_buscar( this.productForm.originDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxOrigin_Search_Escribiendo() {
    this.productForm.idOrigin = 0;
    this.oCbxOrigin.fn_buscarDespues( this.productForm.originDesc );
  }

  readonly fn_txtOrigen = fn_textoCombo( 'name' );

  cbxOrigin_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxOrigin_Clear();

    const rol: any = event.option.value;

    this.productForm.idOrigin = rol.idOrigin;
    this.productForm.originDesc = rol.name;

    this.ev_fn_nextInput_keyup_enter( 'tbxAddInvM' );

  }

  cbxOrigin_Clear(){
    this.productForm.idOrigin = 0;
    this.productForm.originDesc = '';
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de sucursales con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxSucursales = new ComboPaginado(
    ( start, limit ) => this.sucursalesServ.CCbxGetSucursalesCombo( this.productForm.sucursalDesc, this.idUserLogON, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxSucursales(): any[] {
    return this.oCbxSucursales.aItems;
  }
  set cbxSucursales( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxSucursales.fn_limpiar();
    }else{
      this.oCbxSucursales.aItems = aValor;
    }
  }

  cbxSucursales_Search() {
    this.oCbxSucursales.fn_buscar( this.productForm.sucursalDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxSucursales_Search_Escribiendo() {
    this.productForm.idSucursal = 0;
    this.oCbxSucursales.fn_buscarDespues( this.productForm.sucursalDesc );
  }

  readonly fn_txtSucursal = fn_textoCombo( 'name' );

  cbxSucursales_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxSucursales_Clear();

    const ODataCbx: any = event.option.value;

    this.productForm.idSucursal = ODataCbx.idSucursal;
    this.productForm.sucursalDesc = ODataCbx.name;

    this.ev_fn_nextInput_keyup_enter( 'cbxSupplierM' );

  }

  cbxSucursales_Clear(){
    this.productForm.idSucursal = 0;
    this.productForm.sucursalDesc = '';
  }
  //--------------------------------------------------------------------------

  //--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE CALIDAD

  // Combo de proveedores con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxSuppliers = new ComboPaginado(
    ( start, limit ) => this.suppliersServ.CCbxGetSuppliersCombo( this.productForm.supplierDesc, start, limit )
    , () => {}
    , () => this.servicesGServ.showSnakbar( "Problemas con el servicio" )
  );

  // Lo que pinta el desplegable. Vaciarlo (= []) limpia el combo.
  get cbxSupplierList(): any[] {
    return this.oCbxSuppliers.aItems;
  }
  set cbxSupplierList( aValor: any[] ) {
    if( !aValor || aValor.length === 0 ){
      this.oCbxSuppliers.fn_limpiar();
    }else{
      this.oCbxSuppliers.aItems = aValor;
    }
  }

  cbxSupplier_Search() {
    this.oCbxSuppliers.fn_buscar( this.productForm.supplierDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxSupplier_Search_Escribiendo() {
    this.productForm.idSupplier = 0;
    this.oCbxSuppliers.fn_buscarDespues( this.productForm.supplierDesc );
  }

  readonly fn_txtProveedor = fn_textoCombo( 'name' );

  cbxSupplier_SelectedOption( event: any ) {

    this.cbxSupplier_Clear();

    const rol: any = event.option.value;

    if(this.productForm.idSupplier != rol.idSupplier){
      this.productForm.idSupplier = rol.idSupplier;
      this.productForm.supplierDesc = rol.name;
    }

    //this.ev_fn_nextInput_keyup_enter( 'barCode' );
    this.ev_fn_nextInput_keyup_enter( 'tbxNoEntradaM' );

  }

  cbxSupplier_Clear(){
    this.productForm.idSupplier = 0;
    this.productForm.supplierDesc = '';
  }
  //--------------------------------------------------------------------------

  fn_ShowInsertInventaryLog(){

    var paramsMDL: any = {
      idProduct: this.idProduct
    }

    const oRefInv = this.servicesGServ.showModalWithParams( InventarylogComponent, paramsMDL, '620px');
    oRefInv.afterClosed().subscribe({
      next: ( resp ) =>{

        // Cambió la existencia: el listado de productos debe recargar (analisis/047).
        if( ( oRefInv.componentInstance as any )?.bGuardado ) this.bGuardado = true;

        this.fn_getInventarylogByIdProductWithPage();

      }
    });

  }

  showSuppliersCat(  ){

    this.servicesGServ.showModalWithParams( SuppliersComponent, null, '1500px')
    .afterClosed().subscribe({
      next: ( resp: any ) =>{

        //this.fn_getCustomersListWithPage();

      }
    });
  }

  async ev_PrintTicket(){
    if(this.productForm.bImprimir && this.productForm.addInv > 0){
      this.printTicketServ.printTicket("codigoBarras", this.productForm.idProduct, this.selectPrinter.idPrinter, this.productForm.addInv);
    }
  }

  async ev_PrintTicketBtn(){
    if(this.productForm.addInv > 0){
      this.printTicketServ.printTicket("codigoBarras", this.productForm.idProduct, this.selectPrinter.idPrinter, this.productForm.addInv);
    }
  }

}
