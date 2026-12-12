import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Inject, ViewChild } from '@angular/core';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ColumnFormat, ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { PrintTicketService } from 'src/app/protected/services/print-ticket.service';
import { ProductsService } from 'src/app/protected/services/products.service';
import { SalesService } from 'src/app/protected/services/sales.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { ActionAuthorizationComponent } from '../../security/users/mdl/action-authorization/action-authorization.component';
import { SoundService } from 'src/app/protected/services/sound.service';
import { PhysicalInventoryMovimientosComponent } from './movimientos/physical-inventory-movimientos.component';

@Component({
  selector: 'app-physical-inventory',
  templateUrl: './physical-inventory.component.html',
  styleUrls: ['../../estilos/vio-lista.css', '../../estilos/vio-modal.css', './physical-inventory.component.css']
})
export class PhysicalInventoryComponent {

// #region VARIABLES

  @ViewChild('barCode') barCode!: ElementRef;

  bShowSpinner: boolean = false;

  catlist: any = [];

  oPhysicalInventoryHeader: any = {
    idPhysicalInventory: 0,
    createDate: '',
    createDateDate: '',
    createDateHours: '',
    idSucursal: 0,
    idStatus: 0,
    statusName: '',
    idUser: 0,
    userName: '',
    bOK: 0,
    bOKNow: 0,
    active: 0,
    faltantePz: 0,
    faltanteCostMXN: 0,
    faltantePriceMXN: 0,
    sobrantePz: 0,
    sobranteCostMXN: 0,
    sobrantePriceMXN: 0,
    iInconsistentes: 0,
    iConMovimientos: 0,
    iPendientesAutorizar: 0,
  };

  // analisis/063: movimientos durante el conteo. La foto se conserva y el
  // usuario decide: Emparejar foto, Contar de nuevo o Conservar foto.
  bSoloConMovimientos: boolean = false;
  oSeleccion: Set<number> = new Set<number>();
  bTodos: boolean = false; // con el filtro activo: todos los del inventario



  productData: any = {

    idProduct: 0,
    barCode: '',
    description: '',
    cantidad: 1

  }

  showCostPrice: boolean = false;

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

// #endregion

  constructor(
  private dialogRef: MatDialogRef<PhysicalInventoryComponent>
  ,@Inject(MAT_DIALOG_DATA) public ODataP: any

  , private _adapter: DateAdapter<any>
  , @Inject(MAT_DATE_LOCALE) private _locale: string

  , private servicesGServ: ServicesGService
  , private authServ: AuthService

  , private productsServ: ProductsService

  , private soundSer: SoundService

  ) { }

