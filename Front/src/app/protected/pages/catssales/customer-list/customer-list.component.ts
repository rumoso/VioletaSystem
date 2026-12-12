import { HttpErrorResponse } from '@angular/common/http';
import { Component, Inject, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { DateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { AuthService } from 'src/app/auth/services/auth.service';
import { Pagination, ResponseGet } from 'src/app/interfaces/general.interfaces';
import { ResponseDB_CRUD } from 'src/app/protected/interfaces/global.interfaces';
import { CustomersService } from 'src/app/protected/services/customers.service';
import { ServicesGService } from 'src/app/servicesG/servicesG.service';
import { PageTitleService } from 'src/app/protected/services/page-title.service';
import { environment } from 'src/environments/environment';
import { CustomerComponent } from '../customer/customer.component';
import { ElectronicMoneyMDLComponent } from '../mdl/electronic-money-mdl/electronic-money-mdl.component';
import { VistaLista } from 'src/app/protected/utils/vista-lista';

@Component({
  selector: 'app-customer-list',
  templateUrl: './customer-list.component.html',
  styleUrls: ['../../estilos/vio-lista.css', './customer-list.component.css']
})
export class CustomerListComponent implements OnInit, OnDestroy {

  private _appMain: string = environment.appMain;

  constructor(
    private servicesGServ: ServicesGService
    , private fb: FormBuilder

    , private _adapter: DateAdapter<any>
    , @Inject(MAT_DATE_LOCALE) private _locale: string

    , private authServ: AuthService

    , private customersServ: CustomersService
    , private pageTitleServ: PageTitleService
    ) { }

  ngOnDestroy(): void {
    this.pageTitleServ.clear();
  }

  ngOnInit(): void {

    this.authServ.checkSession();

    this._locale = 'mx';
    this._adapter.setLocale(this._locale);

    this.pageTitleServ.set('people', 'Clientes', 'Catálogo de clientes y dinero electrónico');

    this.fn_getCustomersListWithPage();
  }

  ////************************************************ */
    // MÉTODOS DE PAGINACIÓN
    changePagination(pag: Pagination) {
      this.pagination = pag;
      this.fn_getCustomersListWithPage();
    }

    onChangeEvent(event: any){
      this.pagination.search = event.target.value;
      this.pagination.pageIndex = 0;
      this.fn_getCustomersListWithPage();
    }
    ////************************************************ */

    changeRoute( route: string ): void {
      this.servicesGServ.changeRoute( `/${ this._appMain }/${ route }` );
    }

  title = 'Lista de Clientes';

  oVista = new VistaLista( 'customerList' );
  bShowSpinner: boolean = false;
  catlist: any[] = [];

  panelOpenState: boolean = false;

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

  parametersForm: FormGroup = this.fb.group({
    createDateStart: '',
    createDateEnd: '',
    name: '',
    lastName: ''
  });

  oCustomerHeader: any = {
    sumDineroElectronico: 0
  }

  showCustomerCat( id: number ){

    var OParamsIN: any = {
      id: id
    }

    const oRefMdl = this.servicesGServ.showModalWithParams( CustomerComponent, OParamsIN, '760px');
    oRefMdl.afterClosed().subscribe({
      next: ( resp: any ) =>{

        if( ( oRefMdl.componentInstance as any )?.bGuardado ){ this.fn_getCustomersListWithPage(); } // solo si guardó (analisis/047)
        
      }
    });
  }

  fn_getCustomersListWithPage() {

    this.bShowSpinner = true;
    this.customersServ.CGetCustomersListWithPage( this.pagination, this.fn_getParametros() )
    .subscribe({
      next: (resp: ResponseGet) => {
        console.log(resp)
        this.catlist = resp.data.rows;
        this.pagination.length = resp.data.count;
        this.bShowSpinner = false;

        this.oCustomerHeader.sumDineroElectronico = resp.data.header.sumDineroElectronico;
      },
      error: (ex: HttpErrorResponse) => {
        console.log( ex )
        this.servicesGServ.showSnakbar( ex.error.data );
        this.bShowSpinner = false;
      }
    })
  }

  // Botón Buscar / Enter: siempre regresa a la primera página
  fn_buscar(){
    this.pagination.pageIndex = 0;
    this.fn_getCustomersListWithPage();
  }

  // El SP compara C.createDate (DATETIME) con BETWEEN, por eso se manda el día completo
  fn_getParametros(): any {
    const oForm = this.parametersForm.value;
    let sInicio: string = oForm.createDateStart || '';
    let sFin: string = oForm.createDateEnd || '';

    if( !sInicio && sFin ){ sInicio = sFin; }
    if( sInicio && !sFin ){ sFin = sInicio; }

    return {
      createDateStart: sInicio ? `${ sInicio } 00:00:00` : ''
      , createDateEnd: sFin ? `${ sFin } 23:59:59` : ''
      , name: oForm.name
      , lastName: oForm.lastName
    };
  }

  // Inicial para el avatar del renglón
  fn_inicial( item: any ): string {
    const sTexto: string = ( item.lastName || item.name || '' ).toString().trim();
    return sTexto ? sTexto.charAt(0).toUpperCase() : '?';
  }

  fn_deleteCustomer( idCustomer: number ){

    this.servicesGServ.showDialog('¿Estás seguro?'
                                      , 'Está a punto de borrar el cliente'
                                      , '¿Desea continuar?'
                                      , 'Si', 'No')
    .afterClosed().subscribe({
      next: ( resp ) =>{
        if(resp){
          this.bShowSpinner = true;
          
          this.customersServ.CDeleteCustomer( idCustomer )
          .subscribe({
            next: (resp: ResponseDB_CRUD) => {
              if( resp.status === 0 ){
                this.fn_getCustomersListWithPage();
              }
              this.servicesGServ.showSnakbar(resp.message);
              this.bShowSpinner = false;
            },
            error: (ex: HttpErrorResponse) => {
              console.log( ex )
              this.servicesGServ.showSnakbar( ex.error.data );
              this.bShowSpinner = false;
            }
      
          })

        }
      }
    });
  }

  parametersForm_Clear(){
    this.parametersForm.get('createDateStart')?.setValue( '' );
    this.parametersForm.get('createDateEnd')?.setValue( '' );
    this.parametersForm.get('name')?.setValue( '' );
    this.parametersForm.get('lastName')?.setValue( '' );

    this.fn_buscar();
  }

  edit( id: number ){
    this.servicesGServ.changeRouteWithParameter(`/${ this._appMain }/editCustomer`, id)
  }

  fn_ShowAddElectronicMoney( idCustomer: number ){

    var paramsMDL: any = {
      idCustomer: idCustomer
    }
  
    const oRefMdl = this.servicesGServ.showModalWithParams( ElectronicMoneyMDLComponent, paramsMDL, '1500px');
    oRefMdl.afterClosed().subscribe({
      next: ( resp ) =>{
  
        if( ( oRefMdl.componentInstance as any )?.bGuardado ){ this.fn_getCustomersListWithPage(); } // solo si guardó (analisis/047)
        
      }
    });
  
  }

}