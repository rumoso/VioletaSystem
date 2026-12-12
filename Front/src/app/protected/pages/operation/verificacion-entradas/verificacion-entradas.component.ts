import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ProductsService } from 'src/app/protected/services/products.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { ActionAuthorizationComponent } from '../../security/users/mdl/action-authorization/action-authorization.component';
import { ColumnFormat } from 'src/app/protected/interfaces/global.interfaces';
import { PrinterPDFService } from 'src/app/protected/services/printer-pdf.service';
import { VistaLista } from 'src/app/protected/utils/vista-lista';
import { ComboPaginado } from 'src/app/protected/utils/combo-paginado';

@Component({
  selector: 'app-verificacion-entradas',
  templateUrl: './verificacion-entradas.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './verificacion-entradas.component.css']
})
export class VerificacionEntradasComponent implements OnInit, OnDestroy {

// #region VARIABLES

  private _appMain: string = environment.appMain;

  idUserLogON: number = 0;

  title = 'Lista de Products';
  bShowSpinner: boolean = false;
  catlist: any[] = [];

  panelOpenState: boolean = false;

  oVista = new VistaLista( 'verifi_entradas' );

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

  parametersForm: any = {
    idProduct: 0,
    productDesc: '',

    startDate: '',
    endDate: '',

    noEntrada: '',

    bPending: true

  };

  // analisis/061: cuántos números de entrada distintos trae el filtro (lo
  // manda el Back). Sin renglones marcados, Verificar / Recibir firman en
  // bloque, y eso solo se permite con UN número de entrada.
  iEntradasFiltro: number = 0;

  get bFirmaBloqueNoPermitida(): boolean {
    const bHaySeleccion = ( this.catlist || [] ).some( ( item: any ) => item.select == true );
    return !bHaySeleccion && this.iEntradasFiltro > 1;
  }

// #endregion

  constructor(
    private servicesGServ: ServicesGService
    , private productsServ: ProductsService

    , private _adapter: DateAdapter<any>
    , @Inject(MAT_DATE_LOCALE) private _locale: string

    , private authServ: AuthService
    , private printerServ: PrinterPDFService
    , private pageTitleServ: PageTitleService
    ) { }

    ngOnDestroy(): void {
      this.pageTitleServ.clear();
    }