  ngOnInit(): void {

    this._locale = 'mx';
    this._adapter.setLocale(this._locale);

    this.showCostPrice = this.authServ.hasPermissionAction('invF_showCostPrice');

    if( this.ODataP.idPhysicalInventory.length > 0 ){

      this.fn_getPhysicalInventoryHeader();

    }

  }

// #region MÉTODOS PARA FRONT

exportDataToExcel( iOption: number ): void {

  this.bShowSpinner = true;

  var Newpagination: Pagination = {
    search:'',
    length: 10000000,
    pageSize: 10000000,
    pageIndex: 0,
    pageSizeOptions: [5, 10, 25, 100]
  }

  this.productsServ.CGetPhysicalInventoryDetailListWithPage( Newpagination, this.ODataP.idPhysicalInventory, iOption )
  .subscribe({
    next: (resp: ResponseGet) => {
      console.log(resp)

      if(resp.status == 0){

          const columnFormats: ColumnFormat[] = [
            { col: 0, currencyFormat: false, textAlignment: 'left' },
            { col: 1, currencyFormat: false, textAlignment: 'left' },
            { col: 2, currencyFormat: false, textAlignment: 'right' },
            { col: 3, currencyFormat: false, textAlignment: 'right' },
            { col: 4, currencyFormat: false, textAlignment: 'right' },
            { col: 5, currencyFormat: false, textAlignment: 'right' },
          ];

          const bAbierto = this.bAbierto;

          var NewObj = ( resp.data.rows || [] ).map((originalItem: any) => {
            const oFila: any = {
              'Código de barras	': originalItem.barCode,
              'Nombre': originalItem.name,
              'Inventario': originalItem.cCantidad,
              'Diferencia': originalItem.cDiff
            };
            // analisis/063: inventario actual (abiertos) y foto original.
            if( bAbierto ){
              oFila['Inventario actual'] = originalItem.cInventarioActual ?? '';
            }
            oFila['Foto original'] = originalItem.cCantidadOriginal ?? '';
            return oFila;
          });

          const currentDateTime = new Date();
          const formattedDateTime = currentDateTime.toISOString().replace(/[:.]/g, '-');

          this.servicesGServ.exportToExcel(NewObj, `RepInventarioFisico_${formattedDateTime}.xlsx`, columnFormats);

      }

      this.bShowSpinner = false;

    },
    error: (ex: HttpErrorResponse) => {
      console.log( ex )
      this.servicesGServ.showSnakbar( ex.error.data );
      this.bShowSpinner = false;
    }
  })


}

  hasPermissionAction( action: string ): boolean{
    return this.authServ.hasPermissionAction(action);
  }

  fn_CerrarMDL( id: number ){
    this.dialogRef.close( id );
  }

  ///************************************************ */
    // MÉTODOS DE PAGINACIÓN
    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getPhysicalInventoryDetailListWithPage();
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getPhysicalInventoryDetailListWithPage();
    }
    ////************************************************ */

// #endregion

// #region EVENTOS
bShowActionAuthorization: boolean = false;
ev_onMostradorChange(item: any, cantidad: number){

  if(!this.bShowActionAuthorization){

    this.bShowActionAuthorization = true;

    this.servicesGServ.showDialog('¿Estás seguro?'
    , 'Está modificando el dato del mostrador'
    , '¿Desea continuar?'
    , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{

        if(resp){

          var paramsMDL: any = {
            actionName: 'inv_ModifMostradorInventarioFisico'
            , bShowAlert: false
          }

          this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
          .afterClosed().subscribe({
            next: ( resp ) =>{

              if( resp ){

                this.bShowActionAuthorization = false;

                this.bShowSpinner = true;

                var oParams: any = {
                  idPhysicalInventory: item.idPhysicalInventory,
                  idPhysicalInventoryDetail: item.idPhysicalInventoryDetail,
                  cantidad: cantidad,
                  auth_idUser: resp,
                }

                this.productsServ.CUpdateMostradorPhysicalInventoryDetail( oParams )
                .subscribe({
                  next: (resp: any) => {

                    if( resp.status === 0 ){

                        this.fn_getPhysicalInventoryHeader();


                    }

                    this.servicesGServ.showAlertIA( resp );

                    this.bShowSpinner = false;

                  },
                  error: (ex) => {

                    this.servicesGServ.showSnakbar( ex.error.message );
                    this.bShowSpinner = false;

                    this.bShowActionAuthorization = false;

                  }
                });

              }else{
                this.bShowActionAuthorization = false;
                setTimeout (() => {
                  if(this.oPhysicalInventoryHeader.idStatus == 1){
                    this.barCode.nativeElement.focus();
                  }
                }, 1000);
              }

            }
          });

        }else{
          this.bShowActionAuthorization = false;
          setTimeout (() => {
            if(this.oPhysicalInventoryHeader.idStatus == 1){
              this.barCode.nativeElement.focus();
            }
          }, 1000);
        }

      }
    });

  }

}