    async ngOnInit() {

      this.authServ.checkSession();
      this.idUserLogON = await this.authServ.getIdUserSession();
      this.pageTitleServ.set('move_to_inbox', 'Verificación de Entradas', 'Confirmación de mercancía recibida');

      this._locale = 'mx';
      this._adapter.setLocale(this._locale);

      this.fn_getInventarylogParaFirmar();
    }

// #region MÉTODOS PARA EL FRONT

exportDataToExcel( bCostos: boolean ): void {

  this.bShowSpinner = true;

  var Newpagination: Pagination = {
    search:'',
    length: 10000000,
    pageSize: 10000000,
    pageIndex: 0,
    pageSizeOptions: [5, 10, 25, 100]
  }

  this.productsServ.CGetInventarylogParaFirmar( Newpagination, this.parametersForm )
  .subscribe({
    next: (resp: ResponseGet) => {

      if(resp.status == 0){

          const columnFormats: ColumnFormat[] = [
            { col: 0, currencyFormat: false, textAlignment: 'left' },
            { col: 1, currencyFormat: false, textAlignment: 'left' },
            { col: 2, currencyFormat: false, textAlignment: 'left' },
            { col: 3, numberFormat: '#,##0', textAlignment: 'right' },
          ];

          var NewObj = resp.data.rows.map((originalItem: any) => {
            return {
              '# Entrada': originalItem.noEntrada,
              'Código de barras': originalItem.barCode,
              'Nombre': originalItem.productName,
              'Cantidad': originalItem.cantidad,
            };
          });

          const currentDateTime = new Date();
          const formattedDateTime = currentDateTime.toISOString().replace(/[:.]/g, '-');

          this.servicesGServ.exportToExcel(NewObj, `RepInventarioConCostos_${formattedDateTime}.xlsx`, columnFormats);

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

  exportDataToPDF(): void {

    this.bShowSpinner = true;

    var Newpagination: Pagination = {
      search:'',
      length: 10000000,
      pageSize: 10000000,
      pageIndex: 0,
      pageSizeOptions: [5, 10, 25, 100]
    }

    this.productsServ.CGetInventarylogParaFirmar( Newpagination, this.parametersForm )
    .subscribe({
      next: (resp: ResponseGet) => {

        if(resp.status == 0){
          this.printerServ.generarPDFVerificacionEntradas( this.parametersForm, resp.data.rows );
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

    ////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    // Buscar con filtros: siempre desde la primera página; si no, se pide
    // la página en la que se estaba y puede salir vacía.
    fn_buscar() {
      this.pagination.pageIndex = 0;
      this.fn_getInventarylogParaFirmar();
    }

    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getInventarylogParaFirmar();
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getInventarylogParaFirmar();
    }
    ////************************************************ */

    changeRoute( route: string ): void {
      this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
    }

    parametersForm_Clear(){
      this.parametersForm.idProduct = 0;
      this.parametersForm.productDesc = '';
      this.parametersForm.startDate = '';
      this.parametersForm.endDate = '';
      this.parametersForm.noEntrada = '';
      this.parametersForm.bPending = true;

      this.pagination.pageIndex = 0;
      this.fn_getInventarylogParaFirmar();
    }

// #endregion

// #region CONEXIONES CON LE BACK
  bShowActionAuthorization = false;
  fn_updateFirmaEntradaInventario( iOption: any, idHtml: string ){

    let invSelectList = this.catlist.filter(function( item: any ) {
      return ( item.select == true
        &&
        (
          item.firmaVer == 0
          || item.firmaMost == 0
        )
      )
    });

    console.log( invSelectList )

    if(!this.bShowActionAuthorization){

      this.bShowActionAuthorization = true;
      this.servicesGServ.disableEnableButton( idHtml, true );

      this.servicesGServ.showDialog('¿Estás seguro?'
      , 'Está a punto de ' + ( iOption == 1 ? 'verificar' : 'recibir' ) + ' el inventario con estos filtros'
      , '¿Desea continuar?'
      , 'Si', 'No')
      .afterClosed().subscribe({
        next: ( resp ) =>{

          if(resp){

            var paramsMDL: any = {
              actionName: ( iOption == 1 ? 'opera_VeriEnt_Verification' : 'opera_VeriEnt_Mostrador' )
              , bShowAlert: false
            }

            this.servicesGServ.showModalWithParams( ActionAuthorizationComponent, paramsMDL, '400px')
            .afterClosed().subscribe({
              next: ( auth_idUser ) =>{

                if( auth_idUser ){

                  this.bShowActionAuthorization = false;
                  this.servicesGServ.disableEnableButton( idHtml, false );

                  this.bShowSpinner = true;

                  this.parametersForm.iOption = iOption;
                  this.parametersForm.auth_idUser = auth_idUser;
                  this.parametersForm.invSelectList = invSelectList;

                  this.productsServ.CUpdateFirmaEntradaInventario( this.parametersForm )
                  .subscribe({
                    next: (resp: any) => {

                      if( resp.status === 0 ){

                        this.fn_getInventarylogParaFirmar();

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
                else{
                  this.bShowActionAuthorization = false;
                  this.servicesGServ.disableEnableButton( idHtml, false );
                }

              }
            });

          }
          else{
            this.bShowActionAuthorization = false;
            this.servicesGServ.disableEnableButton( idHtml, false );
          }

        }
      });

    }

  }

  fn_getInventarylogParaFirmar() {

    this.bShowSpinner = true;
    this.productsServ.CGetInventarylogParaFirmar( this.pagination, this.parametersForm )
    .subscribe({
      next: (resp: ResponseGet) => {
        console.log(resp)
        this.catlist = resp.data.rows || [];
        this.pagination.length = resp.data.count;
        this.iEntradasFiltro = Number( resp.data.iEntradas ) || 0;
        this.bShowSpinner = false;
      },
      error: (ex: HttpErrorResponse) => {
        console.log( ex )
        this.servicesGServ.showSnakbar( ex.error.data );
        this.bShowSpinner = false;
      }
    })
  }

// #endregion

//--------------------------------------------------------------------------
  // MÉTODOS PARA COMBO DE ÁREAS

  // Combo de productos con scroll infinito (de 10 en 10, tope de 100) y
  // pie con página y total (regla de combos, analisis/046).
  readonly oCbxProducts = new ComboPaginado(
    ( start, limit ) => this.productsServ.CCbxGetProductsCombo( { iOption: 2, search: this.parametersForm.productDesc, start, limit } )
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
    this.oCbxProducts.fn_buscar( this.parametersForm.productDesc );
  }

  // Al escribir: espera 500 ms después de la última tecla.
  cbxProducts_Search_Escribiendo() {
    this.oCbxProducts.fn_buscarDespues( this.parametersForm.productDesc );
  }

  readonly fn_txtProducto = ( valor: any ): string => {
    if( valor === null || valor === undefined ){
      return '';
    }
    if( typeof valor !== 'object' ){
      return String( valor );
    }
    return valor.barCode + ' - ' + valor.name;
  };

  cbxProducts_SelectedOption( event: MatAutocompleteSelectedEvent ) {

    this.cbxProducts_Clear();

    const ODataCbx: any = event.option.value;

    this.parametersForm.idProduct = ODataCbx.idProduct;
    this.parametersForm.productDesc = ODataCbx.barCode + ' - ' + ODataCbx.name;

  }

  cbxProducts_Clear(){
    this.parametersForm.idProduct = 0;
    this.parametersForm.productDesc = '';
  }
  //--------------------------------------------------------------------------

}