ev_fn_barCode_keyup_enter(event: any){
  if(event.keyCode == 13) { // PRESS ENTER

    if( this.productData.barCode.length > 0 && this.productData.cantidad > 0){
      this.fn_verifyProductInPhysicalInventoryDetail();
      setTimeout (() => {
        if(this.oPhysicalInventoryHeader.idStatus == 1){
          this.productData.cantidad = 1;
          this.barCode.nativeElement.focus();
        }
      }, 1000);
    }

  }
}

// #endregion



// #region CONEXIONES AL BACK

  fn_getPhysicalInventoryHeader() {

    this.catlist = [];

    this.bShowSpinner = true;
    this.productsServ.CGetPhysicalInventoryHeader( this.ODataP.idPhysicalInventory )
    .subscribe({
      next: (resp: ResponseGet) => {
        console.log(resp)

        if( resp.status == 0 ){

          this.oPhysicalInventoryHeader = resp.data;
          this.fn_getPhysicalInventoryDetailListWithPage();

          setTimeout (() => {
            if(this.oPhysicalInventoryHeader.idStatus == 1){
              this.barCode.nativeElement.focus();
            }
          }, 1000);

        }

      },
      error: (ex: HttpErrorResponse) => {
        console.log( ex )
        this.servicesGServ.showSnakbar( ex.error.data );
        this.bShowSpinner = false;
      }
    })
  }

  fn_changeStatusPhysicalInventory( idStatus: number ){

    if(!this.bShowActionAuthorization){

      this.bShowActionAuthorization = true;

      this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está a punto de cambiar el Estatus del inventario físico'
      , '¿Desea continuar?'
      , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp ) =>{

          if(resp){

            if( idStatus == 3 || idStatus == 4 ){

              var paramsMDL: any = {
                actionName: ( idStatus == 3 ? 'inv_VerificarInventarioFisico' : 'inv_TerminarinventarioFisico' )
                , bShowAlert: false
              }

              this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
              .afterClosed().subscribe({
                next: ( auth_idUser ) =>{

                  if( auth_idUser ){

                    this.bShowActionAuthorization = false;

                    this.bShowSpinner = true;

                    var paramsAction: any = {
                      idPhysicalInventory: this.ODataP.idPhysicalInventory
                      , idStatus: idStatus
                      , auth_idUser
                    }

                    this.productsServ.CChangeStatusPhysicalInventory( paramsAction )
                    .subscribe({
                      next: (resp: any) => {

                        this.bShowSpinner = false;

                        if( resp.status === 0 ){

                            this.fn_getPhysicalInventoryHeader();
                            this.servicesGServ.showAlertIA( resp );

                        }else if( resp.data?.iInconsistentes > 0 ){

                          // analisis/063: ofrecer ver solo las inconsistencias.
                          this.fn_ofrecerFiltroInconsistencias( resp.message );

                        }else{

                          this.servicesGServ.showAlertIA( resp );
                          if( resp.data?.aPendientes?.length > 0 ){
                            this.fn_getPhysicalInventoryHeader();
                          }

                        }

                      },
                      error: (ex) => {

                        this.servicesGServ.showSnakbar( ex.error.message );
                        this.bShowSpinner = false;

                      }
                    });

                  }else{
                    this.bShowActionAuthorization = false;
                  }

                }
              });

            }else{

              this.bShowActionAuthorization = false;

              this.bShowSpinner = true;

              var paramsAction: any = {
                idPhysicalInventory: this.ODataP.idPhysicalInventory
                , idStatus: idStatus
              }

              this.productsServ.CChangeStatusPhysicalInventory( paramsAction )
              .subscribe({
                next: (resp: any) => {

                  if( resp.status === 0 ){

                      this.fn_getPhysicalInventoryHeader();

                  }

                  this.servicesGServ.showAlertIA( resp );

                  this.bShowSpinner = false;

                },
                error: (ex) => {

                  this.servicesGServ.showSnakbar( ex.error.message );
                  this.bShowSpinner = false;

                }
              });

            }

          }

        }
      });
    }else{
      this.bShowActionAuthorization = false;
    }

  }

  fn_verifyProductInPhysicalInventoryDetail() {

    if(this.productData.barCode.length > 0){

      this.bShowSpinner = true;

      var OParams: any = {
        idPhysicalInventory: this.ODataP.idPhysicalInventory,
        barCode: this.productData.barCode,
        cantidad: this.productData.cantidad
      }

      this.productsServ.CVerifyPhysicalInventoryDetail( OParams )
        .subscribe({
          next: (resp: any) => {

            if( resp.status == 1 ){
              this.soundSer.playSuccessSound();
            }else{
              this.soundSer.playErrorSound();
            }

            this.productData.description = resp.message

            this.productData.barCode = '';

            this.bShowSpinner = false;

            if( resp.status == -2 && resp.data?.idProduct ){

              // analisis/063: producto de la sucursal que no estaba en la foto.
              this.fn_preguntarAgregarProducto( resp.data );

            }else{

              if( resp.status == 1 && resp.data?.sAviso ){
                this.servicesGServ.showSnakbar( resp.data.sAviso );
              }

              this.fn_getPhysicalInventoryHeader();

            }

          },
          error: (ex) => {

            this.servicesGServ.showSnakbar( "Problemas con el servicio" );
            this.bShowSpinner = false;

          }
        })

    }

  }

  fn_getPhysicalInventoryDetailListWithPage() {

    this.catlist = [];

    this.bShowSpinner = true;
    this.productsServ.CGetPhysicalInventoryDetailListWithPage( this.pagination, this.ODataP.idPhysicalInventory, 1, this.bSoloConMovimientos && this.bAbierto )
    .subscribe({
      next: (resp: ResponseGet) => {
        console.log(resp)
        this.catlist = resp.data.rows || [];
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




  // ═══════════════ analisis/063: movimientos durante el conteo ═══════════════

  get bAbierto(): boolean {
    return this.oPhysicalInventoryHeader.idStatus == 1
      || this.oPhysicalInventoryHeader.idStatus == 2
      || this.oPhysicalInventoryHeader.idStatus == 3;
  }

  // La columna "Inventario actual" solo aparece si algún renglón la trae.
  get bMuestraInventarioActual(): boolean {
    return this.bAbierto && ( this.catlist || [] ).some( (r: any) => r.cInventarioActual != null );
  }

  get aInconsistentesPagina(): any[] {
    return ( this.catlist || [] ).filter( (r: any) => r.bInconsistente == 1 );
  }

  get iSeleccionados(): number {
    return this.bTodos ? Number( this.oPhysicalInventoryHeader.iInconsistentes || 0 ) : this.oSeleccion.size;
  }

  get bTodosPaginaMarcados(): boolean {
    const a = this.aInconsistentesPagina;
    return this.bTodos || ( a.length > 0 && a.every( (r: any) => this.oSeleccion.has( r.idPhysicalInventoryDetail ) ) );
  }

  fn_sugerenciaTexto( item: any ): string {
    if( item.sSugerencia == 'EMPAREJAR' ){ return 'Sugerido: emparejar'; }
    if( item.sSugerencia == 'CONTAR_DE_NUEVO' ){ return 'Sugerido: contar de nuevo'; }
    return '';
  }

  ev_toggleSoloConMovimientos(){
    this.oSeleccion.clear();
    this.bTodos = false;
    this.pagination.pageIndex = 0;
    this.fn_getPhysicalInventoryDetailListWithPage();
  }

  ev_toggleRenglon( item: any, bMarcado: boolean ){
    this.bTodos = false;
    if( bMarcado ){
      this.oSeleccion.add( item.idPhysicalInventoryDetail );
    }else{
      this.oSeleccion.delete( item.idPhysicalInventoryDetail );
    }
  }

  // "Todos": con el filtro activo son todos los inconsistentes del
  // inventario (no solo la página); sin filtro, los de la página.
  ev_toggleTodos( bMarcado: boolean ){

    this.oSeleccion.clear();
    this.bTodos = false;

    if( !bMarcado ){ return; }

    if( this.bSoloConMovimientos ){

      this.bTodos = true;
      this.aInconsistentesPagina.forEach( (r: any) => this.oSeleccion.add( r.idPhysicalInventoryDetail ) );
      this.servicesGServ.showSnakbar( `Se seleccionaron los ${ this.oPhysicalInventoryHeader.iInconsistentes } producto(s) con inconsistencia del inventario, no solo los de esta página.` );

    }else{

      this.aInconsistentesPagina.forEach( (r: any) => this.oSeleccion.add( r.idPhysicalInventoryDetail ) );

    }

  }

  ev_verMovimientos( item: any ){
    this.servicesGServ.showModalWithParams( PhysicalInventoryMovimientosComponent, {
      idPhysicalInventory: this.ODataP.idPhysicalInventory,
      idProduct: item.idProduct,
      barCode: item.barCode,
      name: item.name,
      cCantidad: item.cCantidad,
      cCantidadOriginal: item.cCantidadOriginal,
      cInventarioActual: item.cInventarioActual
    }, '900px');
  }

  // Cuántos de los seleccionados tienen sugerencia "Contar de nuevo". Con
  // "todos" se consultan todos los del filtro (no solo la página).
  private fn_contarSugeridosRecontar( fnListo: (n: number) => void ){

    if( !this.bTodos ){
      const n = ( this.catlist || [] ).filter( (r: any) => this.oSeleccion.has( r.idPhysicalInventoryDetail ) && r.sSugerencia == 'CONTAR_DE_NUEVO' ).length;
      fnListo( n );
      return;
    }

    const oPag: Pagination = { search: '', length: 0, pageSize: 100000, pageIndex: 0, pageSizeOptions: [] };

    this.bShowSpinner = true;
    this.productsServ.CGetPhysicalInventoryDetailListWithPage( oPag, this.ODataP.idPhysicalInventory, 1, true )
    .subscribe({
      next: (resp: ResponseGet) => {
        this.bShowSpinner = false;
        const n = ( resp.data?.rows || [] ).filter( (r: any) => r.bInconsistente == 1 && r.sSugerencia == 'CONTAR_DE_NUEVO' ).length;
        fnListo( n );
      },
      error: () => {
        this.bShowSpinner = false;
        this.servicesGServ.showSnakbar( 'Problemas con el servicio' );
      }
    });

  }

  // sAccion: emparejar | recontar | conservarFoto
  ev_decision( sAccion: 'emparejar' | 'recontar' | 'conservarFoto' ){

    const n = this.iSeleccionados;

    if( n == 0 || this.bShowActionAuthorization ){
      return;
    }

    const oTextos: any = {
      emparejar: { titulo: 'Emparejar foto', msg: `Se emparejará la foto de ${ n } producto(s) con su inventario actual de este momento. La diferencia se recalcula contra lo contado y la foto original se conserva para consulta.` },
      recontar: { titulo: 'Contar de nuevo', msg: `El conteo de ${ n } producto(s) quedará en cero para escanearlos otra vez.` },
      conservarFoto: { titulo: 'Conservar foto', msg: `Se conservará la foto de ${ n } producto(s) aunque su inventario actual sea distinto. Si vuelven a moverse, aparecerán otra vez como inconsistencia.` }
    };

    const fnConfirmar = ( sAdvertencia: string ) => {

      this.bShowActionAuthorization = true;

      this.servicesGServ.showDialog( oTextos[ sAccion ].titulo
      , oTextos[ sAccion ].msg + sAdvertencia
      , '¿Desea continuar?'
      , 'Si', 'No', '460px')
      .afterClosed().subscribe({
        next: ( bSi ) => {

          if( !bSi ){
            this.bShowActionAuthorization = false;
            return;
          }

          this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, {
            actionName: 'inv_ModifMostradorInventarioFisico'
            , bShowAlert: false
          }, '400px')
          .afterClosed().subscribe({
            next: ( auth_idUser ) => {

              this.bShowActionAuthorization = false;

              if( !auth_idUser ){ return; }

              this.bShowSpinner = true;

              this.productsServ.CDecisionPhysicalInventoryDetail( sAccion, {
                idPhysicalInventory: this.ODataP.idPhysicalInventory
                , idPhysicalInventoryDetail: this.bTodos ? [] : Array.from( this.oSeleccion )
                , bTodos: this.bTodos
                , auth_idUser
              })
              .subscribe({
                next: (resp: any) => {
                  this.bShowSpinner = false;
                  this.oSeleccion.clear();
                  this.bTodos = false;
                  this.servicesGServ.showAlertIA( resp );
                  this.fn_getPhysicalInventoryHeader();
                },
                error: (ex) => {
                  this.bShowSpinner = false;
                  this.servicesGServ.showSnakbar( ex.error?.message || 'Problemas con el servicio' );
                }
              });

            }
          });

        }
      });

    };

    if( sAccion == 'emparejar' ){
      this.fn_contarSugeridosRecontar( (nRecontar: number) => {
        fnConfirmar( nRecontar > 0
          ? ` ATENCIÓN: ${ nRecontar } producto(s) cambiaron después de contarse; se recomienda contarlos de nuevo.`
          : '' );
      });
    }else{
      fnConfirmar( '' );
    }

  }

  // Escaneo de un producto de la sucursal que no estaba en la foto.
  private fn_preguntarAgregarProducto( oData: any ){

    this.servicesGServ.showDialog('Producto fuera del inventario'
    , `${ oData.name } no está en este inventario físico.`
    , `¿Agregar ${ oData.name } a este inventario?`
    , 'Si', 'No', '420px')
    .afterClosed().subscribe({
      next: ( bSi ) => {

        if( !bSi ){
          this.fn_enfocarCodigo();
          return;
        }

        this.bShowSpinner = true;

        this.productsServ.CAddProductPhysicalInventory({
          idPhysicalInventory: this.ODataP.idPhysicalInventory
          , idProduct: oData.idProduct
          , cantidad: oData.cantidad
        })
        .subscribe({
          next: (resp: any) => {
            this.bShowSpinner = false;
            this.productData.description = resp.message;
            if( resp.status == 0 ){
              this.soundSer.playSuccessSound();
              if( resp.data?.sAviso ){
                this.servicesGServ.showSnakbar( resp.data.sAviso );
              }
              this.fn_getPhysicalInventoryHeader();
            }else{
              this.soundSer.playErrorSound();
              this.servicesGServ.showAlertIA( resp );
              this.fn_enfocarCodigo();
            }
          },
          error: () => {
            this.bShowSpinner = false;
            this.servicesGServ.showSnakbar( 'Problemas con el servicio' );
          }
        });

      }
    });

  }

  // Al intentar Terminar con inconsistencias sin decidir.
  private fn_ofrecerFiltroInconsistencias( sMensaje: string ){

    this.servicesGServ.showDialog('No se puede terminar'
    , sMensaje
    , '¿Ver solo los productos con movimientos después de crear el inventario?'
    , 'Si', 'No', '460px')
    .afterClosed().subscribe({
      next: ( bSi ) => {
        if( bSi ){
          this.bSoloConMovimientos = true;
          this.ev_toggleSoloConMovimientos();
        }
      }
    });

  }

  private fn_enfocarCodigo(){
    setTimeout (() => {
      if( this.oPhysicalInventoryHeader.idStatus == 1 && this.barCode ){
        this.barCode.nativeElement.focus();
      }
    }, 300);
  }

  // #endregion



}
